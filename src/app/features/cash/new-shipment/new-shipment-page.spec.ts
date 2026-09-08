import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { NewShipmentPage } from './new-shipment-page';

describe('NewShipmentPage', () => {
  async function createPage() {
    await TestBed.configureTestingModule({
      imports: [NewShipmentPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(NewShipmentPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/fruta/listar').flush([[{ id: 1, descripcion: 'Plátano' }]]);
    TestBed.inject(HttpTestingController).expectOne('/api/cliente/listar').flush([[{ id_clie: 1, nombre_clie: 'Cliente de prueba' }]]);
    TestBed.inject(HttpTestingController).expectOne('/api/camara/index').flush([[{ id: 1, codigo: 'C-001', provedor: 'Proveedor de prueba', fruta: 'Plátano', cantidad: 20, fecha: '2026-09-07', estado: 1 }]]);
    fixture.detectChanges();
    return fixture;
  }

  it('inicializa la fecha local en formato ISO para el formulario', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const dateInput = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;

    expect(component.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(component.form.controls.date.value).toBe(component.today);
    expect(dateInput.value).toBe(component.today);
  });

  it('muestra el stock de Cámara debajo del formulario de envío', async () => {
    const fixture = await createPage();

    expect(fixture.nativeElement.textContent).toContain('Stock de frutas en Cámara');
    expect(fixture.nativeElement.querySelector('.stock-table')?.textContent).toContain('C-001');
    expect(fixture.nativeElement.querySelector('.stock-table')?.textContent).toContain('20');
  });

  it('mantiene la cantidad fuera de la cabecera y crea cada detalle con una caja', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    expect(component.form.controls.quantity).toBeUndefined();
    expect(fixture.nativeElement.textContent).not.toContain('Cantidad de cajas');

    component.form.patchValue({ fruit: 'Plátano', category: 'A', price: '10' });
    component.add();
    fixture.detectChanges();

    expect(component.items()).toHaveLength(1);
    expect(component.items()[0]).toMatchObject({ fruit: 'Plátano', category: 'A', quantity: 1, unitPrice: 10 });
    expect(component.totalBoxes()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 caja agregada');
  });

  it('recalcula cantidad, subtotales y total desde cada fila', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;

    component.items.set([
      { id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 34, unitPrice: 2.13 },
      { id: 2, fruitId: 1, fruit: 'Plátano', category: 'B', quantity: 20, unitPrice: 3 },
    ]);
    component.freightAmount.set(1.23);
    component.stowageAmount.set(1.23);
    component.changeQuantity(2, 5);

    expect(component.totalBoxes()).toBe(59);
    expect(component.itemTotal(component.items()[1])).toBe(75);
    expect(component.subtotal()).toBeCloseTo(147.42);
    expect(component.total()).toBeCloseTo(149.88);
  });

  it('actualiza solo la fila editada desde el control de cantidad', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.items.set([
      { id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 3, unitPrice: 10 },
      { id: 2, fruitId: 1, fruit: 'Plátano', category: 'C', quantity: 2, unitPrice: 8 },
    ]);
    const input = document.createElement('input');
    input.value = '45';

    component.changeQuantityInput(1, { target: input });

    expect(component.items()[0].quantity).toBe(45);
    expect(component.items()[1].quantity).toBe(2);
    expect(component.totalBoxes()).toBe(47);
  });

  it('actualiza el precio desde la fila y recalcula sus totales', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.items.set([{ id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 4, unitPrice: 10 }]);
    const input = document.createElement('input');
    input.value = '1234';

    component.changePrice(1, { target: input });

    expect(input.value).toBe('12.34');
    expect(component.items()[0].unitPrice).toBe(12.34);
    expect(component.itemTotal(component.items()[0])).toBeCloseTo(49.36);
    expect(component.subtotal()).toBeCloseTo(49.36);
  });

  it('envía el payload al endpoint de envíos y conserva el registro en consola', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const http = TestBed.inject(HttpTestingController);
    const consoleSpy = vi.spyOn(console, 'log');
    component.form.patchValue({ client: '1', freight: '12.33', stowage: '5' });
    component.freightAmount.set(12.33);
    component.stowageAmount.set(5);
    component.items.set([{ id: 1, fruitId: 1, fruit: 'Plátano', category: 'A', quantity: 10, unitPrice: 56 }]);

    component.save();

    const request = http.expectOne('/api/envio/store');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      id_cliente: 1,
      fecha_envio: component.today,
      cantidad_total_cajas: 10,
      costo_flete: 12.33,
      costo_estiba: 5,
      subtotal: 560,
      total: 577.33,
      detalles: [{ id_fruta: 1, categoria: 'A', cantidad_cajas: 10, precio_por_caja: 56, subtotal: 560 }],
    });
    expect(consoleSpy).toHaveBeenCalled();
    request.flush([[{ error: 0, mensa: 'Envío guardado correctamente.' }]]);
    expect(component.saving()).toBe(false);
    http.verify();
  });

  it('muestra errores visibles y no envía el formulario cuando faltan datos requeridos', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    const http = TestBed.inject(HttpTestingController);

    component.save();
    fixture.detectChanges();

    expect(component.errorFor('client')).toBe('Selecciona un cliente.');
    expect(component.errorFor('freight')).toContain('Ingresa el costo de flete');
    expect(component.errorFor('stowage')).toContain('Ingresa el costo de estiba');
    expect(component.errorFor('items')).toBe('Agrega al menos una fruta al envío.');
    expect(fixture.nativeElement.querySelector('#shipment-client')?.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#shipment-items-error')?.textContent).toContain('Agrega al menos una fruta');
    expect(fixture.nativeElement.querySelector('#shipment-client-status')?.classList.contains('field-error')).toBe(true);
    expect(fixture.nativeElement.querySelector('.form-message')?.textContent).toContain('Revisa los campos marcados');
    http.expectNone('/api/envio/store');
    http.verify();
  });

  it('muestra un estado vacío cuando no hay clientes o frutas disponibles', async () => {
    const fixture = await createPage();
    const component = fixture.componentInstance as any;
    component.clients.set([]);
    component.fruits.set([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aún no hay clientes registrados.');
    expect(fixture.nativeElement.textContent).toContain('Aún no hay frutas registradas.');
    expect(fixture.nativeElement.querySelector('#shipment-client')?.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('#shipment-fruit')?.disabled).toBe(true);
  });
});
