import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { errorKey } from '../../core/api/errors';
import { IconComponent } from '../../shared/icon.component';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';
import { AuthLayoutComponent } from './auth-layout.component';
import { AUTH_PAGE_STYLES } from './auth-page.styles';

@Component({
  selector: 'app-login-page',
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
    <app-auth-layout title="auth.loginTitle" subtitle="auth.loginSubtitle">
      @if (expired) {
        <p class="ui-alert" role="status">{{ 'auth.sessionExpired' | transloco }}</p>
      }
      @if (passwordReset) {
        <p class="ui-alert" role="status">{{ 'auth.passwordResetDone' | transloco }}</p>
      }
      @if (error()) {
        <p class="ui-alert ui-alert--error" role="alert">{{ error()! | transloco }}</p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()">
        <div class="ui-form-row">
          <label class="ui-label" for="login-email">{{ 'auth.email' | transloco }}</label>
          <div class="ui-field">
            <app-icon name="mail" />
            <input
              id="login-email"
              type="email"
              formControlName="email"
              autocomplete="username"
              [placeholder]="'auth.emailPlaceholder' | transloco"
            />
          </div>
        </div>
        <div class="ui-form-row">
          <label class="ui-label" for="login-password">{{ 'auth.password' | transloco }}</label>
          <div class="ui-field">
            <app-icon name="lock" />
            <input
              #pw
              id="login-password"
              type="password"
              formControlName="password"
              autocomplete="current-password"
            />
            <app-password-toggle [target]="pw" />
          </div>
        </div>
        <a class="ui-link forgot" routerLink="/forgot-password">{{
          'auth.forgotLink' | transloco
        }}</a>
        <button class="ui-btn ui-btn--block" type="submit" [disabled]="form.invalid || busy()">
          {{ 'auth.login' | transloco }}
        </button>
      </form>

      <p class="foot">
        {{ 'auth.noAccount' | transloco }}
        <a class="ui-link" routerLink="/register">{{ 'auth.register' | transloco }}</a>
      </p>
      <p class="foot">
        <a class="ui-link" routerLink="/privacy">{{ 'auth.privacyLink' | transloco }}</a>
      </p>
    </app-auth-layout>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  /** Sessione chiusa dall'interceptor (`/login?expired=1`). */
  protected readonly expired = this.query.get('expired') === '1';
  /** Password appena reimpostata dal link dell'email (`/login?reset=1`). */
  protected readonly passwordReset = this.query.get('reset') === '1';

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.pattern(/@/)]],
    password: ['', Validators.required],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(email, password).subscribe({
      next: (user) => {
        // la lingua del profilo ha la precedenza dopo l'accesso
        this.language.init();
        void this.router.navigateByUrl(this.auth.homeFor(user.role));
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorKey(err));
      },
    });
  }
}
