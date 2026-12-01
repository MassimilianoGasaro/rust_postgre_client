import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ResetPasswordPage } from './reset-password.page';
import { LanguageService } from '../../core/i18n/language.service';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';

function setup(queryParams: Record<string, string> = { token: 'abc123' }) {
  localStorage.clear();
  TestBed.configureTestingModule({
    imports: [ResetPasswordPage, translocoTesting()],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: LanguageService, useValue: { init: vi.fn(), set: vi.fn(), current: () => 'it' } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: { get: (k: string) => queryParams[k] ?? null } } },
      },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ResetPasswordPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, navigate, ctrl: TestBed.inject(HttpTestingController) };
}

function fillPasswords(ctx: ReturnType<typeof setup>, password: string, confirm: string) {
  const inputs = ctx.el.querySelectorAll<HTMLInputElement>('input[type="password"]');
  inputs[0].value = password;
  inputs[0].dispatchEvent(new Event('input'));
  inputs[1].value = confirm;
  inputs[1].dispatchEvent(new Event('input'));
  ctx.fixture.detectChanges();
}

function submitButton(el: HTMLElement) {
  return el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

describe('ResetPasswordPage', () => {
  it('sends token and new password, then goes to the login with the confirmation flag', () => {
    const ctx = setup();
    fillPasswords(ctx, 'nuova-password', 'nuova-password');
    submitButton(ctx.el).click();
    ctx.fixture.detectChanges();

    const req = ctx.ctrl.expectOne('/api/auth/reset-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'abc123', password: 'nuova-password' });
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(ctx.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reset: 1 } });
  });

  it('keeps submit disabled when the passwords differ', () => {
    const ctx = setup();
    fillPasswords(ctx, 'nuova-password', 'altra-password');
    expect(submitButton(ctx.el).disabled).toBe(true);
    expect(ctx.el.textContent).toContain(itJson.auth.passwordMismatch);
  });

  it('keeps submit disabled when the password is too short', () => {
    const ctx = setup();
    fillPasswords(ctx, 'corta', 'corta');
    expect(submitButton(ctx.el).disabled).toBe(true);
  });

  it('explains an invalid or expired link and offers a new one', () => {
    const ctx = setup();
    fillPasswords(ctx, 'nuova-password', 'nuova-password');
    submitButton(ctx.el).click();
    ctx.fixture.detectChanges();
    ctx.ctrl
      .expectOne('/api/auth/reset-password')
      .flush(
        { error: 'x', code: 'INVALID_RESET_TOKEN', status: 400 },
        { status: 400, statusText: 'Bad Request' },
      );
    ctx.fixture.detectChanges();

    expect(ctx.el.textContent).toContain(itJson.errors.INVALID_RESET_TOKEN);
    expect(ctx.el.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(ctx.navigate).not.toHaveBeenCalled();
  });

  it('without a token shows the invalid-link message and no form', () => {
    const ctx = setup({});
    expect(ctx.el.textContent).toContain(itJson.errors.INVALID_RESET_TOKEN);
    expect(ctx.el.querySelector('form')).toBeNull();
    expect(ctx.el.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  });
});
