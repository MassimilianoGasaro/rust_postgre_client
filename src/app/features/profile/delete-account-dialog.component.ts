import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { errorKey } from '../../core/api/errors';
import { UserApi } from '../../core/api/user-api';
import { IconComponent } from '../../shared/icon.component';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';

/**
 * Conferma dell'eliminazione dell'account in una finestra nativa (`<dialog>`): chiede la
 * password attuale ed esegue la DELETE. `open()` si risolve con `true` solo a eliminazione
 * riuscita; un errore (es. password errata) resta nella finestra.
 */
@Component({
  selector: 'app-delete-account-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, IconComponent, PasswordToggleComponent, TranslocoPipe],
  styles: `
    .body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 20px;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    p {
      margin: 0;
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--ui-text-muted);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
    .ui-btn {
      height: 38px;
    }
  `,
  template: `
    <dialog
      #dialog
      class="ui-dialog"
      aria-labelledby="delete-account-title"
      (cancel)="$event.preventDefault(); cancel()"
      (click)="onBackdrop($event)"
    >
      <div class="body">
        <h2 id="delete-account-title">{{ 'profile.delete.title' | transloco }}</h2>
        <p>{{ 'profile.delete.message' | transloco }}</p>
        <div class="ui-form-row">
          <label class="ui-label" for="delete-password">{{
            'profile.delete.password' | transloco
          }}</label>
          <div class="ui-field">
            <app-icon name="lock" />
            <input
              #pw
              id="delete-password"
              type="password"
              autocomplete="current-password"
              data-testid="delete-password"
              [formControl]="password"
              (keydown.enter)="confirm()"
            />
            <app-password-toggle [target]="pw" />
          </div>
        </div>
        @if (error()) {
          <p class="ui-alert ui-alert--error" role="alert" data-testid="delete-error">
            {{ error()! | transloco }}
          </p>
        }
        <div class="actions">
          <button
            class="ui-btn ui-btn--secondary"
            type="button"
            data-testid="delete-cancel"
            [disabled]="busy()"
            (click)="cancel()"
          >
            {{ 'common.cancel' | transloco }}
          </button>
          <button
            class="ui-btn ui-btn--danger"
            type="button"
            data-testid="delete-confirm"
            [disabled]="password.value === '' || busy()"
            (click)="confirm()"
          >
            {{ 'profile.delete.confirm' | transloco }}
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class DeleteAccountDialogComponent {
  private readonly userApi = inject(UserApi);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly password = new FormControl('', { nonNullable: true });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  private resolve: ((deleted: boolean) => void) | null = null;
  private opener: HTMLElement | null = null;

  /** Apre la finestra pulita; si risolve con `true` solo se l'account è stato eliminato. */
  open(): Promise<boolean> {
    this.resolve?.(false);
    this.password.reset('');
    this.error.set(null);
    this.busy.set(false);
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = this.dialog().nativeElement;
    // jsdom (test) non implementa showModal
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
    return new Promise((resolve) => (this.resolve = resolve));
  }

  protected confirm(): void {
    if (this.password.value === '' || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.userApi.deleteMe(this.password.value).subscribe({
      next: () => this.close(true),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorKey(err));
      },
    });
  }

  /** Annulla, Esc o clic fuori: ignorati mentre la richiesta è in corso. */
  protected cancel(): void {
    if (!this.busy()) this.close(false);
  }

  /** Il riquadro interno copre tutta la finestra: un clic sul <dialog> stesso è sullo sfondo. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.cancel();
  }

  private close(deleted: boolean): void {
    const el = this.dialog().nativeElement;
    if (typeof el.close === 'function') el.close();
    else el.removeAttribute('open');
    this.busy.set(false);
    if (!deleted) this.opener?.focus();
    this.opener = null;
    this.resolve?.(deleted);
    this.resolve = null;
  }
}
