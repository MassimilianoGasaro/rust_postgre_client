import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WorkoutInput } from './workout-models';
import { WorkoutTemplateApi } from './workout-template-api';
import { PlannedWorkoutApi } from './planned-workout-api';
import { CalendarApi } from './calendar-api';

let ctrl: HttpTestingController;

const input: WorkoutInput = {
  sport: 'running',
  name: 'Ripetute',
  description: null,
  steps: [
    {
      kind: 'repeat',
      times: 4,
      steps: [
        {
          kind: 'step',
          type: 'active',
          duration: { type: 'distance', value: 1000 },
          target: { type: 'none' },
        },
      ],
    },
  ],
};

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  ctrl = TestBed.inject(HttpTestingController);
});
afterEach(() => ctrl.verify());

describe('WorkoutTemplateApi', () => {
  it('list() GETs /api/workout-templates', () => {
    TestBed.inject(WorkoutTemplateApi).list().subscribe();
    expect(ctrl.expectOne('/api/workout-templates').request.method).toBe('GET');
  });

  it('get() GETs /api/workout-templates/:id', () => {
    TestBed.inject(WorkoutTemplateApi).get(4).subscribe();
    expect(ctrl.expectOne('/api/workout-templates/4').request.method).toBe('GET');
  });

  it('create() POSTs the input', () => {
    TestBed.inject(WorkoutTemplateApi).create(input).subscribe();
    const req = ctrl.expectOne('/api/workout-templates');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
  });

  it('update() PUTs the input', () => {
    TestBed.inject(WorkoutTemplateApi).update(4, input).subscribe();
    const req = ctrl.expectOne('/api/workout-templates/4');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(input);
  });

  it('delete() DELETEs /api/workout-templates/:id', () => {
    TestBed.inject(WorkoutTemplateApi).delete(4).subscribe();
    expect(ctrl.expectOne('/api/workout-templates/4').request.method).toBe('DELETE');
  });
});

describe('PlannedWorkoutApi', () => {
  it('create() POSTs the body with date and athlete', () => {
    const body = { ...input, date: '2026-12-04', athlete_id: 7 };
    TestBed.inject(PlannedWorkoutApi).create(body).subscribe();
    const req = ctrl.expectOne('/api/planned-workouts');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
  });

  it('get() GETs /api/planned-workouts/:id', () => {
    TestBed.inject(PlannedWorkoutApi).get(3).subscribe();
    expect(ctrl.expectOne('/api/planned-workouts/3').request.method).toBe('GET');
  });

  it('update() PUTs the input', () => {
    TestBed.inject(PlannedWorkoutApi).update(3, input).subscribe();
    const req = ctrl.expectOne('/api/planned-workouts/3');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(input);
  });

  it('move() PATCHes only the date', () => {
    TestBed.inject(PlannedWorkoutApi).move(3, '2026-12-04').subscribe();
    const req = ctrl.expectOne('/api/planned-workouts/3');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ date: '2026-12-04' });
  });

  it('delete() DELETEs /api/planned-workouts/:id', () => {
    TestBed.inject(PlannedWorkoutApi).delete(3).subscribe();
    expect(ctrl.expectOne('/api/planned-workouts/3').request.method).toBe('DELETE');
  });

  it('linkActivity() PUTs the activity id', () => {
    TestBed.inject(PlannedWorkoutApi).linkActivity(3, 9).subscribe();
    const req = ctrl.expectOne('/api/planned-workouts/3/activity');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ activity_id: 9 });
  });

  it('unlinkActivity() DELETEs the same URL', () => {
    TestBed.inject(PlannedWorkoutApi).unlinkActivity(3).subscribe();
    expect(ctrl.expectOne('/api/planned-workouts/3/activity').request.method).toBe('DELETE');
  });
});

describe('CalendarApi', () => {
  it('get() sends from/to and omits athlete_id when not given', () => {
    TestBed.inject(CalendarApi).get('2026-11-30', '2026-12-06').subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/calendar');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('from')).toBe('2026-11-30');
    expect(req.request.params.get('to')).toBe('2026-12-06');
    expect(req.request.params.has('athlete_id')).toBe(false);
  });

  it('get() omits athlete_id when null', () => {
    TestBed.inject(CalendarApi).get('2026-11-30', '2026-12-06', null).subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/calendar');
    expect(req.request.params.has('athlete_id')).toBe(false);
  });

  it('get() sends athlete_id when given', () => {
    TestBed.inject(CalendarApi).get('2026-11-30', '2026-12-06', 7).subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/calendar');
    expect(req.request.params.get('athlete_id')).toBe('7');
  });
});
