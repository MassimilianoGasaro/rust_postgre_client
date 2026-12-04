import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Step, StepTarget, StepType } from '../../core/api/workout-models';
import { IconComponent } from '../../shared/icon.component';
import {
  cadenceUnit,
  distanceToMeters,
  formatClock,
  paceToSecPerKm,
  paceUnit,
  parseClock,
  secPerKmToPace,
} from './workout-math';

/** Il backend salva secondi, obiettivi e totali manuali come i32. */
const MAX_I32 = 2_147_483_647;

/** Intero > 0 entro i32 (spazi ignorati), altrimenti null. */
export function parseInteger(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_I32 ? n : null;
}

/** Decimale > 0 (la virgola vale come punto), altrimenti null. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** `mm:ss` / `h:mm:ss` -> secondi interi (> 0, entro i32), altrimenti null. */
export function parseClockSeconds(text: string): number | null {
  const s = parseClock(text);
  return s !== null && s <= MAX_I32 ? s : null;
}

/** Metri con al più tre decimali (evita 10.1 * 1000 = 10100.000000000002). */
export function toMeters(value: number, unit: 'm' | 'km'): number {
  return Math.round(distanceToMeters(value, unit) * 1000) / 1000;
}

type DistanceUnit = 'm' | 'km';
type TargetField = 'min' | 'max';
type TargetKind = Exclude<StepTarget['type'], 'none'>;

const STEP_TYPES: readonly StepType[] = ['warmup', 'active', 'recovery', 'cooldown'];
const TARGET_KINDS: readonly TargetKind[] = ['pace', 'heart_rate', 'power', 'cadence'];

