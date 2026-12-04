import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { CalendarPage } from './calendar.page';
import { CalendarAgendaComponent } from './calendar-agenda.component';
import { CalendarWeekComponent } from './calendar-week.component';
import { AuthService } from '../../core/auth/auth.service';
import { LinkedAthlete, Role } from '../../core/api/models';
import { ActivitySummary, CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import { TODAY } from '../../core/time/today';
import { WorkoutDialogComponent } from '../workouts/workout-dialog.component';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';

const activity = (over: Partial<ActivitySummary> = {}): ActivitySummary => ({
  id: 1,
  sport: 'running',
  name: 'Corsa libera',
  start_time: '2026-12-02T10:00:00Z',
  local_date: '2026-12-02',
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

const calendar = (over: Partial<CalendarData> = {}): CalendarData => ({
  athlete_id: 7,
  timezone: 'Europe/Rome',
  from: '2026-11-30',
  to: '2026-12-06',
  planned_workouts: [],
  unplanned_activities: [],
  ...over,
});

const athlete = (id: number, username: string): LinkedAthlete => ({
  id,
  username,
  linked_since: '2026-10-15T08:00:00Z',
});

const httpErr = (code: string, status: number) => ({
  body: { error: 'x', code, status },
  opts: { status, statusText: 'Err' },
});

async function setup(role: Role, url = '/calendar', compact = false) {
  const observe = vi.fn((query: string) =>
    of({ matches: compact, breakpoints: { [query]: compact } }),
  );
  TestBed.configureTestingModule({
    imports: [translocoTesting()],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([{ path: 'calendar', component: CalendarPage }]),
      { provide: TODAY, useValue: () => new Date(2026, 11, 3, 23, 30) },
      { provide: AuthService, useValue: { role: signal(role) } },
      { provide: BreakpointObserver, useValue: { observe, isMatched: () => compact } },
    ],
  });
  const ctrl = TestBed.inject(HttpTestingController);
  const harness = await RouterTestingHarness.create();
  const settle = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  await harness.navigateByUrl(url);
  await settle();
  const el = () => harness.routeNativeElement as HTMLElement;
  return { harness, ctrl, settle, el, observe };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

const calendarReq = (ctrl: HttpTestingController) =>
  ctrl.expectOne((r) => r.url === '/api/calendar' && r.method === 'GET');

const click = (ctx: Ctx, testid: string) =>
  ctx.el().querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();

const cardsOn = (ctx: Ctx, date: string) =>
  Array.from(
    ctx.el().querySelectorAll(`[data-testid="day"][data-date="${date}"] [data-testid="name"]`),
  ).map((n) => n.textContent!.trim());

const week = (ctx: Ctx) =>
  ctx.harness.fixture.debugElement.query(By.directive(CalendarWeekComponent))
    .componentInstance as CalendarWeekComponent;

describe('CalendarPage', () => {
  describe('phone view', () => {
    const agenda = (ctx: Ctx) =>
      ctx.harness.fixture.debugElement.query(By.directive(CalendarAgendaComponent))
        .componentInstance as CalendarAgendaComponent;
    const agendaReq = (ctx: Ctx, from: string, to: string) =>
      ctx.ctrl.expectOne(
        (r) =>
          r.url === '/api/calendar' && r.params.get('from') === from && r.params.get('to') === to,
      );

    it('observes (max-width: 800px)', async () => {
      const ctx = await setup('athlete', '/calendar', true);
      expect(ctx.observe).toHaveBeenCalledWith('(max-width: 800px)');
      agendaReq(ctx, '2026-12-03', '2026-12-16').flush(
        calendar({ from: '2026-12-03', to: '2026-12-16' }),
      );
    });

    it('shows the agenda instead of the week bar and the week, with a single request', async () => {
      const ctx = await setup('athlete', '/calendar', true);
      const r = agendaReq(ctx, '2026-12-03', '2026-12-16');
      r.flush(calendar({ from: '2026-12-03', to: '2026-12-16' }));
      await ctx.settle();
      ctx.ctrl.expectNone((q) => q.url === '/api/calendar');
      expect(ctx.el().querySelector('app-calendar-agenda')).not.toBeNull();
      expect(ctx.el().querySelector('app-calendar-week')).toBeNull();
      expect(ctx.el().querySelector('[data-testid="week-range"]')).toBeNull();
      expect(ctx.el().querySelector('[data-testid="week-totals"]')).toBeNull();
      expect(ctx.el().querySelectorAll('[data-testid="day"]').length).toBe(14);
    });

    it('wide screens keep the week view and no agenda', async () => {
      const ctx = await setup('athlete');
      calendarReq(ctx.ctrl).flush(calendar());
      await ctx.settle();
      expect(ctx.el().querySelector('app-calendar-agenda')).toBeNull();
      expect(ctx.el().querySelector('app-calendar-week')).not.toBeNull();
    });

    it('keeps the athlete selector for the coach and loads that athlete in the agenda', async () => {
      const ctx = await setup('coach', '/calendar?athlete=7', true);
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(7, 'mario'), athlete(8, 'luca')]);
      await ctx.settle();
      const r = agendaReq(ctx, '2026-12-03', '2026-12-16');
      expect(r.request.params.get('athlete_id')).toBe('7');
      r.flush(calendar({ from: '2026-12-03', to: '2026-12-16' }));
      await ctx.settle();
      expect(ctx.el().querySelector('[data-testid="athlete-select"]')).not.toBeNull();
      expect(ctx.el().querySelector('app-calendar-agenda')).not.toBeNull();
    });

    it('coach without athletes sees the empty state and no agenda', async () => {
      const ctx = await setup('coach', '/calendar', true);
      ctx.ctrl.expectOne('/api/athletes').flush([]);
      await ctx.settle();
      expect(ctx.el().textContent).toContain(itJson.calendar.noAthletes);
      expect(ctx.el().querySelector('app-calendar-agenda')).toBeNull();
      ctx.ctrl.expectNone((q) => q.url === '/api/calendar');
    });

    it('opening a workout from the agenda opens the dialog with the day activities', async () => {
      const ctx = await setup('athlete', '/calendar', true);
      agendaReq(ctx, '2026-12-03', '2026-12-16').flush(
        calendar({ from: '2026-12-03', to: '2026-12-16' }),
      );
      await ctx.settle();
      const dialog = ctx.harness.fixture.debugElement.query(By.directive(WorkoutDialogComponent))
        .componentInstance as WorkoutDialogComponent;
      const open = vi.spyOn(dialog, 'openPlanned').mockImplementation(() => undefined);
      const newPlanned = vi.spyOn(dialog, 'openNewPlanned').mockImplementation(() => undefined);
      const workout = planned(1, '2026-12-04');
      const acts = [activity({ id: 11, local_date: '2026-12-04' })];
      agenda(ctx).open.emit({ workout, dayActivities: acts, timeZone: 'America/New_York' });
      expect(open).toHaveBeenCalledWith(workout, acts, null, 'America/New_York');
      agenda(ctx).add.emit('2026-12-05');
      expect(newPlanned).toHaveBeenCalledWith('2026-12-05', null);
    });

    it('when the dialog changes something the agenda reloads its whole range', async () => {
      const ctx = await setup('athlete', '/calendar', true);
      agendaReq(ctx, '2026-12-03', '2026-12-16').flush(
        calendar({ from: '2026-12-03', to: '2026-12-16' }),
      );
      await ctx.settle();
      agenda(ctx).loadMore();
      agendaReq(ctx, '2026-12-17', '2026-12-30').flush(
        calendar({ from: '2026-12-17', to: '2026-12-30' }),
      );
      await ctx.settle();

      const dialog = ctx.harness.fixture.debugElement.query(By.directive(WorkoutDialogComponent))
        .componentInstance as WorkoutDialogComponent;
      dialog.changed.emit();
      await ctx.settle();
      agendaReq(ctx, '2026-12-03', '2026-12-30').flush(
        calendar({
          from: '2026-12-03',
          to: '2026-12-30',
          planned_workouts: [planned(1, '2026-12-04')],
        }),
      );
      await ctx.settle();
      ctx.ctrl.expectNone((q) => q.url === '/api/calendar');
      expect(ctx.el().querySelectorAll('[data-testid="day"]').length).toBe(28);
      expect(ctx.el().querySelectorAll('[data-testid="workout-card"]').length).toBe(1);
    });
  });

  describe('athlete', () => {
    it('loads the current week without athlete_id and shows no athlete selector', async () => {
      const ctx = await setup('athlete');
      const req = calendarReq(ctx.ctrl);
      expect(req.request.params.get('from')).toBe('2026-11-30');
      expect(req.request.params.get('to')).toBe('2026-12-06');
      expect(req.request.params.has('athlete_id')).toBe(false);
      ctx.ctrl.expectNone('/api/athletes');
      req.flush(calendar());
      await ctx.settle();
      expect(ctx.el().querySelector('[data-testid="athlete-select"]')).toBeNull();
      expect(ctx.el().querySelectorAll('[data-testid="day"]').length).toBe(7);
    });

    it('› loads the next week and "Oggi" goes back to the current one', async () => {
      const ctx = await setup('athlete');
      calendarReq(ctx.ctrl).flush(calendar());
      await ctx.settle();

      click(ctx, 'next-week');
      await ctx.settle();
      const next = calendarReq(ctx.ctrl);
      expect(next.request.params.get('from')).toBe('2026-12-07');
      expect(next.request.params.get('to')).toBe('2026-12-13');
      next.flush(calendar({ from: '2026-12-07', to: '2026-12-13' }));
      await ctx.settle();

      click(ctx, 'today');
      await ctx.settle();
      const back = calendarReq(ctx.ctrl);
      expect(back.request.params.get('from')).toBe('2026-11-30');
      expect(back.request.params.get('to')).toBe('2026-12-06');
      back.flush(calendar());
    });

    it('‹ loads the previous week', async () => {
      const ctx = await setup('athlete');
      calendarReq(ctx.ctrl).flush(calendar());
      await ctx.settle();
      click(ctx, 'prev-week');
      await ctx.settle();
      const prev = calendarReq(ctx.ctrl);
      expect(prev.request.params.get('from')).toBe('2026-11-23');
      expect(prev.request.params.get('to')).toBe('2026-11-29');
      prev.flush(calendar());
    });

    it('shows the localized week range and the totals of the loaded week', async () => {
      const ctx = await setup('athlete');
      calendarReq(ctx.ctrl).flush(
        calendar({
          planned_workouts: [
            planned(1, '2026-11-30', { planned_duration_s: 3600, planned_distance_m: 10000 }),
            planned(2, '2026-12-01', {
              planned_duration_s: 1800,
              planned_distance_m: 5000,
              activity: activity({ id: 10, moving_s: 1500, distance_m: 4000 }),
            }),
          ],
          unplanned_activities: [activity({ id: 11, moving_s: 600, distance_m: 2000 })],
        }),
      );
      await ctx.settle();
      const range = ctx.el().querySelector('[data-testid="week-range"]')!.textContent!;
      expect(range).toContain('30');
      expect(range).toContain('6');
      expect(range).toContain('2026');
      const totals = ctx.el().querySelector('[data-testid="week-totals"]')!.textContent!;
      // previsto 1:30 · 15,0 km — svolto 35:00 · 6,0 km
      expect(totals).toContain('1:30');
      expect(totals).toContain('15,0 km');
      expect(totals).toContain('35:00');
      expect(totals).toContain('6,0 km');
    });

    it('opening a workout passes the day activities except the one linked to it', async () => {
      const ctx = await setup('athlete');
      const linked = activity({ id: 10, local_date: '2026-12-01' });
      const other = activity({ id: 12, local_date: '2026-12-01' });
      const free = activity({ id: 11, local_date: '2026-12-01' });
      const elsewhere = activity({ id: 13, local_date: '2026-12-02' });
      const opened = planned(1, '2026-12-01', { activity: linked });
      calendarReq(ctx.ctrl).flush(
        calendar({
          planned_workouts: [opened, planned(2, '2026-12-01', { activity: other })],
          unplanned_activities: [free, elsewhere],
          timezone: 'America/New_York',
        }),
      );
      await ctx.settle();
      const dialog = ctx.harness.fixture.debugElement.query(By.directive(WorkoutDialogComponent))
        .componentInstance as WorkoutDialogComponent;
      const spy = vi.spyOn(dialog, 'openPlanned').mockImplementation(() => undefined);
      week(ctx).open.emit(opened);
      expect(spy).toHaveBeenCalledTimes(1);
      const [w, acts, athleteId, timeZone] = spy.mock.calls[0];
      expect(w.id).toBe(1);
      expect(acts.map((a) => a.id).sort()).toEqual([11, 12]);
      expect(athleteId).toBeNull();
      expect(timeZone).toBe('America/New_York');
    });

    it('a successful move shows the card on the new day at once, PATCHes, then reloads', async () => {
      const ctx = await setup('athlete');
      const w = planned(1, '2026-11-30');
      calendarReq(ctx.ctrl).flush(calendar({ planned_workouts: [w] }));
      await ctx.settle();
      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Allenamento 1']);

      week(ctx).move.emit({ workout: w, date: '2026-12-02' });
      await ctx.settle();
      expect(cardsOn(ctx, '2026-11-30')).toEqual([]);
      expect(cardsOn(ctx, '2026-12-02')).toEqual(['Allenamento 1']);

      const patch = ctx.ctrl.expectOne('/api/planned-workouts/1');
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.body).toEqual({ date: '2026-12-02' });
      ctx.ctrl.expectNone((r) => r.url === '/api/calendar');
      patch.flush({ ...w, date: '2026-12-02' });
      await ctx.settle();
      const reload = calendarReq(ctx.ctrl);
      expect(reload.request.params.get('from')).toBe('2026-11-30');
      reload.flush(calendar({ planned_workouts: [{ ...w, date: '2026-12-02' }] }));
      await ctx.settle();
      expect(cardsOn(ctx, '2026-12-02')).toEqual(['Allenamento 1']);
    });

    it('a failed move puts the card back on its day and shows the error', async () => {
      const ctx = await setup('athlete');
      const w = planned(1, '2026-11-30');
      calendarReq(ctx.ctrl).flush(calendar({ planned_workouts: [w] }));
      await ctx.settle();

      week(ctx).move.emit({ workout: w, date: '2026-12-02' });
      await ctx.settle();
      const e = httpErr('INTERNAL', 500);
      ctx.ctrl.expectOne('/api/planned-workouts/1').flush(e.body, e.opts);
      await ctx.settle();
      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Allenamento 1']);
      expect(cardsOn(ctx, '2026-12-02')).toEqual([]);
      const alert = ctx.el().querySelector('.ui-alert[data-testid="error"]');
      expect(alert).not.toBeNull();
      expect(alert!.textContent).toContain(itJson.errors.INTERNAL);
      // si ricarica comunque la settimana per allinearsi al server; l'errore resta visibile
      calendarReq(ctx.ctrl).flush(calendar({ planned_workouts: [w] }));
      await ctx.settle();
      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Allenamento 1']);
      expect(ctx.el().querySelector('.ui-alert[data-testid="error"]')).not.toBeNull();
    });

    it('two failed moves (A then B) put both cards back on their own days', async () => {
      const ctx = await setup('athlete');
      const a = planned(1, '2026-11-30', {
        activity: activity({ id: 10, local_date: '2026-11-30' }),
      });
      const b = planned(2, '2026-12-01');
      calendarReq(ctx.ctrl).flush(calendar({ planned_workouts: [a, b] }));
      await ctx.settle();

      week(ctx).move.emit({ workout: a, date: '2026-12-03' });
      await ctx.settle();
      week(ctx).move.emit({ workout: b, date: '2026-12-04' });
      await ctx.settle();
      expect(cardsOn(ctx, '2026-12-03')).toEqual(['Allenamento 1']);
      expect(cardsOn(ctx, '2026-12-04')).toEqual(['Allenamento 2']);

      const e = httpErr('INTERNAL', 500);
      ctx.ctrl.expectOne('/api/planned-workouts/1').flush(e.body, e.opts);
      await ctx.settle();
      // la ricarica dopo il primo errore resta in sospeso: il secondo errore ne fa partire un'altra
      const firstReload = calendarReq(ctx.ctrl);
      ctx.ctrl.expectOne('/api/planned-workouts/2').flush(e.body, e.opts);
      await ctx.settle();
      expect(firstReload.cancelled).toBe(true);

      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Allenamento 1']);
      expect(cardsOn(ctx, '2026-12-01')).toEqual(['Allenamento 2']);
      expect(cardsOn(ctx, '2026-12-03')).toEqual([]);
      expect(cardsOn(ctx, '2026-12-04')).toEqual([]);
      // la card ripristinata conserva l'attività collegata
      const day = ctx.el().querySelector('[data-testid="day"][data-date="2026-11-30"]')!;
      expect(day.querySelector('[data-testid="done-line"]')).not.toBeNull();
      expect(ctx.el().querySelector('.ui-alert[data-testid="error"]')).not.toBeNull();
      calendarReq(ctx.ctrl).flush(calendar({ planned_workouts: [a, b] }));
    });
  });

  describe('coach', () => {
    it('with ?athlete=7 loads the athletes and the calendar of athlete 7', async () => {
      const ctx = await setup('coach', '/calendar?athlete=7');
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(7, 'mario'), athlete(8, 'luca')]);
      await ctx.settle();
      const req = calendarReq(ctx.ctrl);
      expect(req.request.params.get('athlete_id')).toBe('7');
      expect(req.request.params.get('from')).toBe('2026-11-30');
      req.flush(calendar({ planned_workouts: [planned(1, '2026-11-30')] }));
      await ctx.settle();
      const select = ctx.el().querySelector<HTMLSelectElement>('[data-testid="athlete-select"]')!;
      expect(select.value).toBe('7');
      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Allenamento 1']);
    });

    it('switching athlete before the old response arrives never shows the old athlete', async () => {
      const ctx = await setup('coach', '/calendar?athlete=7');
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(7, 'mario'), athlete(8, 'luca')]);
      await ctx.settle();
      const req7 = calendarReq(ctx.ctrl);

      const select = ctx.el().querySelector<HTMLSelectElement>('[data-testid="athlete-select"]')!;
      select.value = '8';
      select.dispatchEvent(new Event('change'));
      await ctx.settle();
      expect(TestBed.inject(Location).path()).toBe('/calendar?athlete=8');
      expect(req7.cancelled).toBe(true);

      const req8 = calendarReq(ctx.ctrl);
      expect(req8.request.params.get('athlete_id')).toBe('8');
      req8.flush(
        calendar({ athlete_id: 8, planned_workouts: [planned(2, '2026-11-30', { name: 'Di 8' })] }),
      );
      await ctx.settle();
      expect(cardsOn(ctx, '2026-11-30')).toEqual(['Di 8']);
    });

    it('without ?athlete selects the first athlete (replaceUrl)', async () => {
      const ctx = await setup('coach');
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(5, 'mario'), athlete(6, 'luca')]);
      await ctx.settle();
      await ctx.settle();
      expect(TestBed.inject(Location).path()).toBe('/calendar?athlete=5');
      expect(calendarReq(ctx.ctrl).request.params.get('athlete_id')).toBe('5');
    });

    it('with no athletes shows the empty state and requests no calendar', async () => {
      const ctx = await setup('coach');
      ctx.ctrl.expectOne('/api/athletes').flush([]);
      await ctx.settle();
      expect(ctx.el().textContent).toContain(itJson.calendar.noAthletes);
      const link = ctx.el().querySelector<HTMLAnchorElement>('[data-testid="athletes-link"]')!;
      expect(link.getAttribute('href')).toBe('/coach/athletes');
      ctx.ctrl.expectNone((r) => r.url === '/api/calendar');
      expect(ctx.el().querySelector('app-calendar-week')).toBeNull();
    });

    it('a non-numeric ?athlete shows an error and keeps the selector usable', async () => {
      const ctx = await setup('coach', '/calendar?athlete=abc');
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(7, 'mario')]);
      await ctx.settle();
      expect(ctx.el().textContent).toContain(itJson.calendar.invalidAthlete);
      expect(ctx.el().querySelector('[data-testid="athlete-select"]')).not.toBeNull();
      ctx.ctrl.expectNone((r) => r.url === '/api/calendar');
    });

    it('403 ATHLETE_ACCESS_DENIED shows the translated error with the selector', async () => {
      const ctx = await setup('coach', '/calendar?athlete=9');
      ctx.ctrl.expectOne('/api/athletes').flush([athlete(7, 'mario')]);
      await ctx.settle();
      const e = httpErr('ATHLETE_ACCESS_DENIED', 403);
      calendarReq(ctx.ctrl).flush(e.body, e.opts);
      await ctx.settle();
      expect(ctx.el().textContent).toContain(itJson.errors.ATHLETE_ACCESS_DENIED);
      expect(ctx.el().querySelector('[data-testid="athlete-select"]')).not.toBeNull();
      expect(ctx.el().querySelector('app-calendar-week')).toBeNull();
    });
  });
});
