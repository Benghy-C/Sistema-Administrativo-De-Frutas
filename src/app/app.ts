import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';

import { ToastOutlet } from './core/components/toast-outlet/toast-outlet';
import { isExpiredChunk, recoverRouteLoad } from './core/recover-route-load';
import { ToastService } from './core/services/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  constructor() {
    const document = inject(DOCUMENT);
    const toast = inject(ToastService);
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) document.getElementById('app-startup')?.remove();
      if (event instanceof NavigationError) {
        if (recoverRouteLoad(document, event.url, event.error)) return;
        if (isExpiredChunk(event.error)) {
          toast.error('Hay una versión nueva del sistema. Recarga la página para continuar.');
        }
        document.getElementById('app-startup')?.setAttribute('data-error', '');
        const message = document.getElementById('app-startup-message');
        if (message) message.textContent = 'No se pudo abrir la página. Intenta recargarla.';
        document.getElementById('app-startup-retry')?.removeAttribute('hidden');
      }
    });
  }
}
