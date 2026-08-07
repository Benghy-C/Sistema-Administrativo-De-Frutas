import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { Order, OrderStatus } from './order.models';

interface BackendOrder {
  id?: unknown;
  codigo_compra?: unknown;
  fecha?: unknown;
  nombre?: unknown;
  precio_total?: unknown;
  estado?: unknown;
}

interface ChangeOrderStatusResponse {
  error?: unknown;
  mensa?: unknown;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);

  listOrders(): Observable<Order[]> {
    return this.http.get<BackendOrder[][]>('/api/compra/index').pipe(
      map((response) => (response[0] ?? []).map((order) => this.toOrder(order))),
    );
  }

  changeOrderStatus(orderId: number, userId: number): Observable<ChangeOrderStatusResponse> {
    return this.http.post<ChangeOrderStatusResponse[][]>('/api/compra/editar-estado', {
      s_id_compra: orderId,
      s_id_user: userId,
    }).pipe(
      map((response) => response[0]?.[0] ?? {}),
    );
  }

  private toOrder(order: BackendOrder): Order {
    return {
      id: Number(order.id),
      code: String(order.codigo_compra ?? ''),
      date: String(order.fecha ?? '').slice(0, 10),
      provider: String(order.nombre ?? ''),
      total: Number(order.precio_total ?? 0),
      status: this.toStatus(order.estado),
    };
  }

  private toStatus(status: unknown): OrderStatus {
    return Number(status) === 1 ? 'Completado' : 'Anulado';
  }
}
