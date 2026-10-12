import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';
import { DOCUMENT } from '@angular/common';
import { InitialOrdersService } from './initial-orders.service';
import { InitialEditorService } from './initial-editor.service';

describe('Sesión de API', () => {
  let service: AuthService;
  let http: HttpTestingController;
  const token = 'test-token';
  const response = () => ({
    token, expires_at: new Date(Date.now() + 3600000).toISOString(),
    cliente: { id: 1, nombre: 'Prueba', email: 'test@example.invalid', roles: ['viewer'], permissions: ['read-compra'] },
  });

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
    ] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => { http.verify(); sessionStorage.clear(); localStorage.clear(); });

  function login(remember = false): void {
    service.login({ email: 'test@example.invalid', password: 'password' }, remember).subscribe();
    const request = http.expectOne('/api/auth/login');
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.body).toEqual({ p_email: 'test@example.invalid', p_password: 'password' });
    request.flush(response());
  }

  it('sin Recordarme la sesión termina al cerrar la pestaña', () => {
    login();
    expect(localStorage.getItem('sistema-frutas.auth-session')).toBeNull();
    sessionStorage.clear();
    const restored = TestBed.runInInjectionContext(() => new AuthService());
    expect(restored.accessToken).toBeNull();
  });

  it('Recordarme restaura la sesión en una ventana nueva y la valida con el servidor', () => {
    login(true);
    const saved = localStorage.getItem('sistema-frutas.auth-session')!;
    expect(saved).not.toContain('password');
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).toBeNull();
    sessionStorage.clear();
    const restored = TestBed.runInInjectionContext(() => new AuthService());
    expect(restored.accessToken).toBe(token);
    restored.ensureSession().subscribe((valid) => expect(valid).toBe(true));
    http.expectOne('/api/user').flush({ id: 1, name: 'Prueba actualizada', permissions: ['read-compra'] });
    restored.updateCurrentUser({ name: 'Nombre actualizado', email: 'test@example.invalid' });
    expect(JSON.parse(localStorage.getItem('sistema-frutas.auth-session')!).user.name).toBe('Nombre actualizado');
    expect(JSON.parse(localStorage.getItem('sistema-frutas.auth-session')!).expiresAt).toBe(JSON.parse(saved).expiresAt);
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).toBeNull();
  });

  it('no restaura una sesión recordada vencida o dañada', () => {
    login(true);
    const saved = JSON.parse(localStorage.getItem('sistema-frutas.auth-session')!);
    saved.expiresAt = new Date(Date.now() - 1000).toISOString();
    for (const value of [JSON.stringify(saved), 'datos dañados']) {
      localStorage.setItem('sistema-frutas.auth-session', value);
      const restored = TestBed.runInInjectionContext(() => new AuthService());
      expect(restored.accessToken).toBeNull();
      expect(localStorage.getItem('sistema-frutas.auth-session')).toBeNull();
    }
  });

  it('al cerrar sesión elimina también la sesión recordada y revoca el token', () => {
    login(true);
    service.logout();
    const request = http.expectOne('/api/auth/logout');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(localStorage.getItem('sistema-frutas.auth-session')).toBeNull();
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).toBeNull();
  });

  it('un rechazo del servidor elimina la sesión recordada', () => {
    login(true);
    service.validateSession().subscribe({ error: () => undefined });
    http.expectOne('/api/user').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(service.accessToken).toBeNull();
    expect(localStorage.getItem('sistema-frutas.auth-session')).toBeNull();
  });

  it('cerrar sesión en otra ventana también cierra la sesión recordada aquí', () => {
    login(true);
    const saved = localStorage.getItem('sistema-frutas.auth-session');
    localStorage.removeItem('sistema-frutas.auth-session');
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'sistema-frutas.auth-session', storageArea: localStorage, oldValue: saved, newValue: null,
    }));
    expect(service.accessToken).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('envía el token en las consultas protegidas', () => {
    login();
    service.validateSession().subscribe();
    const request = http.expectOne('/api/user');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush({ id: 1, name: 'Prueba', roles: ['viewer'], permissions: ['read-compra'] });
    expect(service.hasPermission('read-compra')).toBe(true);
    expect(service.isAdmin()).toBe(false);
  });

  it('revoca el token al cerrar sesión y limpia el almacenamiento', () => {
    login();
    service.logout();
    const request = http.expectOne('/api/auth/logout');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.currentUser()).toBeNull();
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).toBeNull();
  });

  it('descarta la sesión ante un 401 y solicita el login', () => {
    login();
    service.validateSession().subscribe({ error: () => undefined });
    http.expectOne('/api/user').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(service.accessToken).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login', { state: { sessionExpired: true } });
  });

  it('no acepta el nombre almacenado sin token como sesión', () => {
    sessionStorage.setItem('sistema-frutas.authenticated-user-name', 'Prueba');
    expect(service.currentUser()).toBeNull();
    expect(service.accessToken).toBeNull();
  });

  it('rechaza respuestas de login sin vencimiento', () => {
    let rejected = false;
    service.login({ email: 'test@example.invalid', password: 'password' }).subscribe({ error: () => { rejected = true; } });
    http.expectOne('/api/auth/login').flush({ token, cliente: response().cliente });
    expect(rejected).toBe(true);
    expect(service.accessToken).toBeNull();
  });

  it('distingue una cuenta inactiva de una contraseña incorrecta', () => {
    let reason = '';
    service.login({ email: 'test@example.invalid', password: 'password' }).subscribe({ error: error => { reason = error.reason; } });
    http.expectOne('/api/auth/login').flush({ code: 'ACCOUNT_INACTIVE' }, { status: 401, statusText: 'Unauthorized' });
    expect(reason).toBe('inactive-account');
    expect(service.currentUser()).toBeNull();
  });

  it('avisa de la cuenta inactiva cuando el servidor rechaza una sesión abierta', () => {
    login();
    service.validateSession().subscribe({ error: () => undefined });
    http.expectOne('/api/user').flush({ code: 'ACCOUNT_INACTIVE' }, { status: 401, statusText: 'Unauthorized' });
    expect(service.accessToken).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login', { state: { accountInactive: true } });
  });

  it('no envía el token a dominios externos', () => {
    login();
    TestBed.inject(HttpClient).get('https://example.invalid/catalog').subscribe();
    const request = http.expectOne('https://example.invalid/catalog');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('conserva la sesión cuando una operación responde 403', () => {
    login();
    TestBed.inject(HttpClient).post('/api/compra/store', {}).subscribe({ error: () => undefined });
    http.expectOne('/api/compra/store').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(service.accessToken).toBe(token);
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
  });

  it('no consulta al servidor en cada navegación después del login', () => {
    login();
    service.ensureSession().subscribe((valid) => expect(valid).toBe(true));
    service.ensureSession().subscribe((valid) => expect(valid).toBe(true));
    http.expectNone('/api/user');
  });

  it('valida una vez la sesión restaurada y comparte peticiones simultáneas', () => {
    login();
    const restored = TestBed.runInInjectionContext(() => new AuthService());
    let validations = 0;
    restored.ensureSession().subscribe((valid) => { if (valid) validations++; });
    restored.ensureSession().subscribe((valid) => { if (valid) validations++; });
    http.expectOne('/api/user').flush({ id: 1, name: 'Prueba', roles: ['viewer'], permissions: ['read-compra'] });
    expect(validations).toBe(2);
    restored.ensureSession().subscribe((valid) => expect(valid).toBe(true));
    http.expectNone('/api/user');
  });

  it('recupera pedidos junto con la sesión sin guardarlos en sessionStorage', () => {
    login();
    TestBed.inject(DOCUMENT).defaultView!.history.replaceState({}, '', '/caja/pedidos');
    const restored = TestBed.runInInjectionContext(() => new AuthService());
    restored.ensureSession().subscribe();
    const request = http.expectOne((r) => r.url === '/api/user');
    expect(request.request.params.get('include')).toBe('orders');
    expect(request.request.params.has('date')).toBe(false);
    const date = '';
    request.flush({ id: 1, name: 'Prueba', permissions: ['read-compra'],
      initial_orders: { date, rows: [{ id: 23 }] } });
    expect(TestBed.inject(InitialOrdersService).take(token, 0, date, date)).toEqual([{ id: 23 }]);
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).not.toContain('initial_orders');
    TestBed.inject(DOCUMENT).defaultView!.history.replaceState({}, '', '/');
  });

  it('valida la sesión y recupera el editor al recargar su URL', () => {
    login();
    TestBed.inject(DOCUMENT).defaultView!.history.replaceState({}, '', '/caja/pedidos/23/editar');
    const restored = TestBed.runInInjectionContext(() => new AuthService());
    restored.ensureSession().subscribe();
    const request = http.expectOne((r) => r.url === '/api/user');
    expect(request.request.params.get('include')).toBe('editor');
    expect(request.request.params.get('id')).toBe('23');
    request.flush({ id: 1, name: 'Prueba', permissions: ['update-compra'],
      initial_editor: { id: 23, data: { order: [{ id: 23 }] } } });
    expect(TestBed.inject(InitialEditorService).take(token, 23)).toEqual({ order: [{ id: 23 }] });
    expect(TestBed.inject(InitialEditorService).take(token, 23)).toBeNull();
    expect(sessionStorage.getItem('sistema-frutas.auth-session')).not.toContain('initial_editor');
    TestBed.inject(DOCUMENT).defaultView!.history.replaceState({}, '', '/');
  });
});
