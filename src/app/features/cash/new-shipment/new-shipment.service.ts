import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { formatShipmentNumber } from '../shipments/shipment-number';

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
  numero_envio?: string;
  error?: number;
  mensa?: string;
  mensaje?: string;
  numid?: number;
  estado?: number;
  version?: number;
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
  private readonly auth = inject(AuthService);

  pendingPayload(): ShipmentPayload | null {
    return this.readPending()?.payload ?? null;
  }

  isRetry(payload: ShipmentPayload): boolean {
    const pending = this.readPending();
    return !!pending && JSON.stringify(pending.payload) === JSON.stringify(payload);
  }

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
    const pending = this.readPending();
    if (pending && !this.isRetry(payload)) {
      throw new Error('Hay un envío sin confirmar. Reintenta ese envío antes de registrar otro.');
    }
    const saved = pending ?? { payload, request };
    localStorage.setItem(this.pendingKey(), JSON.stringify(saved));

    return this.http.post<ShipmentResponse[][]>('/api/venta/store', saved.request).pipe(
      map((response) => {
        const result = response?.[0]?.[0];

        if (!result || result.error == null || !Number.isInteger(Number(result.error))) {
          throw new Error('El servicio de envíos devolvió una respuesta inválida.');
        }

        if (Number(result.error) === 0 && (!Number.isInteger(Number(result.numid)) || Number(result.numid) <= 0)) {
          throw new Error('El servicio no confirmó el identificador del envío.');
        }
        localStorage.removeItem(this.pendingKey());
        return { ...result, codigoVenta: Number(result.error) === 0
          ? result.numero_envio ?? formatShipmentNumber(Number(result.numid)) : undefined };
      }),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 422) {
          localStorage.removeItem(this.pendingKey());
        }
        return throwError(() => error);
      }),
    );
  }

  private pendingKey(): string {
    return `sistema-frutas.envio-pendiente.${this.auth.currentUser()?.id ?? 'sin-sesion'}`;
  }

  private readPending(): { payload: ShipmentPayload; request: SaleRequest } | null {
    const raw = localStorage.getItem(this.pendingKey());
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      if (!saved?.request?.s_codigo || !Array.isArray(saved?.payload?.detalles)) {
        throw new Error('No se pudo recuperar el envío pendiente.');
      }
      return saved;
    } catch {
      throw new Error('No se pudo recuperar el envío pendiente. Revisa los envíos antes de volver a guardarlo.');
    }
  }
}
