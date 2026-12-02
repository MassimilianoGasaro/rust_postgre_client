import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CoachLinkApi } from '../../core/api/coach-link-api';
import { errorKey } from '../../core/api/errors';
import { LinkedAthlete } from '../../core/api/models';
import { mediumDate } from '../../core/format/medium-date';
import { IconComponent } from '../../shared/icon.component';

/** Stato di navigazione con cui la dashboard di un atleta rimanda qui se l'accesso è negato. */
export interface AthletesNavigationState {
  accessDenied?: boolean;
}

/** Pagina /coach/athletes: atleti attivi, ciascuno porta alla sua dashboard. */
@Component({
  selector: 'app-athletes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, TranslocoPipe],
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
      padding: 4px 8px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li + li {
      border-top: 1px solid #1b1d21;
    }
    a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 8px;
      border-radius: 8px;
      color: inherit;
      text-decoration: none;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.03);
    }
    a:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: -2px;
    }
    .avatar {
      flex: none;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(74, 222, 128, 0.12);
      color: #4ade80;
      font-weight: 700;
      text-transform: uppercase;
    }
    .who {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 600;
      color: var(--ui-text-strong);
      overflow-wrap: anywhere;
    }
    .go {
      color: var(--ui-text-faint);
    }
    a:hover .go {
      color: var(--ui-accent);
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
    <h1 class="ui-h1">{{ 'coach.athletes.title' | transloco }}</h1>

    @if (accessDenied) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="access-denied">
        {{ 'errors.ATHLETE_ACCESS_DENIED' | transloco }}
      </p>
    }

    @if (error()) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
        {{ error()! | transloco }}
      </p>
    } @else if (athletes() === null) {
      <div
        class="ui-progress"
        role="progressbar"
        [attr.aria-label]="'coach.athletes.loading' | transloco"
      ></div>
    } @else if (athletes()!.length === 0) {
      <div class="ui-empty empty" data-testid="empty">
        <span class="empty-icon"><app-icon name="users" /></span>
        {{ 'coach.athletes.empty' | transloco }}
      </div>
    } @else {
      <ul class="ui-panel">
        @for (athlete of athletes(); track athlete.id) {
          <li>
            <a [routerLink]="['/coach/athletes', athlete.id]" data-testid="athlete-item">
              <span class="avatar" aria-hidden="true">{{ athlete.username.charAt(0) }}</span>
              <span class="who">
                <span class="name">{{ athlete.username }}</span>
                <span class="ui-sr-only"> · </span>
                <span class="ui-muted"
                  ><br />{{
                    'coach.athletes.since' | transloco: { date: date(athlete.linked_since) }
                  }}</span
                >
              </span>
              <app-icon class="go" name="chevron-right" />
            </a>
          </li>
        }
      </ul>
    }
  `,
})
export class AthletesPage {
  private readonly transloco = inject(TranslocoService);

  /** Arrivati qui perché la dashboard di un atleta non era accessibile. */
  protected readonly accessDenied =
    (inject(Router).currentNavigation()?.extras.state as AthletesNavigationState | undefined)
      ?.accessDenied === true;

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly athletes = signal<LinkedAthlete[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    inject(CoachLinkApi)
      .athletes()
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({
        next: (athletes) => this.athletes.set(athletes),
        error: (err: unknown) => this.error.set(errorKey(err)),
      });
  }

  protected date(iso: string): string {
    return mediumDate(iso, this.lang());
  }
}
