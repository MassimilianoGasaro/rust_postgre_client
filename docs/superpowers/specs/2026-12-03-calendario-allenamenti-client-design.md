# Calendario allenamenti: client

Data: 2026-12-03
Repo: `rust_postgre_client` (Angular 21, signals, transloco it/en, `@angular/cdk`, test vitest).
Backend: già su `develop` di `rust_postgre`; contratto API in `rust_postgre/docs/superpowers/specs/2026-12-03-calendario-allenamenti-design.md` (§3). Questo documento non cambia il backend.

Legenda: **[deciso]** = scelto dal proprietario; **[scelta del designer]** = default proposto durante il design, modificabile; il resto è lasciato al builder.

## 1. Intento

Dare all'atleta (e al suo coach) il calendario degli allenamenti sul modello TrainingPeaks/Coros: guardare la settimana, pianificare allenamenti strutturati, spostarli, confrontarli con quanto svolto, e una libreria di modelli riutilizzabili.

Uso principale **[deciso]**: l'atleta apre il calendario, da PC o dal telefono, per vedere la settimana. Anche il coach lo usa, per i suoi atleti, con un selettore dell'atleta **[deciso]**.

## 2. Aspetto

- **Tema** **[deciso]**: sempre quello già presente nell'app (variabili `--ui-*` e classi `ui-*` di `src/styles/_ui.scss`, tema scuro con accento arancione, `app-icon`, `app-confirm-modal`, `<dialog>` nativo). Le bozze viste in brainstorming fissano solo la **struttura**, non colori o stile. Niente librerie UI nuove.
- I colori per sport (bordo sinistro delle card) e per tipo di step sono nuove variabili `--ui-*` coerenti con il tema **[scelta del designer]**.
- Icone di sport: si aggiungono a `IconName` le icone necessarie (corsa, bici, nuoto, camminata, escursione, forza, altro) nello stesso stile SVG a tratto **[scelta del designer]**. Servono anche icone per calendario e libreria nel menu.
- Tutti i testi in `public/i18n/it.json` ed `en.json`.

## 3. Navigazione

- Due voci nuove nel menu, per **entrambi** i ruoli: **Calendario** e **Libreria** **[deciso]**.
- Rotte **[scelta del designer]**: `/calendar` e `/library`, dentro la shell, senza `roleGuard` di ruolo (solo `authGuard`). Il coach sceglie l'atleta nel calendario; l'atleta selezionato sta nel query param `?athlete=<id>` (così si può linkare e ricaricare). Dalla pagina `coach/athletes/:id` un link "Calendario" porta a `/calendar?athlete=<id>`.
- Coach senza atleti collegati: stato vuoto con link a `/coach/athletes`. Coach senza `?athlete`: si seleziona il primo atleta dell'elenco. `?athlete` non valido o non più collegato (403 `ATHLETE_ACCESS_DENIED`): messaggio di errore e si torna al selettore.
- Per l'atleta il selettore non c'è e `athlete_id` non si manda.

## 4. Calendario

### 4.1 PC: settimana **[deciso]**

