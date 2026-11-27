import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Icon } from '../../../shared/components/icon/icon';
import { InstallApp } from '../../../shared/components/install-app/install-app';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-home',
  imports: [TranslatePipe, Icon, RouterLink, InstallApp],
  templateUrl: './home.html',
})
export class Home {
  private readonly authService = inject(AuthService);

  /** Se saluda con el nombre real: el username muchas veces es el mismo correo. */
  protected readonly username = computed(() => {
    const session = this.authService.session();
    return session?.fullName || session?.username || '';
  });
}
