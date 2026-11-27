import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Icon } from '../../../shared/components/icon/icon';
import { InstallApp } from '../../../shared/components/install-app/install-app';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { SessionOption } from '../../events/event.models';
import { EventService } from '../../events/event.service';
import { DashboardData, DashboardGroup } from '../dashboard.models';
import { DashboardService } from '../dashboard.service';

/** Misma sesión que se eligió en el escáner, así el resumen muestra lo que se está tomando. */
const SESSION_STORAGE_KEY = 'scanSessionId';
/** Con una sesión elegida, el resumen se actualiza solo mientras la pantalla está a la vista. */
const REFRESH_MS = 30_000;
/** Valor de la opción "Solo personas" en el select de sesión. */
const NO_SESSION = 'none';

export interface BarRow {
  label: string;
  total: number;
  attended: number | null;
  /** Ancho de la barra, 0-100. */
  percent: number;
  /** Texto a la derecha: "12 de 147 · 8%" o "147". */
  value: string;
}

@Component({
  selector: 'app-home',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, TranslatePipe, Icon, InstallApp, Select, Skeleton, ErrorState],
  templateUrl: './home.html',
})
export class Home {
  private readonly authService = inject(AuthService);
  private readonly dashboardService = inject(DashboardService);
  private readonly eventService = inject(EventService);
  private readonly languageService = inject(LanguageService);

  /** Se saluda con el nombre real: el username muchas veces es el mismo correo. */
  protected readonly username = computed(() => {
    const session = this.authService.session();
    return session?.fullName || session?.username || '';
  });

  protected readonly sessions = signal<SessionOption[]>([]);
  protected readonly sessionId = signal<string | null>(null);
  protected readonly data = signal<DashboardData | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorCode = signal<number | null>(null);

  /** Primera opción: volver al resumen sin asistencia (el select no tiene "limpiar"). */
  protected readonly sessionOptions = computed<SelectOption[]>(() => [
    { value: NO_SESSION, label: this.languageService.t('home.dashboard.noSession') },
    ...this.sessions().map((s) => ({ value: String(s.eventSessionId), label: s.label })),
  ]);
  protected readonly hasSession = computed(() => this.data()?.attended != null);

  protected readonly attendedPercent = computed(() => {
    const d = this.data();
    return d && d.attended != null && d.totalPersons ? Math.round((d.attended / d.totalPersons) * 100) : 0;
  });

  protected readonly men = computed(() => this.group(this.data()?.byGender, 'M'));
  protected readonly women = computed(() => this.group(this.data()?.byGender, 'F'));
  protected readonly noGender = computed(() => this.group(this.data()?.byGender, ''));

  protected readonly genderRows = computed(() =>
    this.rows(this.data()?.byGender ?? [], (key) =>
      this.languageService.t(key === 'M' ? 'home.dashboard.men' : key === 'F' ? 'home.dashboard.women' : 'home.dashboard.noGender')
    )
  );
  protected readonly typeRows = computed(() => this.rows(this.data()?.byDelegateType ?? [], (key) => key || this.languageService.t('home.dashboard.noType')));
  protected readonly regionRows = computed(() =>
    this.rows(this.data()?.byRegion ?? [], (key) => key || this.languageService.t('home.dashboard.noRegion'))
  );

  constructor() {
    void this.init();
    const timer = setInterval(() => {
      if (this.sessionId() && document.visibilityState === 'visible') {
        void this.load(false);
      }
    }, REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private async init(): Promise<void> {
    try {
      const sessions = await this.eventService.sessionOptions(false);
      this.sessions.set(sessions);
      const stored = readStorage(SESSION_STORAGE_KEY);
      const initial = sessions.find((s) => String(s.eventSessionId) === stored) ?? sessions.find((s) => s.isOpen) ?? null;
      this.sessionId.set(initial ? String(initial.eventSessionId) : null);
    } catch {
      // Sin sesiones igual se muestra el resumen de personas.
    }
    await this.load(true);
  }

  protected onSessionChange(value: string | null): void {
    this.sessionId.set(value && value !== NO_SESSION ? value : null);
    void this.load(true);
  }

  protected async load(showLoading: boolean): Promise<void> {
    if (showLoading) {
      this.loading.set(true);
    }
    this.errorCode.set(null);
    try {
      this.data.set(await this.dashboardService.summary(this.sessionId() ? Number(this.sessionId()) : null));
    } catch (error) {
      this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
    } finally {
      this.loading.set(false);
    }
  }

  private group(groups: DashboardGroup[] | undefined, key: string): DashboardGroup {
    return groups?.find((g) => g.key === key) ?? { key, total: 0, attended: this.hasSession() ? 0 : null };
  }

  /**
   * Con sesión: la barra es el avance del grupo (llegaron / esperados).
   * Sin sesión: la barra compara el tamaño de los grupos entre sí (el mayor llena la barra).
   */
  private rows(groups: DashboardGroup[], label: (key: string) => string): BarRow[] {
    const max = Math.max(1, ...groups.map((g) => g.total));
    return groups.map((g) => {
      if (g.attended == null) {
        return { label: label(g.key), total: g.total, attended: null, percent: (g.total / max) * 100, value: String(g.total) };
      }
      const pct = g.total ? Math.round((g.attended / g.total) * 100) : 0;
      return {
        label: label(g.key),
        total: g.total,
        attended: g.attended,
        percent: g.total ? (g.attended / g.total) * 100 : 0,
        value: this.languageService.t('home.dashboard.ofTotal', { attended: g.attended, total: g.total, percent: pct }),
      };
    });
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
