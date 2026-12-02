import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse, HttpEvent, HttpEventType } from '@angular/common/http';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Subscription, exhaustMap, map, takeWhile, tap, timer } from 'rxjs';
import { ImportApi } from '../../core/api/import-api';
import { errorCodeKey, errorKey } from '../../core/api/errors';
import { ImportDto, ImportItem } from '../../core/api/models';
import { dateLocale } from '../../core/format/date-locale';
import { IconComponent } from '../../shared/icon.component';

/** Estensioni accettate dal backend (ZIP incluso); le altre non vengono caricate. */
const ALLOWED_EXTENSIONS = ['.fit', '.gpx', '.tcx', '.zip'];
const POLL_INTERVAL_MS = 1000;

const hasAllowedExtension = (name: string) => {
  const lower = name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
};

/** 413 senza corpo JSON (rifiuto di un proxy) vale comunque UPLOAD_TOO_LARGE. */
function uploadErrorKey(err: unknown): string {
  const key = errorKey(err);
  if (key === 'errors.GENERIC' && err instanceof HttpErrorResponse && err.status === 413) {
    return 'errors.UPLOAD_TOO_LARGE';
  }
  return key;
}

@Component({
  selector: 'app-import-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslocoPipe],
  host: { class: 'ui-page' },
  styles: `
    :host {
      max-width: 1100px;
      margin: 0 auto;
    }
    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
      gap: 14px;
      align-items: start;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .ui-h2 {
      margin-bottom: 10px;
    }
    .drop-zone {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 28px 16px;
      text-align: center;
      border: 1.5px dashed var(--ui-border-strong);
      border-radius: 12px;
      background: radial-gradient(ellipse at top, rgba(255, 122, 26, 0.06), transparent 70%);
      transition:
        border-color 0.15s,
        background 0.15s;
    }
    .drop-zone.dragging {
      border-color: var(--ui-accent);
      background: rgba(255, 122, 26, 0.08);
    }
    .drop-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: rgba(255, 122, 26, 0.12);
      color: var(--ui-accent);
      --icon-size: 20px;
    }
    .drop-hint {
      font-weight: 500;
      color: var(--ui-text-strong);
    }
    .ui-btn--secondary {
      height: 36px;
    }
    .hidden-input {
      display: none;
    }
    .ui-alert,
    .ui-progress,
    .files {
      margin-top: 12px;
    }
    ul.plain {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px solid #1b1d21;
    }
    .row:last-child {
      border-bottom: 0;
    }
    .ext {
      flex: none;
      display: grid;
      place-items: center;
      width: 30px;
      height: 28px;
      border-radius: 7px;
      background: #1a1b1f;
      color: var(--ui-text-muted);
      font-size: 9.5px;
      font-weight: 700;
    }
    .grow {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-top: 12px;
    }
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0 0 10px;
    }
    .count {
      padding: 6px 10px;
      border-radius: 9px;
      border: 1px solid var(--ui-border);
      background: var(--ui-bg);
      font-size: 12.5px;
      color: var(--ui-text-muted);
    }
    .count b {
      margin-right: 4px;
      font-size: 15px;
      color: var(--ui-text-strong);
    }
    .results .ui-h2 {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .table-panel {
      padding: 4px 6px;
      overflow-x: auto;
    }
    .card {
      margin-bottom: 8px;
    }
    .card .name {
      margin-bottom: 6px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .instructions h3 {
      margin: 12px 0 4px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ui-text);
    }
    .instructions p {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.5;
      color: var(--ui-text-muted);
    }
    .follow {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    @media (max-width: 900px) {
      .cols {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <h1 class="ui-h1">{{ 'import.title' | transloco }}</h1>

    <div class="cols">
      <div class="stack">
        <section class="ui-panel">
          <div
            class="drop-zone"
            data-testid="drop-zone"
            [class.dragging]="dragging()"
            (dragover)="onDragOver($event)"
            (dragleave)="dragging.set(false)"
            (drop)="onDrop($event)"
          >
            <span class="drop-icon"><app-icon name="upload" /></span>
            <span class="drop-hint">{{ 'import.dropHint' | transloco }}</span>
            <span class="ui-muted">{{ 'import.dropOr' | transloco }}</span>
            <button
              class="ui-btn ui-btn--secondary"
              type="button"
              data-testid="choose"
              (click)="fileInput.click()"
            >
              {{ 'import.chooseFiles' | transloco }}
            </button>
            <input
              #fileInput
              class="hidden-input"
              data-testid="file-input"
              type="file"
              multiple
              accept=".fit,.gpx,.tcx,.zip"
              (change)="onFilesChosen(fileInput)"
            />
          </div>

          @if (skipped().length > 0) {
            <p class="ui-alert ui-alert--warn" data-testid="skipped">
              {{ 'import.skippedTitle' | transloco }}: {{ skipped().join(', ') }}
            </p>
          }

          @if (selected().length > 0) {
            <div class="files">
              <h2 class="ui-h2">{{ 'import.selectedTitle' | transloco }}</h2>
              <ul class="plain" data-testid="selected">
                @for (f of selected(); track $index) {
                  <li class="row">
                    <span class="ext" aria-hidden="true">{{ extLabel(f.name) }}</span>
                    <span class="grow">{{ f.name }}</span>
                    <span class="ui-muted">{{ sizeLabel(f.size) }}</span>
                    <button
                      class="ui-icon-btn"
                      type="button"
                      [attr.data-testid]="'remove-' + $index"
                      [attr.aria-label]="'import.remove' | transloco"
                      [disabled]="uploading()"
                      (click)="remove($index)"
                    >
                      <app-icon name="close" />
                    </button>
                  </li>
                }
              </ul>
            </div>
          }

          @if (error(); as key) {
            <p class="ui-alert ui-alert--error" role="alert" data-testid="error">
              {{ key | transloco }}
            </p>
          }

          @if (uploading()) {
            <div
              class="ui-progress"
              role="progressbar"
              data-testid="progress"
              aria-valuemin="0"
              aria-valuemax="100"
              [class.ui-progress--determinate]="progressKnown()"
              [style.--value]="progress() + '%'"
              [attr.aria-valuenow]="progressKnown() ? progress() : null"
              [attr.aria-label]="'import.uploading' | transloco"
            ></div>
          }

          <div class="actions">
            <span class="ui-muted">
              @if (uploading() && progressKnown()) {
                {{ progress() }}%
              }
            </span>
            <button
              class="ui-btn"
              type="button"
              data-testid="upload"
              [disabled]="!canUpload()"
              (click)="upload()"
            >
              {{ (uploading() ? 'import.uploading' : 'import.upload') | transloco }}
            </button>
          </div>
        </section>

        @if (current(); as imp) {
          <section class="results" data-testid="results">
            <h2 class="ui-h2">
              {{ 'import.resultsTitle' | transloco }}
              <span [class]="pillClass(imp.status)">{{
                'import.status.' + imp.status | transloco
              }}</span>
            </h2>
            @if (summary(); as s) {
              <p class="summary" data-testid="summary">
                <span class="count"
                  ><b>{{ s.imported }}</b> {{ s.importedKey | transloco }}</span
                >
                <span class="count"
                  ><b>{{ s.duplicates }}</b> {{ s.duplicatesKey | transloco }}</span
                >
                <span class="count"
                  ><b>{{ s.failed }}</b> {{ s.failedKey | transloco }}</span
                >
              </p>
            }
            @if (items().length === 0) {
              @if (imp.status === 'processing') {
                <p class="ui-muted">{{ 'import.processingNote' | transloco }}</p>
              }
            } @else if (handset()) {
              @for (item of items(); track $index) {
                <div class="ui-panel card" data-testid="result-card">
                  <div class="name">{{ item.filename }}</div>
                  <span [class]="pillClass(item.status)">{{
                    'import.status.' + item.status | transloco
                  }}</span>
                  @if (noteKey(item); as key) {
                    <p class="ui-muted">{{ key | transloco }}</p>
                  }
                </div>
              }
            } @else {
              <div class="ui-panel table-panel">
                <table class="ui-table">
                  <thead>
                    <tr>
                      <th>{{ 'import.columns.file' | transloco }}</th>
                      <th>{{ 'import.columns.status' | transloco }}</th>
                      <th>{{ 'import.columns.note' | transloco }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of items(); track $index) {
                      <tr>
                        <td>{{ item.filename }}</td>
                        <td>
                          <span [class]="pillClass(item.status)">{{
                            'import.status.' + item.status | transloco
                          }}</span>
                        </td>
                        <td>
                          @if (noteKey(item); as key) {
                            <span class="ui-muted">{{ key | transloco }}</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      </div>

      <div class="stack">
        <section class="ui-panel" data-testid="recent">
          <h2 class="ui-h2">{{ 'import.recentTitle' | transloco }}</h2>
          @if (recent().length === 0) {
            <p class="ui-muted">{{ 'import.recentEmpty' | transloco }}</p>
          } @else {
            <ul class="plain">
              @for (r of recent(); track r.id) {
                <li class="row" data-testid="recent-row">
                  <span class="grow">
                    {{ 'import.recentNumber' | transloco: { id: r.id } }}
                    <span class="ui-muted"><br />{{ dateLabel(r.created_at) }}</span>
                  </span>
                  <span [class]="pillClass(r.status)">{{
                    'import.status.' + r.status | transloco
                  }}</span>
                  @if (r.status === 'processing' && followedId() !== r.id) {
                    <button
                      class="ui-link follow"
                      type="button"
                      [attr.data-testid]="'follow-' + r.id"
                      (click)="follow(r.id)"
                    >
                      {{ 'import.follow' | transloco }}
                    </button>
                  }
                </li>
              }
            </ul>
          }
        </section>

        <section class="ui-panel instructions" data-testid="instructions">
          <h2 class="ui-h2">{{ 'import.instructionsTitle' | transloco }}</h2>
          <h3>{{ 'import.instructionsSingleTitle' | transloco }}</h3>
          <p>{{ 'import.instructionsSingle' | transloco }}</p>
          <h3>{{ 'import.instructionsAllTitle' | transloco }}</h3>
          <p>{{ 'import.instructionsAll' | transloco }}</p>
          <h3>{{ 'import.instructionsCorosTitle' | transloco }}</h3>
          <p>{{ 'import.instructionsCoros' | transloco }}</p>
        </section>
      </div>
    </div>
  `,
})
export class ImportPage {
  private readonly api = inject(ImportApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);

