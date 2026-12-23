import { AnimatePresence, motion } from 'framer-motion'
import { BellRing, Copy, Search, X } from './symbols'
import { SPRING } from '../lib/motion'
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
import { Avatar, Chevron, Chip, Expand, PageHeader, Segmented } from './ui'

type Filter = 'all' | Scope

/** Pulsanti di copia veloce sotto ogni voce, secondo il tipo (le note sicure non ne hanno). */
function quickCopies(e: Entry): { what: string; label: string; value: string }[] {
  switch (kindOf(e)) {
    case 'login': return [{ what: 'Username', label: 'Username', value: e.username }, { what: 'Password', label: 'Password', value: e.password }]
    case 'card': return [{ what: 'Numero', label: 'Numero', value: digits(field(e, 'number')) }, { what: 'CVV', label: 'CVV', value: field(e, 'cvv') }]
    case 'identity': return [{ what: 'Numero', label: 'Numero', value: field(e, 'number') }]
    case 'wifi': return [{ what: 'Nome della rete', label: 'Rete', value: field(e, 'ssid') }, { what: 'Password', label: 'Password', value: e.password }]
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
      {shown.map((k) => <span key={k} className={`badge ${k === 'breached' || k === 'weak' ? 'bg-error-container text-on-error-container' : 'bg-warning-container text-on-warning-container'}`} data-testid={`tag-${k}`}>{ISSUE_LABEL[k]}</span>)}
      {r?.soon && !shown.includes('due') && <span className="badge bg-warning-container text-on-warning-container" data-testid="tag-soon"><BellRing size={14} />Tra {r.left} g</span>}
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
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92 }} transition={SPRING.defaultSpatial} className="overflow-hidden">
      <button className={`state flex w-full items-start gap-4 px-4 pt-3 text-left ${quick.length ? 'pb-1.5' : 'pb-3'}`} onClick={() => openEntrySheet({ id: e.id })} aria-label={`Apri ${e.title}`}>
        <EntryLogo title={kind === 'login' ? e.title : ''} logo={e.logo} color={color} Icon={kind === 'login' ? Icon : KindIcon} dim={!!e.expired} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-body-lg ${e.expired ? 'text-on-surface-variant' : ''}`}>{e.title}</span>
          <span className="block truncate text-body-md text-on-surface-variant">{summary(e)}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="badge bg-surface-container-highest text-on-surface-variant"><Icon size={14} />{c.name}</span>
            {item.scope === 'personal'
              ? <span className="badge bg-surface-container-highest text-on-surface-variant">Personale</span>
              : <>
                {item.scope === 'common' && <span className="badge bg-tertiary-container text-on-tertiary-container">Comune</span>}
                {item.people.length ? <PeopleTags people={item.people} /> : item.scope === 'shared' && <span className="badge bg-surface-container-highest text-on-surface-variant">Solo tu</span>}
              </>}
            {e.expired && <span className="badge bg-error-container text-on-error-container">{kind === 'login' ? 'Scaduto' : 'Non più in uso'}</span>}
            {!e.expired && exp && exp !== 'ok' && <ExpiryBadge state={exp} />}
            <HealthTags item={item} health={health} />
          </span>
        </span>
      </button>
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2 pb-3 pl-[72px] pr-4 pt-1">
          {quick.map((q) => <button key={q.label} className="chip chip-assist" onClick={() => void copy(q.what, q.value)} disabled={!q.value} aria-label={`Copia ${q.label.toLowerCase()}`} title={`Copia ${q.label.toLowerCase()}`}><Copy size={18} />{q.label}</button>)}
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
      {/* da 1200 px due colonne: elenco a sinistra, riepilogo fisso a destra; altrimenti il riepilogo sta sopra i filtri */}
      <div className="large:grid large:grid-cols-[minmax(0,1fr)_320px] large:gap-x-6">
      <div className="search">
        <Search />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca nella cassaforte" aria-label="Cerca" autoCapitalize="none" autoCorrect="off" />
        {q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label="Svuota la ricerca"><X /></button>}
      </div>

      {/* riepilogo: quante voci e la salute delle password, in due riquadri affiancati */}
      <div className="large:sticky large:top-20 large:col-start-2 large:row-span-2 large:row-start-1 large:-mt-11 large:self-start">
        <MascotPeek kind="mochi" side={report.total > 0 ? 'left' : 'right'}>
          <div className={`grid gap-2 large:grid-cols-1 ${report.total > 0 ? 'grid-cols-2' : ''}`}>
            <div className="rounded-xl bg-primary-container p-5 text-on-primary-container">
              <p className="flex items-baseline gap-2"><span className="font-brand text-display-lg emphasized" data-testid="count">{items.length}</span><span className="text-title-md">{items.length === 1 ? 'voce' : 'voci'}</span></p>
              <p className="mt-1 text-body-md">{nCommon} comuni, {nShared ? `${nShared} condivise, ` : ''}{items.length - nCommon - nShared} personali</p>
            </div>
            {report.total > 0 && (
              <button className="state flex flex-col justify-between gap-2 rounded-xl bg-tertiary-container p-5 text-left text-on-tertiary-container active:rounded-lg" onClick={() => openHealth(true)} aria-label="Salute password" data-testid="health-card">
                <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
                  <ScoreRing score={report.score} size={64} />
                  <span className="min-w-0 text-title-md">{scoreLabel(report.score)}</span>
                </span>
                <span className="text-body-md">Salute password<span className="block">{toFix ? `${toFix} da sistemare` : 'Nessun problema'}{nDue ? ` · ${nDue} da cambiare` : ''}</span></span>
              </button>
            )}
          </div>
        </MascotPeek>
      </div>

      <div className="min-w-0">
      <div className="mt-4"><Segmented<Filter> label="Visibilità" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'Tutte' }, { id: 'common', label: 'Comuni' }, { id: 'shared', label: 'Con alcuni' }, { id: 'personal', label: 'Personali' }]} /></div>
      {filter === 'shared' && partners.length > 0 && (
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1" role="group" aria-label="Condivise con">
          <Chip on={who === 'all'} onClick={() => setWho('all')}>Tutte</Chip>
          {partners.map((m) => <Chip key={m.id} on={who === m.id} icon={<Avatar member={m} size={20} />} onClick={() => setWho(m.id)}>{m.name.split(' ')[0]}</Chip>)}
        </div>
      )}
      {(kinds.length > 1 || (kinds.length === 1 && kinds[0] !== 'login') || kind !== 'all') && (
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1" role="group" aria-label="Tipo di voce" data-testid="kind-filter">
          <Chip on={kind === 'all'} onClick={() => setKind('all')}>Tutti i tipi</Chip>
          {KIND_ORDER.filter((k) => kinds.includes(k) || kind === k).map((k) => { const I = KIND_ICONS[KINDS[k].icon]; return <Chip key={k} on={kind === k} icon={<I size={18} />} onClick={() => setKind(k)}>{KINDS[k].plural}</Chip> })}
        </div>
      )}
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1" role="group" aria-label="Categoria">
        <Chip on={cat === 'all'} onClick={() => setCat('all')}>Tutte le categorie</Chip>
        {cats.map((c) => { const I = iconFor(c.icon); return <Chip key={c.id} on={cat === c.id} icon={<I size={18} />} onClick={() => setCat(c.id)}>{c.name}</Chip> })}
      </div>

      {shown.length === 0 ? (
        <div className="card mt-3 px-6 py-12 text-center">
          <MascotImg kind="zenitsu" className="mx-auto h-20 w-auto" />
          <p className="mt-4 font-brand text-headline-sm emphasized">{items.length === 0 ? 'La cassaforte è vuota' : 'Nessun risultato'}</p>
          <p className="text-body-md text-on-surface-variant">{items.length === 0 ? 'Tocca «Nuova voce» per aggiungere la prima password, carta, documento o rete Wi‑Fi.' : 'Prova con un’altra ricerca o un altro filtro.'}</p>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <ul className="list mt-3">
              <AnimatePresence initial={false}>{active.map((i) => <EntryCard key={i.entry.id} item={i} health={report.byId.get(i.entry.id)} />)}</AnimatePresence>
            </ul>
          )}
          {expired.length > 0 && (
            <section className="mt-5" data-testid="expired-section">
              <button className="state flex min-h-12 w-full items-center gap-2 rounded-md px-3 text-left text-title-sm text-on-surface-variant" onClick={() => setShowExpired((x) => !x)} aria-expanded={showExpired}>
                <Chevron open={showExpired} />
                <span className="flex-1">Scaduti e non più in uso</span>
                <span className="badge bg-surface-container-highest text-on-surface-variant">{expired.length}</span>
              </button>
              <Expand open={showExpired}>
                <ul className="list mt-1">
                  <AnimatePresence initial={false}>{expired.map((i) => <EntryCard key={i.entry.id} item={i} health={report.byId.get(i.entry.id)} />)}</AnimatePresence>
                </ul>
              </Expand>
            </section>
          )}
        </>
      )}
      </div>
      </div>
      <Fab compactOnly label="Nuova voce" onClick={() => openEntrySheet({ scope: filter === 'all' ? 'personal' : filter, kind: kind === 'all' ? undefined : kind, with: filter === 'shared' && who !== 'all' ? [who] : undefined })} />
    </>
  )
}
