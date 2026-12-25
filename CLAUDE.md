# Password Duo: regole per chi lavora sul codice

## Versioni e «Cosa c'è di nuovo» (obbligatorio a ogni pull request)
- La versione è **MAIOR.MINORE.0** (come in Money Duo): ogni pull request sale di una versione minore (1.2.0, 1.3.0…); si passa alla 2.0 solo quando lo decide il proprietario. Il controllo «Versione e novità» (`version-check.yml`, come in Trainer Team) fa fallire la PR se la versione non è più alta di quella di `main`.
- Ogni pull request aggiunge **in cima** a `RELEASES` in `src/lib/releases.ts` una voce con la versione, la data e le novità **in italiano e in inglese** (stesso numero di righe, scritte per chi usa l'app, non per chi sviluppa).
- Nella stessa pull request porta `package.json` e `package-lock.json` alla stessa versione (`npm version 1.N.0 --no-git-tag-version`). Un test (`src/lib/releases.test.ts`) controlla che coincidano con l'ultima voce.
- Le PR di Dependabot (solo dipendenze) non cambiano versione né novità. A ogni merge su `main` il workflow `release.yml` crea il tag `v<versione>` e la GitHub Release con le novità della voce corrispondente (se manca la voce, il workflow fallisce).
- Dopo il deploy l'app si aggiorna da sola, senza tasti: il service worker nuovo resta in attesa e si attiva quando nessuno sta usando l'app, cioè a cassaforte bloccata (`src/lib/appUpdate.ts`, `src/lib/autoUpdate.ts`). Chi ha qualcosa da non interrompere (moduli, operazioni in corso) usa `useHoldUpdate(…)`. Poi mostra le novità una sola volta (`pwduo:seenVersion` in localStorage); restano in Impostazioni → «Info sull'app» → «Novità».

## Controlli su GitHub
- `ci.yml`: su ogni pull request verso `main` (anche Dependabot) due controlli, «Tipi, test e build» e «Prove nel browser (e2e)» (`e2e/locale.cjs`, `e2e/drive-e2e.cjs`, `e2e/biometric.cjs` ed `e2e/update.cjs` con Playwright; `biometric.cjs` usa un autenticatore virtuale con PRF).
- `version-check.yml`: «Versione e novità» (vedi sopra; non sulle PR di Dependabot).
- `audit.yml`: `npm audit` delle dipendenze di produzione (PR che toccano le dipendenze, ogni lunedì, a richiesta).
- `deploy.yml`: test, build e pubblicazione su GitHub Pages a ogni push su `main`.
- `dependabot.yml`: una PR raggruppata a settimana per npm, una al mese per le Actions; niente Tailwind 4 automatico.

## Design
- **Material Design 3 con M3 Expressive** (<https://m3.material.io>): niente vetro, sfocature o sfumature decorative. Il riferimento visivo è **Money Duo** (`emilioamici/money-duo`): stesse forme e stessi componenti, con i colori di Password Duo.
- Token: tutti in `src/styles/tokens.css` con i nomi ufficiali (`--md-sys-color-*`, `--md-sys-typescale-*`, `--md-sys-shape-corner-*`, `--md-sys-motion-*`, `--md-sys-state-*`). Il file è **generato**: non si modifica a mano, si cambia `scripts/generate_theme.mjs` e si lancia `node scripts/generate_theme.mjs [seed] [terziario]`. `src/styles/tokens.test.ts` controlla il contrasto WCAG AA e i colori scritti fuori dal CSS.
- Colori: solo i ruoli (`bg-primary-container text-on-primary-container`, `bg-surface-container`…), mai HEX nei componenti. Sopra un contenitore va sempre il suo colore `on-…`. I colori scelti dall'utente passano da `tonal()` (`src/components/icons.tsx`); punteggi e robustezza da `scoreRole()` (`src/components/Loading.tsx`).
- Tema scuro: superfici, testi e contorni sono grigi senza tinta (palette `neutral-dark`, croma 0), dal quasi nero `#0e0e0e` all'antracite `#353535`; il colore sta solo negli accenti. Un test lo controlla.
- Testi: scala tipografica di Material (`text-title-lg`, `text-body-md`…), Google Sans Flex e Roboto Mono serviti dal sito (mai da Google Fonts). Titolo di pagina `text-headline-md`. Titoli con `font-brand … emphasized` (peso 600; il titolo della Cassaforte 500, quelli di fogli e dialoghi 400). Il riepilogo della Cassaforte ha le misure di quello di Money Duo (40/17/15/13 px), `rounded-digits` arrotonda il numero grande. Sempre sentence case.
- Forme: `rounded-xs` 4, `sm` 8, `md` 12, `lg` 16, `lg-inc` 20, `xl` 28 (solo finestre), `xl-inc` 32, `xxl` 48, `full` (non sono i valori di base di Tailwind). Card e voci di elenco 12, riquadri interni 16. `shape` + `shape-cookie`, `shape-cookie-4`, `shape-sunny` per le forme Expressive, che si trasformano l'una nell'altra.
- Classi: `btn` + `btn-filled` | `btn-tonal` | `btn-outlined` | `btn-text` | `btn-elevated` | `btn-danger` (e `btn-lg`), `icon-btn`, `chip` (e `chip-assist`), `fab`, `card` | `card-outlined` | `card-elevated`, `panel`, `list` (una card sola, voci divise da linee), `stack` (card separate a 12 px: schede delle Impostazioni), `rows` (righe di un gruppo in un foglio, divise da linee), `badge`, `notice`, `label`, `hint`; `state` dà velo e onda a qualsiasi elemento toccabile. I campi hanno sempre il contorno.
- Movimento: `SPRING` ed `EASE` di `src/lib/motion.ts` per Framer Motion, `--md-sys-motion-spring-*` nel CSS. «Riduci movimento» va sempre rispettato.
- Componenti in `src/components/ui.tsx`: `TextField`, `PasswordInput`, `SelectField`, `TextArea` (con `helper` ed `error`), `Chip`, `Segmented` (ogni scelta singola fra poche voci, anche i nomi delle persone: segmenti uguali, linee divisorie, spunta; mai chip al suo posto), `Toggle`, `CheckRow`, `Accordion`, `Expand`, `Sheet` (foglio dal basso, dialogo al centro da 600 px; nei moduli `save={{ form: id }}` mette «Salva» in alto a destra); in `Loading.tsx` `LoadingIndicator` e `WavyProgress`. Per le conferme `askConfirm()` (`src/lib/confirm.ts`), mai `window.confirm`.
- Schermi: `medium:` 600 px, `expanded:` 840 px, `large:` 1200 px. Schede Cassaforte, Generatore, Categorie, Impostazioni: barra in basso su telefono (senza Impostazioni, che si apre dall'ingranaggio in alto nella Cassaforte; si nasconde scorrendo in giù; negli e2e si tocca con `goTab` di `e2e/_nav.cjs`), rail da 600 px, drawer da 1200 px.
- Barra in alto (`TopBar`, `PageHeader`): i due gattini a sinistra in **tutte** le schede, segno distintivo delle app Duo; a destra solo icone, nell'ordine sincronizzazione (`SyncButton`), azioni della scheda, blocco, Impostazioni. Ricerca e filtri della Cassaforte si aprono da lì.
- Icone: **Lucide** (`lucide-react`), le stesse di Money Duo dove la funzione è la stessa. 24 px nella navigazione, 20 nella barra in alto e nelle righe, 18 dentro pulsanti e chip, 14 nei badge.

## Altro
- Testi dell'app in italiano.
- Nessun dato personale nel repository.
