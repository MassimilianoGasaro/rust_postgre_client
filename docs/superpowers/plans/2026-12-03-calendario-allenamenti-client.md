# Calendario allenamenti (client) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Calendario allenamenti nel client Angular: settimana su PC con drag & drop, lista da oggi su telefono, popup crea/modifica con editor degli step, pagina Libreria; per atleta e coach.

**Architecture:** Tre servizi API sottili in `core/api` sopra il contratto backend già su `develop`. Una cartella `features/workouts` con la logica pura (totali, conversioni, validazione), l'editor del contenuto e il popup, condivisi da `features/calendar` (pagina + vista settimana + vista agenda mobile) e `features/library`. Componenti standalone, signals, `ChangeDetectionStrategy.OnPush`, come il resto del client.

**Tech Stack:** Angular 21 (standalone, signals, control flow `@if/@for`), `@angular/cdk` (`drag-drop`, `layout`), transloco it/en, vitest con `@angular/build:unit-test`.

**Spec:** `docs/superpowers/specs/2026-12-03-calendario-allenamenti-client-design.md` (contratto API: `rust_postgre/docs/superpowers/specs/2026-12-03-calendario-allenamenti-design.md` §3; DTO: `rust_postgre/src/dto/workout.rs`, `src/models/workout.rs`).

## Global Constraints

- Tema: solo variabili `--ui-*` e classi `ui-*` di `src/styles/_ui.scss`, `app-icon`, `app-confirm-modal`, `<dialog class="ui-dialog">` nativo. Nessuna libreria UI nuova. Colori nuovi solo come nuove variabili `--ui-*` in `_ui.scss`.
- Ogni testo visibile passa da transloco con chiavi in **entrambi** `public/i18n/it.json` ed `en.json`.
- Date del calendario: stringhe `YYYY-MM-DD`; mai `new Date('YYYY-MM-DD')` (UTC) — usare `parseIsoDate`/`toIsoDate` di `core/time/dates.ts`. "Oggi" da `TODAY` (`core/time/today.ts`).
- Limiti (uguali al backend): nome 1–100 caratteri (trim), descrizione ≤ 300, ≤ 50 elementi al primo livello, ripetizioni 2–99, step per blocco 1–20, niente blocchi annidati, durate/distanze/obiettivi > 0, totali manuali > 0. Intervallo calendario ≤ 62 giorni; anni 1900–2200 (`inBounds`).
- Errori HTTP → `errorKey(err)` di `core/api/errors.ts`.
- Breakpoint telefono: `(max-width: 800px)`.
- Test: `npx ng test --watch=false` (singolo file: `npx ng test --watch=false --include <path>`); build: `npx ng build`. Prettier come configurato nel repo.
- Commit con email `163313224+MassimilianoGasaro@users.noreply.github.com`, messaggi in italiano stile `feat: …`.

## Review Focus

1. Il coach cambia atleta mentre una richiesta del calendario è in volo: la risposta vecchia non deve sovrascrivere la nuova (test in Task 7).
2. Drag & drop fallito (PATCH con errore): la card torna al giorno di partenza e compare un messaggio (test in Task 7).
3. Attività vicine alla mezzanotte e browser in un fuso diverso: il giorno di un'attività è il suo `local_date`, mai ricavato da `start_time` (test in Task 6).
4. Input di tempo/ritmo malformati (`"5:7"`, `"abc"`, `"1:60"`, vuoto) nell'editor: rifiutati con messaggio, mai inviati come `NaN`/`0` (test in Task 2 e 3).
5. Chiudere il popup (Esc, sfondo, Annulla) con modifiche non salvate: chiede conferma e non perde nulla se si annulla (test in Task 4).

---

### Task 1: Modelli e servizi API

**Files:**
- Create: `src/app/core/api/workout-models.ts`, `src/app/core/api/workout-template-api.ts`, `src/app/core/api/planned-workout-api.ts`, `src/app/core/api/calendar-api.ts`
- Modify: `src/app/core/api/errors.ts` (codici nuovi), `public/i18n/it.json`, `public/i18n/en.json` (`errors.*`)
- Test: `src/app/core/api/workout-apis.spec.ts`

