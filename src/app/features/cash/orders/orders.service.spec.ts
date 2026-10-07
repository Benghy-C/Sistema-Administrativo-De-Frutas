import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OrdersService } from './orders.service';

describe('Detalle de pedidos', () => {
  it('carga cabecera y precios con una sola petición', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(OrdersService);
    const http = TestBed.inject(HttpTestingController);
    service.getOrderDetail(23).subscribe((detail) => {
      expect(detail.id).toBe(23);
      expect(detail.extraCost).toBe(4);
      expect(detail.items[0].priceA).toBe(5);
      expect(detail.items[0].priceB).toBe(17);
      expect(detail.items[0].priceC).toBe(14.5);
    });
    const request = http.expectOne('/api/compra/detalle');
    expect(request.request.body).toEqual({ s_id_compra: 23 });
    request.flush({
      order: [{ id: 23, codigo_compra: 'P-23', costo_adicional: '4', estado: 1 }],
      items: [{ fruta: 'Plátano', precioa: '5', preciob: '17', precioc: '14.5' }],
    });
    http.expectNone('/api/compra/show');
    http.expectNone('/api/compra/one-frutas');
    http.verify();
  });
});
