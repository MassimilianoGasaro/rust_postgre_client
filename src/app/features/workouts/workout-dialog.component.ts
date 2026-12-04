import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subject, Subscription, takeUntil } from 'rxjs';
import { errorKey } from '../../core/api/errors';
import { PlannedWorkoutApi } from '../../core/api/planned-workout-api';
import {
  ActivitySummary,
  CreatePlannedWorkout,
  PlannedWorkout,
  SPORTS,
  WorkoutTemplateSummary,
} from '../../core/api/workout-models';
import { WorkoutTemplateApi } from '../../core/api/workout-template-api';
import { DistanceKmPipe, DurationPipe } from '../../core/format/format.pipes';
import { dateLocale } from '../../core/format/date-locale';
import { inBounds, parseIsoDate } from '../../core/time/dates';
import { ConfirmModalComponent } from '../../shared/confirm-modal.component';
import { IconComponent } from '../../shared/icon.component';
import { formatActivityStartInZone } from '../dashboard/activity-format';
import { WorkoutEditorComponent } from './workout-editor.component';
import {
  WorkoutDraft,
  draftFrom,
  draftToInput,
  emptyDraft,
  sportIcon,
  validateDraft,
} from './workout-math';

type Mode = 'planned' | 'template';
type Tab = 'scratch' | 'library';

/**
 * Popup di creazione e modifica di un allenamento pianificato o di un modello della libreria.
 * Si apre con uno dei metodi `open*`; `changed` segnala che i dati sul server sono cambiati.
 */
