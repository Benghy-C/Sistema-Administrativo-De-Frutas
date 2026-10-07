import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { rememberLoadingGeometry } from './app/core/loading-geometry';

window.addEventListener('pagehide', rememberLoadingGeometry);

bootstrapApplication(App, appConfig).catch((err) => {
  console.error(err);
  const message = document.getElementById('app-startup-message');
  document.getElementById('app-startup')?.setAttribute('data-error', '');
  if (message) message.textContent = 'No se pudo abrir el sistema. Intenta recargarlo.';
  document.getElementById('app-startup-retry')?.removeAttribute('hidden');
});
