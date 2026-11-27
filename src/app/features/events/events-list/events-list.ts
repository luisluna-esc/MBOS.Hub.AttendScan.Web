import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { formatCalendarDate } from '../../../core/dates/calendar-date';
import { DialogService } from '../../../core/dialog/dialog.service';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { FilterField, Filters, FilterValues } from '../../../shared/components/filters/filters';
import { Table, TableAction, TableColumn } from '../../../shared/components/table/table';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { EventFormDialog, EventFormDialogData } from '../event-form-dialog/event-form-dialog';
import { EventSessionsDialog, EventSessionsDialogData } from '../event-sessions-dialog/event-sessions-dialog';
import { EventItem } from '../event.models';
import { EventService } from '../event.service';

@Component({
  selector: 'app-events-list',
  imports: [Filters, Table, ErrorState, TranslatePipe],
  templateUrl: './events-list.html',
})
export class EventsList {
  private readonly eventService = inject(EventService);
  private readonly dialogService = inject(DialogService);
  private readonly languageService = inject(LanguageService);
  private readonly toastService = inject(ToastService);

  protected readonly rows = signal<EventItem[]>([]);
  protected readonly totalRecords = signal(0);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = signal(10);
  protected readonly errorCode = signal<number | null>(null);
  protected readonly loading = signal(false);

  private currentFilters: { searchCriteria?: string; isActive?: boolean } = {};

  protected readonly filterFields = computed<FilterField[]>(() => [
    { key: 'searchCriteria', label: this.languageService.t('events.filters.search'), type: 'text' },
    {
      key: 'isActive',
      label: this.languageService.t('events.filters.status'),
      type: 'select',
      options: [
        { value: 'true', label: this.languageService.t('events.filters.active') },
        { value: 'false', label: this.languageService.t('events.filters.inactive') },
      ],
    },
  ]);

  protected readonly columns = computed<TableColumn<EventItem>[]>(() => [
    { key: 'name', header: this.languageService.t('events.columns.name') },
    { key: 'startDate', header: this.languageService.t('events.columns.startDate'), format: (value) => formatCalendarDate(value) },
    { key: 'endDate', header: this.languageService.t('events.columns.endDate'), format: (value) => formatCalendarDate(value) },
    {
      key: 'isActive',
      header: this.languageService.t('events.columns.status'),
      align: 'center',
      format: (value) => this.languageService.t(value ? 'events.filters.active' : 'events.filters.inactive'),
    },
  ]);

  protected readonly actions = computed<TableAction<EventItem>[]>(() => [
    { label: this.languageService.t('events.actions.sessions'), icon: 'menu', onClick: (row) => this.openSessions(row) },
    { label: this.languageService.t('events.actions.edit'), icon: 'edit', onClick: (row) => this.openForm(row) },
    { label: this.languageService.t('events.actions.delete'), icon: 'delete', variant: 'danger', onClick: (row) => this.confirmDelete(row) },
  ]);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    this.errorCode.set(null);
    this.loading.set(true);
    try {
      const result = await this.eventService.listEvents(this.pageNumber(), this.pageSize(), this.currentFilters);
      this.rows.set(result.items);
      this.totalRecords.set(result.totalRecords);
    } catch (error) {
      this.errorCode.set(error instanceof HttpErrorResponse ? error.status : 500);
    } finally {
      this.loading.set(false);
    }
  }

  protected onSearch(values: FilterValues): void {
    this.currentFilters = {
      searchCriteria: values['searchCriteria'] ?? undefined,
      isActive: values['isActive'] ? values['isActive'] === 'true' : undefined,
    };
    this.pageNumber.set(1);
    void this.load();
  }

  protected onClear(): void {
    this.currentFilters = {};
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

  protected openForm(event: EventItem | null): void {
    const ref = this.dialogService.open<boolean, EventFormDialogData, EventFormDialog>(EventFormDialog, {
      data: { event },
    });
    ref.closed.subscribe((saved) => {
      if (saved) {
        void this.load();
      }
    });
  }

  private openSessions(event: EventItem): void {
    this.dialogService.open<void, EventSessionsDialogData, EventSessionsDialog>(EventSessionsDialog, {
      data: { event },
    });
  }

  private confirmDelete(row: EventItem): void {
    const ref = this.dialogService.open<boolean, ConfirmDialogData, ConfirmDialog>(ConfirmDialog, {
      data: {
        title: this.languageService.t('events.delete.title'),
        message: this.languageService.t('events.delete.message', { name: row.name }),
        confirmLabel: this.languageService.t('events.actions.delete'),
      },
    });
    ref.closed.subscribe((confirmed) => {
      if (confirmed) {
        void this.deleteEvent(row);
      }
    });
  }

  private async deleteEvent(row: EventItem): Promise<void> {
    try {
      await this.eventService.deleteEvent(row.eventId);
      this.toastService.success(this.languageService.t('events.delete.success'));
      void this.load();
    } catch (error) {
      this.toastService.error(this.languageService.t('events.delete.error'), apiErrorMessage(error));
    }
  }
}
