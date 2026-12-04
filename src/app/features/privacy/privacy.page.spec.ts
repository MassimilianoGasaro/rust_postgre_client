import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { PrivacyPage } from './privacy.page';
import { AuthService } from '../../core/auth/auth.service';
import { PRIVACY_POLICY_VERSION } from '../../core/privacy';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';
import enJson from '../../../../public/i18n/en.json';

function setup(loggedIn = false) {
  TestBed.configureTestingModule({
    imports: [PrivacyPage, translocoTesting()],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { isLoggedIn: signal(loggedIn) } },
    ],
  });
  const fixture = TestBed.createComponent(PrivacyPage);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('PrivacyPage', () => {
  it('shows the title, the version date and the data controller', () => {
    const { el } = setup();
    expect(el.querySelector('h1')?.textContent).toContain(itJson.privacy.title);
    expect(el.textContent).toContain('Versione del 4 dicembre 2026');
    expect(el.textContent).toContain('Massimiliano Gasaro');
  });

  it('links the contact email with mailto', () => {
    const { el } = setup();
    const link = el.querySelector<HTMLAnchorElement>(
      'a[href="mailto:gasaromassimiliano@gmail.com"]',
    );
    expect(link?.textContent).toContain('gasaromassimiliano@gmail.com');
  });

  it('renders the 10 sections, each with its title', () => {
    const { el } = setup();
    const sections = el.querySelectorAll('section.ui-panel');
    expect(sections.length).toBe(10);
    expect(sections[0].querySelector('h2')?.textContent).toContain(itJson.privacy.s1.title);
    expect(sections[9].querySelector('h2')?.textContent).toContain(itJson.privacy.s10.title);
  });

  it('covers the required facts', () => {
    const { el } = setup();
    const text = el.textContent!;
    for (const fact of [
      'art. 6.1.b',
      'art. 9.2.a',
      'Render',
      'Francoforte',
      'Neon',
      'Cloudflare',
      '14 anni',
      'Garante',
    ]) {
      expect(text).toContain(fact);
    }
    expect(
      el.querySelector<HTMLAnchorElement>('a[href="https://www.garanteprivacy.it"]'),
    ).not.toBeNull();
  });

  it('does not show untranslated keys, in Italian or English', () => {
    const { fixture, el } = setup();
    expect(el.textContent).not.toMatch(/privacy\.s\d+/);
    TestBed.inject(TranslocoService).setActiveLang('en');
    fixture.detectChanges();
    expect(el.textContent).not.toMatch(/privacy\.s\d+/);
    expect(el.querySelector('h1')?.textContent).toContain(enJson.privacy.title);
    expect(el.textContent).toContain('Massimiliano Gasaro');
  });

  it('derives the version date from PRIVACY_POLICY_VERSION, in the active language', () => {
    const { fixture, el } = setup();
    const version = () => el.querySelector('.version')?.textContent?.trim();
    expect(PRIVACY_POLICY_VERSION).toBe('2026-12-04');
    expect(version()).toBe('Versione del 4 dicembre 2026');
    TestBed.inject(TranslocoService).setActiveLang('en');
    fixture.detectChanges();
    expect(version()).toBe('Version of 4 December 2026');
  });

  it('has a back link to /login for an anonymous visitor', () => {
    const { el } = setup(false);
    expect(el.querySelector('a[data-testid="privacy-back"]')?.getAttribute('href')).toBe('/login');
  });

  it('has a back link to / for a logged-in user', () => {
    const { el } = setup(true);
    expect(el.querySelector('a[data-testid="privacy-back"]')?.getAttribute('href')).toBe('/');
  });
});
