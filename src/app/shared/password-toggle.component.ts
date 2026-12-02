import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Pulsante "Mostra/Nascondi" da mettere dentro un `.ui-field` accanto a un campo password:
 * cambia il `type` dell'input indicato, senza toccarne il valore né il form.
 */
@Component({
  selector: 'app-password-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  styles: `
    :host {
      display: contents;
    }
    button {
      flex: none;
      padding: 4px 2px;
      border: 0;
      background: none;
      color: var(--ui-text-muted);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    button:hover {
      color: var(--ui-text);
    }
    button:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: 2px;
      border-radius: 4px;
    }
  `,
  template: `
    <button
      type="button"
      data-testid="password-toggle"
      [attr.aria-controls]="target().id || null"
      (click)="toggle()"
    >
      {{ (visible() ? 'auth.hide' : 'auth.show') | transloco }}
      <span class="ui-sr-only">{{ 'auth.password' | transloco }}</span>
    </button>
  `,
})
export class PasswordToggleComponent {
  /** L'input password da mostrare/nascondere (riferimento di template, es. `#pw`). */
  readonly target = input.required<HTMLInputElement>();
  protected readonly visible = signal(false);

  protected toggle(): void {
    const next = !this.visible();
    this.visible.set(next);
    this.target().type = next ? 'text' : 'password';
  }
}
