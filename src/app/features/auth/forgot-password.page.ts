import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { errorKey } from '../../core/api/errors';
import { LanguageToggleComponent } from '../../shared/language-toggle.component';
import { AUTH_PAGE_STYLES } from './auth-page.styles';

/**
 * Richiesta del link di reset della password. Dopo l'invio mostra sempre lo stesso messaggio:
 * il backend non rivela se l'email è registrata.
 */
@Component({
  selector: 'app-forgot-password-page',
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
      <h2>{{ 'auth.forgotTitle' | transloco }}</h2>

      @if (sent()) {
        <p class="notice" role="status">{{ 'auth.forgotSent' | transloco }}</p>
      } @else {
        <p>{{ 'auth.forgotIntro' | transloco }}</p>
        @if (error()) {
          <p class="error" role="alert">{{ error()! | transloco }}</p>
        }
        <form [formGroup]="form" (ngSubmit)="submit()">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'auth.email' | transloco }}</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="email" />
          </mat-form-field>
          <button mat-flat-button type="submit" [disabled]="form.invalid || busy()">
            {{ 'auth.forgotSubmit' | transloco }}
          </button>
        </form>
      }

      <p class="alt">
        <a routerLink="/login">{{ 'auth.backToLogin' | transloco }}</a>
      </p>
    </main>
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
