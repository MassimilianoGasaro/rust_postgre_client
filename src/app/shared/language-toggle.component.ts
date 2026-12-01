import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Lang, LanguageService } from '../core/i18n/language.service';

/**
 * Selettore IT/EN condiviso da shell e pagine di accesso. HTML puro: i colori derivano da
 * `currentColor`, così funziona sia sul vetro chiaro della shell sia sulle pagine scure.
 */
@Component({
  selector: 'app-language-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  styles: `
    :host {
      display: inline-block;
    }
    .group {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: var(--lang-radius, 8px);
      border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
      background: color-mix(in srgb, currentColor 5%, transparent);
    }
    button {
      min-width: 34px;
      height: var(--lang-height, 26px);
      padding: 0 8px;
      border: 0;
      border-radius: calc(var(--lang-radius, 8px) - 2px);
      background: transparent;
      color: inherit;
      opacity: 0.65;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    button:hover {
      opacity: 1;
    }
    button[aria-pressed='true'] {
      opacity: 1;
      background: color-mix(in srgb, currentColor 14%, transparent);
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
  `,
  template: `
    <div class="group" role="group" [attr.aria-label]="'shell.language' | transloco">
      @for (lang of langs; track lang) {
        <button
          type="button"
          [attr.data-lang]="lang"
          [attr.aria-pressed]="language.current() === lang"
          (click)="setLanguage(lang)"
        >
          {{ lang.toUpperCase() }}
        </button>
      }
    </div>
  `,
})
export class LanguageToggleComponent {
  protected readonly language = inject(LanguageService);
  protected readonly langs: readonly Lang[] = ['it', 'en'];

  protected setLanguage(lang: Lang): void {
    this.language.set(lang);
  }
}
