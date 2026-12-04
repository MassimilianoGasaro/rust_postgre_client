import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PlannedWorkout } from '../../core/api/workout-models';
import { dateLocale } from '../../core/format/date-locale';
import { parseIsoDate } from '../../core/time/dates';
import { IconComponent } from '../../shared/icon.component';
import { CalendarDay } from './calendar-model';
import { WorkoutCardComponent } from './workout-card.component';

/** Vista settimana: 7 colonne (una per giorno); i pianificati si trascinano da un giorno all'altro. */
@Component({
  selector: 'app-calendar-week',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    TranslocoPipe,
    IconComponent,
    WorkoutCardComponent,
  ],
  styles: `
    :host {
      display: block;
      overflow-x: auto;
    }
    .week {
      display: grid;
      grid-template-columns: repeat(7, minmax(150px, 1fr));
      gap: 8px;
      min-width: 1050px;
    }
    .day {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      padding: 8px;
      border: 1px solid var(--ui-border);
      border-radius: var(--ui-radius-lg);
    }
    .day.today {
      border-color: var(--ui-accent);
    }
    .day-header {
      display: flex;
      align-items: baseline;
      gap: 6px;
      color: var(--ui-text-muted);
      font-size: 13px;
      text-transform: capitalize;
    }
    .day.today .day-header {
      color: var(--ui-accent);
    }
    .day-number {
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .day.today .day-number {
      color: var(--ui-accent);
    }
    .cards {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 48px;
    }
    .add {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 28px;
      border: 1px dashed var(--ui-border-strong);
      border-radius: var(--ui-radius);
      background: transparent;
      color: var(--ui-text-muted);
      cursor: pointer;
    }
    .add:hover {
      color: var(--ui-text);
      border-color: var(--ui-accent);
    }
    .add:focus-visible {
      outline: 2px solid var(--ui-accent);
      outline-offset: 2px;
    }
    .cdk-drag-preview {
      box-sizing: border-box;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
    .cdk-drag-animating {
      transition: transform 200ms ease;
    }
  `,
  template: `
    <div class="week" cdkDropListGroup>
      @for (day of days(); track day.date) {
        <section
          class="day"
          data-testid="day"
          [class.today]="day.date === today()"
          [attr.data-date]="day.date"
        >
          <div class="day-header">
            <span data-testid="day-weekday">{{ labels().get(day.date)?.weekday }}</span>
            <span class="day-number" data-testid="day-number">{{
              labels().get(day.date)?.day
            }}</span>
          </div>
          <div
            class="cards"
            cdkDropList
            [cdkDropListData]="day.date"
            [cdkDropListSortingDisabled]="true"
            (cdkDropListDropped)="onDrop($event)"
          >
            @for (w of day.planned; track w.id) {
              <app-workout-card
                cdkDrag
                [cdkDragData]="w"
                [planned]="w"
                [today]="today()"
                (click)="open.emit(w)"
              />
            }
            @for (a of day.unplanned; track a.id) {
              <app-workout-card [activity]="a" [today]="today()" />
            }
          </div>
          <button
            type="button"
            class="add"
            data-testid="add"
            [attr.aria-label]="'calendar.addWorkout' | transloco"
            (click)="add.emit(day.date)"
          >
            <app-icon name="plus" />
          </button>
        </section>
      }
    </div>
  `,
})
export class CalendarWeekComponent {
  private readonly transloco = inject(TranslocoService);

  readonly days = input.required<CalendarDay[]>();
  readonly today = input.required<string>();

  readonly open = output<PlannedWorkout>();
  readonly add = output<string>();
  readonly move = output<{ workout: PlannedWorkout; date: string }>();

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** Intestazione di ogni colonna: giorno della settimana abbreviato (lingua attiva) e numero. */
  protected readonly labels = computed(() => {
    const weekday = new Intl.DateTimeFormat(dateLocale(this.lang()), { weekday: 'short' });
    const map = new Map<string, { weekday: string; day: number }>();
    for (const { date } of this.days()) {
      const d = parseIsoDate(date);
      if (d) map.set(date, { weekday: weekday.format(d), day: d.getDate() });
    }
    return map;
  });

  /** Rilascio su un altro giorno: lo spostamento lo applica la pagina; lo stesso giorno non fa nulla. */
  onDrop(event: CdkDragDrop<string>): void {
    if (event.previousContainer.data === event.container.data) return;
    this.move.emit({ workout: event.item.data as PlannedWorkout, date: event.container.data });
  }
}
