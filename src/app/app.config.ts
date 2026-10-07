import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './core/auth.interceptor';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withPreloading } from '@angular/router';
import { AuthorizedPreloading } from './core/authorized-preloading';
import { readRequestInterceptor } from './core/read-request.interceptor';

import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, readRequestInterceptor])),
    provideAppInitializer(() => {
      inject(AuthService).ensureSession().subscribe({ error: () => undefined });
    }),
    provideRouter(routes, withPreloading(AuthorizedPreloading)),
  ],
};
