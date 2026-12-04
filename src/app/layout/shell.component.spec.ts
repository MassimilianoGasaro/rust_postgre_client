import { TestBed } from '@angular/core/testing';
import { BreakpointObserver } from '@angular/cdk/layout';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { ShellComponent } from './shell.component';
import { AuthService } from '../core/auth/auth.service';
import { LanguageService } from '../core/i18n/language.service';
import { Role } from '../core/api/models';
import { translocoTesting } from '../testing';
import itJson from '../../../public/i18n/it.json';

function setup(role: Role, handset: boolean) {
  const logout = vi.fn();
  const language = { init: vi.fn(), set: vi.fn(), current: signal<'it' | 'en'>('it') };
  TestBed.configureTestingModule({
    imports: [ShellComponent, translocoTesting()],
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: handset, breakpoints: {} }) },
      },
      {
        provide: AuthService,
        useValue: {
          user: signal({ id: 1, email: 'a@b.it', username: 'mario', role }),
          role: signal(role),
          logout,
        },
      },
      { provide: LanguageService, useValue: language },
    ],
  });
  const fixture = TestBed.createComponent(ShellComponent);
  fixture.detectChanges();
  const ctrl = TestBed.inject(HttpTestingController);
  return { fixture, el: fixture.nativeElement as HTMLElement, logout, language, ctrl };
}

const navTexts = (el: HTMLElement) =>
  Array.from(el.querySelectorAll('[data-testid="sidebar"] [data-testid="nav-label"]')).map((s) =>
    s.textContent!.trim(),
  );

const badge = (el: HTMLElement) => el.querySelector('[data-testid="requests-badge"]');
const sidebar = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-testid="sidebar"]')!;
const isOpen = (el: HTMLElement) => sidebar(el).classList.contains('open');
const menuToggle = (el: HTMLElement) =>
  el.querySelector<HTMLButtonElement>('button[data-testid="menu-toggle"]');
const firstNavLink = (el: HTMLElement) =>
  el.querySelector<HTMLAnchorElement>('a[data-testid="nav-link"]')!;
const pressEscape = () =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

