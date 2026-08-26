import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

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
    const consoleSpy = spyOn(console, 'log');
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
});
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
