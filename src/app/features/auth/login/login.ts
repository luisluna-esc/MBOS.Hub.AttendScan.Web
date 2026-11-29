import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { map, startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { Input as AppInput } from '../../../shared/components/input/input';
import { InstallApp } from '../../../shared/components/install-app/install-app';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, AppInput, TranslatePipe, InstallApp],
  templateUrl: './login.html',
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);

  protected readonly form = new FormGroup({
    usernameOrEmail: new FormControl(''),
    password: new FormControl(''),
  });

  protected readonly formInvalid = toSignal(
    this.form.statusChanges.pipe(
      startWith(this.form.status),
      map((status) => status !== 'VALID'),
      takeUntilDestroyed()
    ),
    { initialValue: true }
  );

  protected onSubmit(): void {
    if (this.form.invalid || this.loading()) {
      return;
    }

    this.loading.set(true);
    const { usernameOrEmail, password } = this.form.getRawValue();

    this.authService.login({ usernameOrEmail: usernameOrEmail ?? '', password: password ?? '' }).subscribe({
      next: () => {
        this.loading.set(false);
        // Solo rutas internas ("/..."), nunca una dirección de otro sitio.
        const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'] as string | undefined;
        this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/');
      },
      error: (error: { status?: number; error?: { messages?: { description: string }[] } }) => {
        this.loading.set(false);
        this.toastService.error(this.languageService.t('login.error'), this.loginErrorReason(error));
      },
    });
  }

  /** La causa exacta, para poder resolverlo con una foto de la pantalla del teléfono. */
  private loginErrorReason(error: { status?: number; error?: { messages?: { description: string }[] } }): string {
    // 0 = la petición nunca llegó al servidor (sin internet, red que bloquea o app desactualizada).
    // El service worker responde 504 cuando no logra salir a la red.
    if (!error.status || error.status === 504) {
      return this.languageService.t('login.noConnection', { code: error.status ?? 0 });
    }
    return error.error?.messages?.[0]?.description ?? this.languageService.t('login.serverError', { code: error.status });
  }
}
