import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Conferma in una finestra modale nativa (`<dialog>`), senza Angular Material.
 * Uso: `<app-confirm-modal #confirm title="..." message="..." confirm="..." />`
 * e poi `if (await confirm.ask()) { ... }`.
 */
@Component({
  selector: 'app-confirm-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  styles: `
    .body {
      padding: 20px;
    }
    h2 {
      margin: 0 0 6px;
      font-size: 16px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    p {
      margin: 0 0 18px;
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--ui-text-muted);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .ui-btn {
      height: 36px;
    }
  `,
  template: `
    <dialog
      #dialog
      class="ui-dialog"
      aria-labelledby="confirm-title"
      (cancel)="$event.preventDefault(); finish(false)"
      (keydown.escape)="$event.preventDefault(); finish(false)"
      (close)="onNativeClose()"
      (click)="onBackdrop($event)"
    >
      <div class="body">
        <h2 id="confirm-title">{{ title() | transloco }}</h2>
        <p>{{ message() | transloco }}</p>
        <div class="actions">
          <button
            class="ui-btn ui-btn--secondary"
            type="button"
            data-testid="confirm-cancel"
            (click)="finish(false)"
          >
            {{ cancel() | transloco }}
          </button>
          <button
            class="ui-btn"
            [class.ui-btn--danger]="danger()"
            type="button"
            data-testid="confirm-ok"
            (click)="finish(true)"
          >
            {{ confirm() | transloco }}
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class ConfirmModalComponent {
  /** Chiavi Transloco */
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirm = input.required<string>();
  readonly cancel = input('common.cancel');
  /** Bottone di conferma rosso (azioni distruttive). */
  readonly danger = input(true);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private resolve: ((ok: boolean) => void) | null = null;
  private opener: HTMLElement | null = null;

  /** Apre la finestra; si risolve con `true` solo se l'utente conferma. */
  ask(): Promise<boolean> {
    this.resolve?.(false);
    const el = this.dialog().nativeElement;
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // jsdom (test) non implementa showModal
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
    return new Promise((resolve) => (this.resolve = resolve));
  }

  protected finish(ok: boolean): void {
    const el = this.dialog().nativeElement;
    if (typeof el.close === 'function') el.close();
    else el.removeAttribute('open');
    this.opener?.focus();
    this.opener = null;
    this.resolve?.(ok);
    this.resolve = null;
  }

  /**
   * Chiusura nativa non passata da `finish` (es. un secondo Esc senza interazione, che il browser
   * non lascia annullare): si risolve `ask()` con false invece di lasciarlo in sospeso.
   */
  protected onNativeClose(): void {
    // l'evento è asincrono: se nel frattempo è stato riaperto non è una chiusura da gestire
    if (this.dialog().nativeElement.open) return;
    this.opener?.focus();
    this.opener = null;
    this.resolve?.(false);
    this.resolve = null;
  }

  /** Il riquadro interno copre tutta la finestra: un clic sul <dialog> stesso è sullo sfondo. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.finish(false);
  }
}
