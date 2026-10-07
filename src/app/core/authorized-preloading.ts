import { inject, Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { catchError, Observable, of } from 'rxjs';
import { AuthService } from './services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthorizedPreloading implements PreloadingStrategy {
  private readonly auth = inject(AuthService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (!this.auth.accessToken || route.path === 'login') return of(null);
    const permission = route.data?.['permission'] as string | undefined;
    if (route.data?.['admin'] && !this.auth.isAdmin()) return of(null);
    if (permission && !this.auth.hasPermission(permission)) return of(null);
    return load().pipe(catchError(() => of(null)));
  }
}
