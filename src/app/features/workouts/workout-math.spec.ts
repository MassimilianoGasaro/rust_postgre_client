import { describe, expect, it } from 'vitest';
import { RepeatBlock, Step, StepDuration, WorkoutElement } from '../../core/api/workout-models';
import {
  cadenceUnit,
  computedTotals,
  distanceToMeters,
  draftFrom,
  draftToInput,
  emptyDraft,
  formatClock,
  newRepeat,
  newStep,
  normalizeTarget,
  paceToSecPerKm,
  paceUnit,
  parseClock,
  secPerKmToPace,
  sportIcon,
  validateDraft,
} from './workout-math';

function step(duration: StepDuration, type: Step['type'] = 'active'): Step {
  return { kind: 'step', type, duration, target: { type: 'none' } };
}

function repeat(times: number, steps: Step[]): RepeatBlock {
  return { kind: 'repeat', times, steps };
}

describe('computedTotals', () => {
  it('con foglia miste non ha totali', () => {
    const steps: WorkoutElement[] = [
      step({ type: 'time', value: 900 }, 'warmup'),
      repeat(6, [
        step({ type: 'distance', value: 1000 }),
        step({ type: 'time', value: 120 }, 'recovery'),
      ]),
    ];
    expect(computedTotals(steps)).toEqual({ duration_s: null, distance_m: null });
  });

  it('somma la durata quando tutti i foglia sono a tempo, blocchi x times', () => {
    const steps: WorkoutElement[] = [
      step({ type: 'time', value: 900 }),
      repeat(3, [step({ type: 'time', value: 60 }), step({ type: 'time', value: 30 })]),
    ];
    expect(computedTotals(steps)).toEqual({ duration_s: 1170, distance_m: null });
  });

  it('somma la distanza quando tutti i foglia sono a distanza', () => {
    const steps: WorkoutElement[] = [
      step({ type: 'distance', value: 2000 }),
      repeat(6, [step({ type: 'distance', value: 1000 })]),
    ];
    expect(computedTotals(steps)).toEqual({ duration_s: null, distance_m: 8000 });
  });

  it('lista vuota: entrambi null', () => {
    expect(computedTotals([])).toEqual({ duration_s: null, distance_m: null });
  });

  it('un lap_button annulla entrambi i totali', () => {
    const steps: WorkoutElement[] = [
      step({ type: 'time', value: 600 }),
      step({ type: 'lap_button' }),
    ];
    expect(computedTotals(steps)).toEqual({ duration_s: null, distance_m: null });
  });
});

describe('parseClock / formatClock', () => {
  it('accetta m:ss, mm:ss e h:mm:ss', () => {
    expect(parseClock('15:00')).toBe(900);
    expect(parseClock('1:05:30')).toBe(3930);
    expect(parseClock('4:05')).toBe(245);
  });

  it('rifiuta formati e valori non validi', () => {
    expect(parseClock('5:7')).toBeNull();
    expect(parseClock('1:60')).toBeNull();
    expect(parseClock('abc')).toBeNull();
    expect(parseClock('')).toBeNull();
    expect(parseClock('0:00')).toBeNull();
    expect(parseClock('1:5:30')).toBeNull();
    expect(parseClock('1:60:30')).toBeNull();
  });

  it('formatta m:ss sotto l ora e h:mm:ss da un ora', () => {
    expect(formatClock(245)).toBe('4:05');
    expect(formatClock(3930)).toBe('1:05:30');
    expect(formatClock(3600)).toBe('1:00:00');
    expect(formatClock(59)).toBe('0:59');
  });
});

describe('conversioni', () => {
  it('ritmo per 100 m <-> secondi al km', () => {
    expect(paceToSecPerKm(105, '100m')).toBe(1050);
    expect(secPerKmToPace(1050, '100m')).toBe(105);
    expect(paceToSecPerKm(300, 'km')).toBe(300);
    expect(secPerKmToPace(300, 'km')).toBe(300);
    expect(secPerKmToPace(1054, '100m')).toBe(105);
  });

  it('unita di ritmo e cadenza per sport', () => {
    expect(paceUnit('swimming')).toBe('100m');
    expect(paceUnit('running')).toBe('km');
    expect(paceUnit('whatever')).toBe('km');
    expect(cadenceUnit('running')).toBe('spm');
    expect(cadenceUnit('walking')).toBe('spm');
    expect(cadenceUnit('hiking')).toBe('spm');
    expect(cadenceUnit('cycling')).toBe('rpm');
    expect(cadenceUnit('other')).toBe('rpm');
  });

  it('distanza in metri', () => {
    expect(distanceToMeters(5, 'km')).toBe(5000);
    expect(distanceToMeters(400, 'm')).toBe(400);
  });
});

