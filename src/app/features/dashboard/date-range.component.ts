import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  model,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DateRange } from '../../core/api/models';
import {
  DEFAULT_PRESET,
  PRESETS,
  MAX_DATE,
  MIN_DATE,
  Preset,
  inBounds,
  parseIsoDate,
  presetRange,
  sameRange,
  toIsoDate,
} from '../../core/time/dates';
import { TODAY } from '../../core/time/today';

/**
 * Selettore dell'intervallo: preset (ultimi N giorni) o intervallo personalizzato
 * con due campi data nativi (calendario del browser, scuro grazie a `color-scheme`).
 */
@Component({
  selector: 'app-date-range',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
    }
    .dates {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ui-text-muted);
    }
    .dates input {
      box-sizing: border-box;
      height: 38px;
      padding: 0 10px;
      border-radius: var(--ui-radius);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 13.5px;
      color-scheme: dark;
    }
    .dates input:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
  `,
  template: `
    <div class="ui-seg" role="group" [attr.aria-label]="'dashboard.range.label' | transloco">
      @for (p of presets; track p) {
        <button
          type="button"
          [attr.aria-pressed]="active() === p"
          [attr.data-testid]="'preset-' + p"
          (click)="select(p)"
        >
          {{ 'dashboard.range.' + p | transloco }}
        </button>
      }
      <button
        type="button"
        data-testid="preset-custom"
        [attr.aria-pressed]="active() === 'custom'"
        (click)="customMode.set(true)"
      >
        {{ 'dashboard.range.custom' | transloco }}
      </button>
    </div>
    @if (active() === 'custom') {
      <div class="dates" role="group" [attr.aria-label]="'dashboard.range.dates' | transloco">
        <input
          type="date"
          data-testid="range-start"
          [attr.aria-label]="'dashboard.range.from' | transloco"
          [min]="minDate"
          [max]="maxDate"
          [value]="customStart()"
          (change)="onStart($any($event.target).value)"
        />
        <span aria-hidden="true">–</span>
        <input
          type="date"
          data-testid="range-end"
          [attr.aria-label]="'dashboard.range.to' | transloco"
          [min]="minDate"
          [max]="maxDate"
          [value]="customEnd()"
          (change)="onEnd($any($event.target).value)"
        />
      </div>
    }
  `,
})
export class DateRangeComponent {
  /** Intervallo selezionato; se assente parte l'ultimo mese (preset 30d). */
  readonly value = model<DateRange>();

  private readonly today = inject(TODAY);

  protected readonly presets = PRESETS;
  protected readonly minDate = toIsoDate(MIN_DATE);
  protected readonly maxDate = toIsoDate(MAX_DATE);
  protected readonly customMode = signal(false);

  /** Preset che coincide con l'intervallo corrente, oppure `custom`. */
  protected readonly active = computed<Preset | 'custom'>(() => {
    const range = this.value();
    if (range === undefined || this.customMode()) return 'custom';
    const now = this.today();
    return PRESETS.find((p) => sameRange(presetRange(p, now), range)) ?? 'custom';
  });

  /** Valori ISO (yyyy-mm-dd) dei due campi; seguono l'intervallo applicato. */
  protected readonly customStart = linkedSignal(() => this.value()?.from ?? '');
  protected readonly customEnd = linkedSignal(() => this.value()?.to ?? '');

  constructor() {
    effect(() => {
      if (this.value() === undefined) {
        this.value.set(presetRange(DEFAULT_PRESET, this.today()));
      }
    });
  }

  protected select(preset: Preset): void {
    this.customMode.set(false);
    this.value.set(presetRange(preset, this.today()));
  }

  protected onStart(iso: string): void {
    this.customStart.set(iso);
    this.apply();
  }

  protected onEnd(iso: string): void {
    this.customEnd.set(iso);
    this.apply();
  }

  /** L'intervallo cambia solo con entrambe le date valide, nei limiti e in ordine. */
  private apply(): void {
    const start = parseIsoDate(this.customStart());
    const end = parseIsoDate(this.customEnd());
    if (start === null || end === null || start > end || !inBounds(start) || !inBounds(end)) return;
    const next = { from: toIsoDate(start), to: toIsoDate(end) };
    // chi sceglie le date a mano resta in modalità personalizzata anche se coincidono con un preset
    this.customMode.set(true);
    const current = this.value();
    if (current === undefined || !sameRange(current, next)) this.value.set(next);
  }
}
