import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { merge } from 'rxjs';
import { errorKey } from '../../core/api/errors';
import { Me, UpdateMeRequest } from '../../core/api/models';
import { UserApi } from '../../core/api/user-api';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { MIN_DATE, parseIsoDate, toIsoDate } from '../../core/time/dates';
import { TODAY } from '../../core/time/today';
import { ConfirmModalComponent } from '../../shared/confirm-modal.component';
import { IconComponent } from '../../shared/icon.component';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';
import { DeleteAccountDialogComponent } from './delete-account-dialog.component';
import { buildPatch, formValueFrom, paceToSeconds, timezoneOptions } from './profile-form';

const MAX_SUGGESTIONS = 100;

const integerValidator = (c: AbstractControl): ValidationErrors | null =>
  c.value === null || Number.isInteger(c.value) ? null : { integer: true };

const paceValidator = (c: AbstractControl): ValidationErrors | null =>
  c.value === '' || paceToSeconds(String(c.value)) !== null ? null : { pace: true };

@Component({
  selector: 'app-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    IconComponent,
    PasswordToggleComponent,
    DeleteAccountDialogComponent,
    ConfirmModalComponent,
    RouterLink,
    TranslocoPipe,
  ],
  host: { class: 'ui-page' },
  styles: `
    :host {
      max-width: 820px;
      margin: 0 auto;
    }
    .ui-panel {
      margin-bottom: 12px;
      padding: 16px 18px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 10px;
      margin-bottom: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 14px;
    }
    .grid.three {
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }
    // compare solo quando serve: un segno arancione la distingue
    .needed {
      padding-left: 10px;
      border-left: 2px solid var(--ui-accent);
    }
    .save-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      margin: 4px 0 20px;
    }
    .save-bar .ui-alert {
      flex: 1 1 100%;
    }
    .ok {
      margin: 0;
      font-size: 13px;
      color: #4ade80;
    }
    .policy {
      margin: 8px 0 0;
    }
    .ui-panel .ui-alert {
      margin: 10px 0 0;
    }
    .danger {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      border-color: rgba(229, 72, 77, 0.35);
    }
    .danger .ui-muted {
      margin-top: 4px;
    }
    .danger-btn {
      border-color: rgba(229, 72, 77, 0.55);
      color: var(--ui-danger);
    }
  `,
  template: `
    <h1 class="ui-h1">{{ 'profile.title' | transloco }}</h1>

    @if (loadError()) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="load-error">
        {{ loadError()! | transloco }}
      </p>
    } @else if (me() === null) {
      <div
        class="ui-progress"
        role="progressbar"
        [attr.aria-label]="'profile.loading' | transloco"
      ></div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <section class="ui-panel">
          <h2 class="ui-h2 head">{{ 'profile.accountTitle' | transloco }}</h2>
          <div class="grid">
            <div class="ui-form-row">
              <label class="ui-label" for="profile-email">{{ 'profile.email' | transloco }}</label>
              <div class="ui-field">
                <app-icon name="mail" />
                <input
                  id="profile-email"
                  type="email"
                  autocomplete="email"
                  data-testid="email"
                  formControlName="email"
                />
              </div>
              @if (showError('email')) {
                <span class="ui-hint ui-hint--error">{{ 'profile.errors.email' | transloco }}</span>
              }
            </div>
            <div class="ui-form-row">
              <label class="ui-label" for="profile-username">{{
                'profile.username' | transloco
              }}</label>
              <div class="ui-field">
                <app-icon name="user" />
                <input
                  id="profile-username"
                  type="text"
                  autocomplete="username"
                  data-testid="username"
                  formControlName="username"
                />
              </div>
              @if (showError('username')) {
                <span class="ui-hint ui-hint--error">{{
                  'profile.errors.username' | transloco
                }}</span>
              }
            </div>
            <div class="ui-form-row">
              <label class="ui-label" for="profile-password">{{
                'profile.newPassword' | transloco
              }}</label>
              <div class="ui-field">
                <app-icon name="lock" />
                <input
                  #newPw
                  id="profile-password"
                  type="password"
                  autocomplete="new-password"
                  data-testid="password"
                  formControlName="password"
                />
                <app-password-toggle [target]="newPw" />
              </div>
              @if (showError('password')) {
                <span class="ui-hint ui-hint--error">{{
                  'profile.errors.password' | transloco
                }}</span>
              } @else {
                <span class="ui-hint">{{ 'profile.newPasswordHint' | transloco }}</span>
              }
            </div>
            @if (needsCurrentPassword()) {
              <div class="ui-form-row needed">
                <label class="ui-label" for="profile-current-password">{{
                  'profile.currentPassword' | transloco
                }}</label>
                <div class="ui-field">
                  <app-icon name="lock" />
                  <input
                    #currentPw
                    id="profile-current-password"
                    type="password"
                    autocomplete="current-password"
                    data-testid="current-password"
                    formControlName="currentPassword"
                  />
                  <app-password-toggle [target]="currentPw" />
                </div>
                <span class="ui-hint">{{ 'profile.currentPasswordHint' | transloco }}</span>
              </div>
            }
          </div>
        </section>

        <section class="ui-panel">
          <h2 class="ui-h2 head">{{ 'profile.preferencesTitle' | transloco }}</h2>
          <div class="grid">
            <div class="ui-form-row">
              <label class="ui-label" for="profile-language">{{
                'profile.language' | transloco
              }}</label>
              <div class="ui-field">
                <select id="profile-language" data-testid="language" formControlName="language">
                  <option value="it">{{ 'profile.languageIt' | transloco }}</option>
                  <option value="en">{{ 'profile.languageEn' | transloco }}</option>
                </select>
              </div>
            </div>
            <div class="ui-form-row">
              <label class="ui-label" for="profile-timezone">{{
                'profile.timezone' | transloco
              }}</label>
              <div class="ui-field">
                <input
                  id="profile-timezone"
                  type="text"
                  autocomplete="off"
                  list="profile-timezones"
                  data-testid="timezone"
                  formControlName="timezone"
                />
              </div>
              <datalist id="profile-timezones" data-testid="timezone-options">
                @for (zone of suggestions(); track zone) {
                  <option [value]="zone"></option>
                }
              </datalist>
              @if (showError('timezone')) {
                <span class="ui-hint ui-hint--error">{{
                  'profile.errors.timezone' | transloco
                }}</span>
              }
            </div>
          </div>
        </section>

        @if (isAthlete()) {
          <section class="ui-panel">
            <div class="head">
              <h2 class="ui-h2">{{ 'profile.physioTitle' | transloco }}</h2>
              <span class="ui-muted">{{ 'profile.physioHint' | transloco }}</span>
            </div>
            <div class="grid three">
              <div class="ui-form-row">
                <label class="ui-label" for="profile-birth-date">{{
                  'profile.birthDate' | transloco
                }}</label>
                <div class="ui-field">
                  <input
                    id="profile-birth-date"
                    type="date"
                    data-testid="birth-date"
                    formControlName="birthDate"
                    [min]="minDate"
                    [max]="maxDate"
                  />
                </div>
                @if (showError('birthDate')) {
                  <span class="ui-hint ui-hint--error">{{
                    'profile.errors.birthDate' | transloco
                  }}</span>
                }
              </div>
              <div class="ui-form-row">
                <label class="ui-label" for="profile-sex">{{ 'profile.sex' | transloco }}</label>
                <div class="ui-field">
                  <select id="profile-sex" data-testid="sex" formControlName="sex">
                    <option value="">{{ 'profile.sexUnset' | transloco }}</option>
                    <option value="male">{{ 'profile.sexMale' | transloco }}</option>
                    <option value="female">{{ 'profile.sexFemale' | transloco }}</option>
                    <option value="other">{{ 'profile.sexOther' | transloco }}</option>
                  </select>
                </div>
              </div>
              @for (f of visibleNumberFields(); track f.control) {
                <div class="ui-form-row">
                  <label class="ui-label" [for]="'profile-' + f.testId">{{
                    f.label | transloco
                  }}</label>
                  <div class="ui-field">
                    <input
                      type="number"
                      [id]="'profile-' + f.testId"
                      [step]="f.step"
                      [attr.inputmode]="f.step === 1 ? 'numeric' : 'decimal'"
                      [attr.data-testid]="f.testId"
                      [formControlName]="f.control"
                    />
                  </div>
                  @if (showError(f.control)) {
                    <span class="ui-hint ui-hint--error">{{ f.error | transloco }}</span>
                  }
                </div>
              }
              <div class="ui-form-row">
                <label class="ui-label" for="profile-pace">{{
                  'profile.thresholdPace' | transloco
                }}</label>
                <div class="ui-field">
                  <input
                    id="profile-pace"
                    type="text"
                    autocomplete="off"
                    placeholder="4:30"
                    data-testid="pace"
                    formControlName="thresholdPace"
                  />
                </div>
                @if (showError('thresholdPace')) {
                  <span class="ui-hint ui-hint--error">{{
                    'profile.errors.pace' | transloco
                  }}</span>
                } @else {
                  <span class="ui-hint">{{ 'profile.thresholdPaceHint' | transloco }}</span>
                }
              </div>
            </div>
          </section>
        }

        <div class="save-bar">
          @if (saveError()) {
            <p class="ui-alert ui-alert--error" role="alert" data-testid="save-error">
              {{ saveError()! | transloco }}
            </p>
          }
          @if (saved()) {
            <p class="ok" role="status" data-testid="saved">✓ {{ 'profile.saved' | transloco }}</p>
          }
          <button
            class="ui-btn"
            type="submit"
            data-testid="save"
            [disabled]="!canSave() || saving() || consentBusy()"
          >
            {{ (saving() ? 'profile.saving' : 'profile.save') | transloco }}
          </button>
        </div>
      </form>

      <section class="ui-panel" data-testid="privacy-section">
        <h2 class="ui-h2 head">{{ 'profile.privacy.title' | transloco }}</h2>
        <label class="ui-check">
          <input
            type="checkbox"
            data-testid="hr-consent-toggle"
            [checked]="hrConsent()"
            [disabled]="consentBusy() || saving()"
            (change)="changeHrConsent($event)"
          />
          <span>{{ 'profile.privacy.hrConsent' | transloco }}</span>
        </label>
        @if (!hrConsent()) {
          <p class="ui-hint" data-testid="hr-consent-hint">
            {{ 'profile.privacy.hrConsentHint' | transloco }}
          </p>
        }
        @if (consentError()) {
          <p class="ui-alert ui-alert--error" role="alert" data-testid="consent-error">
            {{ consentError()! | transloco }}
          </p>
        }
        <p class="ui-muted policy">
          <a class="ui-link" routerLink="/privacy" data-testid="privacy-link">{{
            'profile.privacy.policyLink' | transloco
          }}</a>
        </p>
      </section>

      <section class="ui-panel danger">
        <div>
          <h2 class="ui-h2">{{ 'profile.delete.title' | transloco }}</h2>
          <p class="ui-muted">{{ 'profile.delete.hint' | transloco }}</p>
        </div>
        <button
          class="ui-btn ui-btn--secondary danger-btn"
          type="button"
          data-testid="delete-account"
          (click)="deleteAccount()"
        >
          {{ 'profile.delete.button' | transloco }}
        </button>
      </section>

      <app-delete-account-dialog />
      <app-confirm-modal
        #revokeConfirm
        title="profile.privacy.revoke.title"
        message="profile.privacy.revoke.message"
        confirm="profile.privacy.revoke.confirm"
      />
    }
  `,
})
export class ProfilePage {
  private readonly userApi = inject(UserApi);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly deleteDialog = viewChild(DeleteAccountDialogComponent);
  private readonly revokeModal = viewChild(ConfirmModalComponent);

