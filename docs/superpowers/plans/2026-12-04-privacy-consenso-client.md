# Informativa privacy e consenso — piano client

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pagina `/privacy` pubblica, due consensi alla registrazione, sezione Privacy nel profilo per dare o revocare il consenso cardiaco, dashboard che spiega l'assenza di dati cardiaci.

**Architecture:** Il consenso cardiaco si legge da `Me.hr_consent` (`UserApi.me()`), come già fanno profilo e dashboard: niente stato globale nuovo. La versione dell'informativa è una costante client inviata alla registrazione; il backend la verifica.

**Tech Stack:** Angular 21 standalone (signals, OnPush, reactive forms), transloco it/en, vitest (`npx ng test --watch=false`).

**Spec:** `../rust_postgre/docs/superpowers/specs/2026-12-04-privacy-consenso-design.md` (nel repository del backend). Contratto API: `../rust_postgre/docs/superpowers/plans/2026-12-04-privacy-consenso-backend.md`.

## Global Constraints

- Costante `export const PRIVACY_POLICY_VERSION = '2026-12-04';` in `src/app/core/privacy.ts`. La pagina mostra "Versione del 4 dicembre 2026" / "Version of 4 December 2026".
- Titolare: **Massimiliano Gasaro**, contatto **gasaromassimiliano@gmail.com** (decisione esplicita del titolare: compare nella pagina pubblica).
- Contratto API (dal piano backend):
  - `POST /api/auth/register` + `service_consent: boolean`, `hr_consent: boolean`, `privacy_policy_version: string`;
  - `Me` + `hr_consent: boolean`, `privacy_policy_version: string | null` (top-level);
  - `PUT /api/users/me/hr-consent` body `{ consent: boolean }` → `Me`;
  - codici nuovi `PRIVACY_POLICY_OUTDATED`, `HR_CONSENT_REQUIRED`.
- Tema esistente obbligatorio: variabili `--ui-*`, classi `ui-*`, `app-icon`, `app-confirm-modal`. Nessun colore letterale nuovo.
- Ogni chiave i18n in **entrambi** `public/i18n/it.json` e `en.json` (`i18n-keys.spec.ts`); ogni codice d'errore nuovo anche in `KNOWN_ERROR_CODES` (`errors.spec.ts`).
- Controlli prima di ogni commit: `npx ng test --watch=false` e `npx ng build`.
- Commit Conventional Commits, email `163313224+MassimilianoGasaro@users.noreply.github.com`.
- Il README (riga `| 0.5.x | 0.4.0 |`) e la versione 0.5.0 si aggiornano al rilascio, non in questo piano.

## Review Focus

1. **Registrazione con la casella del servizio tolta dopo averla messa:** il pulsante torna disabilitato e compare l'avviso → test in Task 3.
2. **Utente senza consenso che salva il profilo:** il PATCH non deve contenere `max_hr`/`resting_hr`, altrimenti il backend risponde `HR_CONSENT_REQUIRED` → test in Task 4.
3. **Revoca annullata nella finestra di conferma:** nessuna richiesta e interruttore invariato → test in Task 4.
4. **Errore di rete durante il cambio di consenso:** messaggio d'errore, stato precedente invariato → test in Task 4.
5. **Coach che apre `/privacy` o la dashboard di un atleta senza consenso:** pagina accessibile; nella dashboard nessun invito a dare il consenso → test in Task 2 e Task 5.

---

### Task 1: Modelli, costante, errori e `UserApi.setHrConsent`

**Files:**
- Create: `src/app/core/privacy.ts`
- Modify: `src/app/core/api/models.ts` (`RegisterRequest` l.17, `Me` l.40), `src/app/core/api/user-api.ts`, `src/app/core/api/errors.ts` (`KNOWN_ERROR_CODES`), `public/i18n/it.json`, `public/i18n/en.json` (`errors.PRIVACY_POLICY_OUTDATED`, `errors.HR_CONSENT_REQUIRED`), `src/app/core/api/api-services.spec.ts`, fixture `Me` nei test esistenti (es. `profile.page.spec.ts` `me()`, `fitness-section.component.spec.ts`) con `hr_consent: true, privacy_policy_version: '2026-12-04'`

