import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NewOrderPage } from './new-order-page';

describe('Carga del editor de pedidos', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [NewOrderPage], providers: [
    provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
    { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '23' }) } } },
  ] }));

  it('abre el editor sin esperar los datos y recupera todo en una petición', () => {
    const fixture = TestBed.createComponent(NewOrderPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Editar pedido');
    expect(fixture.nativeElement.querySelector('app-order-editor-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    http.expectNone('/api/provedor/index');
    http.expectNone('/api/fruta/listar');
    http.expectOne('/api/compra/23/edicion').flush({
      providers: [{ id: 1, nombre: 'Proveedor', estado: 1 }], fruits: [{ id: 1, descripcion: 'Plátano' }],
      order: [{ id: 23, nombre: 'Proveedor', fecha: '2026-10-06', precio_total: 25, costo_adicional: 0, estado: 1 }],
      items: [{ fruta: 'Plátano', cantidad: 5, canta: 5, cantb: 0, cantc: 0, precioa: 5, preciob: 0, precioc: 0 }],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-order-editor-skeleton')).toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
    expect((fixture.componentInstance as any).editingOrder().id).toBe(23);
    expect((fixture.componentInstance as any).orderProducts()[0].priceA).toBe(5);
    http.verify();
  });

  it('no permite crear un pedido si falla la lectura de edición', () => {
    const fixture = TestBed.createComponent(NewOrderPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/compra/23/edicion').flush({}, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    (fixture.componentInstance as any).saveOrder();
    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar el pedido');
    http.expectNone('/api/compra/store');
    http.expectNone('/api/compra/update');
    http.verify();
  });
});
