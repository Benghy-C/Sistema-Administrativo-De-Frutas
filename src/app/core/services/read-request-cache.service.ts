import { HttpEvent, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { finalize, Observable, of, shareReplay, tap } from 'rxjs';

interface CachedRead {
  response: HttpResponse<unknown>;
  expiresAt: number;
}

// Solo conserva catálogos en memoria. Las compras, gastos y existencias se consultan de nuevo.
@Injectable({ providedIn: 'root' })
export class ReadRequestCache {
  private session: string | null = null;
  private generation = 0;
  private readonly responses = new Map<string, CachedRead>();
  private readonly pending = new Map<string, Observable<HttpEvent<unknown>>>();

  setSession(token: string | null): void {
    if (this.session === token) return;
    this.session = token;
    this.clear();
  }

  clear(): void {
    this.generation++;
    this.responses.clear();
    this.pending.clear();
  }

  read(
    key: string,
    ttl: number,
    load: () => Observable<HttpEvent<unknown>>,
  ): Observable<HttpEvent<unknown>> {
    const cached = this.responses.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return of(cached.response.clone({ body: structuredClone(cached.response.body) }));
    }
    this.responses.delete(key);
    const pending = this.pending.get(key);
    if (pending) return pending;
    const generation = this.generation;
    const request = load().pipe(
      tap((event) => {
        if (event instanceof HttpResponse && ttl > 0 && generation === this.generation) {
          this.responses.set(key, {
            response: event.clone({ body: structuredClone(event.body) }),
            expiresAt: Date.now() + ttl,
          });
        }
      }),
      finalize(() => {
        if (this.pending.get(key) === request) this.pending.delete(key);
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.pending.set(key, request);
    return request;
  }
}