**Interfaces:**
- Produces: `PRIVACY_POLICY_VERSION`; `RegisterRequest` e `Me` estesi come nel contratto; `UserApi.setHrConsent(consent: boolean): Observable<Me>`.

- [ ] **Step 1: Test che fallisce** in `api-services.spec.ts`, `describe('UserApi')`: `it('setHrConsent() PUTs the consent to /api/users/me/hr-consent')` → `expectOne({method: 'PUT', url: '/api/users/me/hr-consent'})`, body `{ consent: false }`.
- [ ] **Step 2:** `npx ng test --watch=false --include src/app/core/api/api-services.spec.ts` → FAIL.
- [ ] **Step 3:** Implementare. Testi degli errori:
  - it `PRIVACY_POLICY_OUTDATED`: "L'informativa privacy è stata aggiornata: ricarica la pagina e rileggila prima di registrarti." / en "The privacy policy has been updated: reload the page and read it again before signing up.";
  - it `HR_CONSENT_REQUIRED`: "Per salvare la frequenza cardiaca serve il consenso, che puoi dare nella sezione Privacy." / en "Saving heart rate requires your consent, which you can give in the Privacy section."
- [ ] **Step 4:** `npx ng test --watch=false` → verde (anche `errors.spec.ts` e `i18n-keys.spec.ts`).
- [ ] **Step 5:** Commit `feat: modelli e API per il consenso privacy`.

### Task 2: Pagina `/privacy` e link

**Files:**
- Create: `src/app/features/privacy/privacy.page.ts`, `src/app/features/privacy/privacy.page.spec.ts`
- Modify: `src/app/app.routes.ts` (route senza guard accanto a `reset-password`, l.30), `src/app/app.routes.spec.ts`, `src/app/features/auth/login.page.ts` (`.foot` l.73-76), `src/app/features/auth/login.page.spec.ts`, `src/app/layout/shell.component.ts` (menu utente, accanto a "Profilo" l.~337), `src/app/layout/shell.component.spec.ts`, `public/i18n/it.json`, `public/i18n/en.json` (blocco `privacy.*`, `nav.privacy`, `auth.privacyLink`)

**Interfaces:**
- Consumes: `PRIVACY_POLICY_VERSION` (Task 1), `AuthService.isLoggedIn`.
- Produces: route pubblica `/privacy`, componente `PrivacyPage`.

Pagina:
- `host: { class: 'ui-page' }`. In alto un link "Indietro" (`chevron-left`): a `/` se l'utente ha fatto l'accesso, altrimenti a `/login`. Poi titolo, riga della versione e una `ui-panel` per sezione, nello stile delle istruzioni di `import.page.ts` (l.415-423, stili l.181-192).
- Testo in `privacy.*` con chiavi indicizzate: `privacy.title`, `privacy.version`, `privacy.s1.title`/`privacy.s1.body` … `privacy.s10.*`, con un array TS di chiavi e un `@for`. Gli elenchi si scrivono come più paragrafi (`body1`, `body2`, …) o come testo continuo: transloco non rende gli array.
- Le 10 sezioni coprono, in quest'ordine, i punti 1-10 di "Informativa (`/privacy`)" nella spec: titolare e contatto (con `mailto:`), dati trattati, finalità, basi giuridiche (art. 6.1.b e art. 9.2.a), chi vede i dati, fornitori (Render a Francoforte, Neon, Cloudflare), conservazione, diritti (incluso il reclamo al Garante con link a `https://www.garanteprivacy.it`), strumenti nel browser, età minima 14 anni. Ogni fatto elencato nella spec per quel punto deve comparire.

Link:
- login: in fondo, `<a class="ui-link" routerLink="/privacy">` con `auth.privacyLink` ("Informativa privacy" / "Privacy policy");
- shell: voce del menu utente `ui-menu__item` con icona `lock` e `nav.privacy`, `routerLink="/privacy"`, `data-testid="nav-privacy"`.

