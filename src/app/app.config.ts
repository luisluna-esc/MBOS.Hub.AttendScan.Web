import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsBo from '@angular/common/locales/es-BO';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { APP_LOCALE } from './core/format/money';
import { provideServiceWorker } from '@angular/service-worker';

// Todos los montos (pipe number) salen con separador de miles "." y decimales ",".
registerLocaleData(localeEsBo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: LOCALE_ID, useValue: APP_LOCALE },
    // PWA: el service worker solo corre en el build de producción (en `ng serve` estorba al recargar).
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      // De inmediato: sin service worker registrado, Chrome no ofrece instalar la app.
      registrationStrategy: 'registerImmediately',
    }),
  ]
};