**Interfaces:**
- Produces (in `workout-models.ts`, nomi dei campi identici al JSON del backend):
  - `type Sport = 'running'|'cycling'|'swimming'|'walking'|'hiking'|'strength'|'other'`; `const SPORTS: readonly Sport[]`
  - `type StepType = 'warmup'|'active'|'recovery'|'cooldown'`
  - `type StepDuration = {type:'time'; value:number} | {type:'distance'; value:number} | {type:'lap_button'}`
  - `type StepTarget = {type:'none'} | {type:'pace'|'heart_rate'|'power'|'cadence'; min:number; max:number}`
  - `interface Step {kind:'step'; type:StepType; duration:StepDuration; target:StepTarget}`
  - `interface RepeatBlock {kind:'repeat'; times:number; steps:Step[]}`; `type WorkoutElement = Step | RepeatBlock`
  - `interface WorkoutInput {sport:string; name:string; description:string|null; steps:WorkoutElement[]; planned_duration_s?:number; planned_distance_m?:number}`
  - `interface WorkoutTemplateSummary {id; sport; name; planned_duration_s:number|null; duration_is_manual:boolean; planned_distance_m:number|null; distance_is_manual:boolean; created_at; updated_at}`; `interface WorkoutTemplate extends WorkoutTemplateSummary {description:string|null; steps:WorkoutElement[]}`
  - `interface ActivitySummary {id; sport; name:string|null; start_time:string; local_date:string; elapsed_s:number; moving_s:number|null; distance_m:number|null}`
  - `interface PlannedWorkout {id; athlete_id; date:string; sport; name; description:string|null; steps:WorkoutElement[]; planned_duration_s:number|null; duration_is_manual:boolean; planned_distance_m:number|null; distance_is_manual:boolean; created_by:number|null; created_at; updated_at; activity:ActivitySummary|null}`
  - `interface CalendarData {athlete_id:number; timezone:string; from:string; to:string; planned_workouts:PlannedWorkout[]; unplanned_activities:ActivitySummary[]}`
  - `type CreatePlannedWorkout = WorkoutInput & {date:string; athlete_id?:number}`
- Produces (servizi `@Injectable({providedIn:'root'})`, stile `activity-api.ts`):
  - `WorkoutTemplateApi`: `list(): Observable<WorkoutTemplateSummary[]>` (GET `/api/workout-templates`), `get(id)`, `create(input: WorkoutInput)`, `update(id, input)` (PUT), `delete(id): Observable<void>`
  - `PlannedWorkoutApi`: `create(body: CreatePlannedWorkout)`, `get(id)`, `update(id, input: WorkoutInput)` (PUT), `move(id, date: string)` (PATCH `{date}`), `delete(id)`, `linkActivity(id, activityId)` (PUT `/api/planned-workouts/:id/activity` `{activity_id}`), `unlinkActivity(id)` (DELETE stessa URL); tutti tranne delete/unlink restituiscono `Observable<PlannedWorkout>`
  - `CalendarApi`: `get(from: string, to: string, athleteId?: number|null): Observable<CalendarData>` (GET `/api/calendar`, `athlete_id` omesso se nullo, via `toParams`)

- [ ] **Step 1: Test** in `workout-apis.spec.ts` (stesso setup di `api-services.spec.ts`), uno per metodo: metodo HTTP, URL, body. Casi chiave:
  - `CalendarApi.get('2026-11-30','2026-12-06')` → GET con params `from`,`to` e **senza** `athlete_id`; `get(..., 7)` → `athlete_id=7`.
  - `PlannedWorkoutApi.move(3,'2026-12-04')` → PATCH `/api/planned-workouts/3` body `{date:'2026-12-04'}`.
  - `linkActivity(3, 9)` → PUT `/api/planned-workouts/3/activity` body `{activity_id:9}`; `unlinkActivity(3)` → DELETE stessa URL.
  - `WorkoutTemplateApi.update(4, input)` → PUT `/api/workout-templates/4` body `input`.
- [ ] **Step 2:** Esegui `npx ng test --watch=false --include src/app/core/api/workout-apis.spec.ts` → FAIL (moduli mancanti).
- [ ] **Step 3:** Implementa modelli e servizi. Aggiungi a `KNOWN_ERROR_CODES` `ACTIVITY_LINK_TAKEN`, `ACTIVITY_NOT_FOUND`, `PLANNED_WORKOUT_NOT_FOUND`, `WORKOUT_TEMPLATE_NOT_FOUND` con traduzioni `errors.*` it/en (`errors.spec.ts` esistente verifica la corrispondenza).
- [ ] **Step 4:** Esegui il file di test e `errors.spec.ts` → PASS.
- [ ] **Step 5:** Commit `feat: modelli e servizi API del calendario allenamenti`.

### Task 2: Logica pura degli allenamenti e icone degli sport

**Files:**
- Create: `src/app/features/workouts/workout-math.ts`
- Modify: `src/app/shared/icon.component.ts` (icone nuove)
- Test: `src/app/features/workouts/workout-math.spec.ts`

