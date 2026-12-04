import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  signal,
  viewChildren,
} from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { TranslocoPipe } from '@jsverse/transloco';
import { RepeatBlock, SPORTS, Step, WorkoutElement } from '../../core/api/workout-models';
import { IconComponent } from '../../shared/icon.component';
import {
  StepRowComponent,
  parseClockSeconds,
  parseDecimal,
  parseInteger,
  toMeters,
} from './step-row.component';
import {
  WorkoutDraft,
  computedTotals,
  formatClock,
  newRepeat,
  newStep,
  sportIcon,
  validateDraft,
} from './workout-math';

const MAX_ELEMENTS = 50;
const MAX_BLOCK_STEPS = 20;
const MAX_DESCRIPTION = 300;
const ERROR_PREFIX = 'workouts.errors.';

/** Gruppi di errori di `validateDraft` mostrati accanto al campo corrispondente. */
const SPORT_ERRORS = ['sportRequired'];
const NAME_ERRORS = ['nameRequired', 'nameTooLong'];
const DESCRIPTION_ERRORS = ['descriptionTooLong'];
const ELEMENT_ERRORS = ['tooManyElements', 'repeatTimes', 'repeatSteps', 'stepValue'];
const TOTAL_ERRORS = ['manualTotal'];

function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Editor del contenuto di un allenamento: sport, nome, descrizione, step e blocchi ripetuti, totali.
 * Non contiene data né pulsanti di salvataggio; ogni modifica produce una nuova bozza (mai in place).
 */
