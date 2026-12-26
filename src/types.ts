/** Tipi del dominio. Tutto ciò che è segreto vive dentro un blocco cifrato (vedi cryptoService / vaultModel). */

/** Parametri di derivazione della chiave, salvati dentro ogni blocco (così si possono aggiornare in futuro). */
export interface Kdf { alg: 'PBKDF2-SHA256'; iter: number; salt: string }

/** Blocco cifrato AES-GCM-256. `rev` cresce a ogni scrittura e serve a scegliere tra due copie che non si possono decifrare. */
export interface Sealed { rev: number; updatedAt: number; iv: string; ct: string }
export interface Block extends Sealed { kdf: Kdf }

/** Chiave di un gruppo cifrata per un membro (ECDH P-256 con chiave effimera → HKDF → AES-GCM). `to` è la chiave pubblica del destinatario. */
export interface WrappedKey { to: string; epk: string; iv: string; ct: string }

/**
 * Gruppo di condivisione: alcune voci viste solo da alcuni membri. La chiave del gruppo è casuale e viaggia cifrata
 * per ciascun membro con la sua chiave pubblica; l'elenco dei membri di un gruppo non cambia mai (se cambia chi vede
 * una voce, la voce passa a un altro gruppo).
 */
export interface SharedRec {
  id: string
  /** id dei membri che la vedono (ordinati) */
  members: string[]
  keys: Record<string, WrappedKey>
  /** voci del gruppo, cifrate con la chiave del gruppo (assente finché non si salva la prima voce) */
  block: Sealed | null
  createdBy: string
  updatedAt: number
}

/** Coppia di chiavi ECDH di un membro: la pubblica sta in chiaro nell'elenco membri, la privata dentro il suo blocco personale. */
export interface KeyPairRec { pub: string; priv: JsonWebKey; at: number }

/** Elenco dei membri: in chiaro, perché l'identità (email) va risolta prima dello sblocco. Non contiene segreti. */
export interface MemberRec {
  id: string
  name: string
  email: string
  color: string
  /** animaletto scritto dalle versioni prima della 1.21: non si usa più, l'avatar è l'iniziale del nome */
  avatar?: string
  updatedAt: number
  deleted?: boolean
  /** Blocco personale del membro: lo apre solo chi conosce la sua password personale. Assente finché non la imposta. */
  personal?: Block | null
  /** chiave pubblica (ECDH P-256, base64) per ricevere le voci condivise solo con alcuni. Assente finché il membro non entra con la 1.4. */
  pub?: string
}

/** File sincronizzato su Drive (`family-vault-db.enc.json`). */
export interface VaultFile {
  schema: 'family-vault'
  /** 2 quando contiene gruppi di condivisione (le versioni vecchie dell'app non lo aprono, così non li perdono) */
  version: 1 | 2
  vaultId: string
  houseName: string
  lastUpdated: number
  common: Block
  members: MemberRec[]
  shared?: SharedRec[]
}

export interface Category {
  id: string
  name: string
  icon: string
  color: string
  updatedAt: number
  deleted?: boolean
}

/** Tipo di voce: account (predefinito, `kind` assente), nota sicura, carta, documento d'identità o rete Wi‑Fi. */
export type EntryKind = 'login' | 'note' | 'card' | 'identity' | 'wifi'

/** Versione precedente di una voce (cronologia): i campi che contano, com'erano fino a `at`. */
export interface EntryVersion {
  title: string
  username: string
  password: string
  url: string
  notes: string
  /** campi propri del tipo (carta, documento, Wi‑Fi), se la voce ne ha */
  fields?: Record<string, string>
  /** fino a quando la voce era così (il suo `updatedAt` di allora) */
  at: number
}

export interface Entry {
  id: string
  /** assente = account (le voci create prima della 1.8 sono tutte account) */
  kind?: Exclude<EntryKind, 'login'>
  /** campi propri del tipo (numero della carta, scadenza, SSID…), cifrati con la voce: vedi lib/kinds */
  fields?: Record<string, string>
  title: string
  categoryId: string
  username: string
  password: string
  url: string
  notes: string
  color?: string
  /** logo dell'account: PNG 64×64 in data URL (cercato su internet su richiesta o caricato), cifrato con la voce */
  logo?: string
  /** account scaduto o non più usato: finisce in fondo agli elenchi, nella sezione «Account scaduti» */
  expired?: boolean
  /** quando è cambiata la password l'ultima volta (assente nelle voci create prima della 1.8: vale l'ultima modifica) */
  pwChangedAt?: number
  /** promemoria di cambio: ogni quanti giorni cambiare la password (assente = nessun promemoria) */
  rotateDays?: number
  /** versioni precedenti (la più recente per prima, al massimo 10), cifrate con la voce: per tornare indietro */
  history?: EntryVersion[]
  /** id del membro che l'ha creata (solo le voci comuni: chi le ha create, o il Capofamiglia, può modificarle) */
  createdBy: string
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

export interface CommonData { categories: Category[]; entries: Entry[] }
export interface PersonalData {
  entries: Entry[]
  /** Password di Famiglia ricordata dentro il blocco personale (cifrato): così per sbloccare basta la password personale. */
  family?: { pw: string; at: number }
  /** chiavi private per le voci condivise con alcuni (la prima è quella pubblicata) */
  keys?: KeyPairRec[]
}
export interface SharedData { entries: Entry[] }

/** Dove sta una voce: comune (tutti), personale (solo io) o condivisa (un gruppo di alcuni membri). */
export type Scope = 'common' | 'personal' | 'shared'
export interface Loc { scope: Scope; groupId?: string }
/** Chi deve vedere una voce. Per `shared`, `members` sono gli id dei membri (me compreso). */
export type Visibility = { scope: 'personal' } | { scope: 'common' } | { scope: 'shared'; members: string[] }
export type TabId = 'vault' | 'generator' | 'categories' | 'settings'

export const GENERAL_CATEGORY_ID = 'general'

export interface Prefs {
  /** minuti di inattività prima del blocco automatico */
  autoLockMin: number
  /** blocca quando l'app va in background (dopo una breve tolleranza) */
  lockOnHide: boolean
  /** svuota gli appunti 30 secondi dopo una copia */
  clearClipboard: boolean
}
