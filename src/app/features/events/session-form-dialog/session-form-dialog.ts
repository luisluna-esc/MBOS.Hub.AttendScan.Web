import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, startWith } from 'rxjs';
import { localDateIso } from '../../../core/dates/calendar-date';
import { apiErrorMessage } from '../../../core/http/clean-params';
import { LanguageService } from '../../../core/i18n/language.service';
import { ToastService } from '../../../core/toast/toast.service';
import { Checkbox } from '../../../shared/components/checkbox/checkbox';
import { DatePicker } from '../../../shared/components/date-picker/date-picker';
import { Dialog } from '../../../shared/components/dialog/dialog';
import { Input as AppInput } from '../../../shared/components/input/input';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { EventSession, EventSessionRequest } from '../event.models';
import { EventService } from '../event.service';

export interface SessionFormDialogData {
  eventId: number;
  session: EventSession | null;
}

@Component({
  selector: 'app-session-form-dialog',
  imports: [ReactiveFormsModule, Dialog, AppInput, DatePicker, Checkbox, TranslatePipe],
  templateUrl: './session-form-dialog.html',
})
export class SessionFormDialog {
  private readonly data = inject<SessionFormDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef<boolean, SessionFormDialog>);
  private readonly eventService = inject(EventService);
  private readonly toastService = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly saving = signal(false);
  protected readonly isEdit = !!this.data.session;

  protected readonly form = new FormGroup({
    name: new FormControl(this.data.session?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
    sessionDate: new FormControl<string | null>(this.data.session?.sessionDate?.slice(0, 10) ?? localDateIso(), {
      validators: [Validators.required],
    }),
    isOpen: new FormControl(this.data.session?.isOpen ?? true, { nonNullable: true }),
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
    const request: EventSessionRequest = {
      eventSessionId: this.data.session?.eventSessionId ?? 0,
      eventId: this.data.eventId,
      name: raw.name,
      sessionDate: raw.sessionDate!,
      isOpen: raw.isOpen,
    };

    try {
      if (this.isEdit) {
        await this.eventService.updateSession(request.eventSessionId, request);
      } else {
        await this.eventService.createSession(request);
      }
      this.toastService.success(this.languageService.t('sessions.form.success'));
      this.dialogRef.close(true);
    } catch (error) {
      this.toastService.error(this.languageService.t('sessions.form.error'), apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected onCancel(): void {
    this.dialogRef.close(false);
  }
}
