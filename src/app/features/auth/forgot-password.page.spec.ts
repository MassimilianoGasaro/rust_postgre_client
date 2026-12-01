import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ForgotPasswordPage } from './forgot-password.page';
import { LanguageService } from '../../core/i18n/language.service';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    imports: [ForgotPasswordPage, translocoTesting()],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: LanguageService, useValue: { init: vi.fn(), set: vi.fn(), current: () => 'it' } },
    ],
  });
  const fixture = TestBed.createComponent(ForgotPasswordPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, ctrl: TestBed.inject(HttpTestingController) };
}

function submit(ctx: ReturnType<typeof setup>, email = 'a@b.it') {
  const input = ctx.el.querySelector<HTMLInputElement>('input[type="email"]')!;
  input.value = email;
  input.dispatchEvent(new Event('input'));
  ctx.fixture.detectChanges();
  ctx.el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  ctx.fixture.detectChanges();
}

describe('ForgotPasswordPage', () => {
  it('sends the email and shows the confirmation instead of the form', () => {
    const ctx = setup();
    submit(ctx, 'x@y.it');
    const req = ctx.ctrl.expectOne('/api/auth/forgot-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'x@y.it' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    ctx.fixture.detectChanges();

    expect(ctx.el.textContent).toContain(itJson.auth.forgotSent);
    expect(ctx.el.querySelector('form')).toBeNull();
    expect(ctx.el.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('shows the error returned by the backend', () => {
    const ctx = setup();
    submit(ctx);
    ctx.ctrl
      .expectOne('/api/auth/forgot-password')
      .flush(
        { error: 'x', code: 'VALIDATION_FAILED', status: 400 },
        { status: 400, statusText: 'Bad Request' },
      );
    ctx.fixture.detectChanges();
    expect(ctx.el.textContent).toContain(itJson.errors.VALIDATION_FAILED);
    expect(ctx.el.textContent).not.toContain(itJson.auth.forgotSent);
  });

  it('disables submit while the email is empty', () => {
    const { el } = setup();
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });
});
