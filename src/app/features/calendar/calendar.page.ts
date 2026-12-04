import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { EMPTY, catchError, map, of, switchMap } from 'rxjs';
import { CalendarApi } from '../../core/api/calendar-api';
import { CoachLinkApi } from '../../core/api/coach-link-api';
import { errorKey } from '../../core/api/errors';
import { LinkedAthlete } from '../../core/api/models';
import { PlannedWorkoutApi } from '../../core/api/planned-workout-api';
import { CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import { AuthService } from '../../core/auth/auth.service';
import { dateLocale } from '../../core/format/date-locale';
import { DistanceKmPipe, DurationPipe } from '../../core/format/format.pipes';
import { inBounds, parseIsoDate, toIsoDate } from '../../core/time/dates';
import { TODAY } from '../../core/time/today';
import { IconComponent } from '../../shared/icon.component';
import { WorkoutDialogComponent } from '../workouts/workout-dialog.component';
import {
  addDays,
  buildDays,
  dayActivities,
  moveWorkout,
  weekStart,
  weekTotals,
} from './calendar-model';
import { CalendarAgendaComponent } from './calendar-agenda.component';
import { CalendarWeekComponent } from './calendar-week.component';

/** Una richiesta del calendario: atleta (null = utente corrente), lunedì e contatore di ricarica. */
interface CalendarRequest {
  athleteId: number | null;
  from: string;
  reload: number;
}

/** Dati caricati, etichettati con la vista (atleta + settimana) a cui appartengono. */
interface Loaded {
  key: string;
  data: CalendarData;
}

const viewKey = (r: CalendarRequest) => `${r.athleteId ?? 'me'}|${r.from}`;

/** Id positivo dal query param `athlete`; null se assente o non valido. */
function parseAthleteId(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const inRange = (iso: string) => {
  const date = parseIsoDate(iso);
  return date !== null && inBounds(date);
};

/**
 * Pagina /calendar: settimana degli allenamenti dell'utente o, per il coach, dell'atleta scelto
 * (query param `?athlete=<id>`). Crea, modifica e sposta gli allenamenti pianificati.
 */
@Component({
  selector: 'app-calendar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    DurationPipe,
    DistanceKmPipe,
    IconComponent,
    CalendarWeekComponent,
    CalendarAgendaComponent,
    WorkoutDialogComponent,
  ],
  host: { class: 'ui-page' },
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
      margin-bottom: 12px;
    }
    header .ui-h1 {
      margin: 0;
    }
    .week-nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .week-nav .ui-btn {
      height: 36px;
      padding: 0 12px;
    }
    .range {
      min-width: 150px;
      text-align: center;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .totals {
      margin: 0 0 12px;
      color: var(--ui-text-muted);
      font-size: 13.5px;
    }
    .totals strong {
      color: var(--ui-text);
      font-weight: 600;
    }
    .ui-alert,
    .ui-progress,
    .ui-empty {
      margin-bottom: 12px;
    }
  `,
  template: `
    <header>
      <h1 class="ui-h1">{{ 'calendar.title' | transloco }}</h1>
      @if (isCoach() && athletes()?.length) {
        <span class="ui-select">
          <select
            data-testid="athlete-select"
            [attr.aria-label]="'calendar.athlete' | transloco"
            (change)="selectAthlete($any($event.target).value)"
          >
            @if (!selectedIsListed()) {
              <option value="" selected disabled>{{ 'calendar.chooseAthlete' | transloco }}</option>
            }
            @for (a of athletes(); track a.id) {
              <option [value]="a.id" [selected]="a.id === athleteId()">{{ a.username }}</option>
            }
          </select>
        </span>
      }
      @if (request()) {
        <div class="week-nav">
          <button
            type="button"
            class="ui-btn ui-btn--secondary"
            data-testid="prev-week"
            [attr.aria-label]="'calendar.prevWeek' | transloco"
            [disabled]="!canPrev()"
            (click)="shiftWeek(-7)"
          >
            <app-icon name="chevron-left" />
          </button>
          <span class="range" data-testid="week-range">{{ weekLabel() }}</span>
          <button
            type="button"
            class="ui-btn ui-btn--secondary"
            data-testid="next-week"
            [attr.aria-label]="'calendar.nextWeek' | transloco"
            [disabled]="!canNext()"
            (click)="shiftWeek(7)"
          >
            <app-icon name="chevron-right" />
          </button>
          <button
            type="button"
            class="ui-btn ui-btn--secondary"
            data-testid="today"
            (click)="goToday()"
          >
            {{ 'calendar.today' | transloco }}
          </button>
        </div>
      }
    </header>

    @if (athletesError(); as key) {
      <p class="ui-alert ui-alert--error" role="alert" data-testid="error">{{ key | transloco }}</p>
    } @else if (isCoach() && athletes()?.length === 0) {
      <p class="ui-empty" data-testid="no-athletes">
        {{ 'calendar.noAthletes' | transloco }}
        <a class="ui-link" routerLink="/coach/athletes" data-testid="athletes-link">{{
          'calendar.goToAthletes' | transloco
        }}</a>
      </p>
    } @else {
      @if (errorMessage(); as key) {
        <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
          {{ key | transloco }}
        </p>
      }
      @if (compact()) {
        @if (viewReady()) {
          <app-calendar-agenda
            [athleteId]="athleteId()"
            [today]="todayIso()"
            (open)="
              dialog().openPlanned(
                $event.workout,
                $event.dayActivities,
                athleteId(),
                $event.timeZone
              )
            "
            (add)="dialog().openNewPlanned($event, athleteId())"
          />
        }
      } @else if (shown()) {
        <p class="totals" data-testid="week-totals">
          {{ 'calendar.weekPlanned' | transloco }}
          <strong>{{ totals().plannedDuration_s | duration }}</strong> ·
          <strong>{{ totals().plannedDistance_m | distanceKm }}</strong>
          — {{ 'calendar.weekDone' | transloco }}
          <strong>{{ totals().doneDuration_s | duration }}</strong> ·
          <strong>{{ totals().doneDistance_m | distanceKm }}</strong>
        </p>
        <app-calendar-week
          [days]="days()"
          [today]="todayIso()"
          (open)="openWorkout($event)"
          (add)="dialog().openNewPlanned($event, athleteId())"
          (move)="onMove($event)"
        />
      } @else if (request() && !loadError()) {
        <div
          class="ui-progress"
          role="progressbar"
          data-testid="loading"
          [attr.aria-label]="'calendar.loading' | transloco"
        ></div>
      }
    }

    <app-workout-dialog (changed)="onChanged()" />
  `,
})
export class CalendarPage {
  private readonly calendarApi = inject(CalendarApi);
  private readonly plannedApi = inject(PlannedWorkoutApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly today = inject(TODAY);
  private readonly transloco = inject(TranslocoService);
  private readonly auth = inject(AuthService);

  protected readonly dialog = viewChild.required(WorkoutDialogComponent);
  private readonly agenda = viewChild(CalendarAgendaComponent);

  /** Sotto gli 800px: elenco da oggi in avanti al posto della settimana. */
  protected readonly compact = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 800px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  protected readonly isCoach = computed(() => this.auth.role() === 'coach');

  // --- atleta (solo coach) ---

  private readonly athleteParam = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('athlete'))),
    { requireSync: true },
  );
  protected readonly athletes = signal<LinkedAthlete[] | null>(null);
  protected readonly athletesError = signal<string | null>(null);

  /** Atleta mostrato: null per l'atleta (calendario proprio) o se il param manca o non è valido. */
  protected readonly athleteId = computed(() =>
    this.isCoach() ? parseAthleteId(this.athleteParam()) : null,
  );
  protected readonly selectedIsListed = computed(() =>
    (this.athletes() ?? []).some((a) => a.id === this.athleteId()),
  );
  private readonly paramError = computed(() =>
    this.isCoach() && this.athleteParam() !== null && this.athleteId() === null
      ? 'calendar.invalidAthlete'
      : null,
  );

  // --- settimana ---

  protected readonly todayIso = signal(toIsoDate(this.today()));
  protected readonly weekFrom = signal(weekStart(this.todayIso()));
  protected readonly canPrev = computed(() => inRange(addDays(this.weekFrom(), -7)));
  protected readonly canNext = computed(() => inRange(addDays(this.weekFrom(), 13)));

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly weekLabel = computed(() => {
    const from = parseIsoDate(this.weekFrom())!;
    const to = parseIsoDate(addDays(this.weekFrom(), 6))!;
    return new Intl.DateTimeFormat(dateLocale(this.lang()), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).formatRange(from, to);
  });

  // --- dati ---

  private readonly reloads = signal(0);

  /** Vero se si può caricare un calendario: sempre per l'atleta, per il coach con un atleta valido scelto fra i suoi. */
  protected readonly viewReady = computed(
    () => !this.isCoach() || (this.athleteId() !== null && !!this.athletes()?.length),
  );

  /** Settimana da caricare; null se non c'è vista pronta o se la vista telefono carica da sé i dati. */
  protected readonly request = computed<CalendarRequest | null>(() => {
    if (this.compact() || !this.viewReady()) return null;
    return { athleteId: this.athleteId(), from: this.weekFrom(), reload: this.reloads() };
  });

  private readonly loaded = signal<Loaded | null>(null);
  protected readonly loadError = signal<string | null>(null);
  private readonly moveError = signal<string | null>(null);
  protected readonly errorMessage = computed(
    () => this.paramError() ?? this.loadError() ?? this.moveError(),
  );

  /** Dati della vista corrente: mai quelli di un altro atleta o di un'altra settimana. */
  protected readonly shown = computed(() => {
    const req = this.request();
    const loaded = this.loaded();
    return req && loaded && loaded.key === viewKey(req) ? loaded.data : null;
  });
  protected readonly days = computed(() =>
    buildDays(this.shown(), this.weekFrom(), addDays(this.weekFrom(), 6)),
  );
  protected readonly totals = computed(() => weekTotals(this.days()));

  constructor() {
    if (this.isCoach()) {
      inject(CoachLinkApi)
        .athletes()
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (list) => this.athletes.set(list),
          error: (err: unknown) => this.athletesError.set(errorKey(err)),
        });
    }

    // coach senza ?athlete: si sceglie il primo atleta dell'elenco
    effect(() => {
      const list = this.athletes();
      if (!this.isCoach() || !list?.length || this.athleteParam() !== null) return;
      untracked(() => this.navigateToAthlete(list[0].id, true));
    });

    // una sola richiesta attiva: cambiando atleta o settimana la risposta precedente si scarta
    let lastKey: string | null = null;
    toObservable(this.request)
      .pipe(
        switchMap((req) => {
          this.loadError.set(null);
          const key = req ? viewKey(req) : null;
          if (key !== lastKey) this.moveError.set(null);
          lastKey = key;
          if (req === null || key === null) return EMPTY;
          return this.calendarApi.get(req.from, addDays(req.from, 6), req.athleteId).pipe(
            map((data) => ({ key, data, error: null })),
            catchError((err: unknown) => of({ key, data: null, error: errorKey(err) })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ key, data, error }) => {
        if (data) this.loaded.set({ key, data });
        else this.loadError.set(error);
      });
  }

  /** Il popup ha cambiato dati sul server: si ricarica la vista in uso. */
  protected onChanged(): void {
    if (this.compact()) this.agenda()?.reload();
    else this.reload();
  }

  protected reload(): void {
    this.reloads.update((n) => n + 1);
  }

  protected shiftWeek(days: number): void {
    this.weekFrom.set(addDays(this.weekFrom(), days));
  }

  protected goToday(): void {
    this.todayIso.set(toIsoDate(this.today()));
    this.weekFrom.set(weekStart(this.todayIso()));
  }

  protected selectAthlete(value: string): void {
    const id = parseAthleteId(value);
    if (id !== null) this.navigateToAthlete(id, false);
  }

  private navigateToAthlete(id: number, replaceUrl: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { athlete: id },
      replaceUrl,
    });
  }

  /** Popup di modifica; "Cambia attività" propone le attività dello stesso giorno non collegate a questo. */
  protected openWorkout(workout: PlannedWorkout): void {
    const data = this.shown();
    this.dialog().openPlanned(
      workout,
      dayActivities(data, workout),
      this.athleteId(),
      data?.timezone ?? null,
    );
  }

  /** Spostamento ottimistico: la card cambia giorno subito; se il server rifiuta torna al suo posto. */
  protected onMove({ workout, date }: { workout: PlannedWorkout; date: string }): void {
    const snapshot = this.loaded();
    if (snapshot === null) return;
    const optimistic: Loaded = {
      key: snapshot.key,
      data: moveWorkout(snapshot.data, workout.id, date),
    };
    this.loaded.set(optimistic);
    this.moveError.set(null);
    this.plannedApi
      .move(workout.id, date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // l'abbinamento automatico può collegare o scollegare attività: si ricarica la settimana
        next: () => this.reload(),
        error: (err: unknown) => {
          // si rimette al suo posto solo questo allenamento (con l'eventuale attività collegata),
          // senza toccare altri spostamenti in corso né i dati di un'altra vista
          const current = this.loaded();
          if (current !== null && current.key === snapshot.key) {
            this.loaded.set({
              key: current.key,
              data: {
                ...current.data,
                planned_workouts: current.data.planned_workouts.map((w) =>
                  w.id === workout.id ? workout : w,
                ),
              },
            });
          }
          this.moveError.set(errorKey(err));
          // si riallinea comunque la settimana con il server
          this.reload();
        },
      });
  }
}