@Component({
  selector: 'app-workout-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    DurationPipe,
    DistanceKmPipe,
    IconComponent,
    WorkoutEditorComponent,
    ConfirmModalComponent,
  ],
  styles: `
    dialog.ui-dialog {
      width: min(720px, calc(100vw - 32px));
      max-width: calc(100vw - 32px);
      max-height: calc(100dvh - 32px);
    }
    dialog.ui-dialog[open] {
      display: flex;
      flex-direction: column;
    }
    @media (max-width: 800px) {
      dialog.ui-dialog {
        width: 100vw;
        max-width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
        border-radius: 0;
        border: 0;
      }
    }
    header,
    footer {
      flex: none;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 20px;
    }
    header {
      justify-content: space-between;
      border-bottom: 1px solid var(--ui-border);
    }
    footer {
      flex-wrap: wrap;
      border-top: 1px solid var(--ui-border);
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .subtitle {
      display: block;
      margin-top: 2px;
      font-size: 12.5px;
      font-weight: 400;
      color: var(--ui-text-muted);
    }
    .body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 16px 20px;
    }
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .date-field {
      align-self: flex-start;
    }
    .muted {
      margin: 0;
      font-size: 13px;
      color: var(--ui-text-muted);
    }
    .error {
      margin: 0;
      color: var(--ui-danger);
      font-size: 12.5px;
    }
    .library {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .library-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .library-item {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 14px;
      text-align: left;
      cursor: pointer;
    }
    .library-item:hover {
      border-color: var(--ui-accent);
    }
    .library-item .name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .library-item .meta {
      color: var(--ui-text-muted);
      font-size: 12.5px;
      white-space: nowrap;
    }
    .activity {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border);
    }
    .activity h3 {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: var(--ui-text-muted);
    }
    .linked,
    .picker {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .linked .info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      font-size: 14px;
    }
    .linked .info .meta {
      color: var(--ui-text-muted);
      font-size: 12.5px;
    }
    .spacer {
      flex: 1;
    }
    .ui-btn {
      height: 36px;
      padding: 0 14px;
    }
  `,
  template: `
    <dialog
      #dialog
      class="ui-dialog"
      data-testid="workout-dialog"
      aria-labelledby="workout-dialog-title"
      (cancel)="$event.preventDefault(); requestClose()"
      (keydown.escape)="$event.preventDefault(); requestClose()"
      (close)="onNativeClose()"
      (click)="onBackdrop($event)"
    >
      @if (isOpen()) {
        <header>
          <h2 id="workout-dialog-title">
            {{ titleKey() | transloco }}
            @if (dateLabel(); as label) {
              <span class="subtitle">{{ label }}</span>
            }
          </h2>
          <button
            type="button"
            class="ui-icon-btn"
            data-testid="close"
            [attr.aria-label]="'common.close' | transloco"
            (click)="requestClose()"
          >
            <app-icon name="close" />
          </button>
        </header>

        <div class="body">
          @if (error(); as key) {
            <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
              {{ key | transloco }}
            </p>
          }

          @if (loading()) {
            <p class="muted" data-testid="loading">{{ 'workouts.dialog.loading' | transloco }}</p>
          } @else if (!loadFailed()) {
            <fieldset [disabled]="busy()">
              @if (isEdit() && mode() === 'planned') {
                <div class="ui-form-row date-field">
                  <label class="ui-label" for="workout-dialog-date">{{
                    'workouts.dialog.date' | transloco
                  }}</label>
                  <div class="ui-field">
                    <input
                      id="workout-dialog-date"
                      type="date"
                      data-testid="date"
                      min="1900-01-01"
                      max="2200-12-31"
                      [value]="date()"
                      (input)="onDate($any($event.target).value)"
                    />
                  </div>
                  @if (dateError()) {
                    <p class="error" role="alert" data-testid="error-date">
                      {{ 'workouts.dialog.errors.date' | transloco }}
                    </p>
                  }
                </div>
              }

              @if (hasTabs()) {
                <div
                  class="ui-seg"
                  role="group"
                  [attr.aria-label]="'workouts.dialog.source' | transloco"
                >
                  <button
                    type="button"
                    data-testid="tab-scratch"
                    [attr.aria-pressed]="tab() === 'scratch'"
                    (click)="showTab('scratch')"
                  >
                    {{ 'workouts.dialog.tabScratch' | transloco }}
                  </button>
                  <button
                    type="button"
                    data-testid="tab-library"
                    [attr.aria-pressed]="tab() === 'library'"
                    (click)="showTab('library')"
                  >
                    {{ 'workouts.dialog.tabLibrary' | transloco }}
                  </button>
                </div>
              }

              @if (tab() === 'library') {
                <div class="library" data-testid="library">
                  @if (templates() === null && !libraryError()) {
                    <p class="muted">{{ 'workouts.dialog.loading' | transloco }}</p>
                  } @else if (libraryError(); as key) {
                    <p class="ui-alert ui-alert--error" role="alert">{{ key | transloco }}</p>
                  } @else {
                    <label class="ui-form-row">
                      <span class="ui-label">{{ 'workouts.dialog.search' | transloco }}</span>
                      <span class="ui-field">
                        <input
                          type="search"
                          data-testid="library-search"
                          [value]="search()"
                          (input)="search.set($any($event.target).value)"
                        />
                      </span>
                    </label>
                    @if (filteredTemplates().length === 0) {
                      <p class="muted" data-testid="library-empty">
                        {{
                          (templates()!.length === 0
                            ? 'workouts.dialog.libraryEmpty'
                            : 'workouts.dialog.noResults'
                          ) | transloco
                        }}
                      </p>
                    } @else {
                      <ul class="library-list">
                        @for (t of filteredTemplates(); track t.id) {
                          <li>
                            <button
                              type="button"
                              class="library-item"
                              data-testid="library-item"
                              (click)="pickTemplate(t.id)"
                            >
                              <app-icon
                                [name]="icon(t.sport)"
                                [style.color]="'var(--ui-sport-' + sportColor(t.sport) + ')'"
                              />
                              <span class="name">{{ t.name }}</span>
                              <span class="meta">
                                {{ t.planned_duration_s | duration }}
                                @if (t.planned_distance_m !== null) {
                                  · {{ t.planned_distance_m | distanceKm }}
                                }
                              </span>
                            </button>
                          </li>
                        }
                      </ul>
                    }
                  }
                </div>
              } @else {
                <app-workout-editor
                  [draft]="draft()"
                  (draftChange)="onDraft($event)"
                  [showErrors]="showErrors()"
                />
              }

              @if (isEdit() && mode() === 'planned') {
                <section class="activity" data-testid="activity-section">
                  <h3>{{ 'workouts.dialog.activity.title' | transloco }}</h3>
                  @if (activity(); as a) {
                    <div class="linked" data-testid="linked-activity">
                      <app-icon
                        [name]="icon(a.sport)"
                        [style.color]="'var(--ui-sport-' + sportColor(a.sport) + ')'"
                      />
                      <div class="info">
                        <span>{{ a.name ?? (sportKey(a.sport) | transloco) }}</span>
                        <span class="meta">
                          {{ when(a) }} · {{ a.moving_s ?? a.elapsed_s | duration }} ·
                          {{ a.distance_m | distanceKm }}
                        </span>
                      </div>
                      <button
                        type="button"
                        class="ui-btn ui-btn--secondary"
                        data-testid="unlink"
                        (click)="unlink()"
                      >
                        {{ 'workouts.dialog.activity.unlink' | transloco }}
                      </button>
                    </div>
                  } @else {
                    <p class="muted" data-testid="no-activity">
                      {{ 'workouts.dialog.activity.none' | transloco }}
                    </p>
                  }
                  @if (choices().length > 0) {
                    <div class="picker">
                      <span class="ui-select">
                        <select
                          data-testid="activity-select"
                          [attr.aria-label]="'workouts.dialog.activity.choose' | transloco"
                          (change)="pickedActivity.set(+$any($event.target).value)"
                        >
                          @for (c of choices(); track c.id) {
                            <option [value]="c.id" [selected]="c.id === selectedActivityId()">
                              {{ c.name ?? (sportKey(c.sport) | transloco) }} · {{ when(c) }} ·
                              {{ c.distance_m | distanceKm }}
                            </option>
                          }
                        </select>
                      </span>
                      <button
                        type="button"
                        class="ui-btn ui-btn--secondary"
                        data-testid="activity-apply"
                        (click)="link()"
                      >
                        {{
                          (activity() === null
                            ? 'workouts.dialog.activity.link'
                            : 'workouts.dialog.activity.change'
                          ) | transloco
                        }}
                      </button>
                    </div>
                  }
                </section>
              }
            </fieldset>
          }
        </div>

        <footer>
          @if (canDelete()) {
            <button
              type="button"
              class="ui-btn ui-btn--danger"
              data-testid="delete"
              [disabled]="busy()"
              (click)="remove()"
            >
              {{ 'workouts.dialog.delete' | transloco }}
            </button>
          }
          @if (mode() === 'planned' && !loading()) {
            <button
              type="button"
              class="ui-btn ui-btn--secondary"
              data-testid="save-to-library"
              [disabled]="busy()"
              (click)="saveToLibrary()"
            >
              {{ 'workouts.dialog.saveToLibrary' | transloco }}
            </button>
            @if (savedToLibrary()) {
              <span class="ui-pill ui-pill--ok" role="status" data-testid="saved-to-library">
                {{ 'workouts.dialog.savedToLibrary' | transloco }}
              </span>
            }
          }
          <span class="spacer"></span>
          <button
            type="button"
            class="ui-btn ui-btn--secondary"
            data-testid="cancel"
            (click)="requestClose()"
          >
            {{ 'common.cancel' | transloco }}
          </button>
          @if (canSave()) {
            <button
              type="button"
              class="ui-btn"
              data-testid="save"
              [disabled]="busy()"
              (click)="save()"
            >
              {{ 'workouts.dialog.save' | transloco }}
            </button>
          }
        </footer>
      }
    </dialog>

    <app-confirm-modal
      #discardModal
      data-testid="discard-confirm"
      title="workouts.dialog.discardTitle"
      message="workouts.dialog.discardMessage"
      confirm="workouts.dialog.discardConfirm"
    />
    <app-confirm-modal
      #deleteModal
      data-testid="delete-confirm"
      title="workouts.dialog.deleteTitle"
      [message]="
        mode() === 'planned' ? 'workouts.dialog.deletePlanned' : 'workouts.dialog.deleteTemplate'
      "
      confirm="workouts.dialog.delete"
    />
  `,
})
export class WorkoutDialogComponent {
  /** Emesso dopo ogni salvataggio, eliminazione, collegamento o scollegamento riuscito. */
  readonly changed = output<void>();

