import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  ActivitySummary,
  PlannedWorkout,
  WorkoutTemplate,
  WorkoutTemplateSummary,
} from '../../core/api/workout-models';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';
import { WorkoutDialogComponent } from './workout-dialog.component';

@Component({
  imports: [WorkoutDialogComponent],
  template: `<app-workout-dialog (changed)="changes = changes + 1" />`,
})
class HostComponent {
  readonly dialog = viewChild.required(WorkoutDialogComponent);
  changes = 0;
}

const activity = (id: number, over: Partial<ActivitySummary> = {}): ActivitySummary => ({
  id,
  sport: 'running',
  name: `Corsa ${id}`,
  start_time: '2026-12-03T07:00:00Z',
  local_date: '2026-12-03',
  elapsed_s: 3700,
  moving_s: 3600,
  distance_m: 10000,
  ...over,
});

const planned = (over: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
  id: 11,
  athlete_id: 3,
  date: '2026-12-03',
  sport: 'running',
  name: 'Lungo',
  description: null,
  steps: [
    {
      kind: 'step',
      type: 'active',
      duration: { type: 'time', value: 600 },
      target: { type: 'none' },
    },
  ],
  planned_duration_s: 600,
  duration_is_manual: false,
  planned_distance_m: null,
  distance_is_manual: false,
  created_by: 3,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  activity: null,
  ...over,
});

const summary = (id: number, name: string): WorkoutTemplateSummary => ({
  id,
  sport: 'running',
  name,
  planned_duration_s: 1800,
  duration_is_manual: false,
  planned_distance_m: null,
  distance_is_manual: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
});

const template = (id: number, name: string): WorkoutTemplate => ({
  ...summary(id, name),
  description: 'Dalla libreria',
  steps: [
    {
      kind: 'step',
      type: 'active',
      duration: { type: 'time', value: 1800 },
      target: { type: 'none' },
    },
  ],
});

