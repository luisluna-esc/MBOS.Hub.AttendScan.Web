import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, startWith } from 'rxjs';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { Dialog } from '../../../shared/components/dialog/dialog';
import { Input as AppInput } from '../../../shared/components/input/input';
import { Select, SelectOption } from '../../../shared/components/select/select';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { Person, PersonRequest } from '../person.models';
import { PersonService } from '../person.service';

export interface PersonFormDialogData {
  person: Person | null;
}

/** Mismos datos que la lista de delegados (Excel). */
@Component({
  selector: 'app-person-form-dialog',
  imports: [ReactiveFormsModule, Dialog, AppInput, Select, TranslatePipe],
  templateUrl: './person-form-dialog.html',
})
export class PersonFormDialog {
  private readonly data = inject<PersonFormDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef<boolean, PersonFormDialog>);
  private readonly personService = inject(PersonService);
  private readonly toastService = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly saving = signal(false);
  protected readonly isEdit = !!this.data.person;
  protected readonly cardCode = this.data.person?.cardCode ?? null;

  protected readonly genderOptions = computed<SelectOption[]>(() => [
    { value: 'M', label: this.languageService.t('persons.form.male') },
    { value: 'F', label: this.languageService.t('persons.form.female') },
  ]);

  private readonly person = this.data.person;

  protected readonly form = new FormGroup({
    paternalSurname: new FormControl(this.person?.paternalSurname ?? '', { nonNullable: true, validators: [Validators.required] }),
    maternalSurname: new FormControl(this.person?.maternalSurname ?? '', { nonNullable: true }),
    givenNames: new FormControl(this.person?.givenNames ?? '', { nonNullable: true, validators: [Validators.required] }),
    listNumber: new FormControl(this.person?.listNumber != null ? String(this.person.listNumber) : '', { nonNullable: true }),
    region: new FormControl(this.person?.region ?? '', { nonNullable: true }),
    district: new FormControl(this.person?.district ?? '', { nonNullable: true }),
    church: new FormControl(this.person?.church ?? '', { nonNullable: true }),
    position: new FormControl(this.person?.position ?? '', { nonNullable: true }),
    delegateType: new FormControl(this.person?.delegateType ?? '', { nonNullable: true }),
    age: new FormControl(this.person?.age != null ? String(this.person.age) : '', { nonNullable: true }),
    gender: new FormControl(this.person?.gender ?? '', { nonNullable: true }),
  });

  protected readonly formInvalid = toSignal(
    this.form.statusChanges.pipe(
      startWith(this.form.status),
      map((status) => status !== 'VALID'),
      takeUntilDestroyed()
    ),
    { initialValue: false }
  );

  protected readonly saveDisabled = computed(() => this.formInvalid() || this.saving());

  protected async onSave(): Promise<void> {
    if (this.saveDisabled()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    const raw = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const number = (value: string) => (value.trim() ? Number(value) : null);
    const request: PersonRequest = {
      personId: this.person?.personId ?? 0,
      paternalSurname: raw.paternalSurname,
      maternalSurname: text(raw.maternalSurname),
      givenNames: raw.givenNames,
      listNumber: number(raw.listNumber),
      region: text(raw.region),
      district: text(raw.district),
      church: text(raw.church),
      position: text(raw.position),
      delegateType: text(raw.delegateType),
      age: number(raw.age),
      gender: (raw.gender || null) as 'M' | 'F' | null,
    };

    try {
      if (this.isEdit) {
        await this.personService.update(request.personId, request);
      } else {
        await this.personService.create(request);
      }
      this.toastService.success(this.languageService.t('persons.form.success'));
      this.dialogRef.close(true);
    } catch (error) {
      this.toastService.error(this.languageService.t('persons.form.error'), apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected onCancel(): void {
    this.dialogRef.close(false);
  }
}
