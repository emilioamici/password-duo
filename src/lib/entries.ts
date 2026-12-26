import { GENERAL_CATEGORY_ID, type Category, type Entry, type MemberRec, type Scope } from '../types'
import type { Session } from '../services/vaultModel'

export interface Item {
  entry: Entry
  scope: Scope
  category: Category
  author: string
  /** per le voci condivise: il gruppo e gli altri membri che la vedono (io escluso) */
  groupId?: string
  with?: MemberRec[]
  /** con chi è condivisa (io escluso): i familiari del gruppo, o tutta la famiglia per le comuni; vuoto per le personali */
  people: MemberRec[]
}

export const liveCategories = (s: Session): Category[] => s.common.categories.filter((c) => !c.deleted)

/** «con Bruno», «con Bruno e Carla», «con Bruno, Carla e Dario» */
export function withLabel(members: { name: string }[]): string {
  const n = members.map(firstName)
  if (!n.length) return 'Solo tu'
  return 'Con ' + (n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`)
}

/** Voci visibili a chi è sbloccato: le comuni, quelle condivise con me e le mie personali. Le categorie sparite ricadono su «Generale». */
export function listItems(s: Session, members: MemberRec[], shared: { id: string; members: string[] }[] = []): Item[] {
  const cats = liveCategories(s)
  const byId = new Map(cats.map((c) => [c.id, c]))
  const general = byId.get(GENERAL_CATEGORY_ID) ?? { id: GENERAL_CATEGORY_ID, name: 'Generale', icon: 'Folder', color: '#5b6577', updatedAt: 0 }
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '—'
  const family = members.filter((m) => !m.deleted && m.id !== s.memberId)
  const mk = (scope: Scope, extra: Partial<Item> = {}) => (e: Entry): Item => ({ entry: e, scope, category: byId.get(e.categoryId) ?? general, author: name(e.createdBy), people: scope === 'common' ? family : [], ...extra })
  const groups = Object.entries(s.groups).flatMap(([gid, g]) => {
    const ids = shared.find((x) => x.id === gid)?.members ?? []
    const others = ids.filter((id) => id !== s.memberId).map((id) => members.find((m) => m.id === id && !m.deleted)).filter((m): m is MemberRec => !!m)
    return g.data.entries.filter((e) => !e.deleted).map(mk('shared', { groupId: gid, with: others, people: others }))
  })
  return [...s.common.entries.filter((e) => !e.deleted).map(mk('common')), ...groups, ...s.personal.entries.filter((e) => !e.deleted).map(mk('personal'))]
    .sort((a, b) => a.entry.title.localeCompare(b.entry.title, 'it', { sensitivity: 'base' }))
}

/** Divide un elenco in account attivi e scaduti (questi vanno in fondo, nella sezione «Account scaduti»). */
export function splitExpired<T extends { entry: Entry }>(items: T[]): { active: T[]; expired: T[] } {
  const active: T[] = [], expired: T[] = []
  for (const i of items) (i.entry.expired ? expired : active).push(i)
  return { active, expired }
}

/** Nome breve di un familiare per i badge (il primo nome). */
export const firstName = (m: { name: string }): string => m.name.split(' ')[0] || m.name

/** Iniziale del nome di una persona, per il suo avatar. */
export const initial = (m: { name: string }): string => ([...m.name.trim()][0] ?? '?').toLocaleUpperCase('it')
