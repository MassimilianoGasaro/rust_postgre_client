import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivitySummary, CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import { translocoTesting } from '../../testing';
import { CalendarAgendaComponent } from './calendar-agenda.component';
import itJson from '../../../../public/i18n/it.json';

const activity = (over: Partial<ActivitySummary> = {}): ActivitySummary => ({
  id: 1,
  sport: 'running',
  name: 'Corsa libera',
  start_time: '2026-12-04T10:00:00Z',
  local_date: '2026-12-04',
  elapsed_s: 3700,
  moving_s: 3600,
  distance_m: 10000,
  ...over,
});

const planned = (id: number, date: string, over: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
  id,
  athlete_id: 7,
  date,
  sport: 'running',
  name: `Allenamento ${id}`,
  description: null,
  steps: [],
  planned_duration_s: 1800,
  duration_is_manual: false,
  planned_distance_m: 5000,
  distance_is_manual: false,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  activity: null,
  ...over,
});

const calendar = (from: string, to: string, over: Partial<CalendarData> = {}): CalendarData => ({
  athlete_id: 7,
  timezone: 'Europe/Rome',
  from,
  to,
  planned_workouts: [],
  unplanned_activities: [],
  ...over,
});

@Component({
  imports: [CalendarAgendaComponent],
  template: `<app-calendar-agenda
    [athleteId]="athleteId()"
    [today]="today()"
    (open)="opened.push($event)"
    (add)="added.push($event)"
  />`,
})
class Host {
  readonly athleteId = signal<number | null>(null);
  readonly today = signal('2026-12-03');
  readonly opened: unknown[] = [];
  readonly added: string[] = [];
}

