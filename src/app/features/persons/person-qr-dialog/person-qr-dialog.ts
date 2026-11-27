import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { downloadBlob } from '../../../core/files/download';
import { Dialog } from '../../../shared/components/dialog/dialog';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { Person } from '../person.models';
import { PersonService } from '../person.service';

export interface PersonQrDialogData {
  person: Person;
}

/** QR del carnet de una persona, tal como se imprime (lo genera el servidor). */
@Component({
  selector: 'app-person-qr-dialog',
  imports: [Dialog, TranslatePipe],
  templateUrl: './person-qr-dialog.html',
})
export class PersonQrDialog implements OnDestroy {
  protected readonly data = inject<PersonQrDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef<void, PersonQrDialog>);
  private readonly personService = inject(PersonService);

  protected readonly imageUrl = signal<string | null>(null);
  protected readonly failed = signal(false);
  private blob: Blob | null = null;

  constructor() {
    void this.load();
  }

  ngOnDestroy(): void {
    const url = this.imageUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
  }

  private async load(): Promise<void> {
    try {
      this.blob = await this.personService.qrImage(this.data.person.personId);
      this.imageUrl.set(URL.createObjectURL(this.blob));
    } catch {
      this.failed.set(true);
    }
  }

  protected download(): void {
    if (this.blob) {
      const { listNumber, fullName, cardCode } = this.data.person;
      const prefix = listNumber != null ? `${String(listNumber).padStart(3, '0')} ` : '';
      downloadBlob(this.blob, `${prefix}${fullName} ${cardCode}.png`);
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
