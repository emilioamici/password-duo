import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, CloudCheck, CloudOff, Dices, Loader2, Lock, Plus, RefreshCw, Settings, Tags, TriangleAlert, Vault } from 'lucide-react'
import { createPortal } from 'react-dom'
import type { TabId } from '../types'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'

/** Pulsante flottante «+», fisso in basso a destra sopra la barra delle schede (come in Money Duo). */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return createPortal(
    <motion.button whileTap={{ scale: 0.9 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }} onClick={onClick} aria-label={label} title={label}
      className="fab fixed right-5 z-30 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] md:bottom-8 md:right-8">
      <Plus size={28} />
    </motion.button>,
    document.body,
  )
}

export const TABS: { id: TabId; label: string; icon: typeof Vault }[] = [
  { id: 'vault', label: 'Cassaforte', icon: Vault },
  { id: 'generator', label: 'Generatore', icon: Dices },
  { id: 'categories', label: 'Categorie', icon: Tags },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

/** Pillola di vetro flottante, solo icone (i nomi restano per i lettori di schermo); la voce attiva ha una «goccia» più chiara. Solo su telefono. */
export function BottomNav() {
  const { tab, setTab } = useUi()
  return (
    <nav className="glass-bar fixed inset-x-4 bottom-4 z-40 grid grid-cols-4 gap-1 rounded-full p-1.5 md:hidden" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = tab === id
        return (
          <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={label} title={label}
            className="relative flex h-12 items-center justify-center rounded-full transition active:scale-90">
            {/* la «goccia» è un solo elemento che passa da una scheda all'altra: Framer Motion la anima con una molla */}
            {active && <motion.span layoutId="nav-drop" className="glass-active absolute inset-0 rounded-full" transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.9 }} />}
            <span className={`relative transition ${active ? 'text-brand' : 'text-muted'}`}><Icon size={24} strokeWidth={active ? 2.6 : 2} /></span>
            <span className="sr-only">{label}</span>
          </button>
        )
      })}
    </nav>
  )
}

/** Barra laterale di vetro sugli schermi larghi (come in Money Duo): nome dell'app, schede e azione principale. */
export function SideNav() {
  const { tab, setTab, openEntrySheet } = useUi()
  return (
    <aside className="glass sticky top-0 m-3 hidden h-[calc(100dvh-1.5rem)] w-56 shrink-0 flex-col gap-1 rounded-2xl p-4 md:flex">
      <p className="mb-4 px-3 text-xl font-extrabold tracking-tight">Password <span className="text-brand">Duo</span></p>
      {TABS.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${tab === id ? 'bg-brand/10 text-brand' : 'text-muted hover:bg-line/50'}`}><Icon size={20} />{label}</button>
      ))}
      <button className="btn-primary mt-4" onClick={() => { setTab('vault'); openEntrySheet({}) }}><Plus size={18} />Nuova voce</button>
    </aside>
  )
}

function timeAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000))
  if (s < 60) return 'ora'
  if (s < 3600) return `${Math.floor(s / 60)} min fa`
  if (s < 86400) return `${Math.floor(s / 3600)} h fa`
  return `${Math.floor(s / 86400)} g fa`
}

export function SyncPill() {
  const { status, syncNow, reconnect, meta } = useVault()
  if (meta.mode === 'local') {
    return <span className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-muted"><CloudOff size={16} />Solo locale</span>
  }
  const map = {
    local: { icon: <CloudOff size={15} />, text: 'Solo locale', cls: '' },
    idle: { icon: meta.dirty ? <Cloud size={15} /> : <CloudCheck size={15} />, text: meta.lastSyncAt ? `Sync ${timeAgo(meta.lastSyncAt)}` : 'Sync', cls: 'text-inc' },
    syncing: { icon: <Loader2 size={15} className="animate-spin" />, text: 'Sync…', cls: '' },
    offline: { icon: <CloudOff size={15} />, text: 'Offline', cls: 'text-brand' },
    auth: { icon: <TriangleAlert size={15} />, text: 'Riconnetti', cls: 'text-exp' },
    error: { icon: <TriangleAlert size={15} />, text: 'Errore', cls: 'text-exp' },
  }[status]
  return (
    <button onClick={() => (status === 'auth' ? void reconnect() : void syncNow())} className={`glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${map.cls}`} aria-label="Sincronizza">
      {map.icon}{map.text}
      {status !== 'syncing' && status !== 'auth' && <RefreshCw size={12} className="opacity-60" />}
    </button>
  )
}

export function LockButton() {
  const { lock } = useVault()
  return <button onClick={() => void lock()} className="tool-btn" aria-label="Blocca ora" title="Blocca ora"><Lock size={20} /></button>
}

export function Toast() {
  const { toast } = useUi()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div role="status" initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20, scale: 0.95 }}
          className="glass-strong pointer-events-none fixed inset-x-6 top-4 z-[70] mx-auto max-w-md rounded-2xl px-4 py-3 text-center text-sm font-semibold" style={{ marginTop: 'env(safe-area-inset-top)' }}>
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
