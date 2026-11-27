import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { formatCalendarDate } from '../../../core/dates/calendar-date';
import { DialogService } from '../../../core/dialog/dialog.service';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { Dialog } from '../../../shared/components/dialog/dialog';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { Table, TableAction, TableColumn } from '../../../shared/components/table/table';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { SessionFormDialog, SessionFormDialogData } from '../session-form-dialog/session-form-dialog';
import { EventItem, EventSession } from '../event.models';
import { EventService } from '../event.service';

export interface EventSessionsDialogData {
  event: EventItem;
}

/** Sesiones de un evento: cada una toma asistencia por separado (una vez por persona). */
@Component({
  selector: 'app-event-sessions-dialog',
  imports: [Dialog, Table, ErrorState, TranslatePipe],
  templateUrl: './event-sessions-dialog.html',
})
export class EventSessionsDialog {
  protected readonly data = inject<EventSessionsDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef<void, EventSessionsDialog>);
  private readonly eventService = inject(EventService);
  private readonly dialogService = inject(DialogService);
  private readonly languageService = inject(LanguageService);
  private readonly toastService = inject(ToastService);

  protected readonly rows = signal<EventSession[]>([]);
  protected readonly loading = signal(false);
  protected readonly errorCode = signal<number | null>(null);

  protected readonly columns = computed<TableColumn<EventSession>[]>(() => [
    { key: 'name', header: this.languageService.t('sessions.columns.name') },
    { key: 'sessionDate', header: this.languageService.t('sessions.columns.date'), format: (value) => formatCalendarDate(value) },
    {
      key: 'isOpen',
      header: this.languageService.t('sessions.columns.status'),
      align: 'center',
      format: (value) => this.languageService.t(value ? 'sessions.open' : 'sessions.closed'),
    },
    { key: 'attendanceCount', header: this.languageService.t('sessions.columns.attendance'), align: 'right' },
  ]);

  protected readonly actions = computed<TableAction<EventSession>[]>(() => [
    { label: this.languageService.t('sessions.actions.edit'), icon: 'edit', onClick: (row) => this.openForm(row) },
    {
      label: this.languageService.t('sessions.actions.delete'),
      icon: 'delete',
      variant: 'danger',
      disabled: (row) => row.attendanceCount > 0,
      onClick: (row) => this.confirmDelete(row),
    },
  ]);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    this.errorCode.set(null);
    this.loading.set(true);
    try {
      this.rows.set(await this.eventService.listSessions({ eventId: this.data.event.eventId }));
    } catch (error) {
      this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
    } finally {
      this.loading.set(false);
    }
  }

  protected openForm(session: EventSession | null): void {
    const ref = this.dialogService.open<boolean, SessionFormDialogData, SessionFormDialog>(SessionFormDialog, {
      data: { eventId: this.data.event.eventId, session },
    });
    ref.closed.subscribe((saved) => {
      if (saved) {
        void this.load();
      }
    });
  }

  private confirmDelete(row: EventSession): void {
    const ref = this.dialogService.open<boolean, ConfirmDialogData, ConfirmDialog>(ConfirmDialog, {
      data: {
        title: this.languageService.t('sessions.delete.title'),
        message: this.languageService.t('sessions.delete.message', { name: row.name }),
        confirmLabel: this.languageService.t('sessions.actions.delete'),
      },
    });
    ref.closed.subscribe(async (confirmed) => {
      if (!confirmed) {
        return;
      }
      try {
        await this.eventService.deleteSession(row.eventSessionId);
        this.toastService.success(this.languageService.t('sessions.delete.success'));
        void this.load();
      } catch (error) {
        this.toastService.error(this.languageService.t('sessions.delete.error'), apiErrorMessage(error));
      }
    });
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
