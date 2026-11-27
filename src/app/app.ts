import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { InstallService } from './core/pwa/install.service';
import { UpdateService } from './core/pwa/update.service';
import { ToastContainer } from './shared/components/toast-container/toast-container';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainer],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  constructor() {
    // Desde el arranque: escuchar el aviso de instalación y las versiones nuevas de la app.
    inject(InstallService);
    inject(UpdateService).start();
  }
}
