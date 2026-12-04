import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CalendarData } from './workout-models';
import { toParams } from './http-params';

@Injectable({ providedIn: 'root' })
export class CalendarApi {
  private readonly http = inject(HttpClient);

  /** Calendario dell'atleta nell'intervallo `from`..`to` (YYYY-MM-DD); `athleteId` nullo = utente corrente. */
  get(from: string, to: string, athleteId?: number | null): Observable<CalendarData> {
    return this.http.get<CalendarData>('/api/calendar', {
      params: toParams({ from, to, athlete_id: athleteId }),
    });
  }
}
