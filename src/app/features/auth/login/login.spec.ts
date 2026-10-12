import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '../../../core/services/toast.service';
import { AuthError } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { Login } from './login';

describe('Login', () => {
  const authService = {
    login: vi.fn(),
  };
  const router = {
    navigateByUrl: vi.fn(),
  };

  beforeEach(async () => {
    authService.login.mockReset();
    router.navigateByUrl.mockReset();
    router.navigateByUrl.mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();
  });

  it('debe mostrar los errores obligatorios al enviar el formulario vacío', () => {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    const errors = fixture.nativeElement.querySelectorAll('.field-error');
    expect(errors).toHaveLength(2);
  });

  it('debe alternar la visibilidad de la contraseña', () => {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('.password-toggle') as HTMLButtonElement;
    const password = fixture.nativeElement.querySelector('#password') as HTMLInputElement;

    expect(password.type).toBe('password');
    toggle.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
  });

  it('debe mostrar un mensaje de éxito después de un inicio de sesión válido', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    authService.login.mockReturnValue(of({ name: 'Test User', permissions: ['read-compra'] }));

    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);

    const button = fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    const message = fixture.nativeElement.querySelector('.form-message') as HTMLElement;

    expect(authService.login).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password',
    }, false);
    expect(message.textContent).toContain('Inicio de sesión correcto');
    expect(message.classList).toContain('form-message--success');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/caja/pedidos');
    await Promise.resolve();
    expect(toast).toHaveBeenCalledWith('Bienvenido, Test User. Iniciaste sesión correctamente.');
  });

  it('explica la restricción de una cuenta inactiva sin navegar', () => {
    authService.login.mockReturnValue(throwError(() => new AuthError('inactive-account')));
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);
    fixture.nativeElement.querySelector('.submit-button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.form-message').textContent).toContain('Tu cuenta está inactiva');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('debe mostrar un mensaje de conexión cuando el backend no está disponible', () => {
    authService.login.mockReturnValue(throwError(() => new AuthError('server-unavailable')));

    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);

    const button = fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    const message = fixture.nativeElement.querySelector('.form-message') as HTMLElement;

    expect(message.textContent).toContain('No pudimos conectar con el servidor');
    expect(message.classList).toContain('form-message--error');
  });

  it('envía la opción Recordarme al iniciar sesión', () => {
    authService.login.mockReturnValue(of({ name: 'Test User' }));
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);
    (fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    (fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement).click();
    expect(authService.login).toHaveBeenCalledWith({ email: 'test@example.com', password: 'password' }, true);
  });

  it('muestra un aviso claro sin redirigir a una cuenta sin accesos', () => {
    authService.login.mockReturnValue(of({ name: 'Prueba', permissions: [], roles: [] }));
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);
    (fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta todavía no tiene permisos asignados');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('abre el módulo permitido aunque no sea Pedidos', () => {
    authService.login.mockReturnValue(of({ name: 'Prueba', permissions: ['read-camara'] }));
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fillLoginForm(fixture.nativeElement);
    (fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement).click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/camara-maduracion');
  });
});

function fillLoginForm(element: HTMLElement): void {
  const email = element.querySelector('#email') as HTMLInputElement;
  const password = element.querySelector('#password') as HTMLInputElement;

  email.value = 'test@example.com';
  email.dispatchEvent(new Event('input'));
  password.value = 'password';
  password.dispatchEvent(new Event('input'));
}
