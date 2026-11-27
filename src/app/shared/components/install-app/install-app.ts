import { Component, inject, input, signal } from '@angular/core';
import { InstallService } from '../../../core/pwa/install.service';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Botón "Instalar app". En iPhone y en Android sin instalador muestra los pasos a seguir. */
@Component({
  selector: 'app-install-app',
  imports: [TranslatePipe],
  templateUrl: './install-app.html',
})
export class InstallApp {
  /** 'onDark': sobre el fondo azul del login. 'card': tarjeta dentro de la app. */
  readonly variant = input<'onDark' | 'card'>('card');

  protected readonly installService = inject(InstallService);
  protected readonly showSteps = signal(false);

  protected async onInstall(): Promise<void> {
    if (!(await this.installService.install())) {
      this.showSteps.update((value) => !value);
    }
  }
}
