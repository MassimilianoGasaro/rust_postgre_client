import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, finalize } from 'rxjs';
import { CoachLinkApi } from '../../core/api/coach-link-api';
import { errorKey } from '../../core/api/errors';
import { CoachLink } from '../../core/api/models';
import { mediumDate } from '../../core/format/medium-date';
import { PendingRequestsService } from '../../core/coach/pending-requests.service';
import { ConfirmModalComponent } from '../../shared/confirm-modal.component';
import { IconComponent } from '../../shared/icon.component';

/** Pagina /coach/requests: richieste di collegamento in attesa, da accettare o rifiutare. */
@Component({
  selector: 'app-requests-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, ConfirmModalComponent, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    :host {
      max-width: 720px;
      margin: 0 auto;
    }
    .ui-alert,
    .ui-progress {
      margin-bottom: 12px;
    }
    .ui-panel {
      padding: 4px 16px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 12px;
      padding: 12px 0;
      border-bottom: 1px solid #1b1d21;
    }
    li:last-child {
      border-bottom: 0;
    }
    .avatar {
      flex: none;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(255, 122, 26, 0.15);
      color: var(--ui-accent);
      font-weight: 700;
      text-transform: uppercase;
    }
    .who {
      flex: 1 1 140px;
      min-width: 0;
    }
    .name {
      font-weight: 600;
      color: var(--ui-text-strong);
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .actions .ui-btn {
      height: 34px;
      padding: 0 14px;
    }
    .reject {
      border-color: rgba(229, 72, 77, 0.55);
      color: var(--ui-danger);
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: 28px 16px;
      text-align: center;
    }
    .empty-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      --icon-size: 20px;
    }
  `,
  template: `
    <h1 class="ui-h1">{{ 'coach.requests.title' | transloco }}</h1>

    @if (error()) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
        {{ error()! | transloco }}
      </p>
    }

    @if (requests() === null) {
      @if (!error()) {
        <div
          class="ui-progress"
          role="progressbar"
          [attr.aria-label]="'coach.requests.loading' | transloco"
        ></div>
      }
    } @else if (requests()!.length === 0) {
      <div class="ui-empty empty" data-testid="empty">
        <span class="empty-icon"><app-icon name="inbox" /></span>
        {{ 'coach.requests.empty' | transloco }}
      </div>
    } @else {
      <ul class="ui-panel">
        @for (link of requests(); track link.id) {
          <li data-testid="request-row">
            <span class="avatar" aria-hidden="true">{{ link.athlete.username.charAt(0) }}</span>
            <span class="who">
              <span class="name">{{ link.athlete.username }}</span>
              <span class="ui-sr-only"> · </span>
              <span class="ui-muted"
                ><br />{{
                  'coach.requests.since' | transloco: { date: date(link.requested_at) }
                }}</span
              >
            </span>
            <span class="actions">
              <button
                class="ui-btn"
                type="button"
                data-testid="accept"
                [disabled]="busy()"
                (click)="accept(link)"
              >
                {{ 'coach.requests.accept' | transloco }}
              </button>
              <button
                class="ui-btn ui-btn--secondary reject"
                type="button"
                data-testid="reject"
                [disabled]="busy()"
                (click)="confirmReject(link)"
              >
                {{ 'coach.requests.reject' | transloco }}
              </button>
            </span>
          </li>
        }
      </ul>
    }

    <app-confirm-modal
      title="coach.requests.rejectTitle"
      message="coach.requests.rejectMessage"
      confirm="coach.requests.reject"
    />
  `,
})
export class RequestsPage {
  private readonly api = inject(CoachLinkApi);
  private readonly transloco = inject(TranslocoService);
  private readonly pending = inject(PendingRequestsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = viewChild.required(ConfirmModalComponent);

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly requests = signal<CoachLink[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.reload();
  }

  protected date(iso: string): string {
    return mediumDate(iso, this.lang());
  }

  protected accept(link: CoachLink): void {
    if (this.busy()) return;
    this.run(this.api.accept(link.id));
  }

  protected async confirmReject(link: CoachLink): Promise<void> {
    if ((await this.confirm().ask()) && !this.busy()) this.run(this.api.reject(link.id));
  }

  /**
   * Esegue l'azione e ricarica l'elenco anche se fallisce (la richiesta può essere cambiata nel
   * frattempo); l'errore resta visibile e `busy` dura fino a fine ricaricamento.
   */
  private run(action: Observable<CoachLink>): void {
    this.busy.set(true);
    this.error.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.reload(),
      error: (err: unknown) => {
        this.error.set(errorKey(err));
        this.reload();
      },
    });
  }

  private reload(): void {
    this.busy.set(true);
    this.api
      .list('pending')
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (links) => {
          this.requests.set(links);
          // il badge del menu usa lo stesso elenco: nessuna richiesta in più
          this.pending.set(links.length);
        },
        error: (err: unknown) => this.error.update((current) => current ?? errorKey(err)),
      });
  }
}
