import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthorizedPreloading } from './authorized-preloading';
import { AuthService } from './services/auth.service';

describe('Descarga anticipada de pantallas', () => {
  it('descarga solo las pantallas permitidas para una sesión abierta', () => {
    const auth = {
      accessToken: 'sesion',
      isAdmin: () => false,
      hasPermission: (permission: string) => permission === 'read-compra',
    };
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
    const preloading = TestBed.inject(AuthorizedPreloading);
    const load = vi.fn(() => of(null));
    preloading
      .preload({ path: 'caja/pedidos', data: { permission: 'read-compra' } }, load)
      .subscribe();
    expect(load).toHaveBeenCalledTimes(1);
    preloading.preload({ path: 'administracion', data: { admin: true } }, load).subscribe();
    preloading
      .preload({ path: 'caja/pedidos/nuevo', data: { permission: 'create-compra' } }, load)
      .subscribe();
    preloading.preload({ path: 'login' }, load).subscribe();
    auth.accessToken = '';
    preloading.preload({ path: 'caja/pedidos' }, load).subscribe();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
