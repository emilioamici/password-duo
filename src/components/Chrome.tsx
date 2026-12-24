import { AnimatePresence, motion } from 'framer-motion'
import { Check, CircleAlert, Cloud, CloudOff, Dices, Lock, Plus, RefreshCw, Settings, Tags, Vault, type LucideIcon as Icon } from 'lucide-react'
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

/** FAB sopra la barra di navigazione; sale quando compare un avviso. Con `compactOnly` da 600 px in su lascia il posto al pulsante della barra laterale. */
export function Fab({ label, onClick, compactOnly = false }: { label: string; onClick: () => void; compactOnly?: boolean }) {
  const { toast } = useUi()
  return createPortal(
    <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: toast ? -64 : 0 }} transition={SPRING.fastSpatial} onClick={onClick} aria-label={label} title={label}
      className={`fab fab-float !fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-30 medium:bottom-6 medium:right-6 ${compactOnly ? 'medium:!hidden' : ''}`}>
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
const Indicator = ({ id }: { id: string }) => (
  <motion.span layoutId={id} className="absolute inset-0 bg-secondary-container" style={{ borderRadius: 28 }} transition={SPRING.defaultSpatial} />
)

/** Su telefono Impostazioni non sta nella barra in basso: si apre dall'ingranaggio in alto nella Cassaforte (come in Money Duo). */
const BOTTOM_TABS = TABS.filter((x) => x.id !== 'settings')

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
  useHideOnScroll()
  return (
    <nav aria-label="Sezioni" className="nav-bar fixed inset-x-0 bottom-0 z-40 bg-surface-container medium:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto grid h-20 max-w-lg grid-cols-3">
        {BOTTOM_TABS.map(({ id, label, icon: I }) => {
          const active = tab === id
          return (
            <button key={id} onClick={() => setTab(id)} aria-current={active ? 'page' : undefined} aria-label={label}
              className={`nav-tab flex min-w-0 flex-col items-center justify-center gap-1 ${active ? 'text-on-surface' : 'text-on-surface-variant'}`}>
              <span className="relative flex h-8 w-16 items-center justify-center">
                {active && <Indicator id="nav-bar" />}<span className="nav-item !absolute inset-0 rounded-full" />
                <span className="relative"><I className={active ? 'text-on-secondary-container' : ''} /></span>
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
                <span className="relative"><I className={active ? 'text-on-secondary-container' : ''} />{badge(id) && <Dot />}</span>
              </span>
              <span className={`relative text-label-md large:text-label-lg ${active ? 'emphasized-bold' : ''}`}>{label}</span>
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

/**
 * Sincronizzazione, come in Money Duo: solo icona. Nuvola con la spunta verde = tutto salvato; frecce che girano = in corso;
 * punto esclamativo = accesso scaduto, offline o errore; puntino = modifiche da inviare; nuvola barrata = solo su questo dispositivo.
 * Al tocco sincronizza (o riconnette se l'accesso è scaduto); se c'è un problema, o senza Drive, apre i dettagli nelle Impostazioni.
 */
export function SyncButton() {
  const { status, syncNow, reconnect, meta } = useVault()
  const { openSettings } = useUi()
  const [busy, setBusy] = useState(false)
  const local = meta.mode === 'local' || status === 'local'
  const spinning = !local && (busy || status === 'syncing')
  const alert = !local && !spinning && (status === 'auth' || status === 'offline' || status === 'error')
  const dirty = !local && !spinning && !!meta.dirty
  const label = local ? 'Solo su questo dispositivo' : spinning ? 'In corso' : status === 'auth' ? 'Riconnetti' : status === 'offline' ? (dirty ? 'Offline, modifiche da inviare' : 'Offline') : status === 'error' ? 'Errore' : dirty ? 'Modifiche da inviare' : 'Tutto sincronizzato'
  const tap = async () => {
    if (local || status === 'offline' || status === 'error') { openSettings('sync'); return }
    if (status === 'auth') { await reconnect(); return }
    if (busy) return
    setBusy(true)
    // le frecce girano almeno 600 ms, così si vede che il tocco è stato preso
    try { await Promise.all([syncNow(), new Promise((r) => setTimeout(r, 600))]) } finally { setBusy(false) }
  }
  return (
    <button type="button" onClick={() => void tap()} className="icon-btn" aria-label={`Sincronizzazione: ${label}`} title={label} data-testid="sync-btn" data-status={local ? 'local' : status}>
      {local ? <CloudOff size={20} /> : spinning ? <RefreshCw size={20} className="animate-spin text-warning" /> : alert ? <CircleAlert size={20} className="text-error" />
        : <span className="relative"><Cloud size={20} /><Check size={11} strokeWidth={3.5} className="absolute -bottom-0.5 -right-1 text-success" /></span>}
      {dirty && <span aria-hidden className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-warning" />}
    </button>
  )
}

export function LockButton() {
  const { lock } = useVault()
  return <button onClick={() => void lock()} className="icon-btn" aria-label="Blocca ora" title="Blocca ora"><Lock size={20} /></button>
}

/** Ingranaggio in alto a destra nella Cassaforte, solo su telefono: da 600 px Impostazioni è nella navigazione laterale. */
export function SettingsButton() {
  const { openSettings } = useUi()
  return <button onClick={() => openSettings()} className="icon-btn medium:hidden" aria-label="Impostazioni" title="Impostazioni" data-testid="settings-btn"><Settings size={20} /></button>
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