  private readonly plannedApi = inject(PlannedWorkoutApi);
  private readonly templateApi = inject(WorkoutTemplateApi);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly discardModal = viewChild.required<ConfirmModalComponent>('discardModal');
  private readonly deleteModal = viewChild.required<ConfirmModalComponent>('deleteModal');
  /** Assente sulla scheda "Dalla libreria": lì non ci sono campi con testo non valido. */
  private readonly editor = viewChild(WorkoutEditorComponent);
  /** Un campo dell'editor mostra un errore: il suo testo non è nella bozza, non si salva. */
  private readonly inputInvalid = computed(() => this.editor()?.hasInputError() ?? false);

  protected readonly isOpen = signal(false);
  protected readonly mode = signal<Mode>('planned');
  /** Id dell'allenamento pianificato o del modello in modifica; null in creazione. */
  private readonly targetId = signal<number | null>(null);
  protected readonly isEdit = computed(() => this.targetId() !== null);

  protected readonly draft = signal<WorkoutDraft>(emptyDraft());
  protected readonly date = signal('');
  protected readonly showErrors = signal(false);
  protected readonly dateError = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly savedToLibrary = signal(false);

  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly tab = signal<Tab>('scratch');
  protected readonly templates = signal<WorkoutTemplateSummary[] | null>(null);
  protected readonly libraryError = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly filteredTemplates = computed(() => {
    const all = this.templates() ?? [];
    const needle = this.search().trim().toLowerCase();
    return needle === '' ? all : all.filter((t) => t.name.toLowerCase().includes(needle));
  });

