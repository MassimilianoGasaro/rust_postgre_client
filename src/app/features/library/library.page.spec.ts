import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WorkoutTemplate, WorkoutTemplateSummary } from '../../core/api/workout-models';
import { translocoTesting } from '../../testing';
import itJson from '../../../../public/i18n/it.json';
import { LibraryPage } from './library.page';

const LIST = '/api/workout-templates';

const summary = (
  id: number,
  name: string,
  sport = 'running',
  over: Partial<WorkoutTemplateSummary> = {},
): WorkoutTemplateSummary => ({
  id,
  sport,
  name,
  planned_duration_s: 1800,
  duration_is_manual: false,
  planned_distance_m: null,
  distance_is_manual: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...over,
});

const full = (id: number, name: string, sport = 'running'): WorkoutTemplate => ({
  ...summary(id, name, sport),
  description: 'Note',
  steps: [
    {
      kind: 'repeat',
      times: 5,
      steps: [
        {
          kind: 'step',
          type: 'active',
          duration: { type: 'distance', value: 400 },
          target: { type: 'none' },
        },
      ],
    },
  ],
});

const THREE = [
  summary(1, 'Ripetute'),
  summary(2, 'Lungo progressivo'),
  summary(3, 'Fondo ciclismo', 'cycling', { planned_distance_m: 40000 }),
];

function setup(initial: WorkoutTemplateSummary[] | 'skip' = THREE) {
  TestBed.configureTestingModule({
    imports: [LibraryPage, translocoTesting()],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const ctrl = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(LibraryPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  if (initial !== 'skip') {
    ctrl.expectOne(LIST).flush(initial);
    fixture.detectChanges();
  }
  const q = <T extends HTMLElement = HTMLElement>(id: string, root: ParentNode = el): T | null =>
    root.querySelector<T>(`[data-testid="${id}"]`);
  const cards = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="template-card"]'));
  const names = () => cards().map((c) => q('name', c)!.textContent!.trim());
  const type = (value: string) => {
    const input = q<HTMLInputElement>('search')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const pickSport = (value: string) => {
    const select = q<HTMLSelectElement>('sport-filter')!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { fixture, el, ctrl, q, cards, names, type, pickSport };
}

describe('LibraryPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('renders one card per template with name, duration and distance', () => {
    const { cards, names } = setup();
    expect(cards().length).toBe(3);
    expect(names()).toEqual(['Ripetute', 'Lungo progressivo', 'Fondo ciclismo']);
    expect(cards()[0].textContent).toContain('30:00');
    expect(cards()[2].textContent).toContain('40,0 km');
    expect(cards()[2].style.borderLeftColor).toContain('--ui-sport-cycling');
  });

  it('filters by name, case-insensitively', () => {
    const { names, type } = setup();
    type('LUNG');
    expect(names()).toEqual(['Lungo progressivo']);
  });

  it('filters by sport', () => {
    const { names, pickSport } = setup();
    pickSport('cycling');
    expect(names()).toEqual(['Fondo ciclismo']);
    pickSport('');
    expect(names().length).toBe(3);
  });

  it('shows a no-results message when the filters match nothing', () => {
    const { q, type } = setup();
    type('zzz');
    expect(q('no-results')!.textContent).toContain(itJson.library.noResults);
  });

  it('shows the empty state for an empty library', () => {
    const { q, cards } = setup([]);
    expect(q('empty')!.textContent).toContain(itJson.library.empty);
    expect(cards().length).toBe(0);
  });

  it('shows an error alert when the list fails to load', () => {
    const { fixture, q, ctrl } = setup('skip');
    ctrl.expectOne(LIST).flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(q('error')).not.toBeNull();
  });

  it('opens the editor from the card body and from "Modifica", but not twice per click', () => {
    const { fixture, q, cards, ctrl } = setup();
    const dialog = fixture.debugElement.query((d) => d.name === 'app-workout-dialog')
      .componentInstance as { openTemplate: (id: number) => void };
    const spy = vi.spyOn(dialog, 'openTemplate').mockImplementation(() => undefined);

    q('open', cards()[1])!.click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenLastCalledWith(2);

    q('edit', cards()[0])!.click();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenLastCalledWith(1);
    ctrl.verify();
  });

  it('"Duplica" fetches the template, creates "<name> (copia)" with the same steps, then reloads', () => {
    const { fixture, q, cards, ctrl } = setup();
    q('duplicate', cards()[0])!.click();
    ctrl.expectOne(`${LIST}/1`).flush(full(1, 'Ripetute'));

    const post = ctrl.expectOne((r) => r.method === 'POST' && r.url === LIST);
    expect(post.request.body.name).toBe('Ripetute (copia)');
    expect(post.request.body.sport).toBe('running');
    expect(post.request.body.description).toBe('Note');
    expect(post.request.body.steps).toEqual(full(1, 'Ripetute').steps);
    post.flush(full(9, 'Ripetute (copia)'));

    ctrl.expectOne((r) => r.method === 'GET' && r.url === LIST).flush([...THREE, summary(9, 'x')]);
    fixture.detectChanges();
    expect(cards().length).toBe(4);
  });

  it('"Duplica" keeps a 100-character name at 100 characters', () => {
    const long = 'a'.repeat(100);
    const { q, cards, ctrl } = setup([summary(1, long)]);
    q('duplicate', cards()[0])!.click();
    ctrl.expectOne(`${LIST}/1`).flush(full(1, long));
    const post = ctrl.expectOne((r) => r.method === 'POST' && r.url === LIST);
    expect(post.request.body.name).toBe(long);
    expect(post.request.body.name.length).toBe(100);
    post.flush(full(2, long));
    ctrl.expectOne((r) => r.method === 'GET' && r.url === LIST).flush([]);
  });

  it('shows an error alert when duplicating fails', () => {
    const { fixture, q, cards, ctrl } = setup();
    q('duplicate', cards()[0])!.click();
    ctrl
      .expectOne(`${LIST}/1`)
      .flush({ code: 'WORKOUT_TEMPLATE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(q('error')).not.toBeNull();
  });

  it('"Elimina" asks for confirmation, then deletes and reloads', async () => {
    const { fixture, q, cards, ctrl } = setup();
    q('remove', cards()[0])!.click();
    fixture.detectChanges();
    ctrl.expectNone(`${LIST}/1`);

    const host = q('library-delete-confirm')!;
    q('confirm-ok', host)!.click();
    await fixture.whenStable();

    ctrl.expectOne((r) => r.method === 'DELETE' && r.url === `${LIST}/1`).flush(null);
    ctrl.expectOne((r) => r.method === 'GET' && r.url === LIST).flush(THREE.slice(1));
    fixture.detectChanges();
    expect(cards().length).toBe(2);
  });

  it('"Elimina" does nothing when the confirmation is cancelled', async () => {
    const { fixture, q, cards, ctrl } = setup();
    q('remove', cards()[0])!.click();
    fixture.detectChanges();
    q('confirm-cancel', q('library-delete-confirm')!)!.click();
    await fixture.whenStable();
    ctrl.expectNone((r) => r.method === 'DELETE');
    expect(cards().length).toBe(3);
  });

  it('reloads the list after the dialog reports a change', () => {
    const { fixture, ctrl } = setup();
    const dialog = fixture.debugElement.query((d) => d.name === 'app-workout-dialog')
      .componentInstance as { changed: { emit: () => void } };
    dialog.changed.emit();
    ctrl.expectOne((r) => r.method === 'GET' && r.url === LIST).flush(THREE);
  });
});
