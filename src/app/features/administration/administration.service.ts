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
  estado: number;
  roles?: RoleRecord[];
}

export interface RoleRecord { id: number; name: string; }

export interface ClientRecord {
  id_clie: number;
  nombre_clie: string;
  cel?: string;
  telefono?: string;
  correo?: string;
  descripcion?: string;
  estado?: number;
  fecha_inscripcion?: string | null;
}

export interface ContactPayload {
  s_nombre: string;
  s_cel: string;
  s_telefono: string;
  s_correo: string;
  s_descripcion: string;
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

  createProvider(payload: ContactPayload): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/provedor/store', payload);
  }

  updateProvider(payload: ContactPayload & { s_id: number }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/provedor/update', payload);
  }

  changeProviderStatus(id: number): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/provedor/cambiar-estado', { s_id: id });
  }

  listClients(): Observable<ClientRecord[][]> {
    return this.http.get<ClientRecord[][]>('/api/cliente/listar');
  }

  createClient(payload: ContactPayload): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/cliente/store', payload);
  }

  updateClient(payload: ContactPayload & { s_id: number }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/cliente/update', payload);
  }

  changeClientStatus(id: number): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/cliente/cambiar-estado', { s_id: id });
  }

  listUsers(): Observable<UserRecord[][]> {
    return this.http.post<UserRecord[][]>('/api/auth/listar-usuarios', { s_nada: 'listar' });
  }

  listRoles(): Observable<RoleRecord[]> {
    return this.http.get<RoleRecord[]>('/api/auth/roles');
  }

  createUser(payload: { s_nombre: string; s_email: string; s_password: string; s_password_confirmation: string; s_documento: string; s_id_rol: number }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/auth/make/user', payload);
  }

  updateUser(payload: { s_id: number; s_nombre: string; s_email: string; s_documento: string; s_id_rol: number }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/auth/update/user', payload);
  }

  changeUserStatus(id: number): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/auth/cambiar-estado/user', { s_id_user: id });
  }

  changeUserPassword(payload: { s_id_user: number; s_password: string; s_password_confirmation: string }): Observable<BackendMessage[][]> {
    return this.http.post<BackendMessage[][]>('/api/auth/cambiar-contra/user', payload);
  }
}
