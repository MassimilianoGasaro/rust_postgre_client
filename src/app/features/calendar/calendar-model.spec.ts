import { ActivitySummary, CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import {
  CalendarDay,
  addDays,
  buildDays,
  cardState,
  dayActivities,
  daysInRange,
  moveWorkout,
  weekStart,
  weekTotals,
} from './calendar-model';

const activity = (over: Partial<ActivitySummary> = {}): ActivitySummary => ({
  id: 1,
  sport: 'running',
  name: 'Corsa',
  start_time: '2026-12-03T10:00:00Z',
  local_date: '2026-12-03',
  elapsed_s: 1000,
  moving_s: 900,
  distance_m: 5000,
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
  planned_duration_s: null,
  duration_is_manual: false,
  planned_distance_m: null,
  distance_is_manual: false,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  activity: null,
  ...over,
});

const data = (
  planned_workouts: PlannedWorkout[],
  unplanned_activities: ActivitySummary[] = [],
): CalendarData => ({
  athlete_id: 7,
  timezone: 'Europe/Rome',
  from: '2026-11-30',
  to: '2026-12-06',
  planned_workouts,
  unplanned_activities,
});

describe('weekStart', () => {
  it('returns the Monday of the week', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-03', -3)).toBe('2026-11-30');
  });

  it('is not affected by the daylight saving change', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });
});

describe('daysInRange', () => {
  it('lists every date, both ends included', () => {
    expect(daysInRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});

describe('buildDays', () => {
  it('returns empty days when there is no data', () => {
    const days = buildDays(null, '2026-11-30', '2026-12-02');
    expect(days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(days.every((d) => d.planned.length === 0 && d.unplanned.length === 0)).toBe(true);
  });

  it('keeps the API order of planned workouts within the day', () => {
    const days = buildDays(
      data([planned(2, '2026-12-01'), planned(1, '2026-12-01'), planned(3, '2026-12-02')]),
      '2026-11-30',
      '2026-12-06',
    );
    expect(days[1].planned.map((w) => w.id)).toEqual([2, 1]);
    expect(days[2].planned.map((w) => w.id)).toEqual([3]);
  });

  it('places an unplanned activity by its local_date, not by start_time', () => {
    const days = buildDays(
      data([], [activity({ local_date: '2026-12-03', start_time: '2026-12-02T23:30:00Z' })]),
      '2026-11-30',
      '2026-12-06',
    );
    expect(days.find((d) => d.date === '2026-12-03')!.unplanned).toHaveLength(1);
    expect(days.find((d) => d.date === '2026-12-02')!.unplanned).toHaveLength(0);
  });
});

describe('weekTotals', () => {
  it('sums planned values and done values (linked and unplanned)', () => {
    const days: CalendarDay[] = [
      {
        date: '2026-12-03',
        planned: [
          planned(1, '2026-12-03', {
            planned_duration_s: 3600,
            planned_distance_m: 10000,
            activity: activity({ moving_s: null, elapsed_s: 4000, distance_m: 9000 }),
          }),
          planned(2, '2026-12-03'),
        ],
        unplanned: [activity({ id: 2, moving_s: 1200, distance_m: null })],
      },
    ];
    expect(weekTotals(days)).toEqual({
      plannedDuration_s: 3600,
      plannedDistance_m: 10000,
      doneDuration_s: 5200,
      doneDistance_m: 9000,
    });
  });
});

describe('cardState', () => {
  it('is done when an activity is linked', () => {
    expect(cardState(planned(1, '2026-12-02', { activity: activity() }), '2026-12-03')).toBe(
      'done',
    );
  });

  it('is missed for a past date without activity', () => {
    expect(cardState(planned(1, '2026-12-02'), '2026-12-03')).toBe('missed');
  });

  it('is planned today and in the future', () => {
    expect(cardState(planned(1, '2026-12-03'), '2026-12-03')).toBe('planned');
    expect(cardState(planned(1, '2026-12-04'), '2026-12-03')).toBe('planned');
  });
});

describe('moveWorkout', () => {
  it('changes the date, unlinks the activity and does not mutate the input', () => {
    const original = data([
      planned(1, '2026-12-01', { activity: activity() }),
      planned(2, '2026-12-01'),
    ]);
    const moved = moveWorkout(original, 1, '2026-12-04');
    expect(moved.planned_workouts[0].date).toBe('2026-12-04');
    expect(moved.planned_workouts[0].activity).toBeNull();
    expect(moved.planned_workouts[1]).toEqual(original.planned_workouts[1]);
    expect(original.planned_workouts[0].date).toBe('2026-12-01');
    expect(original.planned_workouts[0].activity).not.toBeNull();
  });
});

describe('dayActivities', () => {
  it('returns the unplanned activities of the day plus those linked to other workouts of the day', () => {
    const opened = planned(1, '2026-12-01', {
      activity: activity({ id: 10, local_date: '2026-12-01' }),
    });
    const calendar = data(
      [
        opened,
        planned(2, '2026-12-01', { activity: activity({ id: 12, local_date: '2026-12-01' }) }),
        planned(3, '2026-12-02', { activity: activity({ id: 14, local_date: '2026-12-02' }) }),
        planned(4, '2026-12-01'),
      ],
      [
        activity({ id: 11, local_date: '2026-12-01' }),
        activity({ id: 13, local_date: '2026-12-02' }),
      ],
    );
    expect(
      dayActivities(calendar, opened)
        .map((a) => a.id)
        .sort(),
    ).toEqual([11, 12]);
  });

  it('is empty without data', () => {
    expect(dayActivities(null, planned(1, '2026-12-01'))).toEqual([]);
  });
});
