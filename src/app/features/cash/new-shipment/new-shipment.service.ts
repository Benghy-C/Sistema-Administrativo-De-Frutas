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
  error?: number;
  mensa?: string;
  mensaje?: string;
  numid?: number;
}

@Injectable({ providedIn: 'root' })
export class NewShipmentService {
  private readonly http = inject(HttpClient);

  createShipment(payload: ShipmentPayload): Observable<ShipmentResponse> {
    return this.http.post<ShipmentResponse[][]>('/api/envio/store', payload).pipe(
      map((response) => {

        console.log('Response from createShipment:', response);
        const result = response[0]?.[0];


        if (!result) {
          throw new Error('El servicio de envíos devolvió una respuesta inválida.');
        }

        return result;
      }),
    );
  }
}
