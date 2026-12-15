import { AnimatePresence, motion } from 'framer-motion'
import { BellRing, ChevronDown, ChevronRight, Hash, HeartPulse, KeyRound, Search, User, Wifi, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Entry, EntryKind, Scope } from '../types'
import { copyText } from '../lib/clipboard'
import { liveCategories, splitExpired, type Item } from '../lib/entries'
import { ISSUE_LABEL, reminderOf, scoreLabel, type EntryHealth, type Issue } from '../lib/health'
import { KINDS, KIND_ORDER, digits, expiryState, field, kindOf, searchText, summary } from '../lib/kinds'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { Fab, LockButton, SyncPill } from './Chrome'
import { EntryLogo, ExpiryBadge, PeopleTags } from './EntryBits'
import { KIND_ICONS, autoColor, iconFor } from './icons'
import { MascotImg, MascotPeek } from './Mascots'
import { ScoreRing } from './HealthSheet'
import { useHealth } from './useHealth'
import { Avatar, PageHeader, Segmented } from './ui'

type Filter = 'all' | Scope

/** Pulsanti di copia veloce sotto ogni voce, secondo il tipo (le note sicure non ne hanno). */
function quickCopies(e: Entry): { what: string; label: string; Icon: LucideIcon; value: string }[] {
  switch (kindOf(e)) {
    case 'login': return [{ what: 'Username', label: 'Copia User', Icon: User, value: e.username }, { what: 'Password', label: 'Copia Pass', Icon: KeyRound, value: e.password }]
    case 'card': return [{ what: 'Numero', label: 'Copia numero', Icon: Hash, value: digits(field(e, 'number')) }, { what: 'CVV', label: 'Copia CVV', Icon: KeyRound, value: field(e, 'cvv') }]
    case 'identity': return [{ what: 'Numero', label: 'Copia numero', Icon: Hash, value: field(e, 'number') }]
    case 'wifi': return [{ what: 'Nome della rete', label: 'Copia rete', Icon: Wifi, value: field(e, 'ssid') }, { what: 'Password', label: 'Copia Pass', Icon: KeyRound, value: e.password }]
    default: return []
  }
}

