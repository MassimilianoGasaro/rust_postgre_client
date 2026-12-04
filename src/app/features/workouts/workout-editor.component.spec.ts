import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
import { RepeatBlock, Step, WorkoutElement } from '../../core/api/workout-models';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';
import { WorkoutEditorComponent } from './workout-editor.component';
import { WorkoutDraft, emptyDraft } from './workout-math';

@Component({
  imports: [WorkoutEditorComponent],
  template: `<app-workout-editor [(draft)]="draft" [showErrors]="showErrors()" />`,
})
class HostComponent {
  readonly draft = signal<WorkoutDraft>(emptyDraft());
  readonly showErrors = signal(false);
}

const timeStep = (value: number): Step => ({
  kind: 'step',
  type: 'active',
  duration: { type: 'time', value },
  target: { type: 'none' },
});

const paceStep = (): Step => ({
  kind: 'step',
  type: 'active',
  duration: { type: 'time', value: 600 },
  target: { type: 'pace', min: 300, max: 330 },
});

function setup(draft: Partial<WorkoutDraft> = {}) {
  TestBed.configureTestingModule({ imports: [HostComponent, translocoTesting()] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.draft.set({ ...emptyDraft(), ...draft });
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  const q = <T extends HTMLElement = HTMLElement>(id: string, root: ParentNode = el): T =>
    root.querySelector<T>(`[data-testid="${id}"]`) as T;
  const all = (id: string, root: ParentNode = el) =>
    Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
  const type = (target: HTMLElement, value: string) => {
    const input = target as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const pick = (target: HTMLElement, value: string) => {
    const select = target as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const click = (target: HTMLElement) => {
    target.click();
    fixture.detectChanges();
  };
  const editor = () =>
    fixture.debugElement.query(By.directive(WorkoutEditorComponent))
      .componentInstance as WorkoutEditorComponent;
  /** Rilascio CDK simulato (i metodi di drop sono protetti: si chiamano come fa il template). */
  const drop = (previousIndex: number, currentIndex: number, block?: number) => {
    const e = { previousIndex, currentIndex } as CdkDragDrop<unknown>;
    const api = editor() as unknown as {
      dropTop(e: CdkDragDrop<unknown>): void;
      dropInBlock(i: number, e: CdkDragDrop<unknown>): void;
    };
    if (block === undefined) api.dropTop(e);
    else api.dropInBlock(block, e);
    fixture.detectChanges();
  };
  return { fixture, el, host, q, all, type, pick, click, editor, drop };
}

const asStep = (e: WorkoutElement) => e as Step;

describe('WorkoutEditorComponent', () => {
  describe('adding and limits', () => {
    it('"+ Step" appends a step and "+ Blocco ripetuto" appends a repeat with times 2', () => {
      const { host, q, click } = setup();
      click(q('add-step'));
      expect(host.draft().steps.length).toBe(2);
      expect(host.draft().steps[1].kind).toBe('step');

      click(q('add-repeat'));
      const last = host.draft().steps[2] as RepeatBlock;
      expect(last.kind).toBe('repeat');
      expect(last.times).toBe(2);
      expect(last.steps.length).toBe(1);
    });

    it('disables "+ Step" and "+ Blocco ripetuto" at 50 elements', () => {
      const steps = Array.from({ length: 50 }, () => timeStep(60));
      const { q, host, click } = setup({ steps });
      expect(q<HTMLButtonElement>('add-step').disabled).toBe(true);
      expect(q<HTMLButtonElement>('add-repeat').disabled).toBe(true);
      click(q('add-step'));
      expect(host.draft().steps.length).toBe(50);
    });

    it('adds a step inside a block and disables the button at 20 steps', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 3, steps: [timeStep(60)] };
      const { q, host, click } = setup({ steps: [block] });
      click(q('add-block-step'));
      expect((host.draft().steps[0] as RepeatBlock).steps.length).toBe(2);
    });

    it('disables "+ step nel blocco" at 20 steps', () => {
      const full: RepeatBlock = {
        kind: 'repeat',
        times: 3,
        steps: Array.from({ length: 20 }, () => timeStep(60)),
      };
      const { q } = setup({ steps: [full] });
      expect(q<HTMLButtonElement>('add-block-step').disabled).toBe(true);
    });

    it('edits the repeat count and rejects values outside 2-99 keeping the previous one', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 3, steps: [timeStep(60)] };
      const { q, host, type } = setup({ steps: [block] });
      type(q('repeat-times'), '5');
      expect((host.draft().steps[0] as RepeatBlock).times).toBe(5);

      type(q('repeat-times'), '1');
      expect((host.draft().steps[0] as RepeatBlock).times).toBe(5);
      expect(q('block-error')).toBeTruthy();

      type(q('repeat-times'), '100');
      expect((host.draft().steps[0] as RepeatBlock).times).toBe(5);

      type(q('repeat-times'), '7');
      expect((host.draft().steps[0] as RepeatBlock).times).toBe(7);
      expect(q('block-error')).toBeNull();
    });
  });

  describe('step values', () => {
    it('stores a running pace typed as mm:ss in seconds per km', () => {
      const { q, host, type } = setup({ steps: [paceStep()] });
      type(q('target-min'), '4:05');
      const target = asStep(host.draft().steps[0]).target;
      expect(target).toEqual({ type: 'pace', min: 245, max: 330 });
    });

    it('converts a swimming pace typed per 100 m to seconds per km', () => {
      const { q, host, type } = setup({ sport: 'swimming', steps: [paceStep()] });
      type(q('target-min'), '1:45');
      expect(asStep(host.draft().steps[0]).target).toMatchObject({ type: 'pace', min: 1050 });
      // la riga mostra di nuovo il valore al 100 m
      expect((q('target-min') as HTMLInputElement).value).toBe('1:45');
      expect(q('target-unit').textContent).toContain('100');
    });

    it('shows an error and leaves the draft untouched for an invalid time', () => {
      const { q, host, type } = setup();
      const before = host.draft();
      type(q('duration-time'), '5:7');
      expect(q('row-error')).toBeTruthy();
      expect(q('row-error').textContent).toContain(itJson.workouts.errors.invalidClock);
      expect(host.draft()).toBe(before);

      type(q('duration-time'), '5:07');
      expect(q('row-error')).toBeNull();
      expect(asStep(host.draft().steps[0]).duration).toEqual({ type: 'time', value: 307 });
    });

    it('stores a distance typed with unit km in metres', () => {
      const { q, host, type, pick } = setup();
      pick(q('duration-type'), 'distance');
      // il passaggio a distanza propone km: l'unità si può comunque cambiare
      pick(q('distance-unit'), 'km');
      type(q('duration-distance'), '1');
      expect(asStep(host.draft().steps[0]).duration).toEqual({ type: 'distance', value: 1000 });

      pick(q('distance-unit'), 'm');
      type(q('duration-distance'), '400');
      expect(asStep(host.draft().steps[0]).duration).toEqual({ type: 'distance', value: 400 });
    });

    it('accepts a fractional distance and rejects a non-positive or malformed one', () => {
      const step: Step = { ...timeStep(60), duration: { type: 'distance', value: 1000 } };
      const { q, host, type } = setup({ steps: [step] });
      type(q('duration-distance'), '1,5');
      expect(asStep(host.draft().steps[0]).duration).toEqual({ type: 'distance', value: 1500 });

      const before = host.draft();
      type(q('duration-distance'), '0');
      expect(host.draft()).toBe(before);
      expect(q('row-error')).toBeTruthy();
      type(q('duration-distance'), 'abc');
      expect(host.draft()).toBe(before);
    });

    it('accepts only positive integers for heart rate and keeps the previous value otherwise', () => {
      const step: Step = {
        ...timeStep(60),
        target: { type: 'heart_rate', min: 120, max: 150 },
      };
      const { q, host, type } = setup({ steps: [step] });
      type(q('target-max'), '160');
      expect(asStep(host.draft().steps[0]).target).toEqual({
        type: 'heart_rate',
        min: 120,
        max: 160,
      });

      for (const bad of ['150.5', '0', '-3', 'abc', '']) {
        type(q('target-max'), bad);
        expect(asStep(host.draft().steps[0]).target).toMatchObject({ max: 160 });
        expect(q('row-error')).toBeTruthy();
      }
      type(q('target-max'), '170');
      expect(q('row-error')).toBeNull();
    });

    it('does not treat an inverted min/max as an error', () => {
      const step: Step = { ...timeStep(60), target: { type: 'power', min: 150, max: 200 } };
      const { q, host, type } = setup({ steps: [step] });
      type(q('target-min'), '250');
      expect(asStep(host.draft().steps[0]).target).toEqual({ type: 'power', min: 250, max: 200 });
      expect(q('row-error')).toBeNull();
    });

    it('labels cadence by sport and switches target defaults when the type changes', () => {
      const { q, host, pick } = setup({ sport: 'cycling' });
      pick(q('target-type'), 'cadence');
      expect(asStep(host.draft().steps[0]).target).toEqual({ type: 'cadence', min: 80, max: 100 });
      expect(q('target-unit').textContent).toContain('rpm');

      pick(q('target-type'), 'none');
      expect(asStep(host.draft().steps[0]).target).toEqual({ type: 'none' });
      expect(q('target-min')).toBeNull();
    });

    it('changes the step type and the duration type', () => {
      const { q, host, pick } = setup();
      pick(q('step-type'), 'recovery');
      expect(asStep(host.draft().steps[0]).type).toBe('recovery');
      pick(q('duration-type'), 'lap_button');
      expect(asStep(host.draft().steps[0]).duration).toEqual({ type: 'lap_button' });
      expect(q('duration-time')).toBeNull();
    });

    it('never mutates the draft arrays in place', () => {
      const original = [timeStep(600), timeStep(300)];
      const snapshot = JSON.stringify(original);
      const { q, host, type, click } = setup({ steps: original });
      type(q('duration-time'), '7:00');
      click(q('step-down'));
      expect(JSON.stringify(original)).toBe(snapshot);
      expect(host.draft().steps).not.toBe(original);
    });
  });

  describe('reordering', () => {
    it('the down arrow on the first element swaps the order', () => {
      const { q, host, click } = setup({ steps: [timeStep(600), timeStep(300)] });
      click(q('step-down'));
      expect(host.draft().steps.map((s) => asStep(s).duration)).toEqual([
        { type: 'time', value: 300 },
        { type: 'time', value: 600 },
      ]);
    });

    it('disables up on the first element and down on the last', () => {
      const { all } = setup({ steps: [timeStep(600), timeStep(300)] });
      expect((all('step-up')[0] as HTMLButtonElement).disabled).toBe(true);
      expect((all('step-down')[1] as HTMLButtonElement).disabled).toBe(true);
      expect((all('step-down')[0] as HTMLButtonElement).disabled).toBe(false);
    });

    it('renders both the drag handle and the arrows (visibility is a media query)', () => {
      const { all } = setup({ steps: [timeStep(600)] });
      expect(all('step-grip').length).toBe(1);
      expect(all('step-up').length).toBe(1);
      expect(all('step-down').length).toBe(1);
    });

    it('reorders steps within a block without touching the top level', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 2, steps: [timeStep(60), timeStep(120)] };
      const { q, host, click } = setup({ steps: [timeStep(600), block] });
      const rows = q('block-steps');
      click(rows.querySelector('[data-testid="step-down"]') as HTMLElement);
      const updated = host.draft().steps[1] as RepeatBlock;
      expect(updated.steps.map((s) => s.duration)).toEqual([
        { type: 'time', value: 120 },
        { type: 'time', value: 60 },
      ]);
      expect(host.draft().steps[0]).toEqual(timeStep(600));
    });

    it('moves a whole block with its arrows', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 2, steps: [timeStep(60)] };
      const { q, host, click } = setup({ steps: [timeStep(600), block] });
      click(q('block-up'));
      expect(host.draft().steps[0].kind).toBe('repeat');
      expect(host.draft().steps[1].kind).toBe('step');
    });

    it('drops a row error when its row is moved', () => {
      const { q, all, type, click } = setup({ steps: [timeStep(600), timeStep(300)] });
      type(all('duration-time')[0], 'xx');
      expect(all('row-error').length).toBe(1);
      click(q('step-down'));
      expect(all('row-error').length).toBe(0);
    });

    it('a drop at the top level reorders and clears the row and repeat errors', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 3, steps: [timeStep(60)] };
      const { q, all, host, type, drop } = setup({
        steps: [timeStep(600), timeStep(300), block],
      });
      type(all('duration-time')[0], 'xx');
      type(q('repeat-times'), '1');
      expect(all('row-error').length).toBe(1);
      expect(all('block-error').length).toBe(1);

      drop(0, 1);
      expect(host.draft().steps.map((s) => (s.kind === 'step' ? s.duration : s.kind))).toEqual([
        { type: 'time', value: 300 },
        { type: 'time', value: 600 },
        'repeat',
      ]);
      expect(all('row-error').length).toBe(0);
      expect(all('block-error').length).toBe(0);
      // il testo non valido non resta nella riga spostata
      expect(all('duration-time').map((i) => (i as HTMLInputElement).value)).toEqual([
        '5:00',
        '10:00',
        '1:00',
      ]);
    });

    it('a drop inside a block reorders its steps and clears the row errors', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 2, steps: [timeStep(60), timeStep(120)] };
      const { q, all, host, type, drop } = setup({ steps: [block] });
      type(q('block-steps').querySelector('[data-testid="duration-time"]') as HTMLElement, '5:7');
      expect(all('row-error').length).toBe(1);

      drop(0, 1, 0);
      expect((host.draft().steps[0] as RepeatBlock).steps.map((s) => s.duration)).toEqual([
        { type: 'time', value: 120 },
        { type: 'time', value: 60 },
      ]);
      expect(all('row-error').length).toBe(0);
    });

    it('removes an element and a block', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 2, steps: [timeStep(60), timeStep(30)] };
      const { q, host, click } = setup({ steps: [timeStep(600), block] });
      click(q('block-steps').querySelectorAll<HTMLElement>('[data-testid="step-remove"]')[0]);
      expect((host.draft().steps[1] as RepeatBlock).steps.length).toBe(1);
      click(q('block-remove'));
      expect(host.draft().steps.length).toBe(1);
      click(q('step-remove'));
      expect(host.draft().steps.length).toBe(0);
    });
  });

  describe('totals', () => {
    it('shows the computed duration with the "calcolato" label', () => {
      const { q } = setup({ steps: [timeStep(600), timeStep(300)] });
      expect((q('total-duration') as HTMLInputElement).value).toBe('15:00');
      expect(q('total-duration-mode').textContent).toContain(itJson.workouts.totals.computed);
      expect(q('total-duration-reset')).toBeNull();
    });

    it('a typed duration becomes manual and "usa calcolato" restores it', () => {
      const { q, host, type, click } = setup({ steps: [timeStep(600), timeStep(300)] });
      type(q('total-duration'), '1:00:00');
      expect(host.draft().manualDuration).toBe(3600);
      expect(q('total-duration-mode').textContent).toContain(itJson.workouts.totals.manual);
      expect((q('total-duration') as HTMLInputElement).value).toBe('1:00:00');

      click(q('total-duration-reset'));
      expect(host.draft().manualDuration).toBeNull();
      expect(q('total-duration-mode').textContent).toContain(itJson.workouts.totals.computed);
      expect((q('total-duration') as HTMLInputElement).value).toBe('15:00');
    });

    it('"usa calcolato" after an invalid duration clears the error and shows the computed value', () => {
      const { q, host, type, click } = setup({ steps: [timeStep(600), timeStep(300)] });
      type(q('total-duration'), '1:00:00');
      type(q('total-duration'), '1:60');
      expect(q('total-duration-error')).toBeTruthy();
      expect(host.draft().manualDuration).toBe(3600);

      click(q('total-duration-reset'));
      expect(q('total-duration-error')).toBeNull();
      expect(host.draft().manualDuration).toBeNull();
      expect((q('total-duration') as HTMLInputElement).value).toBe('15:00');
    });

    it('"usa calcolato" after an invalid distance clears the error', () => {
      const distance: Step = { ...timeStep(0), duration: { type: 'distance', value: 1500 } };
      const { q, host, type, click } = setup({ steps: [distance] });
      type(q('total-distance'), '10');
      type(q('total-distance'), 'abc');
      expect(q('total-distance-error')).toBeTruthy();

      click(q('total-distance-reset'));
      expect(q('total-distance-error')).toBeNull();
      expect(host.draft().manualDistance).toBeNull();
      expect((q('total-distance') as HTMLInputElement).value).toBe('1.5');
    });

    it('rejects an invalid manual duration', () => {
      const { q, host, type } = setup({ steps: [timeStep(600)] });
      type(q('total-duration'), 'abc');
      expect(host.draft().manualDuration).toBeNull();
      expect(q('total-duration-error')).toBeTruthy();
    });

    it('computes the distance in km and stores a manual one in metres', () => {
      const distance: Step = { ...timeStep(0), duration: { type: 'distance', value: 1500 } };
      const { q, host, type, click } = setup({ steps: [distance] });
      expect((q('total-distance') as HTMLInputElement).value).toBe('1.5');
      expect(q('total-distance-mode').textContent).toContain(itJson.workouts.totals.computed);

      type(q('total-distance'), '10,1');
      expect(host.draft().manualDistance).toBe(10100);
      expect(q('total-distance-mode').textContent).toContain(itJson.workouts.totals.manual);

      click(q('total-distance-reset'));
      expect(host.draft().manualDistance).toBeNull();
    });

    it('leaves the computed duration empty when the steps are not all time based', () => {
      const lap: Step = { ...timeStep(0), duration: { type: 'lap_button' } };
      const { q } = setup({ steps: [lap] });
      expect((q('total-duration') as HTMLInputElement).value).toBe('');
    });
  });

  describe('input errors exposed to the dialog', () => {
    it('hasInputError follows row, repeat and total errors', () => {
      const block: RepeatBlock = { kind: 'repeat', times: 3, steps: [timeStep(60)] };
      const { q, all, type, editor } = setup({ steps: [timeStep(600), block] });
      expect(editor().hasInputError()).toBe(false);

      type(all('duration-time')[0], 'abc');
      expect(editor().hasInputError()).toBe(true);
      type(all('duration-time')[0], '5:00');
      expect(editor().hasInputError()).toBe(false);

      type(q('repeat-times'), '100');
      expect(editor().hasInputError()).toBe(true);
      type(q('repeat-times'), '4');
      expect(editor().hasInputError()).toBe(false);

      type(q('total-duration'), 'abc');
      expect(editor().hasInputError()).toBe(true);
      type(q('total-duration'), '');
      expect(editor().hasInputError()).toBe(false);
    });
  });

  describe('fields and errors', () => {
    it('updates sport, name and description and counts the description', () => {
      const { q, host, pick, fixture } = setup();
      pick(q('sport'), 'swimming');
      expect(host.draft().sport).toBe('swimming');

      const name = q('name') as HTMLInputElement;
      name.value = 'Fartlek';
      name.dispatchEvent(new Event('input'));
      const description = q('description') as HTMLTextAreaElement;
      description.value = 'abcde';
      description.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(host.draft().name).toBe('Fartlek');
      expect(host.draft().description).toBe('abcde');
      expect(q('description-count').textContent).toContain('5/300');
    });

    it('lists the sports with their translated names', () => {
      const { q } = setup();
      const labels = Array.from(q('sport').querySelectorAll('option')).map((o) =>
        o.textContent?.trim(),
      );
      expect(labels).toContain(itJson.sport.running);
      expect(labels).toContain(itJson.sport.strength);
      expect(labels.length).toBe(7);
    });

    it('shows validation errors only when showErrors is on', () => {
      const { q, host, fixture } = setup({ name: '' });
      expect(q('error-nameRequired')).toBeNull();

      host.showErrors.set(true);
      fixture.detectChanges();
      expect(q('error-nameRequired').textContent).toContain(itJson.workouts.errors.nameRequired);
    });

    it('shows the element-level errors of an empty block when showErrors is on', () => {
      const empty: RepeatBlock = { kind: 'repeat', times: 2, steps: [] };
      const { q, host, fixture } = setup({ name: 'x', steps: [empty] });
      host.showErrors.set(true);
      fixture.detectChanges();
      expect(q('error-repeatSteps')).toBeTruthy();
    });
  });
});
