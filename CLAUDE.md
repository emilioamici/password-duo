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
- **Material Design 3** (<https://m3.material.io>), non più lo stile Liquid Glass di Money Duo: niente vetro, sfocature o sfumature decorative.
- Colori: solo i ruoli di Material (`bg-primary-container text-on-primary-container`, `bg-surface-container`…), valori in `src/index.css`, nomi in `tailwind.config.js`. Sopra un contenitore va sempre il suo colore `on-…`. I colori scelti dall'utente passano da `tonal()` (`src/components/icons.tsx`).
- Testi: scala tipografica di Material (`text-title-lg`, `text-body-md`, `text-label-lg`…), Roboto e Roboto Mono serviti dal sito (mai da Google Fonts).
- Icone: Material Symbols Rounded in `src/components/symbols.tsx`, file generato da `scripts/generate_symbols.mjs`.
- Classi: `btn-primary` (pieno), `btn-soft` (tonale), `btn-danger`, `btn-ghost` (solo testo), `btn-lg`, `icon-btn`, `chip`, `fab`, `card`, `list` (elenco segmentato), `badge`, `notice`, `label`, `hint`; `state` dà velo e onda a qualsiasi elemento toccabile.
- Componenti in `src/components/ui.tsx`: `TextField`, `PasswordInput`, `SelectField`, `TextArea`, `Chip`, `Segmented`, `Toggle`, `CheckRow`, `Accordion`, `Sheet`. Per le conferme `askConfirm()` (`src/lib/confirm.ts`), mai `window.confirm`.
- Schede: Cassaforte, Generatore, Categorie, Impostazioni (barra di navigazione con icone e nomi su telefono, barra laterale da 768 px, estesa da 1024 px).

## Altro
- Testi dell'app in italiano.
- Nessun dato personale nel repository.
