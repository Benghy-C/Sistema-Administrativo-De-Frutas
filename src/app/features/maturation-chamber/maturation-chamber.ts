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

export interface MaturationStockLot extends MaturationLot {
  tipoA: number;
  tipoB: number;
  tipoC: number;
}

export interface MaturationStats {
  lotesRegistrados: number;
  totalCajas: number;
  categoriaA: number;
  categoriaB: number;
  categoriaC: number;
}

export interface MaturationLotDetail {
  id: number;
  camaraId?: number;
  codigo: string;
  cantidad: number;
  cantidadOriginal?: number;
  fruta: string;
  tipoA: number;
  tipoB: number;
  tipoC: number;
  fecha: string;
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

interface BackendMaturationStockLot extends BackendMaturationLot {
  tipoa?: unknown;
  tipob?: unknown;
  tipoc?: unknown;
}

interface BackendMaturationStats {
  cantidada?: unknown;
  cantidadb?: unknown;
  cantidadc?: unknown;
  totallotes?: unknown;
}

interface BackendMaturationLotDetail {
  id?: unknown;
  camara_id?: unknown;
  codigo?: unknown;
  cantidad?: unknown;
  cantidad_original?: unknown;
  fruta?: unknown;
  tipoa?: unknown;
  tipob?: unknown;
  tipoc?: unknown;
  fecha?: unknown;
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

  getStockLots(): Observable<MaturationStockLot[]> {
    return this.http.get<BackendMaturationStockLot[][]>('/api/camara/index').pipe(
      map((response) => {
        if (!Array.isArray(response?.[0])) {
          throw new Error('No se pudo obtener el stock de Cámara.');
        }

        return response[0].map((lot) => {
          const quantities = [lot.tipoa, lot.tipob, lot.tipoc];
          if (quantities.some((value) =>
            value === null || value === undefined || value === '' ||
            !Number.isInteger(Number(value)) || Number(value) < 0
          )) {
            throw new Error('El lote no contiene cantidades válidas por calidad.');
          }

          return {
            id: this.toNumber(lot.id),
            codigo: String(lot.codigo ?? '—'),
            proveedor: String(lot.provedor ?? '—'),
            fruta: String(lot.fruta ?? '—'),
            cantidad: this.toNumber(lot.cantidad),
            fecha: String(lot.fecha ?? ''),
            estado: this.toNumber(lot.estado),
            tipoA: Number(lot.tipoa),
            tipoB: Number(lot.tipob),
            tipoC: Number(lot.tipoc),
          };
        });
      }),
    );
  }

  getLotDetail(lotId: number): Observable<MaturationLotDetail> {
    return this.http.post<BackendMaturationLotDetail[][]>('/api/camara/one-lote', { p_id_lote: lotId }).pipe(
      map((response) => {
        const lot = response?.[0]?.[0];
        if (!lot) {
          throw new Error('El servicio no devolvió el detalle del lote.');
        }

        return {
          id: this.toNumber(lot.id),
          ...(lot.camara_id == null ? {} : { camaraId: this.toNumber(lot.camara_id) }),
          codigo: String(lot.codigo ?? '—'),
          cantidad: this.toNumber(lot.cantidad),
          fruta: String(lot.fruta ?? '—'),
          ...(lot.cantidad_original == null ? {} : { cantidadOriginal: this.toNumber(lot.cantidad_original) }),
          tipoA: this.toNumber(lot.tipoa),
          tipoB: this.toNumber(lot.tipob),
          tipoC: this.toNumber(lot.tipoc),
          fecha: String(lot.fecha ?? ''),
        };
      }),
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
