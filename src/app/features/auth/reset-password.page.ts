import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { errorKey } from '../../core/api/errors';
import { IconComponent } from '../../shared/icon.component';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';
import { AuthLayoutComponent } from './auth-layout.component';
import { AUTH_PAGE_STYLES } from './auth-page.styles';

const INVALID_LINK = 'errors.INVALID_RESET_TOKEN';

/** Le due password del modulo devono coincidere. */
function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirm } = group.value as { password: string; confirm: string };
  return password === confirm ? null : { mismatch: true };
}

/**
 * Pagina aperta dal link dell'email (`/reset-password?token=...`): sceglie la nuova password e
 * riporta al login con il messaggio di conferma.
 */
@Component({
  selector: 'app-reset-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthLayoutComponent,
    IconComponent,
    PasswordToggleComponent,
    TranslocoPipe,
  ],
  styles: AUTH_PAGE_STYLES,
  template: `
    <app-auth-layout title="auth.resetTitle">
      @if (error()) {
        <p class="ui-alert ui-alert--error" role="alert">{{ error()! | transloco }}</p>
      }

      @if (linkInvalid()) {
        <a class="ui-btn ui-btn--secondary ui-btn--block" routerLink="/forgot-password">{{
          'auth.requestNewLink' | transloco
        }}</a>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="ui-form-row">
            <label class="ui-label" for="reset-password">{{
              'auth.newPassword' | transloco
            }}</label>
            <div class="ui-field">
              <app-icon name="lock" />
              <input
                #pw
                id="reset-password"
                type="password"
                formControlName="password"
                autocomplete="new-password"
                aria-describedby="reset-password-hint"
              />
              <app-password-toggle [target]="pw" />
            </div>
            <small class="ui-hint" id="reset-password-hint">{{
              'auth.passwordHint' | transloco
            }}</small>
          </div>
          <div class="ui-form-row">
            <label class="ui-label" for="reset-confirm">{{
              'auth.confirmPassword' | transloco
            }}</label>
            <div class="ui-field">
              <app-icon name="lock" />
              <input
                #confirm
                id="reset-confirm"
                type="password"
                formControlName="confirm"
                autocomplete="new-password"
                aria-describedby="reset-confirm-hint"
              />
              <app-password-toggle [target]="confirm" />
            </div>
            @if (form.hasError('mismatch') && form.controls.confirm.value) {
              <small class="ui-hint ui-hint--error" id="reset-confirm-hint">{{
                'auth.passwordMismatch' | transloco
              }}</small>
            }
          </div>
          <button class="ui-btn ui-btn--block" type="submit" [disabled]="form.invalid || busy()">
            {{ 'auth.resetSubmit' | transloco }}
          </button>
        </form>
      }

      <p class="foot">
        <a class="ui-link" routerLink="/login">{{ 'auth.backToLogin' | transloco }}</a>
      </p>
    </app-auth-layout>
  `,
})
export class ResetPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );
  protected readonly busy = signal(false);
  /** Link senza token, oppure rifiutato dal backend (scaduto o già usato). */
  protected readonly linkInvalid = signal(!this.token);
  protected readonly error = signal<string | null>(this.token ? null : INVALID_LINK);

  protected submit(): void {
    if (!this.token || this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.resetPassword(this.token, this.form.getRawValue().password).subscribe({
      next: () => {
        void this.router.navigate(['/login'], { queryParams: { reset: 1 } });
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const key = errorKey(err);
        this.error.set(key);
        if (key === INVALID_LINK) this.linkInvalid.set(true);
      },
    });
  }
}
