import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../../shared/icon.component';
import { LanguageToggleComponent } from '../../shared/language-toggle.component';

/**
 * Cornice delle pagine di accesso: sfondo scuro (griglia + bagliore), selettore lingua,
 * marchio, titolo e card. Il contenuto della pagina va nella card.
 */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, LanguageToggleComponent, TranslocoPipe],
  styles: `
    :host {
      position: relative;
      display: block;
      min-height: 100vh;
      min-height: 100dvh;
      overflow: hidden;
      color-scheme: dark;
      background: var(--ui-bg);
      color: var(--ui-text);
      font-family: var(--ui-font);
      font-size: 14px;
      -webkit-font-smoothing: antialiased;
    }
    /* bagliore arancione in alto */
    :host::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(
        700px 320px at 50% -60px,
        rgba(255, 122, 26, 0.2),
        transparent 70%
      );
    }
    /* griglia sottile che sfuma verso i bordi */
    :host::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.035) 1px, transparent 1px);
      background-size: 48px 48px;
      mask-image: radial-gradient(ellipse at 50% 25%, #000 25%, transparent 70%);
      -webkit-mask-image: radial-gradient(ellipse at 50% 25%, #000 25%, transparent 70%);
    }
    .lang {
      position: absolute;
      top: 16px;
      right: 16px;
      z-index: 1;
    }
    main {
      position: relative;
      z-index: 1;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 72px 16px 48px;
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
    h1 {
      margin: 24px 0 6px;
      font-size: 24px;
      font-weight: 650;
      letter-spacing: -0.02em;
      text-align: center;
      color: var(--ui-text-strong);
    }
    .subtitle {
      margin: 0 0 24px;
      max-width: 360px;
      text-align: center;
      font-size: 13.5px;
      color: var(--ui-text-muted);
    }
    .no-subtitle {
      height: 18px;
    }
    .ui-card {
      width: 100%;
      max-width: 360px;
    }
  `,
  template: `
    <div class="lang"><app-language-toggle /></div>
    <main>
      <div class="brand">
        <span class="logo"><app-icon name="pulse" /></span>
        <span>{{ 'app.title' | transloco }}</span>
      </div>
      <h1>{{ title() | transloco }}</h1>
      @if (subtitle(); as key) {
        <p class="subtitle">{{ key | transloco }}</p>
      } @else {
        <div class="no-subtitle"></div>
      }
      <div class="ui-card">
        <ng-content />
      </div>
    </main>
  `,
})
export class AuthLayoutComponent {
  /** Chiave Transloco del titolo della pagina. */
  readonly title = input.required<string>();
  /** Chiave Transloco della riga sotto il titolo (opzionale). */
  readonly subtitle = input<string | null>(null);
}