/** Una riga di step: tipo, durata, obiettivo e comandi di riordino/eliminazione. */
@Component({
  selector: 'app-step-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDragHandle, IconComponent, TranslocoPipe],
  styles: `
    :host {
      display: block;
    }
    .row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px;
      border-radius: var(--ui-radius);
      background: var(--ui-surface);
      border: 1px solid var(--ui-border);
      border-left: 4px solid var(--ui-text-faint);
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
    .fields {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .ui-select {
      height: 36px;
    }
    .cell {
      box-sizing: border-box;
      width: 84px;
      height: 36px;
      padding: 0 10px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 14px;
    }
    .cell:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
    .cell--bad {
      border-color: var(--ui-danger-border);
    }
    .unit {
      color: var(--ui-text-muted);
      font-size: 12.5px;
    }
    .actions {
      flex: none;
      display: flex;
      align-items: center;
    }
    .ui-icon-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .error {
      margin: 6px 0 0;
      color: var(--ui-danger);
      font-size: 12.5px;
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
    <div class="row" [style.border-left-color]="'var(--ui-step-' + step().type + ')'">
      <span
        class="grip"
        cdkDragHandle
        data-testid="step-grip"
        [attr.aria-label]="'workouts.editor.drag' | transloco"
      >
        <app-icon name="grip" />
      </span>

      <div class="fields">
        <label class="ui-select">
          <span class="ui-sr-only">{{ 'workouts.step.type.label' | transloco }}</span>
          <select
            data-testid="step-type"
            [attr.aria-label]="'workouts.step.type.label' | transloco"
            (change)="onType($any($event.target).value)"
          >
            @for (t of stepTypes; track t) {
              <option [value]="t" [selected]="step().type === t">
                {{ 'workouts.step.type.' + t | transloco }}
              </option>
            }
          </select>
        </label>

        <span class="group">
          <label class="ui-select">
            <select
              data-testid="duration-type"
              [attr.aria-label]="'workouts.step.duration.label' | transloco"
              (change)="onDurationType($any($event.target).value)"
            >
              @for (d of durationTypes; track d) {
                <option [value]="d" [selected]="step().duration.type === d">
                  {{ 'workouts.step.duration.' + d | transloco }}
                </option>
              }
            </select>
          </label>
          @switch (step().duration.type) {
            @case ('time') {
              <input
                class="cell"
                type="text"
                inputmode="numeric"
                data-testid="duration-time"
                placeholder="mm:ss"
                [class.cell--bad]="errors()['duration']"
                [attr.aria-label]="'workouts.step.duration.time' | transloco"
                [value]="timeText()"
                (change)="onTime($any($event.target).value)"
              />
            }
            @case ('distance') {
              <input
                class="cell"
                type="text"
                inputmode="decimal"
                data-testid="duration-distance"
                [class.cell--bad]="errors()['duration']"
                [attr.aria-label]="'workouts.step.duration.distance' | transloco"
                [value]="distanceText()"
                (change)="onDistance($any($event.target).value)"
              />
              <label class="ui-select">
                <select
                  data-testid="distance-unit"
                  [attr.aria-label]="'workouts.step.duration.distanceUnit' | transloco"
                  (change)="distanceUnit.set($any($event.target).value)"
                >
                  <option value="m" [selected]="distanceUnit() === 'm'">m</option>
                  <option value="km" [selected]="distanceUnit() === 'km'">km</option>
                </select>
              </label>
            }
          }
        </span>

        <span class="group">
          <label class="ui-select">
            <select
              data-testid="target-type"
              [attr.aria-label]="'workouts.step.target.label' | transloco"
              (change)="onTargetType($any($event.target).value)"
            >
              <option value="none" [selected]="step().target.type === 'none'">
                {{ 'workouts.step.target.none' | transloco }}
              </option>
              @for (k of targetKinds; track k) {
                <option [value]="k" [selected]="step().target.type === k">
                  {{ 'workouts.step.target.' + k | transloco }}
                </option>
              }
            </select>
          </label>
          @if (range(); as r) {
            <input
              class="cell"
              type="text"
              inputmode="numeric"
              data-testid="target-min"
              [class.cell--bad]="errors()['min']"
              [attr.aria-label]="'workouts.step.min' | transloco"
              [placeholder]="'workouts.step.min' | transloco"
              [value]="targetText(r.min)"
              (change)="onTargetValue('min', $any($event.target).value)"
            />
            <input
              class="cell"
              type="text"
              inputmode="numeric"
              data-testid="target-max"
              [class.cell--bad]="errors()['max']"
              [attr.aria-label]="'workouts.step.max' | transloco"
              [placeholder]="'workouts.step.max' | transloco"
              [value]="targetText(r.max)"
              (change)="onTargetValue('max', $any($event.target).value)"
            />
            <span class="unit" data-testid="target-unit">{{ unitKey() | transloco }}</span>
          }
        </span>
      </div>

      <div class="actions">
        <button
          type="button"
          class="ui-icon-btn arrow"
          data-testid="step-up"
          [disabled]="!canMoveUp()"
          [attr.aria-label]="'workouts.editor.moveUp' | transloco"
          (click)="moveUp.emit()"
        >
          <app-icon name="arrow-up" />
        </button>
        <button
          type="button"
          class="ui-icon-btn arrow"
          data-testid="step-down"
          [disabled]="!canMoveDown()"
          [attr.aria-label]="'workouts.editor.moveDown' | transloco"
          (click)="moveDown.emit()"
        >
          <app-icon name="arrow-down" />
        </button>
        <button
          type="button"
          class="ui-icon-btn"
          data-testid="step-remove"
          [attr.aria-label]="'workouts.editor.removeStep' | transloco"
          (click)="remove.emit()"
        >
          <app-icon name="trash" />
        </button>
      </div>
    </div>
    @for (key of errorKeys(); track key) {
      <p class="error" role="alert" data-testid="row-error">{{ key | transloco }}</p>
    }
  `,
})
export class StepRowComponent {
  readonly step = model.required<Step>();
  readonly sport = input.required<string>();
  readonly canMoveUp = input(true);
  readonly canMoveDown = input(true);
  readonly remove = output<void>();
  readonly moveUp = output<void>();
  readonly moveDown = output<void>();

  protected readonly stepTypes = STEP_TYPES;
  protected readonly durationTypes = ['time', 'distance', 'lap_button'] as const;
  protected readonly targetKinds = TARGET_KINDS;

  /** Chiave di errore per campo (`duration`, `min`, `max`); il valore resta quello precedente. */
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly errorKeys = computed(() => [...new Set(Object.values(this.errors()))]);
  /** Un campo mostra un errore: il testo non valido non è nella bozza. */
  readonly hasError = computed(() => Object.keys(this.errors()).length > 0);

  /** Unità di inserimento della distanza: scelta all'apertura dal valore, poi fissa. */
  protected readonly distanceUnit = linkedSignal<Step, DistanceUnit>({
    source: this.step,
    computation: (s, prev) => {
      if (prev) return prev.value;
      return s.duration.type === 'distance' && s.duration.value >= 1000 ? 'km' : 'm';
    },
  });

