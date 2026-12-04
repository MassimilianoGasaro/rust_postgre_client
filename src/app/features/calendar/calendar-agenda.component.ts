import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, Subscription, finalize, forkJoin } from 'rxjs';
import { CalendarApi } from '../../core/api/calendar-api';
import { errorKey } from '../../core/api/errors';
import { ActivitySummary, CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import { dateLocale } from '../../core/format/date-locale';
import { inBounds, parseIsoDate } from '../../core/time/dates';
import { IconComponent } from '../../shared/icon.component';
import { addDays, buildDays, dayActivities } from './calendar-model';
import { WorkoutCardComponent } from './workout-card.component';

/** Dove compare l'errore di un caricamento: accanto al punto in cui è fallito. */
type ErrorPlace = 'top' | 'previous' | 'more';

/** Giorni caricati a ogni scorrimento (verso il futuro o verso il passato). */
export const AGENDA_CHUNK_DAYS = 14;
/** Giorni massimi per richiesta: stesso limite del backend. */
const MAX_REQUEST_DAYS = 62;

const inRange = (iso: string) => {
  const date = parseIsoDate(iso);
  return date !== null && inBounds(date);
};

/** Intervallo `from`..`to` spezzato in richieste da al più `MAX_REQUEST_DAYS` giorni. */
function chunkRange(from: string, to: string): { from: string; to: string }[] {
  const chunks: { from: string; to: string }[] = [];
  for (let start = from; start <= to;) {
    const end = addDays(start, MAX_REQUEST_DAYS - 1);
    const chunkTo = end < to ? end : to;
    chunks.push({ from: start, to: chunkTo });
    start = addDays(chunkTo, 1);
  }
  return chunks;
}

/** Unisce risposte di intervalli contigui (anche in ordine sparso) in un unico calendario. */
function mergeCalendars(parts: CalendarData[]): CalendarData {
  const sorted = [...parts].sort((a, b) => a.from.localeCompare(b.from));
  return {
    ...sorted[0],
    from: sorted[0].from,
    to: sorted.reduce((max, p) => (p.to > max ? p.to : max), sorted[0].to),
    planned_workouts: sorted.flatMap((p) => p.planned_workouts),
    unplanned_activities: sorted.flatMap((p) => p.unplanned_activities),
  };
}

/**
 * Vista telefono: elenco dei giorni da oggi in avanti, caricato a blocchi di 14 giorni man mano che
 * si scorre. Non permette il trascinamento: per spostare un allenamento si modifica la data.
 */
@Component({
  selector: 'app-calendar-agenda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IconComponent, WorkoutCardComponent],
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    .toolbar .ui-btn {
      height: 36px;
      padding: 0 12px;
    }
    .days {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .day {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--ui-border);
      border-radius: var(--ui-radius-lg);
    }
    .day.today {
      border-color: var(--ui-accent);
    }
    .day-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      color: var(--ui-text-muted);
      font-size: 14px;
      font-weight: 600;
      text-transform: capitalize;
    }
    .day.today .day-header {
      color: var(--ui-accent);
    }
    .cards {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .rest {
      margin: 0;
      color: var(--ui-text-muted);
      font-size: 13px;
    }
    .add {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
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
    .ui-alert,
    .ui-progress {
      margin-bottom: 12px;
    }
    .sentinel {
      height: 1px;
    }
    .retry {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin: 12px 0;
    }
    .retry .ui-alert {
      flex: 1;
      margin: 0;
    }
    .retry .ui-btn {
      height: 36px;
      padding: 0 12px;
    }
  `,
  template: `
    @if (errorAt('top'); as key) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">{{ key | transloco }}</p>
    }
    <!-- sempre visibile: dopo un errore al primo caricamento "Oggi" è l'unico modo di riprovare -->
    <div class="toolbar">
      <button
        type="button"
        class="ui-btn ui-btn--secondary"
        data-testid="agenda-today"
        (click)="start()"
      >
        {{ 'calendar.today' | transloco }}
      </button>
      @if (canLoadPrevious()) {
        <button
          type="button"
          class="ui-btn ui-btn--secondary"
          data-testid="previous"
          [disabled]="loading()"
          (click)="loadPrevious()"
        >
          {{ 'calendar.previousDays' | transloco }}
        </button>
      }
    </div>
    @if (errorAt('previous'); as key) {
      <div class="retry">
        <p class="ui-alert ui-alert--error" role="alert" data-testid="error-previous">
          {{ key | transloco }}
        </p>
        <button
          type="button"
          class="ui-btn ui-btn--secondary"
          data-testid="retry-previous"
          (click)="loadPrevious()"
        >
          {{ 'calendar.retry' | transloco }}
        </button>
      </div>
    }
    @if (loaded(); as data) {
      <ol class="days">
        @for (day of days(); track day.date) {
          <li
            class="day"
            data-testid="day"
            [class.today]="day.date === today()"
            [attr.data-date]="day.date"
            [attr.aria-current]="day.date === today() ? 'date' : null"
          >
            <div class="day-header">
              <span data-testid="day-label">{{ labels().get(day.date) }}</span>
              <button
                type="button"
                class="add"
                data-testid="add"
                [attr.aria-label]="'calendar.addWorkout' | transloco"
                (click)="add.emit(day.date)"
              >
                <app-icon name="plus" />
              </button>
            </div>
            @if (day.planned.length || day.unplanned.length) {
              <div class="cards">
                @for (w of day.planned; track w.id) {
                  <app-workout-card
                    [planned]="w"
                    [today]="today()"
                    (click)="
                      open.emit({
                        workout: w,
                        dayActivities: activitiesOf(data, w),
                        timeZone: data.timezone,
                      })
                    "
                  />
                }
                @for (a of day.unplanned; track a.id) {
                  <app-workout-card [activity]="a" [today]="today()" />
                }
              </div>
            } @else {
              <p class="rest" data-testid="rest">{{ 'calendar.rest' | transloco }}</p>
            }
          </li>
        }
      </ol>
      <div #sentinel class="sentinel" data-testid="sentinel"></div>
      @if (errorAt('more'); as key) {
        <div class="retry">
          <p class="ui-alert ui-alert--error" role="alert" data-testid="error-more">
            {{ key | transloco }}
          </p>
          <button
            type="button"
            class="ui-btn ui-btn--secondary"
            data-testid="retry-more"
            (click)="loadMore()"
          >
            {{ 'calendar.retry' | transloco }}
          </button>
        </div>
      }
    }
    @if (loading()) {
      <div
        class="ui-progress"
        role="progressbar"
        data-testid="loading"
        [attr.aria-label]="'calendar.loading' | transloco"
      ></div>
    }
  `,
})
export class CalendarAgendaComponent {
  private readonly api = inject(CalendarApi);
  private readonly transloco = inject(TranslocoService);

  /** Atleta di cui mostrare il calendario; null = utente corrente. */
  readonly athleteId = input<number | null>(null);
  readonly today = input.required<string>();

  /** `timeZone`: fuso dell'atleta del calendario, per l'ora delle attività nel popup. */
  readonly open = output<{
    workout: PlannedWorkout;
    dayActivities: ActivitySummary[];
    timeZone: string | null;
  }>();
  readonly add = output<string>();

  private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');

  /** Dati caricati finora (intervallo contiguo `from`..`to`); null prima del primo caricamento. */
  protected readonly loaded = signal<CalendarData | null>(null);
  protected readonly loading = signal(false);
  /**
   * Errore dell'ultimo caricamento e dove mostrarlo: in cima per il primo caricamento (si riprova con
   * "Oggi"), in cima o in fondo con "Riprova" quando fallisce l'aggiunta di giorni prima o dopo.
   */
  private readonly error = signal<{ key: string; at: ErrorPlace } | null>(null);

  private inflight: Subscription | null = null;

  protected readonly days = computed(() => {
    const data = this.loaded();
    return data ? buildDays(data, data.from, data.to) : [];
  });
  protected readonly canLoadPrevious = computed(() => {
    const data = this.loaded();
    return data !== null && inRange(addDays(data.from, -AGENDA_CHUNK_DAYS));
  });

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** Intestazione di ogni giorno: giorno della settimana, numero e mese (lingua attiva). */
  protected readonly labels = computed(() => {
    const format = new Intl.DateTimeFormat(dateLocale(this.lang()), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    const map = new Map<string, string>();
    for (const { date } of this.days()) {
      const d = parseIsoDate(date);
      if (d) map.set(date, format.format(d));
    }
    return map;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.inflight?.unsubscribe());

    // cambiando atleta (o "oggi") si riparte dall'intervallo iniziale scartando le risposte in corso
    effect(() => {
      this.athleteId();
      this.today();
      untracked(() => this.start());
    });

    // il sentinella in fondo, quando diventa visibile, carica i giorni successivi; ricreato a ogni
    // caricamento, così se resta visibile (schermo alto) si continua finché non si riempie
    effect((onCleanup) => {
      const el = this.sentinel();
      this.loaded();
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) this.loadMore();
      });
      observer.observe(el.nativeElement);
      onCleanup(() => observer.disconnect());
    });
  }

  protected errorAt(place: ErrorPlace): string | null {
    const e = this.error();
    return e !== null && e.at === place ? e.key : null;
  }

  protected activitiesOf(data: CalendarData, workout: PlannedWorkout): ActivitySummary[] {
    return dayActivities(data, workout);
  }

  /** Riparte dall'intervallo iniziale `[oggi, oggi+13]`. */
  protected start(): void {
    const from = this.today();
    this.loaded.set(null);
    this.run(
      this.fetch(from, addDays(from, AGENDA_CHUNK_DAYS - 1)),
      (data) => this.loaded.set(data),
      'top',
    );
  }

  /** Aggiunge in fondo i 14 giorni successivi; ignorato se un caricamento è in corso. */
  loadMore(): void {
    const data = this.loaded();
    if (data === null || this.loading()) return;
    const from = addDays(data.to, 1);
    const to = addDays(data.to, AGENDA_CHUNK_DAYS);
    if (!inRange(to)) return;
    this.run(this.fetch(from, to), (more) => this.loaded.set(mergeCalendars([data, more])), 'more');
  }

  /** Aggiunge in testa i 14 giorni precedenti; ignorato se un caricamento è in corso. */
  loadPrevious(): void {
    const data = this.loaded();
    if (data === null || this.loading()) return;
    const from = addDays(data.from, -AGENDA_CHUNK_DAYS);
    if (!inRange(from)) return;
    this.run(
      this.fetch(from, addDays(data.from, -1)),
      (more) => this.loaded.set(mergeCalendars([more, data])),
      'previous',
    );
  }

  /** Ricarica tutto l'intervallo già caricato (richieste da al più 62 giorni) e sostituisce i dati. */
  reload(): void {
    const data = this.loaded();
    if (data === null) {
      this.start();
      return;
    }
    const requests = chunkRange(data.from, data.to).map((c) => this.fetch(c.from, c.to));
    this.run(forkJoin(requests), (parts) => this.loaded.set(mergeCalendars(parts)), 'top');
  }

  private fetch(from: string, to: string): Observable<CalendarData> {
    return this.api.get(from, to, this.athleteId());
  }

  /** Una sola richiesta attiva: la precedente (di un altro atleta o intervallo) viene annullata. */
  private run<T>(source: Observable<T>, onData: (value: T) => void, place: ErrorPlace): void {
    this.inflight?.unsubscribe();
    this.error.set(null);
    this.loading.set(true);
    this.inflight = source.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: onData,
      error: (err: unknown) => this.error.set({ key: errorKey(err), at: place }),
    });
  }
}
