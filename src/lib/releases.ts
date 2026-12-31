/**
 * Versioni dell'app e novità mostrate dopo ogni aggiornamento («Cosa c'è di nuovo»), come in Money Duo.
 *
 * Numerazione MAIOR.MINORE.0: ogni pull request che porta novità per chi usa l'app sale di una versione minore (1.2.0, 1.3.0…);
 * si passa alla 2.0 solo quando lo decide il proprietario. Ogni pull request aggiunge qui una voce IN CIMA e porta `package.json`
 * alla stessa versione: un test controlla che le due cose coincidano. Vedi CLAUDE.md.
 */
export interface Release {
  version: string
  /** data del rilascio, AAAA-MM-GG */
  date: string
  /** novità in italiano, una per riga: cosa è cambiato per chi usa l'app */
  it: string[]
  /** le stesse novità in inglese (stesso numero di righe): servono alle note della GitHub Release */
  en: string[]
}

export const RELEASES: Release[] = [
  {
    version: '1.24.0', date: '2026-12-31',
    it: [
      'In Impostazioni → «Info sull\'app» trovi il collegamento a duoapps.it, la pagina che presenta Zenitsu, Mochi e tutte le loro app.',
    ],
    en: [
      'In Settings → "Info sull\'app" you will find a link to duoapps.it, the page that introduces Zenitsu, Mochi and all their apps.',
    ],
  },
  {
    version: '1.23.0', date: '2026-12-26',
    it: [
      'La ricerca del logo ora funziona come in Money Duo: cerca il nome dell\'account tra le app dell\'App Store e i loghi ufficiali di Wikidata, oltre all\'icona del sito, e per ogni logo ti mostra nome e descrizione.',
      'Se il logo giusto non c\'è, puoi riprovare con un altro nome o con un sito.',
      'La ricerca parte solo quando la chiedi tu e invia solo il titolo e il sito della voce, mai username o password. L\'informativa sulla privacy è aggiornata.',
    ],
    en: [
      'Logo search now works like in Money Duo: it looks up the account name among App Store apps and the official logos on Wikidata, as well as the site icon, and shows a name and description for each logo.',
      'If the right logo is not there, you can try again with another name or a site.',
      'The search only runs when you ask for it and only sends the title and site of the entry, never usernames or passwords. The privacy notice has been updated.',
    ],
  },
  {
    version: '1.22.0', date: '2026-12-26',
    it: [
      'Al posto degli animaletti, ogni persona è ora indicata dall\'iniziale del suo nome, nel suo colore: nell\'elenco della famiglia, nella condivisione, nei badge delle password e nella schermata di sblocco.',
    ],
    en: [
      'Instead of the little animals, each person is now shown with the initial of their name, in their own color: in the family list, when sharing, on password badges and on the unlock screen.',
    ],
  },
  {
    version: '1.21.0', date: '2026-12-26',
    it: [
      'Il codice famiglia non c\'è più: in famiglia si entra solo con l\'invito per email del Capofamiglia, da Impostazioni → Famiglia → Invita un membro.',
      'Chi è già nella famiglia non deve fare nulla: accesso e password restano come prima.',
    ],
    en: [
      'The family code is gone: people join a family only through an email invite from the Head of family, in Settings → Family → Invite a member.',
      'If you are already in a family there is nothing to do: your access and passwords stay as they were.',
    ],
  },
  {
    version: '1.20.0', date: '2026-12-26',
    it: [
      'I selettori della Cassaforte («Tutte, Comuni, Con alcuni, Personali» e quello con i nomi delle persone) sono ora uguali a quelli di Money Duo, come tutti gli altri dell\'app.',
      'Voci e categorie stanno in un unico riquadro diviso da linee; barra in alto, titoli, riepilogo, Impostazioni, scelta del tema e filtri seguono lo stile di Money Duo.',
      'L\'elenco delle password è più compatto: ogni voce sta su due righe, i badge compaiono solo quando servono e username e password si copiano dalle icone a destra.',
      'I due gattini ti accolgono con le stesse pose di Money Duo: al primo accesso, quando la cassaforte è bloccata o vuota e quando una ricerca non trova nulla.',
    ],
    en: [
      'The Vault selectors (“All, Shared by everyone, With some, Personal” and the one with people\'s names) now match Money Duo, as do all the others in the app.',
      'Entries and categories sit in a single panel split by lines; top bar, titles, summary, Settings, theme choice and filters follow the Money Duo style.',
      'The password list is more compact: each entry fits on two lines, badges appear only when needed, and username and password are copied from the icons on the right.',
      'The two kittens greet you with the same poses as Money Duo: on first sign-in, when the vault is locked or empty, and when a search finds nothing.',
    ],
  },
  {
    version: '1.19.0', date: '2026-12-24',
    it: ['Le icone di tutta l\'app sono ora le stesse di Money Duo. Funzioni e posizioni non cambiano.'],
    en: ['Icons across the whole app are now the same as in Money Duo. Features and positions are unchanged.'],
  },
  {
    version: '1.18.0', date: '2026-12-24',
    it: [
      'Password Duo ora si trova su password-duo.duoapps.it: il vecchio indirizzo ti porta lì. La prima volta accedi di nuovo con Google, riattiva Face ID o impronta e aggiungi di nuovo l\'icona alla schermata Home.',
      'La pagina che spiega cos\'è Password Duo dice subito che è pubblica e si legge senza accedere.',
    ],
    en: [
      'Password Duo now lives at password-duo.duoapps.it: the old address takes you there. The first time, sign in with Google again, turn Face ID or fingerprint back on and add the icon to your home screen again.',
      'The page explaining what Password Duo is now says up front that it is public and can be read without signing in.',
    ],
  },
  {
    version: '1.17.0', date: '2026-12-24',
    it: [
      'I due gattini sono sempre in alto a sinistra, in tutte le schede.',
      'In alto ci sono solo icone, come in Money Duo: sincronizzazione (nuvola con la spunta verde quando è tutto salvato), ricerca, filtri, blocco e Impostazioni.',
      'Su telefono le Impostazioni si aprono dall\'ingranaggio in alto a destra nella Cassaforte, non più dalla barra in basso.',
      'La ricerca si apre dalla lente; tipo e categoria si scelgono dalla nuova finestra «Filtri».',
      'Tutte, Comuni, Con alcuni e Personali stanno subito sotto il titolo, con la spunta sulla scelta attiva.',
      'Se la sincronizzazione ha un problema, toccando la sua icona arrivi direttamente ai dettagli.',
    ],
    en: [
      'The two kittens are always at the top left, in every tab.',
      'The top bar now has icons only, as in Money Duo: sync (a cloud with a green tick when everything is saved), search, filters, lock and Settings.',
      'On phones, Settings opens from the gear at the top right of the vault, no longer from the bottom bar.',
      'Search opens from the magnifying glass; type and category are chosen in the new «Filtri» (Filters) window.',
      'All, Common, With some and Personal sit right below the title, with a tick on the active choice.',
      'If sync has a problem, tapping its icon takes you straight to the details.',
    ],
  },
  {
    version: '1.16.0', date: '2026-12-24',
    it: [
      'Ci sono una pagina pubblica che spiega cos\'è Password Duo e le condizioni d\'uso complete, in italiano e in inglese: si aprono dalla pagina della privacy.',
      'Presto Password Duo si sposterà su password-duo.duoapps.it. Quel giorno dovrai accedere di nuovo con Google, riattivare Face ID o impronta e aggiungere di nuovo l\'icona alla schermata Home: tieni a portata di mano la Password di Famiglia e la tua password personale.',
      'Se usi la cassaforte solo su questo dispositivo, senza Google Drive, crea prima un backup cifrato: dal nuovo indirizzo i dati salvati qui non si vedono.',
    ],
    en: [
      'There is now a public page explaining what Password Duo is, and the full terms of use, in Italian and English: you can open them from the privacy page.',
      'Password Duo will soon move to password-duo.duoapps.it. On that day you will need to sign in with Google again, turn Face ID or fingerprint back on and add the icon to your home screen again: keep the Family Password and your personal password at hand.',
      'If you use the vault only on this device, without Google Drive, create an encrypted backup first: data saved here is not visible from the new address.',
    ],
  },
  {
    version: '1.15.0', date: '2026-12-24',
    it: [
      'Modalità scura senza più la tinta verde: gli sfondi vanno dal nero all\'antracite scuro, come in Money Duo.',
      'Su telefono la barra in basso si nasconde mentre scorri e torna appena risali.',
      'Quando crei o modifichi una voce, «Salva» è sempre in alto a destra: non serve più scorrere fino in fondo.',
      'Su tablet e computer le voci si aprono in una finestra al centro.',
      'Schede, elenchi, campi e scelte hanno lo stesso aspetto di Money Duo.',
    ],
    en: [
      'Dark mode no longer has a green tint: backgrounds go from black to dark charcoal, as in Money Duo.',
      'On phones the bottom bar hides as you scroll down and comes back as soon as you scroll up.',
      'When you create or edit an entry, «Salva» (Save) is always at the top right: no more scrolling to the end.',
      'On tablets and computers entries open in a window in the centre.',
      'Cards, lists, fields and choices look the same as in Money Duo.',
    ],
  },
  {
    version: '1.14.0', date: '2026-12-23',
    it: [
      'Stile rifatto da capo secondo Material 3 Expressive di Google: nuovo carattere, titoli grandi, colori più vivi, forme che cambiano quando le tocchi e animazioni a molla.',
      'Su tablet la navigazione è una barra laterale con icone e nomi, su computer un menu sempre aperto; la Cassaforte usa due colonne, con il riepilogo sempre in vista.',
      'Su computer le voci si aprono in un pannello a destra, senza coprire tutto l\'elenco. Su telefono restano nel foglio dal basso.',
      'Quando compili un modulo, l\'errore compare sotto il campo giusto: per esempio se le due password non coincidono.',
      'Il pulsante «Nuova voce» ha anche il testo e si riduce mentre scorri. I pulsanti per copiare ora si chiamano «Username» e «Password».',
      'Più comoda da tastiera e con i lettori di schermo: le finestre tengono il fuoco al loro interno e ogni controllo mostra quando è selezionato.',
    ],
    en: [
      'Redesigned from scratch with Google\'s Material 3 Expressive: new typeface, large titles, livelier colours, shapes that change as you touch them and springy animations.',
      'On tablets the navigation is a side rail with icons and names, on computers an always-open menu; the vault uses two columns, with the summary always in view.',
      'On computers entries open in a panel on the right, without covering the whole list. On phones they still open from the bottom.',
      'When you fill in a form, the error appears under the right field: for example when the two passwords do not match.',
      'The «Nuova voce» (New entry) button now has a label and shrinks as you scroll. The copy buttons are now called «Username» and «Password».',
      'Easier to use with a keyboard and screen readers: windows keep the focus inside them and every control shows when it is selected.',
    ],
  },
  {
    version: '1.13.0', date: '2026-12-22',
    it: [
      'L\'app si aggiorna da sola: non devi più toccare «Aggiorna». La versione nuova si installa quando la cassaforte è bloccata, così non perdi mai quello che stai scrivendo.',
    ],
    en: [
      'The app now updates itself: no more tapping «Aggiorna» (Update). The new version is installed while the vault is locked, so you never lose what you are writing.',
    ],
  },
  {
    version: '1.12.0', date: '2026-12-22',
    it: [
      'Aspetto tutto nuovo, secondo le linee guida Material Design 3 di Google: colori, caratteri, icone, pulsanti, campi e finestre.',
      'Nuovi colori presi dall\'icona dell\'app: verde acqua, con l\'arancio di Mochi. Restano la Modalità Mochi (chiara), la Modalità Zenitsu (scura) e i due gattini.',
      'La barra in basso mostra anche i nomi delle schede; su tablet e computer c\'è una barra laterale con «Nuova voce» sempre a portata di mano.',
      'Cassaforte più ordinata: la ricerca è in cima, sotto trovi quante voci hai e la salute delle password, poi filtri ed elenco.',
      'Gli avvisi ora compaiono in basso e le richieste di conferma hanno lo stile dell\'app.',
    ],
    en: [
      'A brand new look that follows Google\'s Material Design 3 guidelines: colours, type, icons, buttons, fields and dialogs.',
      'New colours taken from the app icon: aqua green, with Mochi\'s orange. Mochi mode (light), Zenitsu mode (dark) and the two kittens are still here.',
      'The bottom bar now shows the tab names too; on tablets and computers there is a side bar with «Nuova voce» (New entry) always at hand.',
      'A tidier vault: search is at the top, then how many entries you have and your password health, then filters and the list.',
      'Notices now appear at the bottom, and confirmation requests match the style of the app.',
    ],
  },
  {
    version: '1.11.0', date: '2026-12-16',
    it: [
      'Quando il Capofamiglia toglie un membro, l\'app gli toglie davvero l\'accesso al file su Drive; se su Drive non trova una condivisione da revocare, te lo dice invece di far finta di niente.',
      'Nuova voce «Accessi al file su Drive» nella scheda Famiglia: il Capofamiglia vede chi può aprire la cassaforte, nota chi non è tra i membri e può togliergli l\'accesso con un tocco.',
      'Chi è stato tolto dalla famiglia non può più rientrare col codice famiglia: gli serve un nuovo invito del Capofamiglia.',
      'I membri che salvano tramite il codice famiglia possono di nuovo salvare anche quando usate le voci condivise «Con alcuni».',
    ],
    en: [
      'When the Head of the family removes a member, the app really takes away their access to the file on Drive; if it finds no Drive share to revoke, it tells you instead of pretending it worked.',
      'New «Access to the file on Drive» section in the Family tab: the Head of the family sees who can open the vault, spots anyone who is not a member and can revoke their access with one tap.',
      'Someone removed from the family can no longer rejoin with the family code: they need a new invite from the Head of the family.',
      'Members who save through the family code can save again when you use entries shared «With some».',
    ],
  },
  {
    version: '1.10.0', date: '2026-12-15',
    it: [
      'Oltre agli account puoi salvare note sicure, carte di pagamento, documenti d\'identità e reti Wi‑Fi: scegli il tipo quando tocchi +.',
      'Le carte mostrano circuito e ultime quattro cifre; numero, CVV e PIN restano nascosti finché non tocchi l\'occhio, e un controllo ti avvisa se il numero sembra sbagliato.',
      'Carte e documenti con una data di scadenza mostrano «In scadenza» due mesi prima e «Scaduta» dopo.',
      'Per ogni rete Wi‑Fi puoi mostrare un QR: chi lo inquadra con la fotocamera entra nella rete senza scrivere la password.',
      'Nella Cassaforte puoi filtrare per tipo, e la ricerca trova anche intestatari, tipi di documento e nomi delle reti.',
    ],
    en: [
      'Besides accounts you can now save secure notes, payment cards, ID documents and Wi‑Fi networks: pick the type when you tap +.',
      'Cards show the network and last four digits; number, CVV and PIN stay hidden until you tap the eye, and a check warns you if the number looks wrong.',
      'Cards and documents with an expiry date show «Expiring soon» two months before and «Expired» afterwards.',
      'Each Wi‑Fi network can show a QR code: whoever scans it with the camera joins the network without typing the password.',
      'In the Vault you can filter by type, and search also finds holders, document types and network names.',
    ],
  },
  {
    version: '1.9.0', date: '2026-12-15',
    it: [
      'Nuova «Salute password» nella Cassaforte: un punteggio da 0 a 100 e l\'elenco delle password deboli, riusate su più account o che non cambi da più di un anno; tocca una voce per sistemarla.',
      '«Controlla violazioni» verifica con Have I Been Pwned se le tue password sono comparse in fughe di dati: dal dispositivo escono solo i primi 5 caratteri dell\'impronta di ogni password, mai la password.',
      'Ogni voce può avere un promemoria di cambio (3 mesi, 6 mesi o 1 anno): la Cassaforte ti avvisa quando si avvicina la scadenza e quando è ora di cambiarla.',
      'Le schede delle password mostrano i problemi trovati («Debole», «Riusata», «Da cambiare»…), e il dettaglio di una voce dice da quanto tempo non cambi la password.',
    ],
    en: [
      'New «Password health» in the Vault: a score from 0 to 100 and the list of passwords that are weak, reused on several accounts or unchanged for over a year; tap an entry to fix it.',
      '«Check breaches» uses Have I Been Pwned to see whether your passwords appeared in data leaks: only the first 5 characters of each password\'s fingerprint leave the device, never the password.',
      'Each entry can have a change reminder (3 months, 6 months or 1 year): the Vault warns you when the deadline is near and when it is time to change it.',
      'Password cards show the problems found («Weak», «Reused», «Change now»…), and an entry\'s detail says how long ago the password was last changed.',
    ],
  },
  {
    version: '1.8.0', date: '2026-12-15',
    it: [
      'Cronologia delle password: quando cambi password, username, sito o note di una voce, la versione di prima resta salvata (fino a 10), cifrata insieme alla voce.',
      'Dal dettaglio della voce apri «Cronologia» per vedere o copiare una password precedente e ripristinarla con due tocchi; la versione attuale resta in cronologia.',
      'Importa riconosce le esportazioni di Chrome / Edge, Bitwarden, KeePass e KeePassXC (CSV o JSON) e salta le voci che hai già.',
      'Nuovo «Backup cifrato» in Impostazioni → Backup e dati: scarica le password che vedi, con categorie, loghi e cronologia, protette da una password scelta per il backup; si riapre da «Importa».',
    ],
    en: [
      'Password history: when you change an entry\'s password, username, website or notes, the previous version is kept (up to 10), encrypted together with the entry.',
      'Open «History» in the entry details to view or copy a previous password and restore it with two taps; the current version stays in the history.',
      'Import recognises exports from Chrome / Edge, Bitwarden, KeePass and KeePassXC (CSV or JSON) and skips the entries you already have.',
      'New «Encrypted backup» in Settings → Backup and data: download the passwords you can see, with categories, logos and history, protected by a password chosen for the backup; restore it from «Import».',
    ],
  },
  {
    version: '1.7.0', date: '2026-12-15',
    it: [
      '«Cerca logo» prova più siti insieme: quello della voce, i servizi più comuni (Poste, banche, gestori, streaming…) e il nome con .it, .com e altri domini.',
      'Ti mostra tutti i loghi trovati e scegli tu quello giusto; se manca, puoi scrivere il sito in cui cercarlo (per esempio poste.it).',
    ],
    en: [
      '«Find logo» tries several sites at once: the entry\'s website, the most common services (post office, banks, carriers, streaming…) and the name with .it, .com and other domains.',
      'It shows every logo it finds and you pick the right one; if it is missing, you can type the site to search (for example poste.it).',
    ],
  },
  {
    version: '1.6.0', date: '2026-12-15',
    it: [
      'Puoi segnare un account come «Scaduto»: resta salvato ma finisce in fondo all\'elenco (anche filtrando per categoria), nella sezione chiusa «Account scaduti»; lo riattivi quando vuoi.',
      'Le password comuni e quelle condivise con alcuni mostrano un badge colorato con il nome di ciascun familiare che le vede.',
      'Ogni voce può avere il logo dell\'account: «Cerca logo» lo trova su internet dal sito web o dal titolo, oppure lo carichi tu dal dispositivo.',
      'Il logo è salvato cifrato insieme alla voce e si cerca solo quando lo chiedi: l\'elenco delle password non contatta nessun sito.',
    ],
    en: [
      'You can mark an account as «Expired»: it stays saved but moves to the bottom of the list (also when filtering by category), in the collapsed «Expired accounts» section; reactivate it any time.',
      'Shared and «With some» passwords show a coloured badge with the name of each family member who can see them.',
      'Each entry can have the account\'s logo: «Find logo» looks it up online from the website or the title, or you can upload it from your device.',
      'The logo is stored encrypted with the entry and is only looked up when you ask: the password list never contacts any website.',
    ],
  },
  {
    version: '1.5.0', date: '2026-12-15',
    it: [
      'Nuova pagina «Privacy, cookie e condizioni d\'uso», raggiungibile anche dalla schermata di accesso: spiega quali dati usa l\'app, dove restano, per quanto tempo e come cancellarli.',
      'L\'app non usa cookie né statistiche: salva nel browser solo ciò che le serve per funzionare, per questo non mostra alcun banner.',
    ],
    en: [
      'New «Privacy, cookies and terms of use» page, also reachable from the sign-in screen: it explains which data the app uses, where it stays, for how long and how to delete it.',
      'The app uses no cookies or analytics: it only stores in the browser what it needs to work, which is why it shows no banner.',
    ],
  },
  {
    version: '1.4.0', date: '2026-12-14',
    it: [
      'Ogni password può essere Personale (solo tua), Comune (tutta la famiglia) o condivisa «Con alcuni»: scegli tu quali familiari la vedono.',
      'Le password condivise con alcuni sono cifrate con una chiave che hanno solo i familiari scelti: gli altri non le vedono, nemmeno con la Password di Famiglia.',
      'In Cassaforte il filtro «Con alcuni» mostra le password condivise e permette di vedere solo quelle condivise con un certo familiare.',
      'Un familiare si può scegliere dopo che è entrato almeno una volta con questa versione dell\'app; aggiornate l\'app su tutti i dispositivi della famiglia.',
    ],
    en: [
      'Each password can be Personal (only you), Shared with the whole family, or shared «With some»: you choose which family members can see it.',
      'Passwords shared with some are encrypted with a key that only the chosen members have: the others cannot see them, not even with the Family Password.',
      'In the Vault, the «With some» filter lists shared passwords and can narrow them down to those shared with a given family member.',
      'A family member can be picked once they have opened this version of the app at least once; update the app on every family device.',
    ],
  },
  {
    version: '1.3.0', date: '2026-12-14',
    it: [
      'Per sbloccare la cassaforte basta la tua password personale: la Password di Famiglia si inserisce solo la prima volta (e quando il Capofamiglia la cambia), poi l\'app la ricorda, cifrata insieme alle tue password personali.',
      'Sblocco con Face ID su iPhone e con l\'impronta su Android: si attiva in Impostazioni → Sicurezza e la password personale resta sempre la via di riserva.',
      'La password personale per Face ID o impronta resta cifrata solo su questo dispositivo; se la cambi, lo sblocco si disattiva e va riattivato.',
    ],
    en: [
      'Your personal password is now enough to unlock the vault: the Family Password is entered only the first time (and when the Head of family changes it), then the app remembers it, encrypted together with your personal passwords.',
      'Unlock with Face ID on iPhone and with your fingerprint on Android: turn it on in Settings → Security; your personal password always remains the fallback.',
      'The personal password used by Face ID or fingerprint stays encrypted on this device only; if you change it, the quick unlock turns off and must be turned on again.',
    ],
  },
  {
    version: '1.2.0', date: '2026-12-14',
    it: [
      'Famiglia: il nome di ogni membro arriva dal suo account Google, non si scrive più a mano né quando crei la cassaforte né quando inviti qualcuno.',
      'Se cambi il nome del tuo account Google, anche in Password Duo si aggiorna la prossima volta che apri l\'app.',
    ],
    en: [
      'Family: each member\'s name now comes from their Google account; you no longer type it when creating the vault or inviting someone.',
      'If you change your Google account name, Password Duo picks it up the next time you open the app.',
    ],
  },
  {
    version: '1.1.0', date: '2026-12-14',
    it: [
      'Nuovo aspetto, lo stesso di Money Duo: vetro più leggero e luminoso, barra delle schede a pillola con le sole icone e, sugli schermi larghi, una barra laterale.',
      'Nuova scheda Impostazioni: aspetto, famiglia, sincronizzazione e account, sicurezza, backup, privacy e «Info sull\'app» in schede che si aprono e si chiudono.',
      'Famiglia: elenco dei membri con Capofamiglia e «Tu», invito per email, codice famiglia e link d\'invito da copiare o condividere.',
      'Info sull\'app: versione, novità, come aggiungere l\'app alla schermata Home e chi l\'ha creata.',
      'Aggiornamenti: quando esce una versione nuova compare «È disponibile una nuova versione» con il tasto «Aggiorna»; dopo l\'aggiornamento l\'app mostra le novità una volta.',
    ],
    en: [
      'New look, the same as Money Duo: lighter, brighter glass, a pill-shaped tab bar with icons only and, on wide screens, a sidebar.',
      'New Settings tab: appearance, family, sync and account, security, backup, privacy and «App info» in sections that open and close.',
      'Family: list of members with Head of family and «You», email invite, family code and invite link to copy or share.',
      'App info: version, what\'s new, how to add the app to the Home Screen and who made it.',
      'Updates: when a new version is out, «A new version is available» appears with an «Update» button; after updating the app shows what\'s new once.',
    ],
  },
  {
    version: '1.0.0', date: '2026-12-14',
    it: [
      'Prima versione: cassaforte di famiglia cifrata nel Google Drive del Capofamiglia, con voci comuni e personali, generatore di password, categorie, importazione ed esportazione.',
    ],
    en: [
      'First version: encrypted family vault in the Head of family\'s Google Drive, with shared and personal entries, password generator, categories, import and export.',
    ],
  },
]

export const APP_VERSION = RELEASES[0].version

const parts = (v: string): number[] => v.split('.').map((x) => Number.parseInt(x, 10) || 0)

/** <0 se a precede b, 0 se uguali, >0 se a segue b (confronto numerico: 1.0.9 < 1.0.10). */
export function compareVersions(a: string, b: string): number {
  const x = parts(a), y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d }
  return 0
}

/** Quante voci al massimo mostrare insieme dopo un aggiornamento che salta più versioni. */
const MAX_SHOWN = 5

/** Novità da mostrare a chi ha visto l'ultima volta la versione `seen`: tutte quelle più recenti (al massimo 5). Con `seen` null (prima volta) solo l'ultima. */
export function unseenReleases(seen: string | null, list: Release[] = RELEASES): Release[] {
  if (seen === null) return list.slice(0, 1)
  return list.filter((r) => compareVersions(r.version, seen) > 0).slice(0, MAX_SHOWN)
}

const KEY = 'pwduo:seenVersion'
export const readSeenVersion = (): string | null => { try { return localStorage.getItem(KEY) } catch { return null } }
export const writeSeenVersion = (v: string = APP_VERSION): void => { try { localStorage.setItem(KEY, v) } catch { /* noop */ } }
