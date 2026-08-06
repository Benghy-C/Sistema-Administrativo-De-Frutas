import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';

import { AuthenticatedUser, AuthError, LoginCredentials } from '../models/auth.models';

interface BackendLoginRequest {
  p_email: string;
  p_password: string;
}

interface BackendUser {
  id?: unknown;
  nombre?: unknown;
  email?: unknown;
  correo?: unknown;
}

interface BackendLoginError {
  error?: unknown;
}

type BackendLoginResponse = BackendUser[] | BackendLoginError;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly loginUrl = '/api/auth/login';
  private readonly userNameStorageKey = 'sistema-frutas.authenticated-user-name';
  private readonly userIdStorageKey = 'sistema-frutas.authenticated-user-id';
  private readonly userEmailStorageKey = 'sistema-frutas.authenticated-user-email';
  private readonly user = signal<AuthenticatedUser | null>(this.restoreUser());

  readonly currentUser = this.user.asReadonly();

  login(credentials: LoginCredentials): Observable<AuthenticatedUser> {
    const request: BackendLoginRequest = {
      p_email: credentials.email,
      p_password: credentials.password,
    };

    return this.http.post<BackendLoginResponse>(this.loginUrl, request).pipe(
      map((response) => this.parseResponse(response)),
      tap((user) => this.saveUser(user)),
      catchError((error: unknown) => this.normalizeError(error)),
    );
  }

  logout(): void {
    this.user.set(null);
    sessionStorage.removeItem(this.userNameStorageKey);
    sessionStorage.removeItem(this.userIdStorageKey);
    sessionStorage.removeItem(this.userEmailStorageKey);
  }

  updateCurrentUser(user: Pick<AuthenticatedUser, 'name' | 'email'>): void {
    const current = this.user();
    if (!current) return;
    this.saveUser({ ...current, ...user });
  }

<<<<<<< HEAD
  private parseResponse(response: BackendLoginResponse): AuthenticatedUser {
    if (Array.isArray(response) && typeof response[0]?.nombre === 'string') {
      return { name: response[0].nombre };
=======
  private parseResponse(response: any): AuthenticatedUser {
    if (response && response.token && response.cliente) {
      const cliente = response.cliente as BackendUser;
      const id = Number(cliente.id);
      return {
        name: String(cliente.nombre ?? ''),
        ...(Number.isFinite(id) ? { id } : {}),
        ...((cliente.email ?? cliente.correo) ? { email: String(cliente.email ?? cliente.correo) } : {}),
      };
>>>>>>> f26cf3e27f3ffffe1d0919c27ca9567cbdfe000c
    }
    if (response && response.mensaje) {
      throw new AuthError('invalid-credentials');
    }

    throw new AuthError('unexpected-response');
  }

  private normalizeError(error: unknown): Observable<never> {
    if (error instanceof AuthError) {
      return throwError(() => error);
    }

    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return throwError(() => new AuthError('server-unavailable'));
      }

      if (error.status === 401) {
        return throwError(() => new AuthError('invalid-credentials'));
      }
    }

    return throwError(() => new AuthError('unexpected-response'));
  }

  private saveUser(user: AuthenticatedUser): void {
    this.user.set(user);
    sessionStorage.setItem(this.userNameStorageKey, user.name);
    if (user.id !== undefined) sessionStorage.setItem(this.userIdStorageKey, String(user.id));
    if (user.email) sessionStorage.setItem(this.userEmailStorageKey, user.email);
  }

  private restoreUser(): AuthenticatedUser | null {
    const name = sessionStorage.getItem(this.userNameStorageKey)?.trim();
    if (!name) return null;
    const id = Number(sessionStorage.getItem(this.userIdStorageKey));
    const email = sessionStorage.getItem(this.userEmailStorageKey)?.trim();
    return { name, ...(Number.isFinite(id) ? { id } : {}), ...(email ? { email } : {}) };
  }
}
