import {
  RepeatBlock,
  Sport,
  SPORTS,
  Step,
  StepTarget,
  WorkoutElement,
  WorkoutInput,
} from '../../core/api/workout-models';
import { IconName } from '../../shared/icon.component';

/** Logica pura degli allenamenti: totali, conversioni, validazione e (de)serializzazione della bozza. */

export type PaceUnit = 'km' | '100m';
export type CadenceUnit = 'spm' | 'rpm';

export interface WorkoutDraft {
  sport: string;
  name: string;
  description: string;
  steps: WorkoutElement[];
  manualDuration: number | null;
  manualDistance: number | null;
}

const MAX_NAME = 100;
const MAX_DESCRIPTION = 300;
const MAX_ELEMENTS = 50;
const MIN_REPEAT_TIMES = 2;
const MAX_REPEAT_TIMES = 99;
const MIN_REPEAT_STEPS = 1;
const MAX_REPEAT_STEPS = 20;

/** Totali calcolati come nel backend: foglia sommate (blocchi x times); null se i foglia non sono omogenei. */
export function computedTotals(steps: WorkoutElement[]): {
  duration_s: number | null;
  distance_m: number | null;
} {
  const leaves: { step: Step; factor: number }[] = [];
  for (const el of steps) {
    if (el.kind === 'repeat') {
      for (const s of el.steps) leaves.push({ step: s, factor: el.times });
    } else {
      leaves.push({ step: el, factor: 1 });
    }
  }
  if (leaves.length === 0) return { duration_s: null, distance_m: null };

  const sumOf = (type: 'time' | 'distance'): number | null => {
    let total = 0;
    for (const { step, factor } of leaves) {
      if (step.duration.type !== type) return null;
      total += step.duration.value * factor;
    }
    return total;
  };
  return { duration_s: sumOf('time'), distance_m: sumOf('distance') };
}

/** `m:ss`, `mm:ss` o `h:mm:ss` -> secondi (> 0), altrimenti null. */
export function parseClock(text: string): number | null {
  const m = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(text.trim());
  if (!m) return null;
  const seconds =
    m[3] === undefined
      ? Number(m[1]) * 60 + Number(m[2])
      : Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return seconds > 0 ? seconds : null;
}

export function formatClock(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function paceUnit(sport: string): PaceUnit {
  return sport === 'swimming' ? '100m' : 'km';
}

export function paceToSecPerKm(seconds: number, unit: PaceUnit): number {
  return unit === '100m' ? seconds * 10 : seconds;
}

export function secPerKmToPace(secPerKm: number, unit: PaceUnit): number {
  return Math.round(unit === '100m' ? secPerKm / 10 : secPerKm);
}

export function cadenceUnit(sport: string): CadenceUnit {
  return sport === 'running' || sport === 'walking' || sport === 'hiking' ? 'spm' : 'rpm';
}

export function distanceToMeters(value: number, unit: 'm' | 'km'): number {
  return unit === 'km' ? value * 1000 : value;
}

/** Scambia min e max se invertiti (nessun errore sull'ordine). */
export function normalizeTarget(t: StepTarget): StepTarget {
  if (t.type === 'none' || t.min <= t.max) return t;
  return { ...t, min: t.max, max: t.min };
}

function isPositive(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

function stepHasBadValue(s: Step): boolean {
  if (s.duration.type !== 'lap_button' && !isPositive(s.duration.value)) return true;
  return s.target.type !== 'none' && !(isPositive(s.target.min) && isPositive(s.target.max));
}

/** Chiavi transloco `workouts.errors.*`, senza duplicati, in ordine stabile; vuoto = valido. */
export function validateDraft(d: WorkoutDraft): string[] {
  const errors = new Set<string>();
  const add = (key: string) => errors.add(`workouts.errors.${key}`);

  if (d.sport.trim() === '') add('sportRequired');
  const name = d.name.trim();
  if (name.length === 0) add('nameRequired');
  else if (name.length > MAX_NAME) add('nameTooLong');
  if (d.description.trim().length > MAX_DESCRIPTION) add('descriptionTooLong');
  if (d.steps.length > MAX_ELEMENTS) add('tooManyElements');

  let badRepeatTimes = false;
  let badRepeatSteps = false;
  let badValue = false;
  for (const el of d.steps) {
    if (el.kind === 'repeat') {
      if (!Number.isInteger(el.times) || el.times < MIN_REPEAT_TIMES || el.times > MAX_REPEAT_TIMES)
        badRepeatTimes = true;
      if (el.steps.length < MIN_REPEAT_STEPS || el.steps.length > MAX_REPEAT_STEPS)
        badRepeatSteps = true;
      if (el.steps.some(stepHasBadValue)) badValue = true;
    } else if (stepHasBadValue(el)) {
      badValue = true;
    }
  }
  if (badRepeatTimes) add('repeatTimes');
  if (badRepeatSteps) add('repeatSteps');
  if (badValue) add('stepValue');

  if (
    (d.manualDuration !== null && !isPositive(d.manualDuration)) ||
    (d.manualDistance !== null && !isPositive(d.manualDistance))
  )
    add('manualTotal');

  return [...errors];
}

function normalizeStep(s: Step): Step {
  return { ...s, target: normalizeTarget(s.target) };
}

export function draftToInput(d: WorkoutDraft): WorkoutInput {
  const description = d.description.trim();
  const input: WorkoutInput = {
    sport: d.sport,
    name: d.name.trim(),
    description: description === '' ? null : description,
    steps: d.steps.map((el) =>
      el.kind === 'repeat' ? { ...el, steps: el.steps.map(normalizeStep) } : normalizeStep(el),
    ),
  };
  if (d.manualDuration !== null) input.planned_duration_s = d.manualDuration;
  if (d.manualDistance !== null) input.planned_distance_m = d.manualDistance;
  return input;
}

export function draftFrom(w: {
  sport: string;
  name: string;
  description: string | null;
  steps: WorkoutElement[];
  planned_duration_s: number | null;
  duration_is_manual: boolean;
  planned_distance_m: number | null;
  distance_is_manual: boolean;
}): WorkoutDraft {
  return {
    sport: w.sport,
    name: w.name,
    description: w.description ?? '',
    steps: w.steps,
    manualDuration: w.duration_is_manual ? w.planned_duration_s : null,
    manualDistance: w.distance_is_manual ? w.planned_distance_m : null,
  };
}

export function newStep(): Step {
  return {
    kind: 'step',
    type: 'active',
    duration: { type: 'time', value: 600 },
    target: { type: 'none' },
  };
}

export function newRepeat(): RepeatBlock {
  return { kind: 'repeat', times: 2, steps: [newStep()] };
}

export function emptyDraft(): WorkoutDraft {
  return {
    sport: 'running',
    name: '',
    description: '',
    steps: [newStep()],
    manualDuration: null,
    manualDistance: null,
  };
}

export function sportIcon(sport: string): IconName {
  return (SPORTS as readonly string[]).includes(sport)
    ? (`sport-${sport as Sport}` as IconName)
    : 'sport-other';
}