  protected readonly handset = toSignal(
    inject(BreakpointObserver)
      .observe(Breakpoints.Handset)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  protected readonly selected = signal<File[]>([]);
  protected readonly skipped = signal<string[]>([]);
  protected readonly dragging = signal(false);
  protected readonly uploading = signal(false);
  protected readonly progress = signal(0);
  /** Falso finché non arriva un evento di progresso con il totale */
  protected readonly progressKnown = signal(false);
  /** Chiave Transloco dell'ultimo errore */
  protected readonly error = signal<string | null>(null);
  protected readonly recent = signal<ImportDto[]>([]);
  /** Import mostrato nella sezione esiti (appena caricato o seguito) */
  protected readonly current = signal<ImportDto | null>(null);
  /** Id dell'import in polling, null se nessuno */
  protected readonly followedId = signal<number | null>(null);

  protected readonly items = computed<ImportItem[]>(() => this.current()?.items ?? []);

  /** Riepilogo "N importate, N duplicate, N errori": solo a import concluso. */
  protected readonly summary = computed(() => {
    const imp = this.current();
    if (imp === null || imp.status === 'processing' || this.items().length === 0) return null;
    const count = (status: ImportItem['status']) =>
      this.items().filter((i) => i.status === status).length;
    const imported = count('imported');
    const duplicates = count('duplicate');
    const failed = count('failed');
    // singolare/plurale: due chiavi per ogni voce del riepilogo
    const noun = (name: string, n: number) => `import.counts.${name}.${n === 1 ? 'one' : 'other'}`;
    return {
      imported,
      duplicates,
      failed,
      importedKey: noun('imported', imported),
      duplicatesKey: noun('duplicate', duplicates),
      failedKey: noun('failed', failed),
    };
  });

  protected readonly canUpload = computed(
    () => this.selected().length > 0 && !this.uploading() && this.followedId() === null,
  );

  private pollSub: Subscription | null = null;

  constructor() {
    this.loadRecent(true);
  }

  protected onDragOver(event: Event): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: Event): void {
    event.preventDefault();
    this.dragging.set(false);
    this.addFiles((event as DragEvent).dataTransfer?.files);
  }

