import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { errorKey } from '../../core/api/errors';
import { IconComponent } from '../../shared/icon.component';
import { AuthLayoutComponent } from './auth-layout.component';
import { AUTH_PAGE_STYLES } from './auth-page.styles';

/**
 * Richiesta del link di reset della password. Dopo l'invio mostra sempre lo stesso messaggio:
 * il backend non rivela se l'email è registrata.
 */
@Component({
  selector: 'app-forgot-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, AuthLayoutComponent, IconComponent, TranslocoPipe],
  styles: AUTH_PAGE_STYLES,
  template: `
    <app-auth-layout title="auth.forgotTitle">
      @if (sent()) {
        <p class="ui-alert" role="status">{{ 'auth.forgotSent' | transloco }}</p>
      } @else {
        <p class="intro">{{ 'auth.forgotIntro' | transloco }}</p>
        @if (error()) {
          <p class="ui-alert ui-alert--error" role="alert">{{ error()! | transloco }}</p>
        }
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="ui-form-row">
            <label class="ui-label" for="forgot-email">{{ 'auth.email' | transloco }}</label>
            <div class="ui-field">
              <app-icon name="mail" />
              <input
                id="forgot-email"
                type="email"
                formControlName="email"
                autocomplete="email"
                [placeholder]="'auth.emailPlaceholder' | transloco"
              />
            </div>
          </div>
          <button class="ui-btn ui-btn--block" type="submit" [disabled]="form.invalid || busy()">
            {{ 'auth.forgotSubmit' | transloco }}
          </button>
        </form>
      }

      <p class="foot">
        <a class="ui-link" routerLink="/login">{{ 'auth.backToLogin' | transloco }}</a>
      </p>
    </app-auth-layout>
  `,
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.maxLength(255), Validators.pattern(/@/)]],
  });
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: () => {
        this.busy.set(false);
        this.sent.set(true);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorKey(err));
      },
    });
  }
}
