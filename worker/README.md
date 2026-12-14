# Worker di accesso persistente (facoltativo)

Senza Worker l'app funziona già: l'accesso a Google dura circa un'ora e si rinnova con un popup. Con il Worker l'accesso resta attivo
(180 giorni di inattività) e i token si rinnovano da soli, senza popup, anche in background.

**Cosa fa:** fa da intermediario OAuth. Scambia il codice di Google con il *client secret* (che non può stare nel browser), conserva il
token di rinnovo **cifrato** (AES-GCM) in un archivio KV e dà all'app solo token d'accesso freschi di un'ora.
**Ponte e codice famiglia (come MoneyDuo e Clean Duo):** con il permesso ristretto `drive.file` un invitato non vede il file del Capofamiglia.
Il Capofamiglia (proprietario del file, con accesso persistente) **registra** la famiglia sul Worker (`house:<fileId>` = il suo token di rinnovo, cifrato);
da quel momento chi ha il file condiviso lo legge e lo scrive passando dal Worker, e chi presenta il **codice famiglia** (l'ID del file) viene aggiunto
tra gli scrittori. L'unica fonte di autorizzazione resta la condivisione su Drive, ricontrollata a ogni chiamata.

**Cosa non fa:** non conserva la cassaforte e non può leggerla: il file passa dal ponte sempre cifrato e il Worker non ha né la Password di Famiglia
né le password personali. Niente notifiche push né dispositivi.

| Endpoint | Metodo | Scopo |
|---|---|---|
| `/health` | GET | `{ok:true, auth:<configurato?>}` |
| `/auth/start` · `/auth/callback` | GET | login OAuth (Google rimanda a `/auth/callback`) |
| `/auth/refresh` · `/auth/logout` | POST | token fresco / chiusura della sessione di questo dispositivo (Bearer = id sessione) |
| `/house/register {fileId, session}` | POST | solo il proprietario: affida la famiglia al ponte con la sua sessione persistente |
| `/house/join {fileId}` | POST | codice famiglia: aggiunge l'account come scrittore (senza email, idempotente, max 20); 404 = famiglia non registrata |
| `/house/mine` | POST | le famiglie condivise con l'account e registrate sul ponte |
| `/db/meta` · `/db/read` · `/db/write?fileId=&expectedVersion=` | POST | metadati, lettura e scrittura del file (cifrato) per chi lo ha condiviso; `write` risponde **409** se la versione è cambiata |

Le chiamate `/house/*` e `/db/*` portano `Authorization: Bearer <token Google>`: il Worker controlla con `tokeninfo` che il token sia stato
emesso per il **tuo** client ID con lo scope `drive.file`, e solo da origini autorizzate. `/health` risponde `{ok, auth, bridge}`.

## Installazione (una volta sola)

```bash
node worker/scripts/generate-session-key.mjs   # stampa SESSION_KEY
cd worker && cp wrangler.example.toml wrangler.toml
# in wrangler.toml: ALLOWED_ORIGINS="https://<utente>.github.io,http://localhost:5173" e GOOGLE_CLIENT_ID
npx wrangler login
npx wrangler kv namespace create SUBS          # incolla l'id in wrangler.toml
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_KEY
npx wrangler deploy                            # poi apri <url>/health → {"ok":true,"auth":true}
```

Poi:

1. In Google Cloud, nell'ID client OAuth, aggiungi tra gli **URI di reindirizzamento autorizzati** `https://<worker>.workers.dev/auth/callback`.
2. Pubblica l'app nella schermata di consenso (*In produzione*): in *Testing* il token di rinnovo scade dopo 7 giorni e il ponte si scollega.
3. Su GitHub aggiungi la variabile `VITE_AUTH_URL` = URL del Worker (senza `/` finale) e rilancia il deploy.
4. Il Capofamiglia apre l'app e fa l'accesso (passa dal Worker): la famiglia si registra da sola sul ponte. Da qui gli invitati entrano con il link o il codice.

**Usa un Worker e una `SESSION_KEY` solo per Password Duo**, non quelli di MoneyDuo o Clean Duo.

**Sicurezza:** chi controlla il tuo account Cloudflare potrebbe usare i token di rinnovo (e quindi scaricare il file cifrato o aggiungere account alla famiglia): attiva la verifica in due passaggi. Se perdi o cambi
`SESSION_KEY` le sessioni vanno rifatte. Per revocare tutto: <https://myaccount.google.com/permissions>.
