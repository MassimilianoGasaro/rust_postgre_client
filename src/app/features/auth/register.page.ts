import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { errorKey } from '../../core/api/errors';
import { RegisterRequest, Role } from '../../core/api/models';
import { PRIVACY_POLICY_VERSION } from '../../core/privacy';
import { IconComponent } from '../../shared/icon.component';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';
import { AuthLayoutComponent } from './auth-layout.component';
import { AUTH_PAGE_STYLES } from './auth-page.styles';

@Component({
  selector: 'app-register-page',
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
    <app-auth-layout title="auth.registerTitle" subtitle="auth.registerSubtitle">
      @if (error()) {
        <p class="ui-alert ui-alert--error" role="alert">{{ error()! | transloco }}</p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()">
        <fieldset class="ui-segmented">
          <legend class="ui-label">{{ 'auth.role' | transloco }}</legend>
          <div class="ui-segmented__options">
            <label class="ui-segmented__option">
              <input type="radio" formControlName="role" value="athlete" />
              {{ 'auth.roleAthlete' | transloco }}
            </label>
            <label class="ui-segmented__option">
              <input type="radio" formControlName="role" value="coach" />
              {{ 'auth.roleCoach' | transloco }}
            </label>
          </div>
        </fieldset>

        <div class="ui-form-row">
          <label class="ui-label" for="register-email">{{ 'auth.email' | transloco }}</label>
          <div class="ui-field">
            <app-icon name="mail" />
            <input
              id="register-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              [placeholder]="'auth.emailPlaceholder' | transloco"
            />
          </div>
        </div>
        <div class="ui-form-row">
          <label class="ui-label" for="register-username">{{ 'auth.username' | transloco }}</label>
          <div class="ui-field">
            <app-icon name="user" />
            <input
              id="register-username"
              type="text"
              formControlName="username"
              autocomplete="username"
              aria-describedby="register-username-hint"
            />
          </div>
          <small class="ui-hint" id="register-username-hint">{{
            'auth.usernameHint' | transloco
          }}</small>
        </div>
        <div class="ui-form-row">
          <label class="ui-label" for="register-password">{{ 'auth.password' | transloco }}</label>
          <div class="ui-field">
            <app-icon name="lock" />
            <input
              #pw
              id="register-password"
              type="password"
              formControlName="password"
              autocomplete="new-password"
              aria-describedby="register-password-hint"
            />
            <app-password-toggle [target]="pw" />
          </div>
          <small class="ui-hint" id="register-password-hint">{{
            'auth.passwordHint' | transloco
          }}</small>
        </div>

        <div class="ui-form-row">
          <label class="ui-check">
            <input
              type="checkbox"
              formControlName="serviceConsent"
              data-testid="service-consent"
              [attr.aria-invalid]="serviceConsentMissing() ? true : null"
              [attr.aria-describedby]="
                serviceConsentMissing() ? 'register-service-consent-hint' : null
              "
            />
            <span
              >{{ 'auth.serviceConsentBefore' | transloco
              }}<a class="ui-link" routerLink="/privacy" target="_blank" rel="noopener">{{
                'auth.serviceConsentLink' | transloco
              }}</a
              >{{ 'auth.serviceConsentAfter' | transloco }}</span
            >
          </label>
          @if (serviceConsentMissing()) {
            <small class="ui-hint ui-hint--error" id="register-service-consent-hint" role="alert">{{
              'auth.serviceConsentRequired' | transloco
            }}</small>
          }
          <label class="ui-check">
            <input type="checkbox" formControlName="hrConsent" data-testid="hr-consent" />
            <span>{{ 'auth.hrConsent' | transloco }}</span>
          </label>
        </div>

        <button class="ui-btn ui-btn--block" type="submit" [disabled]="form.invalid || busy()">
          {{ 'auth.register' | transloco }}
        </button>
      </form>

      <p class="foot">
        {{ 'auth.haveAccount' | transloco }}
        <a class="ui-link" routerLink="/login">{{ 'auth.login' | transloco }}</a>
      </p>
    </app-auth-layout>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.maxLength(255), Validators.pattern(/@/)]],
    // stesse regole del backend: 3-50 caratteri tra lettere ASCII, cifre, _ . -
    username: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_.-]{3,50}$/)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role: ['athlete' as Role],
    serviceConsent: [false, [Validators.requiredTrue]],
    hrConsent: [false],
  });
  /** Il promemoria compare solo dopo che l'utente ha toccato la casella e l'ha lasciata vuota. */
  protected serviceConsentMissing(): boolean {
    const c = this.form.controls.serviceConsent;
    return (c.touched || c.dirty) && !c.value;
  }

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const { email, username, password, role, serviceConsent, hrConsent } = this.form.getRawValue();
    const body: RegisterRequest = {
      email,
      username,
      password,
      role,
      service_consent: serviceConsent,
      hr_consent: hrConsent,
      privacy_policy_version: PRIVACY_POLICY_VERSION,
    };
    this.auth.register(body).subscribe({
      next: (user) => {
        // il profilo nasce con la lingua di default: allinealo a quella scelta durante la registrazione
        this.language.set(this.language.current());
        void this.router.navigateByUrl(this.auth.homeFor(user.role));
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorKey(err));
      },
    });
  }
}
