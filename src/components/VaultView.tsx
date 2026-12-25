import { AnimatePresence, motion } from 'framer-motion'
import { BellRing, ChevronRight, CreditCard, IdCard, KeyRound, Search, ShieldCheck, SlidersHorizontal, UserRound, Users, Wifi, X, type LucideIcon } from 'lucide-react'
import { SPRING } from '../lib/motion'
import { useMemo, useState, type ReactNode } from 'react'
import type { Entry, EntryKind, Scope } from '../types'
import { copyText } from '../lib/clipboard'
import { liveCategories, splitExpired, type Item } from '../lib/entries'
import { ISSUE_LABEL, reminderOf, scoreLabel, type EntryHealth, type Issue } from '../lib/health'
import { KINDS, KIND_ORDER, digits, expiryState, field, kindOf, searchText, summary } from '../lib/kinds'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { Fab, LockButton, SettingsButton, SyncButton } from './Chrome'
import { EntryLogo, ExpiryBadge, PeopleTags } from './EntryBits'
import { KIND_ICONS, autoColor, iconFor } from './icons'
import { MascotImg } from './Mascots'
import { ScoreRing } from './HealthSheet'
import { useHealth } from './useHealth'
import { Chevron, Chip, Expand, Segmented, Sheet, SheetClose, TopBar } from './ui'

type Filter = 'all' | Scope