- Sette colonne lun–dom (settimana che inizia il lunedì **[scelta del designer]**), giorno di oggi evidenziato.
- Barra in alto: selettore atleta (solo coach), `‹` settimana precedente, intervallo date, `›` successiva, "Oggi".
- Riepilogo della settimana **[scelta del designer, confermata nella bozza]**: previsto (somma di `planned_duration_s` e `planned_distance_m` non nulli) e svolto (somma delle attività della settimana, collegate e non pianificate: `moving_s` se presente altrimenti `elapsed_s`, e `distance_m`).
- Ogni giorno: le card in ordine di creazione (come arrivano dall'API, pianificati prima, poi "solo svolto") e in fondo un pulsante **+** che apre il popup in modalità creazione con quella data.
- Card di un allenamento pianificato **[deciso]**: icona sport, nome, durata, distanza (se presenti), descrizione (max 2 righe, troncata). Niente grafico. Clic → popup di modifica.
- Stati della card **[scelta del designer, confermata nella bozza]**:
  - collegato a un'attività → evidenziato come "svolto" con durata e distanza reali dell'attività;
  - data passata (prima di oggi, data locale del browser via `TODAY`) e nessuna attività → etichetta "non svolto";
  - altrimenti neutro.
- Attività non pianificate → card "solo svolto" (stile tratteggiato/attenuato): icona sport, nome, durata, distanza. Non trascinabili, non cliccabili in questa fase **[scelta del designer]**.
- **Drag & drop** **[deciso]** con `@angular/cdk/drag-drop`: solo le card pianificate si trascinano; rilasciarle su un altro giorno della settimana visibile fa `PATCH /api/planned-workouts/:id {date}`. Aggiornamento ottimistico (la card si sposta subito), poi si ricarica la settimana (l'abbinamento automatico può collegare o scollegare attività). In caso di errore la card torna al suo posto e compare un messaggio. Rilasciare sullo stesso giorno non fa nulla.
- Su touch il drag & drop non è richiesto: per spostare si cambia la data nel popup.

### 4.2 Telefono: da oggi in avanti **[deciso]**

- Sotto una larghezza di soglia (il builder sceglie il valore in linea con i `@media` esistenti, 800px) la vista diventa una **lista verticale di giorni** che parte da **oggi**: intestazione del giorno con **+**, poi le sue card (stesse card e stessi stati del PC). Giorno senza nulla: "Riposo" **[scelta del designer]**.
- Scorrendo verso il fondo si caricano altri giorni successivi (a blocchi, es. 14 giorni per richiesta, entro il limite di 62 dell'API) **[scelta del designer]**. Un comando in alto carica i giorni precedenti a blocchi; "Oggi" riporta all'inizio.
- Nessun drag & drop; spostamento dalla data del popup.

### 4.3 Dati

- `GET /api/calendar?from&to[&athlete_id]` per l'intervallo visibile (settimana su PC, blocchi su mobile). Le date sono stringhe `YYYY-MM-DD` dell'API: non convertirle con fusi orari; il "giorno" di un'attività è già `local_date` calcolato dal server nel fuso dell'atleta.
- Dopo ogni modifica (creazione, salvataggio, spostamento, eliminazione, collegamento) si ricarica l'intervallo visibile.
- Errori: formato esistente (`errors.ts`, chiavi transloco per `code`).

## 5. Popup allenamento **[deciso, struttura confermata nella bozza]**

Un solo componente per creare e modificare un allenamento pianificato, in `<dialog>` come `confirm-modal`; su telefono a tutto schermo.

- **Creazione**: due schede "Da zero" / "Dalla libreria". Dalla libreria si sceglie un proprio modello (elenco `GET /api/workout-templates`, con ricerca per nome) e i campi si riempiono con una **copia** del dettaglio (`GET /api/workout-templates/:id`), modificabile prima di salvare. Il salvataggio usa sempre la forma con contenuto completo di `POST /api/planned-workouts` **[scelta del designer]**: così le modifiche fatte prima di salvare non vanno perse (`template_id` non serve).
- **Campi**: sport (obbligatorio), nome (≤ 100), data, descrizione (≤ 300, con contatore).
- **Editor degli step**:
  - elenco ordinato di step e blocchi "Ripeti N volte" (2–99) con i loro step (1–20); niente blocchi annidati; al massimo 50 elementi al primo livello. Pulsanti "+ Step", "+ Blocco ripetuto", "+ step nel blocco", elimina.
  - step: tipo (riscaldamento, allenamento, recupero, defaticamento); durata: tempo (input `h:mm:ss` / `mm:ss`), distanza (valore con unità m/km **[scelta del designer]**, salvato in metri), tasto lap; obiettivo: nessuno, ritmo (input `mm:ss` al km, salvato in s/km; per il nuoto si mostra e si inserisce al 100 m e si converte **[scelta del designer]**), FC (bpm), potenza (W), cadenza (rpm/spm), con min e max.
  - riordino: su PC trascinando una maniglia (cdk drag-drop, all'interno dello stesso livello), su telefono frecce ↑↓ **[scelta del designer, confermata]**.
- **Totali previsti**: il client calcola in diretta la stessa regola del backend (durata solo se tutti gli step sono a tempo, distanza solo se tutti a distanza, moltiplicando le ripetizioni) e mostra il valore con etichetta "calcolato"; l'utente può scrivere un valore, che diventa "manuale" e viene inviato come `planned_duration_s` / `planned_distance_m`; un comando lo riporta a calcolato (campo omesso). In modifica, i flag `duration_is_manual` / `distance_is_manual` della risposta decidono lo stato iniziale.
- **Validazione** lato client con gli stessi limiti del backend (messaggi accanto ai campi); un `400 VALIDATION_FAILED` del server si mostra comunque nel popup.
- **Attività svolta** (solo in modifica): attività collegata (sport, nome, ora, durata, distanza) con "Scollega" (`DELETE …/activity`) e "Cambia" che elenca le attività dello **stesso giorno** prese dai dati del calendario (non pianificate e collegate ad altri allenamenti, che verrebbero spostate qui come da spec backend) → `PUT …/activity {activity_id}`. Se il collegamento perde una gara (`409 ACTIVITY_LINK_TAKEN`) si mostra un messaggio e si ricarica.
- **Pulsanti**: Elimina (con `app-confirm-modal`, solo in modifica), "Salva anche in libreria" (crea un modello con lo stesso contenuto via `POST /api/workout-templates`, senza chiudere il popup, con conferma visiva) **[scelta del designer, confermata]**, Annulla, Salva (`POST` o `PUT`; se la data è cambiata in modifica anche `PATCH {date}`).
- Chiudere con modifiche non salvate: chiede conferma **[scelta del designer]**.
- Per il coach il popup agisce sul calendario dell'atleta selezionato (`athlete_id` nella creazione); la libreria proposta è quella del coach.

## 6. Libreria **[deciso: solo la pagina, niente pannello nel calendario]**

- Pagina `/library`: titolo, "+ Nuovo modello", ricerca per nome e filtro per sport (lato client sull'elenco), griglia di card (icona sport, nome, durata, distanza) con Modifica, Duplica, Elimina.
- Clic su una card o Modifica → lo stesso editor del popup in modalità "modello": senza data, senza schede "da zero/dalla libreria", senza attività svolta, senza "Salva anche in libreria" (`POST`/`PUT /api/workout-templates`).
- Duplica: crea un nuovo modello con lo stesso contenuto e nome "<nome> (copia)" troncato a 100 caratteri **[scelta del designer]**.
- Elimina con `app-confirm-modal` (gli allenamenti già pianificati non cambiano).
- Libreria vuota: stato vuoto con invito a creare il primo modello.
- La libreria è sempre quella dell'utente collegato (il coach vede la sua, l'atleta la sua).

## 7. Versioni e rilascio

- Il client userà endpoint presenti solo nella prossima versione dell'API (0.3.0, MINOR per `feat`). Al rilascio: prima l'API 0.3.0, poi il client 0.4.0, con una nuova riga nella tabella "Compatibilità con l'API" del README (`0.4.x | 0.3.0`).

## 8. Non-obiettivi

Pannello libreria nel calendario, drag & drop su touch, vista mensile, dettaglio dell'attività svolta, collegamento manuale partendo da una card "solo svolto", zone/percentuali, grafico degli step, condivisione della libreria, modifiche al backend.

## 9. Anti-obiettivi

- Uno stile diverso dal resto dell'app.
- Una card che dopo un drag & drop fallito resta nel giorno sbagliato senza avviso.
- Giorni sfalsati per conversioni di fuso sulle date `YYYY-MM-DD`.
- Perdere modifiche dell'editor senza conferma.
- Il coach che vede o modifica il calendario dell'atleta sbagliato dopo aver cambiato selezione (richieste vecchie che arrivano tardi devono essere ignorate).

## 10. Verifica

Test vitest come gli esistenti (componenti con `HttpTestingController`, `TODAY` fissato) per: costruzione della settimana e della lista mobile; stati delle card (svolto, non svolto, solo svolto); spostamento con successo e con errore (ritorno al posto); popup in creazione da zero e da libreria, modifica, cambio data, eliminazione, collegamento/scollegamento; editor degli step (aggiunta, blocchi, limiti, conversioni tempo/distanza/ritmo, totali calcolati e manuali); libreria (elenco, filtri, duplica, elimina); selettore atleta del coach e richieste fuori ordine. `ng build` e `ng test` verdi; verifica manuale nel browser su larghezza PC e telefono.
