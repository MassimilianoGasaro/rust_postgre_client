import { ActivitySummary, CalendarData, PlannedWorkout } from '../../core/api/workout-models';
import { parseIsoDate, toIsoDate } from '../../core/time/dates';

/** Data ISO valida -> `Date` locale; input non valido: eccezione (errore di programmazione). */
function parseOrThrow(iso: string): Date {
  const date = parseIsoDate(iso);
  if (date === null) throw new Error(`Invalid ISO date: ${iso}`);
  return date;
}

/** `iso` spostata di `n` giorni (aritmetica sul calendario locale, immune al cambio d'ora). */
export function addDays(iso: string, n: number): string {
  const d = parseOrThrow(iso);
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Lunedì della settimana che contiene `iso`. */
export function weekStart(iso: string): string {
  const day = parseOrThrow(iso).getDay(); // 0 = domenica
  return addDays(iso, -((day + 6) % 7));
}

/** Tutte le date da `from` a `to`, estremi inclusi. */
export function daysInRange(from: string, to: string): string[] {
  const result: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) result.push(d);
  return result;
}

export interface CalendarDay {
  date: string;
  planned: PlannedWorkout[];
  unplanned: ActivitySummary[];
}

/** Un giorno per ogni data dell'intervallo; i pianificati restano nell'ordine dell'API. */
export function buildDays(data: CalendarData | null, from: string, to: string): CalendarDay[] {
  const planned = data?.planned_workouts ?? [];
  const unplanned = data?.unplanned_activities ?? [];
  return daysInRange(from, to).map((date) => ({
    date,
    planned: planned.filter((w) => w.date === date),
    unplanned: unplanned.filter((a) => a.local_date === date),
  }));
}

export interface WeekTotals {
  plannedDuration_s: number;
  plannedDistance_m: number;
  doneDuration_s: number;
  doneDistance_m: number;
}

const activitySeconds = (a: ActivitySummary) => a.moving_s ?? a.elapsed_s;

export function weekTotals(days: CalendarDay[]): WeekTotals {
  const totals: WeekTotals = {
    plannedDuration_s: 0,
    plannedDistance_m: 0,
    doneDuration_s: 0,
    doneDistance_m: 0,
  };
  const addDone = (a: ActivitySummary) => {
    totals.doneDuration_s += activitySeconds(a);
    totals.doneDistance_m += a.distance_m ?? 0;
  };
  for (const day of days) {
    for (const w of day.planned) {
      totals.plannedDuration_s += w.planned_duration_s ?? 0;
      totals.plannedDistance_m += w.planned_distance_m ?? 0;
      if (w.activity) addDone(w.activity);
    }
    day.unplanned.forEach(addDone);
  }
  return totals;
}

export type CardState = 'done' | 'missed' | 'planned';

export function cardState(w: PlannedWorkout, today: string): CardState {
  if (w.activity) return 'done';
  return w.date < today ? 'missed' : 'planned';
}

/** Copia con il pianificato `id` spostato a `date`; lo spostamento scollega l'attività. */
export function moveWorkout(data: CalendarData, id: number, date: string): CalendarData {
  return {
    ...data,
    planned_workouts: data.planned_workouts.map((w) =>
      w.id === id ? { ...w, date, activity: null } : w,
    ),
  };
}

/**
 * Attività proponibili con "Cambia attività" per un allenamento pianificato: quelle del suo giorno
 * non pianificate, più quelle collegate ad altri pianificati dello stesso giorno.
 */
export function dayActivities(
  data: CalendarData | null,
  workout: PlannedWorkout,
): ActivitySummary[] {
  return [
    ...(data?.unplanned_activities ?? []).filter((a) => a.local_date === workout.date),
    ...(data?.planned_workouts ?? [])
      .filter((w) => w.date === workout.date && w.id !== workout.id && w.activity)
      .map((w) => w.activity!),
  ];
}
