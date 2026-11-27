import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { DialogService } from '../../../core/dialog/dialog.service';
import { downloadBlob } from '../../../core/files/download';
import { ToastService } from '../../../core/toast/toast.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { FilterField, Filters, FilterValues } from '../../../shared/components/filters/filters';
import { Table, TableAction, TableColumn } from '../../../shared/components/table/table';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { PersonFormDialog, PersonFormDialogData } from '../person-form-dialog/person-form-dialog';
import { PersonImportDialog } from '../person-import-dialog/person-import-dialog';
import { PersonQrDialog, PersonQrDialogData } from '../person-qr-dialog/person-qr-dialog';
import { Person, PersonFilters } from '../person.models';
import { PersonService } from '../person.service';

const DELEGATE_TYPES = ['Delegado Regular', 'Delegado General', 'Delegado General Adicional', 'Invitados'];

@Component({
  selector: 'app-persons-list',
  imports: [Filters, Table, ErrorState, TranslatePipe],
  templateUrl: './persons-list.html',
})
export class PersonsList {
  private readonly personService = inject(PersonService);
  private readonly dialogService = inject(DialogService);
  private readonly languageService = inject(LanguageService);
  private readonly toastService = inject(ToastService);

  protected readonly rows = signal<Person[]>([]);
  protected readonly totalRecords = signal(0);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly errorCode = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly downloadingZip = signal(false);

  private currentFilters: PersonFilters = {};

  protected readonly filterFields = computed<FilterField[]>(() => [
    { key: 'searchCriteria', label: this.languageService.t('persons.filters.search'), type: 'text' },
    {
      key: 'delegateType',
      label: this.languageService.t('persons.filters.delegateType'),
      type: 'select',
      options: DELEGATE_TYPES.map((type) => ({ value: type, label: type })),
    },
  ]);

  protected readonly columns = computed<TableColumn<Person>[]>(() => [
    { key: 'paternalSurname', header: this.languageService.t('persons.columns.paternal') },
    { key: 'maternalSurname', header: this.languageService.t('persons.columns.maternal'), format: (value) => (value as string) || '—' },
    { key: 'givenNames', header: this.languageService.t('persons.columns.givenNames') },
    { key: 'district', header: this.languageService.t('persons.columns.district'), format: (value) => (value as string) || '—' },
    { key: 'delegateType', header: this.languageService.t('persons.columns.delegateType'), format: (value) => (value as string) || '—' },
    { key: 'cardCode', header: this.languageService.t('persons.columns.cardCode') },
  ]);

  protected readonly actions = computed<TableAction<Person>[]>(() => [
    { label: this.languageService.t('persons.actions.qr'), icon: 'view', onClick: (row) => this.openQr(row) },
    { label: this.languageService.t('persons.actions.edit'), icon: 'edit', onClick: (row) => this.openForm(row) },
  ]);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    this.errorCode.set(null);
    this.loading.set(true);
    try {
      const result = await this.personService.list(this.pageNumber(), this.pageSize(), this.currentFilters);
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
      delegateType: values['delegateType'] ?? undefined,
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

  protected openForm(person: Person | null): void {
    const ref = this.dialogService.open<boolean, PersonFormDialogData, PersonFormDialog>(PersonFormDialog, {
      data: { person },
    });
    ref.closed.subscribe((saved) => {
      if (saved) {
        void this.load();
      }
    });
  }

  private openQr(person: Person): void {
    this.dialogService.open<void, PersonQrDialogData, PersonQrDialog>(PersonQrDialog, { data: { person } });
  }

  protected async downloadAllQr(): Promise<void> {
    this.downloadingZip.set(true);
    try {
      downloadBlob(await this.personService.allQrZip(), 'carnets-qr.zip');
    } catch {
      this.toastService.error(this.languageService.t('persons.qrZipError'));
    } finally {
      this.downloadingZip.set(false);
    }
  }

  protected openImport(): void {
    const ref = this.dialogService.open<boolean, void, PersonImportDialog>(PersonImportDialog);
    ref.closed.subscribe((imported) => {
      if (imported) {
        this.pageNumber.set(1);
        void this.load();
      }
    });
  }
}