  protected readonly activity = signal<ActivitySummary | null>(null);
  protected readonly choices = signal<ActivitySummary[]>([]);
  protected readonly pickedActivity = signal<number | null>(null);
  protected readonly selectedActivityId = computed(() => {
    const picked = this.pickedActivity();
    const list = this.choices();
    return list.some((c) => c.id === picked) ? picked : (list[0]?.id ?? null);
  });

  protected readonly hasTabs = computed(() => this.mode() === 'planned' && !this.isEdit());
  protected readonly canSave = computed(() => !this.loading() && !this.loadFailed());
  protected readonly canDelete = computed(() => this.isEdit() && this.canSave());
  protected readonly busy = signal(false);

  protected readonly titleKey = computed(() => {
    const edit = this.isEdit();
    return this.mode() === 'planned'
      ? edit
        ? 'workouts.dialog.titleEditPlanned'
        : 'workouts.dialog.titleNewPlanned'
      : edit
        ? 'workouts.dialog.titleEditTemplate'
        : 'workouts.dialog.titleNewTemplate';
  });

  /** Data estesa, solo per un nuovo allenamento pianificato (in modifica c'è il campo data). */
  protected readonly dateLabel = computed(() => {
    if (this.mode() !== 'planned' || this.isEdit()) return null;
    const parsed = parseIsoDate(this.date());
    if (parsed === null) return null;
    return new Intl.DateTimeFormat(dateLocale(this.transloco.getActiveLang()), {
      dateStyle: 'full',
    }).format(parsed);
  });

  private athleteId: number | null = null;
  /** Fuso dell'atleta del calendario, per l'ora delle attività; null = fuso del browser. */
  private timeZone: string | null = null;
  private originalDate = '';
  private snapshot = '';
  private loadSub: Subscription | null = null;
  /** Annulla le richieste in corso quando il popup si chiude o si riapre. */
  private readonly stop = new Subject<void>();
  /** La conferma di scarto è già aperta: un secondo Esc/clic non ne apre un'altra. */
  private closing = false;
  private opener: HTMLElement | null = null;

  // --- apertura ---

  openNewPlanned(date: string, athleteId: number | null): void {
    this.begin('planned', null);
    this.athleteId = athleteId;
    this.date.set(date);
    this.originalDate = date;
    this.show();
  }

  openPlanned(
    workout: PlannedWorkout,
    dayActivities: ActivitySummary[],
    athleteId: number | null,
    timeZone: string | null = null,
  ): void {
    this.begin('planned', workout.id);
    this.athleteId = athleteId;
    this.timeZone = timeZone;
    this.draft.set(draftFrom(workout));
    this.date.set(workout.date);
    this.originalDate = workout.date;
    this.activity.set(workout.activity);
    this.choices.set([...dayActivities]);
    this.show();
  }

  openNewTemplate(): void {
    this.begin('template', null);
    this.show();
  }

