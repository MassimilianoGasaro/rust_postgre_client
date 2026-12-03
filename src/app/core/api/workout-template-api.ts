import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { WorkoutInput, WorkoutTemplate, WorkoutTemplateSummary } from './workout-models';

@Injectable({ providedIn: 'root' })
export class WorkoutTemplateApi {
  private readonly http = inject(HttpClient);

  list(): Observable<WorkoutTemplateSummary[]> {
    return this.http.get<WorkoutTemplateSummary[]>('/api/workout-templates');
  }

  get(id: number): Observable<WorkoutTemplate> {
    return this.http.get<WorkoutTemplate>(`/api/workout-templates/${id}`);
  }

  create(input: WorkoutInput): Observable<WorkoutTemplate> {
    return this.http.post<WorkoutTemplate>('/api/workout-templates', input);
  }

  update(id: number, input: WorkoutInput): Observable<WorkoutTemplate> {
    return this.http.put<WorkoutTemplate>(`/api/workout-templates/${id}`, input);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`/api/workout-templates/${id}`);
  }
}
