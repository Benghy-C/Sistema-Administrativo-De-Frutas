export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthenticatedUser {
  name: string;
  id?: number;
  email?: string;
}

export type AuthErrorReason = 'invalid-credentials' | 'server-unavailable' | 'unexpected-response';

export class AuthError extends Error {
  constructor(readonly reason: AuthErrorReason) {
    super(reason);
    this.name = 'AuthError';
  }
}
