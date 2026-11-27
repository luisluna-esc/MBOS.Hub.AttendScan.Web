import { DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { Dialog } from '../../../shared/components/dialog/dialog';
import { Table, TableColumn } from '../../../shared/components/table/table';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { PersonImportResult, PersonImportRow, PersonImportStatus } from '../person.models';
import { PersonService } from '../person.service';

/**
 * Importar la lista de personas (Excel): primero una vista previa sin guardar nada; solo al
 * confirmar se crean las personas nuevas con su código de carnet. Con algún error no se importa
 * nada. Volver a subir el mismo Excel no duplica a nadie (los ya cargados salen como "Ya existe").
 */
@Component({
  selector: 'app-person-import-dialog',
  imports: [Dialog, Table, TranslatePipe],
  templateUrl: './person-import-dialog.html',
})
export class PersonImportDialog {
  private readonly dialogRef = inject(DialogRef<boolean, PersonImportDialog>);
  private readonly personService = inject(PersonService);
  private readonly toastService = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly file = signal<File | null>(null);
  protected readonly preview = signal<PersonImportResult | null>(null);
  protected readonly busy = signal(false);
  protected readonly imported = signal(false);
  protected readonly showOnly = signal<PersonImportStatus | null>(null);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = signal(20);

  protected readonly canCommit = computed(() => {
    const preview = this.preview();
    return !!preview && !preview.committed && preview.errorCount === 0 && preview.newCount > 0 && !this.busy();
  });

  protected readonly visibleRows = computed(() => {
    const rows = this.preview()?.rows ?? [];
    const only = this.showOnly();
    return only ? rows.filter((row) => row.status === only) : rows;
  });

  protected readonly pagedRows = computed(() => {
    const start = (this.pageNumber() - 1) * this.pageSize();
    return this.visibleRows().slice(start, start + this.pageSize());
  });

  protected readonly columns = computed<TableColumn<PersonImportRow>[]>(() => [
    { key: 'rowNumber', header: this.languageService.t('personImport.columns.row'), align: 'right' },
    { key: 'status', header: this.languageService.t('personImport.columns.status'), format: (value) => this.languageService.t(`personImport.status.${value}`) },
    { key: 'fullName', header: this.languageService.t('personImport.columns.name') },
    { key: 'district', header: this.languageService.t('personImport.columns.district'), format: (value) => (value as string) || '—' },
    {
      key: 'errors',
      header: this.languageService.t('personImport.columns.detail'),
      format: (value, row) => ((value as string[]).length ? (value as string[]).join(' ') : row.cardCode ?? ''),
    },
  ]);

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) {
      return;
    }
    this.file.set(file);
    this.preview.set(null);
    this.showOnly.set(null);
    this.pageNumber.set(1);
    await this.run(false);
  }

  protected async onCommit(): Promise<void> {
    if (!this.canCommit()) {
      return;
    }
    await this.run(true);
  }

  private async run(commit: boolean): Promise<void> {
    const file = this.file();
    if (!file) {
      return;
    }
    this.busy.set(true);
    try {
      const result = await this.personService.importExcel(file, commit);
      this.preview.set(result);
      if (result.committed) {
        this.imported.set(true);
        this.showOnly.set('New');
        this.pageNumber.set(1);
        this.toastService.success(this.languageService.t('personImport.success', { count: result.newCount }));
      }
    } catch (error) {
      this.toastService.error(this.languageService.t('personImport.error'), apiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected filter(status: PersonImportStatus | null): void {
    this.showOnly.set(status);
    this.pageNumber.set(1);
  }

  protected onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.pageNumber.set(1);
  }

  protected close(): void {
    this.dialogRef.close(this.imported());
  }
}
