import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subscription, switchMap } from 'rxjs';
import { errorKey } from '../../core/api/errors';
import { SPORTS, WorkoutTemplateSummary } from '../../core/api/workout-models';
import { WorkoutTemplateApi } from '../../core/api/workout-template-api';
import { DistanceKmPipe, DurationPipe } from '../../core/format/format.pipes';
import { ConfirmModalComponent } from '../../shared/confirm-modal.component';
import { IconComponent } from '../../shared/icon.component';
import { WorkoutDialogComponent } from '../workouts/workout-dialog.component';
import { draftFrom, draftToInput, sportIcon } from '../workouts/workout-math';

const MAX_NAME = 100;

/** Pagina /library: modelli di allenamento dell'utente (cerca, filtra, crea, modifica, duplica, elimina). */
@Component({
  selector: 'app-library-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    DurationPipe,
    DistanceKmPipe,
    IconComponent,
    WorkoutDialogComponent,
    ConfirmModalComponent,
  ],
  host: { class: 'ui-page' },
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }
    header .ui-h1 {
      margin: 0;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar .ui-field {
      flex: 1;
      min-width: 200px;
    }
    .ui-alert,
    .ui-progress {
      margin-bottom: 12px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .template {
      display: flex;
      flex-direction: column;
      padding: 0;
      border-left-width: 4px;
      border-left-style: solid;
    }
    .open {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px 16px 8px;
      border: 0;
      border-radius: inherit;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .open:hover {
      background: rgba(255, 255, 255, 0.03);
    }
    .open:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: -2px;
    }
    .title {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .name {
      min-width: 0;
      font-weight: 600;
      color: var(--ui-text-strong);
      overflow-wrap: anywhere;
    }
    .meta {
      color: var(--ui-text-muted);
      font-size: 13px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 16px 14px;
    }
    .actions .ui-btn {
      height: 32px;
      padding: 0 12px;
      font-size: 13px;
    }
  `,
  template: `
    <header>
      <h1 class="ui-h1">{{ 'library.title' | transloco }}</h1>
      <button
        type="button"
        class="ui-btn"
        data-testid="new-template"
        (click)="dialog().openNewTemplate()"
      >
        <app-icon name="plus" />
        {{ 'library.new' | transloco }}
      </button>
    </header>

    @if (error(); as key) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">{{ key | transloco }}</p>
    }

    @if (templates() === null) {
      @if (!error()) {
        <div
          class="ui-progress"
          role="progressbar"
          [attr.aria-label]="'library.loading' | transloco"
        ></div>
      }
    } @else if (templates()!.length === 0) {
      <p class="ui-empty" data-testid="empty">{{ 'library.empty' | transloco }}</p>
    } @else {
      <div class="toolbar">
        <label class="ui-field">
          <input
            type="search"
            data-testid="search"
            [attr.aria-label]="'library.search' | transloco"
            [placeholder]="'library.search' | transloco"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <span class="ui-select">
          <select
            data-testid="sport-filter"
            [attr.aria-label]="'library.sportFilter' | transloco"
            (change)="sport.set($any($event.target).value)"
          >
            <option value="" [selected]="sport() === ''">
              {{ 'library.allSports' | transloco }}
            </option>
            @for (s of sports; track s) {
              <option [value]="s" [selected]="sport() === s">{{ 'sport.' + s | transloco }}</option>
            }
          </select>
        </span>
      </div>

      @if (filtered().length === 0) {
        <p class="ui-empty" data-testid="no-results">{{ 'library.noResults' | transloco }}</p>
      } @else {
        <ul class="grid">
          @for (t of filtered(); track t.id) {
            <li
              class="ui-card template"
              data-testid="template-card"
              [style.border-left-color]="'var(--ui-sport-' + sportColor(t.sport) + ')'"
            >
              <button
                type="button"
                class="open"
                data-testid="open"
                (click)="dialog().openTemplate(t.id)"
              >
                <span class="title">
                  <app-icon
                    [name]="icon(t.sport)"
                    [style.color]="'var(--ui-sport-' + sportColor(t.sport) + ')'"
                  />
                  <span class="name" data-testid="name">{{ t.name }}</span>
                </span>
                <span class="meta">
                  {{ t.planned_duration_s | duration }}
                  @if (t.planned_distance_m !== null) {
                    · {{ t.planned_distance_m | distanceKm }}
                  }
                </span>
              </button>
              <div class="actions">
                <button
                  type="button"
                  class="ui-btn ui-btn--secondary"
                  data-testid="edit"
                  (click)="dialog().openTemplate(t.id)"
                >
                  {{ 'library.edit' | transloco }}
                </button>
                <button
                  type="button"
                  class="ui-btn ui-btn--secondary"
                  data-testid="duplicate"
                  [disabled]="busy()"
                  (click)="duplicate(t)"
                >
                  {{ 'library.duplicate' | transloco }}
                </button>
                <button
                  type="button"
                  class="ui-btn ui-btn--secondary ui-btn--danger"
                  data-testid="remove"
                  [disabled]="busy()"
                  (click)="remove(t)"
                >
                  {{ 'library.delete' | transloco }}
                </button>
              </div>
            </li>
          }
        </ul>
      }
    }

    <app-workout-dialog (changed)="load()" />
    <app-confirm-modal
      #deleteModal
      data-testid="library-delete-confirm"
      title="library.deleteTitle"
      message="library.deleteMessage"
      confirm="library.delete"
    />
  `,
})
export class LibraryPage {
  private readonly api = inject(WorkoutTemplateApi);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly dialog = viewChild.required(WorkoutDialogComponent);
  private readonly deleteModal = viewChild.required<ConfirmModalComponent>('deleteModal');

  protected readonly sports = SPORTS;
  protected readonly templates = signal<WorkoutTemplateSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly search = signal('');
  protected readonly sport = signal('');

  protected readonly filtered = computed(() => {
    const needle = this.search().trim().toLowerCase();
    const sport = this.sport();
    return (this.templates() ?? []).filter(
      (t) =>
        (sport === '' || t.sport === sport) &&
        (needle === '' || t.name.toLowerCase().includes(needle)),
    );
  });

  private loadSub: Subscription | null = null;

  constructor() {
    this.load();
  }

  /** (Ri)carica l'elenco; l'ultima richiesta vince. */
  protected load(): void {
    this.loadSub?.unsubscribe();
    this.loadSub = this.api
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.error.set(null);
          this.templates.set(list);
        },
        error: (err: unknown) => this.error.set(errorKey(err)),
      });
  }

  /** Copia con lo stesso contenuto e nome "<nome> (copia)", al massimo 100 caratteri. */
  protected duplicate(t: WorkoutTemplateSummary): void {
    if (this.busy()) return;
    const suffix = this.transloco.translate('library.copySuffix');
    this.busy.set(true);
    this.error.set(null);
    this.api
      .get(t.id)
      .pipe(
        switchMap((full) =>
          this.api.create({
            ...draftToInput(draftFrom(full)),
            name: `${full.name} (${suffix})`.slice(0, MAX_NAME),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.load();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.error.set(errorKey(err));
        },
      });
  }

  protected async remove(t: WorkoutTemplateSummary): Promise<void> {
    if (this.busy() || !(await this.deleteModal().ask())) return;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .delete(t.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.load();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.error.set(errorKey(err));
        },
      });
  }

  protected icon(sport: string) {
    return sportIcon(sport);
  }

  protected sportColor(sport: string): string {
    return (SPORTS as readonly string[]).includes(sport) ? sport : 'other';
  }
}
