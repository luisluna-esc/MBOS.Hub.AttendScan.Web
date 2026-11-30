import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatCalendarDate } from '../../../core/dates/calendar-date';
import { LanguageService } from '../../../core/i18n/language.service';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { SessionOption } from '../../events/event.models';
import { EventService } from '../../events/event.service';
import { DashboardData, DashboardGroup } from '../dashboard.models';
import { DashboardService } from '../dashboard.service';

/** Misma sesión que se eligió en el escáner, así la pantalla muestra lo que se está tomando. */
const SESSION_STORAGE_KEY = 'scanSessionId';
/** Cada cuánto se vuelven a pedir las cifras mientras hay una sesión elegida. */
const REFRESH_MS = 10_000;
/** Valor de la opción "Solo inscritos" en el select de sesión. */
const NO_SESSION = 'none';
/**
 * En pantalla completa todo (que está en rem) se escala con la pantalla: entra sin barra de
 * desplazamiento en un proyector 16:9, sea 1280×720 o 1920×1080.
 */
const SCREEN_FONT_SIZE = 'max(9px, min(1.111vw, 1.975vh))';
/** Cuánto dura el destello de los puntos recién encendidos. */
const FRESH_MS = 3_000;

export interface Meter {
  key: string;
  label: string;
  total: number;
  attended: number | null;
  /** 0-100: con sesión, llegaron/esperados; sin sesión, tamaño frente al grupo mayor. */
  fill: number;
}

@Component({
  selector: 'app-home',
  imports: [FormsModule, TranslatePipe, Select, ErrorState],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  host: { '(document:keydown.escape)': 'exitScreen()' },
})
export class Home {
  private readonly dashboardService = inject(DashboardService);
  private readonly eventService = inject(EventService);
  private readonly languageService = inject(LanguageService);

  /** `/?pantalla=1` abre directamente en modo proyección. */
  readonly pantalla = input<string>();

  protected readonly presenting = signal(false);
  protected readonly sessions = signal<SessionOption[]>([]);
  protected readonly sessionId = signal<string | null>(null);
  protected readonly data = signal<DashboardData | null>(null);
  protected readonly errorCode = signal<number | null>(null);
  /** La última actualización falló: se siguen mostrando las cifras anteriores. */
  protected readonly offline = signal(false);
  protected readonly clock = signal(time());

  /** Cifra grande, animada: sube contando hasta el valor real. */
  protected readonly shown = signal(0);
  /** Puntos que se acaban de encender (destellan un momento): [desde, hasta). */
  protected readonly fresh = signal<[number, number]>([0, 0]);

  private request = 0;
  private wakeLock: { release(): Promise<void> } | null = null;
  private freshTimer: ReturnType<typeof setTimeout> | undefined;
  private frame = 0;

  protected readonly sessionOptions = computed<SelectOption[]>(() => [
    { value: NO_SESSION, label: this.languageService.t('home.dashboard.noSession') },
    ...this.sessions().map((s) => ({ value: String(s.eventSessionId), label: s.label })),
  ]);
  protected readonly session = computed(
    () => this.sessions().find((s) => String(s.eventSessionId) === this.sessionId()) ?? null
  );
  protected readonly title = computed(() => this.session()?.eventName ?? this.sessions()[0]?.eventName ?? 'AttendScan');
  protected readonly subtitle = computed(() => {
    const s = this.session();
    return s
      ? `${s.sessionName} · ${formatCalendarDate(s.sessionDate)}`
      : this.languageService.t('home.dashboard.registered');
  });
  protected readonly hasSession = computed(() => this.data()?.attended != null);
  protected readonly total = computed(() => this.data()?.totalPersons ?? 0);
  /** Encendidos: con sesión, los presentes; sin sesión, todos los inscritos. */
  protected readonly lit = computed(() => (this.hasSession() ? (this.data()?.attended ?? 0) : this.total()));
  protected readonly percentLabel = computed(() => formatPercent(percentOf(this.lit(), this.total())));
  /** Un punto por persona inscrita. */
  protected readonly dots = computed(() => Array.from({ length: this.total() }, (_, i) => i));

  protected readonly genders = computed(() =>
    this.meters(this.data()?.byGender.filter((g) => g.key !== '') ?? [], (key) =>
      this.languageService.t(key === 'M' ? 'home.dashboard.men' : 'home.dashboard.women')
    )
  );
  protected readonly noGender = computed(() => this.data()?.byGender.find((g) => g.key === '') ?? null);
  protected readonly types = computed(() =>
    this.meters(this.data()?.byDelegateType ?? [], (key) => key || this.languageService.t('home.dashboard.noType'))
  );
  protected readonly regions = computed(() =>
    this.meters(this.data()?.byRegion ?? [], (key) =>
      key ? key.replace('REGIÓN', this.languageService.t('home.dashboard.regionShort')) : this.languageService.t('home.dashboard.others')
    )
  );

