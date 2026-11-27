import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LanguageService } from '../../../core/i18n/language.service';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { FilterField, Filters, FilterValues } from '../../../shared/components/filters/filters';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { Table, TableColumn } from '../../../shared/components/table/table';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { SessionOption } from '../../events/event.models';
import { EventService } from '../../events/event.service';
import { AttendanceRow } from '../attendance.models';
import { AttendanceService } from '../attendance.service';

const SESSION_STORAGE_KEY = 'attendanceListSessionId';

/** Lista de asistentes de una sesión: lo último escaneado primero. */
@Component({
  selector: 'app-attendance-list',
  imports: [FormsModule, Filters, Table, ErrorState, Select, TranslatePipe],
  templateUrl: './attendance-list.html',
})
export class AttendanceList {
  private readonly attendanceService = inject(AttendanceService);
  private readonly eventService = inject(EventService);
  private readonly languageService = inject(LanguageService);

  protected readonly sessions = signal<SessionOption[]>([]);
  protected readonly sessionId = signal<string | null>(null);
  protected readonly rows = signal<AttendanceRow[]>([]);
  protected readonly totalRecords = signal(0);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = signal(50);
  protected readonly errorCode = signal<number | null>(null);
  protected readonly loading = signal(false);

  private searchCriteria: string | undefined;

  protected readonly sessionOptions = computed<SelectOption[]>(() =>
    this.sessions().map((session) => ({ value: String(session.eventSessionId), label: session.label }))
  );

  protected readonly filterFields = computed<FilterField[]>(() => [
    { key: 'searchCriteria', label: this.languageService.t('attendance.filters.search'), type: 'text' },
  ]);

  protected readonly columns = computed<TableColumn<AttendanceRow>[]>(() => [
    {
      key: 'scannedAt',
      header: this.languageService.t('attendance.columns.time'),
      format: (value) => new Date(value as string).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    },
    { key: 'fullName', header: this.languageService.t('attendance.columns.name') },
    { key: 'district', header: this.languageService.t('attendance.columns.district'), format: (value) => (value as string) || '—' },
    { key: 'delegateType', header: this.languageService.t('attendance.columns.delegateType'), format: (value) => (value as string) || '—' },
    { key: 'cardCode', header: this.languageService.t('attendance.columns.cardCode') },
  ]);

  constructor() {
    void this.loadSessions();
  }

  private async loadSessions(): Promise<void> {
    try {
      const sessions = await this.eventService.sessionOptions(false);
      this.sessions.set(sessions);
      const stored = readStorage(SESSION_STORAGE_KEY);
      const initial = sessions.find((s) => String(s.eventSessionId) === stored) ?? sessions.find((s) => s.isOpen) ?? sessions[0];
      if (initial) {
        this.onSessionChange(String(initial.eventSessionId));
      }
    } catch (error) {
      this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
    }
  }

  protected onSessionChange(value: string | null): void {
    this.sessionId.set(value);
    writeStorage(SESSION_STORAGE_KEY, value);
    this.pageNumber.set(1);
    void this.load();
  }

  protected async load(): Promise<void> {
    const sessionId = Number(this.sessionId());
    if (!sessionId) {
      this.rows.set([]);
      this.totalRecords.set(0);
      return;
    }
    this.errorCode.set(null);
    this.loading.set(true);
    try {
      const result = await this.attendanceService.list(this.pageNumber(), this.pageSize(), {
        eventSessionId: sessionId,
        searchCriteria: this.searchCriteria,
      });
      this.rows.set(result.items);
      this.totalRecords.set(result.totalRecords);
    } catch (error) {
      this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
    } finally {
      this.loading.set(false);
    }
  }

  protected onSearch(values: FilterValues): void {
    this.searchCriteria = values['searchCriteria'] ?? undefined;
    this.pageNumber.set(1);
    void this.load();
  }

  protected onClear(): void {
    this.searchCriteria = undefined;
    this.pageNumber.set(1);
    void this.load();
  }

  protected onPageChange(page: number): void {
    this.pageNumber.set(page);
    void this.load();
  }

  protected onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.pageNumber.set(1);
    void this.load();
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
