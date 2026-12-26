# Password Duo

Password manager **familiare**, client-side e a conoscenza zero, ispirato a KeePass: un unico file JSON **cifrato** nel Google Drive del Capofamiglia,
condiviso con i familiari. Progressive Web App mobile-first (React + Vite + TypeScript + Tailwind 3), pubblicabile su GitHub Pages.

Autenticazione Google e regole di invito derivano da [Clean Duo](https://github.com/emilioamici/clean-duo) e
[MoneyDuo](https://github.com/emilioamici/money-duo): da lì vengono anche il tema Mochi (chiaro) / Zenitsu (scuro) e i due gattini.
Lo stile grafico segue [Material Design 3](https://m3.material.io) (regole in `CLAUDE.md`).

> **Icona e mascotte:** l'icona definitiva (i due gatti poliziotti con la cassaforte) è in `assets/icon-source.jpg`; `npm run icons` rigenera `pwa-*.png`, `apple-touch-icon.png`, `favicon.png` e `app-icon.png` (serve Pillow).
> Le mascotte che fanno capolino (`public/cats/*`) sono ancora quelle provvisorie di Clean Duo.

## Funzioni

- **Cassaforte:** ricerca istantanea, filtro per ambito (Tutte / Comuni / Personali), filtro per categoria, copia rapida di username e password.
- **Voci:** titolo, categoria, ambito (Personale o Comune), username, password (mostra/nascondi, copia), sito, note sicure, colore. Chi crea una voce
  *comune* (o il Capofamiglia) può modificarla; gli altri la usano in sola lettura.
- **Loghi:** «Cerca il logo online» (solo su richiesta) cerca il titolo della voce nell'App Store e su Wikidata / Wikimedia Commons, come in Money Duo, e l'icona del suo sito; si sceglie tra i loghi trovati o se ne carica uno. Escono solo il titolo (senza email né numeri lunghi) e il sito.
- **Generatore:** casuale crittografico, lunghezza 8–64, maiuscole/minuscole/numeri/simboli, indicatore di robustezza, uso in un tocco; controllo di una password esistente.
- **Categorie:** comuni a tutta la famiglia; solo il Capofamiglia le crea, rinomina, ricolora ed elimina (le voci di una categoria eliminata passano a «Generale»).
- **Impostazioni:** aspetto, famiglia e membri (inviti per email), sincronizzazione e account, sicurezza, backup, privacy e «Info sull’app» con versione e novità. Blocco automatico configurabile, «Blocca ora», cambio delle password.
- **Importazione/Esportazione:** CSV o JSON (Chrome / Edge, Bitwarden, KeePass, KeePassXC: riconosciuti dalle intestazioni) con anteprima e mappatura dei campi; le voci già presenti (stesso titolo, username e password) si saltano. **Backup cifrato** portatile (`password-duo-backup-*.json`, PBKDF2 + AES-GCM con una password solo del backup) con le voci che vedi, categorie, loghi e cronologia, che si reimporta da «Importa»; resta anche la copia del file di famiglia `.enc.json`.
- **Cronologia:** a ogni modifica di titolo, username, password, sito o note la versione precedente resta nella voce (ultime 10, cifrate con lei), da vedere, copiare e ripristinare. Nel merge tra dispositivi le cronologie si uniscono e la copia che perde entra in cronologia.
- **Offline:** copia locale cifrata in IndexedDB; sincronizzazione automatica all'apertura, dopo ogni modifica (2 s), al ritorno in primo piano, quando torna la rete e ogni 2 minuti; pulsante «Sync» manuale.
- **Solo locale:** si può usare anche senza Google (cassaforte solo sul dispositivo) e collegarla a Drive in seguito.

## Modello crittografico

Tutto avviene nel browser con la **Web Crypto API** nativa. Su Drive, nella cache locale e nel Worker non esiste mai testo in chiaro di password,
note, titoli, categorie o chiavi.

### Primitive

| Cosa | Scelta |
|---|---|
| Derivazione della chiave | **PBKDF2-SHA256**, **600.000 iterazioni** (il minimo richiesto era 300.000), salt casuale di 16 byte **per ogni blocco** |
| Cifratura | **AES-GCM a 256 bit**, IV casuale di 12 byte **nuovo a ogni cifratura** (mai riusato con la stessa chiave) |
| Dati autenticati (AAD) | legati alla posizione del blocco: `fv1\|common\|<vaultId>` e `fv1\|personal\|<vaultId>\|<memberId>` |
| Chiavi in memoria | `CryptoKey` **non esportabili** (`extractable: false`) |
| Numeri casuali | `crypto.getRandomValues` con campionamento per scarto (nessun bias del modulo) e Fisher-Yates crittografico per il mescolamento |

I parametri della derivazione (`alg`, `iter`, `salt`) stanno dentro ogni blocco, così si potranno aggiornare in futuro. Quando si legge un file altrui le
iterazioni accettate sono limitate a 100.000–5.000.000.

### Struttura del file `family-vault-db.enc.json`

```
{ schema, version, vaultId, houseName, lastUpdated,
  common:  { rev, updatedAt, kdf{salt,iter}, iv, ct },        ← categorie + voci COMUNI, chiave = Password di Famiglia
  members: [ { id, name, email, color, avatar, updatedAt, deleted?,
               personal: { rev, updatedAt, kdf, iv, ct } } ] } ← voci PERSONALI di quel membro, chiave = sua password personale
```

- **Blocco comune:** cifrato con una chiave derivata dalla **Password di Famiglia**, condivisa a voce tra i familiari. Contiene le categorie e le voci comuni.
- **Blocco personale:** ogni membro ha il suo, cifrato con una chiave derivata dalla **sua password personale**, **indipendente** dalla Password di Famiglia.
  Anche se il file è condiviso con tutta la famiglia, ognuno decifra solo il blocco comune e il proprio; i blocchi degli altri restano illeggibili.
  Un effetto utile: cambiare la Password di Famiglia non obbliga nessuno a ricifrare le proprie password personali.
- **Elenco membri in chiaro:** nome, email, colore e avatar. Servono per riconoscere chi sei (l'email dell'account Google) *prima* dello sblocco.
  Non sono segreti (chi ha il file su Drive vede già chi lo condivide). Quindi il file rivela *chi* fa parte della famiglia, il numero e la dimensione dei
  blocchi e gli orari di modifica, ma non il contenuto.
- **Blocchi non scambiabili:** grazie all'AAD, copiare il blocco personale di Anna nel record di Bruno (o viceversa) fa fallire la decifrazione: non si
  possono spostare blocchi tra posizioni.

### Flusso di sblocco

1. Si deriva la chiave comune dalla Password di Famiglia e quella personale dalla password personale (in parallelo, usando i `salt` salvati nei blocchi).
2. Si decifrano il blocco comune e il proprio blocco personale. Se uno fallisce l'app dice **quale** password è sbagliata.
3. Al **primo accesso dopo un invito** il membro non ha ancora un blocco personale: sceglie la sua password personale e il blocco viene creato.
4. I dati in chiaro e le chiavi vivono **solo in memoria**.

### Blocco automatico

La cassaforte si blocca dopo **N minuti di inattività** (1, 2, 5, 10 o 15, configurabile; predefinito 2), quando l'app resta in **background** oltre 20
secondi (disattivabile) e con «Blocca ora». Il blocco aspetta che le modifiche in corso siano ricifrate e poi butta sessione, chiavi e dati in chiaro.
La copia locale e quella su Drive sono **sempre** cifrate: ogni modifica ricifra subito il blocco interessato, quindi il blocco non perde nulla.

> Limite del browser: JavaScript non permette di sovrascrivere la memoria. Al blocco si eliminano i riferimenti e si lascia fare al *garbage collector*; le
> chiavi sono comunque non esportabili. Se la sicurezza del dispositivo è compromessa (malware, estensioni ostili) nessuna app web può proteggerti.

### Password di Famiglia e personale: cosa scegliere

- La Password di Famiglia richiede almeno **10 caratteri**, la personale almeno **8**. Preferisci **frasi lunghe**.
- **Niente PIN a 4 cifre:** chiunque abbia il file (cioè tutta la famiglia) può provare a indovinare la password personale degli altri **offline**, senza limiti
  di tentativi. 600.000 iterazioni rallentano l'attacco, non lo impediscono per segreti corti.
- **Non esiste recupero.** Se dimentichi la Password di Famiglia nessuno può decifrare le voci comuni; se dimentichi la personale perdi le tue voci personali.
  Conserva un backup cifrato e le password in un posto sicuro.

## Ruoli e regole di invito

- **Dove sta il file:** nel Drive del Capofamiglia, nella cartella `_password-duo-DB` (l'app la usa se c'è e la crea se manca). Con il permesso `drive.file` l'app vede solo le cartelle create da lei: una `_password-duo-DB` creata a mano non si vede e ne nasce un'altra. Se sposti il file l'app lo ritrova comunque dal suo ID.
- **Capofamiglia = proprietario del file su Drive.** Il ruolo si ricava ogni volta dai metadati di Drive (`owners`) confrontati con l'email dell'account: non da un campo
  nel file, che qualunque familiare con permesso di scrittura potrebbe modificare. Il file è creato con `writersCanShare: false`: **solo il proprietario può invitare o togliere persone**.
- **Invito:** *Famiglia → Membri e condivisione → Invita*. L'app condivide il file con ruolo `writer` (Drive manda l'email con il link) e aggiunge il membro all'elenco.
  Chi riceve l'invito apre il link, accede con **quell'account Google**, e viene associato al membro tramite l'email (mai duplicati).
- **Si entra solo con l'invito per email.** Non c'è un codice da passare: l'ID del file, da solo, non apre nulla. Il link nell'email (`…/#join=<id del file>`) funziona solo con l'account invitato.
- **Ponte del Worker.** Con il permesso ristretto `drive.file` l'app non vede un file creato da un altro account. Con il Worker attivo il Capofamiglia **registra** la famiglia
  (in automatico, all'avvio ogni 3 giorni e subito dopo ogni invito): l'invitato accede con Google e la famiglia **compare da sola**, senza Picker, oppure apre il link dell'email.
  Il Worker legge e scrive il file per lui solo se il suo account è tra le condivisioni su Drive, e non aggiunge mai nessuno. Il file che passa dal Worker è
  **sempre cifrato**: il Worker non conosce né la Password di Famiglia né le password personali. Il **Picker** resta l'ultimo ripiego (un tocco, dal link dell'email) se il Worker manca o non ti riconosce.
- **La Password di Famiglia non viaggia con l'invito:** va comunicata di persona.
- **Rimozione:** il Capofamiglia revoca il permesso su Drive e segna il membro come rimosso (il suo blocco personale viene eliminato dal file). Poiché la persona
  conosceva la Password di Famiglia e può avere una copia vecchia del file, **l'app consiglia di cambiare la Password di Famiglia** subito dopo.
- **Categorie:** solo il Capofamiglia vede i controlli di modifica; gli altri vedono il badge «Gestite dal Capofamiglia». *Limite:* è un controllo dell'interfaccia. Un
  familiare con permesso di scrittura e conoscenza della Password di Famiglia potrebbe, con strumenti propri, riscrivere il blocco comune. Per un'applicazione crittografica serve
  una firma del Capofamiglia sulle categorie (non implementata, vedi «Decisioni»).
- **Voci comuni:** può modificarle o eliminarle chi le ha create oppure il Capofamiglia (`createdBy`).
- **Importazione di un membro:** non crea categorie; i gruppi sconosciuti finiscono in «Generale». Le voci importate partono come **Personali**.

## Sincronizzazione e conflitti

Motore in `src/store/VaultContext.tsx`, Drive in `src/services/googleDriveService.ts`, merge in `src/services/vaultModel.ts`.

- **Controllo di versione.** Prima di scrivere si legge la `version` del file su Drive (quella che il testo chiama «versione / `headRevisionId`»: cambia a ogni scrittura) e
  si confronta con quella letta. Se è cambiata, si rilegge, si **uniscono** le modifiche e si riprova (fino a 5 volte).
- **Merge per record:** vince l'`updatedAt` più recente, a parità una scelta deterministica; le cancellazioni sono *tombstone* e non vengono mai rimosse. Il merge è commutativo e idempotente (c'è un test).
- **Un dispositivo non ricostruisce mai il file dai propri dati.** Decifra solo il blocco comune e il proprio; i blocchi personali degli altri vengono copiati **byte per byte** e, se due
  copie sono in conflitto, vince quella con `rev` più alto (c'è un test: il merge di Bruno non tocca il blocco di Anna).
- **Non si carica mai** quando: la copia locale è assente o non allineata (si adotta Drive); il blocco comune remoto non si decifra con la chiave in memoria (la Password di Famiglia
  è stata cambiata altrove: si blocca e si chiede la nuova); la cassaforte è bloccata e Drive è cambiato (non si può unire senza chiavi: si attende lo sblocco).
- **Una sync non apre né sovrascrive nulla di nuovo.** Ogni passata lavora su una «fotografia» di file e sessione: se durante le attese di rete cambia qualcosa (una modifica, un blocco, uno sblocco) non si applica niente e si riparte. Una sync lenta non può quindi riaprire una cassaforte appena bloccata (c'è un test).
- **Password cambiata altrove con modifiche non sincronizzate:** si adotta la copia di Drive, la copia locale viene **messa da parte** (cifrata, in IndexedDB) e dopo il nuovo sblocco si recuperano i blocchi la cui chiave non è cambiata. Le voci *personali* scritte offline sopravvivono a un cambio della Password di Famiglia; le voci *comuni* modificate offline in quel caso no (sono cifrate con la chiave vecchia) e l'app lo dice.
- **Errori:** sessione scaduta → «Riconnetti» (con possibilità di continuare offline); rete assente → stato Offline e nuovo tentativo; sola lettura → errore esplicito, nessun upload.

> Resta una finestra di millisecondi tra il controllo di versione e la scrittura: Drive non ha un «if-match». Non è una perdita permanente: l'altro dispositivo conserva le sue modifiche e le
> ri-fonde alla sync successiva.

## Setup Google Cloud

1. Crea un progetto su <https://console.cloud.google.com> (consigliato un progetto **solo per Password Duo**: con `drive.file` l'accesso ai file è per progetto, quindi un progetto condiviso con MoneyDuo o Clean Duo darebbe a quelle app la vista sul file cifrato) e abilita **Google Drive API** (e **Google Picker API** per il selettore).
2. **Schermata di consenso OAuth:** tipo *Esterno*, scope `https://www.googleapis.com/auth/drive.file` (non sensibile: nessuna verifica). Per l'accesso persistente
   con il Worker **pubblica l'app** (in *Testing* i token di rinnovo scadono dopo 7 giorni). In *Branding*: home page `https://<utente>.github.io/password-duo/`,
   **informativa sulla privacy** `https://<utente>.github.io/password-duo/privacy.html` (inclusa nell'app, `public/privacy.html`). Finché non è verificata compare «app non verificata»: *Avanzate → Vai a Password Duo*.
3. **Credenziali → ID client OAuth → Applicazione web.** Origini JavaScript autorizzate: `http://localhost:5173` e `https://<utente>.github.io` (solo schema e dominio).
   Se usi il Worker, aggiungi tra gli URI di reindirizzamento `https://<worker>.workers.dev/auth/callback`.
4. **Picker (ripiego per i familiari invitati).** Con il permesso ristretto `drive.file` l'app vede solo i file che ha creato o che l'utente ha scelto con il selettore di Google. Con il Worker e il ponte gli invitati entrano senza selettore; il **Picker** serve se il Worker non c'è o non è raggiungibile. Abilita la **Google Picker API**, crea una **chiave API** limitata a quella API (e al sito `https://<utente>.github.io/*`) e annota il **numero del progetto** (è l'`APP_ID`). Senza Worker **e** senza Picker il Capofamiglia usa l'app normalmente, ma nessun invitato riesce a entrare.
5. Su GitHub: *Settings → Secrets and variables → Actions → **Variables***:

| Variabile | Valore |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | ID client OAuth |
| `VITE_GOOGLE_API_KEY` · `VITE_GOOGLE_APP_ID` | chiave API e numero del progetto (Picker: ripiego per gli invitati) |
| `VITE_AUTH_URL` | URL del Worker, senza `/` finale (accesso persistente e ponte) |

Sono identificativi **pubblici** (finiscono nel codice del sito), non segreti. Il *client secret* non va mai nel repository: sta solo nel Worker.

## Accesso persistente (Worker, facoltativo)

Vedi [`worker/README.md`](worker/README.md). Senza Worker l'accesso a Google dura un'ora: l'app lo rinnova in modo silenzioso (`prompt: 'none'`) al primo tocco quando restano meno di 15 minuti, e se Google richiede il consenso compare «Riconnetti». Con il Worker l'accesso dura 180 giorni di
inattività, senza popup, e funziona il ponte per gli invitati. Il Worker non vede il contenuto della cassaforte: conserva solo i token di rinnovo di Google, cifrati, e inoltra il file sempre cifrato.

## Sviluppo

```bash
npm install
cp .env.example .env.local   # inserisci i tuoi identificativi Google (facoltativo per provare in locale)
npm run dev                  # http://localhost:5173
npm test                     # crittografia, merge, CSV, Worker
npm run build                # controlla i tipi (tsc) e costruisce in dist/
```

Senza credenziali Google puoi comunque provare l'app con **«Usa solo su questo dispositivo»**.

### Struttura

```
src/services/cryptoService.ts      Web Crypto: PBKDF2, AES-GCM, generatore, robustezza
src/services/vaultModel.ts         blocchi, sblocco, merge, cambio password, elenco membri
src/services/googleDriveService.ts Drive v3, GIS, Picker, condivisione
src/services/broker.ts · invite.ts accesso persistente (Worker) e link d'invito
src/services/bridge.ts             ponte del Worker: registrazione della famiglia, famiglie a cui sei invitato
src/services/cache.ts              copia locale cifrata (IndexedDB)
src/store/VaultContext.tsx         stato, sincronizzazione, blocco automatico
src/components/                    interfaccia (Gate, UnlockScreen, Vault/Generator/Categories/Family, fogli)
src/lib/                           CSV/JSON, appunti, tema
worker/                            Cloudflare Worker (accesso persistente e ponte)
```

## Deploy su GitHub Pages

`.github/workflows/deploy.yml` costruisce e pubblica a ogni push su `main`. In *Settings → Pages* imposta **Source: GitHub Actions**.
`vite.config.ts` calcola il `base` dal nome del repository (`/<repo>/`, oppure `/` se il repo è `<utente>.github.io`); in locale è `/`. Si può forzare con `VITE_BASE`.

### Dominio personalizzato (password-duo.duoapps.it)

Stesso schema di FM Coach: duoapps.it è registrato su Register.it e ha il DNS su Cloudflare. L'ordine conta: finché il passo 3 non è fatto l'app resta su `github.io`.

1. **DNS su Cloudflare**: `CNAME` `password-duo` → `<utente>.github.io`, **solo DNS** (nuvola grigia), altrimenti GitHub non emette il certificato.
2. **Autorizza il nuovo indirizzo prima di spostare l'app**, senza togliere i vecchi: origine `https://password-duo.duoapps.it` e redirect `https://password-duo-api.duoapps.it/auth/callback` nel client OAuth; sito `https://password-duo.duoapps.it/*` nella chiave API; `https://password-duo.duoapps.it` in `ALLOWED_ORIGINS` del Worker (anche nel tuo `wrangler.toml`, o si perde al prossimo `wrangler deploy`).
3. **GitHub**, tutto insieme: variabile di repository `VITE_BASE` = `/`; *Settings → Pages → Custom domain* `password-duo.duoapps.it`; rilancia il deploy; poi *Enforce HTTPS*. Con il deploy da Actions il file `CNAME` non serve.
4. **Worker**: *Settings → Domains & Routes → Custom domain* `password-duo-api.duoapps.it`, poi `VITE_AUTH_URL` = `https://password-duo-api.duoapps.it` e nuovo deploy. Con `workers.dev` Google mostra quell'indirizzo al posto del nome dell'app.
5. **Google Auth Platform → Branding**: nome `Password Duo`, home `https://password-duo.duoapps.it/info.html` (la pagina iniziale è una schermata di accesso e Google la rifiuta), privacy `…/privacy.html`, condizioni `…/termini.html`, dominio autorizzato `duoapps.it` (verificato in Search Console), nessun logo. Poi *Verifica del branding* e, una volta accettato, *Pubblica branding*.

Cambiando indirizzo il browser riparte da zero: accesso, preferenze, icona sulla Home e dati solo locali non passano dal vecchio al nuovo.

## Decisioni

- **Un solo file, due tipi di blocco.** Rispetta il requisito di un database condiviso su Drive con voci comuni e personali nello stesso JSON.
- **Chiave personale indipendente dalla Password di Famiglia**, per poter cambiare l'una senza toccare l'altra.
- **Capofamiglia = proprietario del file su Drive**, non un campo del file (un campo sarebbe falsificabile da chi ha accesso in scrittura).
- **Modifica delle voci comuni:** solo l'autore o il Capofamiglia (scelta mia, la specifica non la fissava).
- **Categorie non firmate.** Una firma digitale del Capofamiglia sulle categorie darebbe una garanzia crittografica oltre all'interfaccia; non è stata aggiunta per non
  complicare il modello (richiede di fissare la chiave pubblica al primo uso). È il primo miglioramento consigliato.
- **Niente Content-Security-Policy** nel `index.html`: Google Identity Services e il Picker caricano script e frame da più domini e un CSP troppo stretto li romperebbe in modo silenzioso
  (non verificabile senza un progetto Google reale). Per una messa in produzione seria è una difesa in profondità raccomandata contro lo XSS.
- **Tema:** tre scelte (Automatico / Mochi / Zenitsu) in *Famiglia → Aspetto*; `prefers-reduced-motion` ferma lo sfondo animato.
- **Pulizia degli appunti: best effort.** Il browser può rifiutare `writeText('')` se la pagina non ha il focus.
- **Tombstone senza scadenza:** le cancellazioni restano nel file (svuotate di ogni contenuto: nessun segreto), per evitare che una voce risorga da un dispositivo rimasto indietro.
- **Solo italiano**, niente catalogo di traduzioni (Clean Duo ne ha uno it/en).
- **Worker:** accesso persistente e ponte per gli invitati (stesso schema di MoneyDuo e Clean Duo); niente notifiche, dispositivi, Tuya. Il ponte controlla solo la **forma** del file che scrive (cassaforte `family-vault` v1 con blocco comune e membri, massimo 2 MB): il contenuto resta cifrato e il Worker non può leggerlo.
- **Mascotte provvisorie** (quelle di Clean Duo) in attesa di versioni a tema sicurezza; l'icona è quella definitiva.

## Prove nel browser (Playwright)

Servono Playwright e Chromium. Costruisci e avvia l'anteprima, poi lancia gli script:

```bash
npm run build && npx vite preview --port 4173 &
node e2e/locale.cjs       # cassaforte locale: crea, aggiungi, blocca/sblocca, temi chiaro e scuro
node e2e/drive-e2e.cjs    # due dispositivi (Capofamiglia + invitato) contro un Google Drive simulato in memoria
node e2e/update.cjs       # aggiornamento automatico: due versioni una dopo l'altra (usa dist/, serve solo la build)
```

## Cosa è stato verificato (e cosa no)

**Automatico (31 test):** cifratura/decifrazione con AAD, IV sempre nuovi, parametri KDF fuori intervallo, generatore (almeno un carattere per gruppo, lunghezza, uniformità, mescolamento),
file senza testo in chiaro, sblocco e distinzione tra le due password, isolamento dei blocchi personali, AAD contro lo scambio di blocchi, merge che non tocca i blocchi altrui,
merge commutativo/idempotente con tombstone, cambio delle due password, rimozione di un membro, parser CSV/JSON, endpoint del Worker.

**In browser (Playwright, iPhone 14):** con Google Drive **simulato** (script `e2e/drive-e2e.cjs`, due dispositivi): creazione della famiglia con `writersCanShare:false`, invito, ingresso di Bruno senza duplicati, isolamento delle voci personali, nessun testo in chiaro nel file su Drive, convergenza di modifiche concorrenti, ricarica con copia locale cifrata, una sync lenta che non riapre una cassaforte bloccata, bozza di una voce che non si azzera con una sync in background, cambio della Password di Famiglia (l'altro dispositivo si blocca, non scrive con la chiave vecchia e recupera le voci personali scritte offline), rimozione di un membro. Il Drive simulato è più permissivo di `drive.file`: elenca ed apre i file condivisi senza Picker, quindi **non** prova il passaggio dal selettore di Google. Con la cassaforte locale (`e2e/locale.cjs`, tema chiaro e scuro): creazione di una cassaforte locale, aggiunta di voci personali e comuni, nessun testo in chiaro in IndexedDB, blocco/sblocco con password
sbagliata e giusta, ricarica, mostra/nascondi, nessuna sfocatura sulle card (solo su nav e fogli), nessuno scorrimento orizzontale.

**Worker (test unitari):** registrazione solo del proprietario, accesso via ponte solo per chi ha il file condiviso, lettore senza scrittura, 409 sulla versione cambiata, forma della cassaforte, ingresso solo per chi è stato invitato, revoca dell'accesso del Capofamiglia, origini non autorizzate.

**Non verificato:** OAuth e Drive **reali** (le prove usano un Drive simulato che replica solo le chiamate usate dall'app), Picker reale, deploy reale del Worker e del ponte, invito reale tra due account, sincronizzazione tra due dispositivi veri. Sono i primi passi da fare dopo il setup.