function setup() {
  TestBed.configureTestingModule({
    imports: [HostComponent, translocoTesting()],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const ctrl = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  const api = host.dialog();
  const q = <T extends HTMLElement = HTMLElement>(id: string, root: ParentNode = el): T | null =>
    root.querySelector<T>(`[data-testid="${id}"]`);
  const click = (id: string, root: ParentNode = el) => {
    q(id, root)!.click();
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const input = q<HTMLInputElement>(id)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const pick = (id: string, value: string) => {
    const select = q<HTMLSelectElement>(id)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const dialog = () => el.querySelector<HTMLDialogElement>('dialog[data-testid="workout-dialog"]')!;
  const isOpen = () => dialog().hasAttribute('open');
  const discard = () => q('discard-confirm')!;
  const flush = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { fixture, el, host, api, ctrl, q, click, type, pick, dialog, isOpen, discard, flush };
}

describe('WorkoutDialogComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  describe('planned, create', () => {
    it('creates a planned workout without athlete_id, template_id and manual totals', () => {
      const { api, fixture, host, ctrl, type, click, isOpen } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      expect(isOpen()).toBe(true);

      type('name', 'Lento');
      click('save');

      const req = ctrl.expectOne('/api/planned-workouts');
      expect(req.request.method).toBe('POST');
      expect(req.request.body.date).toBe('2026-12-03');
      expect(req.request.body.name).toBe('Lento');
      expect('athlete_id' in req.request.body).toBe(false);
      expect('template_id' in req.request.body).toBe(false);
      expect('planned_duration_s' in req.request.body).toBe(false);
      req.flush(planned({ name: 'Lento' }));
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(false);
    });

    it('sends athlete_id when given', () => {
      const { api, fixture, ctrl, type, click } = setup();
      api.openNewPlanned('2026-12-03', 7);
      fixture.detectChanges();
      type('name', 'Lento');
      click('save');
      const req = ctrl.expectOne('/api/planned-workouts');
      expect(req.request.body.athlete_id).toBe(7);
      req.flush(planned());
    });

    it('fills the editor from a library template and saves the edited copy', async () => {
      const { api, fixture, ctrl, q, click, type, flush } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();

      click('tab-library');
      ctrl
        .expectOne('/api/workout-templates')
        .flush([summary(3, 'Ripetute'), summary(4, 'Fondo lento')]);
      await flush();

      // la ricerca filtra per nome
      type('library-search', 'fondo');
      expect(fixture.nativeElement.querySelectorAll('[data-testid="library-item"]').length).toBe(1);

      click('library-item');
      ctrl.expectOne('/api/workout-templates/4').flush(template(4, 'Fondo lento'));
      await flush();

      expect(q<HTMLInputElement>('name')!.value).toBe('Fondo lento');
      type('name', 'Fondo lento 2');
      click('save');
      const req = ctrl.expectOne('/api/planned-workouts');
      expect(req.request.body.name).toBe('Fondo lento 2');
      expect(req.request.body.description).toBe('Dalla libreria');
      req.flush(planned());
    });

    it('counts a filled template as a change (discard confirmation on cancel)', async () => {
      const { api, fixture, ctrl, click, flush, isOpen, discard } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      click('tab-library');
      ctrl.expectOne('/api/workout-templates').flush([summary(4, 'Fondo lento')]);
      await flush();
      click('library-item');
      ctrl.expectOne('/api/workout-templates/4').flush(template(4, 'Fondo lento'));
      await flush();

      click('cancel');
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
      expect(isOpen()).toBe(true);
    });
  });

  describe('planned, edit', () => {
    it('with a changed date sends PUT then PATCH with the new date', () => {
      const { api, fixture, host, ctrl, type, click, isOpen } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();

      type('date', '2026-12-10');
      click('save');
      const put = ctrl.expectOne('/api/planned-workouts/11');
      expect(put.request.method).toBe('PUT');
      expect('date' in put.request.body).toBe(false);
      put.flush(planned());
      fixture.detectChanges();

      const patch = ctrl.expectOne('/api/planned-workouts/11');
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.body).toEqual({ date: '2026-12-10' });
      patch.flush(planned({ date: '2026-12-10' }));
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(false);
    });

    it('with an unchanged date sends only PUT', () => {
      const { api, fixture, host, ctrl, click } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();
      click('save');
      const put = ctrl.expectOne('/api/planned-workouts/11');
      expect(put.request.method).toBe('PUT');
      put.flush(planned());
      ctrl.expectNone('/api/planned-workouts/11');
      expect(host.changes).toBe(1);
    });

    it('when PATCH fails after PUT: emits changed, stays open and shows the error', () => {
      const { api, fixture, host, ctrl, type, click, isOpen, el } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();
      type('date', '2026-12-10');
      click('save');
      ctrl.expectOne('/api/planned-workouts/11').flush(planned());
      fixture.detectChanges();
      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(true);
      const alert = el.querySelector('.ui-alert');
      expect(alert).not.toBeNull();
      expect(alert!.textContent).toContain(itJson.errors.INTERNAL);
    });

    it('unlinks the linked activity and emits changed', () => {
      const { api, fixture, host, ctrl, click, q, isOpen } = setup();
      api.openPlanned(planned({ activity: activity(9) }), [], null);
      fixture.detectChanges();
      expect(q('linked-activity')!.textContent).toContain('Corsa 9');

      click('unlink');
      const req = ctrl.expectOne('/api/planned-workouts/11/activity');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(true);
      expect(q('linked-activity')).toBeNull();
    });

    it('links another activity with PUT {activity_id}', () => {
      const { api, fixture, host, ctrl, click, pick, q } = setup();
      api.openPlanned(planned(), [activity(8), activity(9)], null);
      fixture.detectChanges();

      pick('activity-select', '9');
      click('activity-apply');
      const req = ctrl.expectOne('/api/planned-workouts/11/activity');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ activity_id: 9 });
      req.flush(planned({ activity: activity(9) }));
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(q('linked-activity')!.textContent).toContain('Corsa 9');
    });

    it("shows the activity time in the athlete's time zone", () => {
      const { api, fixture, q } = setup();
      const start = '2026-12-02T23:30:00Z';
      api.openPlanned(
        planned({ activity: activity(9, { start_time: start }) }),
        [activity(8, { start_time: start })],
        null,
        'America/New_York',
      );
      fixture.detectChanges();
      // a New York sono le 18:30 del 2 dicembre (in Italia sarebbe già il 3)
      const linked = q('linked-activity')!.textContent!;
      expect(linked).toContain('18:30');
      expect(linked).toContain('2/12');
      expect(q<HTMLSelectElement>('activity-select')!.options[0].textContent).toContain('18:30');
    });

    it('falls back to the browser time zone when the athlete time zone is missing or invalid', () => {
      const { api, fixture, q } = setup();
      const start = '2026-12-02T23:30:00Z';
      const browser = new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(start));
      api.openPlanned(
        planned({ activity: activity(9, { start_time: start }) }),
        [],
        null,
        'Not/AZone',
      );
      fixture.detectChanges();
      expect(q('linked-activity')!.textContent).toContain(browser);

      api.openPlanned(planned({ activity: activity(9, { start_time: start }) }), [], null);
      fixture.detectChanges();
      expect(q('linked-activity')!.textContent).toContain(browser);
    });

    it('hides the activity picker when there are no day activities', () => {
      const { api, fixture, q } = setup();
      api.openPlanned(planned({ activity: activity(9) }), [], null);
      fixture.detectChanges();
      expect(q('activity-select')).toBeNull();
      expect(q('activity-apply')).toBeNull();
    });

    it('shows the translated message and emits changed on ACTIVITY_LINK_TAKEN', () => {
      const { api, fixture, host, ctrl, click, pick, el } = setup();
      api.openPlanned(planned(), [activity(9)], null);
      fixture.detectChanges();
      pick('activity-select', '9');
      click('activity-apply');
      ctrl
        .expectOne('/api/planned-workouts/11/activity')
        .flush({ code: 'ACTIVITY_LINK_TAKEN' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();

      expect(el.querySelector('.ui-alert')!.textContent).toContain(
        itJson.errors.ACTIVITY_LINK_TAKEN,
      );
      expect(host.changes).toBe(1);
    });

    it('deletes after confirmation, emits changed and closes', async () => {
      const { api, fixture, host, ctrl, click, q, isOpen, flush } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();

      click('delete');
      ctrl.expectNone('/api/planned-workouts/11');
      click('confirm-ok', q('delete-confirm')!);
      await flush();
      const req = ctrl.expectOne('/api/planned-workouts/11');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
      fixture.detectChanges();

      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(false);
    });
  });

  describe('save to library', () => {
    it('creates a template, shows the confirmation, does not close nor emit changed', () => {
      const { api, fixture, host, ctrl, type, click, q, isOpen } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      type('name', 'Lento');

      click('save-to-library');
      const req = ctrl.expectOne('/api/workout-templates');
      expect(req.request.method).toBe('POST');
      expect(req.request.body.name).toBe('Lento');
      req.flush(template(5, 'Lento'));
      fixture.detectChanges();

      expect(q('saved-to-library')).not.toBeNull();
      expect(host.changes).toBe(0);
      expect(isOpen()).toBe(true);

      type('name', 'Lento 2');
      expect(q('saved-to-library')).toBeNull();
    });
  });

  describe('fields showing an input error', () => {
    it('an invalid step time blocks Save: no request, popup open, error visible', () => {
      const { api, fixture, ctrl, type, click, q, isOpen } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();

      type('duration-time', '5:7');
      expect(q('row-error')).not.toBeNull();
      click('save');
      ctrl.expectNone('/api/planned-workouts/11');
      expect(isOpen()).toBe(true);
      expect(q('row-error')).not.toBeNull();
    });

    it('an invalid manual total blocks Save', () => {
      const { api, fixture, ctrl, type, click, isOpen } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();
      type('total-duration', 'abc');
      click('save');
      ctrl.expectNone('/api/planned-workouts/11');
      expect(isOpen()).toBe(true);
    });

    it('an invalid field blocks "Salva anche in libreria"', () => {
      const { api, fixture, ctrl, type, click, q } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();
      type('duration-time', '1:60');
      click('save-to-library');
      ctrl.expectNone('/api/workout-templates');
      expect(q('saved-to-library')).toBeNull();
    });

    it('closing with only an invalid field typed asks for confirmation', () => {
      const { api, fixture, type, click, isOpen, discard } = setup();
      api.openPlanned(planned(), [], null);
      fixture.detectChanges();
      type('duration-time', 'abc');
      click('cancel');
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
      expect(isOpen()).toBe(true);
    });

    it('Save from the library tab with an invalid draft switches to the editor and shows the errors', async () => {
      const { api, fixture, ctrl, click, q, flush } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      click('tab-library');
      ctrl.expectOne('/api/workout-templates').flush([summary(4, 'Fondo lento')]);
      await flush();

      click('save');
      ctrl.expectNone('/api/planned-workouts');
      expect(q('library')).toBeNull();
      expect(q('tab-scratch')!.getAttribute('aria-pressed')).toBe('true');
      expect(q('error-nameRequired')).not.toBeNull();
    });

    it('"Salva anche in libreria" from the library tab with an invalid draft switches to the editor', async () => {
      const { api, fixture, ctrl, click, q, flush } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      click('tab-library');
      ctrl.expectOne('/api/workout-templates').flush([summary(4, 'Fondo lento')]);
      await flush();

      click('save-to-library');
      ctrl.expectNone((r) => r.method === 'POST');
      expect(q('library')).toBeNull();
      expect(q('error-nameRequired')).not.toBeNull();
    });
  });

  describe('validation and discard', () => {
    it('empty name: no request, error visible', () => {
      const { api, fixture, ctrl, click, q } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      click('save');
      ctrl.expectNone('/api/planned-workouts');
      expect(q('error-nameRequired')!.textContent).toContain(itJson.workouts.errors.nameRequired);
    });

    it('cancel after an edit asks for confirmation; "cancel" keeps the data, confirm closes', async () => {
      const { api, fixture, ctrl, type, click, q, isOpen, discard, flush } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      type('name', 'Lento');

      click('cancel');
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
      click('confirm-cancel', discard());
      await flush();
      expect(isOpen()).toBe(true);
      expect(q<HTMLInputElement>('name')!.value).toBe('Lento');
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(false);

      click('cancel');
      click('confirm-ok', discard());
      await flush();
      expect(isOpen()).toBe(false);
      ctrl.expectNone(() => true);
    });

    it('cancel without changes closes immediately', () => {
      const { api, fixture, click, isOpen } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      click('cancel');
      expect(isOpen()).toBe(false);
    });

    it('Esc (cancel event) and backdrop click follow the same path', async () => {
      const { api, fixture, type, dialog, isOpen, discard, flush, click } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      type('name', 'Lento');

      const esc = new Event('cancel', { cancelable: true });
      dialog().dispatchEvent(esc);
      fixture.detectChanges();
      expect(esc.defaultPrevented).toBe(true);
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
      click('confirm-cancel', discard());
      await flush();
      expect(isOpen()).toBe(true);

      dialog().click();
      fixture.detectChanges();
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
    });
  });

  describe('native close and Escape keydown', () => {
    it('Escape keydown with unsaved changes asks for confirmation, prevents the default and does not close', async () => {
      const { api, fixture, type, dialog, isOpen, discard, click, flush } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      type('name', 'Lento');

      const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      dialog().dispatchEvent(esc);
      fixture.detectChanges();
      expect(esc.defaultPrevented).toBe(true);
      expect(isOpen()).toBe(true);
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);

      // Esc dentro la conferma agisce solo sulla conferma: il popup resta aperto
      discard()
        .querySelector('dialog')!
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
      await flush();
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(false);
      expect(isOpen()).toBe(true);
      click('cancel');
      expect(discard().querySelector('dialog')!.hasAttribute('open')).toBe(true);
    });

    it('a native close event while open keeps the component in sync and stops in-flight requests', () => {
      const { api, fixture, ctrl, type, click, dialog, isOpen, el, q, host } = setup();
      api.openNewPlanned('2026-12-03', null);
      fixture.detectChanges();
      type('name', 'Lento');
      click('save');
      const req = ctrl.expectOne('/api/planned-workouts');

      // il browser ha chiuso il <dialog> da solo
      dialog().removeAttribute('open');
      dialog().dispatchEvent(new Event('close'));
      fixture.detectChanges();

      expect(req.cancelled).toBe(true);
      expect(q('save')).toBeNull();
      expect(el.querySelector('header')).toBeNull();
      expect(isOpen()).toBe(false);
      expect(host.changes).toBe(0);
    });

    it('a stale close event after a reopen does not close the popup', () => {
      const { api, fixture, dialog, isOpen, q } = setup();
      api.openNewTemplate();
      fixture.detectChanges();
      // il <dialog> è ancora aperto (riaperto prima che l'evento asincrono arrivasse)
      dialog().dispatchEvent(new Event('close'));
      fixture.detectChanges();
      expect(isOpen()).toBe(true);
      expect(q('save')).not.toBeNull();
    });
  });

  describe('template mode', () => {
    it('new template: no date, tabs, activity section nor save-to-library; Save posts a template', () => {
      const { api, fixture, ctrl, q, type, click, isOpen, host } = setup();
      api.openNewTemplate();
      fixture.detectChanges();

      expect(q('date')).toBeNull();
      expect(q('tab-library')).toBeNull();
      expect(q('activity-section')).toBeNull();
      expect(q('save-to-library')).toBeNull();
      expect(q('delete')).toBeNull();

      type('name', 'Ripetute');
      click('save');
      const req = ctrl.expectOne('/api/workout-templates');
      expect(req.request.method).toBe('POST');
      expect(req.request.body.name).toBe('Ripetute');
      req.flush(template(6, 'Ripetute'));
      fixture.detectChanges();
      expect(host.changes).toBe(1);
      expect(isOpen()).toBe(false);
    });

    it('openTemplate loads, edits with PUT and deletes after confirmation', async () => {
      const { api, fixture, ctrl, q, type, click, flush, host } = setup();
      api.openTemplate(4);
      fixture.detectChanges();
      expect(q('loading')).not.toBeNull();
      expect(q('save')).toBeNull();

      ctrl.expectOne('/api/workout-templates/4').flush(template(4, 'Fondo lento'));
      await flush();
      expect(q<HTMLInputElement>('name')!.value).toBe('Fondo lento');

      type('name', 'Fondo');
      click('save');
      const put = ctrl.expectOne('/api/workout-templates/4');
      expect(put.request.method).toBe('PUT');
      put.flush(template(4, 'Fondo'));
      fixture.detectChanges();
      expect(host.changes).toBe(1);

      api.openTemplate(4);
      fixture.detectChanges();
      ctrl.expectOne('/api/workout-templates/4').flush(template(4, 'Fondo'));
      await flush();
      click('delete');
      click('confirm-ok', q('delete-confirm')!);
      await flush();
      const del = ctrl.expectOne('/api/workout-templates/4');
      expect(del.request.method).toBe('DELETE');
      del.flush(null);
      fixture.detectChanges();
      expect(host.changes).toBe(2);
    });

    it('load error: shows the alert and only Cancel', async () => {
      const { api, fixture, ctrl, q, el, flush } = setup();
      api.openTemplate(4);
      fixture.detectChanges();
      ctrl
        .expectOne('/api/workout-templates/4')
        .flush({ code: 'WORKOUT_TEMPLATE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await flush();
      expect(el.querySelector('.ui-alert')!.textContent).toContain(
        itJson.errors.WORKOUT_TEMPLATE_NOT_FOUND,
      );
      expect(q('save')).toBeNull();
      expect(q('delete')).toBeNull();
      expect(q('cancel')).not.toBeNull();
    });
  });
});
