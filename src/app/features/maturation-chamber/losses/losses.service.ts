import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

export interface LossRequest {
  camara_id: number;
  calidad: 'A' | 'B' | 'C';
  cantidad: number;
  fecha: string;
  motivo: string;
  operacion: string;
}

export interface LossRecord {
  id: number;
  camara_id: number;
  compra_id: number;
  lote: string;
  fruta: string;
  calidad: 'A' | 'B' | 'C';
  cantidad: number;
  fecha: string;
  motivo: string;
  responsable: string | null;
}

export interface LossPage {
  data: LossRecord[];
  current_page: number;
  last_page: number;
  total: number;
  resumen: { registros: number; cajas: number; a: number; b: number; c: number };
}

export function lossToday(): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function lossError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) return 'No tienes permiso para registrar pérdidas.';
    if (error.status === 404) return 'El lote ya no está disponible. Actualiza la consulta.';
    if ([409, 422].includes(error.status) && error.error?.errors) return Object.values(error.error.errors).flat().join(' ');
    if ([409, 422].includes(error.status)) return error.error?.message ?? 'Revisa los datos de la pérdida.';
    return 'No se pudo confirmar la respuesta. Reintenta la misma pérdida antes de registrar otra.';
  }
  return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}

@Injectable({ providedIn: 'root' })
export class LossesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  list(filters: Record<string, string | number>): Observable<LossPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '') params = params.set(key, value);
    }
    return this.http.get<LossPage>('/api/perdidas', { params });
  }

  pending(): LossRequest | null {
    const stored = localStorage.getItem(this.key());
    if (!stored) return null;
    const request = JSON.parse(stored) as LossRequest;
    if (!request.operacion || !Number.isInteger(request.camara_id)
      || !Number.isInteger(request.cantidad) || request.cantidad < 1
      || !['A', 'B', 'C'].includes(request.calidad)) {
      throw new Error('No se pudo recuperar la pérdida pendiente. Revisa el almacenamiento de esta sesión.');
    }
    return request;
  }

  create(request: LossRequest): Observable<{ id: number; mensaje: string }> {
    const key = this.key();
    const pending = this.pending();
    if (pending && JSON.stringify(pending) !== JSON.stringify(request)) {
      throw new Error('Hay una pérdida sin confirmar. Reinténtala desde la pestaña Pérdidas.');
    }
    localStorage.setItem(key, JSON.stringify(request));
    return this.http.post<{ id: number; mensaje: string }>('/api/perdidas', request).pipe(
      map(response => {
        if (!Number.isInteger(response?.id) || response.id < 1) {
          throw new Error('El servicio no confirmó el registro. Reintenta la misma pérdida.');
        }
        return response;
      }),
      tap(() => localStorage.removeItem(key)),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && [403, 404, 409, 422].includes(error.status)) {
          localStorage.removeItem(key);
        }
        return throwError(() => error);
      }),
    );
  }

  private key(): string {
    return `sistema-frutas.perdida.${this.auth.currentUser()?.id ?? 'sin-sesion'}`;
  }
}
