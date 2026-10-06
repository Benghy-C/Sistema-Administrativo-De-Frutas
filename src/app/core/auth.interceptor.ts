import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';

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
      void router.navigateByUrl('/login');
    }
    if (error instanceof HttpErrorResponse && error.status === 403) {
      toast.error('No tienes permiso para esta operación.');
    }
    return throwError(() => error);
  }));
};
