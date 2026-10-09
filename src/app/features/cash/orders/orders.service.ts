import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { InitialOrdersService } from '../../../core/services/initial-orders.service';

import { Order, OrderDetail, OrderDetailItem, OrderStatus } from './order.models';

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

export interface BackendOrderDetail {
  id?: unknown;
  codigo_compra?: unknown;
  fecha?: unknown;
  nombre?: unknown;
  precio_total?: unknown;
  estado?: unknown;
  costo_adicional?: unknown;
  observacion?: unknown;
}

export interface BackendOrderDetailItem {
  fruta?: unknown;
  descripcion?: unknown;
  cantidad?: unknown;
  precio_uni?: unknown;
  precio_sub_total?: unknown;
  cantdada?: unknown;
  canta?: unknown;
  cantdadb?: unknown;
  cantb?: unknown;
  cantdadc?: unknown;
  cantc?: unknown;
  precioa?: unknown;
  preciob?: unknown;
  precioc?: unknown;
}

export interface OrderListFilters {
  s_estado: number;
  s_fechaDesde: string;
  s_fechaHasta: string;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly initialOrders = inject(InitialOrdersService);

  listOrders(filters: OrderListFilters): Observable<Order[]> {
    const initial = this.initialOrders.take(this.auth.accessToken, filters.s_estado,
      filters.s_fechaDesde, filters.s_fechaHasta);
    if (initial) return of((initial as BackendOrder[]).map((order) => this.toOrder(order)));
    return this.http.post<BackendOrder[][]>('/api/compra/index', filters).pipe(
      map((response) => (response[0] ?? []).map((order) => this.toOrder(order))),
    );
  }

  changeOrderStatus(orderId: number, state: 0 | 1): Observable<ChangeOrderStatusResponse> {
    return this.http.post<ChangeOrderStatusResponse[][]>('/api/compra/editar-estado', {
      s_id_compra: orderId,
      s_estado: state,
    }).pipe(
      map((response) => response[0]?.[0] ?? {}),
    );
  }

  getOrderDetail(orderId: number): Observable<OrderDetail> {
    return this.http.post<{ order: BackendOrderDetail[]; items: BackendOrderDetailItem[] }>(
      '/api/compra/detalle', { s_id_compra: orderId },
    ).pipe(
      map((response) => this.mapDetail(response)),
    );
  }

  mapDetail({ order, items }: { order: BackendOrderDetail[]; items: BackendOrderDetailItem[] }): OrderDetail {
        const header = order[0];
        if (!header) {
          throw new Error('El servicio no devolvió el detalle del pedido.');
        }

        return {
          ...this.toOrder(header),
          extraCost: this.toNumber(header.costo_adicional),
          observations: String(header.observacion ?? '').trim(),
          items: items.map((item) => this.toOrderDetailItem(item)),
        };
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

  private toOrderDetailItem(item: BackendOrderDetailItem): OrderDetailItem {
    return {
      fruit: String(item.fruta ?? item.descripcion ?? '—'),
      quantity: this.toNumber(item.cantidad),
      unitPrice: this.toNullableNumber(item.precio_uni),
      qualityA: this.toNumber(item.cantdada ?? item.canta),
      qualityB: this.toNumber(item.cantdadb ?? item.cantb),
      qualityC: this.toNumber(item.cantdadc ?? item.cantc),
      priceA: this.toNullableNumber(item.precioa),
      priceB: this.toNullableNumber(item.preciob),
      priceC: this.toNullableNumber(item.precioc),
    };
  }

  private toNullableNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  private toNumber(value: unknown): number {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  private toStatus(status: unknown): OrderStatus {
    return Number(status) === 1 ? 'Completado' : 'Anulado';
  }
}