**Interfaces:**
- Consumes: tipi di Task 1.
- Produces (`workout-math.ts`):
  - `computedTotals(steps: WorkoutElement[]): {duration_s: number|null; distance_m: number|null}` — regola del backend: somma sui foglia, blocchi × `times`; durata solo se **tutti** i foglia sono `time`, distanza solo se tutti `distance`; lista vuota → entrambi null.
  - `parseClock(text: string): number|null` — accetta `m:ss`, `mm:ss`, `h:mm:ss` (secondi e minuti < 60 nelle parti non iniziali, due cifre nelle parti non iniziali), restituisce secondi > 0, altrimenti null.
  - `formatClock(seconds: number): string` — `m:ss` sotto l'ora, `h:mm:ss` da un'ora.
  - `paceUnit(sport: string): 'km'|'100m'` — `'100m'` solo per `swimming`.
  - `paceToSecPerKm(seconds: number, unit: 'km'|'100m'): number` (`100m` → ×10) e `secPerKmToPace(secPerKm, unit): number` (inverso, arrotondato).
  - `cadenceUnit(sport: string): 'spm'|'rpm'` — `spm` per running/walking/hiking, altrimenti `rpm`.
  - `distanceToMeters(value: number, unit: 'm'|'km'): number`.
  - `normalizeTarget(t: StepTarget): StepTarget` — se `min > max` li scambia (decisione: niente errore per l'ordine, così l'utente può scrivere il ritmo "da 4:10 a 4:00").
  - `interface WorkoutDraft {sport: string; name: string; description: string; steps: WorkoutElement[]; manualDuration: number|null; manualDistance: number|null}`
  - `validateDraft(d: WorkoutDraft): string[]` — chiavi transloco `workouts.errors.*` (vuoto = valido): `sportRequired`, `nameRequired`, `nameTooLong`, `descriptionTooLong`, `tooManyElements`, `repeatTimes`, `repeatSteps`, `stepValue` (durata/obiettivo ≤ 0 o non finito), `manualTotal`.
  - `draftToInput(d: WorkoutDraft): WorkoutInput` — trim di nome/descrizione (vuota → null), target normalizzati, `planned_duration_s`/`planned_distance_m` presenti **solo** se manuali.
  - `draftFrom(w: {sport; name; description; steps; planned_duration_s; duration_is_manual; planned_distance_m; distance_is_manual}): WorkoutDraft` — manuali solo se il flag è true.
  - `newStep(): Step` (`active`, `time` 600 s, target `none`); `newRepeat(): RepeatBlock` (`times: 2`, `steps: [newStep()]`); `emptyDraft(): WorkoutDraft` (sport `running`, nome e descrizione vuoti, `steps: [newStep()]`, manuali null).
  - `sportIcon(sport: string): IconName`.
- Produces (`icon.component.ts`): nuovi `IconName` `'calendar'`, `'library'`, `'sport-running'`, `'sport-cycling'`, `'sport-swimming'`, `'sport-walking'`, `'sport-hiking'`, `'sport-strength'`, `'sport-other'`, `'grip'` (maniglia), `'arrow-up'`, `'arrow-down'`, `'plus'`, `'check'`, nello stesso stile SVG a tratto 24×24.

- [ ] **Step 1: Test** (valori esatti):
  - `computedTotals([warmup time 900, repeat 6×[active distance 1000, recovery time 120]])` → `{duration_s: null, distance_m: null}`; tutti a tempo `[time 900, repeat 3×[time 60, time 30]]` → `{duration_s: 1170, distance_m: null}`; tutti a distanza `[distance 2000, repeat 6×[distance 1000]]` → `{duration_s: null, distance_m: 8000}`; `[]` → entrambi null; con un `lap_button` → entrambi null.
  - `parseClock('15:00')`→900, `'1:05:30'`→3930, `'4:05'`→245, `'5:7'`→null, `'1:60'`→null, `'abc'`→null, `''`→null, `'0:00'`→null.
  - `formatClock(245)`→`'4:05'`, `formatClock(3930)`→`'1:05:30'`.
  - `paceToSecPerKm(105,'100m')`→1050; `secPerKmToPace(1050,'100m')`→105.
  - `normalizeTarget({type:'pace',min:250,max:240})` → `{type:'pace',min:240,max:250}`.
  - `validateDraft` con nome `'   '` → contiene `'workouts.errors.nameRequired'`; nome di 101 caratteri → `nameTooLong`; 51 elementi → `tooManyElements`; repeat `times:1` → `repeatTimes`; repeat con 0 step → `repeatSteps`; step `time` value 0 → `stepValue`; `manualDuration: 0` → `manualTotal`; `{...emptyDraft(), name:'Lento'}` → `[]`.
  - `draftToInput` con manuali null → l'oggetto **non ha** le chiavi `planned_duration_s`/`planned_distance_m`; con `manualDistance: 12000` → `planned_distance_m: 12000`; descrizione `'  '` → `null`.
  - `draftFrom` di un pianificato con `duration_is_manual:false, planned_duration_s:3600` → `manualDuration: null`.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa `workout-math.ts` e le icone.
- [ ] **Step 4:** Esegui → PASS.
- [ ] **Step 5:** Commit `feat: logica degli allenamenti (totali, conversioni, validazione) e icone degli sport`.

### Task 3: Editor del contenuto dell'allenamento