  protected readonly timeText = computed(() => {
    const d = this.step().duration;
    return d.type === 'time' ? formatClock(d.value) : '';
  });

  protected readonly distanceText = computed(() => {
    const d = this.step().duration;
    if (d.type !== 'distance') return '';
    const value = this.distanceUnit() === 'km' ? d.value / 1000 : d.value;
    return String(Number(value.toFixed(3)));
  });

  protected readonly range = computed(() => {
    const t = this.step().target;
    return t.type === 'none' ? null : t;
  });

  protected readonly unitKey = computed(() => {
    const t = this.step().target;
    switch (t.type) {
      case 'pace':
        return `workouts.step.unit.pace_${paceUnit(this.sport())}`;
      case 'cadence':
        return `workouts.step.unit.${cadenceUnit(this.sport())}`;
      case 'heart_rate':
        return 'workouts.step.unit.heart_rate';
      default:
        return 'workouts.step.unit.power';
    }
  });

  protected targetText(value: number): string {
    const t = this.step().target;
    return t.type === 'pace'
      ? formatClock(secPerKmToPace(value, paceUnit(this.sport())))
      : String(value);
  }

  private setError(field: string, key: string | null): void {
    this.errors.update((e) => {
      const next = { ...e };
      if (key === null) delete next[field];
      else next[field] = key;
      return next;
    });
  }

  protected onType(type: StepType): void {
    this.step.set({ ...this.step(), type });
  }

  protected onDurationType(type: 'time' | 'distance' | 'lap_button'): void {
    this.setError('duration', null);
    if (type === this.step().duration.type) return;
    if (type === 'time') this.step.set({ ...this.step(), duration: { type, value: 600 } });
    else if (type === 'distance') {
      this.distanceUnit.set('km');
      this.step.set({ ...this.step(), duration: { type, value: 1000 } });
    } else this.step.set({ ...this.step(), duration: { type } });
  }

  protected onTime(text: string): void {
    const seconds = parseClockSeconds(text);
    if (seconds === null) return this.setError('duration', 'workouts.errors.invalidClock');
    this.setError('duration', null);
    this.step.set({ ...this.step(), duration: { type: 'time', value: seconds } });
  }

  protected onDistance(text: string): void {
    const n = parseDecimal(text);
    const meters = n === null ? 0 : toMeters(n, this.distanceUnit());
    if (meters <= 0) return this.setError('duration', 'workouts.errors.invalidNumber');
    this.setError('duration', null);
    this.step.set({ ...this.step(), duration: { type: 'distance', value: meters } });
  }

  protected onTargetType(type: 'none' | TargetKind): void {
    this.setError('min', null);
    this.setError('max', null);
    if (type === this.step().target.type) return;
    this.step.set({ ...this.step(), target: this.defaultTarget(type) });
  }

  private defaultTarget(type: 'none' | TargetKind): StepTarget {
    switch (type) {
      case 'none':
        return { type };
      case 'pace':
        return paceUnit(this.sport()) === '100m'
          ? { type, min: 1050, max: 1200 }
          : { type, min: 300, max: 330 };
      case 'heart_rate':
        return { type, min: 120, max: 150 };
      case 'power':
        return { type, min: 150, max: 200 };
      case 'cadence':
        return cadenceUnit(this.sport()) === 'spm'
          ? { type, min: 160, max: 180 }
          : { type, min: 80, max: 100 };
    }
  }

  protected onTargetValue(field: TargetField, text: string): void {
    const t = this.step().target;
    if (t.type === 'none') return;
    let value: number | null;
    let errorKey: string;
    if (t.type === 'pace') {
      const clock = parseClock(text);
      const sec = clock === null ? null : Math.round(paceToSecPerKm(clock, paceUnit(this.sport())));
      value = sec !== null && sec > 0 && sec <= MAX_I32 ? sec : null;
      errorKey = 'workouts.errors.invalidClock';
    } else {
      value = parseInteger(text);
      errorKey = 'workouts.errors.invalidInteger';
    }
    if (value === null) return this.setError(field, errorKey);
    this.setError(field, null);
    const target = field === 'min' ? { ...t, min: value } : { ...t, max: value };
    this.step.set({ ...this.step(), target });
  }
}
