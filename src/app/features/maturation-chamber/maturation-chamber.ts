import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface MaturationLot {
  id: number;
  codigo: string;
  proveedor: string;
  fruta: string;
  cantidad: number;
  fecha: string;
  estado: number;
}

export interface MaturationStats {
  lotesRegistrados: number;
  totalCajas: number;
  categoriaA: number;
  categoriaB: number;
  categoriaC: number;
}

export interface Proveedor {
  id: number;
  nombre: string;
  estado: number;
}

interface BackendMaturationLot {
  id?: unknown;
  codigo?: unknown;
  provedor?: unknown;
  fruta?: unknown;
  cantidad?: unknown;
  fecha?: unknown;
  estado?: unknown;
}

interface BackendMaturationStats {
  cantidada?: unknown;
  cantidadb?: unknown;
  cantidadc?: unknown;
  totallotes?: unknown;
}

@Injectable({ providedIn: 'root' })
export class MaturationChamberService {
  private readonly http = inject(HttpClient);

  getStats(): Observable<MaturationStats> {
    return this.http.get<BackendMaturationStats[][]>('/api/camara/cantidades').pipe(
      map((response) => {
        const values = response?.[0]?.[0] ?? {};
        const categoriaA = this.toNumber(values.cantidada);
        const categoriaB = this.toNumber(values.cantidadb);
        const categoriaC = this.toNumber(values.cantidadc);

        return {
          lotesRegistrados: this.toNumber(values.totallotes),
          totalCajas: categoriaA + categoriaB + categoriaC,
          categoriaA,
          categoriaB,
          categoriaC,
        };
      }),
    );
  }

  getLots(): Observable<MaturationLot[]> {
    return this.http.get<BackendMaturationLot[][]>('/api/camara/index').pipe(
      map((response) =>
        (response?.[0] ?? []).map((lot) => ({
          id: this.toNumber(lot.id),
          codigo: String(lot.codigo ?? '—'),
          proveedor: String(lot.provedor ?? '—'),
          fruta: String(lot.fruta ?? '—'),
          cantidad: this.toNumber(lot.cantidad),
          fecha: String(lot.fecha ?? ''),
          estado: this.toNumber(lot.estado),
        })),
      ),
    );
  }

  getProveedores(): Observable<Proveedor[]> {
    return this.http.get<Proveedor[][]>('/api/provedor/index').pipe(
      map((response) => (response?.[0] ?? []).filter((provider) => Number(provider.estado) === 1)),
    );
  }

  private toNumber(value: unknown): number {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : 0;
  }
}