  /** La data di nascita non può essere nel futuro né anteriore al 1900 (ISO, per il campo nativo). */
  protected readonly minDate = toIsoDate(MIN_DATE);
  protected readonly maxDate = toIsoDate(inject(TODAY)());

  /** Campi numerici dei dati fisiologici: stessa struttura, cambiano etichetta e regole. */
  protected readonly numberFields = [
    {
      control: 'weightKg',
      testId: 'weight',
      label: 'profile.weight',
      step: 0.1,
      error: 'profile.errors.positiveNumber',
    },
    {
      control: 'maxHr',
      testId: 'max-hr',
      label: 'profile.maxHr',
      step: 1,
      error: 'profile.errors.positiveInteger',
    },
    {
      control: 'restingHr',
      testId: 'resting-hr',
      label: 'profile.restingHr',
      step: 1,
      error: 'profile.errors.positiveInteger',
    },
    {
      control: 'ftpWatts',
      testId: 'ftp',
      label: 'profile.ftp',
      step: 1,
      error: 'profile.errors.positiveInteger',
    },
  ] as const;

  protected readonly me = signal<Me | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saved = signal(false);

  protected readonly isAthlete = computed(() => this.auth.role() === 'athlete');

  /** Consenso al trattamento della frequenza cardiaca (stato lato server). */
  protected readonly hrConsent = computed(() => this.me()?.hr_consent ?? false);
  protected readonly consentBusy = signal(false);
  protected readonly consentError = signal<string | null>(null);

