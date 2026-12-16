import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/language.service';
import { IconComponent } from '../../shared/icon.component';
import { LanguageToggleComponent } from '../../shared/language-toggle.component';

interface TextSection {
  titleKey: string;
  /** Un paragrafo per chiave: transloco non rende gli array. */
  bodyKeys: string[];
}

/** Costruisce `landing.<id>.title` e `landing.<id>.body1..bodyN`. */
function textSection(id: string, paragraphs: number): TextSection {
  return {
    titleKey: `landing.${id}.title`,
    bodyKeys: Array.from({ length: paragraphs }, (_, i) => `landing.${id}.body${i + 1}`),
  };
}

const SECTIONS_BEFORE_HOW: TextSection[] = [
  textSection('load', 3),
  textSection('plan', 3),
  textSection('import', 3),
  textSection('who', 2),
];

/** Pagina pubblica di presentazione di `/`: solo per gli anonimi, fuori dalla shell. */
@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, LanguageToggleComponent, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    :host {
      box-sizing: border-box;
      min-height: 100vh;
      min-height: 100dvh;
      background: var(--ui-bg);
    }
    .top,
    main,
    footer {
      box-sizing: border-box;
      max-width: 800px;
      margin: 0 auto;
      padding-left: 16px;
      padding-right: 16px;
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-top: 16px;
      padding-bottom: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .logo {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: var(--ui-accent);
      color: var(--ui-accent-text);
      --icon-size: 20px;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      color: var(--ui-text-muted);
    }
    .cta {
      text-decoration: none;
    }
    main {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-bottom: 32px;
    }
    .hero {
      padding: 40px 0 24px;
    }
    .hero .ui-h1 {
      margin-bottom: 12px;
      font-size: clamp(26px, 6vw, 36px);
      line-height: 1.15;
    }
    .hero p {
      max-width: 560px;
      margin: 0 0 24px;
      font-size: 15px;
      line-height: 1.55;
      color: var(--ui-text-muted);
    }
    section p {
      margin: 8px 0 0;
      font-size: 13.5px;
      line-height: 1.55;
      color: var(--ui-text-muted);
    }
    h3 {
      margin: 12px 0 0;
      font-size: 14px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .closing {
      text-align: center;
      padding: 24px 16px;
    }
    .closing .cta {
      margin-top: 16px;
    }
    footer {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 24px;
      padding-top: 8px;
      padding-bottom: 40px;
      font-size: 13px;
    }
  `,
  template: `
    <header class="top">
      <span class="brand">
        <span class="logo"><app-icon name="pulse" /></span>
        <span>{{ 'app.title' | transloco }}</span>
      </span>
      <nav>
        <app-language-toggle />
        <a class="ui-link" routerLink="/login">{{ 'landing.nav.login' | transloco }}</a>
        <a class="ui-btn cta" routerLink="/register">{{ 'landing.nav.register' | transloco }}</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <h1 class="ui-h1">{{ 'landing.hero.title' | transloco }}</h1>
        <p>{{ 'landing.hero.subtitle' | transloco }}</p>
        <a class="ui-btn cta" routerLink="/register">{{ 'landing.hero.cta' | transloco }}</a>
      </section>

      @for (s of sections; track s.titleKey) {
        <section class="ui-panel">
          <h2 class="ui-h2">{{ s.titleKey | transloco }}</h2>
          @for (key of s.bodyKeys; track key) {
            <p>{{ key | transloco }}</p>
          }
        </section>
      }

      <section class="ui-panel">
        <h2 class="ui-h2">{{ 'landing.how.title' | transloco }}</h2>
        <ol>
          @for (n of steps; track n) {
            <li>
              <h3>{{ n }}. {{ 'landing.how.s' + n + '.title' | transloco }}</h3>
              <p>{{ 'landing.how.s' + n + '.text' | transloco }}</p>
            </li>
          }
        </ol>
      </section>

      <section class="ui-panel">
        <h2 class="ui-h2">{{ 'landing.faq.title' | transloco }}</h2>
        @for (n of faq; track n) {
          <div class="faq-item">
            <h3>{{ 'landing.faq.q' + n | transloco }}</h3>
            <p>{{ 'landing.faq.a' + n | transloco }}</p>
          </div>
        }
      </section>

      <section class="ui-panel closing">
        <h2 class="ui-h2">{{ 'landing.closing.title' | transloco }}</h2>
        <a class="ui-btn cta" routerLink="/register">{{ 'landing.closing.cta' | transloco }}</a>
      </section>
    </main>

    <footer>
      <a class="ui-link" routerLink="/privacy">{{ 'landing.footer.privacy' | transloco }}</a>
      <a class="ui-link" routerLink="/login">{{ 'landing.footer.login' | transloco }}</a>
    </footer>
  `,
})
export class LandingPage {
  protected readonly sections = SECTIONS_BEFORE_HOW;
  protected readonly steps = [1, 2, 3];
  protected readonly faq = [1, 2, 3, 4, 5, 6];

  constructor() {
    // chi non ha mai scelto una lingua vede la landing in inglese; la scelta salvata vince
    inject(LanguageService).useDefaultIfUnset('en');
  }
}