@Component({
  selector: 'app-workout-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropList, CdkDrag, CdkDragHandle, StepRowComponent, IconComponent, TranslocoPipe],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .ui-form-row {
      min-width: 0;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      min-height: 72px;
      padding: 10px 12px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 14px;
      resize: vertical;
    }
    textarea:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
    .sport-select {
      align-self: flex-start;
    }
    .counter {
      align-self: flex-end;
      color: var(--ui-text-faint);
      font-size: 12px;
    }
    .error {
      margin: 0;
      color: var(--ui-danger);
      font-size: 12.5px;
    }
    .section-title {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: var(--ui-text-muted);
    }
    .elements,
    .block-steps {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .block {
      padding: 10px;
      border-radius: var(--ui-radius);
      border: 1px dashed var(--ui-border-strong);
      background: rgba(255, 255, 255, 0.015);
    }
    .block-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .block-head .title {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ui-text);
      font-size: 14px;
    }
    .times {
      box-sizing: border-box;
      width: 64px;
      height: 36px;
      padding: 0 10px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 14px;
    }
    .times:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
    .grip {
      flex: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 36px;
      color: var(--ui-text-faint);
      cursor: grab;
    }
    .block-steps {
      min-height: 8px;
    }
    .add-in-block {
      margin-top: 8px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .ui-btn {
      height: 36px;
      padding: 0 14px;
    }
    .ui-icon-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .totals {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    .total {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .total .line {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .total input {
      box-sizing: border-box;
      width: 120px;
      height: 36px;
      padding: 0 10px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 14px;
    }
    .total input:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
    .mode {
      color: var(--ui-text-muted);
      font-size: 12.5px;
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--ui-link);
      font: inherit;
      font-size: 12.5px;
      cursor: pointer;
    }
    .link:hover {
      text-decoration: underline;
    }
    .cdk-drag-placeholder {
      opacity: 0.4;
    }
    /* PC: maniglia di trascinamento; telefono: frecce */
    @media (max-width: 800px) {
      .grip {
        display: none;
      }
    }
    @media (min-width: 801px) {
      .arrow {
        display: none;
      }
    }
  `,
  template: `
    <label class="ui-form-row">
      <span class="ui-label">{{ 'workouts.fields.sport' | transloco }}</span>
      <span class="ui-select sport-select">
        <app-icon [name]="icon()" [style.color]="'var(--ui-sport-' + sportColor() + ')'" />
        <select data-testid="sport" (change)="patch({ sport: $any($event.target).value })">
          @for (s of sports; track s) {
            <option [value]="s" [selected]="draft().sport === s">
              {{ 'sport.' + s | transloco }}
            </option>
          }
          @if (!knownSport()) {
            <option [value]="draft().sport" selected>{{ draft().sport }}</option>
          }
        </select>
      </span>
      @for (key of shown(sportErrors); track key) {
        <p class="error" role="alert" [attr.data-testid]="'error-' + key">
          {{ errorPrefix + key | transloco }}
        </p>
      }
    </label>

    <label class="ui-form-row">
      <span class="ui-label">{{ 'workouts.fields.name' | transloco }}</span>
      <span class="ui-field">
        <input
          type="text"
          data-testid="name"
          [value]="draft().name"
          (input)="patch({ name: $any($event.target).value })"
        />
      </span>
      @for (key of shown(nameErrors); track key) {
        <p class="error" role="alert" [attr.data-testid]="'error-' + key">
          {{ errorPrefix + key | transloco }}
        </p>
      }
    </label>

    <label class="ui-form-row">
      <span class="ui-label">{{ 'workouts.fields.description' | transloco }}</span>
      <textarea
        data-testid="description"
        [value]="draft().description"
        (input)="patch({ description: $any($event.target).value })"
      ></textarea>
      <span class="counter" data-testid="description-count">
        {{
          'workouts.fields.descriptionCount'
            | transloco: { count: draft().description.length, max: maxDescription }
        }}
      </span>
      @for (key of shown(descriptionErrors); track key) {
        <p class="error" role="alert" [attr.data-testid]="'error-' + key">
          {{ errorPrefix + key | transloco }}
        </p>
      }
    </label>

    <section class="ui-form-row">
      <h3 class="section-title">{{ 'workouts.editor.steps' | transloco }}</h3>
      <div
        class="elements"
        cdkDropList
        data-testid="elements"
        (cdkDropListDropped)="dropTop($event)"
      >
        @for (generation of generations(); track generation) {
          @for (el of draft().steps; track $index; let i = $index) {
            @if (el.kind === 'repeat') {
              <div class="block" cdkDrag data-testid="block">
                <div class="block-head">
                  <span
                    class="grip"
                    cdkDragHandle
                    [attr.aria-label]="'workouts.editor.drag' | transloco"
                  >
                    <app-icon name="grip" />
                  </span>
                  <span class="title">
                    {{ 'workouts.editor.repeat' | transloco }}
                    <input
                      class="times"
                      type="text"
                      inputmode="numeric"
                      data-testid="repeat-times"
                      [attr.aria-label]="'workouts.editor.repeat' | transloco"
                      [value]="el.times"
                      (change)="onTimes(i, $any($event.target).value)"
                    />
                    {{ 'workouts.editor.times' | transloco }}
                  </span>
                  <button
                    type="button"
                    class="ui-icon-btn arrow"
                    data-testid="block-up"
                    [disabled]="i === 0"
                    [attr.aria-label]="'workouts.editor.moveUp' | transloco"
                    (click)="moveElement(i, -1)"
                  >
                    <app-icon name="arrow-up" />
                  </button>
                  <button
                    type="button"
                    class="ui-icon-btn arrow"
                    data-testid="block-down"
                    [disabled]="i === draft().steps.length - 1"
                    [attr.aria-label]="'workouts.editor.moveDown' | transloco"
                    (click)="moveElement(i, 1)"
                  >
                    <app-icon name="arrow-down" />
                  </button>
                  <button
                    type="button"
                    class="ui-icon-btn"
                    data-testid="block-remove"
                    [attr.aria-label]="'workouts.editor.removeBlock' | transloco"
                    (click)="removeElement(i)"
                  >
                    <app-icon name="trash" />
                  </button>
                </div>
                @if (repeatErrors()[i]; as key) {
                  <p class="error" role="alert" data-testid="block-error">{{ key | transloco }}</p>
                }
                <div
                  class="block-steps"
                  cdkDropList
                  data-testid="block-steps"
                  (cdkDropListDropped)="dropInBlock(i, $event)"
                >
                  @for (s of el.steps; track $index; let j = $index) {
                    <app-step-row
                      cdkDrag
                      data-testid="step-row"
                      [step]="s"
                      [sport]="draft().sport"
                      [canMoveUp]="j > 0"
                      [canMoveDown]="j < el.steps.length - 1"
                      (stepChange)="replaceBlockStep(i, j, $event)"
                      (moveUp)="moveBlockStep(i, j, -1)"
                      (moveDown)="moveBlockStep(i, j, 1)"
                      (remove)="removeBlockStep(i, j)"
                    />
                  }
                </div>
                <button
                  type="button"
                  class="ui-btn ui-btn--secondary add-in-block"
                  data-testid="add-block-step"
                  [disabled]="el.steps.length >= maxBlockSteps"
                  (click)="addBlockStep(i)"
                >
                  <app-icon name="plus" />
                  {{ 'workouts.editor.addStepInBlock' | transloco }}
                </button>
              </div>
            } @else {
              <app-step-row
                cdkDrag
                data-testid="step-row"
                [step]="el"
                [sport]="draft().sport"
                [canMoveUp]="i > 0"
                [canMoveDown]="i < draft().steps.length - 1"
                (stepChange)="replaceElement(i, $event)"
                (moveUp)="moveElement(i, -1)"
                (moveDown)="moveElement(i, 1)"
                (remove)="removeElement(i)"
              />
            }
          }
        }
      </div>
      @for (key of shown(elementErrors); track key) {
        <p class="error" role="alert" [attr.data-testid]="'error-' + key">
          {{ errorPrefix + key | transloco }}
        </p>
      }
      <div class="actions">
        <button
          type="button"
          class="ui-btn ui-btn--secondary"
          data-testid="add-step"
          [disabled]="atLimit()"
          (click)="addStep()"
        >
          <app-icon name="plus" />
          {{ 'workouts.editor.addStep' | transloco }}
        </button>
        <button
          type="button"
          class="ui-btn ui-btn--secondary"
          data-testid="add-repeat"
          [disabled]="atLimit()"
          (click)="addRepeat()"
        >
          <app-icon name="plus" />
          {{ 'workouts.editor.addRepeat' | transloco }}
        </button>
      </div>
    </section>

    <section class="ui-form-row">
      <h3 class="section-title">{{ 'workouts.totals.title' | transloco }}</h3>
      <div class="totals">
        <div class="total">
          <label class="ui-label" for="total-duration">
            {{ 'workouts.totals.duration' | transloco }}
          </label>
          <span class="line">
            <input
              #durationInput
              id="total-duration"
              type="text"
              inputmode="numeric"
              placeholder="h:mm:ss"
              data-testid="total-duration"
              [value]="durationText()"
              (change)="onTotalDuration($any($event.target).value)"
            />
            <span class="mode" data-testid="total-duration-mode">
              {{
                (draft().manualDuration === null
                  ? 'workouts.totals.computed'
                  : 'workouts.totals.manual'
                ) | transloco
              }}
            </span>
            @if (draft().manualDuration !== null) {
              <button
                type="button"
                class="link"
                data-testid="total-duration-reset"
                (click)="useComputedDuration(durationInput)"
              >
                {{ 'workouts.totals.useComputed' | transloco }}
              </button>
            }
          </span>
          @if (totalErrors().duration; as key) {
            <p class="error" role="alert" data-testid="total-duration-error">
              {{ key | transloco }}
            </p>
          }
        </div>

        <div class="total">
          <label class="ui-label" for="total-distance">
            {{ 'workouts.totals.distance' | transloco }}
          </label>
          <span class="line">
            <input
              #distanceInput
              id="total-distance"
              type="text"
              inputmode="decimal"
              data-testid="total-distance"
              [value]="distanceText()"
              (change)="onTotalDistance($any($event.target).value)"
            />
            <span class="mode" data-testid="total-distance-mode">
              {{
                (draft().manualDistance === null
                  ? 'workouts.totals.computed'
                  : 'workouts.totals.manual'
                ) | transloco
              }}
            </span>
            @if (draft().manualDistance !== null) {
              <button
                type="button"
                class="link"
                data-testid="total-distance-reset"
                (click)="useComputedDistance(distanceInput)"
              >
                {{ 'workouts.totals.useComputed' | transloco }}
              </button>
            }
          </span>
          @if (totalErrors().distance; as key) {
            <p class="error" role="alert" data-testid="total-distance-error">
              {{ key | transloco }}
            </p>
          }
        </div>
      </div>
      @for (key of shown(totalErrorGroup); track key) {
        <p class="error" role="alert" [attr.data-testid]="'error-' + key">
          {{ errorPrefix + key | transloco }}
        </p>
      }
    </section>
  `,
})
export class WorkoutEditorComponent {
  readonly draft = model.required<WorkoutDraft>();
  /** Mostra gli errori di `validateDraft` accanto ai campi (dopo il primo tentativo di salvataggio). */
  readonly showErrors = input(false);

  protected readonly sports = SPORTS;
  protected readonly errorPrefix = ERROR_PREFIX;
  protected readonly maxDescription = MAX_DESCRIPTION;
  protected readonly maxBlockSteps = MAX_BLOCK_STEPS;
  protected readonly sportErrors = SPORT_ERRORS;
  protected readonly nameErrors = NAME_ERRORS;
  protected readonly descriptionErrors = DESCRIPTION_ERRORS;
  protected readonly elementErrors = ELEMENT_ERRORS;
  protected readonly totalErrorGroup = TOTAL_ERRORS;

  /** Cambia a ogni riordino con le frecce o eliminazione: le righe si ricreano e perdono testo non valido ed errori. */
  protected readonly epoch = signal(0);
  /** Un solo elemento che cambia con `epoch`: il `@for` esterno ricrea le righe interne. */
  protected readonly generations = computed(() => [this.epoch()]);
  protected readonly repeatErrors = signal<Record<number, string>>({});
  protected readonly totalErrors = signal<{ duration?: string; distance?: string }>({});

  private readonly rows = viewChildren(StepRowComponent);
  /**
   * Un campo mostra un errore (riga, ripetizioni o totale): il testo non valido non è nella bozza,
   * quindi chi salva deve bloccarsi anche se `validateDraft` è soddisfatta.
   */
  readonly hasInputError = computed(() => {
    const totals = this.totalErrors();
    return (
      this.rows().some((r) => r.hasError()) ||
      Object.keys(this.repeatErrors()).length > 0 ||
      !!totals.duration ||
      !!totals.distance
    );
  });

  private readonly allErrors = computed(
    () =>
      new Set(
        this.showErrors()
          ? validateDraft(this.draft()).map((k) => k.slice(ERROR_PREFIX.length))
          : [],
      ),
  );

  protected readonly atLimit = computed(() => this.draft().steps.length >= MAX_ELEMENTS);
  protected readonly knownSport = computed(() =>
    (SPORTS as readonly string[]).includes(this.draft().sport),
  );
  protected readonly icon = computed(() => sportIcon(this.draft().sport));
  protected readonly sportColor = computed(() =>
    this.knownSport() ? this.draft().sport : 'other',
  );

  private readonly totals = computed(() => computedTotals(this.draft().steps));

  protected readonly durationText = computed(() => {
    const seconds = this.draft().manualDuration ?? this.totals().duration_s;
    return seconds === null ? '' : formatClock(seconds);
  });

  protected readonly distanceText = computed(() => {
    const meters = this.draft().manualDistance ?? this.totals().distance_m;
    return meters === null ? '' : String(Number((meters / 1000).toFixed(3)));
  });

  protected shown(group: readonly string[]): string[] {
    const all = this.allErrors();
    return group.filter((k) => all.has(k));
  }

  protected patch(partial: Partial<WorkoutDraft>): void {
    this.draft.update((d) => ({ ...d, ...partial }));
  }

  private setSteps(steps: WorkoutElement[]): void {
    this.patch({ steps });
  }

  private resetRows(): void {
    this.epoch.update((n) => n + 1);
    this.repeatErrors.set({});
  }

  // --- primo livello ---

  protected addStep(): void {
    if (this.atLimit()) return;
    this.setSteps([...this.draft().steps, newStep()]);
  }

  protected addRepeat(): void {
    if (this.atLimit()) return;
    this.setSteps([...this.draft().steps, newRepeat()]);
  }

  protected replaceElement(i: number, step: Step): void {
    this.setSteps(this.draft().steps.map((el, idx) => (idx === i ? step : el)));
  }

  protected removeElement(i: number): void {
    this.setSteps(this.draft().steps.filter((_, idx) => idx !== i));
    this.resetRows();
  }

  protected moveElement(i: number, delta: number): void {
    this.setSteps(moveItem(this.draft().steps, i, i + delta));
    this.resetRows();
  }

  protected dropTop(e: CdkDragDrop<unknown>): void {
    if (e.previousIndex === e.currentIndex) return;
    this.setSteps(moveItem(this.draft().steps, e.previousIndex, e.currentIndex));
    // come per le frecce: errori, testo e unità per indice non devono restare sulla riga sbagliata
    this.resetRows();
  }

  // --- blocchi ripetuti ---

  private updateBlock(i: number, change: (b: RepeatBlock) => RepeatBlock): void {
    this.setSteps(
      this.draft().steps.map((el, idx) => (idx === i && el.kind === 'repeat' ? change(el) : el)),
    );
  }

  protected onTimes(i: number, text: string): void {
    const n = parseInteger(text);
    if (n === null || n < 2 || n > 99) {
      this.repeatErrors.update((e) => ({ ...e, [i]: 'workouts.errors.invalidRepeat' }));
      return;
    }
    this.repeatErrors.update((e) => {
      const next = { ...e };
      delete next[i];
      return next;
    });
    this.updateBlock(i, (b) => ({ ...b, times: n }));
  }

  protected addBlockStep(i: number): void {
    this.updateBlock(i, (b) =>
      b.steps.length >= MAX_BLOCK_STEPS ? b : { ...b, steps: [...b.steps, newStep()] },
    );
  }

  protected replaceBlockStep(i: number, j: number, step: Step): void {
    this.updateBlock(i, (b) => ({ ...b, steps: b.steps.map((s, idx) => (idx === j ? step : s)) }));
  }

  protected removeBlockStep(i: number, j: number): void {
    this.updateBlock(i, (b) => ({ ...b, steps: b.steps.filter((_, idx) => idx !== j) }));
    this.resetRows();
  }

  protected moveBlockStep(i: number, j: number, delta: number): void {
    this.updateBlock(i, (b) => ({ ...b, steps: moveItem(b.steps, j, j + delta) }));
    this.resetRows();
  }

  protected dropInBlock(i: number, e: CdkDragDrop<unknown>): void {
    if (e.previousIndex === e.currentIndex) return;
    this.updateBlock(i, (b) => ({
      ...b,
      steps: moveItem(b.steps, e.previousIndex, e.currentIndex),
    }));
    this.resetRows();
  }

  // --- totali ---

  /** "Usa calcolato": torna al totale calcolato e scarta l'eventuale testo non valido. */
  protected useComputedDuration(input: HTMLInputElement): void {
    this.totalErrors.update((e) => ({ ...e, duration: undefined }));
    this.patch({ manualDuration: null });
    input.value = this.durationText();
  }

  protected useComputedDistance(input: HTMLInputElement): void {
    this.totalErrors.update((e) => ({ ...e, distance: undefined }));
    this.patch({ manualDistance: null });
    input.value = this.distanceText();
  }

  protected onTotalDuration(text: string): void {
    if (text.trim() === '') {
      this.totalErrors.update((e) => ({ ...e, duration: undefined }));
      this.patch({ manualDuration: null });
      return;
    }
    const seconds = parseClockSeconds(text);
    if (seconds === null) {
      this.totalErrors.update((e) => ({ ...e, duration: 'workouts.errors.invalidClock' }));
      return;
    }
    this.totalErrors.update((e) => ({ ...e, duration: undefined }));
    this.patch({ manualDuration: seconds });
  }

  protected onTotalDistance(text: string): void {
    if (text.trim() === '') {
      this.totalErrors.update((e) => ({ ...e, distance: undefined }));
      this.patch({ manualDistance: null });
      return;
    }
    const km = parseDecimal(text);
    const meters = km === null ? 0 : toMeters(km, 'km');
    if (meters <= 0) {
      this.totalErrors.update((e) => ({ ...e, distance: 'workouts.errors.invalidNumber' }));
      return;
    }
    this.totalErrors.update((e) => ({ ...e, distance: undefined }));
    this.patch({ manualDistance: meters });
  }
}