  openTemplate(id: number): void {
    this.begin('template', id);
    this.loading.set(true);
    this.show();
    this.loadSub = this.templateApi
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: (t) => {
          this.draft.set(draftFrom(t));
          this.loading.set(false);
          this.markClean();
        },
        error: (err) => {
          this.loading.set(false);
          this.loadFailed.set(true);
          this.error.set(errorKey(err));
        },
      });
  }

  /** Azzera lo stato di un'apertura precedente. */
  private begin(mode: Mode, id: number | null): void {
    this.loadSub?.unsubscribe();
    this.loadSub = null;
    this.stop.next();
    this.closing = false;
    this.mode.set(mode);
    this.targetId.set(id);
    this.draft.set(emptyDraft());
    this.date.set('');
    this.showErrors.set(false);
    this.dateError.set(false);
    this.error.set(null);
    this.busy.set(false);
    this.savedToLibrary.set(false);
    this.loading.set(false);
    this.loadFailed.set(false);
    this.tab.set('scratch');
    this.templates.set(null);
    this.libraryError.set(null);
    this.search.set('');
    this.activity.set(null);
    this.choices.set([]);
    this.pickedActivity.set(null);
    this.athleteId = null;
    this.timeZone = null;
    this.originalDate = '';
  }

  private show(): void {
    this.markClean();
    this.isOpen.set(true);
    const el = this.dialog().nativeElement;
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // jsdom (test) non implementa showModal
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
  }

  private closeNow(): void {
    this.loadSub?.unsubscribe();
    this.loadSub = null;
    this.stop.next();
    const el = this.dialog().nativeElement;
    if (typeof el.close === 'function') el.close();
    else el.removeAttribute('open');
    this.isOpen.set(false);
    this.savedToLibrary.set(false);
    this.opener?.focus();
    this.opener = null;
  }

  // --- modifiche e chiusura ---

  private stamp(): string {
    return JSON.stringify({ draft: this.draft(), date: this.date() });
  }

  private markClean(): void {
    this.snapshot = this.stamp();
  }

  /** Anche un campo con testo non valido (fuori dalla bozza) è una modifica da non perdere in silenzio. */
  private dirty(): boolean {
    return this.stamp() !== this.snapshot || this.inputInvalid();
  }

  protected onDraft(draft: WorkoutDraft): void {
    this.draft.set(draft);
    this.savedToLibrary.set(false);
  }

  protected onDate(value: string): void {
    this.date.set(value);
    this.dateError.set(false);
  }

  /** Annulla, ✕, Esc e clic sullo sfondo: chiede conferma se ci sono modifiche non salvate. */
  protected async requestClose(): Promise<void> {
    if (this.busy() || this.closing) return;
    if (this.dirty()) {
      this.closing = true;
      const discard = await this.discardModal().ask();
      this.closing = false;
      if (!discard) return;
    }
    // chiuso nel frattempo in modo nativo o riaperto: niente da fare
    if (!this.isOpen()) return;
    this.closeNow();
  }

  /**
   * Chiusura nativa del <dialog> non passata da `closeNow` (Esc che il browser non lascia annullare):
   * riallinea lo stato, ferma le richieste in corso e restituisce il focus.
   */
  protected onNativeClose(): void {
    // l'evento è asincrono: se il popup è stato riaperto nel frattempo non va chiuso
    if (this.dialog().nativeElement.open || !this.isOpen()) return;
    this.loadSub?.unsubscribe();
    this.loadSub = null;
    this.stop.next();
    this.busy.set(false);
    this.isOpen.set(false);
    this.savedToLibrary.set(false);
    this.opener?.focus();
    this.opener = null;
  }

  /** Il popup riempie tutta la finestra: un clic sul <dialog> stesso è sullo sfondo. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) void this.requestClose();
  }

  // --- libreria ---

  protected showTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'library' && this.templates() === null) this.loadLibrary();
  }

  private loadLibrary(): void {
    this.libraryError.set(null);
    this.templateApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: (list) => this.templates.set(list),
        error: (err) => this.libraryError.set(errorKey(err)),
      });
  }

  protected pickTemplate(id: number): void {
    this.busy.set(true);
    this.error.set(null);
    this.templateApi
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: (t) => {
          this.busy.set(false);
          this.draft.set(draftFrom(t));
          this.savedToLibrary.set(false);
          this.tab.set('scratch');
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(errorKey(err));
        },
      });
  }

  // --- salvataggio ---

  private validate(): boolean {
    const draftOk = this.validateContent();
    const dateOk = !this.isEdit() || this.mode() !== 'planned' || this.dateIsValid();
    this.dateError.set(!dateOk);
    return draftOk && dateOk;
  }

  /**
   * Bozza valida e nessun campo con un errore; altrimenti mostra gli errori, passando all'editor
   * se si è sulla scheda "Dalla libreria".
   */
  private validateContent(): boolean {
    const ok = validateDraft(this.draft()).length === 0 && !this.inputInvalid();
    if (!ok) {
      this.showErrors.set(true);
      this.tab.set('scratch');
    }
    return ok;
  }

  private dateIsValid(): boolean {
    const parsed = parseIsoDate(this.date());
    return parsed !== null && inBounds(parsed);
  }

  protected save(): void {
    if (this.busy()) return;
    this.error.set(null);
    if (!this.validate()) return;
    const input = draftToInput(this.draft());
    const id = this.targetId();
    this.busy.set(true);

    if (this.mode() === 'template') {
      const request =
        id === null ? this.templateApi.create(input) : this.templateApi.update(id, input);
      request.pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop)).subscribe({
        next: () => this.finish(),
        error: (err) => this.fail(err),
      });
      return;
    }

    if (id === null) {
      const body: CreatePlannedWorkout = { ...input, date: this.date() };
      if (this.athleteId !== null) body.athlete_id = this.athleteId;
      this.plannedApi
        .create(body)
        .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
        .subscribe({ next: () => this.finish(), error: (err) => this.fail(err) });
      return;
    }

    this.plannedApi
      .update(id, input)
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: () => {
          const date = this.date();
          if (date === this.originalDate) {
            this.finish();
            return;
          }
          this.plannedApi
            .move(id, date)
            .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
            .subscribe({
              next: () => this.finish(),
              error: (err) => {
                // il contenuto è già salvato: la pagina deve ricaricare, la data resta da correggere
                this.snapshot = JSON.stringify({ draft: this.draft(), date: this.originalDate });
                this.changed.emit();
                this.fail(err);
              },
            });
        },
        error: (err) => this.fail(err),
      });
  }

  private finish(): void {
    this.busy.set(false);
    this.changed.emit();
    this.closeNow();
  }

  private fail(err: unknown): void {
    this.busy.set(false);
    this.error.set(errorKey(err));
  }

  protected saveToLibrary(): void {
    if (this.busy()) return;
    this.error.set(null);
    if (!this.validateContent()) return;
    this.busy.set(true);
    this.templateApi
      .create(draftToInput(this.draft()))
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.savedToLibrary.set(true);
        },
        error: (err) => this.fail(err),
      });
  }

  protected async remove(): Promise<void> {
    const id = this.targetId();
    if (id === null || this.busy() || !(await this.deleteModal().ask())) return;
    this.error.set(null);
    this.busy.set(true);
    const request =
      this.mode() === 'planned' ? this.plannedApi.delete(id) : this.templateApi.delete(id);
    request.pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop)).subscribe({
      next: () => this.finish(),
      error: (err) => this.fail(err),
    });
  }

  // --- attività collegata ---

  protected link(): void {
    const id = this.targetId();
    const activityId = this.selectedActivityId();
    if (id === null || activityId === null || this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    this.plannedApi
      .linkActivity(id, activityId)
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: (workout) => {
          this.busy.set(false);
          const previous = this.activity();
          this.activity.set(workout.activity);
          // l'attività sostituita torna selezionabile, quella scelta no
          this.choices.update((list) => {
            const rest = list.filter((c) => c.id !== activityId);
            return previous === null ? rest : this.byStart([...rest, previous]);
          });
          this.changed.emit();
        },
        error: (err) => {
          this.fail(err);
          // collegata nel frattempo a un altro allenamento: la pagina deve ricaricare
          if (errorKey(err) === 'errors.ACTIVITY_LINK_TAKEN') this.changed.emit();
        },
      });
  }

  protected unlink(): void {
    const id = this.targetId();
    const previous = this.activity();
    if (id === null || previous === null || this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    this.plannedApi
      .unlinkActivity(id)
      .pipe(takeUntilDestroyed(this.destroyRef), takeUntil(this.stop))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.activity.set(null);
          this.choices.update((list) => this.byStart([...list, previous]));
          this.changed.emit();
        },
        error: (err) => this.fail(err),
      });
  }

  private byStart(list: ActivitySummary[]): ActivitySummary[] {
    return list.sort((a, b) => a.start_time.localeCompare(b.start_time));
  }

  // --- presentazione ---

  protected icon(sport: string) {
    return sportIcon(sport);
  }

  protected sportColor(sport: string): string {
    return (SPORTS as readonly string[]).includes(sport) ? sport : 'other';
  }

  protected sportKey(sport: string): string {
    return `sport.${this.sportColor(sport)}`;
  }

  protected when(a: ActivitySummary): string {
    return formatActivityStartInZone(a.start_time, this.timeZone, this.transloco.getActiveLang());
  }
}
