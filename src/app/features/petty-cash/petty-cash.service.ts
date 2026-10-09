import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';

export interface PettyCashExpense {
  id: number; dateTime: string; description: string; amount: number;
  categoryId?: number | null; category?: string; responsible?: string;
}
export interface CreatePettyCashExpenseRequest {
  s_monto: number; s_desc: string; s_fecha: string; categoria_id: number; operacion: string;
}
export interface CreatePettyCashExpenseResponse { mensa: string; error: number; numid: number; }
export interface ExpenseFilters { desde: string; hasta: string; buscar?: string; categoria_id?: string; }
@Injectable({ providedIn: 'root' })
export class PettyCashService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private key() { return 'florencia.gasto-pendiente.' + this.auth.currentUser()?.id; }
  pending(): CreatePettyCashExpenseRequest | null {
    const value = localStorage.getItem(this.key());
    if (!value) return null;
    const request = JSON.parse(value);
    if (!request.operacion || !request.categoria_id || !(request.s_monto > 0)) {
      throw new Error('No se pudo leer el gasto pendiente. No registres otro hasta revisar su confirmación.');
    }
    return request;
  }
  listExpenses(filters: ExpenseFilters | string): Observable<PettyCashExpense[]> {
    const values = typeof filters === 'string' ? { desde: filters, hasta: filters } : filters;
    return this.http.post<any[][]>('/api/cajachica/show', {
      s_fecha_ini: `${values.desde} 00:00:00`,
      s_fecha_fin: `${values.hasta} 23:59:59.999999`,
      ...(values.buscar ? { buscar: values.buscar } : {}),
      ...(values.categoria_id !== '' && values.categoria_id != null ? { categoria_id: Number(values.categoria_id) } : {}),
    }).pipe(map(response => (response[0] ?? []).map(item => this.expense(item))));
  }
  listAllExpenses(): Observable<PettyCashExpense[]> {
    return this.http.get<any[][]>('/api/cajachica/index').pipe(
      map(response => (response[0] ?? []).map(item => this.expense(item))),
    );
  }
  createExpense(request: CreatePettyCashExpenseRequest): Observable<CreatePettyCashExpenseResponse> {
    const key = this.key();
    const pending = this.pending();
    if (pending && JSON.stringify(pending) !== JSON.stringify(request)) {
      throw new Error('Hay un gasto pendiente de confirmar. Reinténtalo antes de registrar otro.');
    }
    localStorage.setItem(key, JSON.stringify(request));
    return this.http.post<CreatePettyCashExpenseResponse[][]>('/api/cajachica/store', request).pipe(
      map(response => {
        const result = response[0]?.[0];
        if (!result || Number(result.error) !== 0 || !(Number(result.numid) > 0)) {
          throw new Error('No se recibió la confirmación del gasto. Reintenta la misma operación.');
        }
        return result;
      }),
      tap(() => localStorage.removeItem(key)),
      catchError(error => {
        if (error?.status === 422) localStorage.removeItem(key);
        return throwError(() => error);
      }),
    );
  }
  private expense(item: any): PettyCashExpense {
    return {
      id: Number(item.id), dateTime: String(item.fecha_regi ?? ''),
      description: String(item.descri ?? ''), amount: Number(item.monto),
      categoryId: item.categoria_id == null ? null : Number(item.categoria_id),
      category: item.categoria ?? 'Sin clasificar', responsible: item.responsable ?? 'Sin responsable',
    };
  }
}
