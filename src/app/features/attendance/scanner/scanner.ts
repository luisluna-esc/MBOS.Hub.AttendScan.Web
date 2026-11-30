import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import QrScanner from 'qr-scanner';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { SessionOption } from '../../events/event.models';
import { EventService } from '../../events/event.service';
import { ScanStatus } from '../attendance.models';
import { AttendanceService } from '../attendance.service';

/** Estado de la cámara, de él depende qué se muestra sobre el visor. */
type CameraState = 'starting' | 'scanning' | 'paused' | 'denied' | 'no-camera' | 'insecure' | 'error';

/** Resultado de un escaneo tal como se muestra: lo que respondió el servidor, o 'Error' si no respondió. */
type ScanOutcome = ScanStatus | 'Error';

export interface ScanView {
  outcome: ScanOutcome;
  fullName: string | null;
  code: string;
  /** Hora de la asistencia (la original si ya estaba registrado) o del intento si falló. */
  time: Date;
  message: string | null;
}

/** El mismo código leído otra vez dentro de esta ventana se ignora (la cámara lo ve varias veces por segundo). */
const DUPLICATE_WINDOW_MS = 3000;
/** Cuánto dura el destello del visor después de una lectura. */
const FLASH_MS = 700;
const MAX_RECENT = 30;
const SESSION_STORAGE_KEY = 'scanSessionId';

@Component({
  selector: 'app-scanner',
  imports: [FormsModule, Select, TranslatePipe, DatePipe],
  templateUrl: './scanner.html',
})
export class Scanner implements OnDestroy {
  private readonly attendanceService = inject(AttendanceService);
  private readonly eventService = inject(EventService);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  protected readonly state = signal<CameraState>('starting');
  protected readonly flash = signal<ScanOutcome | null>(null);
  protected readonly last = signal<ScanView | null>(null);
  protected readonly recent = signal<ScanView[]>([]);
  protected readonly busy = signal(false);
  protected readonly attendanceCount = signal<number | null>(null);
  protected readonly hasFlash = signal(false);
  protected readonly flashOn = signal(false);
  protected readonly canSwitchCamera = signal(false);

  protected readonly sessions = signal<SessionOption[]>([]);
  protected readonly sessionsLoaded = signal(false);
  /** Eventos activos sin sesiones: se avisa para que no parezca que "desaparecieron". */
  protected readonly eventsWithoutSessions = signal<string[]>([]);
  protected readonly sessionId = signal<string | null>(null);
  protected readonly sessionOptions = computed<SelectOption[]>(() =>
    this.sessions().map((session) => ({ value: String(session.eventSessionId), label: session.label }))
  );

  private scanner: QrScanner | null = null;
  private facing: 'environment' | 'user' = 'environment';
  private lastCode = '';
  private lastCodeAt = 0;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private audio: AudioContext | null = null;

  constructor() {
    void this.loadSessions();
    // El <video> recién existe después del primer render.
    afterNextRender(() => void this.start());
  }

  ngOnDestroy(): void {
    clearTimeout(this.flashTimer);
    this.scanner?.destroy();
    this.scanner = null;
    void this.audio?.close();
  }

  private async loadSessions(): Promise<void> {
    try {
      const [sessions, withoutSessions] = await Promise.all([
        this.eventService.sessionOptions(true),
        this.eventService.activeEventsWithoutSessions(),
      ]);
      this.sessions.set(sessions);
      this.eventsWithoutSessions.set(withoutSessions);
      const stored = readStorage(SESSION_STORAGE_KEY);
      // Se recuerda la última sesión usada en este celular, mientras siga abierta.
      const initial = sessions.find((s) => String(s.eventSessionId) === stored) ?? (sessions.length === 1 ? sessions[0] : null);
      this.onSessionChange(initial ? String(initial.eventSessionId) : null);
    } catch {
      this.sessions.set([]);
    } finally {
      this.sessionsLoaded.set(true);
    }
  }

  protected onSessionChange(value: string | null): void {
    this.sessionId.set(value);
    writeStorage(SESSION_STORAGE_KEY, value);
    this.attendanceCount.set(null);
    this.last.set(null);
    this.lastCode = '';
  }

  private async start(): Promise<void> {
    // La cámara solo funciona en HTTPS (o localhost): el navegador ni siquiera pide permiso.
    if (!window.isSecureContext) {
      this.state.set('insecure');
      return;
    }
    if (!(await QrScanner.hasCamera())) {
      this.state.set('no-camera');
      return;
    }

    this.scanner = new QrScanner(this.video().nativeElement, (result) => void this.onDecode(result.data), {
      returnDetailedScanResult: true,
      preferredCamera: this.facing,
      maxScansPerSecond: 15,
      highlightScanRegion: false,
      highlightCodeOutline: false,
    });

    try {
      await this.scanner.start();
      this.state.set('scanning');
      await this.refreshCameraCapabilities();
    } catch (error) {
      this.state.set(this.isPermissionError(error) ? 'denied' : 'error');
    }
  }

