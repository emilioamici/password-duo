import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, CloudCheck, CloudOff, Dices, Loader2, Lock, Plus, Settings, Tags, TriangleAlert, Vault, type Icon } from './symbols'
import { createPortal } from 'react-dom'
import type { TabId } from '../types'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'

/** Pulsante flottante «+» (FAB), sopra la barra di navigazione; sale quando compare un avviso. Sugli schermi larghi `mobileOnly` lo lascia alla barra laterale. */
export function Fab({ label, onClick, mobileOnly = false }: { label: string; onClick: () => void; mobileOnly?: boolean }) {
  const { toast } = useUi()
  return createPortal(
    <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: toast ? -64 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} onClick={onClick} aria-label={label} title={label}
      className={`fab !fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 md:bottom-6 md:right-6 ${mobileOnly ? 'md:!hidden' : ''}`}>
      <Plus />
    </motion.button>,
    document.body,
  )
}

export const TABS: { id: TabId; label: string; icon: Icon }[] = [
  { id: 'vault', label: 'Cassaforte', icon: Vault },
  { id: 'generator', label: 'Generatore', icon: Dices },
  { id: 'categories', label: 'Categorie', icon: Tags },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

/** La pillola dietro l'icona della voce attiva: un solo elemento che scorre da una voce all'altra. */
const Indicator = ({ id, className }: { id: string; className: string }) => (
  <motion.span layoutId={id} className={`absolute bg-secondary-container ${className}`} style={{ borderRadius: 28 }} transition={{ type: 'spring', stiffness: 500, damping: 36 }} />
)

/** Barra di navigazione (64 px) con icona e nome. Solo su telefono. */
export function BottomNav() {
  const { tab, setTab } = useUi()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 bg-surface-container md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4">
        {TABS.map(({ id, label, icon: I }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={label}
              className={`group flex min-w-0 flex-col items-center justify-center gap-1 ${active ? 'text-secondary' : 'text-on-surface-variant'}`}>
              <span className="nav-item flex h-8 w-14 items-center justify-center rounded-full">
                {active && <Indicator id="nav-bar" className="inset-0" />}
                <I filled={active} className={`relative ${active ? 'text-on-secondary-container' : ''}`} />
              </span>
              <span className={`max-w-full truncate text-label-md ${active ? 'font-bold' : ''}`}>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** Barra laterale (navigation rail): compressa da 768 px, estesa con i nomi accanto da 1024 px. In cima l'azione principale. */
export function SideNav() {
  const { tab, setTab, openEntrySheet } = useUi()
  return (
    <aside className="sticky top-0 hidden h-dvh w-24 shrink-0 flex-col items-center gap-1 overflow-y-auto bg-surface-container px-3 py-6 md:flex lg:w-60 lg:items-stretch lg:px-5">
      <p className="mb-6 hidden px-4 text-title-lg lg:block">Password <span className="text-primary">Duo</span></p>
      <button className="fab mb-8 px-4 !shadow-none lg:justify-start" onClick={() => { setTab('vault'); openEntrySheet({}) }} title="Nuova voce"><Plus /><span className="sr-only text-title-md lg:not-sr-only">Nuova voce</span></button>
      {TABS.map(({ id, label, icon: I }) => {
        const active = tab === id
        return (
          <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined}
            className={`nav-item flex w-full flex-col items-center gap-1 rounded-2xl py-1.5 lg:h-14 lg:flex-row lg:gap-3 lg:rounded-full lg:px-4 lg:py-0 ${active ? 'text-secondary lg:text-on-secondary-container' : 'text-on-surface-variant'}`}>
            {active && <Indicator id="nav-rail-wide" className="inset-0 hidden lg:block" />}
            <span className="relative flex h-8 w-14 items-center justify-center lg:w-auto">
              {active && <Indicator id="nav-rail" className="inset-0 lg:hidden" />}
              <I filled={active} className={`relative ${active ? 'text-on-secondary-container' : ''}`} />
            </span>
            <span className={`relative text-label-md lg:text-label-lg ${active ? 'font-bold' : ''}`}>{label}</span>
          </button>
        )
      })}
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
  const base = 'flex h-8 items-center gap-1.5 rounded-full bg-surface-container-high px-3 text-label-md'
  if (meta.mode === 'local') {
    return <span className={`${base} text-on-surface-variant`}><CloudOff size={18} />Solo locale</span>
  }
  const map = {
    local: { icon: <CloudOff size={18} />, text: 'Solo locale', cls: '' },
    idle: { icon: meta.dirty ? <Cloud size={18} /> : <CloudCheck size={18} />, text: meta.lastSyncAt ? `Sync ${timeAgo(meta.lastSyncAt)}` : 'Sync', cls: 'text-success' },
    syncing: { icon: <Loader2 size={18} className="animate-spin" />, text: 'Sync…', cls: '' },
    offline: { icon: <CloudOff size={18} />, text: 'Offline', cls: 'text-primary' },
    auth: { icon: <TriangleAlert size={18} />, text: 'Riconnetti', cls: 'text-error' },
    error: { icon: <TriangleAlert size={18} />, text: 'Errore', cls: 'text-error' },
  }[status]
  return (
    <button onClick={() => (status === 'auth' ? void reconnect() : void syncNow())} className={`state ${base} ${map.cls || 'text-on-surface-variant'}`} aria-label="Sincronizza">
      {map.icon}{map.text}
    </button>
  )
}

export function LockButton() {
  const { lock } = useVault()
  return <button onClick={() => void lock()} className="icon-btn" aria-label="Blocca ora" title="Blocca ora"><Lock /></button>
}

/** Avviso breve in basso (snackbar), sopra la barra di navigazione. */
export function Toast() {
  const { toast } = useUi()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div role="status" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 500, damping: 38 }}
          className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex min-h-12 max-w-md items-center rounded-xs bg-inverse-surface px-4 py-3 text-body-md text-inverse-on-surface shadow-elevation-3 md:bottom-6">
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