describe('normalizeTarget', () => {
  it('scambia min e max se invertiti', () => {
    expect(normalizeTarget({ type: 'pace', min: 250, max: 240 })).toEqual({
      type: 'pace',
      min: 240,
      max: 250,
    });
  });

  it('lascia invariati target ordinati e none', () => {
    expect(normalizeTarget({ type: 'power', min: 100, max: 200 })).toEqual({
      type: 'power',
      min: 100,
      max: 200,
    });
    expect(normalizeTarget({ type: 'none' })).toEqual({ type: 'none' });
  });
});

describe('validateDraft', () => {
  const ok = () => ({ ...emptyDraft(), name: 'Lento' });

  it('bozza valida: nessun errore', () => {
    expect(validateDraft(ok())).toEqual([]);
  });

  it('sport mancante', () => {
    expect(validateDraft({ ...ok(), sport: '' })).toContain('workouts.errors.sportRequired');
  });

  it('nome vuoto o solo spazi', () => {
    expect(validateDraft({ ...ok(), name: '   ' })).toContain('workouts.errors.nameRequired');
  });

  it('nome oltre 100 caratteri', () => {
    expect(validateDraft({ ...ok(), name: 'a'.repeat(101) })).toContain(
      'workouts.errors.nameTooLong',
    );
    expect(validateDraft({ ...ok(), name: 'a'.repeat(100) })).toEqual([]);
  });

  it('descrizione oltre 300 caratteri', () => {
    expect(validateDraft({ ...ok(), description: 'a'.repeat(301) })).toContain(
      'workouts.errors.descriptionTooLong',
    );
    expect(validateDraft({ ...ok(), description: 'a'.repeat(300) })).toEqual([]);
  });

  it('piu di 50 elementi', () => {
    const steps = Array.from({ length: 51 }, () => newStep());
    expect(validateDraft({ ...ok(), steps })).toContain('workouts.errors.tooManyElements');
    expect(validateDraft({ ...ok(), steps: steps.slice(0, 50) })).toEqual([]);
  });

  it('ripetizioni fuori da 2-99', () => {
    for (const times of [1, 100, 2.5]) {
      expect(validateDraft({ ...ok(), steps: [repeat(times, [newStep()])] })).toContain(
        'workouts.errors.repeatTimes',
      );
    }
    expect(validateDraft({ ...ok(), steps: [repeat(99, [newStep()])] })).toEqual([]);
  });

  it('step per blocco fuori da 1-20', () => {
    expect(validateDraft({ ...ok(), steps: [repeat(2, [])] })).toContain(
      'workouts.errors.repeatSteps',
    );
    const many = Array.from({ length: 21 }, () => newStep());
    expect(validateDraft({ ...ok(), steps: [repeat(2, many)] })).toContain(
      'workouts.errors.repeatSteps',
    );
    expect(validateDraft({ ...ok(), steps: [repeat(2, many.slice(0, 20))] })).toEqual([]);
  });

  it('durata o obiettivo non positivi o non finiti', () => {
    expect(validateDraft({ ...ok(), steps: [step({ type: 'time', value: 0 })] })).toContain(
      'workouts.errors.stepValue',
    );
    expect(validateDraft({ ...ok(), steps: [step({ type: 'distance', value: -5 })] })).toContain(
      'workouts.errors.stepValue',
    );
    expect(
      validateDraft({ ...ok(), steps: [step({ type: 'time', value: Number.NaN })] }),
    ).toContain('workouts.errors.stepValue');
    const badTarget: Step = {
      ...step({ type: 'time', value: 60 }),
      target: { type: 'pace', min: 0, max: 300 },
    };
    expect(validateDraft({ ...ok(), steps: [badTarget] })).toContain('workouts.errors.stepValue');
    const inRepeat = repeat(2, [step({ type: 'time', value: 0 })]);
    expect(validateDraft({ ...ok(), steps: [inRepeat] })).toContain('workouts.errors.stepValue');
  });

  it('lap_button e valido', () => {
    expect(validateDraft({ ...ok(), steps: [step({ type: 'lap_button' })] })).toEqual([]);
  });

  it('totali manuali non positivi', () => {
    expect(validateDraft({ ...ok(), manualDuration: 0 })).toContain('workouts.errors.manualTotal');
    expect(validateDraft({ ...ok(), manualDistance: -1 })).toContain('workouts.errors.manualTotal');
    expect(validateDraft({ ...ok(), manualDuration: 3600, manualDistance: 10000 })).toEqual([]);
  });

  it('ogni chiave compare una sola volta', () => {
    const errors = validateDraft({
      ...ok(),
      steps: [
        step({ type: 'time', value: 0 }),
        step({ type: 'time', value: 0 }),
        repeat(1, []),
        repeat(1, []),
      ],
      manualDuration: 0,
      manualDistance: 0,
    });
    expect(new Set(errors).size).toBe(errors.length);
    expect(errors).toEqual([
      'workouts.errors.repeatTimes',
      'workouts.errors.repeatSteps',
      'workouts.errors.stepValue',
      'workouts.errors.manualTotal',
    ]);
  });
});

