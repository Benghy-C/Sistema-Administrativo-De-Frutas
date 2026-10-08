import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NewShipmentService, ShipmentPayload } from './new-shipment.service';

describe('NewShipmentService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(NewShipmentService),
      http: TestBed.inject(HttpTestingController),
    };
  }
  function payload(): ShipmentPayload {
    return {
      id_cliente: 1,
      fecha_envio: '2026-10-08',
      cantidad_total_cajas: 2,
      costo_flete: 0,
      costo_estiba: 0,
      subtotal: 24,
      total: 24,
      detalles: [
        { id_fruta: 1, categoria: 'B', cantidad_cajas: 2, precio_por_caja: 12, subtotal: 24 },
      ],
    };
  }
  it('envía cero para calidades no seleccionadas, sin inventar cajas A', () => {
    const { service, http } = setup();
    service.createShipment(payload()).subscribe((result) => expect(result.error).toBe(101));
    const request = http.expectOne('/api/venta/store');
    expect(request.request.body.s_cantA).toBe(0);
    expect(request.request.body.s_cantB).toBe(2);
    expect(request.request.body.s_precioB).toBe(12);
    expect(request.request.body.detalles).toBeUndefined();
    request.flush([[{ error: 101, mensa: 'La cantidad del A no es válido' }]]);
    http.verify();
  });
  it('rechaza respuestas que no confirman el resultado de la venta', () => {
    const { service, http } = setup();
    let failed = false;
    service.createShipment(payload()).subscribe({
      next: () => {
        throw new Error('No debe confirmar éxito');
      },
      error: () => (failed = true),
    });
    http.expectOne('/api/venta/store').flush([]);
    expect(failed).toBe(true);
    http.verify();
  });
  it('no divide varias frutas en ventas parciales', () => {
    const { service, http } = setup();
    const value = payload();
    value.detalles.push({ ...value.detalles[0], id_fruta: 2 });
    expect(() => service.createShipment(value)).toThrow('una sola fruta');
    http.expectNone('/api/venta/store');
    http.verify();
  });
});