**Files:**
- Create: `src/app/features/workouts/workout-editor.component.ts`, `src/app/features/workouts/step-row.component.ts`
- Modify: i18n it/en (`workouts.*`), `src/styles/_ui.scss` (variabili colore `--ui-sport-<sport>` e `--ui-step-<type>`)
- Test: `src/app/features/workouts/workout-editor.component.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`WorkoutDraft`, `computedTotals`, `parseClock`, `formatClock`, conversioni, `validateDraft`, `newStep`, `newRepeat`, `sportIcon`).
- Produces: `WorkoutEditorComponent` (`app-workout-editor`): `draft = model.required<WorkoutDraft>()`; `showErrors = input(false)` (mostra gli errori di `validateDraft` accanto ai campi solo dopo il primo tentativo di salvataggio). Non contiene data né pulsanti di salvataggio.
- Comportamento:
  - Campi: sport (`ui-select` con le chiavi `sport.*` già tradotte), nome, descrizione con contatore `n/300`.
  - Elenco elementi: step (`app-step-row`) e blocchi "Ripeti [N] volte" con i loro step e "+ step nel blocco"; in fondo "+ Step" (`newStep()`) e "+ Blocco ripetuto" (`newRepeat()`). "+ Step"/"+ Blocco" disabilitati a 50 elementi, "+ step nel blocco" a 20.
  - Riga step: tipo, tipo durata (tempo/distanza/tasto lap) con valore (tempo come testo `formatClock`/`parseClock`; distanza numero + unità m/km), tipo obiettivo (nessuno/ritmo/FC/potenza/cadenza) con min e max (ritmo come testo `mm:ss` in `paceUnit(sport)`, cadenza con etichetta `cadenceUnit(sport)`), elimina. Un testo non valido mostra un errore sulla riga e **non** aggiorna `draft` (resta il valore precedente).
  - Riordino nello stesso livello: `cdkDropList` + `cdkDrag` con maniglia `grip` (PC) e pulsanti ↑/↓ visibili sotto 800px.
  - Totali: per durata e distanza mostra il valore calcolato (`computedTotals`) con etichetta "calcolato", oppure il valore manuale con etichetta "manuale"; scrivere nel campo imposta il manuale; il comando "usa calcolato" lo azzera (`null`). Durata in `h:mm:ss`, distanza in km.

- [ ] **Step 1: Test** (host con `draft` signal, `translocoTesting()`):
  - "+ Step" aggiunge uno step; "+ Blocco ripetuto" aggiunge un `repeat` con `times: 2`; a 50 elementi i due pulsanti sono `disabled`.
  - Scrivere `'4:05'` nel min del ritmo di uno step di corsa → `draft().steps[i].target.min === 245`; per uno sport `swimming` scrivere `'1:45'` (al 100 m) → `1050`.
  - Scrivere `'5:7'` nella durata → messaggio d'errore sulla riga e `draft()` invariato.
  - Distanza `1` con unità `km` → `value: 1000`.
  - Pulsante ↓ sul primo elemento → ordine scambiato.
  - Step tutti a tempo 600 + 300 → il totale durata mostra `15:00` con etichetta "calcolato"; scrivere `1:00:00` → `draft().manualDuration === 3600` ed etichetta "manuale"; "usa calcolato" → `null`.
  - `showErrors=true` con nome vuoto → testo di `workouts.errors.nameRequired` visibile.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa i due componenti (aggiornamenti immutabili di `draft`).
- [ ] **Step 4:** Esegui → PASS.
- [ ] **Step 5:** Commit `feat: editor degli step dell'allenamento`.

### Task 4: Popup allenamento (pianificato e modello)

**Files:**
- Create: `src/app/features/workouts/workout-dialog.component.ts`
- Modify: i18n it/en (`workouts.dialog.*`)
- Test: `src/app/features/workouts/workout-dialog.component.spec.ts`

**Interfaces:**
- Consumes: Task 1 (API), Task 2 (`draftFrom`, `draftToInput`, `emptyDraft`, `validateDraft`), Task 3 (`app-workout-editor`), `app-confirm-modal`, `formatActivityStart` di `features/dashboard/activity-format.ts`.
- Produces: `WorkoutDialogComponent` (`app-workout-dialog`), `<dialog class="ui-dialog">` aperto con `showModal` (fallback attributo `open` come `confirm-modal`), a tutto schermo sotto 800px. Metodi pubblici:
  - `openNewPlanned(date: string, athleteId: number|null): void`
  - `openPlanned(workout: PlannedWorkout, dayActivities: ActivitySummary[], athleteId: number|null): void` — `dayActivities` = attività dello stesso giorno selezionabili in "Cambia" (il chiamante esclude quella già collegata a questo allenamento)
  - `openNewTemplate(): void`; `openTemplate(id: number): void` (carica con `WorkoutTemplateApi.get`)
  - Output `changed = output<void>()` emesso dopo ogni salvataggio, eliminazione, collegamento o scollegamento riuscito (non dopo "Salva anche in libreria" in modalità pianificato).
