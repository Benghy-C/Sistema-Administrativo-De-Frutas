import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { OrdersPage } from './orders-page';

const BACKEND_ORDERS = [
  { id: 11, codigo_compra: 'C-240801-101010', fecha: '2026-08-01T00:00:00.000000Z', nombre: 'Frutas del Valle', precio_total: '1280.50', estado: 1 },
  { id: 12, codigo_compra: 'C-240731-101010', fecha: '2026-07-31T00:00:00.000000Z', nombre: 'Agrícola San José', precio_total: '865.50', estado: 0 },
];

describe('OrdersPage', () => {
  let httpMock: HttpTestingController;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(async () => {
    toast.success.mockReset();
    toast.error.mockReset();
    await TestBed.configureTestingModule({
      imports: [OrdersPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: {
          currentUser: signal({ id: 7, name: 'Ana' }), hasPermission: () => true,
        } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createPage() {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();
    const request = httpMock.expectOne('/api/compra/index');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      s_estado: 0,
      s_fechaDesde: '',
      s_fechaHasta: '',
    });
    request.flush([BACKEND_ORDERS]);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra un skeleton durante la carga y normaliza la lista real', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-table-skeleton')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-summary-skeleton')).not.toBeNull();
    const request = httpMock.expectOne('/api/compra/index');
    expect(request.request.method).toBe('POST');
    request.flush([BACKEND_ORDERS]);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('C-240801-101010');
    expect(rows[1].textContent).toContain('Anulado');
    expect(fixture.nativeElement.querySelectorAll('.summary-value')[0].textContent.trim()).toBe('2');
  });

  it('limpia los filtros y vuelve a mostrar todos los pedidos', () => {
    const fixture = createPage();
    const page = fixture.componentInstance as any;
    page.filterForm.patchValue({ startDate: '2026-07-31', endDate: '2026-07-31', status: 'Anulado' });
    page.clearFilters();
    const request = httpMock.expectOne('/api/compra/index');
    expect(request.request.body).toEqual({ s_estado: 0, s_fechaDesde: '', s_fechaHasta: '' });
    request.flush([BACKEND_ORDERS]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('muestra primero los pedidos nuevos del mismo día sin ordenar por código', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    component.orders.set([
      { id: 21, code: 'C-82afa3cab3c4d', date: '2026-10-09', provider: 'Proveedor', total: 72, status: 'Completado' },
      { id: 23, code: 'C-261009-101910', date: '2026-10-09', provider: 'Proveedor', total: 154, status: 'Completado' },
      { id: 22, code: 'C-261009-101510', date: '2026-10-09', provider: 'Proveedor', total: 93, status: 'Completado' },
      { id: 24, code: 'C-261008-120000', date: '2026-10-08', provider: 'Proveedor', total: 50, status: 'Completado' },
    ]);
    fixture.detectChanges();

    expect(component.visibleOrders().map((order: { id: number }) => order.id)).toEqual([23, 22, 21, 24]);
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('C-261009-101910');

    component.sortDirection.set('asc');
    expect(component.visibleOrders().map((order: { id: number }) => order.id)).toEqual([24, 21, 22, 23]);
  });

  it('anula una compra usando el usuario autenticado y actualiza la fila', () => {
    const fixture = createPage();
    const action = fixture.nativeElement.querySelector('.table-container .order-action--danger') as HTMLButtonElement;
    action.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.order-status-dialog')?.textContent).toContain('Anular compra');
    (fixture.nativeElement.querySelector('.order-status-dialog__confirm') as HTMLButtonElement).click();

    const request = httpMock.expectOne('/api/compra/editar-estado');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ s_id_compra: 11, s_estado: 0 });
    request.flush([[{ error: 0, mensa: 'Compra anulada.' }]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('tbody tr')?.textContent).toContain('Anulado');
    expect(toast.success).toHaveBeenCalledWith('Compra anulada.');
  });

  it('reactiva una compra anulada con la misma operación de estado', () => {
    const fixture = createPage();
    const action = fixture.nativeElement.querySelector('.table-container .order-action--reactivate') as HTMLButtonElement;
    action.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.order-status-dialog')?.textContent).toContain('Reactivar compra');
    (fixture.nativeElement.querySelector('.order-status-dialog__confirm') as HTMLButtonElement).click();
    const request = httpMock.expectOne('/api/compra/editar-estado');
    expect(request.request.body.s_estado).toBe(1);
    request.flush([[{ error: 0 }]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.status')[1].textContent.trim()).toBe('Completado');
  });

  it('muestra una opción de reintento si la carga falla', () => {
    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();
    const request = httpMock.expectOne('/api/compra/index');
    expect(request.request.method).toBe('POST');
    request.flush('Error', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.empty-state')?.textContent).toContain('No se pudieron cargar los pedidos');
    expect(fixture.nativeElement.querySelector('.empty-state__action')?.textContent).toContain('Reintentar');
  });

  it('aplica un período válido y limita el calendario hasta hoy', () => {
    const fixture = createPage();
    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;

    expect(dateInput.max).toBe((fixture.componentInstance as any).today);

    dateInput.value = '2026-07-31';
    dateInput.dispatchEvent(new Event('input'));
    const component = fixture.componentInstance as any;
    component.filterForm.controls.endDate.setValue('2026-07-31');
    component.applyFilters();
    httpMock.expectOne('/api/compra/index').flush([[BACKEND_ORDERS[1]]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Agrícola San José');

    dateInput.value = '';
    dateInput.dispatchEvent(new Event('input'));
    component.filterForm.controls.endDate.setValue('');
    component.applyFilters();
    httpMock.expectOne('/api/compra/index').flush([BACKEND_ORDERS]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('mantiene el rango válido cuando las flechas del teclado intentan exceder sus límites', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    const [startDate, endDate] = fixture.nativeElement.querySelectorAll('input[type="date"]') as NodeListOf<HTMLInputElement>;

    startDate.value = '2999-12-31';
    component.onFilterDateInput('startDate', { target: startDate });
    expect(startDate.value).toBe(component.today);
    expect(component.filterForm.controls.startDate.value).toBe(component.today);

    component.filterForm.controls.startDate.setValue('2026-08-20');
    endDate.value = '2026-08-01';
    component.onFilterDateInput('endDate', { target: endDate });
    expect(endDate.value).toBe('2026-08-20');
    expect(component.filterForm.controls.endDate.value).toBe('2026-08-20');
    expect(component.dateRangeInvalid()).toBe(false);
  });
});
