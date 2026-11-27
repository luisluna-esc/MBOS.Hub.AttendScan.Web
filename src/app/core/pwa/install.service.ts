import { Injectable, computed, signal } from '@angular/core';

/** Evento de Chrome/Edge que permite abrir el instalador de la app desde un botón propio. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallWindow = Window & { __installPrompt?: BeforeInstallPromptEvent | null };

export type InstallPlatform = 'prompt' | 'ios' | 'android' | 'none';

/**
 * Instalar AttendScan como app desde la página. El aviso del navegador ("se puede instalar") llega
 * una sola vez y a veces antes de que arranque Angular: lo guarda un script en index.html
 * (window.__installPrompt) y este servicio lo toma de ahí.
 * - Chrome/Edge (Android y PC): el botón abre el instalador del navegador.
 * - iPhone/iPad: Apple no deja instalar desde un botón; se muestran los pasos de Safari.
 * - Android sin aviso (ej. abierto dentro de WhatsApp): se explica cómo abrirlo en Chrome.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly win = window as InstallWindow;
  private deferred: BeforeInstallPromptEvent | null = this.win.__installPrompt ?? null;

  private readonly canPrompt = signal(!!this.deferred);
  readonly installed = signal(InstallService.isStandalone());

  private readonly isIos =
    /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  private readonly isAndroid = /android/i.test(navigator.userAgent);

  /** Qué ofrecer en este dispositivo ('none' = no mostrar nada). */
  readonly platform = computed<InstallPlatform>(() => {
    if (this.installed()) {
      return 'none';
    }
    if (this.canPrompt()) {
      return 'prompt';
    }
    if (this.isIos) {
      return 'ios';
    }
    return this.isAndroid ? 'android' : 'none';
  });

  constructor() {
    window.addEventListener('installprompt-ready', () => {
      this.deferred = this.win.__installPrompt ?? null;
      this.canPrompt.set(!!this.deferred);
    });
    window.addEventListener('appinstalled', () => {
      this.installed.set(true);
      this.canPrompt.set(false);
    });
    window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', (event) => this.installed.set(event.matches));
  }

  /** Abre el instalador del navegador. Devuelve false si en este dispositivo no hay instalador que abrir. */
  async install(): Promise<boolean> {
    const deferred = this.deferred;
    if (!deferred) {
      return false;
    }
    await deferred.prompt();
    const choice = await deferred.userChoice;
    // El aviso solo sirve una vez.
    this.deferred = null;
    this.win.__installPrompt = null;
    this.canPrompt.set(false);
    if (choice.outcome === 'accepted') {
      this.installed.set(true);
    }
    return true;
  }

  private static isStandalone(): boolean {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }
}
