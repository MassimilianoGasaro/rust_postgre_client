import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { NgxEchartsDirective } from 'ngx-echarts';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { ActivityApi } from '../../../core/api/activity-api';
import { errorKey } from '../../../core/api/errors';
import { Activity, DateRange, Me } from '../../../core/api/models';
import { UserApi } from '../../../core/api/user-api';
import { CHART_THEME, ChartContext } from '../dashboard-charts';
import {
  bandOption,
  efficiencyOption,
  enduranceOption,
  formatEfficiency,
  formatMetric,
  paceHrOption,
} from './fitness-charts';
import {
  DEFAULT_BAND,
  HrBand,
  Kpi,
  bucketize,
  fitnessKpis,
  fitnessSportFor,
  granularityFor,
  hrBandFromProfile,
  metricFor,
  toPoints,
} from './fitness-metrics';

type Load =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ok'; data: Activity[] }
  | { state: 'error'; key: string };

/** Limiti plausibili per una fascia di FC inserita a mano. */
const HR_MIN = 40;
const HR_MAX = 230;

interface KpiView {
  /** Chiave Transloco dell'etichetta e relativi parametri */
  label: string;
  params: Record<string, unknown>;
  value: string;
  delta: string | null;
  /** Il cambiamento va nella direzione buona per l'atleta? `null` = nessun cambiamento. */
  good: boolean | null;
}

/**
 * Sezione "Forma fisica": incrocia FC media e velocità delle attività del periodo
 * (passo/efficienza a parità di battito, resistenza nella fascia scelta).
 */
