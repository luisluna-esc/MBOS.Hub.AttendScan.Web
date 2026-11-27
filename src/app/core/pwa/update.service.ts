import { Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';

/** Rutas donde no se recarga sola la app: se estaría escaneando en la puerta. */
const BUSY_ROUTES = ['/scan'];

/**
 * La app instalada se sirve desde la caché del service worker: sin esto, después de un despliegue
 * seguiría mostrando la versión vieja. Cuando hay una versión nueva se recarga sola, pero nunca en
 * medio del escaneo: espera a que se salga de esa pantalla.
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  // Opcional: en `ng serve` y en las pruebas no hay service worker.
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly router = inject(Router);
  private pending = false;

  start(): void {
    const swUpdate = this.swUpdate;
    if (!swUpdate?.isEnabled) {
      return;
    }

    swUpdate.versionUpdates
      .pipe(filter((event) => event.type === 'VERSION_READY'))
      .subscribe(() => {
        this.pending = true;
        this.reloadIfIdle();
      });

    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => this.reloadIfIdle());

    // Al volver a abrir la app instalada (pasa a primer plano), revisar si hay versión nueva.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void swUpdate.checkForUpdate().catch(() => undefined);
      }
    });
  }

  private reloadIfIdle(): void {
    if (this.pending && !BUSY_ROUTES.some((route) => this.router.url.startsWith(route))) {
      document.location.reload();
    }
  }
}
