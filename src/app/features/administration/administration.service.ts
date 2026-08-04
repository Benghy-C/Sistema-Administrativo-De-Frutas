import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface ProviderRecord {
  id: number;
  nombre: string;
  cel: string;
  telefono: string;
  correo: string;
  descripcion: string;
  estado: number;
  fecha_inscripcion?: string;
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  identificador: string;
}

export interface BackendMessage {
  mensaje?: string;
  mensa?: string;
  error?: number | string;
  numid?: number;
}

@Injectable({ providedIn: 'root' })
export class AdministrationService {
  private readonly http = inject(HttpClient);

  listProviders(): Observable<ProviderRecord[][]> {
    return this.http.get<ProviderRecord[][]>('/api/provedor/index');
  }

  createProvider(payload: {
    s_nombre: string;
    s_cel: string;
    s_telefono: string;
    s_correo: string;
    s_descripcion: string;
  }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/provedor/store', payload);
  }

  changeProviderStatus(id: number): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/provedor/cambiar-estado', { s_id: id });
  }

  listUsers(): Observable<UserRecord[][]> {
    return this.http.post<UserRecord[][]>('/api/auth/listar-usuarios', { s_nada: 'listar' });
  }
}