- [ ] **Step 1: Test che falliscono:**
  - `app.routes.spec.ts`: `/privacy` resta `/privacy` per anonimo, atleta e coach;
  - `privacy.page.spec.ts`: mostra il titolo, "Versione del 4 dicembre 2026", "Massimiliano Gasaro" e un link `mailto:gasaromassimiliano@gmail.com`; mostra 10 sezioni; il link Indietro punta a `/login` da anonimo e a `/` con accesso;
  - `login.page.spec.ts`: esiste un link con `href` `/privacy`;
  - `shell.component.spec.ts`: il menu utente contiene `nav-privacy` con `href` `/privacy`.
- [ ] **Step 2:** `npx ng test --watch=false` → i nuovi test falliscono.
- [ ] **Step 3:** Implementare pagina, route, link, testi it/en.
- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` → verdi.
- [ ] **Step 5:** Commit `feat: pagina informativa privacy`.

### Task 3: Consensi nella registrazione

**Files:**
- Modify: `src/styles/_ui.scss` (`@mixin components`: nuova classe `.ui-check`), `src/app/features/auth/register.page.ts`, `src/app/features/auth/register.page.spec.ts`, `public/i18n/it.json`, `public/i18n/en.json` (`auth.serviceConsent`, `auth.hrConsent`, `auth.serviceConsentRequired`)

**Interfaces:**
- Consumes: `PRIVACY_POLICY_VERSION`, `RegisterRequest` esteso (Task 1).
- Produces: classe `.ui-check` (checkbox nativa + etichetta, colori del tema, focus visibile), riusata nel Task 4.

Comportamento:
- Controlli `serviceConsent` (`false`, `Validators.requiredTrue`) e `hrConsent` (`false`), sotto i campi e prima del pulsante, `data-testid` `service-consent` e `hr-consent`.
- Testi (it; en equivalente):
  - servizio: "Ho almeno 14 anni, ho letto l'informativa privacy e acconsento al trattamento dei miei dati per usare VO2maxxy." — "informativa privacy" è un link a `/privacy` con `target="_blank"` e `rel="noopener"`;
  - FC: "Acconsento al trattamento dei dati sulla mia frequenza cardiaca (dalle attività importate e dal profilo) per le statistiche di allenamento. Posso revocare il consenso in qualsiasi momento dal profilo.";
  - avviso: "Per registrarti serve il consenso al trattamento dei dati." con `ui-hint ui-hint--error`, visibile quando `serviceConsent` è toccato e non spuntato.
- Il body della richiesta si costruisce esplicitamente (non `getRawValue()`): `{ email, username, password, role, service_consent, hr_consent, privacy_policy_version: PRIVACY_POLICY_VERSION }`.

- [ ] **Step 1: Test che falliscono** in `register.page.spec.ts` (aggiornare `fillAll` per spuntare il consenso al servizio e il test "sends role athlete by default" con il body completo):
  - `disables submit until the service consent is checked`;
  - `shows the consent hint after unchecking the service consent`: spunta, togli → avviso visibile, pulsante disabilitato;
  - `sends both consents and the policy version`: con FC non spuntata → `hr_consent: false`, `service_consent: true`, `privacy_policy_version: '2026-12-04'`; con FC spuntata → `hr_consent: true`;
  - `opens the privacy policy in a new tab`: link con `href` `/privacy` e `target="_blank"`;
  - `shows the translated PRIVACY_POLICY_OUTDATED error`.
- [ ] **Step 2:** `npx ng test --watch=false --include src/app/features/auth/register.page.spec.ts` → FAIL.
- [ ] **Step 3:** Implementare stile, controlli, testi, body.
- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` → verdi.
- [ ] **Step 5:** Commit `feat: consensi privacy e cardiaco nella registrazione`.

### Task 4: Sezione Privacy nel profilo

**Files:**
- Modify: `src/app/features/profile/profile.page.ts`, `src/app/features/profile/profile-form.ts` (`buildPatch` l.118, `formValueFrom`), `src/app/features/profile/profile.page.spec.ts`, `src/app/features/profile/profile-form.spec.ts`, `public/i18n/it.json`, `public/i18n/en.json` (`profile.privacy.*`)

