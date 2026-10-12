import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AdminLayout } from './admin-layout';

describe('AdminLayout', () => {
  const authService = {
    currentUser: signal({ name: 'Usuario de prueba', roles: ['admin'] }).asReadonly(),
    logout: vi.fn(),
    hasPermission: () => true,
    isAdmin: () => true,
  };

  beforeEach(async () => {
    authService.logout.mockReset();

    await TestBed.configureTestingModule({
      imports: [AdminLayout],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    }).compileComponents();
  });

  it('debe mostrar Caja como opción activa del menú', () => {
    const fixture = TestBed.createComponent(AdminLayout);
    fixture.detectChanges();

    const navigation = fixture.nativeElement.querySelector('.navigation') as HTMLElement;

    expect(navigation.textContent).toContain('Caja');
    expect(navigation.textContent).toContain('Caja Chica');
    expect(navigation.textContent).toContain('Dashboard');
    expect(navigation.textContent).toContain('Administración');
    expect(navigation.textContent).not.toContain('Próximamente');
    expect(navigation.querySelector('.navigation-heading')).toBeNull();
  });

  it('debe evitar información duplicada en el encabezado', () => {
    const fixture = TestBed.createComponent(AdminLayout);
    fixture.detectChanges();

    const topbar = fixture.nativeElement.querySelector('.topbar') as HTMLElement;

    expect(topbar.textContent).not.toContain('Área administrativa');
    expect(topbar.textContent).not.toContain('Caja');
  });

  it('debe cerrar la sesión y volver al Login', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AdminLayout);
    fixture.detectChanges();

    const accountTrigger = fixture.nativeElement.querySelector(
      '.account-trigger',
    ) as HTMLButtonElement;
    accountTrigger.click();
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '.account-menu__logout',
    ) as HTMLButtonElement;
    button.click();

    expect(authService.logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/login');
    await Promise.resolve();
    expect(toast).toHaveBeenCalledWith('Cerraste sesión correctamente.');
  });

  it('debe mostrar las opciones de cuenta desde el avatar', () => {
    const fixture = TestBed.createComponent(AdminLayout);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('.account-trigger') as HTMLButtonElement;
    const menu = fixture.nativeElement.querySelector('.account-menu') as HTMLElement;

    expect(menu.hidden).toBe(true);

    trigger.click();
    fixture.detectChanges();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu.hidden).toBe(false);
    expect(menu.textContent).toContain('Usuario de prueba');
    expect(fixture.nativeElement.querySelector('.account-copy').textContent).toContain('Administrador');
    expect(menu.textContent).toContain('Cerrar sesión');
    expect(fixture.nativeElement.textContent).not.toContain('Sesión local');
  });

  it('debe cerrar el menú lateral con Escape y restaurar el desplazamiento', () => {
    const fixture = TestBed.createComponent(AdminLayout);
    fixture.detectChanges();

    const menuButton = fixture.nativeElement.querySelector('.menu-button') as HTMLButtonElement;
    menuButton.click();
    fixture.detectChanges();

    expect(document.body.style.overflow).toBe('hidden');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(document.body.style.overflow).toBe('');
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');

    fixture.destroy();
  });
});
