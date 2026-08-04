import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface OrderProvider {
  id: number;
  nombre: string;
  estado: number;
}

@Injectable({ providedIn: 'root' })
export class NewOrderService {
  private readonly http = inject(HttpClient);

  listActiveProviders(): Observable<OrderProvider[]> {
    return this.http.get<OrderProvider[][]>('/api/provedor/index').pipe(
      map((response) => (response[0] ?? []).filter((provider) => provider.estado === 1)),
    );
  }
}
