import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { LoginPage } from './login.page';
import { LanguageService } from '../../core/i18n/language.service';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';

function setup(queryParams: Record<string, string> = {}) {
  localStorage.clear();
  const language = { init: vi.fn(), set: vi.fn(), current: () => 'it' };
  TestBed.configureTestingModule({
    imports: [LoginPage, translocoTesting()],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: LanguageService, useValue: language },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: { get: (k: string) => queryParams[k] ?? null } } },
      },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(LoginPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, navigate, language, ctrl: TestBed.inject(HttpTestingController) };
}

function fill(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function submit(ctx: ReturnType<typeof setup>, email = 'a@b.it', password = 'password1') {
  fill(ctx.el, 'input[type="email"]', email);
  fill(ctx.el, 'input[type="password"]', password);
  ctx.fixture.detectChanges();
  ctx.el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  ctx.fixture.detectChanges();
}

const user = (role: 'athlete' | 'coach') => ({ id: 1, email: 'a@b.it', username: 'abc', role });

describe('LoginPage', () => {
  it('lets a guest switch language without calling the API', () => {
    const ctx = setup();
    ctx.el.querySelector<HTMLButtonElement>('button[data-lang="en"]')!.click();
    expect(ctx.language.set).toHaveBeenCalledWith('en');
    ctx.ctrl.expectNone(() => true);
  });

  it('shows the INVALID_CREDENTIALS message on a wrong login', () => {
    const ctx = setup();
    submit(ctx);
    ctx.ctrl
      .expectOne('/api/auth/login')
      .flush(
        { error: 'x', code: 'INVALID_CREDENTIALS', status: 401 },
        { status: 401, statusText: 'Unauthorized' },
      );
    ctx.fixture.detectChanges();
    expect(ctx.el.textContent).toContain(itJson.errors.INVALID_CREDENTIALS);
    expect(ctx.navigate).not.toHaveBeenCalled();
  });

  it('shows the generic message on an unknown error', () => {
    const ctx = setup();
    submit(ctx);
    ctx.ctrl.expectOne('/api/auth/login').flush('boom', { status: 500, statusText: 'err' });
    ctx.fixture.detectChanges();
    expect(ctx.el.textContent).toContain(itJson.errors.GENERIC);
  });

  it('navigates an athlete to /dashboard and refreshes the language', () => {
    const ctx = setup();
    submit(ctx);
    ctx.ctrl.expectOne('/api/auth/login').flush({ token: 't', user: user('athlete') });
    expect(ctx.navigate).toHaveBeenCalledWith('/dashboard');
    expect(ctx.language.init).toHaveBeenCalled();
  });

  it('navigates a coach to /coach/athletes', () => {
    const ctx = setup();
    submit(ctx);
    ctx.ctrl.expectOne('/api/auth/login').flush({ token: 't', user: user('coach') });
    expect(ctx.navigate).toHaveBeenCalledWith('/coach/athletes');
  });

  it('sends the typed credentials', () => {
    const ctx = setup();
    submit(ctx, 'x@y.it', 'secret-pass');
    const req = ctx.ctrl.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ email: 'x@y.it', password: 'secret-pass' });
  });

  it('disables submit while the form is empty', () => {
    const { el } = setup();
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('shows the session-expired message with ?expired=1', () => {
    const { el } = setup({ expired: '1' });
    expect(el.textContent).toContain(itJson.auth.sessionExpired);
  });

  it('does not show the session-expired message otherwise', () => {
    const { el } = setup();
    expect(el.textContent).not.toContain(itJson.auth.sessionExpired);
    expect(el.textContent).not.toContain(itJson.auth.passwordResetDone);
  });

  it('links to the forgot-password page', () => {
    const { el } = setup();
    const link = el.querySelector<HTMLAnchorElement>('a[href="/forgot-password"]');
    expect(link?.textContent).toContain(itJson.auth.forgotLink);
  });

  it('links to the privacy policy', () => {
    const { el } = setup();
    const link = el.querySelector<HTMLAnchorElement>('a[href="/privacy"]');
    expect(link?.textContent).toContain(itJson.auth.privacyLink);
  });

  it('confirms the password change with ?reset=1', () => {
    const { el } = setup({ reset: '1' });
    expect(el.textContent).toContain(itJson.auth.passwordResetDone);
  });

  it('shows and hides the password without touching its value', () => {
    const ctx = setup();
    fill(ctx.el, '#login-password', 'secret-pass');
    const input = ctx.el.querySelector<HTMLInputElement>('#login-password')!;
    const toggle = ctx.el.querySelector<HTMLButtonElement>('[data-testid="password-toggle"]')!;
    expect(toggle.getAttribute('aria-controls')).toBe('login-password');

    toggle.click();
    ctx.fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(input.value).toBe('secret-pass');
    expect(toggle.textContent).toContain(itJson.auth.hide);

    toggle.click();
    ctx.fixture.detectChanges();
    expect(input.type).toBe('password');
    expect(toggle.textContent).toContain(itJson.auth.show);
  });

  it('labels each field so it can be found by its name', () => {
    const { el } = setup();
    expect(el.querySelector('label[for="login-email"]')?.textContent).toContain(itJson.auth.email);
    expect(el.querySelector('label[for="login-password"]')?.textContent).toContain(
      itJson.auth.password,
    );
  });

  it('marks the current language as pressed', () => {
    const { el } = setup();
    expect(el.querySelector('button[data-lang="it"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('button[data-lang="en"]')!.getAttribute('aria-pressed')).toBe('false');
  });
});
