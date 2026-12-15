/**
 * Cronologia delle voci: a ogni modifica di titolo, username, password, sito o note la versione di prima viene messa da parte
 * (cifrata insieme alla voce), così si può tornare indietro. Si tengono le ultime HISTORY_MAX versioni.
 */
import type { Entry, EntryVersion } from '../types'

export const HISTORY_MAX = 10
const FIELDS = ['title', 'username', 'password', 'url', 'notes'] as const
type Tracked = (typeof FIELDS)[number]
export const FIELD_LABEL: Record<Tracked, string> = { title: 'Titolo', username: 'Username', password: 'Password', url: 'Sito web', notes: 'Note' }

/** La voce com'è adesso, come versione della cronologia. */
export const snapshot = (e: Entry): EntryVersion => ({ title: e.title, username: e.username, password: e.password, url: e.url, notes: e.notes, at: e.updatedAt })

const key = (v: EntryVersion) => `${v.at}\u0000${FIELDS.map((f) => v[f]).join('\u0000')}`
const sameFields = (a: Pick<Entry, Tracked>, b: Pick<Entry, Tracked>) => FIELDS.every((f) => a[f] === b[f])

/** Campi che cambiano tra una versione e la successiva (per dire «Password cambiata», «Username e note cambiati»…). */
export const changedFields = (from: Pick<Entry, Tracked>, to: Pick<Entry, Tracked>): Tracked[] => FIELDS.filter((f) => from[f] !== to[f])

/** Unisce più cronologie: senza doppioni, la più recente per prima, al massimo HISTORY_MAX. Scarta le versioni uguali alla voce attuale. */
export function mergeHistory(current: Pick<Entry, Tracked> | null, ...lists: (EntryVersion[] | undefined)[]): EntryVersion[] {
  const map = new Map<string, EntryVersion>()
  for (const l of lists) for (const v of l ?? []) if (v && typeof v.at === 'number' && !map.has(key(v))) map.set(key(v), { title: v.title ?? '', username: v.username ?? '', password: v.password ?? '', url: v.url ?? '', notes: v.notes ?? '', at: v.at })
  const all = [...map.values()].filter((v) => !current || !sameFields(v, current))
  // a parità di data, ordine deterministico (serve al merge tra dispositivi)
  all.sort((a, b) => b.at - a.at || (key(a) < key(b) ? -1 : 1))
  // due versioni consecutive identiche (salvate due volte senza cambiare nulla) valgono una
  const out: EntryVersion[] = []
  for (const v of all) if (!out.length || !sameFields(out[out.length - 1], v)) out.push(v)
  return out.slice(0, HISTORY_MAX)
}

/** Voce aggiornata: se i campi importanti sono cambiati, la versione di prima entra in cronologia. */
export function withHistory(old: Entry, next: Entry): Entry {
  const changed = !sameFields(old, next)
  const history = mergeHistory(next, changed ? [snapshot(old)] : [], old.history, next.history)
  const { history: _drop, ...rest } = next
  return history.length ? { ...rest, history } : rest
}

/**
 * Unione tra due copie della stessa voce (merge tra dispositivi): vince `winner`, ma le cronologie si sommano e,
 * se l'altra copia era una versione diversa, finisce anche lei in cronologia (così due modifiche contemporanee non si perdono).
 */
export function mergeEntryCopies(winner: Entry, loser: Entry): Entry {
  if (winner.deleted || loser.deleted || winner === loser) return winner
  const extra = sameFields(winner, loser) || loser.updatedAt > winner.updatedAt ? [] : [snapshot(loser)]
  const history = mergeHistory(winner, winner.history, loser.history, extra)
  const { history: _drop, ...rest } = winner
  return history.length ? { ...rest, history } : rest
}
