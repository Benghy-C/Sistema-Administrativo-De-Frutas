import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './services/auth.service';
import { authorizedDestination } from './authorized-destination';

export const loginGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(
    map((valid) => {
      if (!valid) return true;
      const destination = authorizedDestination(auth.currentUser());
      return destination ? router.createUrlTree([destination]) : true;
    }),
    catchError(() => of(true)),
  );
};
