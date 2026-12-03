import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreatePlannedWorkout, PlannedWorkout, WorkoutInput } from './workout-models';

@Injectable({ providedIn: 'root' })
export class PlannedWorkoutApi {
  private readonly http = inject(HttpClient);

  create(body: CreatePlannedWorkout): Observable<PlannedWorkout> {
    return this.http.post<PlannedWorkout>('/api/planned-workouts', body);
  }

  get(id: number): Observable<PlannedWorkout> {
    return this.http.get<PlannedWorkout>(`/api/planned-workouts/${id}`);
  }

  update(id: number, input: WorkoutInput): Observable<PlannedWorkout> {
    return this.http.put<PlannedWorkout>(`/api/planned-workouts/${id}`, input);
  }

  move(id: number, date: string): Observable<PlannedWorkout> {
    return this.http.patch<PlannedWorkout>(`/api/planned-workouts/${id}`, { date });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`/api/planned-workouts/${id}`);
  }

  linkActivity(id: number, activityId: number): Observable<PlannedWorkout> {
    return this.http.put<PlannedWorkout>(`/api/planned-workouts/${id}/activity`, {
      activity_id: activityId,
    });
  }

  unlinkActivity(id: number): Observable<void> {
    return this.http.delete<void>(`/api/planned-workouts/${id}/activity`);
  }
}