  protected onFilesChosen(input: HTMLInputElement): void {
    this.addFiles(input.files);
    // permette di riscegliere lo stesso file
    input.value = '';
  }

  protected remove(index: number): void {
    this.selected.update((files) => files.filter((_, i) => i !== index));
  }

  protected upload(): void {
    const files = this.selected();
    if (files.length === 0) return;
    this.error.set(null);
    this.current.set(null);
    this.progress.set(0);
    this.progressKnown.set(false);
    this.uploading.set(true);
    this.api
      .upload(files)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => this.onUploadEvent(event),
        error: (err: unknown) => {
          this.uploading.set(false);
          this.error.set(uploadErrorKey(err));
          // 409: l'import in corso compare nei recenti, da seguire
          this.loadRecent(false);
        },
      });
  }

  /** Segue un import già avviato (es. quello in corso trovato tra i recenti). */
  protected follow(id: number): void {
    this.error.set(null);
    this.pollSub?.unsubscribe();
    this.followedId.set(id);
    this.pollSub = timer(0, POLL_INTERVAL_MS)
      .pipe(
        // exhaustMap: una GET lenta non viene annullata e non ne parte una seconda
        exhaustMap(() => this.api.get(id)),
        takeWhile((imp) => imp.status === 'processing', true),
        // `complete` sta prima di takeUntilDestroyed: alla distruzione non scatta
        tap({ complete: () => this.onPollDone() }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (imp) => this.current.set(imp),
        error: (err: unknown) => {
          this.followedId.set(null);
          this.error.set(errorKey(err));
        },
      });
  }

  protected noteKey(item: ImportItem): string | null {
    if (item.status === 'failed') return errorCodeKey(item.error_code);
    if (item.status === 'duplicate') return 'import.duplicateNote';
    return null;
  }

  /** Sigla del formato mostrata accanto al nome (FIT, GPX, TCX, ZIP). */
  protected extLabel(name: string): string {
    return name.slice(name.lastIndexOf('.') + 1).toUpperCase();
  }

  /** Colore dell'etichetta di stato: verde riuscito, arancione in corso, rosso fallito. */
  protected pillClass(status: ImportDto['status'] | ImportItem['status']): string {
    switch (status) {
      case 'completed':
      case 'imported':
        return 'ui-pill ui-pill--ok';
      case 'processing':
      case 'pending':
        return 'ui-pill ui-pill--busy';
      case 'failed':
        return 'ui-pill ui-pill--error';
      default:
        return 'ui-pill';
    }
  }

  protected sizeLabel(bytes: number): string {
    const fmt = new Intl.NumberFormat(this.transloco.getActiveLang(), {
      maximumFractionDigits: 1,
    });
    if (bytes < 1024) return `${fmt.format(bytes)} B`;
    if (bytes < 1024 * 1024) return `${fmt.format(bytes / 1024)} KB`;
    return `${fmt.format(bytes / (1024 * 1024))} MB`;
  }

  protected dateLabel(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(dateLocale(this.transloco.getActiveLang()), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  }

  private addFiles(list: FileList | File[] | null | undefined): void {
    if (!list) return;
    const accepted: File[] = [];
    const ignored: string[] = [];
    for (const file of Array.from(list)) {
      if (hasAllowedExtension(file.name)) accepted.push(file);
      else ignored.push(file.name);
    }
    this.skipped.set(ignored);
    if (accepted.length > 0) this.selected.update((files) => [...files, ...accepted]);
  }

  private onUploadEvent(event: HttpEvent<ImportDto>): void {
    if (event.type === HttpEventType.UploadProgress) {
      if (event.total) {
        this.progress.set(Math.round((event.loaded / event.total) * 100));
        this.progressKnown.set(true);
      }
    } else if (event.type === HttpEventType.Response) {
      this.uploading.set(false);
      this.selected.set([]);
      this.skipped.set([]);
      const imp = event.body;
      if (!imp) {
        // 202 senza corpo: l'import è partito, lo si ritrova (e segue) dai recenti
        this.loadRecent(true);
        return;
      }
      this.current.set(imp);
      if (imp.status === 'processing') this.follow(imp.id);
      else this.loadRecent(false);
    }
  }

  private onPollDone(): void {
    this.followedId.set(null);
    this.loadRecent(false);
  }

  /** Carica i recenti; al primo caricamento segue in automatico l'import in corso più recente. */
  private loadRecent(autoFollow: boolean): void {
    this.api
      .recent()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          const sorted = [...list].sort((a, b) => b.id - a.id);
          this.recent.set(sorted);
          const latest = sorted[0];
          if (autoFollow && latest?.status === 'processing' && this.followedId() === null) {
            this.follow(latest.id);
          }
        },
        error: (err: unknown) => this.error.set(errorKey(err)),
      });
  }
}
