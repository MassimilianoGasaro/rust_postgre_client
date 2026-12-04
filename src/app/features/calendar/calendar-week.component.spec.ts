import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivitySummary, PlannedWorkout } from '../../core/api/workout-models';
import { translocoTesting } from '../../testing';
import { CalendarDay, buildDays } from './calendar-model';
import { CalendarWeekComponent } from './calendar-week.component';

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
  planned_distance_m: null,
  distance_is_manual: false,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  activity: null,
  ...over,
});

const MON = planned(1, '2026-11-30');
const TUE_DONE = planned(2, '2026-12-01', { activity: activity({ id: 10 }) });
const THU = planned(3, '2026-12-03');
const WED_UNPLANNED = activity({ id: 11, local_date: '2026-12-02' });

@Component({
  imports: [CalendarWeekComponent],
  template: `
    <app-calendar-week
      [days]="days()"
      [today]="today()"
      (open)="opened.push($event)"
      (add)="added.push($event)"
      (move)="moved.push($event)"
    />
  `,
})
class HostComponent {
  readonly days = signal<CalendarDay[]>(
    buildDays(
      {
        athlete_id: 7,
        timezone: 'Europe/Rome',
        from: '2026-11-30',
        to: '2026-12-06',
        planned_workouts: [MON, TUE_DONE, THU],
        unplanned_activities: [WED_UNPLANNED],
      },
      '2026-11-30',
      '2026-12-06',
    ),
  );
  readonly today = signal('2026-12-03');
  readonly opened: PlannedWorkout[] = [];
  readonly added: string[] = [];
  readonly moved: { workout: PlannedWorkout; date: string }[] = [];
}

describe('CalendarWeekComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HostComponent, translocoTesting()] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  const columns = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="day"]'));
  const cards = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="workout-card"]'));
  const week = () => fixture.debugElement.children[0].componentInstance as CalendarWeekComponent;

  it('renders seven day columns with the date as identifier', () => {
    expect(columns().map((c) => c.dataset['date'])).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('highlights only the today column', () => {
    const today = columns().filter((c) => c.classList.contains('today'));
    expect(today).toHaveLength(1);
    expect(today[0].dataset['date']).toBe('2026-12-03');
  });

  it('shows cards with the right state', () => {
    expect(cards().map((c) => c.dataset['state'])).toEqual([
      'missed',
      'done',
      'unplanned',
      'planned',
    ]);
  });

  it('shows the done line of a completed workout with duration and distance', () => {
    expect(cards()[1].textContent).toContain('1:00');
    expect(cards()[1].textContent).toContain('10,0 km');
  });

  it('opens a planned workout when its card is clicked', () => {
    cards()[0].click();
    expect(host.opened).toEqual([MON]);
  });

  it('opens a done planned workout too', () => {
    cards()[1].click();
    expect(host.opened).toEqual([TUE_DONE]);
  });

  it('does not emit anything for an unplanned (done only) card', () => {
    const card = cards()[2];
    expect(card.tagName).not.toBe('BUTTON');
    expect(card.querySelector('button')).toBeNull();
    card.click();
    expect(host.opened).toEqual([]);
    expect(host.added).toEqual([]);
  });

  it('emits add with the date of the day whose plus button is clicked', () => {
    columns()[3].querySelector<HTMLButtonElement>('[data-testid="add"]')!.click();
    expect(host.added).toEqual(['2026-12-03']);
  });

  const drop = (from: string, to: string, workout: PlannedWorkout) =>
    week().onDrop({
      previousContainer: { data: from },
      container: { data: to },
      item: { data: workout },
    } as unknown as CdkDragDrop<string>);

  it('emits move when a workout is dropped on another day', () => {
    drop('2026-11-30', '2026-12-02', MON);
    expect(host.moved).toEqual([{ workout: MON, date: '2026-12-02' }]);
  });

  it('emits nothing when dropped on the same day', () => {
    drop('2026-11-30', '2026-11-30', MON);
    expect(host.moved).toEqual([]);
  });
});
