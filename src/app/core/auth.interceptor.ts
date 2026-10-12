import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ToastService } from './services/toast.service';
import { AuthService } from './services/auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const token = request.url === '/api/auth/login' ? null : auth.accessToken;
  const authenticated = token && !request.headers.has('Authorization')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
    : request.clone({ setHeaders: { Accept: 'application/json' } });
  return next(authenticated).pipe(catchError((error: unknown) => {
    if (error instanceof HttpErrorResponse && error.status === 401 && request.url !== '/api/auth/login') {
      auth.clearSession();
      if (error.error?.code === 'ACCOUNT_INACTIVE') {
        toast.error('Tu cuenta está inactiva. Contacta al administrador para recuperar el acceso.');
      }
      void router.navigateByUrl('/login', { state: error.error?.code === 'ACCOUNT_INACTIVE'
        ? { accountInactive: true } : { sessionExpired: true } });
    }
    return throwError(() => error);
  }));
};
