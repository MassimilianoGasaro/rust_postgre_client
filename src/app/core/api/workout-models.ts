/** Modelli del calendario allenamenti: i nomi dei campi coincidono con il JSON del backend. */

export type Sport =
  'running' | 'cycling' | 'swimming' | 'walking' | 'hiking' | 'strength' | 'other';

export const SPORTS: readonly Sport[] = [
  'running',
  'cycling',
  'swimming',
  'walking',
  'hiking',
  'strength',
  'other',
];

export type StepType = 'warmup' | 'active' | 'recovery' | 'cooldown';

export type StepDuration =
  { type: 'time'; value: number } | { type: 'distance'; value: number } | { type: 'lap_button' };

export type StepTarget =
  | { type: 'none' }
  | { type: 'pace' | 'heart_rate' | 'power' | 'cadence'; min: number; max: number };

export interface Step {
  kind: 'step';
  type: StepType;
  duration: StepDuration;
  target: StepTarget;
}

export interface RepeatBlock {
  kind: 'repeat';
  times: number;
  steps: Step[];
}

export type WorkoutElement = Step | RepeatBlock;

export interface WorkoutInput {
  sport: string;
  name: string;
  description: string | null;
  steps: WorkoutElement[];
  planned_duration_s?: number;
  planned_distance_m?: number;
}

export interface WorkoutTemplateSummary {
  id: number;
  sport: string;
  name: string;
  planned_duration_s: number | null;
  duration_is_manual: boolean;
  planned_distance_m: number | null;
  distance_is_manual: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkoutTemplate extends WorkoutTemplateSummary {
  description: string | null;
  steps: WorkoutElement[];
}

export interface ActivitySummary {
  id: number;
  sport: string;
  name: string | null;
  start_time: string;
  local_date: string;
  elapsed_s: number;
  moving_s: number | null;
  distance_m: number | null;
}

export interface PlannedWorkout {
  id: number;
  athlete_id: number;
  date: string;
  sport: string;
  name: string;
  description: string | null;
  steps: WorkoutElement[];
  planned_duration_s: number | null;
  duration_is_manual: boolean;
  planned_distance_m: number | null;
  distance_is_manual: boolean;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  activity: ActivitySummary | null;
}

export interface CalendarData {
  athlete_id: number;
  timezone: string;
  from: string;
  to: string;
  planned_workouts: PlannedWorkout[];
  unplanned_activities: ActivitySummary[];
}

export type CreatePlannedWorkout = WorkoutInput & { date: string; athlete_id?: number };
