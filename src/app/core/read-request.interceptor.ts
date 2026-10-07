import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { AuthService } from './services/auth.service';
import { ReadRequestCache } from './services/read-request-cache.service';

const readPosts = new Set([
  '/api/compra/index',
  '/api/compra/detalle',
  '/api/compra/show',
  '/api/compra/one-frutas',
  '/api/fruta/listar',
  '/api/cajachica/show',
  '/api/auth/listar-usuarios',
  '/api/camara/one-lote',
]);
const catalogs = new Set(['/api/provedor/index', '/api/cliente/listar', '/api/fruta/listar']);

export const readRequestInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const cache = inject(ReadRequestCache);
  const token = inject(AuthService).accessToken;
  cache.setSession(token);
  if (
    !token ||
    request.url === '/api/user' ||
    request.headers.get('Authorization') !== `Bearer ${token}`
  )
    return next(request);
  if (request.method === 'GET' || (request.method === 'POST' && readPosts.has(request.url))) {
    const key = `${request.method}:${request.urlWithParams}:${JSON.stringify(request.body)}`;
    return cache.read(key, catalogs.has(request.url) ? 20_000 : 0, () => next(request));
  }
  return next(request).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) cache.clear();
    }),
  );
};
