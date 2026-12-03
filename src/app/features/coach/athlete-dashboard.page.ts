import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';
import { CoachLinkApi } from '../../core/api/coach-link-api';
import { errorKey } from '../../core/api/errors';
import { LinkedAthlete } from '../../core/api/models';
import { DashboardComponent } from '../dashboard/dashboard.component';
import type { AthletesNavigationState } from './athletes.page';

/** Pagina /coach/athletes/:id: dashboard in sola lettura di un atleta seguito dal coach. */
@Component({
  selector: 'app-athlete-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DashboardComponent, RouterLink, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    .head {
      max-width: 1100px;
      margin: 0 auto 16px;
    }
    .back {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
      font-size: 13.5px;
    }
    .ui-h1 {
      margin: 0;
    }
    .calendar {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
      margin-top: 4px;
      font-size: 13.5px;
    }
    .ui-alert,
    .ui-muted {
      margin-top: 12px;
    }
  `,
  template: `
    <div class="head">
      <a class="ui-link back" routerLink="/coach/athletes" data-testid="back">{{
        'coach.athlete.back' | transloco
      }}</a>
      @if (athlete(); as a) {
        <h1 class="ui-h1">{{ 'coach.athlete.title' | transloco: { athlete: a.username } }}</h1>
        <a
          class="ui-link calendar"
          routerLink="/calendar"
          [queryParams]="{ athlete: a.id }"
          data-testid="calendar-link"
          >{{ 'coach.athlete.calendar' | transloco }}</a
        >
      }
      @if (error()) {
        <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
          {{ error()! | transloco }}
        </p>
      } @else if (athletes() === null) {
        <p class="ui-muted">{{ 'coach.athlete.loading' | transloco }}</p>
      }
    </div>
    <!-- Un solo elemento chiave: cambiando atleta la dashboard viene ricreata e riparte dai default
         (intervallo, sport, pagina), senza ereditare lo stato dell'atleta precedente. -->
    @for (id of dashboardIds(); track id) {
      <app-dashboard [athleteId]="id" [readOnly]="true" (accessDenied)="deny()" />
    }
  `,
})
export class AthleteDashboardPage {
  private readonly router = inject(Router);
  /** Evita due reindirizzamenti se il 403 arriva sia da statistiche sia dall'elenco. */
  private denied = false;

  /** Id dalla rotta; null se non è un intero positivo. */
  private readonly athleteId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => {
        const raw = params.get('id') ?? '';
        const id = /^\d+$/.test(raw) ? Number(raw) : NaN;
        return Number.isSafeInteger(id) && id > 0 ? id : null;
      }),
    ),
    { initialValue: null },
  );

  protected readonly athletes = signal<LinkedAthlete[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly athlete = computed(
    () => this.athletes()?.find((a) => a.id === this.athleteId()) ?? null,
  );

  /** La dashboard si monta solo per un atleta attivo: niente richieste destinate al 403. */
  protected readonly dashboardIds = computed(() => {
    const athlete = this.athlete();
    return athlete === null ? [] : [athlete.id];
  });

  constructor() {
    inject(CoachLinkApi)
      .athletes()
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({
        next: (athletes) => this.athletes.set(athletes),
        error: (err: unknown) => this.error.set(errorKey(err)),
      });

    // atleta non tra quelli attivi (id non valido, collegamento revocato, ...): accesso negato
    effect(() => {
      if (this.athletes() !== null && this.athlete() === null) this.deny();
    });
  }

  /** Torna all'elenco atleti, che mostra l'avviso "accesso negato" (una volta sola). */
  protected deny(): void {
    if (this.denied) return;
    this.denied = true;
    const state: AthletesNavigationState = { accessDenied: true };
    void this.router.navigate(['/coach/athletes'], { state });
  }
}