  constructor() {
    void this.init();

    const clockTimer = setInterval(() => this.clock.set(time()), 1000);
    const dataTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && (this.sessionId() || this.offline())) {
        void this.load();
      }
    }, REFRESH_MS);

    // Salir de la pantalla completa (Esc, F11) también sale del modo proyección.
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        this.exitScreen();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    effect(() => {
      if (this.pantalla() === '1') {
        this.presenting.set(true);
      }
    });
    effect(() => {
      document.documentElement.style.fontSize = this.presenting() ? SCREEN_FONT_SIZE : '';
    });
    // Cuando cambia la cifra: contar hasta ella y hacer destellar los puntos nuevos.
    effect(() => {
      const target = this.lit();
      untracked(() => this.animateTo(target));
    });

    inject(DestroyRef).onDestroy(() => {
      clearInterval(clockTimer);
      clearInterval(dataTimer);
      clearTimeout(this.freshTimer);
      cancelAnimationFrame(this.frame);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.documentElement.style.fontSize = '';
      void this.wakeLock?.release().catch(() => undefined);
    });
  }

  protected isFresh(index: number): boolean {
    const [from, to] = this.fresh();
    return index >= from && index < to;
  }

  protected enterScreen(): void {
    this.presenting.set(true);
    // Ambos son opcionales: sin pantalla completa (iPhone) igual se oculta el menú.
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    void this.keepAwake();
  }

  protected exitScreen(): void {
    if (!this.presenting()) {
      return;
    }
    this.presenting.set(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }

  private animateTo(target: number): void {
    const start = this.shown();
    cancelAnimationFrame(this.frame);
    // Al abrir la pantalla (start 0) se muestra el número final; solo se cuenta cuando llega alguien.
    if (start === 0 || start === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.shown.set(target);
      return;
    }
    // Solo destellan los que llegaron ahora (no en la primera carga ni al cambiar de sesión).
    if (target > start && start > 0) {
      this.fresh.set([start, target]);
      clearTimeout(this.freshTimer);
      this.freshTimer = setTimeout(() => this.fresh.set([0, 0]), FRESH_MS);
    }
    const began = performance.now();
    const duration = 900;
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.shown.set(Math.round(start + (target - start) * eased));
      if (t < 1) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Que la computadora del proyector no apague la pantalla durante el evento. */
  private async keepAwake(): Promise<void> {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> };
      };
      this.wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }

  private async init(): Promise<void> {
    try {
      const sessions = await this.eventService.sessionOptions(false);
      this.sessions.set(sessions);
      const stored = readStorage(SESSION_STORAGE_KEY);
      const initial =
        sessions.find((s) => String(s.eventSessionId) === stored) ?? sessions.find((s) => s.isOpen) ?? null;
      this.sessionId.set(initial ? String(initial.eventSessionId) : null);
    } catch {
      // Sin sesiones igual se muestra el padrón.
    }
    await this.load();
  }

  protected onSessionChange(value: string | null): void {
    this.sessionId.set(value && value !== NO_SESSION ? value : null);
    // No dejar en pantalla las cifras de otra sesión mientras llegan las nuevas.
    this.data.set(null);
    this.shown.set(0);
    void this.load();
  }

  private async load(): Promise<void> {
    const request = ++this.request;
    try {
      const data = await this.dashboardService.summary(this.sessionId() ? Number(this.sessionId()) : null);
      if (request !== this.request) {
        return; // llegó tarde: ya se pidió otra cosa
      }
      this.data.set(data);
      this.errorCode.set(null);
      this.offline.set(false);
    } catch (error) {
      if (request !== this.request) {
        return;
      }
      // Con cifras en pantalla no se reemplazan por un error: solo se avisa "sin conexión".
      if (!this.data()) {
        this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
      }
      this.offline.set(true);
    }
  }

  private meters(groups: DashboardGroup[], label: (key: string) => string): Meter[] {
    const max = Math.max(1, ...groups.map((g) => g.total));
    return groups.map((g) => ({
      key: g.key,
      label: label(g.key),
      total: g.total,
      attended: g.attended,
      fill: g.attended == null ? (g.total / max) * 100 : percentOf(g.attended, g.total),
    }));
  }
}

function percentOf(part: number, total: number): number {
  return total ? (part / total) * 100 : 0;
}

/** Entero, salvo cuando hay alguien pero es menos del 10%: "1,7%" en vez de "2%". */
function formatPercent(value: number): string {
  return `${value > 0 && value < 10 ? value.toFixed(1).replace('.', ',') : Math.round(value)}%`;
}

function time(): string {
  return new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