  /** Senza consenso i campi di frequenza cardiaca non compaiono. */
  protected readonly visibleNumberFields = computed(() =>
    this.hrConsent()
      ? this.numberFields
      : this.numberFields.filter((f) => f.control !== 'maxHr' && f.control !== 'restingHr'),
  );

  private readonly timezones = signal<string[]>(timezoneOptions());

  /** Vuota, oppure una data reale tra il 1900 e oggi. */
  private readonly birthDateValidator = (c: AbstractControl): ValidationErrors | null => {
    if (c.value === '' || c.value === null) return null;
    const date = parseIsoDate(String(c.value));
    return date !== null && c.value >= this.minDate && c.value <= this.maxDate
      ? null
      : { birthDate: true };
  };

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(255)],
    }),
    // stesse regole del backend: 3-50 caratteri tra lettere ASCII, cifre, _ . -
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9_.-]{3,50}$/)],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.minLength(8)] }),
    currentPassword: new FormControl('', { nonNullable: true }),
    language: new FormControl('it', { nonNullable: true }),
    timezone: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        (c) => (this.timezones().includes(c.value) ? null : { timezone: true }),
      ],
    }),
    birthDate: new FormControl('', { nonNullable: true, validators: [this.birthDateValidator] }),
    sex: new FormControl('', { nonNullable: true }),
    weightKg: new FormControl<number | null>(null, [Validators.min(0.1)]),
    maxHr: new FormControl<number | null>(null, [Validators.min(1), integerValidator]),
    restingHr: new FormControl<number | null>(null, [Validators.min(1), integerValidator]),
    ftpWatts: new FormControl<number | null>(null, [Validators.min(1), integerValidator]),
    thresholdPace: new FormControl('', { nonNullable: true, validators: [paceValidator] }),
  });

  /** Contatore incrementato a ogni modifica del form: i segnali derivati si ricalcolano da qui. */
  private readonly formTick = signal(0);

  private readonly patch = computed<UpdateMeRequest>(() => {
    this.formTick();
    const me = this.me();
    return me === null
      ? {}
      : buildPatch(me, this.form.getRawValue(), this.isAthlete(), me.hr_consent);
  });

  /** Per cambiare email o password il backend chiede la password attuale. */
  protected readonly needsCurrentPassword = computed(() => {
    const p = this.patch();
    return p.email !== undefined || p.password !== undefined;
  });

  protected readonly canSave = computed(() => {
    this.formTick();
    if (Object.keys(this.patch()).length === 0 || !this.form.valid) return false;
    return !this.needsCurrentPassword() || this.form.controls.currentPassword.value !== '';
  });

  /** Suggerimenti del campo fuso orario (datalist nativa). */
  protected readonly suggestions = computed(() => {
    this.formTick();
    const zones = this.timezones();
    const value = this.form.controls.timezone.value;
    // un valore già valido (es. quello salvato) non filtra: si vede l'elenco intero
    if (zones.includes(value)) return zones;
    const text = value.trim().toLowerCase();
    return zones.filter((z) => z.toLowerCase().includes(text)).slice(0, MAX_SUGGESTIONS);
  });

  constructor() {
    merge(this.form.valueChanges, this.form.statusChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.formTick.update((n) => n + 1));
    // modificando il form spariscono l'esito e l'errore del salvataggio precedente
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.saved.set(false);
      this.saveError.set(null);
    });

    this.userApi
      .me()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (me) => this.load(me),
        error: (err: unknown) => this.loadError.set(errorKey(err)),
      });
  }

  /** Il messaggio d'errore di un campo compare solo dopo che l'utente l'ha lasciato. */
  protected showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected save(): void {
    if (!this.canSave() || this.saving() || this.consentBusy()) return;
    const patch = this.patch();
    this.saving.set(true);
    this.saveError.set(null);
    this.userApi.update(patch).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.load(updated);
        this.saved.set(true);
        if (patch.email !== undefined || patch.username !== undefined) {
          this.auth.updateUser({
            id: updated.id,
            email: updated.email,
            username: updated.username,
            role: updated.role,
          });
        }
        // la nuova lingua si applica subito all'interfaccia
        if (patch.language === 'it' || patch.language === 'en') {
          this.language.set(patch.language);
        }
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.saveError.set(errorKey(err));
      },
    });
  }

  protected async deleteAccount(): Promise<void> {
    const dialog = this.deleteDialog();
    // account eliminato: la sessione non vale più, il logout porta a /login
    if (dialog && (await dialog.open())) this.auth.logout();
  }

  /**
   * Dare il consenso è immediato; revocarlo chiede conferma perché cancella i dati. La casella è
   * fuori dal form: in caso di annullamento o errore si riporta allo stato del server.
   */
  protected async changeHrConsent(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const consent = box.checked;
    // il salvataggio del profilo e il cambio di consenso non si sovrappongono
    if (this.saving()) {
      box.checked = !consent;
      return;
    }
    this.consentError.set(null);
    if (!consent && !(await this.revokeModal()?.ask())) {
      box.checked = true;
      return;
    }
    if (this.saving()) {
      box.checked = !consent;
      return;
    }
    this.consentBusy.set(true);
    this.userApi.setHrConsent(consent).subscribe({
      next: (updated) => {
        this.consentBusy.set(false);
        this.load(updated);
      },
      error: (err: unknown) => {
        this.consentBusy.set(false);
        box.checked = !consent;
        this.consentError.set(errorKey(err));
      },
    });
  }

  /** Imposta il profilo caricato come nuovo riferimento e riallinea il form. */
  private load(me: Me): void {
    this.me.set(me);
    this.timezones.set(timezoneOptions(Intl, me.profile.timezone));
    this.form.reset(formValueFrom(me));
  }
}