- Comportamento:
  - Modalità pianificato, creazione: schede "Da zero" / "Dalla libreria"; la seconda elenca `WorkoutTemplateApi.list()` con ricerca per nome; scegliere un modello → `get(id)` → `draftFrom(template)` nell'editor, poi torna alla vista editor. Salva → `PlannedWorkoutApi.create({...draftToInput(d), date, athlete_id?})` (`athlete_id` solo se non nullo; mai `template_id`).
  - Modalità pianificato, modifica: campo data; Salva → `update(id, draftToInput(d))` e, se la data è cambiata, poi `move(id, date)`. Se `move` fallisce dopo un `update` riuscito: emette `changed`, resta aperto e mostra l'errore.
  - Sezione attività (solo modifica): attività collegata (icona, nome, ora con `formatActivityStart(start_time, null, lang)`, durata `moving_s ?? elapsed_s`, distanza) con "Scollega" → `unlinkActivity`; "Cambia" → select su `dayActivities` → `linkActivity`. Errore `ACTIVITY_LINK_TAKEN` → messaggio tradotto ed emette `changed` (la pagina ricarica).
  - Pulsanti: Elimina (solo modifica, con `app-confirm-modal`) → `delete` → `changed` e chiude; "Salva anche in libreria" (solo pianificato) → `WorkoutTemplateApi.create(draftToInput(d))` con conferma visiva "Salvato in libreria", non chiude; Annulla; Salva (disabilitato durante la richiesta). Validazione: se `validateDraft` non è vuoto, Salva non chiama l'API e attiva `showErrors`. Errori HTTP → `errorKey` in un `ui-alert` nel popup.
  - Modalità modello: niente data, schede, sezione attività né "Salva anche in libreria"; Salva → `WorkoutTemplateApi.create`/`update`; Elimina → `WorkoutTemplateApi.delete`.
  - Chiusura (Annulla, ✕, Esc, clic sullo sfondo) con `draft`/data diversi da quelli all'apertura → `app-confirm-modal` "Scartare le modifiche?"; se annulla, il popup resta aperto con i dati.

- [ ] **Step 1: Test** (`HttpTestingController`):
  - `openNewPlanned('2026-12-03', null)`, nome "Lento", Salva → POST `/api/planned-workouts` con `date:'2026-12-03'`, senza `athlete_id`, senza `template_id`, senza `planned_duration_s`; dopo il flush `changed` emesso e dialog chiuso. Con `athleteId 7` → `athlete_id: 7`.
  - "Dalla libreria": GET `/api/workout-templates` → scegli id 4 → GET `/api/workout-templates/4` → nome dell'editor = nome del modello; modifica nome e salva → POST contiene il nome modificato.
  - `openPlanned(w)` con data cambiata → PUT `/api/planned-workouts/:id` poi PATCH con la nuova data; data invariata → solo PUT.
  - PATCH che risponde 500 → `changed` emesso, dialog ancora aperto, `ui-alert` visibile.
  - "Scollega" → DELETE `/api/planned-workouts/:id/activity` → `changed`. "Cambia" su attività 9 → PUT body `{activity_id: 9}`; risposta 409 `{code:'ACTIVITY_LINK_TAKEN'}` → testo di `errors.ACTIVITY_LINK_TAKEN` e `changed`.
  - Nome vuoto + Salva → nessuna richiesta HTTP, errore visibile.
  - Modifica del nome poi Annulla → compare la conferma; "annulla" nella conferma → dialog ancora aperto con il nome modificato; conferma → chiuso, nessuna richiesta.
  - Modalità modello: `openNewTemplate()` + Salva → POST `/api/workout-templates`; nessun campo data nel DOM.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** Esegui → PASS.
- [ ] **Step 5:** Commit `feat: popup di creazione e modifica degli allenamenti`.

### Task 5: Pagina Libreria, rotta e menu

**Files:**
- Create: `src/app/features/library/library.page.ts`
- Modify: `src/app/app.routes.ts` (`library`, solo `authGuard` ereditato dalla shell), `src/app/layout/shell.component.ts` (voce `{link:'/library', icon:'library', label:'nav.library'}` per **entrambi** i ruoli), i18n it/en (`nav.library`, `library.*`)
- Test: `src/app/features/library/library.page.spec.ts`; aggiorna `src/app/app.routes.spec.ts` e `src/app/layout/shell.component.spec.ts` se contano rotte/voci

**Interfaces:**
- Consumes: `WorkoutTemplateApi`, `app-workout-dialog` (modalità modello), `sportIcon`, `draftFrom`/`draftToInput`, pipe `duration`/`distanceKm` di `core/format/format.pipes.ts`, `app-confirm-modal`.
- Comportamento: titolo, "+ Nuovo modello" (`openNewTemplate`), ricerca per nome (case-insensitive, `includes`) e filtro sport (`ui-select` con "Tutti gli sport"), griglia di card `ui-card` (bordo sinistro `--ui-sport-<sport>`, icona, nome, durata, distanza). Clic card o "Modifica" → `openTemplate(id)`. "Duplica" → `get(id)` poi `create` con nome `` `${nome} (copia)` `` troncato a 100 caratteri e stesso contenuto (`draftToInput(draftFrom(t))` con il nome cambiato). "Elimina" → conferma → `delete`. Dopo `changed`/duplica/elimina ricarica l'elenco. Stato vuoto `ui-empty` con invito; stato errore `ui-alert`.

