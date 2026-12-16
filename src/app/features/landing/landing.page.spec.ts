import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LandingPage } from './landing.page';
import { LanguageService } from '../../core/i18n/language.service';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';
import enJson from '../../../../public/i18n/en.json';

function setup() {
  const language = {
    init: vi.fn(),
    set: vi.fn(),
    useDefaultIfUnset: vi.fn(),
    current: signal<'it' | 'en'>('it'),
  };
  TestBed.configureTestingModule({
    imports: [LandingPage, translocoTesting()],
    providers: [provideRouter([]), { provide: LanguageService, useValue: language }],
  });
  const fixture = TestBed.createComponent(LandingPage);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, language };
}

const hrefs = (root: ParentNode, selector: string) =>
  Array.from(root.querySelectorAll<HTMLAnchorElement>(selector)).map((a) => a.getAttribute('href'));

describe('LandingPage', () => {
  it('has a single h1 with the hero title', () => {
    const { el } = setup();
    const h1s = el.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toContain(itJson.landing.hero.title);
  });

  it('asks the language service to start in English when nothing is stored, exactly once', () => {
    const { language } = setup();
    expect(language.useDefaultIfUnset).toHaveBeenCalledTimes(1);
    expect(language.useDefaultIfUnset).toHaveBeenCalledWith('en');
  });

  it('links sign-up from the header, the hero and the closing section', () => {
    const { el } = setup();
    const header = el.querySelector('header')!;
    expect(hrefs(header, 'a')).toContain('/register');
    expect(hrefs(header, 'a')).toContain('/login');
    expect(header.querySelector('a[href="/register"]')?.textContent).toContain(
      itJson.landing.nav.register,
    );
    const hero = el.querySelector('main section')!;
    expect(hero.querySelector('a[href="/register"]')?.textContent).toContain(
      itJson.landing.hero.cta,
    );
    const sections = el.querySelectorAll('main > section');
    const closing = sections[sections.length - 1];
    expect(closing.querySelector('a[href="/register"]')?.textContent).toContain(
      itJson.landing.closing.cta,
    );
  });

  it('links the privacy policy and the login from the footer', () => {
    const { el } = setup();
    const footer = el.querySelector('footer')!;
    expect(hrefs(footer, 'a')).toContain('/privacy');
    expect(hrefs(footer, 'a')).toContain('/login');
  });

  it('has the hero plus seven sections, each with an h2, and six visible FAQ entries', () => {
    const { el } = setup();
    // hero (h1) + load, plan, import, who, how, faq, closing
    const sections = el.querySelectorAll('main > section');
    expect(sections.length).toBe(8);
    const withH2 = Array.from(sections).filter((s) => s.querySelector('h2'));
    expect(withH2.length).toBe(7);
    expect(el.querySelectorAll('.faq-item').length).toBe(6);
    expect(el.querySelector('.faq-item p')?.textContent?.trim()).toBeTruthy();
  });

  it('shows the language toggle', () => {
    const { el } = setup();
    expect(el.querySelector('app-language-toggle')).not.toBeNull();
  });

  it('shows complete text in Italian and in English, with no untranslated keys', () => {
    const { fixture, el } = setup();
    expect(el.textContent).not.toMatch(/landing\./);
    expect(el.textContent).toContain(itJson.landing.faq.a2);
    TestBed.inject(TranslocoService).setActiveLang('en');
    fixture.detectChanges();
    expect(el.textContent).not.toMatch(/landing\./);
    expect(el.querySelector('h1')?.textContent).toContain(enJson.landing.hero.title);
    expect(el.textContent).toContain(enJson.landing.faq.a2);
    expect(el.textContent).toContain(enJson.landing.footer.privacy);
  });
});