async function setup() {
  TestBed.configureTestingModule({
    imports: [translocoTesting()],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const ctrl = TestBed.inject(HttpTestingController);
  const fixture: ComponentFixture<Host> = TestBed.createComponent(Host);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = () => fixture.nativeElement as HTMLElement;
  const agenda = () =>
    fixture.debugElement.query(By.directive(CalendarAgendaComponent))
      .componentInstance as CalendarAgendaComponent;
  return { fixture, host: fixture.componentInstance, ctrl, settle, el, agenda };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

/** Richiesta GET del calendario; con `athlete` si distingue anche l'atleta (null = nessun athlete_id). */
const req = (ctrl: HttpTestingController, from: string, to: string, athlete?: string | null) =>
  ctrl.expectOne(
    (r) =>
      r.url === '/api/calendar' &&
      r.method === 'GET' &&
      r.params.get('from') === from &&
      r.params.get('to') === to &&
      (athlete === undefined || r.params.get('athlete_id') === athlete),
  );

const dayDates = (ctx: Ctx) =>
  Array.from(ctx.el().querySelectorAll('[data-testid="day"]')).map((d) =>
    d.getAttribute('data-date'),
  );

describe('CalendarAgendaComponent', () => {
  it('loads [today, today+13] and shows 14 days, the first marked as today', async () => {
    const ctx = await setup();
    const r = req(ctx.ctrl, '2026-12-03', '2026-12-16');
    expect(r.request.params.has('athlete_id')).toBe(false);
    r.flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    const days = ctx.el().querySelectorAll('[data-testid="day"]');
    expect(days.length).toBe(14);
    expect(days[0].classList.contains('today')).toBe(true);
    expect(days[0].getAttribute('data-date')).toBe('2026-12-03');
    expect(ctx.el().querySelectorAll('[data-testid="day"].today').length).toBe(1);
  });

  it('shows "Riposo" for a day without anything and cards for the others', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(
      calendar('2026-12-03', '2026-12-16', {
        planned_workouts: [planned(1, '2026-12-03')],
        unplanned_activities: [activity({ id: 5, local_date: '2026-12-04' })],
      }),
    );
    await ctx.settle();
    const day = (date: string) =>
      ctx.el().querySelector(`[data-testid="day"][data-date="${date}"]`)!;
    expect(day('2026-12-03').querySelectorAll('[data-testid="workout-card"]').length).toBe(1);
    expect(day('2026-12-03').querySelector('[data-testid="rest"]')).toBeNull();
    expect(day('2026-12-04').querySelectorAll('[data-testid="workout-card"]').length).toBe(1);
    const rest = day('2026-12-05').querySelector('[data-testid="rest"]')!;
    expect(rest.textContent!.trim()).toBe(itJson.calendar.rest);
  });

  it('loadMore() fetches the next 14 days and appends them', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    ctx.agenda().loadMore();
    req(ctx.ctrl, '2026-12-17', '2026-12-30').flush(
      calendar('2026-12-17', '2026-12-30', { planned_workouts: [planned(2, '2026-12-20')] }),
    );
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(28);
    expect(dayDates(ctx)[14]).toBe('2026-12-17');
    expect(
      ctx
        .el()
        .querySelectorAll(
          '[data-testid="day"][data-date="2026-12-20"] [data-testid="workout-card"]',
        ).length,
    ).toBe(1);
  });

  it('loadPrevious() fetches the 14 days before and prepends them', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    ctx.agenda().loadPrevious();
    req(ctx.ctrl, '2026-11-19', '2026-12-02').flush(calendar('2026-11-19', '2026-12-02'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(28);
    expect(dayDates(ctx)[0]).toBe('2026-11-19');
    expect(dayDates(ctx)[14]).toBe('2026-12-03');
  });

  it('the "previous days" button loads the previous days', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    ctx.el().querySelector<HTMLButtonElement>('[data-testid="previous"]')!.click();
    req(ctx.ctrl, '2026-11-19', '2026-12-02').flush(calendar('2026-11-19', '2026-12-02'));
  });

  it('while a load is in flight further loadMore() calls are ignored', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    ctx.agenda().loadMore();
    ctx.agenda().loadMore();
    const r = req(ctx.ctrl, '2026-12-17', '2026-12-30');
    r.flush(calendar('2026-12-17', '2026-12-30'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(28);
  });

  it('reload() after two loadMore() refetches the whole range in one request', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    ctx.agenda().loadMore();
    req(ctx.ctrl, '2026-12-17', '2026-12-30').flush(calendar('2026-12-17', '2026-12-30'));
    await ctx.settle();
    ctx.agenda().loadMore();
    req(ctx.ctrl, '2026-12-31', '2027-01-13').flush(calendar('2026-12-31', '2027-01-13'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(42);

    ctx.agenda().reload();
    req(ctx.ctrl, '2026-12-03', '2027-01-13').flush(
      calendar('2026-12-03', '2027-01-13', { planned_workouts: [planned(9, '2027-01-01')] }),
    );
    await ctx.settle();
    ctx.ctrl.expectNone((r) => r.url === '/api/calendar');
    expect(dayDates(ctx).length).toBe(42);
    expect(
      ctx
        .el()
        .querySelectorAll(
          '[data-testid="day"][data-date="2027-01-01"] [data-testid="workout-card"]',
        ).length,
    ).toBe(1);
  });

  it('reload() splits a range longer than 62 days into chunks and merges them', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    for (let i = 1; i <= 4; i++) {
      ctx.agenda().loadMore();
      const from = new Date(2026, 11, 3 + 14 * i);
      const to = new Date(2026, 11, 3 + 14 * i + 13);
      const iso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      req(ctx.ctrl, iso(from), iso(to)).flush(calendar(iso(from), iso(to)));
      await ctx.settle();
    }
    expect(dayDates(ctx).length).toBe(70); // 2026-12-03 .. 2027-02-10

    ctx.agenda().reload();
    const first = req(ctx.ctrl, '2026-12-03', '2027-02-02'); // 62 days
    const second = req(ctx.ctrl, '2027-02-03', '2027-02-10');
    first.flush(
      calendar('2026-12-03', '2027-02-02', { planned_workouts: [planned(1, '2026-12-10')] }),
    );
    second.flush(
      calendar('2027-02-03', '2027-02-10', { planned_workouts: [planned(2, '2027-02-05')] }),
    );
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(70);
    expect(ctx.el().querySelectorAll('[data-testid="workout-card"]').length).toBe(2);
  });

  it('"Oggi" goes back to the initial range', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    ctx.agenda().loadMore();
    req(ctx.ctrl, '2026-12-17', '2026-12-30').flush(calendar('2026-12-17', '2026-12-30'));
    await ctx.settle();

    ctx.el().querySelector<HTMLButtonElement>('[data-testid="agenda-today"]')!.click();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(14);
  });

  it('a change of athlete restarts from the initial range and discards the old response', async () => {
    const ctx = await setup();
    const initial = req(ctx.ctrl, '2026-12-03', '2026-12-16', null);
    ctx.host.athleteId.set(7);
    await ctx.settle();
    expect(initial.cancelled).toBe(true);
    const old = req(ctx.ctrl, '2026-12-03', '2026-12-16', '7');
    expect(old.request.params.get('athlete_id')).toBe('7');

    ctx.host.athleteId.set(8);
    await ctx.settle();
    expect(old.cancelled).toBe(true);
    const fresh = req(ctx.ctrl, '2026-12-03', '2026-12-16', '8');
    expect(fresh.request.params.get('athlete_id')).toBe('8');
    fresh.flush(
      calendar('2026-12-03', '2026-12-16', {
        athlete_id: 8,
        planned_workouts: [planned(2, '2026-12-03', { name: 'Di 8' })],
      }),
    );
    await ctx.settle();
    expect(ctx.el().textContent).toContain('Di 8');
  });

  it('a loadMore() of the old athlete is cancelled when the athlete changes', async () => {
    const ctx = await setup();
    ctx.host.athleteId.set(7);
    await ctx.settle();
    req(ctx.ctrl, '2026-12-03', '2026-12-16', '7').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    ctx.agenda().loadMore();
    const more = req(ctx.ctrl, '2026-12-17', '2026-12-30', '7');

    ctx.host.athleteId.set(8);
    await ctx.settle();
    expect(more.cancelled).toBe(true);
    req(ctx.ctrl, '2026-12-03', '2026-12-16', '8').flush(
      calendar('2026-12-03', '2026-12-16', { athlete_id: 8 }),
    );
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(14);
  });

  it('shows the translated error of a failed load', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(
      { error: 'x', code: 'INTERNAL', status: 500 },
      { status: 500, statusText: 'Err' },
    );
    await ctx.settle();
    const alert = ctx.el().querySelector('.ui-alert[data-testid="error"]')!;
    expect(alert.textContent).toContain(itJson.errors.INTERNAL);
  });

  it('after a failed first load "Oggi" is still there and retries the initial range', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(
      { error: 'x', code: 'INTERNAL', status: 500 },
      { status: 500, statusText: 'Err' },
    );
    await ctx.settle();
    expect(ctx.el().querySelector('.ui-alert[data-testid="error"]')).not.toBeNull();
    expect(dayDates(ctx).length).toBe(0);

    ctx.el().querySelector<HTMLButtonElement>('[data-testid="agenda-today"]')!.click();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(14);
    expect(ctx.el().querySelector('[data-testid="error"]')).toBeNull();
  });

  it('a failed loadMore() shows the error with "Riprova" at the bottom and retries the same range', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    ctx.agenda().loadMore();
    req(ctx.ctrl, '2026-12-17', '2026-12-30').flush(
      { error: 'x', code: 'INTERNAL', status: 500 },
      { status: 500, statusText: 'Err' },
    );
    await ctx.settle();
    // i giorni già caricati restano, l'errore è in fondo (dopo il sentinella) e non in cima
    expect(dayDates(ctx).length).toBe(14);
    expect(ctx.el().querySelector('[data-testid="error"]')).toBeNull();
    const bottom = ctx.el().querySelector('[data-testid="error-more"]')!;
    expect(bottom.textContent).toContain(itJson.errors.INTERNAL);
    const sentinel = ctx.el().querySelector('[data-testid="sentinel"]')!;
    expect(
      sentinel.compareDocumentPosition(bottom) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const retry = ctx.el().querySelector<HTMLButtonElement>('[data-testid="retry-more"]')!;
    expect(retry.textContent).toContain(itJson.calendar.retry);

    retry.click();
    req(ctx.ctrl, '2026-12-17', '2026-12-30').flush(
      calendar('2026-12-17', '2026-12-30', { planned_workouts: [planned(2, '2026-12-20')] }),
    );
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(28);
    expect(dayDates(ctx)[14]).toBe('2026-12-17');
    expect(ctx.el().querySelector('[data-testid="error-more"]')).toBeNull();
    expect(ctx.el().querySelector('[data-testid="retry-more"]')).toBeNull();
  });

  it('a failed loadPrevious() shows the error with "Riprova" at the top and retries the same range', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(calendar('2026-12-03', '2026-12-16'));
    await ctx.settle();

    ctx.agenda().loadPrevious();
    req(ctx.ctrl, '2026-11-19', '2026-12-02').flush(
      { error: 'x', code: 'INTERNAL', status: 500 },
      { status: 500, statusText: 'Err' },
    );
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(14);
    expect(ctx.el().querySelector('[data-testid="error"]')).toBeNull();
    expect(ctx.el().querySelector('[data-testid="error-more"]')).toBeNull();
    const top = ctx.el().querySelector('[data-testid="error-previous"]')!;
    expect(top.textContent).toContain(itJson.errors.INTERNAL);
    const firstDay = ctx.el().querySelector('[data-testid="day"]')!;
    expect(firstDay.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();

    ctx.el().querySelector<HTMLButtonElement>('[data-testid="retry-previous"]')!.click();
    req(ctx.ctrl, '2026-11-19', '2026-12-02').flush(calendar('2026-11-19', '2026-12-02'));
    await ctx.settle();
    expect(dayDates(ctx).length).toBe(28);
    expect(dayDates(ctx)[0]).toBe('2026-11-19');
    expect(ctx.el().querySelector('[data-testid="error-previous"]')).toBeNull();
  });

  it('emits open with the workout and the activities of its day, and add with the date', async () => {
    const ctx = await setup();
    const opened = planned(1, '2026-12-04', {
      activity: activity({ id: 10, local_date: '2026-12-04' }),
    });
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(
      calendar('2026-12-03', '2026-12-16', {
        planned_workouts: [
          opened,
          planned(2, '2026-12-04', { activity: activity({ id: 12, local_date: '2026-12-04' }) }),
        ],
        unplanned_activities: [activity({ id: 11, local_date: '2026-12-04' })],
      }),
    );
    await ctx.settle();

    ctx
      .el()
      .querySelector<HTMLElement>('[data-testid="day"][data-date="2026-12-04"] app-workout-card')!
      .click();
    expect(ctx.host.opened.length).toBe(1);
    const event = ctx.host.opened[0] as {
      workout: PlannedWorkout;
      dayActivities: ActivitySummary[];
      timeZone: string | null;
    };
    expect(event.workout.id).toBe(1);
    expect(event.dayActivities.map((a) => a.id).sort()).toEqual([11, 12]);
    // l'ora delle attività va mostrata nel fuso dell'atleta del calendario
    expect(event.timeZone).toBe('Europe/Rome');

    ctx
      .el()
      .querySelector<HTMLButtonElement>(
        '[data-testid="day"][data-date="2026-12-05"] [data-testid="add"]',
      )!
      .click();
    expect(ctx.host.added).toEqual(['2026-12-05']);
  });

  it('has no drag and drop', async () => {
    const ctx = await setup();
    req(ctx.ctrl, '2026-12-03', '2026-12-16').flush(
      calendar('2026-12-03', '2026-12-16', { planned_workouts: [planned(1, '2026-12-03')] }),
    );
    await ctx.settle();
    expect(ctx.el().querySelector('.cdk-drag, [cdkdrag], [cdkDrag]')).toBeNull();
  });
});