- [ ] **Step 1: Test:**
  - Elenco di 3 modelli → 3 card; ricerca "lung" → solo "Lungo progressivo"; filtro `cycling` → solo i ciclismo.
  - "Duplica" sul modello "Ripetute" → GET `/api/workout-templates/1` → POST con `name: 'Ripetute (copia)'` e stessi `steps` → ricarica (nuovo GET elenco).
  - Duplica di un nome di 100 caratteri → POST con nome di 100 caratteri.
  - "Elimina" + conferma → DELETE `/api/workout-templates/1` → ricarica.
  - Elenco vuoto → testo di `library.empty`.
  - Routing: `/library` raggiungibile sia da `athlete` sia da `coach`; la shell mostra la voce Libreria per entrambi.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa pagina, rotta, voce di menu.
- [ ] **Step 4:** Esegui i test della pagina, `app.routes.spec.ts`, `shell.component.spec.ts` → PASS.
- [ ] **Step 5:** Commit `feat: pagina libreria degli allenamenti`.

### Task 6: Modello del calendario, card e vista settimana

**Files:**
- Create: `src/app/features/calendar/calendar-model.ts`, `src/app/features/calendar/workout-card.component.ts`, `src/app/features/calendar/calendar-week.component.ts`
- Modify: i18n it/en (`calendar.*`)
- Test: `src/app/features/calendar/calendar-model.spec.ts`, `src/app/features/calendar/calendar-week.component.spec.ts`

**Interfaces:**
- Consumes: Task 1 tipi, `sportIcon`, `toIsoDate`/`parseIsoDate`/`inBounds`, pipe `duration`/`distanceKm`.
- Produces (`calendar-model.ts`):
  - `weekStart(iso: string): string` (lunedì della settimana), `addDays(iso: string, n: number): string`, `daysInRange(from: string, to: string): string[]`
  - `interface CalendarDay {date: string; planned: PlannedWorkout[]; unplanned: ActivitySummary[]}`
  - `buildDays(data: CalendarData|null, from: string, to: string): CalendarDay[]` — un giorno per data dell'intervallo, `planned` filtrati per `date` nell'ordine dell'API, `unplanned` per `local_date`.
  - `interface WeekTotals {plannedDuration_s: number; plannedDistance_m: number; doneDuration_s: number; doneDistance_m: number}`; `weekTotals(days: CalendarDay[]): WeekTotals` — previsti = somma dei valori non nulli; svolti = attività collegate + non pianificate, `moving_s ?? elapsed_s`, `distance_m ?? 0`.
  - `type CardState = 'done'|'missed'|'planned'`; `cardState(w: PlannedWorkout, today: string): CardState` — `done` se `activity` non nullo; `missed` se `w.date < today` (confronto tra stringhe ISO); altrimenti `planned`.
  - `moveWorkout(data: CalendarData, id: number, date: string): CalendarData` — copia con la data del pianificato cambiata e `activity: null` (lo spostamento scollega).
- Produces (`WorkoutCardComponent`, `app-workout-card`): `planned = input<PlannedWorkout|null>(null)`, `activity = input<ActivitySummary|null>(null)` (card "solo svolto" quando `planned` è null), `today = input.required<string>()`. Mostra icona sport, nome, durata/distanza (pianificato: `planned_duration_s`/`planned_distance_m` se presenti), descrizione su max 2 righe (`-webkit-line-clamp`), stato: `done` con "✓ Svolto · durata · distanza" dell'attività; `missed` con "Non svolto"; "solo svolto" con stile tratteggiato. `data-testid="workout-card"` e attributo `data-state` (`done`/`missed`/`planned`/`unplanned`).
- Produces (`CalendarWeekComponent`, `app-calendar-week`): `days = input.required<CalendarDay[]>()` (7), `today = input.required<string>()`; output `open = output<PlannedWorkout>()`, `add = output<string>()` (data), `move = output<{workout: PlannedWorkout; date: string}>()`. Griglia 7 colonne; ogni giorno `cdkDropList` dentro un `cdkDropListGroup`, solo le card pianificate `cdkDrag` con `[cdkDragData]`; rilascio su un altro giorno → `move`; stesso giorno → nulla. Oggi evidenziato (bordo `--ui-accent`). Pulsante "+" in fondo a ogni giorno → `add`.

