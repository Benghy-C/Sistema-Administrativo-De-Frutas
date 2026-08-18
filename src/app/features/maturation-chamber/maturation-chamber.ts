import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface MaturationLot {
  lote: string;
  pedido: string;
  proveedor: string;
  frutas: string;
  cantidad: number;
  fecha_ingreso: string;
  tiempo_texto: string;
  progreso: number;
}

export interface MaturationStats {
  lotes_registrados: number;
  total_cajas: number;
  categoria_a: number;
  categoria_b: number;
  categoria_c: number;
}

export interface Proveedor {
  id: number;
  nombre: string;
  estado: number;
}

@Injectable({
  providedIn: 'root'
})
export class MaturationChamberService {

  private readonly http = inject(HttpClient);
  private apiUrl = '/api/maduracion'; 

  getStats(): Observable<MaturationStats> {
    return this.http.get<any>(`${this.apiUrl}/estadisticas`).pipe(
      map(response => {
        return Array.isArray(response) && response.length > 0 ? response[0] : response;
      })
    );
  }

  getLots(filtros?: any): Observable<MaturationLot[]> {
    let params = new HttpParams();
    if (filtros) {
      if (filtros.buscar) params = params.set('buscar', filtros.buscar);
      if (filtros.fecha) params = params.set('fecha', filtros.fecha);
      if (filtros.proveedor) params = params.set('proveedor', filtros.proveedor);
    }

    return this.http.get<MaturationLot[][]>(`${this.apiUrl}/listar`, { params }).pipe(
      map((response) => response[0] ?? [])
    );
  }

  getProveedores(): Observable<Proveedor[]> {
    return this.http.get<Proveedor[][]>('/api/provedor/index').pipe(
      map((response) => (response[0] ?? []).filter((provider) => provider.estado === 1))
    );
  }
}