  private async refreshCameraCapabilities(): Promise<void> {
    if (!this.scanner) {
      return;
    }
    this.hasFlash.set(await this.scanner.hasFlash());
    this.flashOn.set(this.scanner.isFlashOn());
    // Con el permiso ya dado, la lista de cámaras trae todas (antes puede venir vacía).
    this.canSwitchCamera.set((await QrScanner.listCameras()).length > 1);
  }

  private async onDecode(raw: string): Promise<void> {
    const code = raw.trim();
    const sessionId = Number(this.sessionId());
    const now = Date.now();
    // Sin sesión elegida no se registra nada; mientras se espera al servidor tampoco se lee otro.
    if (!code || !sessionId || this.busy()) {
      return;
    }
    if (code === this.lastCode && now - this.lastCodeAt < DUPLICATE_WINDOW_MS) {
      return;
    }
    this.lastCode = code;
    this.lastCodeAt = now;
    this.busy.set(true);

    let view: ScanView;
    try {
      const result = await this.attendanceService.scan(sessionId, code);
      this.attendanceCount.set(result.attendanceCount);
      view = {
        outcome: result.status,
        fullName: result.fullName,
        code: result.cardCode ?? code,
        time: result.scannedAt ? new Date(result.scannedAt) : new Date(),
        message: null,
      };
    } catch (error) {
      // No se sabe si quedó registrado: se permite volver a leer el mismo carnet enseguida.
      // Reintentar es seguro, el servidor nunca duplica (a lo sumo responde "ya registrado").
      this.lastCode = '';
      view = {
        outcome: 'Error',
        fullName: null,
        code,
        time: new Date(),
        message: error instanceof HttpErrorResponse && error.status === 0 ? null : (apiErrorMessage(error) ?? null),
      };
    } finally {
      this.busy.set(false);
    }

    this.last.set(view);
    this.recent.update((list) => [view, ...list].slice(0, MAX_RECENT));
    this.giveFeedback(view.outcome);
  }

  /** Vibración + sonido + destello distintos por resultado: se entiende sin mirar la pantalla. */
  private giveFeedback(outcome: ScanOutcome): void {
    if (outcome === 'Registered') {
      navigator.vibrate?.(80);
      this.tone([{ frequency: 1100, duration: 0.12 }]);
    } else if (outcome === 'AlreadyRegistered') {
      navigator.vibrate?.([60, 60, 60]);
      this.tone([{ frequency: 700, duration: 0.1 }, { frequency: 700, duration: 0.1, delay: 0.16 }]);
    } else {
      navigator.vibrate?.(350);
      this.tone([{ frequency: 260, duration: 0.35 }]);
    }

    this.flash.set(outcome);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flash.set(null), FLASH_MS);
  }

  private tone(notes: { frequency: number; duration: number; delay?: number }[]): void {
    try {
      this.audio ??= new AudioContext();
      for (const note of notes) {
        const start = this.audio.currentTime + (note.delay ?? 0);
        const oscillator = this.audio.createOscillator();
        const gain = this.audio.createGain();
        oscillator.frequency.value = note.frequency;
        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + note.duration);
        oscillator.connect(gain).connect(this.audio.destination);
        oscillator.start(start);
        oscillator.stop(start + note.duration);
      }
    } catch {
      // Sin audio (navegador sin AudioContext o bloqueado): basta con la vibración y el destello.
    }
  }

  protected async togglePause(): Promise<void> {
    if (!this.scanner) {
      return;
    }
    if (this.state() === 'paused') {
      await this.scanner.start();
      this.state.set('scanning');
    } else {
      await this.scanner.pause(true);
      this.state.set('paused');
    }
  }

  protected async toggleFlash(): Promise<void> {
    if (!this.scanner) {
      return;
    }
    await this.scanner.toggleFlash();
    this.flashOn.set(this.scanner.isFlashOn());
  }

  protected async switchCamera(): Promise<void> {
    if (!this.scanner) {
      return;
    }
    this.facing = this.facing === 'environment' ? 'user' : 'environment';
    await this.scanner.setCamera(this.facing);
    await this.refreshCameraCapabilities();
  }

  protected retry(): void {
    this.scanner?.destroy();
    this.scanner = null;
    this.state.set('starting');
    void this.start();
  }

  private isPermissionError(error: unknown): boolean {
    const text = String(error instanceof Error ? error.name + error.message : error);
    return /NotAllowed|Permission|denied/i.test(text);
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Sin almacenamiento (modo privado): solo no se recuerda la sesión elegida.
  }
}
