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
import { EventItem, EventRequest } from '../event.models';
import { EventService } from '../event.service';

export interface EventFormDialogData {
  event: EventItem | null;
}

@Component({
  selector: 'app-event-form-dialog',
  imports: [ReactiveFormsModule, Dialog, AppInput, DatePicker, Checkbox, TranslatePipe],
  templateUrl: './event-form-dialog.html',
})
export class EventFormDialog {
  private readonly data = inject<EventFormDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef<boolean, EventFormDialog>);
  private readonly eventService = inject(EventService);
  private readonly toastService = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly saving = signal(false);
  protected readonly isEdit = !!this.data.event;

  protected readonly form = new FormGroup({
    name: new FormControl(this.data.event?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl(this.data.event?.description ?? '', { nonNullable: true }),
    startDate: new FormControl<string | null>(this.data.event?.startDate?.slice(0, 10) ?? localDateIso(), {
      validators: [Validators.required],
    }),
    endDate: new FormControl<string | null>(this.data.event?.endDate?.slice(0, 10) ?? null),
    isActive: new FormControl(this.data.event?.isActive ?? true, { nonNullable: true }),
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
    const request: EventRequest = {
      eventId: this.data.event?.eventId ?? 0,
      name: raw.name,
      description: raw.description.trim() || null,
      startDate: raw.startDate!,
      endDate: raw.endDate || null,
      isActive: raw.isActive,
    };

    try {
      if (this.isEdit) {
        await this.eventService.updateEvent(request.eventId, request);
      } else {
        await this.eventService.createEvent(request);
      }
      this.toastService.success(this.languageService.t('events.form.success'));
      this.dialogRef.close(true);
    } catch (error) {
      this.toastService.error(this.languageService.t('events.form.error'), apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected onCancel(): void {
    this.dialogRef.close(false);
  }
}