describe('draftToInput', () => {
  it('senza totali manuali non include i campi planned_*', () => {
    const input = draftToInput({ ...emptyDraft(), name: ' Lento ' });
    expect(input.name).toBe('Lento');
    expect('planned_duration_s' in input).toBe(false);
    expect('planned_distance_m' in input).toBe(false);
  });

  it('include i totali manuali', () => {
    const input = draftToInput({
      ...emptyDraft(),
      name: 'Lungo',
      manualDistance: 12000,
      manualDuration: 3600,
    });
    expect(input.planned_distance_m).toBe(12000);
    expect(input.planned_duration_s).toBe(3600);
  });

  it('descrizione vuota diventa null, altrimenti trim', () => {
    expect(draftToInput({ ...emptyDraft(), name: 'x', description: '  ' }).description).toBeNull();
    expect(draftToInput({ ...emptyDraft(), name: 'x', description: ' ciao ' }).description).toBe(
      'ciao',
    );
  });

  it('normalizza i target, anche nei blocchi', () => {
    const s: Step = {
      ...step({ type: 'time', value: 60 }),
      target: { type: 'pace', min: 250, max: 240 },
    };
    const input = draftToInput({
      ...emptyDraft(),
      name: 'x',
      steps: [s, repeat(2, [s])],
    });
    const first = input.steps[0] as Step;
    const block = input.steps[1] as RepeatBlock;
    expect(first.target).toEqual({ type: 'pace', min: 240, max: 250 });
    expect(block.steps[0].target).toEqual({ type: 'pace', min: 240, max: 250 });
  });
});

describe('draftFrom', () => {
  const planned = {
    sport: 'cycling',
    name: 'Fondo',
    description: null,
    steps: [newStep()],
    planned_duration_s: 3600,
    duration_is_manual: false,
    planned_distance_m: 40000,
    distance_is_manual: true,
  };

  it('i totali sono manuali solo se il flag e true', () => {
    const d = draftFrom(planned);
    expect(d.manualDuration).toBeNull();
    expect(d.manualDistance).toBe(40000);
  });

  it('descrizione null diventa stringa vuota', () => {
    expect(draftFrom(planned).description).toBe('');
    expect(draftFrom({ ...planned, description: 'note' }).description).toBe('note');
  });

  it('copia sport, nome e step', () => {
    const d = draftFrom(planned);
    expect(d.sport).toBe('cycling');
    expect(d.name).toBe('Fondo');
    expect(d.steps).toEqual(planned.steps);
  });
});

describe('costruttori e icone', () => {
  it('newStep, newRepeat ed emptyDraft', () => {
    expect(newStep()).toEqual({
      kind: 'step',
      type: 'active',
      duration: { type: 'time', value: 600 },
      target: { type: 'none' },
    });
    const r = newRepeat();
    expect(r.kind).toBe('repeat');
    expect(r.times).toBe(2);
    expect(r.steps).toEqual([newStep()]);
    expect(emptyDraft()).toEqual({
      sport: 'running',
      name: '',
      description: '',
      steps: [newStep()],
      manualDuration: null,
      manualDistance: null,
    });
  });

  it('sportIcon mappa gli sport e ripiega su sport-other', () => {
    expect(sportIcon('running')).toBe('sport-running');
    expect(sportIcon('cycling')).toBe('sport-cycling');
    expect(sportIcon('swimming')).toBe('sport-swimming');
    expect(sportIcon('walking')).toBe('sport-walking');
    expect(sportIcon('hiking')).toBe('sport-hiking');
    expect(sportIcon('strength')).toBe('sport-strength');
    expect(sportIcon('other')).toBe('sport-other');
    expect(sportIcon('skiing')).toBe('sport-other');
  });
});