/** Badge dei problemi più gravi di una voce (al massimo due), più il promemoria in arrivo. */
function HealthTags({ item, health }: { item: Item; health?: EntryHealth }) {
  if (item.entry.expired) return null
  const shown: Issue[] = (health?.issues ?? []).slice(0, 2)
  const r = reminderOf(item.entry)
  return (
    <>
      {shown.map((k) => <span key={k} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${k === 'breached' || k === 'weak' ? 'bg-exp/10 text-exp' : 'bg-warn/15 text-warn'}`} data-testid={`tag-${k}`}>{ISSUE_LABEL[k]}</span>)}
      {r?.soon && !shown.includes('due') && <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold text-warn" data-testid="tag-soon"><BellRing size={11} />Tra {r.left} g</span>}
    </>
  )
}

function EntryCard({ item, health }: { item: Item; health?: EntryHealth }) {
  const { openEntrySheet, showToast } = useUi()
  const { prefs } = useVault()
  const { entry: e, category: c } = item
  const color = e.color ?? autoColor(e.title)
  const kind = kindOf(e)
  const Icon = iconFor(c.icon)
  const KindIcon = KIND_ICONS[KINDS[kind].icon]
  const exp = expiryState(e)
  const quick = quickCopies(e)
  const copy = async (what: string, v: string) => {
    const ok = await copyText(v, prefs.clearClipboard)
    showToast(ok ? `${what} copiato${what === 'Password' && prefs.clearClipboard ? ' · appunti svuotati tra 30 s' : ''}` : 'Copia non riuscita')
  }
  return (
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 90, scale: 0.92 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }} className={`card p-3 ${e.expired ? 'opacity-80' : ''}`}>
      <button className="flex w-full items-center gap-3 text-left" onClick={() => openEntrySheet({ id: e.id })} aria-label={`Apri ${e.title}`}>
        <EntryLogo title={kind === 'login' ? e.title : ''} logo={e.logo} color={color} Icon={kind === 'login' ? Icon : KindIcon} dim={!!e.expired} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold leading-tight">{e.title}</span>
          <span className="block truncate text-xs text-muted">{summary(e)}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-line/70 px-2 py-0.5 text-[11px] font-semibold text-muted"><Icon size={11} />{c.name}</span>
            {item.scope === 'personal'
              ? <span className="rounded-full bg-line/70 px-2 py-0.5 text-[11px] font-semibold text-muted">Personale</span>
              : <>
                {item.scope === 'common' && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">Comune</span>}
                {item.people.length ? <PeopleTags people={item.people} /> : item.scope === 'shared' && <span className="rounded-full bg-line/70 px-2 py-0.5 text-[11px] font-semibold text-muted">Solo tu</span>}
              </>}
            {e.expired && <span className="rounded-full bg-exp/10 px-2 py-0.5 text-[11px] font-semibold text-exp">{kind === 'login' ? 'Scaduto' : 'Non più in uso'}</span>}
            {!e.expired && exp && exp !== 'ok' && <ExpiryBadge state={exp} small />}
            <HealthTags item={item} health={health} />
          </span>
        </span>
      </button>
      {quick.length > 0 && (
        <div className="mt-2 flex gap-2">
          {quick.map((q) => <button key={q.label} className="chip flex-1 justify-center" onClick={() => void copy(q.what, q.value)} disabled={!q.value}><q.Icon size={14} />{q.label}</button>)}
        </div>
      )}
    </motion.li>
  )
}

export function VaultView() {
  const { session, file } = useVault()
  const { openEntrySheet, openHealth } = useUi()
  const { items, report } = useHealth()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [cat, setCat] = useState<string>('all')
  const [who, setWho] = useState<string>('all') // voci condivise: con quale familiare
  const [kind, setKind] = useState<'all' | EntryKind>('all')

  // i familiari con cui ho almeno una voce condivisa
  const partners = useMemo(() => {
    const map = new Map<string, NonNullable<Item['with']>[number]>()
    for (const i of items) for (const m of i.with ?? []) map.set(m.id, m)
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'it'))
  }, [items])
  const cats = session ? liveCategories(session) : []
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return items.filter((i) =>
      (filter === 'all' || i.scope === filter) && (cat === 'all' || i.category.id === cat) && (kind === 'all' || kindOf(i.entry) === kind) &&
      (filter !== 'shared' || who === 'all' || !!i.with?.some((m) => m.id === who)) &&
      (!t || searchText(i.entry).includes(t)))
  }, [items, q, filter, cat, who, kind])
  // tipi presenti in cassaforte (la riga dei tipi compare solo se non sono tutti account)
  const kinds = useMemo(() => KIND_ORDER.filter((k) => items.some((i) => kindOf(i.entry) === k)), [items])
  const { active, expired } = useMemo(() => splitExpired(shown), [shown])
  const [showExpired, setShowExpired] = useState(false)
  const nCommon = items.filter((i) => i.scope === 'common').length
  const nShared = items.filter((i) => i.scope === 'shared').length
  const toFix = [...report.byId.values()].filter((h) => h.issues.length).length
  const nDue = report.counts.due

  return (
    <>
      <PageHeader title="Cassaforte" subtitle={file?.houseName} right={<><SyncPill /><LockButton /></>} />
      <MascotPeek kind="mochi">
        <div className="card p-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-4xl font-extrabold leading-none" data-testid="count">{items.length}</p>
              <p className="mt-1 text-sm text-muted">{items.length === 1 ? 'voce' : 'voci'} · {nCommon} comuni, {nShared ? `${nShared} condivise, ` : ''}{items.length - nCommon - nShared} personali</p>
            </div>
          </div>
          <div className="relative mt-3">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input !pl-10" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca titolo, username, sito, rete…" aria-label="Cerca" autoCapitalize="none" autoCorrect="off" />
          </div>
          <div className="mt-3"><Segmented<Filter> value={filter} onChange={setFilter} options={[{ id: 'all', label: 'Tutte' }, { id: 'common', label: 'Comuni' }, { id: 'shared', label: 'Con alcuni' }, { id: 'personal', label: 'Personali' }]} /></div>
          {filter === 'shared' && partners.length > 0 && (
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Condivise con">
              <button className={`chip ${who === 'all' ? 'chip-on' : ''}`} onClick={() => setWho('all')}>Tutte</button>
              {partners.map((m) => <button key={m.id} className={`chip ${who === m.id ? 'chip-on' : ''}`} onClick={() => setWho(m.id)} aria-pressed={who === m.id}><Avatar member={m} size={18} />{m.name.split(' ')[0]}</button>)}
            </div>
          )}
        </div>
      </MascotPeek>

      {report.total > 0 && (
        <button className="card mt-3 flex w-full items-center gap-3 p-3 text-left active:scale-[.99]" onClick={() => openHealth(true)} aria-label="Salute password" data-testid="health-card">
          <ScoreRing score={report.score} size={48} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 font-semibold"><HeartPulse size={16} className="text-brand" />Salute password · {scoreLabel(report.score)}</span>
            <span className="block truncate text-xs text-muted">{toFix ? `${toFix} ${toFix === 1 ? 'password da sistemare' : 'password da sistemare'}` : 'Nessun problema trovato'}{nDue ? ` · ${nDue} da cambiare (promemoria)` : ''}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" />
        </button>
      )}

      {(kinds.length > 1 || (kinds.length === 1 && kinds[0] !== 'login') || kind !== 'all') && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Tipo di voce" data-testid="kind-filter">
          <button className={`chip ${kind === 'all' ? 'chip-on' : ''}`} onClick={() => setKind('all')}>Tutti i tipi</button>
          {KIND_ORDER.filter((k) => kinds.includes(k) || kind === k).map((k) => { const I = KIND_ICONS[KINDS[k].icon]; return <button key={k} className={`chip ${kind === k ? 'chip-on' : ''}`} onClick={() => setKind(k)} aria-pressed={kind === k}><I size={14} />{KINDS[k].plural}</button> })}
        </div>
      )}
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        <button className={`chip ${cat === 'all' ? 'chip-on' : ''}`} onClick={() => setCat('all')}>Tutte le categorie</button>
        {cats.map((c) => { const I = iconFor(c.icon); return <button key={c.id} className={`chip ${cat === c.id ? 'chip-on' : ''}`} onClick={() => setCat(c.id)}><I size={14} />{c.name}</button> })}
      </div>

      {shown.length === 0 ? (
        <div className="card mt-3 py-8 text-center">
          <MascotImg kind="zenitsu" className="mx-auto h-20 w-auto" />
          <p className="mt-2 font-bold">{items.length === 0 ? 'La cassaforte è vuota' : 'Nessun risultato'}</p>
          <p className="text-sm text-muted">{items.length === 0 ? 'Tocca + per aggiungere la prima password, carta, documento o rete Wi‑Fi.' : 'Prova con un’altra ricerca o un altro filtro.'}</p>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <ul className="mt-3 space-y-3">
              <AnimatePresence initial={false}>{active.map((i) => <EntryCard key={i.entry.id} item={i} health={report.byId.get(i.entry.id)} />)}</AnimatePresence>
            </ul>
          )}
          {expired.length > 0 && (
            <section className="mt-5" data-testid="expired-section">
              <button className="flex w-full items-center gap-2 px-1 py-1.5 text-left text-sm font-bold text-muted" onClick={() => setShowExpired((x) => !x)} aria-expanded={showExpired}>
                <ChevronDown size={18} className={`transition-transform ${showExpired ? '' : '-rotate-90'}`} />
                <span className="flex-1">Scaduti e non più in uso</span>
                <span className="rounded-full bg-line/70 px-2 py-0.5 text-xs">{expired.length}</span>
              </button>
              {showExpired && (
                <ul className="mt-2 space-y-3">
                  <AnimatePresence initial={false}>{expired.map((i) => <EntryCard key={i.entry.id} item={i} health={report.byId.get(i.entry.id)} />)}</AnimatePresence>
                </ul>
              )}
            </section>
          )}
        </>
      )}
      <Fab label="Nuova voce" onClick={() => openEntrySheet({ scope: filter === 'all' ? 'personal' : filter, kind: kind === 'all' ? undefined : kind, with: filter === 'shared' && who !== 'all' ? [who] : undefined })} />
    </>
  )
}
