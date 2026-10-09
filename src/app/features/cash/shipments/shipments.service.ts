import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { SaleRequest } from '../new-shipment/new-shipment.service';

export interface ShipmentRecord {
  pk_venta: number;
  codigo_venta: string;
  numero_envio?: string;
  cliente: string | null;
  id_clie: number;
  cant_ven: number;
  total_ven: number | string;
  cost_flete: number | string;
  cost_estiva: number | string;
  estado: number;
  fecha_registro: string;
}

export interface ShipmentDetail {
  venta: ShipmentRecord;
  version: number;
  trazabilidad: boolean;
  detalles: Array<{
    pk_ventadeta: number; futra_id: number; fruta: string;
    canta: number; cantb: number; cantc: number;
    precia: number | string | null; precib: number | string | null; precic: number | string | null;
    subtotal: number | string;
  }>;
  lotes: Array<{ id: number; lote: string; calidad: string; cantidad: number; devuelta: number }>;
  historial: Array<{ id: number; accion: string; motivo: string; usuario_id: number; created_at: string }>;
}

export interface ShipmentPage {
  data: ShipmentRecord[];
  current_page: number;
  last_page: number;
  total: number;
  resumen: { envios: number; cajas: number; registrados: number; cancelados: number };
}

export type ShipmentAction = 'rectificar' | 'cancelar' | 'devolver';
export interface ShipmentChange {
  operacion: string;
  version: number;
  motivo: string;
  devoluciones?: Array<{ id: number; cantidad: number }>;
  devolucion_confirmada?: boolean;
  salida_confirmada?: boolean;
  envio?: SaleRequest;
}

interface PendingChange { id: number; action: ShipmentAction; data: ShipmentChange }

@Injectable({ providedIn: 'root' })
export class ShipmentsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  list(filters: Record<string, string | number>): Observable<ShipmentPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '') params = params.set(key, value);
    }
    return this.http.get<ShipmentPage>('/api/venta', { params });
  }

  detail(id: number): Observable<ShipmentDetail> {
    return this.http.get<ShipmentDetail>(`/api/venta/${id}`);
  }

  pending(): PendingChange | null {
    const saved = localStorage.getItem(this.key());
    if (!saved) return null;
    const pending = JSON.parse(saved);
    if (!pending?.data?.operacion || !Number.isInteger(pending?.id)
      || !['rectificar', 'cancelar', 'devolver'].includes(pending.action)) {
      throw new Error('No se pudo recuperar el cambio pendiente. Consulta el envío antes de continuar.');
    }
    return pending;
  }

  change(id: number, action: ShipmentAction, data: ShipmentChange): Observable<unknown> {
    const pending = this.pending();
    const request = { id, action, data };
    if (pending && JSON.stringify(pending) !== JSON.stringify(request)) {
      throw new Error('Hay un cambio sin confirmar. Reinténtalo antes de guardar otro.');
    }
    localStorage.setItem(this.key(), JSON.stringify(request));
    return this.http.post<{ version: number; mensaje: string }>(`/api/venta/${id}/${action}`, data).pipe(
      map(response => {
        if (!Number.isInteger(response?.version) || response.version <= data.version) {
          throw new Error('El servicio no confirmó el cambio. Reintenta la operación pendiente.');
        }
        return response;
      }),
      tap(() => localStorage.removeItem(this.key())),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && [409, 422].includes(error.status)) {
          localStorage.removeItem(this.key());
        }
        return throwError(() => error);
      }),
    );
  }

  private key(): string {
    return `sistema-frutas.cambio-envio.${this.auth.currentUser()?.id ?? 'sin-sesion'}`;
  }
}