/** Pulsanti di copia veloce a destra di ogni voce, secondo il tipo (le note sicure non ne hanno). */
function quickCopies(e: Entry): { what: string; label: string; value: string; icon: LucideIcon }[] {
  switch (kindOf(e)) {
    case 'login': return [{ what: 'Username', label: 'Username', value: e.username, icon: UserRound }, { what: 'Password', label: 'Password', value: e.password, icon: KeyRound }]
    case 'card': return [{ what: 'Numero', label: 'Numero', value: digits(field(e, 'number')), icon: CreditCard }, { what: 'CVV', label: 'CVV', value: field(e, 'cvv'), icon: ShieldCheck }]
    case 'identity': return [{ what: 'Numero', label: 'Numero', value: field(e, 'number'), icon: IdCard }]
    case 'wifi': return [{ what: 'Nome della rete', label: 'Rete', value: field(e, 'ssid'), icon: Wifi }, { what: 'Password', label: 'Password', value: e.password, icon: KeyRound }]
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
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92 }} transition={SPRING.defaultSpatial} className="flex items-center overflow-hidden">
      <button className="state flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 text-left" onClick={() => openEntrySheet({ id: e.id })} aria-label={`Apri ${e.title}`} aria-description={`Categoria ${c.name}`}>
        <EntryLogo title={kind === 'login' ? e.title : ''} logo={e.logo} color={color} Icon={kind === 'login' ? Icon : KindIcon} size={36} dim={!!e.expired} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-body-lg leading-5 emphasized ${e.expired ? 'text-on-surface-variant' : ''}`}>{e.title}</span>
          <span className="flex items-center gap-1.5 text-body-md text-on-surface-variant" title={`Categoria ${c.name}`}><Icon size={14} aria-hidden /><span className="truncate">{summary(e)}</span></span>
          {/* badge solo quando dicono qualcosa: una voce personale senza problemi resta su due righe */}
          <span className="mt-1 flex flex-wrap items-center gap-1 empty:hidden">
            {item.scope === 'common' && <span className="badge bg-tertiary-container text-on-tertiary-container">Comune</span>}
            {item.scope !== 'personal' && (item.people.length ? <PeopleTags people={item.people} /> : item.scope === 'shared' && <span className="badge bg-surface-container-highest text-on-surface-variant">Solo tu</span>)}
            {e.expired && <span className="badge bg-error-container text-on-error-container">{kind === 'login' ? 'Scaduto' : 'Non più in uso'}</span>}
            {!e.expired && exp && exp !== 'ok' && <ExpiryBadge state={exp} />}
            <HealthTags item={item} health={health} />
          </span>
        </span>
      </button>
      {quick.length > 0 && (
        <span className="flex shrink-0 items-center pr-2">
          {quick.map(({ what, label, value, icon: I }) => <button key={label} className="icon-btn" onClick={() => void copy(what, value)} disabled={!value} aria-label={`Copia ${label.toLowerCase()}`} title={`Copia ${label.toLowerCase()}`}><I size={20} /></button>)}
        </span>
      )}
    </motion.li>
  )
}

/** Gruppo dei filtri che si apre e si chiude, con il numero di quelli attivi (come in Money Duo). */
function FilterGroup({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="border-b border-outline-variant py-2 last:border-b-0">
      <button type="button" className="state flex w-full items-center justify-between rounded-sm py-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="text-title-md">{title}{count > 0 && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-label-sm text-on-primary">{count}</span>}</span>
        <Chevron open={open} />
      </button>
      <Expand open={open}><div className="pb-2 pt-1">{children}</div></Expand>
    </section>
  )
}

export function VaultView() {
  const { session, file } = useVault()
  const { openEntrySheet, openHealth } = useUi()
  const { items, report } = useHealth()
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const [filtering, setFiltering] = useState(false)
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
  const nFilters = (kind === 'all' ? 0 : 1) + (cat === 'all' ? 0 : 1)
  const clearFilters = () => { setKind('all'); setCat('all') }
  const closeSearch = () => { setSearching(false); setQ('') }

  return (
    <>
      <TopBar right={<>
        <SyncButton />
        <button type="button" className="icon-btn" aria-label="Apri la ricerca" title="Cerca" aria-expanded={searching} onClick={() => setSearching(true)}><Search size={20} /></button>
        <button type="button" className="icon-btn" aria-label={nFilters ? `Filtri, ${nFilters} ${nFilters === 1 ? 'attivo' : 'attivi'}` : 'Filtri'} title="Filtri" data-testid="filter-btn" onClick={() => setFiltering(true)}>
          <SlidersHorizontal size={20} />{nFilters > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-label-sm text-on-error">{nFilters}</span>}
        </button>
        <LockButton />
        <SettingsButton />
      </>} />

      {/* la ricerca si apre al posto del titolo */}
      {searching ? (
        <div className="flex items-center gap-2 pt-2">
          <div className="search min-w-0 flex-1">
            <Search />
            <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') closeSearch() }} placeholder="Cerca nella cassaforte" aria-label="Cerca" autoCapitalize="none" autoCorrect="off" />
            {q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label="Svuota la ricerca"><X /></button>}
          </div>
          <button type="button" className="icon-btn" onClick={closeSearch} aria-label="Chiudi la ricerca"><X size={20} /></button>
        </div>
      ) : (
        <header className="flex min-h-10 items-baseline gap-2 pt-2">
          <h1 className="font-brand text-headline-md font-medium">Cassaforte</h1>
          {file?.houseName && <p className="min-w-0 truncate text-title-sm text-on-surface-variant">{file.houseName}</p>}
        </header>
      )}

      <div className="mt-3"><Segmented<Filter> label="Visibilità" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'Tutte' }, { id: 'common', label: 'Comuni' }, { id: 'shared', label: 'Con alcuni' }, { id: 'personal', label: 'Personali' }]} /></div>
      {filter === 'shared' && partners.length > 0 && (
        <div className="mt-3"><Segmented label="Condivise con" value={who} onChange={setWho} options={[{ id: 'all', label: 'Tutte' }, ...partners.map((m) => ({ id: m.id, label: m.name.split(' ')[0] }))]} /></div>
      )}

      {/* da 1200 px due colonne: elenco a sinistra, riepilogo fisso a destra; altrimenti il riepilogo sta sopra l'elenco */}
      <div className="mt-4 large:grid large:grid-cols-[minmax(0,1fr)_320px] large:gap-x-6">
      <div className="space-y-3 large:sticky large:top-20 large:col-start-2 large:row-start-1 large:self-start">
        <section className="overflow-hidden rounded-lg bg-surface-container px-5 py-4" data-testid="vault-summary">
          <h2 className="text-[15px] leading-6 emphasized text-on-surface-variant">Voci in cassaforte</h2>
          <p className="mt-0.5 font-brand text-[40px] leading-none tracking-tight emphasized-bold rounded-digits" data-testid="count">{items.length}</p>
          <dl className={`mt-4 grid border-t border-outline-variant pt-3 ${nShared ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {([['Comuni', nCommon, Users], ...(nShared ? [['Con alcuni', nShared, null]] : []), ['Personali', items.length - nCommon - nShared, UserRound]] as [string, number, typeof Users | null][]).map(([label, n, I], i) => (
              <div key={label} className={`flex min-w-0 items-center gap-2.5 ${i ? 'border-l border-outline-variant pl-4' : ''}`}>
                {I && !nShared && <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${label === 'Comuni' ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-secondary-container text-on-secondary-container'}`}><I size={18} /></span>}
                <div className="min-w-0"><dt className="truncate text-[13px] leading-5 text-on-surface-variant">{label}</dt><dd className="text-[17px] leading-6 emphasized">{n}</dd></div>
              </div>
            ))}
          </dl>
        </section>
        {report.total > 0 && (
          <button className="state flex w-full items-center gap-4 rounded-lg bg-surface-container px-4 py-3 text-left" onClick={() => openHealth(true)} aria-label="Salute password" data-testid="health-card">
            <ScoreRing score={report.score} size={48} />
            <span className="min-w-0 flex-1">
              <span className="block text-title-md">{scoreLabel(report.score)}</span>
              <span className="block text-body-sm text-on-surface-variant">Salute password · {toFix ? `${toFix} da sistemare` : 'nessun problema'}{nDue ? ` · ${nDue} da cambiare` : ''}</span>
            </span>
            <ChevronRight size={20} className="text-on-surface-variant" />
          </button>
        )}
      </div>

      <div className="mt-3 min-w-0 large:col-start-1 large:row-start-1 large:mt-0">
      {nFilters > 0 && (
        <div className="mb-3 flex items-center justify-between rounded-md bg-secondary-container py-1 pl-4 pr-1 text-body-md text-on-secondary-container">
          <span>{nFilters === 1 ? '1 filtro attivo' : `${nFilters} filtri attivi`}</span>
          <button className="btn btn-text !text-on-secondary-container" onClick={clearFilters}>Azzera</button>
        </div>
      )}
      {shown.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <MascotImg kind={items.length === 0 ? 'sleep' : 'search'} className="mx-auto w-40" />
          <p className="mb-1 mt-3 text-title-md">{items.length === 0 ? 'La cassaforte è vuota' : 'Nessun risultato'}</p>
          <p className="text-body-md text-on-surface-variant">{items.length === 0 ? 'Tocca + per aggiungere la prima password, carta, documento o rete Wi‑Fi.' : 'Prova con un’altra ricerca o un altro filtro.'}</p>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <ul className="list" data-testid="entries">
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
      <Sheet open={filtering} onClose={() => setFiltering(false)} title="Filtri" footer={
        <div className="flex w-full gap-2">
          <button type="button" className="btn btn-tonal" disabled={!nFilters} onClick={clearFilters}>Azzera</button>
          <SheetClose className="btn btn-filled flex-1">{shown.length === 1 ? 'Mostra 1 voce' : `Mostra ${shown.length} voci`}</SheetClose>
        </div>
      }>
        {(kinds.length > 1 || (kinds.length === 1 && kinds[0] !== 'login') || kind !== 'all') && (
          <>
            <FilterGroup title="Tipo" count={kind === 'all' ? 0 : 1}><div className="flex flex-wrap gap-2" role="group" aria-label="Tipo di voce" data-testid="kind-filter">
              <Chip on={kind === 'all'} onClick={() => setKind('all')}>Tutti i tipi</Chip>
              {KIND_ORDER.filter((k) => kinds.includes(k) || kind === k).map((k) => { const I = KIND_ICONS[KINDS[k].icon]; return <Chip key={k} on={kind === k} icon={<I size={18} />} onClick={() => setKind(k)}>{KINDS[k].plural}</Chip> })}
            </div></FilterGroup>
          </>
        )}
        <FilterGroup title="Categoria" count={cat === 'all' ? 0 : 1}><div className="flex flex-wrap gap-2" role="group" aria-label="Categoria" data-testid="category-filter">
          <Chip on={cat === 'all'} onClick={() => setCat('all')}>Tutte le categorie</Chip>
          {cats.map((c) => { const I = iconFor(c.icon); return <Chip key={c.id} on={cat === c.id} icon={<I size={18} />} onClick={() => setCat(c.id)}>{c.name}</Chip> })}
        </div></FilterGroup>
      </Sheet>
      <Fab compactOnly label="Nuova voce" onClick={() => openEntrySheet({ scope: filter === 'all' ? 'personal' : filter, kind: kind === 'all' ? undefined : kind, with: filter === 'shared' && who !== 'all' ? [who] : undefined })} />
    </>
  )
}
