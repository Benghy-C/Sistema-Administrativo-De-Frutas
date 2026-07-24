import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthError } from '../models/auth.models';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AuthService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('debe enviar las credenciales esperadas por el backend', () => {
    let userName = '';

    service.login({ email: 'test@example.com', password: 'password' }).subscribe((user) => {
      userName = user.name;
    });

    const request = httpTesting.expectOne('/api/auth/login');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      p_email: 'test@example.com',
      p_password: 'password',
    });

    request.flush([{ nombre: 'Test User', password_hash: 'not-exposed' }]);

    expect(userName).toBe('Test User');
  });

  it('debe normalizar una respuesta de credenciales incorrectas', () => {
    let receivedError: unknown;

    service.login({ email: 'test@example.com', password: 'incorrect' }).subscribe({
      error: (error: unknown) => {
        receivedError = error;
      },
    });

    httpTesting.expectOne('/api/auth/login').flush({
      mensaje: 'error al iniciar',
      error: '100',
    });

    expect(receivedError).toBeInstanceOf(AuthError);
    expect((receivedError as AuthError).reason).toBe('invalid-credentials');
  });

  it('debe informar cuando el backend no está disponible', () => {
    let receivedError: unknown;

    service.login({ email: 'test@example.com', password: 'password' }).subscribe({
      error: (error: unknown) => {
        receivedError = error;
      },
    });

    httpTesting.expectOne('/api/auth/login').error(new ProgressEvent('network error'));

    expect(receivedError).toBeInstanceOf(AuthError);
    expect((receivedError as AuthError).reason).toBe('server-unavailable');
  });
});
