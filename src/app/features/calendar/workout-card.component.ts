import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ActivitySummary, PlannedWorkout, SPORTS } from '../../core/api/workout-models';
import { DistanceKmPipe, DurationPipe } from '../../core/format/format.pipes';
import { IconComponent } from '../../shared/icon.component';
import { sportIcon } from '../workouts/workout-math';
import { cardState } from './calendar-model';

/**
 * Card di un allenamento: pianificato (pulsante, apribile) oppure "solo svolto" (attività senza
 * pianificato: tratteggiata, non interattiva).
 */
@Component({
  selector: 'app-workout-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, DurationPipe, DistanceKmPipe, IconComponent],
  styles: `
    :host {
      display: block;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 4px;
      box-sizing: border-box;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--ui-border);
      border-left-width: 4px;
      border-radius: var(--ui-radius);
      background: var(--ui-surface);
      color: var(--ui-text);
      font: inherit;
      font-size: 13px;
      text-align: left;
    }
    button.card {
      cursor: pointer;
    }
    button.card:hover {
      background: rgba(255, 255, 255, 0.03);
    }
    button.card:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: -2px;
    }
    .card[data-state='unplanned'] {
      border-style: dashed;
      border-left-style: solid;
      background: transparent;
    }
    .title {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .name {
      min-width: 0;
      font-weight: 600;
      color: var(--ui-text-strong);
      overflow-wrap: anywhere;
    }
    .meta {
      color: var(--ui-text-muted);
      font-size: 12px;
    }
    .desc {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      color: var(--ui-text-muted);
      font-size: 12px;
      overflow-wrap: anywhere;
    }
    .status {
      font-size: 12px;
      font-weight: 600;
    }
    .status--done {
      color: var(--ui-success);
    }
    .status--missed {
      color: var(--ui-danger);
    }
  `,
  template: `
    <ng-template #content>
      <span class="title">
        <app-icon [name]="icon()" [style.color]="color()" />
        <span class="name" data-testid="name">{{
          name() ?? ('sport.' + sportKey() | transloco)
        }}</span>
      </span>
      @if (planned(); as p) {
        @if (p.planned_duration_s !== null || p.planned_distance_m !== null) {
          <span class="meta" data-testid="planned-meta">
            @if (p.planned_duration_s !== null) {
              {{ p.planned_duration_s | duration }}
            }
            @if (p.planned_duration_s !== null && p.planned_distance_m !== null) {
              ·
            }
            @if (p.planned_distance_m !== null) {
              {{ p.planned_distance_m | distanceKm }}
            }
          </span>
        }
        @if (p.description) {
          <span class="desc" data-testid="description">{{ p.description }}</span>
        }
      }
      @if (done(); as a) {
        <span class="status status--done" data-testid="done-line">
          ✓ {{ 'calendar.done' | transloco }} · {{ doneSeconds() | duration }}
          @if (a.distance_m !== null) {
            · {{ a.distance_m | distanceKm }}
          }
        </span>
      } @else if (state() === 'missed') {
        <span class="status status--missed" data-testid="missed-line">
          {{ 'calendar.missed' | transloco }}
        </span>
      }
    </ng-template>

    @if (planned()) {
      <button
        type="button"
        class="card"
        data-testid="workout-card"
        [attr.data-state]="state()"
        [style.border-left-color]="color()"
      >
        <ng-container [ngTemplateOutlet]="content" />
      </button>
    } @else {
      <div
        class="card"
        data-testid="workout-card"
        [attr.data-state]="state()"
        [style.border-left-color]="color()"
      >
        <ng-container [ngTemplateOutlet]="content" />
      </div>
    }
  `,
})
export class WorkoutCardComponent {
  readonly planned = input<PlannedWorkout | null>(null);
  /** Attività della card "solo svolto" (quando `planned` è null). */
  readonly activity = input<ActivitySummary | null>(null);
  readonly today = input.required<string>();

  /** Attività svolta mostrata nella riga "Svolto": quella collegata o quella "solo svolto". */
  protected readonly done = computed<ActivitySummary | null>(
    () => this.planned()?.activity ?? (this.planned() ? null : this.activity()),
  );

  protected readonly state = computed<'done' | 'missed' | 'planned' | 'unplanned'>(() => {
    const p = this.planned();
    return p ? cardState(p, this.today()) : 'unplanned';
  });

  private readonly sport = computed(() => this.planned()?.sport ?? this.activity()?.sport ?? '');
  /** Sport riconosciuto, altrimenti `other` (colore, icona ed etichetta di ripiego). */
  protected readonly sportKey = computed(() =>
    (SPORTS as readonly string[]).includes(this.sport()) ? this.sport() : 'other',
  );

  protected readonly icon = computed(() => sportIcon(this.sport()));
  protected readonly color = computed(() => `var(--ui-sport-${this.sportKey()})`);
  protected readonly name = computed(() => this.planned()?.name ?? this.activity()?.name ?? null);

  protected readonly doneSeconds = computed(() => {
    const a = this.done();
    return a ? (a.moving_s ?? a.elapsed_s) : null;
  });
}
