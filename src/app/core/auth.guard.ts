import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './services/auth.service';

export const authGuard: CanActivateChildFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.validateSession().pipe(
    map((valid) => {
      if (!valid) return router.createUrlTree(['/login']);
      const permission = route.data['permission'] as string | undefined;
      if (route.data['admin'] && !auth.isAdmin()) return router.createUrlTree(['/caja/pedidos']);
      if (permission && !auth.hasPermission(permission)) return router.createUrlTree(['/login']);
      return true;
    }),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};
