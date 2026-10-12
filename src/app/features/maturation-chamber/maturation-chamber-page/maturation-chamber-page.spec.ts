import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';

import { MaturationChamberPageComponent } from './maturation-chamber-page';

describe('MaturationChamberPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MaturationChamberPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { isAdmin: () => true, currentUser: () => ({ id: 1 }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function createPage() {
    const fixture = TestBed.createComponent(MaturationChamberPageComponent);
    fixture.detectChanges();
    http.expectOne('/api/camara/index').flush([[
      { id: 1, codigo: 'C-260820-001', provedor: 'Frutas del Norte', fruta: 'Plátano', cantidad: 12, fecha: '2026-08-20 10:30:00', estado: 1 },
      { id: 2, codigo: 'C-260819-001', provedor: 'Mercados Rosa', fruta: 'Palta', cantidad: 8, fecha: '2026-08-19 08:00:00', estado: 0 },
    ]]);
    http.expectOne('/api/camara/cantidades').flush([[{ cantidada: 12, cantidadb: 6, cantidadc: 2, totallotes: 2 }]]);
    http.expectOne('/api/provedor/index').flush([[{ id: 1, nombre: 'Frutas del Norte', estado: 1 }]]);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra los datos reales de cámara y filtra los lotes localmente', () => {
    const fixture = createPage();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('20');
    expect(fixture.nativeElement.textContent).toContain('LOT-0001');
    expect(fixture.nativeElement.querySelector('th.actions-column')?.textContent.trim()).toBe('Acciones');
    expect(fixture.nativeElement.querySelector('.actions-cell .order-action')?.disabled).toBe(false);

    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'palta';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Mercados Rosa');
  });

  it('solicita y muestra el detalle al pulsar el ojo', () => {
    const fixture = createPage();
    (fixture.nativeElement.querySelector('.actions-cell .order-action') as HTMLButtonElement).click();

    const request = http.expectOne('/api/camara/one-lote');
    expect(request.request.body).toEqual({ p_id_lote: 1 });
    request.flush([[{ id: 1, codigo: 'C-260820-001', cantidad: 12, fruta: 'Plátano', tipoa: 8, tipob: 3, tipoc: 1, fecha: '2026-08-20 10:30:00' }]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.lot-detail-dialog')?.textContent).toContain('Cajas disponibles por calidad');
    expect(fixture.nativeElement.querySelector('.lot-detail-dialog')?.textContent).toContain('Plátano');
  });

  it('confirma la pérdida en un modal y permite consultar su detalle sin repetir el registro', async () => {
    localStorage.clear();
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    fixture.nativeElement.querySelector('.actions-cell .order-action').click();
    http.expectOne('/api/camara/one-lote').flush([[{
      id: 1, camara_id: 9, codigo: 'C-260820-001', cantidad: 12,
      fruta: 'Plátano', tipoa: 8, tipob: 3, tipoc: 1, fecha: '2026-08-20',
    }]]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.camera-loss-button').click();
    fixture.detectChanges();
    const quantity = fixture.nativeElement.querySelector('app-loss-register input[type="number"]');
    quantity.value = '2'; quantity.dispatchEvent(new Event('input'));
    const reason = fixture.nativeElement.querySelector('app-loss-register textarea');
    reason.value = 'Fruta deteriorada'; reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('app-loss-register form').dispatchEvent(new Event('submit'));
    const post = http.expectOne('/api/perdidas');
    expect(post.request.body.camara_id).toBe(9);
    expect(post.request.body.cantidad).toBe(2);
    component.closeLotDetail();
    expect(component.selectedLot()).not.toBeNull();
    post.flush({ id: 1, mensaje: 'Pérdida registrada.' });
    http.expectOne('/api/camara/index').flush([[]]);
    http.expectOne('/api/camara/cantidades').flush([[{ cantidada: 6, cantidadb: 3, cantidadc: 1, totallotes: 1 }]]);
    http.expectNone('/api/camara/one-lote');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.lot-detail-dialog')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('app-loss-register')).toBeNull();
    expect(component.stats().totalCajas).toBe(10);
    expect(fixture.nativeElement.querySelector('#lot-detail-title').textContent).toContain('Pérdida registrada correctamente');
    expect(fixture.nativeElement.querySelector('.loss-result').textContent).toContain('Se registraron 2 cajas');
    expect(fixture.nativeElement.querySelector('.loss-result').textContent).toContain('LOT-0001');
    component.viewSavedLoss();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#lot-detail-title').textContent).toContain('Detalle de la pérdida');
    expect(fixture.nativeElement.querySelector('.loss-result').textContent).toContain('PER-000001');
    expect(fixture.nativeElement.querySelector('.loss-result').textContent).toContain('Fruta deteriorada');
    http.expectNone('/api/perdidas');
    await component.closeLotDetail();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.lot-detail-dialog')).toBeNull();
    localStorage.clear();
  });

  it('conserva los filtros y la página al actualizar los lotes después de una pérdida', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    const lots = Array.from({ length: 7 }, (_, index) => ({
      id: index + 1, codigo: `C-${index + 1}`, proveedor: 'Frutas del Norte',
      fruta: 'Plátano', cantidad: 12, fecha: '2026-08-20', estado: 1,
    }));
    component.lots.set(lots);
    const filters = { search: 'Plátano', date: '2026-08-20', provider: 'Frutas del Norte' };
    component.filters.set(filters);
    component.goToPage(2);
    component.lossSaved({ id: 10, cantidad: 2, calidad: 'A', fecha: '2026-08-20', motivo: 'Fruta deteriorada' });
    http.expectOne('/api/camara/index').flush([lots.map(lot => ({ ...lot, provedor: lot.proveedor }))]);
    http.expectOne('/api/camara/cantidades').flush([[{ cantidada: 10, cantidadb: 3, cantidadc: 1, totallotes: 7 }]]);
    expect(component.filters()).toEqual(filters);
    expect(component.currentPage()).toBe(2);
    expect(component.visibleLots()).toHaveLength(2);
  });

  it('permite seleccionar proveedor con teclado y anunciar los resultados', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    component.providers.set([
      { id: 1, nombre: 'Frutas del Norte', estado: 1 },
      { id: 2, nombre: 'Frutas del Sur', estado: 1 },
    ]);
    const providerInput = fixture.nativeElement.querySelector('[aria-controls="maturation-provider-options"]') as HTMLInputElement;

    providerInput.dispatchEvent(new FocusEvent('focus'));
    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();

    expect(providerInput.getAttribute('aria-activedescendant')).toBe('maturation-provider-option-1');
    expect(fixture.nativeElement.querySelector('#maturation-provider-results-status')?.textContent).toContain('2 proveedores disponibles');

    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(component.filters().provider).toBe('Frutas del Norte');
    expect(providerInput.value).toBe('Frutas del Norte');

    providerInput.dispatchEvent(new FocusEvent('focus'));
    providerInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.providerDropdownOpen()).toBe(false);
  });

  it('muestra cinco lotes por página y vuelve a la primera página al filtrar', () => {
    const fixture = createPage();
    const component = fixture.componentInstance as any;
    component.lots.set(Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      codigo: `C-260820-${String(index + 1).padStart(3, '0')}`,
      proveedor: 'Frutas del Norte',
      fruta: index === 10 ? 'Palta' : 'Plátano',
      cantidad: index + 1,
      fecha: '2026-08-20 10:30:00',
      estado: 1,
    })));
    fixture.detectChanges();

    expect(component.totalPages()).toBe(3);
    expect(component.visibleLots()).toHaveLength(5);
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(5);

    component.goToPage(3);
    fixture.detectChanges();
    expect(component.visibleLots()).toHaveLength(2);

    component.updateSearch('palta');
    fixture.detectChanges();
    expect(component.currentPage()).toBe(1);
    expect(component.visibleLots()).toHaveLength(1);
  });
});
