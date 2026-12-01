import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { errorKey } from '../../core/api/errors';
import { LanguageToggleComponent } from '../../shared/language-toggle.component';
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
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    LanguageToggleComponent,
    TranslocoPipe,
  ],
  styles: AUTH_PAGE_STYLES,
  template: `
    <main class="auth-page">
      <div class="lang-row"><app-language-toggle /></div>
      <h1>{{ 'app.title' | transloco }}</h1>
      <h2>{{ 'auth.resetTitle' | transloco }}</h2>

      @if (error()) {
        <p class="error" role="alert">{{ error()! | transloco }}</p>
      }

      @if (linkInvalid()) {
        <p class="alt">
          <a routerLink="/forgot-password">{{ 'auth.requestNewLink' | transloco }}</a>
        </p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'auth.newPassword' | transloco }}</mat-label>
            <input
              matInput
              type="password"
              formControlName="password"
              autocomplete="new-password"
            />
            <mat-hint>{{ 'auth.passwordHint' | transloco }}</mat-hint>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'auth.confirmPassword' | transloco }}</mat-label>
            <input matInput type="password" formControlName="confirm" autocomplete="new-password" />
            @if (form.hasError('mismatch') && form.controls.confirm.value) {
              <mat-hint>{{ 'auth.passwordMismatch' | transloco }}</mat-hint>
            }
          </mat-form-field>
          <button mat-flat-button type="submit" [disabled]="form.invalid || busy()">
            {{ 'auth.resetSubmit' | transloco }}
          </button>
        </form>
      }

      <p class="alt">
        <a routerLink="/login">{{ 'auth.backToLogin' | transloco }}</a>
      </p>
    </main>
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
