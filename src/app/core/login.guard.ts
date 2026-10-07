import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './services/auth.service';

export const loginGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(
    map((valid) => {
      if (!valid) return true;
      const destinations = [
        ['read-compra', '/caja/pedidos'],
        ['read-camara', '/camara-maduracion'],
        ['read-caja', '/caja-chica'],
        ['read-dashboard', '/dashboard'],
      ];
      const destination = destinations.find(([permission]) => auth.hasPermission(permission))?.[1]
        ?? (auth.isAdmin() ? '/administracion' : null);
      return destination ? router.createUrlTree([destination]) : true;
    }),
    catchError(() => of(true)),
  );
};
