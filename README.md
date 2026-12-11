# VO2maxxy - client web

Client Angular (Material, Transloco, ECharts) per la piattaforma di allenamento sportivo. Il backend Rust e' un repository separato: https://github.com/MassimilianoGasaro/rust_postgre

## Prerequisiti

- Node.js 22.12 o superiore (Angular 21) e **npm 11 o superiore**
- Backend avviato in HTTPS su `https://localhost:3000` (certificato self-signed): in sviluppo `proxy.conf.json` inoltra `/api` al backend con `secure: false`.

## Installazione

```bash
npm install
```

Con npm 10, `npm install` fallisce con `Cannot read properties of null (reading 'edgesOut')` (bug di npm 10 nella risoluzione delle peer dependency di vitest/jsdom). Aggiorna npm (`npm i -g npm@11`) oppure usa `npx npm@11 install`.

## Avvio in sviluppo

Con il backend gia' in esecuzione:

```bash
npm start
```

L'app e' servita su http://localhost:4200; le chiamate a `/api/...` passano dal proxy.

## Deploy

L'app deve essere servita dalla **radice del sito** (`/`): le traduzioni sono caricate dal percorso assoluto `/i18n/<lingua>.json`, quindi un deploy in un sotto-percorso (es. `https://host/app/`) non le trova.

### Indirizzo del backend

In sviluppo le chiamate `/api/...` restano relative (proxy di `ng serve`). La build di produzione usa `src/environments/environment.prod.ts`: `apiBaseUrl` e' l'indirizzo pubblico del backend (`https://api.vo2maxxy.com`, dominio personalizzato del servizio Render) e viene anteposto alle chiamate `/api/...`. Il backend deve avere `CORS_ORIGIN` uguale all'indirizzo del client (`https://vo2maxxy.com`): e' ammessa una sola origine, quindi il client raggiunto da `rust-postgre-client.pages.dev` non riesce a chiamare l'API.

Domini (registrati e gestiti su Cloudflare):

- `vo2maxxy.com`: client, collegato al progetto Pages (Custom domains); è anche il mittente delle email (`noreply@vo2maxxy.com`), dominio verificato su Resend;
- `app.vo2maxxy.com`: vecchio indirizzo del client, da reindirizzare a `vo2maxxy.com` (regola di redirect in Cloudflare);
- `api.vo2maxxy.com`: backend, record CNAME verso il servizio Render (DNS only).

### Cloudflare Pages

Il deploy parte dalla CI (`.github/workflows/ci.yml`, job `deploy`) a ogni push su `main`, solo se test e build sono verdi. La build avviene su GitHub (serve npm 11), Cloudflare riceve solo i file statici (progetto "Direct Upload"). Senza `404.html`, Pages serve `index.html` per ogni percorso: le route Angular funzionano anche ricaricando la pagina.

Configurazione una tantum:

1. Crea il progetto: `npx wrangler login` e poi `npx wrangler pages project create rust-postgre-client --production-branch=main` (oppure dalla dashboard: Workers & Pages → Create → Pages → Upload assets, con lo stesso nome).
2. Crea un API token (My Profile → API Tokens) con il permesso **Account → Cloudflare Pages → Edit**.
3. Nel repo GitHub (Settings → Secrets and variables → Actions) aggiungi `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` (l'ID e' nella dashboard Cloudflare, colonna di destra della pagina Workers & Pages).

## Compatibilità con l'API

Versione minima del backend ([rust_postgre](https://github.com/MassimilianoGasaro/rust_postgre)) richiesta da ogni versione del client. Si aggiunge una riga solo quando la versione minima cambia; in quel caso l'API va rilasciata prima del client (vedi [RELEASING.md](RELEASING.md)).

| Client | API minima |
|---|---|
| 0.1.x | 0.1.0 |
| 0.2.x | 0.2.0 |
| 0.3.x | 0.2.0 |
| 0.4.x | 0.3.0 |
| 0.5.x | 0.4.0 |

La versione dell'API pubblicata si legge da `GET /api/health` (campo `version`).

## Test e build

```bash
npx ng test            # test unitari (Vitest), modalita' watch
npx ng test --watch=false
npx ng build
```

## Internazionalizzazione

Le traduzioni sono in `public/i18n/it.json` (default) e `public/i18n/en.json`: le due lingue devono avere lo stesso insieme di chiavi (verificato da `src/app/i18n-keys.spec.ts`).

## Contribuire e licenza

Come contribuire (fork, branch, commit, controlli prima della PR) e' descritto in [CONTRIBUTING.md](CONTRIBUTING.md). Il progetto e' distribuito con licenza [MIT](LICENSE).

La procedura di rilascio (versione, tag, Release) e' in [RELEASING.md](RELEASING.md).