describe('ShellComponent', () => {
  it('shows the sidebar on desktop without top bar or hamburger', () => {
    const { el } = setup('athlete', false);
    expect(el.querySelector('.shell')!.classList.contains('handset')).toBe(false);
    expect(isOpen(el)).toBe(true);
    expect(menuToggle(el)).toBeNull();
    expect(el.querySelector('[data-testid="toolbar"]')).toBeNull();
  });

  it('on a Handset viewport hides the sidebar and shows the hamburger', () => {
    const { el } = setup('athlete', true);
    expect(el.querySelector('.shell')!.classList.contains('handset')).toBe(true);
    expect(isOpen(el)).toBe(false);
    expect(menuToggle(el)).not.toBeNull();
    expect(menuToggle(el)!.getAttribute('aria-controls')).toBe(sidebar(el).id);
  });

  it('opens the sidebar from the hamburger and reflects it in aria-expanded', () => {
    const { el, fixture } = setup('athlete', true);
    expect(menuToggle(el)!.getAttribute('aria-expanded')).toBe('false');
    menuToggle(el)!.click();
    fixture.detectChanges();
    expect(isOpen(el)).toBe(true);
    expect(menuToggle(el)!.getAttribute('aria-expanded')).toBe('true');
  });

  it('closes the Handset sidebar from the backdrop, the close button and Escape', () => {
    const { el, fixture } = setup('athlete', true);
    const open = () => {
      menuToggle(el)!.click();
      fixture.detectChanges();
      expect(isOpen(el)).toBe(true);
    };

    open();
    el.querySelector<HTMLElement>('.backdrop')!.click();
    fixture.detectChanges();
    expect(isOpen(el)).toBe(false);

    open();
    el.querySelector<HTMLButtonElement>('button[data-testid="menu-close"]')!.click();
    fixture.detectChanges();
    expect(isOpen(el)).toBe(false);

    open();
    pressEscape();
    fixture.detectChanges();
    expect(isOpen(el)).toBe(false);
  });

  it('closes the Handset sidebar after clicking a nav link', async () => {
    const { el, fixture } = setup('athlete', true);
    menuToggle(el)!.click();
    fixture.detectChanges();
    firstNavLink(el).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(isOpen(el)).toBe(false);
  });

  it('keeps the sidebar open after clicking a nav link on desktop', async () => {
    const { el, fixture } = setup('athlete', false);
    firstNavLink(el).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(isOpen(el)).toBe(true);
  });

  it('renders the routed content inside a single <main> landmark', () => {
    const { el } = setup('athlete', false);
    const mains = el.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0].classList.contains('content')).toBe(true);
  });

  it('athlete menu contains Import and not Richieste', () => {
    const { el } = setup('athlete', false);
    const texts = navTexts(el);
    expect(texts).toContain(itJson.nav.import);
    expect(texts).toContain(itJson.nav.dashboard);
    expect(texts).toContain(itJson.nav.myCoach);
    expect(texts).not.toContain(itJson.nav.requests);
    expect(texts).not.toContain(itJson.nav.athletes);
  });

  it('coach menu contains Richieste and Atleti and not Import', () => {
    const { el } = setup('coach', false);
    const texts = navTexts(el);
    expect(texts).toContain(itJson.nav.requests);
    expect(texts).toContain(itJson.nav.athletes);
    expect(texts).not.toContain(itJson.nav.import);
  });

  it('shows the Library item to both roles, linking to /library', () => {
    for (const role of ['athlete', 'coach'] as const) {
      TestBed.resetTestingModule();
      const { el } = setup(role, false);
      expect(navTexts(el)).toContain(itJson.nav.library);
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[data-testid="nav-link"]'));
      expect(links.some((a) => a.getAttribute('href') === '/library')).toBe(true);
    }
  });

  it('shows the Calendar item to both roles, right before Library', () => {
    for (const role of ['athlete', 'coach'] as const) {
      TestBed.resetTestingModule();
      const { el } = setup(role, false);
      const texts = navTexts(el);
      expect(texts.indexOf(itJson.nav.calendar)).toBe(texts.indexOf(itJson.nav.library) - 1);
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[data-testid="nav-link"]'));
      expect(links.some((a) => a.getAttribute('href') === '/calendar')).toBe(true);
    }
  });

  describe('pending requests badge', () => {
    const PENDING = '/api/coach-links?status=pending';

    it('a coach sees the number of pending requests on the Requests item', async () => {
      const { el, fixture, ctrl } = setup('coach', false);
      ctrl.expectOne(PENDING).flush([{ id: 1 }, { id: 2 }, { id: 3 }]);
      fixture.detectChanges();
      expect(badge(el)!.textContent!.trim()).toBe('3');
      expect(badge(el)!.getAttribute('aria-label')).toBe('3 richieste in attesa');
      // il badge sta nella voce Richieste, non in quella degli atleti
      const items = Array.from(el.querySelectorAll('a[data-testid="nav-link"]'));
      expect(items[0].contains(badge(el))).toBe(true);
      expect(el.querySelectorAll('[data-testid="requests-badge"]').length).toBe(1);
    });

    it('uses the singular form for a single pending request (badge and hamburger)', () => {
      const { el, fixture, ctrl } = setup('coach', true);
      ctrl.expectOne(PENDING).flush([{ id: 1 }]);
      fixture.detectChanges();
      expect(badge(el)!.getAttribute('aria-label')).toBe('1 richiesta in attesa');
      expect(
        el.querySelector('button[data-testid="menu-toggle"]')!.getAttribute('aria-label'),
      ).toBe('Apri il menu (1 richiesta in attesa)');
    });

    it('is hidden when there are no pending requests', async () => {
      const { el, fixture, ctrl } = setup('coach', false);
      ctrl.expectOne(PENDING).flush([]);
      fixture.detectChanges();
      expect(badge(el)).toBeNull();
    });

    it('is hidden while the count is not loaded yet', () => {
      const { el } = setup('coach', false);
      expect(badge(el)).toBeNull();
    });

    it('on Handset the hamburger shows a dot and a translated label while requests are pending', () => {
      const { el, fixture, ctrl } = setup('coach', true);
      const toggle = el.querySelector('button[data-testid="menu-toggle"]')!;
      expect(el.querySelector('[data-testid="menu-badge"]')).toBeNull();
      expect(toggle.getAttribute('aria-label')).toBe(itJson.shell.menu);
      ctrl.expectOne(PENDING).flush([{ id: 1 }, { id: 2 }]);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="menu-badge"]')).not.toBeNull();
      expect(toggle.getAttribute('aria-label')).toBe('Apri il menu (2 richieste in attesa)');
    });

    it('the hamburger has no dot without pending requests', () => {
      const { el, fixture, ctrl } = setup('coach', true);
      ctrl.expectOne(PENDING).flush([]);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="menu-badge"]')).toBeNull();
    });

    it('an athlete has no badge and no request is made', () => {
      const { el, ctrl } = setup('athlete', false);
      ctrl.expectNone(PENDING);
      expect(badge(el)).toBeNull();
    });
  });

  it('the language selector calls LanguageService.set', () => {
    const { el, fixture, language } = setup('athlete', false);
    el.querySelector<HTMLButtonElement>('button[data-lang="en"]')!.click();
    fixture.detectChanges();
    expect(language.set).toHaveBeenCalledWith('en');
  });

  describe('user menu', () => {
    const panel = (el: HTMLElement) => el.querySelector('[data-testid="user-menu-panel"]');
    const userToggle = (el: HTMLElement) =>
      el.querySelector<HTMLButtonElement>('button[data-testid="user-menu"]')!;

    it('shows the username and role on the user card', () => {
      const { el } = setup('coach', false);
      expect(userToggle(el).textContent).toContain('mario');
      expect(userToggle(el).textContent).toContain(itJson.auth.roleCoach);
    });

    it('opens on click and closes on Escape, returning focus to the card', () => {
      const { el, fixture } = setup('athlete', false);
      expect(panel(el)).toBeNull();
      userToggle(el).click();
      fixture.detectChanges();
      expect(panel(el)).not.toBeNull();
      expect(userToggle(el).getAttribute('aria-expanded')).toBe('true');

      pressEscape();
      fixture.detectChanges();
      expect(panel(el)).toBeNull();
      expect(document.activeElement).toBe(userToggle(el));
    });

    it('closes when clicking outside of it', () => {
      const { el, fixture } = setup('athlete', false);
      userToggle(el).click();
      fixture.detectChanges();
      el.querySelector<HTMLElement>('main')!.click();
      fixture.detectChanges();
      expect(panel(el)).toBeNull();
    });

    it('links to the privacy policy', () => {
      const { el, fixture } = setup('athlete', false);
      userToggle(el).click();
      fixture.detectChanges();
      const link = panel(el)!.querySelector<HTMLAnchorElement>('a[data-testid="nav-privacy"]');
      expect(link?.getAttribute('href')).toBe('/privacy');
      expect(link?.textContent).toContain(itJson.nav.privacy);
    });

    it('logs out', () => {
      const { el, fixture, logout } = setup('athlete', false);
      userToggle(el).click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('button[data-testid="logout"]')!.click();
      expect(logout).toHaveBeenCalled();
    });
  });
});
