# Password Duo: regole per chi lavora sul codice

## Versioni e «Cosa c'è di nuovo» (obbligatorio a ogni pull request)
- La versione è **MAIOR.MINORE.0** (come in Money Duo): ogni pull request che porta novità per chi usa l'app sale di una versione minore (1.2.0, 1.3.0…); si passa alla 2.0 solo quando lo decide il proprietario.
- Ogni pull request che cambia qualcosa per chi usa l'app aggiunge **in cima** a `RELEASES` in `src/lib/releases.ts` una voce con la versione, la data e le novità **in italiano e in inglese** (stesso numero di righe, scritte per chi usa l'app, non per chi sviluppa).
- Nella stessa pull request porta `package.json` e `package-lock.json` alla stessa versione (`npm version 1.N.0 --no-git-tag-version`). Un test (`src/lib/releases.test.ts`) controlla che coincidano con l'ultima voce.
- Le PR di Dependabot (solo dipendenze) non cambiano versione né novità. A ogni merge su `main` il workflow `release.yml` crea il tag `v<versione>` e la GitHub Release con le novità della voce corrispondente (se manca la voce, il workflow fallisce).
- Dopo il deploy l'app mostra «È disponibile una nuova versione · Aggiorna» (service worker in attesa, `src/lib/appUpdate.ts`), poi le novità una sola volta (`pwduo:seenVersion` in localStorage); restano in Impostazioni → «Info sull'app» → «Novità».

## Controlli su GitHub
- `ci.yml`: tipi, test e build su ogni pull request verso `main` (anche Dependabot).
- `audit.yml`: `npm audit` delle dipendenze di produzione (PR che toccano le dipendenze, ogni lunedì, a richiesta).
- `deploy.yml`: test, build e pubblicazione su GitHub Pages a ogni push su `main`.
- `dependabot.yml`: una PR raggruppata a settimana per npm, una al mese per le Actions; niente Tailwind 4 automatico.

## Design
- Stesso design di Money Duo (Liquid Glass): `src/index.css` e `tailwind.config.js` vengono da lì. Il vetro solo su navigazione, comandi e fogli; il contenuto (`.card`, `.input`) resta pieno.
- Classi: `btn-primary`, `btn-soft`, `btn-danger`, `btn-ghost`, `tool-btn`, `icon-btn`, `chip` / `chip-on`, `input`, `label`, `fab`.
- Schede: Cassaforte, Generatore, Categorie, Impostazioni (barra a pillola con sole icone su telefono, barra laterale da 768 px).

## Altro
- Testi dell'app in italiano.
- Nessun dato personale nel repository.