**Interfaces:**
- Consumes: `Me.hr_consent`, `UserApi.setHrConsent` (Task 1), `.ui-check` (Task 3), `ConfirmModalComponent.ask()`.
- Produces: `buildPatch(me, v, isAthlete, hrConsent: boolean)` che con `hrConsent === false` non include `max_hr`/`resting_hr`.

Comportamento (solo atleti, come i dati fisiologici):
- Nuova `<section class="ui-panel">` "Privacy" dopo il form e prima della sezione `danger`, fuori dal flusso di `save()`.
- Casella `.ui-check` `data-testid="hr-consent-toggle"` con lo stato di `me.hr_consent` e il testo del consenso FC; link "Leggi l'informativa privacy" a `/privacy`.
- Spuntarla chiama subito `setHrConsent(true)`; alla risposta `load(me)` e compaiono i campi FC.
- Toglierla apre `app-confirm-modal` (titolo "Revocare il consenso?", messaggio "Verranno cancellati definitivamente la frequenza cardiaca media e massima di tutte le attività, la FC massima e a riposo del profilo e i file originali delle attività.", conferma "Revoca e cancella", `danger`). Annulla → casella di nuovo spuntata, nessuna richiesta. Conferma → `setHrConsent(false)`, poi `load(me)`.
- Errore della richiesta: `ui-alert--error` con `errorKey`, casella riportata allo stato precedente.
- Senza consenso i campi `maxHr` e `restingHr` non compaiono (filtro su `numberFields`).

- [ ] **Step 1: Test che falliscono:**
  - `profile-form.spec.ts`: `buildPatch omits heart rate without consent` (valori FC cambiati, `hrConsent=false` → patch senza `max_hr`/`resting_hr`);
  - `profile.page.spec.ts`:
    - `hides heart-rate fields without consent`;
    - `granting consent PUTs true and shows the heart-rate fields`;
    - `cancelling the revoke sends nothing and keeps the toggle checked`;
    - `confirming the revoke PUTs false and hides the heart-rate fields`;
    - `shows an error and restores the toggle when the consent change fails`;
    - `coaches do not see the privacy section`.
- [ ] **Step 2:** `npx ng test --watch=false --include src/app/features/profile` → FAIL.
- [ ] **Step 3:** Implementare.
- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` → verdi.
- [ ] **Step 5:** Commit `feat: consenso cardiaco nel profilo`.

### Task 5: Dashboard senza dati cardiaci

**Files:**
- Modify: `src/app/features/dashboard/fitness/fitness-section.component.ts` (stato vuoto l.221-225, chiamata `userApi.me()` l.~325-338), `src/app/features/dashboard/fitness/fitness-section.component.spec.ts`, `public/i18n/it.json`, `public/i18n/en.json` (`dashboard.fitness.noConsent`, `dashboard.fitness.noConsentLink`)

**Interfaces:**
- Consumes: `Me.hr_consent` (Task 1).

Comportamento:
- Nella vista propria (`athleteId() === null`) la chiamata `me()` esistente salva anche `hr_consent` in un signal.
- Senza consenso, al posto dello stato vuoto abituale: "Le metriche di forma usano la frequenza cardiaca, che non stai condividendo." e un link `routerLink="/profile"` "Dai il consenso nel profilo" (`data-testid="fitness-no-consent"`).
- Vista coach (`athleteId() !== null`): stato vuoto abituale (`fitness-empty`), nessun link.

- [ ] **Step 1: Test che falliscono** in `fitness-section.component.spec.ts`:
  - `invites to give consent when the own profile has no heart-rate consent`;
  - `shows the usual empty state with consent but too few points`;
  - `coach view never shows the consent invite`.
- [ ] **Step 2:** `npx ng test --watch=false --include src/app/features/dashboard/fitness` → FAIL.
- [ ] **Step 3:** Implementare (importare `RouterLink`).
- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` → verdi.
- [ ] **Step 5:** Commit `feat: dashboard senza dati cardiaci invita al consenso`.
