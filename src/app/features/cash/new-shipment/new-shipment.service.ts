import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface ShipmentPayload {
  id_cliente: number | null;
  fecha_envio: string;
  cantidad_total_cajas: number;
  costo_flete: number;
  costo_estiba: number;
  subtotal: number;
  total: number;
  detalles: Array<{
    id_fruta: number;
    categoria: string;
    cantidad_cajas: number;
    precio_por_caja: number;
    subtotal: number;
  }>;
}

export interface ShipmentResponse {
  codigoVenta?: string;
  error?: number;
  mensa?: string;
  mensaje?: string;
  numid?: number;
}

export interface SaleRequest {
  s_codigo: string;
  s_idClie: number;
  s_cantiVen: number;
  s_totalVen: string;
  s_flete: number;
  s_estiva: number;
  s_fecha: string;
  s_id_fru: number;
  s_subtotal: number;
  s_cantA: number;
  s_cantB: number;
  s_cantC: number;
  s_precioA: number;
  s_precioB: number;
  s_precioC: number;
}

@Injectable({ providedIn: 'root' })
export class NewShipmentService {
  private readonly http = inject(HttpClient);

  createShipment(payload: ShipmentPayload): Observable<ShipmentResponse> {
    const first = payload.detalles[0];
    if (
      !first ||
      !payload.id_cliente ||
      payload.detalles.some((item) => item.id_fruta !== first.id_fruta)
    ) {
      throw new Error('El servicio admite una sola fruta por envío.');
    }
    const quantities = { A: 0, B: 0, C: 0 };
    const prices = { A: 0, B: 0, C: 0 };
    for (const item of payload.detalles) {
      const category = item.categoria as keyof typeof quantities;
      if (
        !['A', 'B', 'C'].includes(category) ||
        !Number.isInteger(item.cantidad_cajas) ||
        item.cantidad_cajas <= 0 ||
        !Number.isFinite(item.precio_por_caja) ||
        item.precio_por_caja <= 0
      ) {
        throw new Error('Revisa las cantidades y los precios del envío.');
      }
      if (quantities[category] && prices[category] !== item.precio_por_caja) {
        throw new Error('Cada calidad debe tener un único precio por caja.');
      }
      quantities[category] += item.cantidad_cajas;
      prices[category] = item.precio_por_caja;
    }
    const request: SaleRequest = {
      s_codigo: `V-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      s_idClie: payload.id_cliente,
      s_cantiVen: quantities.A + quantities.B + quantities.C,
      s_totalVen: payload.total.toFixed(2),
      s_flete: payload.costo_flete,
      s_estiva: payload.costo_estiba,
      s_fecha: payload.fecha_envio,
      s_id_fru: first.id_fruta,
      s_subtotal: payload.subtotal,
      s_cantA: quantities.A,
      s_cantB: quantities.B,
      s_cantC: quantities.C,
      s_precioA: prices.A,
      s_precioB: prices.B,
      s_precioC: prices.C,
    };
    return this.http.post<ShipmentResponse[][]>('/api/venta/store', request).pipe(
      map((response) => {
        const result = response?.[0]?.[0];

        if (!result || result.error == null || !Number.isInteger(Number(result.error))) {
          throw new Error('El servicio de envíos devolvió una respuesta inválida.');
        }

        return { ...result, codigoVenta: request.s_codigo };
      }),
    );
  }
}
