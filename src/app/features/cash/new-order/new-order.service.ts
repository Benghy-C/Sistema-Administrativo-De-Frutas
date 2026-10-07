import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { InitialEditorService } from '../../../core/services/initial-editor.service';
import { BackendOrderDetail, BackendOrderDetailItem, OrdersService } from '../orders/orders.service';

export interface OrderProvider {
  id: number;
  nombre: string;
  estado: number;
}

export interface OrderFruit {
  id: number;
  descripcion: string;
}

interface EditorResponse {
  providers: OrderProvider[]; fruits: OrderFruit[];
  order: BackendOrderDetail[]; items: BackendOrderDetailItem[];
}

export interface CreateOrderRequest {
  s_codigo: string;
  s_id_provedor: number;
  s_fecha: string;
  s_observacion: string;
  s_total: number;
  s_cost_adi: number;
  s_id_fru: number;
  s_cantidad: number;
  s_subtotal: number;
  s_cantA: number;
  s_cantB: number;
  s_cantC: number;
  s_precioA?: number;
  s_precioB?: number;
  s_precioC?: number;
}

export interface UpdateOrderRequest extends CreateOrderRequest {
  s_id_compra: number;
  s_estado: number;
}

export interface CreateOrderResponse {
  mensa: string;
  error: number;
  numid: number;
}

@Injectable({ providedIn: 'root' })
export class NewOrderService {
  private readonly http = inject(HttpClient);
  private readonly orders = inject(OrdersService);
  private readonly auth = inject(AuthService);
  private readonly initialEditor = inject(InitialEditorService);

  loadEditor(id: number) {
    const initial = this.initialEditor.take(this.auth.accessToken, id) as EditorResponse | null;
    const response = initial ? of(initial) : this.http.get<EditorResponse>(`/api/compra/${id}/edicion`);
    return response.pipe(
      map((response) => ({
        providers: response.providers.filter((provider) => provider.estado === 1),
        fruits: response.fruits.filter((fruit) => this.normalizeFruitName(fruit.descripcion) === 'platano'),
        order: this.orders.mapDetail(response),
      })),
    );
  }

  listActiveProviders(): Observable<OrderProvider[]> {
    return this.http.get<OrderProvider[][]>('/api/provedor/index').pipe(
      map((response) => (response[0] ?? []).filter((provider) => provider.estado === 1)),
    );
  }

  listOrderFruits(): Observable<OrderFruit[]> {
    return this.http.post<OrderFruit[][]>('/api/fruta/listar', {}).pipe(
      map((response) =>
        (response[0] ?? []).filter(
          (fruit) => this.normalizeFruitName(fruit.descripcion) === 'platano',
        ),
      ),
    );
  }

  createOrder(order: CreateOrderRequest): Observable<CreateOrderResponse> {
    return this.http.post<CreateOrderResponse[][]>('/api/compra/store', order).pipe(
      map((response) => {
        const result = response[0]?.[0];
        if (!result) {
          throw new Error('El servicio de compras devolvió una respuesta inválida.');
        }

        return result;
      }),
    );
  }

  updateOrder(order: UpdateOrderRequest): Observable<CreateOrderResponse> {
    return this.http.post<CreateOrderResponse[][]>('/api/compra/update', order).pipe(
      map((response) => {
        const result = response[0]?.[0];
        if (!result) {
          throw new Error('El servicio de compras devolvió una respuesta inválida.');
        }

        return result;
      }),
    );
  }

  private normalizeFruitName(name: string): string {
    return name
      .trim()
      .toLocaleLowerCase('es-PE')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
}
