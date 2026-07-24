import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';

import { AuthenticatedUser, AuthError, LoginCredentials } from '../models/auth.models';

interface BackendLoginRequest {
  p_email: string;
  p_password: string;
}

interface BackendUser {
  nombre?: unknown;
}

interface BackendLoginError {
  error?: unknown;
}

type BackendLoginResponse = BackendUser[] | BackendLoginError;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly loginUrl = '/api/auth/login';

  login(credentials: LoginCredentials): Observable<AuthenticatedUser> {
    const request: BackendLoginRequest = {
      p_email: credentials.email,
      p_password: credentials.password,
    };

    return this.http.post<BackendLoginResponse>(this.loginUrl, request).pipe(
      map((response) => this.parseResponse(response)),
      catchError((error: unknown) => this.normalizeError(error)),
    );
  }

  private parseResponse(response: BackendLoginResponse): AuthenticatedUser {
    if (Array.isArray(response) && typeof response[0]?.nombre === 'string') {
      return { name: response[0].nombre };
    }

    if (!Array.isArray(response) && response.error === '100') {
      throw new AuthError('invalid-credentials');
    }

    throw new AuthError('unexpected-response');
  }

  private normalizeError(error: unknown): Observable<never> {
    if (error instanceof AuthError) {
      return throwError(() => error);
    }

    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return throwError(() => new AuthError('server-unavailable'));
      }

      if (error.status === 401) {
        return throwError(() => new AuthError('invalid-credentials'));
      }
    }

    return throwError(() => new AuthError('unexpected-response'));
  }
}
