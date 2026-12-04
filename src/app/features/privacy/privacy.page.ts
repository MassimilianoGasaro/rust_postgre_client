import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { dateLocale } from '../../core/format/date-locale';
import { PRIVACY_POLICY_VERSION } from '../../core/privacy';
import { IconComponent } from '../../shared/icon.component';

const CONTROLLER_EMAIL = 'gasaromassimiliano@gmail.com';
const GARANTE_URL = 'https://www.garanteprivacy.it';

interface Section {
  titleKey: string;
  /** Un paragrafo per chiave: transloco non rende gli array. */
  bodyKeys: string[];
  /** Link mostrato dopo i paragrafi (non tradotto). */
  link?: { href: string; label: string; external: boolean };
}

/** Costruisce le chiavi `privacy.s<n>.title` e `privacy.s<n>.body1..bodyN`. */
function section(n: number, paragraphs: number, link?: Section['link']): Section {
  return {
    titleKey: `privacy.s${n}.title`,
    bodyKeys: Array.from({ length: paragraphs }, (_, i) => `privacy.s${n}.body${i + 1}`),
    link,
  };
}

const SECTIONS: Section[] = [
  section(1, 2, { href: `mailto:${CONTROLLER_EMAIL}`, label: CONTROLLER_EMAIL, external: false }),
  section(2, 7),
  section(3, 1),
  section(4, 2),
  section(5, 3),
  section(6, 4),
  section(7, 3),
  section(8, 6, { href: GARANTE_URL, label: 'garanteprivacy.it', external: true }),
  section(9, 2),
  section(10, 1),
];

/** Informativa privacy: pagina pubblica, fuori dalla shell. */
@Component({
  selector: 'app-privacy-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    :host {
      box-sizing: border-box;
      max-width: 760px;
      margin: 0 auto;
      padding: 24px 16px 48px;
    }
    .back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 16px;
    }
    .ui-h1 {
      margin-bottom: 4px;
    }
    .version {
      margin-bottom: 20px;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    section p {
      margin: 8px 0 0;
      font-size: 13.5px;
      line-height: 1.55;
      color: var(--ui-text-muted);
    }
    section .ui-link {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <a class="ui-link back" data-testid="privacy-back" [routerLink]="backLink()">
      <app-icon name="chevron-left" />
      {{ 'privacy.back' | transloco }}
    </a>
    <h1 class="ui-h1">{{ 'privacy.title' | transloco }}</h1>
    <p class="ui-muted version">{{ 'privacy.version' | transloco: { date: versionDate() } }}</p>

    <div class="stack">
      @for (s of sections; track s.titleKey) {
        <section class="ui-panel">
          <h2 class="ui-h2">{{ s.titleKey | transloco }}</h2>
          @for (key of s.bodyKeys; track key) {
            <p>{{ key | transloco }}</p>
          }
          @if (s.link; as link) {
            <p>
              @if (link.external) {
                <a class="ui-link" [href]="link.href" target="_blank" rel="noopener noreferrer">{{
                  link.label
                }}</a>
              } @else {
                <a class="ui-link" [href]="link.href">{{ link.label }}</a>
              }
            </p>
          }
        </section>
      }
    </div>
  `,
})
export class PrivacyPage {
  private readonly auth = inject(AuthService);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** Data di versione ricavata da `PRIVACY_POLICY_VERSION`, nella lingua attiva ("4 dicembre 2026"). */
  protected readonly versionDate = computed(() =>
    new Intl.DateTimeFormat(dateLocale(this.lang()), {
      dateStyle: 'long',
      timeZone: 'UTC',
    }).format(new Date(PRIVACY_POLICY_VERSION)),
  );

  protected readonly sections = SECTIONS;
  /** Chi ha fatto l'accesso torna alla home del ruolo (via `/`), gli altri al login. */
  protected readonly backLink = computed(() => (this.auth.isLoggedIn() ? '/' : '/login'));
}