@Component({
  selector: 'app-fitness-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgxEchartsDirective, RouterLink, TranslocoPipe],
  styles: `
    :host {
      display: block;
      margin-top: 28px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .band {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12.5px;
      color: var(--ui-text-muted);
    }
    .band input {
      box-sizing: border-box;
      width: 72px;
      height: 34px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-input);
      color: var(--ui-text);
      font: inherit;
      font-size: 13.5px;
    }
    .band input:focus {
      outline: 0;
      border-color: var(--ui-accent);
      box-shadow: 0 0 0 3px var(--ui-accent-ring);
    }
    .scope {
      margin-top: 4px;
    }
    .ui-progress,
    .ui-alert,
    .ui-empty {
      margin-top: 12px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .label {
      font-size: 12px;
      font-weight: 500;
      color: var(--ui-text-muted);
    }
    .value {
      margin-top: 4px;
      font-size: 22px;
      font-weight: 650;
      letter-spacing: -0.02em;
      color: var(--ui-text-strong);
    }
    .delta {
      margin-top: 2px;
      font-size: 12px;
      color: var(--ui-text-muted);
    }
    .delta.good {
      color: #4ade80;
    }
    .delta.bad {
      color: var(--ui-danger);
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 10px;
    }
    h3 {
      margin: 0;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ui-text-strong);
    }
    .hint {
      margin: 2px 0 8px;
    }
    .chart {
      height: 280px;
    }
    @media (max-width: 800px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  template: `
    <section data-testid="fitness">
      <div class="head">
        <h2 class="ui-h2">{{ 'dashboard.fitness.title' | transloco }}</h2>
        @if (sport(); as s) {
          <div
            class="band"
            role="group"
            [attr.aria-label]="'dashboard.fitness.band.label' | transloco"
          >
            <span aria-hidden="true">{{ 'dashboard.fitness.band.label' | transloco }}</span>
            <input
              type="number"
              [attr.aria-label]="'dashboard.fitness.band.min' | transloco"
              inputmode="numeric"
              data-testid="band-min"
              [value]="band().min"
              (change)="onBand('min', $any($event.target))"
            />
            <span aria-hidden="true">–</span>
            <input
              type="number"
              [attr.aria-label]="'dashboard.fitness.band.max' | transloco"
              inputmode="numeric"
              data-testid="band-max"
              [value]="band().max"
              (change)="onBand('max', $any($event.target))"
            />
          </div>
        }
      </div>

      @if (sport(); as s) {
        <p class="ui-muted scope" data-testid="fitness-scope">
          {{ 'dashboard.fitness.scope' | transloco: { sport: ('sport.' + s | transloco) } }}
          ·
          {{
            (profileBand() ? 'dashboard.fitness.band.fromProfile' : 'dashboard.fitness.band.manual')
              | transloco
          }}
        </p>

        @switch (load().state) {
          @case ('loading') {
            <div
              class="ui-progress"
              role="progressbar"
              [attr.aria-label]="'dashboard.loading' | transloco"
            ></div>
          }
          @case ('error') {
            <p class="ui-alert ui-alert--error" role="alert" data-testid="fitness-error">
              {{ errorText() | transloco }}
            </p>
          }
          @case ('ok') {
            @if (points().length < 2) {
              @if (noConsent()) {
                <p class="ui-empty" data-testid="fitness-no-consent">
                  {{ 'dashboard.fitness.noConsent' | transloco }}
                  <a class="ui-link" routerLink="/profile">{{
                    'dashboard.fitness.noConsentLink' | transloco
                  }}</a>
                </p>
              } @else {
                <p class="ui-empty" data-testid="fitness-empty">
                  {{ 'dashboard.fitness.empty' | transloco }}
                </p>
              }
            } @else {
              <section class="kpis" data-testid="fitness-kpis">
                @for (k of kpis(); track k.label) {
                  <div class="ui-panel">
                    <div class="label">{{ k.label | transloco: k.params }}</div>
                    <div class="value">{{ k.value }}</div>
                    @if (k.delta !== null) {
                      <div
                        class="delta"
                        [class.good]="k.good === true"
                        [class.bad]="k.good === false"
                      >
                        {{ k.delta }} {{ 'dashboard.fitness.kpi.vsFirstHalf' | transloco }}
                      </div>
                    }
                  </div>
                }
              </section>

              <section class="grid">
                <div class="ui-panel">
                  <h3>{{ 'dashboard.fitness.efficiency.title' | transloco }}</h3>
                  <p class="ui-muted hint">{{ 'dashboard.fitness.efficiency.hint' | transloco }}</p>
                  <div
                    echarts
                    class="chart"
                    [theme]="chartTheme"
                    data-testid="chart-efficiency"
                    [options]="efficiencyOptions()"
                  ></div>
                </div>
                <div class="ui-panel">
                  <h3>{{ 'dashboard.fitness.paceHr.title.' + metric() | transloco }}</h3>
                  <p class="ui-muted hint">
                    {{ 'dashboard.fitness.paceHr.hint.' + metric() | transloco }}
                  </p>
                  <div
                    echarts
                    class="chart"
                    [theme]="chartTheme"
                    data-testid="chart-pace-hr"
                    [options]="paceHrOptions()"
                  ></div>
                </div>
                <div class="ui-panel">
                  <h3>{{ 'dashboard.fitness.band.title.' + metric() | transloco: band() }}</h3>
                  <p class="ui-muted hint">
                    {{ 'dashboard.fitness.band.hint.' + metric() | transloco }}
                  </p>
                  <div
                    echarts
                    class="chart"
                    [theme]="chartTheme"
                    data-testid="chart-band"
                    [options]="bandOptions()"
                  ></div>
                </div>
                <div class="ui-panel">
                  <h3>{{ 'dashboard.fitness.endurance.title' | transloco: band() }}</h3>
                  <p class="ui-muted hint">{{ 'dashboard.fitness.endurance.hint' | transloco }}</p>
                  <div
                    echarts
                    class="chart"
                    [theme]="chartTheme"
                    data-testid="chart-endurance"
                    [options]="enduranceOptions()"
                  ></div>
                </div>
              </section>
            }
          }
        }
      } @else {
        <p class="ui-empty" data-testid="fitness-unsupported">
          {{ 'dashboard.fitness.unsupported' | transloco }}
        </p>
      }
    </section>
  `,
})
export class FitnessSectionComponent {
  readonly range = input.required<DateRange>();
  /** Filtro sport della dashboard (`all` = tutti). */
  readonly sportFilter = input.required<string>();
  /** Atleta mostrato (vista coach); `null` = utente corrente. */
  readonly athleteId = input<number | null>(null);
  /** Lingua e traduzioni per i grafici (ricalcolato dalla dashboard al cambio lingua). */
  readonly ctx = input.required<ChartContext>();

  private readonly activityApi = inject(ActivityApi);
  protected readonly chartTheme = CHART_THEME;
  private readonly userApi = inject(UserApi);

  protected readonly sport = computed(() => fitnessSportFor(this.sportFilter()));
  protected readonly metric = computed(() => {
    const s = this.sport();
    return s === null ? 'pace' : metricFor(s);
  });

  /** Profilo dell'utente corrente: solo per l'utente corrente (il coach non legge il profilo dell'atleta). */
  private readonly me = toSignal(
    toObservable(this.athleteId).pipe(
      switchMap((id) =>
        id !== null
          ? of(null)
          : this.userApi.me().pipe(
              map((me): Me | null => me),
              catchError(() => of(null)),
            ),
      ),
    ),
    { initialValue: null },
  );

  /** Zona 2 dal profilo. */
  protected readonly profileBand = computed(() => {
    const me = this.me();
    return me === null ? null : hrBandFromProfile(me.profile.max_hr, me.profile.resting_hr);
  });

  /** Vista propria senza consenso cardiaco (con `me()` non caricato o fallito: nessun invito). */
  protected readonly noConsent = computed(() => this.me()?.hr_consent === false);

  protected readonly band = linkedSignal<HrBand>(() => this.profileBand() ?? DEFAULT_BAND);

  private readonly query = computed(() => ({
    range: this.range(),
    sport: this.sport(),
    athleteId: this.athleteId(),
  }));

  protected readonly load = toSignal(
    toObservable(this.query).pipe(
      switchMap((q) => {
        if (q.sport === null) return of<Load>({ state: 'idle' });
        return this.activityApi
          .listAll({ ...q.range, sport: q.sport, athlete_id: q.athleteId ?? undefined })
          .pipe(
            map((data): Load => ({ state: 'ok', data })),
            catchError((err: unknown) => of<Load>({ state: 'error', key: errorKey(err) })),
            startWith<Load>({ state: 'loading' }),
          );
      }),
    ),
    { initialValue: { state: 'loading' } as Load },
  );

  protected readonly errorText = computed(() => {
    const l = this.load();
    return l.state === 'error' ? l.key : '';
  });

  protected readonly points = computed(() => {
    const l = this.load();
    const s = this.sport();
    return l.state === 'ok' && s !== null ? toPoints(l.data, s) : [];
  });

  private readonly granularity = computed(() => granularityFor(this.range()));
  private readonly buckets = computed(() =>
    bucketize(this.points(), this.range(), this.granularity()),
  );

  protected readonly efficiencyOptions = computed(() =>
    efficiencyOption(this.points(), this.metric(), this.ctx()),
  );
  protected readonly paceHrOptions = computed(() =>
    paceHrOption(this.points(), this.range(), this.metric(), this.ctx()),
  );
  protected readonly bandOptions = computed(() =>
    bandOption(this.buckets(), this.band(), this.granularity(), this.metric(), this.ctx()),
  );
  protected readonly enduranceOptions = computed(() =>
    enduranceOption(this.buckets(), this.band(), this.granularity(), this.ctx()),
  );

  protected readonly kpis = computed<KpiView[]>(() => {
    const { lang } = this.ctx();
    const metric = this.metric();
    const band = this.band();
    const k = fitnessKpis(this.points(), this.range(), band, metric);
    const signed = (n: number, text: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${text}`;
    const view = (
      label: string,
      params: Record<string, unknown>,
      kpi: Kpi | null,
      value: (v: number) => string,
      delta: (d: number) => string,
      higherIsBetter: boolean,
    ): KpiView => ({
      label,
      params,
      value: kpi === null ? '—' : value(kpi.value),
      delta:
        kpi === null || kpi.delta === null ? null : signed(kpi.delta, delta(Math.abs(kpi.delta))),
      good:
        kpi === null || kpi.delta === null || kpi.delta === 0
          ? null
          : kpi.delta > 0 === higherIsBetter,
    });
    const num = (digits: number) =>
      new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return [
      view(
        `dashboard.fitness.kpi.band.${metric}`,
        { ...band },
        k.bandMetric,
        (v) => formatMetric(v, metric, lang),
        (d) => (metric === 'pace' ? `${Math.round(d)} s/km` : `${num(1).format(d)} km/h`),
        metric === 'speed',
      ),
      view(
        'dashboard.fitness.kpi.efficiency',
        {},
        k.efficiency,
        (v) => formatEfficiency(v, lang),
        (d) => num(2).format(d),
        true,
      ),
      view(
        'dashboard.fitness.kpi.longest',
        { ...band },
        k.longestInBand,
        (v) => `${Math.round(v / 60)} min`,
        (d) => `${Math.round(d / 60)} min`,
        true,
      ),
    ];
  });

  /** Aggiorna un estremo della fascia; valori non validi ripristinano quello attuale. */
  protected onBand(edge: keyof HrBand, el: HTMLInputElement): void {
    const value = Math.round(Number(el.value));
    const next = { ...this.band(), [edge]: value };
    if (
      el.value.trim() === '' ||
      !Number.isFinite(value) ||
      value < HR_MIN ||
      value > HR_MAX ||
      next.min >= next.max
    ) {
      el.value = String(this.band()[edge]);
      return;
    }
    this.band.set(next);
  }
}
