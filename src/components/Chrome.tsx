import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, CloudCheck, CloudOff, Dices, Lock, Plus, Settings, Tags, TriangleAlert, Vault, type Icon } from './symbols'
import { LoadingIndicator } from './Loading'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TabId } from '../types'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { EASE, SPRING } from '../lib/motion'

/** Vero mentre si scorre verso il basso (o si è in mezzo alla pagina dopo averlo fatto); torna falso risalendo o in cima. */
function useScrollingDown(): boolean {
  const [down, setDown] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const f = () => {
      const y = window.scrollY
      if (y < 24) setDown(false); else if (Math.abs(y - last) > 8) setDown(y > last)
      if (Math.abs(y - last) > 8) last = y
    }
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return down
}

/** Su telefono la barra di navigazione si nasconde scorrendo in giù e torna risalendo; il FAB la segue (regole in index.css). */
function useHideOnScroll(): void {
  const hidden = useScrollingDown()
  useEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-nav-hidden', hidden)
    return () => root.removeAttribute('data-nav-hidden')
  }, [hidden])
}

/** FAB esteso sopra la barra di navigazione: scorrendo in giù si riduce all'icona; sale quando compare un avviso. Con `compactOnly` da 600 px in su lascia il posto al pulsante della barra laterale. */
export function Fab({ label, onClick, compactOnly = false }: { label: string; onClick: () => void; compactOnly?: boolean }) {
  const { toast } = useUi()
  const collapsed = useScrollingDown()
  return createPortal(
    <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: toast ? -64 : 0 }} transition={SPRING.fastSpatial} onClick={onClick} aria-label={label} title={label} data-collapsed={collapsed || undefined}
      className={`fab fab-float !fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-30 medium:bottom-6 medium:right-6 ${compactOnly ? 'medium:!hidden' : ''}`}>
      <Plus /><span className="fab-label"><span>{label}</span></span>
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
const Indicator = ({ id }: { id: string }) => (
  <motion.span layoutId={id} className="absolute inset-0 bg-secondary-container" style={{ borderRadius: 28 }} transition={SPRING.defaultSpatial} />
)

/** Punto rosso (badge) sull'icona di Impostazioni quando la sincronizzazione ha bisogno di te. */
function useNavBadge(): (id: TabId) => string | undefined {
  const { status, meta } = useVault()
  const wrong = meta.mode === 'drive' && (status === 'auth' || status === 'error')
  return (id) => (id === 'settings' && wrong ? 'Sincronizzazione da controllare' : undefined)
}
const Dot = () => <span aria-hidden className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-error" />

/** Barra di navigazione (80 px) con icona e nome. Solo su telefono; si nasconde scorrendo in giù. */
export function BottomNav() {
  const { tab, setTab } = useUi()
  const badge = useNavBadge()
  useHideOnScroll()
  return (
    <nav aria-label="Sezioni" className="nav-bar fixed inset-x-0 bottom-0 z-40 bg-surface-container medium:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto grid h-20 max-w-lg grid-cols-4">
        {TABS.map(({ id, label, icon: I }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={label} title={badge(id)}
              className={`nav-tab flex min-w-0 flex-col items-center justify-center gap-1 ${active ? 'text-on-surface' : 'text-on-surface-variant'}`}>
              <span className="relative flex h-8 w-16 items-center justify-center">
                {active && <Indicator id="nav-bar" />}<span className="nav-item !absolute inset-0 rounded-full" />
                <span className="relative"><I filled={active} className={active ? 'text-on-secondary-container' : ''} />{badge(id) && <Dot />}</span>
              </span>
              <span className={`max-w-full truncate text-label-md ${active ? 'emphasized-bold' : ''}`}>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** Navigazione laterale: da 600 px una rail da 96 px con i nomi sotto le icone, da 1200 px un drawer sempre aperto. In cima l'azione principale. */
export function SideNav() {
  const { tab, setTab, openEntrySheet } = useUi()
  const badge = useNavBadge()
  return (
    <aside className="sticky top-0 z-30 hidden h-dvh w-24 shrink-0 flex-col items-center overflow-y-auto bg-surface px-3 pb-6 pt-11 medium:flex large:w-[300px] large:items-stretch large:rounded-r-xl large:bg-surface-container-low large:pt-6">
      <div className="mb-6 hidden items-center gap-3 px-4 large:flex">
        <img src={import.meta.env.BASE_URL + 'pwa-192.png'} alt="" draggable={false} className="shape shape-cookie h-12 w-12" />
        <p className="font-brand text-title-lg emphasized">Password <span className="text-primary">Duo</span></p>
      </div>
      <button className="fab mb-10 !shadow-none large:mb-6 large:justify-start" onClick={() => { setTab('vault'); openEntrySheet({}) }} title="Nuova voce"><Plus /><span className="sr-only text-title-md large:not-sr-only large:!pl-3">Nuova voce</span></button>
      <nav aria-label="Sezioni" className="flex w-full flex-col gap-1 large:gap-0">
        {TABS.map(({ id, label, icon: I }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} title={badge(id)}
              className={`nav-tab relative flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-lg large:h-14 large:min-h-0 large:flex-row large:justify-start large:gap-3 large:rounded-full large:px-4 ${active ? 'text-secondary large:text-on-secondary-container' : 'text-on-surface-variant'}`}>
              {/* la pillola: attorno all'icona nella rail; nel drawer, dove il contenitore non è posizionato, riempie tutta la riga */}
              <span className="relative flex h-8 w-14 items-center justify-center large:static large:w-auto">
                {active && <Indicator id="nav-side" />}<span className="nav-item !absolute inset-0 rounded-full" />
                <span className="relative"><I filled={active} className={active ? 'text-on-secondary-container' : ''} />{badge(id) && <Dot />}</span>
              </span>
              <span className={`relative text-label-md large:text-label-lg ${active ? 'emphasized-bold' : ''}`}>{label}</span>
            </button>
          )
        })}
      </nav>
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
  const base = 'flex h-8 items-center gap-2 rounded-sm border border-outline-variant pl-2 pr-3 text-label-lg'
  if (meta.mode === 'local') {
    return <span className={`${base} text-on-surface-variant`}><CloudOff size={18} />Solo locale</span>
  }
  const map = {
    local: { icon: <CloudOff size={18} />, text: 'Solo locale', cls: '' },
    idle: { icon: meta.dirty ? <Cloud size={18} /> : <CloudCheck size={18} />, text: meta.lastSyncAt ? `Sync ${timeAgo(meta.lastSyncAt)}` : 'Sync', cls: 'text-success' },
    syncing: { icon: <LoadingIndicator size={20} />, text: 'Sync…', cls: '' },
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
        <motion.div role="status" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, transition: { duration: 0.15, ease: EASE.accelerate } }} transition={SPRING.defaultSpatial}
          className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex min-h-12 max-w-[600px] items-center rounded-xs bg-inverse-surface px-4 py-3 text-body-md text-inverse-on-surface shadow-elevation-3 medium:bottom-6 medium:w-fit medium:min-w-[344px]">
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