- [ ] **Step 1: Test** `calendar-model.spec.ts`:
  - `weekStart('2026-12-03')` → `'2026-11-30'`; `weekStart('2026-11-30')` → `'2026-11-30'`; `weekStart('2026-12-06')` → `'2026-11-30'`.
  - `addDays('2026-12-31', 1)` → `'2027-01-01'`; `addDays('2026-03-28', 2)` → `'2026-03-30'` (cambio d'ora).
  - `buildDays` mette un'attività con `local_date '2026-12-03'` e `start_time '2026-12-02T23:30:00Z'` nel giorno `'2026-12-03'`.
  - `weekTotals`: pianificato 3600 s/10000 m + pianificato senza totali + attività collegata `moving_s: null, elapsed_s: 4000, distance_m: 9000` + non pianificata `moving_s 1200, distance_m null` → `{plannedDuration_s:3600, plannedDistance_m:10000, doneDuration_s:5200, doneDistance_m:9000}`.
  - `cardState`: con attività → `done`; data `'2026-12-02'`, today `'2026-12-03'`, senza attività → `missed`; data uguale a today → `planned`.
  - `moveWorkout` → data cambiata, `activity` null, dati originali non mutati.
- [ ] **Step 2: Test** `calendar-week.component.spec.ts`: 7 colonne; il giorno `today` ha la classe di evidenza; card con `data-state` corretti; clic su card pianificata → `open` con quell'allenamento; clic su card "solo svolto" → nessun output; "+" del giovedì → `add('2026-12-03')`; invocare l'handler di drop (metodo del componente con un `CdkDragDrop` fittizio) da lunedì a mercoledì → `move({workout, date:'2026-12-02'})`; drop sullo stesso giorno → nessun output.
- [ ] **Step 3:** Esegui → FAIL.
- [ ] **Step 4:** Implementa.
- [ ] **Step 5:** Esegui → PASS.
- [ ] **Step 6:** Commit `feat: vista settimana del calendario con card e drag & drop`.

### Task 7: Pagina Calendario (PC), selettore atleta, spostamento

**Files:**
- Create: `src/app/features/calendar/calendar.page.ts`
- Modify: `src/app/app.routes.ts` (`calendar`), `src/app/layout/shell.component.ts` (voce `{link:'/calendar', icon:'calendar', label:'nav.calendar'}` per entrambi i ruoli, prima di Libreria), `src/app/features/coach/athlete-dashboard.page.ts` (link "Calendario" a `/calendar?athlete=<id>`), i18n it/en
- Test: `src/app/features/calendar/calendar.page.spec.ts`; aggiorna `athlete-dashboard.page.spec.ts`, `app.routes.spec.ts`, `shell.component.spec.ts`

**Interfaces:**
- Consumes: `CalendarApi`, `PlannedWorkoutApi.move`, `CoachLinkApi.athletes()`, `AuthService.role()`, `TODAY`, Task 6 (`weekStart`, `addDays`, `buildDays`, `weekTotals`, `moveWorkout`, `app-calendar-week`), Task 4 (`app-workout-dialog`).
- Comportamento:
  - Stato: `weekFrom` (lunedì; iniziale = `weekStart(toIsoDate(today()))`), `athleteId` (coach: da query param `athlete`; atleta: null), `data: CalendarData|null`, `error`.
  - Barra: selettore atleta (solo coach, `ui-select` con gli atleti di `CoachLinkApi.athletes()`; cambio → `router.navigate([], {queryParams:{athlete:id}})`), `‹`/`›` (±7 giorni, disabilitati se si esce da `inBounds`), intervallo date (formato breve della lingua attiva), "Oggi", riepilogo `weekTotals` (pipe `duration`/`distanceKm`).
  - Caricamento: una pipeline RxJS `switchMap` su (`athleteId`, `weekFrom`, contatore di ricarica) → `CalendarApi.get(weekFrom, addDays(weekFrom,6), athleteId)`, così una risposta vecchia viene scartata.
  - Coach: elenco atleti vuoto → stato vuoto con link `/coach/athletes`; nessun `?athlete` → naviga (replaceUrl) al primo atleta; `?athlete` non numerico o 403 `ATHLETE_ACCESS_DENIED` → `ui-alert` con l'errore e selettore visibile.
  - `open` → `dialog.openPlanned(w, attività dello stesso giorno: non pianificate + quelle collegate ad altri pianificati del giorno, athleteId)`; `add(date)` → `dialog.openNewPlanned(date, athleteId)`; `changed` → ricarica.
  - `move` → snapshot di `data`, `data = moveWorkout(...)` (ottimistico), `PlannedWorkoutApi.move`; successo → ricarica; errore → `data = snapshot` e `ui-alert` con `errorKey`.

- [ ] **Step 1: Test** (`TODAY` fissato a `new Date(2026, 11, 3, 23, 30)`, `provideRouter` con la rotta, `AuthService` finto per il ruolo):
  - Atleta: GET `/api/calendar?from=2026-11-30&to=2026-12-06` senza `athlete_id`; nessun selettore nel DOM; "›" → GET `from=2026-12-07&to=2026-12-13`; "Oggi" → di nuovo `2026-11-30`.
  - Riepilogo mostra i totali della settimana caricata.
  - Coach con `?athlete=7` → GET `/api/athletes` e GET calendario con `athlete_id=7`; cambio atleta a 8 prima del flush della richiesta per 7 → la risposta di 7 (flush in ritardo o richiesta cancellata) non viene mostrata, quella di 8 sì.
  - Coach senza `?athlete` con atleti [5,6] → URL diventa `?athlete=5`. Coach senza atleti → testo di `calendar.noAthletes` e nessuna richiesta calendario.
  - 403 `ATHLETE_ACCESS_DENIED` → testo di `errors.ATHLETE_ACCESS_DENIED`.
  - `move` riuscito: card subito nel nuovo giorno, PATCH, poi nuovo GET calendario. `move` con PATCH 500: card di nuovo nel giorno originale e `ui-alert` visibile.
  - `athlete-dashboard.page`: il link Calendario punta a `/calendar?athlete=<id>`.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa pagina, rotta, voce di menu e link.
- [ ] **Step 4:** Esegui i test toccati → PASS.
- [ ] **Step 5:** Commit `feat: pagina calendario con selettore atleta per il coach`.

### Task 8: Vista telefono (da oggi in avanti) e verifica finale

**Files:**
- Create: `src/app/features/calendar/calendar-agenda.component.ts`
- Modify: `src/app/features/calendar/calendar.page.ts` (scelta vista con `BreakpointObserver.observe('(max-width: 800px)')` di `@angular/cdk/layout`), i18n it/en
- Test: `src/app/features/calendar/calendar-agenda.component.spec.ts`, estendi `calendar.page.spec.ts`

**Interfaces:**
- Consumes: `CalendarApi`, Task 6 (`buildDays`, `addDays`, `app-workout-card`), `TODAY`.
- Produces: `CalendarAgendaComponent` (`app-calendar-agenda`): `athleteId = input<number|null>(null)`, `today = input.required<string>()`; output `open = output<{workout: PlannedWorkout; dayActivities: ActivitySummary[]}>()`, `add = output<string>()`; metodi pubblici `loadMore()`, `loadPrevious()`, `reload()` (ricarica tutto l'intervallo già caricato, in richieste da ≤ 62 giorni con `forkJoin`). `const AGENDA_CHUNK_DAYS = 14`. (Per coerenza, anche `CalendarWeekComponent.open` può restare `PlannedWorkout`: le attività del giorno le calcola la pagina dai dati della settimana; nell'agenda i dati li ha il componente, quindi le passa nell'evento.)
- Comportamento: intervallo iniziale `[today, today+13]`; un elemento sentinella in fondo osservato con `IntersectionObserver` chiama `loadMore()` (`[to+1, to+14]`); "Giorni precedenti" in alto chiama `loadPrevious()` (`[from-14, from-1]`); "Oggi" riporta all'intervallo iniziale. Ogni giorno: intestazione (giorno della settimana + data, "oggi" evidenziato) con "+", card, oppure "Riposo". Nessun drag & drop. Cambio di `athleteId` → ripartenza dall'intervallo iniziale scartando risposte vecchie. Non andare oltre `inBounds`.
- Pagina: sotto 800px mostra `app-calendar-agenda` al posto della barra settimana/`app-calendar-week` (il selettore atleta resta); `changed` del dialog → `agenda.reload()`.

- [ ] **Step 1: Test** agenda (`IntersectionObserver` non esiste in jsdom: proteggerne l'uso con `typeof` e testare chiamando `loadMore()`/`loadPrevious()` direttamente):
  - Avvio → GET `from=2026-12-03&to=2026-12-16`; 14 intestazioni di giorno, la prima marcata oggi; giorno senza nulla → testo `calendar.rest`.
  - `loadMore()` → GET `from=2026-12-17&to=2026-12-30`, giorni accodati (28 totali).
  - `loadPrevious()` → GET `from=2026-11-19&to=2026-12-02`, giorni in testa.
  - `reload()` dopo due `loadMore()` (42 giorni) → una sola GET `from=2026-12-03&to=2027-01-13`.
  - Nessun elemento `cdkDrag` nel DOM.
- [ ] **Step 2: Test** pagina con `BreakpointObserver` finto che risponde `matches: true` → c'è `app-calendar-agenda` e non `app-calendar-week`.
- [ ] **Step 3:** Esegui → FAIL.
- [ ] **Step 4:** Implementa.
- [ ] **Step 5:** Esegui l'intera suite `npx ng test --watch=false` e `npx ng build` → tutto verde.
- [ ] **Step 6: Verifica manuale nel browser** (backend locale da `develop` con Postgres in Docker, client `npm start`): atleta → crea da zero, crea dalla libreria, trascina tra giorni, modifica data, scollega/collega; coach → seleziona atleta e pianifica; larghezza 390px → lista da oggi, scorrimento, popup a tutto schermo; tema coerente con le altre pagine. Annota l'esito nel report.
- [ ] **Step 7:** Commit `feat: vista calendario per telefono`.

**Nota di rilascio (fuori da questo piano):** al rilascio, prima API 0.3.0, poi client 0.4.0 con la riga `| 0.4.x | 0.3.0 |` in "Compatibilità con l'API" del README.
