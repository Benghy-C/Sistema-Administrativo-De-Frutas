import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { AuthenticatedUser, AuthError, LoginCredentials } from '../models/auth.models';
import { DOCUMENT } from '@angular/common';
import { InitialOrders, InitialOrdersService } from './initial-orders.service';
import { InitialEditorService } from './initial-editor.service';
import { ReadRequestCache } from './read-request-cache.service';
import { loadingGeometryKey } from '../loading-geometry';

interface AuthSession {
  token: string;
  expiresAt: string;
  user: AuthenticatedUser;
}

interface BackendLoginResponse {
  token: string;
  expires_at: string;
  cliente: { id: number; nombre: string; email: string; roles: string[]; permissions: string[] };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly initialOrders = inject(InitialOrdersService);
  private readonly initialEditor = inject(InitialEditorService);
  private readonly readCache = inject(ReadRequestCache);
  private readonly storageKey = 'sistema-frutas.auth-session';
  private persistentSession = false;
  private readonly session = signal<AuthSession | null>(this.restoreSession());
  private readonly user = signal<AuthenticatedUser | null>(this.session()?.user ?? null);
  readonly currentUser = this.user.asReadonly();
  private validatedToken: string | null = null;
  private sessionCheck: Observable<boolean> | null = null;

  constructor() {
    const router = inject(Router);
    const window = this.document.defaultView;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== this.storageKey || event.storageArea !== window?.localStorage
        || !this.persistentSession || event.newValue !== null) return;
      this.clearSession();
      void router.navigateByUrl('/login');
    };
    window?.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window?.removeEventListener('storage', onStorage));
  }

  get accessToken(): string | null {
    const session = this.session();
    if (!session || Date.parse(session.expiresAt) <= Date.now()) {
      this.clearSession();
      return null;
    }
    return session.token;
  }

  hasPermission(permission: string): boolean {
    return this.user()?.permissions?.includes(permission) ?? false;
  }

  isAdmin(): boolean {
    return this.user()?.roles?.includes('admin') ?? false;
  }

  login(credentials: LoginCredentials, remember = false): Observable<AuthenticatedUser> {
    return this.http.post<BackendLoginResponse>('/api/auth/login', {
      p_email: credentials.email, p_password: credentials.password,
    }).pipe(
      map((response) => {
        if (!response?.token || !response.cliente?.id || !response.cliente.nombre
          || !Number.isFinite(Date.parse(response.expires_at)) || Date.parse(response.expires_at) <= Date.now()) {
          throw new AuthError('unexpected-response');
        }
        const user: AuthenticatedUser = {
          id: response.cliente.id, name: response.cliente.nombre, email: response.cliente.email,
          roles: response.cliente.roles ?? [], permissions: response.cliente.permissions ?? [],
        };
        this.saveSession({ token: response.token, expiresAt: response.expires_at, user }, remember);
        this.validatedToken = response.token;
        return user;
      }),
      catchError((error: unknown) => {
        this.clearSession();
        if (error instanceof AuthError) return throwError(() => error);
        const reason = error instanceof HttpErrorResponse && error.status === 401
          ? 'invalid-credentials'
          : error instanceof HttpErrorResponse && error.status === 0
            ? 'server-unavailable' : error instanceof HttpErrorResponse && error.status === 429
              ? 'too-many-attempts' : 'unexpected-response';
        return throwError(() => new AuthError(reason));
      }),
    );
  }

  validateSession(): Observable<boolean> {
    const token = this.accessToken;
    if (!token) return of(false);
    const date = new Date();
    const localDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const ordersPage = ['/caja', '/caja/pedidos'].includes(this.document.location?.pathname ?? '');
    const editor = this.document.location?.pathname.match(/^\/caja\/pedidos\/([1-9]\d*)\/editar\/?$/);
    const params: Record<string, string> = editor ? { include: 'editor', id: editor[1] }
      : ordersPage ? { include: 'orders', date: localDate } : {};
    return this.http.get<AuthenticatedUser & { initial_orders?: InitialOrders;
      initial_editor?: { id: number; data: unknown } }>('/api/user', {
      params,
    }).pipe(
      tap((response) => {
        const { initial_orders, initial_editor, ...user } = response;
        const session = this.session();
        if (session?.token === token) {
          this.saveSession({ ...session, user });
          this.validatedToken = token;
          if (initial_orders && Array.isArray(initial_orders.rows)) {
            this.initialOrders.save(token, initial_orders);
          }
          if (initial_editor) this.initialEditor.save(token, initial_editor.id, initial_editor.data);
        }
      }),
      map(() => this.accessToken === token),
    );
  }

  ensureSession(): Observable<boolean> {
    const token = this.accessToken;
    if (!token) return of(false);
    if (this.validatedToken === token) return of(true);
    if (!this.sessionCheck) {
      this.sessionCheck = this.validateSession().pipe(
        finalize(() => { this.sessionCheck = null; }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.sessionCheck;
  }

  logout(): void {
    const token = this.accessToken;
    this.clearSession();
    if (token) {
      this.http.post('/api/auth/logout', {}, {
        headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
      }).subscribe({ error: () => undefined });
    }
  }

  clearSession(): void {
    sessionStorage.removeItem(loadingGeometryKey);
    this.readCache.setSession(null);
    this.initialOrders.clear();
    this.initialEditor.clear();
    this.session.set(null);
    this.validatedToken = null;
    this.user.set(null);
    sessionStorage.removeItem(this.storageKey);
    localStorage.removeItem(this.storageKey);
    this.persistentSession = false;
    for (const field of ['name', 'id', 'email']) {
      sessionStorage.removeItem(`sistema-frutas.authenticated-user-${field}`);
    }
  }

  updateCurrentUser(user: Pick<AuthenticatedUser, 'name' | 'email'>): void {
    const session = this.session();
    if (session) this.saveSession({ ...session, user: { ...session.user, ...user } });
  }

  private saveSession(session: AuthSession, remember = this.persistentSession): void {
    this.session.set(session);
    this.user.set(session.user);
    this.persistentSession = remember;
    const storage = remember ? localStorage : sessionStorage;
    const otherStorage = remember ? sessionStorage : localStorage;
    otherStorage.removeItem(this.storageKey);
    storage.setItem(this.storageKey, JSON.stringify(session));
  }

  private restoreSession(): AuthSession | null {
    for (const [storage, remember] of [[sessionStorage, false], [localStorage, true]] as const) {
      try {
        const session = JSON.parse(storage.getItem(this.storageKey) ?? 'null') as AuthSession | null;
        if (session?.token && typeof session.token === 'string' && session.user?.id
          && session.user.name && Date.parse(session.expiresAt) > Date.now()) {
          this.persistentSession = remember;
          return session;
        }
      } catch {}
      storage.removeItem(this.storageKey);
    }
    return null;
  }
}
