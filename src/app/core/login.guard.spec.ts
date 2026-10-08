import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { loginGuard } from './login.guard';
import { AuthService } from './services/auth.service';

describe('Entrada con una sesión guardada', () => {
  const auth = { ensureSession: vi.fn(), currentUser: vi.fn(), hasPermission: vi.fn(), isAdmin: vi.fn() };
  beforeEach(() => {
    auth.ensureSession.mockReturnValue(of(true));
    auth.currentUser.mockReturnValue({ permissions: ['read-compra'], roles: [] });
    auth.hasPermission.mockImplementation((permission) => permission === 'read-compra');
    auth.isAdmin.mockReturnValue(false);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });
  const enter = () => firstValueFrom(TestBed.runInInjectionContext(() =>
    loginGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)) as Observable<boolean | UrlTree>);

  it('entra a Pedidos con una sesión validada', async () => {
    expect((await enter()).toString()).toBe('/caja/pedidos');
  });
  it('elige una pantalla permitida si no puede consultar pedidos', async () => {
    auth.hasPermission.mockImplementation((permission) => permission === 'read-dashboard');
    auth.currentUser.mockReturnValue({ permissions: ['read-dashboard'], roles: [] });
    expect((await enter()).toString()).toBe('/dashboard');
  });
  it('permite ingresar cuando no hay sesión o el servidor no puede validarla', async () => {
    auth.ensureSession.mockReturnValue(of(false));
    expect(await enter()).toBe(true);
    auth.ensureSession.mockReturnValue(throwError(() => new Error('Sin conexión')));
    expect(await enter()).toBe(true);
  });
  it('evita un ciclo de redirecciones si la cuenta no tiene acceso a ningún módulo', async () => {
    auth.hasPermission.mockReturnValue(false);
    auth.currentUser.mockReturnValue({ permissions: [], roles: [] });
    expect(await enter()).toBe(true);
  });
});
