import type { Entry } from '../types'
import { estimateStrength } from '../services/cryptoService'

/**
 * Salute delle password: deboli, riusate, vecchie, comparse in violazioni e promemoria di cambio scaduti.
 * Tutto si calcola sul dispositivo, sulle voci già decifrate: niente esce dall'app (le violazioni vedi `hibp.ts`).
 */

const DAY = 86_400_000
/** una password si considera vecchia dopo un anno senza cambi */
export const OLD_DAYS = 365
/** il promemoria avvisa con qualche giorno di anticipo */
export const SOON_DAYS = 14
/** scelte del promemoria di cambio (giorni; 0 = nessun promemoria) */
export const ROTATE_OPTIONS: { days: number; label: string }[] = [
  { days: 0, label: 'Nessuno' }, { days: 90, label: '3 mesi' }, { days: 180, label: '6 mesi' }, { days: 365, label: '1 anno' },
]

export type Issue = 'breached' | 'weak' | 'reused' | 'due' | 'old'
export const ISSUE_LABEL: Record<Issue, string> = { breached: 'In una violazione', weak: 'Debole', reused: 'Riusata', due: 'Da cambiare', old: 'Vecchia' }
/** quanto pesa ogni problema sul punteggio della voce (su 100) */
const PENALTY: Record<Issue, number> = { breached: 70, weak: 45, reused: 35, due: 20, old: 15 }

/** Quando è cambiata la password l'ultima volta (le voci create prima della 1.8 usano l'ultima modifica). */
export const pwChangedAt = (e: Pick<Entry, 'pwChangedAt' | 'updatedAt'>): number => e.pwChangedAt ?? e.updatedAt
export const ageDays = (e: Pick<Entry, 'pwChangedAt' | 'updatedAt'>, now = Date.now()): number => Math.max(0, Math.floor((now - pwChangedAt(e)) / DAY))

export interface Reminder { /** giorni alla scadenza (negativi: scaduto da) */ left: number; due: boolean; soon: boolean; at: number }
/** Stato del promemoria di cambio di una voce, o null se non ne ha. */
export function reminderOf(e: Pick<Entry, 'pwChangedAt' | 'updatedAt' | 'rotateDays'>, now = Date.now()): Reminder | null {
  if (!e.rotateDays || e.rotateDays <= 0) return null
  const at = pwChangedAt(e) + e.rotateDays * DAY
  const left = Math.ceil((at - now) / DAY)
  return { left, at, due: left <= 0, soon: left > 0 && left <= SOON_DAYS }
}

/** «tra 5 giorni», «oggi», «da 3 giorni» */
export function reminderText(r: Reminder): string {
  if (r.left === 0) return 'Da cambiare oggi'
  if (r.left < 0) return `Da cambiare da ${-r.left} ${-r.left === 1 ? 'giorno' : 'giorni'}`
  return `Da cambiare tra ${r.left} ${r.left === 1 ? 'giorno' : 'giorni'}`
}

export interface EntryHealth { id: string; issues: Issue[]; score: number; reusedWith: number }
export interface HealthReport {
  /** punteggio generale 0-100 (media delle voci con una password) */
  score: number
  /** voci con una password analizzate (le scadute e quelle senza password non contano) */
  total: number
  byId: Map<string, EntryHealth>
  counts: Record<Issue, number>
}

/**
 * Analizza le voci. `breaches` dice quante volte una password compare nelle violazioni note (chiave: la password),
 * se è già stata controllata; le password non controllate non contano come violate.
 */
export function analyze(entries: Pick<Entry, 'id' | 'password' | 'expired' | 'pwChangedAt' | 'updatedAt' | 'rotateDays'>[], breaches: ReadonlyMap<string, number> = new Map(), now = Date.now()): HealthReport {
  const live = entries.filter((e) => !e.expired && e.password)
  const uses = new Map<string, number>()
  for (const e of live) uses.set(e.password, (uses.get(e.password) ?? 0) + 1)
  const byId = new Map<string, EntryHealth>()
  const counts: Record<Issue, number> = { breached: 0, weak: 0, reused: 0, due: 0, old: 0 }
  let sum = 0
  for (const e of live) {
    const issues: Issue[] = []
    if ((breaches.get(e.password) ?? 0) > 0) issues.push('breached')
    if (estimateStrength(e.password).score <= 1) issues.push('weak')
    const n = uses.get(e.password) ?? 1
    if (n > 1) issues.push('reused')
    const r = reminderOf(e, now)
    if (r?.due) issues.push('due')
    else if (ageDays(e, now) >= OLD_DAYS) issues.push('old')
    for (const i of issues) counts[i]++
    const score = Math.max(0, 100 - issues.reduce((s, i) => s + PENALTY[i], 0))
    sum += score
    byId.set(e.id, { id: e.id, issues, score, reusedWith: n - 1 })
  }
  return { score: live.length ? Math.round(sum / live.length) : 100, total: live.length, byId, counts }
}

/** Giudizio a parole del punteggio generale. */
export const scoreLabel = (s: number): string => (s >= 90 ? 'Ottima' : s >= 75 ? 'Buona' : s >= 50 ? 'Da migliorare' : 'Critica')
