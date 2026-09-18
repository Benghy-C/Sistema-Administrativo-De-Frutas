import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface PettyCashExpense {
  id: number;
  dateTime: string;
  description: string;
  amount: number;
}

export interface CreatePettyCashExpenseRequest {
  s_monto: number;
  s_desc: string;
  s_id_user: number;
  s_fecha: string;
}

interface BackendExpense {
  id?: unknown;
  descri?: unknown;
  monto?: unknown;
  fecha_regi?: unknown;
}

export interface CreatePettyCashExpenseResponse {
  mensa?: unknown;
  error?: unknown;
  numid?: unknown;
}

@Injectable({ providedIn: 'root' })
export class PettyCashService {
  private readonly http = inject(HttpClient);

  listExpenses(date: string): Observable<PettyCashExpense[]> {
    return this.http.post<BackendExpense[][]>('/api/cajachica/show', {
      s_fecha_ini: `${date} 00:00:00`,
      s_fecha_fin: `${date} 23:59:59.999999`,
    }).pipe(
      map((response) => (response[0] ?? []).map((expense) => this.toExpense(expense))),
    );
  }

  listAllExpenses(): Observable<PettyCashExpense[]> {
    return this.http.get<any[][]>('/api/cajachica/index').pipe(
      map((response) => (response[0] ?? []).map((expense) => ({
        id: 0,
        dateTime: String(expense.fecha_registro ?? ''),
        description: String(expense.descripcion ?? '').trim(),
        amount: this.toNumber(expense.mmonto),
      }))),
    );
  }

  createExpense(request: CreatePettyCashExpenseRequest): Observable<CreatePettyCashExpenseResponse> {
    return this.http.post<CreatePettyCashExpenseResponse[][]>('/api/cajachica/store', request).pipe(
      map((response) => {
        const result = response[0]?.[0];
        if (!result) throw new Error('El servicio de Caja Chica devolvió una respuesta inválida.');
        return result;
      }),
    );
  }

  private toExpense(expense: BackendExpense): PettyCashExpense {
    return {
      id: this.toNumber(expense.id),
      dateTime: String(expense.fecha_regi ?? ''),
      description: String(expense.descri ?? '').trim(),
      amount: this.toNumber(expense.monto),
    };
  }

  private toNumber(value: unknown): number {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }
}
