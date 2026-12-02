import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, finalize } from 'rxjs';
import { errorKey } from '../../core/api/errors';
import { CoachLink } from '../../core/api/models';
import { CoachLinkApi } from '../../core/api/coach-link-api';
import { mediumDate } from '../../core/format/medium-date';
import { ConfirmModalComponent } from '../../shared/confirm-modal.component';
import { IconComponent } from '../../shared/icon.component';

/** Data di chiusura (o, in mancanza, di risposta/richiesta) per ordinare lo storico. */
const closedAt = (l: CoachLink) => l.ended_at ?? l.responded_at ?? l.requested_at;

@Component({
  selector: 'app-my-coach-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, IconComponent, ConfirmModalComponent, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    :host {
      max-width: 720px;
      margin: 0 auto;
    }
    .ui-panel {
      margin-bottom: 12px;
      padding: 16px 18px;
    }
    .ui-alert,
    .ui-progress {
      margin-bottom: 12px;
    }
    .text {
      margin: 6px 0 14px;
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--ui-text-muted);
    }
    .request {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .request .ui-field {
      flex: 1 1 240px;
    }
    .coach {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .avatar {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: rgba(255, 122, 26, 0.15);
      color: var(--ui-accent);
      font-weight: 700;
      text-transform: uppercase;
    }
    .avatar.active {
      background: rgba(74, 222, 128, 0.12);
      color: #4ade80;
    }
    .name {
      margin-bottom: 3px;
      font-size: 14px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .revoke {
      border-color: rgba(229, 72, 77, 0.55);
      color: var(--ui-danger);
    }
    .ui-h2 {
      margin-bottom: 8px;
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
      justify-content: space-between;
      gap: 4px 12px;
      padding: 9px 0;
      border-bottom: 1px solid #1b1d21;
    }
    li:last-child {
      border-bottom: 0;
    }
    .date {
      margin-left: 8px;
      font-size: 12px;
      color: var(--ui-text-faint);
    }
  `,
  template: `
    <h1 class="ui-h1">{{ 'myCoach.title' | transloco }}</h1>

    @if (error()) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
        {{ error()! | transloco }}
      </p>
    }

    @if (links() === null) {
      @if (!error()) {
        <div
          class="ui-progress"
          role="progressbar"
          [attr.aria-label]="'myCoach.loading' | transloco"
        ></div>
      }
    } @else {
      @if (current(); as link) {
        @if (link.status === 'pending') {
          <section class="ui-panel" data-testid="pending">
            <h2 class="ui-sr-only">{{ 'myCoach.pending.title' | transloco }}</h2>
            <div class="coach">
              <span class="avatar" aria-hidden="true">{{ link.coach.username.charAt(0) }}</span>
              <div>
                <div class="name">{{ link.coach.username }}</div>
                <span class="ui-pill ui-pill--busy">{{ 'myCoach.pending.title' | transloco }}</span>
              </div>
            </div>
            <p class="text">
              {{
                'myCoach.pending.text'
                  | transloco: { coach: link.coach.username, date: date(link.requested_at) }
              }}
            </p>
            <button
              class="ui-btn ui-btn--secondary"
              type="button"
              data-testid="cancel-request"
              [disabled]="busy()"
              (click)="cancel(link)"
            >
              {{ 'myCoach.pending.cancel' | transloco }}
            </button>
          </section>
        } @else {
          <section class="ui-panel" data-testid="active">
            <h2 class="ui-sr-only">{{ 'myCoach.active.title' | transloco }}</h2>
            <div class="coach">
              <span class="avatar active" aria-hidden="true">{{
                link.coach.username.charAt(0)
              }}</span>
              <div>
                <div class="name">{{ link.coach.username }}</div>
                <span class="ui-pill ui-pill--ok">{{
                  'myCoach.active.since'
                    | transloco: { date: date(link.responded_at ?? link.requested_at) }
                }}</span>
              </div>
            </div>
            <p class="text">{{ 'myCoach.active.hint' | transloco }}</p>
            <button
              class="ui-btn ui-btn--secondary revoke"
              type="button"
              data-testid="revoke"
              [disabled]="busy()"
              (click)="confirmRevoke(link)"
            >
              {{ 'myCoach.active.revoke' | transloco }}
            </button>
          </section>
        }
      } @else {
        <section class="ui-panel">
          <h2 class="ui-h2">{{ 'myCoach.request.title' | transloco }}</h2>
          <p class="text">{{ 'myCoach.request.hint' | transloco }}</p>
          <form class="request" (submit)="$event.preventDefault(); request()">
            <label class="ui-sr-only" for="coach-input">{{
              'myCoach.request.label' | transloco
            }}</label>
            <div class="ui-field">
              <app-icon name="user" />
              <input
                id="coach-input"
                type="text"
                autocomplete="off"
                data-testid="coach-input"
                [placeholder]="'myCoach.request.label' | transloco"
                [formControl]="coach"
              />
            </div>
            <button
              class="ui-btn"
              type="submit"
              data-testid="send"
              [disabled]="coach.value.trim() === '' || busy()"
            >
              {{ 'myCoach.request.send' | transloco }}
            </button>
          </form>
        </section>
      }

      @if (history().length > 0) {
        <section class="ui-panel" data-testid="history">
          <h2 class="ui-h2">{{ 'myCoach.history.title' | transloco }}</h2>
          <ul>
            @for (link of history(); track link.id) {
              <li data-testid="history-item">
                <span
                  >{{ link.coach.username }}
                  <span class="date">{{ date(closedDate(link)) }}</span></span
                >
                <span class="ui-pill" [class.ui-pill--error]="link.status === 'rejected'">{{
                  'myCoach.status.' + link.status | transloco
                }}</span>
              </li>
            }
          </ul>
        </section>
      }
    }

    <app-confirm-modal
      title="myCoach.active.revokeTitle"
      message="myCoach.active.revokeMessage"
      confirm="myCoach.active.revoke"
    />
  `,
})
export class MyCoachPage {
  private readonly api = inject(CoachLinkApi);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = viewChild.required(ConfirmModalComponent);

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly coach = new FormControl('', { nonNullable: true });
  protected readonly links = signal<CoachLink[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly closedDate = closedAt;

  /** Il collegamento aperto (in attesa o attivo): il backend ne ammette uno solo. */
  protected readonly current = computed(
    () => this.links()?.find((l) => l.status === 'pending' || l.status === 'active') ?? null,
  );

  /** Collegamenti chiusi (rifiutati, annullati, revocati), dal più recente. */
  protected readonly history = computed(() =>
    (this.links() ?? [])
      .filter((l) => l.status !== 'pending' && l.status !== 'active')
      .sort((a, b) => Date.parse(closedAt(b)) - Date.parse(closedAt(a))),
  );

  constructor() {
    this.reload();
  }

  protected date(iso: string): string {
    return mediumDate(iso, this.lang());
  }

  protected request(): void {
    const coach = this.coach.value.trim();
    if (coach === '' || this.busy()) return;
    this.run(this.api.request(coach), () => this.coach.reset(''));
  }

  protected cancel(link: CoachLink): void {
    if (this.busy()) return;
    this.run(this.api.cancel(link.id));
  }

  protected async confirmRevoke(link: CoachLink): Promise<void> {
    if ((await this.confirm().ask()) && !this.busy()) this.run(this.api.revoke(link.id));
  }

  /**
   * Esegue un'azione sul collegamento e ricarica l'elenco anche se fallisce (lo stato mostrato
   * potrebbe essere superato); l'errore resta visibile e `busy` dura fino a fine ricaricamento.
   */
  private run(action: Observable<CoachLink>, onSuccess?: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        onSuccess?.();
        this.reload();
      },
      error: (err: unknown) => {
        this.error.set(errorKey(err));
        this.reload();
      },
    });
  }

  private reload(): void {
    this.busy.set(true);
    this.api
      .list()
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (links) => this.links.set(links),
        error: (err: unknown) => this.error.update((current) => current ?? errorKey(err)),
      });
  }
}
