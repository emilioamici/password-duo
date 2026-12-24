import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'framer-motion'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import type { MemberRec } from '../types'
import { estimateStrength } from '../services/cryptoService'
import { EASE, SPRING } from '../lib/motion'
import { scoreRole } from './Loading'
import { MascotImg } from './Mascots'
import { AlertTriangle, Check, ChevronDown, ChevronLeft, Eye, EyeOff, X, type LucideIcon as Icon } from 'lucide-react'

export function Avatar({ member, size = 32 }: { member?: Pick<MemberRec, 'avatar' | 'color'> | null; size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: member?.color ?? 'var(--md-sys-color-surface-container-highest)', fontSize: size * 0.55 }}>
      {member?.avatar ?? '👤'}
    </span>
  )
}

const BAR = { error: 'bg-error', warning: 'bg-warning', success: 'bg-success' }

/** Indicatore lineare di robustezza: rosso, giallo o verde, con lo spazio e il punto finale di Material. */
export function StrengthBar({ password }: { password: string }) {
  const s = estimateStrength(password)
  const pct = password ? Math.max(6, Math.min(100, (s.bits / 100) * 100)) : 0
  return (
    <div className="px-1">
      <div className="flex h-2 w-full gap-1">
        {pct > 0 && <motion.div className={`h-full rounded-full transition-colors ${BAR[scoreRole(pct)]}`} initial={false} animate={{ width: `${pct}%` }} transition={SPRING.defaultSpatial} />}
        {pct < 100 && <div className="flex h-full min-w-2 flex-1 items-center justify-end rounded-full bg-secondary-container px-0.5"><span className="h-1 w-1 rounded-full bg-on-secondary-container" /></div>}
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{password ? `${s.label} · circa ${s.bits} bit` : 'Nessuna password'}</p>
    </div>
  )
}

/** Scelta fra poche alternative (segmented button): contorno unico, la scelta attiva è tonale con la spunta. Con più di 3 voci i segmenti prendono la larghezza del loro testo, così ci sta anche la spunta. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`seg ${options.length > 3 ? '!flex-auto px-1' : 'px-2'} ${value === o.id ? 'seg-on' : ''}`}>
          {value === o.id && <Check size={18} className="hidden min-[360px]:block" />}<span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Chip di filtro: da attivo l'icona lascia il posto alla spunta. */
export function Chip({ on, icon, children, className = '', ...rest }: { on: boolean; icon?: ReactNode; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} className={`chip ${on || icon ? '!pl-2' : ''} ${on ? 'chip-on' : ''} ${className}`} {...rest}>
      {on ? <Check size={18} /> : icon}{children}
    </button>
  )
}

/**
 * Barra in alto, uguale in tutte le schede: i due gattini a sinistra (il segno distintivo delle app Duo) e le azioni a destra (icone da 40 px).
 * Resta visibile e si stacca con un tono più marcato quando la pagina scorre. `onBack` (solo su telefono) aggiunge la freccia per tornare indietro.
 */
export function TopBar({ right, onBack }: { right?: ReactNode; onBack?: () => void }) {
  return (
    <div className="app-bar">
      {onBack && <button type="button" className="icon-btn -ml-2 medium:hidden" aria-label="Indietro" data-testid="settings-back" onClick={onBack}><ChevronLeft size={22} /></button>}
      <span data-testid="top-mascots" className="mr-auto shrink-0"><MascotImg kind="pair" className="h-12 w-auto" /></span>
      <div className="-mr-2 flex shrink-0 items-center">{right}</div>
    </div>
  )
}

/** Intestazione di una scheda: barra in alto e, sotto, il titolo. */
export function PageHeader({ title, ...bar }: { title: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <>
      <TopBar {...bar} />
      <h1 className="pb-1 pt-1 font-brand text-headline-md emphasized">{title}</h1>
    </>
  )
}

/** Vero quando la finestra soddisfa la media query (si aggiorna ridimensionandola). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    useCallback((f: () => void) => { const m = matchMedia(query); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [query]),
    () => matchMedia(query).matches,
  )
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
/** Tiene il fuoco dentro una finestra: da usare come `onKeyDown` del dialogo. */
export function trapTab(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.key !== 'Tab') return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length)
  const first = all[0], last = all[all.length - 1], cur = document.activeElement
  if (!first) { e.preventDefault(); return }
  if (e.shiftKey && (cur === first || cur === e.currentTarget)) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus() }
}

/** Finestre aperte, dalla più vecchia alla più recente: Esc chiude solo l'ultima. */
const sheetStack: symbol[] = []
const SheetCloseCtx = createContext<() => void>(() => {})
/** Pulsante che chiude il foglio in cui si trova, con la sua uscita animata. */
export function SheetClose({ className, children }: { className: string; children: ReactNode }) {
  return <button type="button" className={className} onClick={useContext(SheetCloseCtx)}>{children}</button>
}

/**
 * Finestra dell'app, secondo lo spazio: foglio dal basso su telefono, dialogo al centro da 600 px.
 * Nei moduli `save` mette «Salva» in alto a destra (invia il <form> con quell'id) e la X a sinistra; `onCancel` cambia ciò che fa la X.
 * Si chiude con la X, con Esc, toccando fuori o trascinando giù la maniglia. Quando il genitore mette `open` a falso
 * esce comunque con la sua animazione, mostrando l'ultimo contenuto (inerte).
 */
export function Sheet({ open, onClose, title, children, footer, save, onCancel }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; save?: { form: string; disabled?: boolean }; onCancel?: () => void }) {
  const form = useMedia('(min-width: 600px)') ? 'dialog' : 'bottom'
  const [closing, setClosing] = useState(false)
  const [present, setPresent] = useState(open)
  const closingRef = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef({ title, children, footer, save, onCancel })
  const back = useRef<{ open: boolean; el: Element | null }>({ open: false, el: null })
  if (open) last.current = { title, children, footer, save, onCancel }
  // chi aveva il fuoco prima dell'apertura (letto qui: `autoFocus` lo sposta prima degli effetti)
  if (open !== back.current.open) back.current = { open, el: open ? document.activeElement : back.current.el }
  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true; setClosing(true)
  }, [])
  const dragY = useMotionValue(0)
  useEffect(() => {
    if (!open) return
    closingRef.current = false; setClosing(false); setPresent(true); dragY.set(0)
    const id = Symbol('sheet')
    sheetStack.push(id)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && sheetStack[sheetStack.length - 1] === id && close()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      sheetStack.splice(sheetStack.indexOf(id), 1)
      document.body.style.overflow = prev
      const el = back.current.el
      if (el instanceof HTMLElement && el.isConnected) el.focus({ preventScroll: true })
    }
  }, [open, close, dragY])

  // si trascina verso il basso solo dalla maniglia, per non litigare con lo scorrimento del contenuto: oltre 120 px, o veloce, chiude; altrimenti torna su a molla
  const grab = useRef<{ y: number; t: number } | null>(null)
  const onDown = (e: React.PointerEvent) => { grab.current = { y: e.clientY, t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId) }
  const onMove = (e: React.PointerEvent) => { if (grab.current) { const dy = e.clientY - grab.current.y; dragY.set(dy > 0 ? dy : 0) } }
  const onUp = (e: React.PointerEvent) => {
    const g = grab.current; grab.current = null
    if (!g) return
    const dy = e.clientY - g.y, v = (dy / Math.max(1, performance.now() - g.t)) * 1000
    if (dy > 120 || v > 600) close(); else animate(dragY, 0, SPRING.defaultSpatial)
  }
  if (!open && !present) return null
  const shown = open && !closing
  const c = last.current
  const closeButton = <button type="button" onClick={c.onCancel ?? close} aria-label={c.onCancel ? 'Annulla' : 'Chiudi'} className="icon-btn"><X /></button>
  // stesse chiavi di quando è aperto: se ne manca una, Framer Motion la ripristina a parte e la fine dell'uscita arriva troppo presto
  const hidden = { y: form === 'bottom' ? '100%' : 0, opacity: form === 'dialog' ? 0 : 1, scale: form === 'dialog' ? 0.9 : 1 }
  const FORM = {
    bottom: { wrap: 'items-end justify-center', drag: 'w-full max-w-[640px] justify-center', panel: 'max-h-[92dvh] w-full rounded-t-xl' },
    dialog: { wrap: 'items-center justify-center p-6', drag: 'w-full max-w-[560px]', panel: 'max-h-full w-full rounded-xl' },
  }[form]
  return createPortal(
    <div className={`fixed inset-0 z-50 flex overflow-hidden ${FORM.wrap} ${shown ? '' : 'pointer-events-none'}`} inert={!open}>
      <motion.div className="absolute inset-0 bg-scrim/32" initial={{ opacity: 0 }} animate={{ opacity: shown ? 1 : 0 }} transition={{ duration: 0.2, ease: 'linear' }} onClick={close} />
      <motion.div style={{ y: dragY }} className={`relative flex max-h-full ${FORM.drag}`}>
        <motion.div ref={panel} key={form} role="dialog" aria-modal="true" aria-label={c.title} tabIndex={-1} onKeyDown={trapTab}
          className={`relative flex flex-col bg-surface-container-low shadow-elevation-1 outline-none ${FORM.panel}`}
          initial={hidden} animate={shown ? { y: 0, opacity: 1, scale: 1 } : hidden}
          transition={shown ? { duration: 0.4, ease: EASE.decelerate } : { duration: 0.2, ease: EASE.accelerate }}
          onAnimationComplete={() => {
            if (shown) return
            closingRef.current = false; setClosing(false); setPresent(false)
            if (open) onClose()
          }}>
          <SheetCloseCtx.Provider value={close}>
            {form === 'bottom' && (
              <div className="flex cursor-grab touch-none justify-center pb-3 pt-4" data-testid="sheet-handle" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                <div className="h-1 w-8 rounded-full bg-on-surface-variant" />
              </div>
            )}
            <div className={`flex min-h-14 items-center gap-2 pb-2 ${c.save ? 'pl-3 pr-6' : 'pl-6 pr-3'} ${form === 'bottom' ? '' : 'pt-4'}`}>
              {c.save && closeButton}
              <h2 className="min-w-0 flex-1 truncate font-brand text-title-lg emphasized">{c.title}</h2>
              {c.save ? <button type="submit" form={c.save.form} disabled={c.save.disabled} className="btn btn-filled"><Check size={18} />Salva</button> : closeButton}
            </div>
            <div className="dialog-body min-h-0 flex-1 overflow-y-auto px-6 pb-6">{c.children}</div>
            {c.footer && <div className="flex justify-end px-6 pt-3" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>{c.footer}</div>}
          </SheetCloseCtx.Provider>
        </motion.div>
      </motion.div>
    </div>,
    document.body,
  )
}

/** Contenuto che si apre e si chiude in altezza, con una molla. */
export function Expand({ open, children }: { open: boolean; children: ReactNode }) {
  const still = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div initial={{ height: 0, opacity: 0, overflow: 'hidden' }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }} exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
          transition={still ? { duration: 0 } : { height: { duration: 0.35, ease: EASE.emphasized }, opacity: { duration: 0.2 }, overflow: { duration: 0 } }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="control-row flex w-full items-center justify-between gap-4 rounded-md py-2 text-left">
      <span className="min-w-0">
        <span className="block text-body-lg">{label}</span>
        {hint && <span className="block text-body-md text-on-surface-variant">{hint}</span>}
      </span>
      <span className="switch" data-on={checked || undefined}>
        <span className="switch-halo"><span className="switch-thumb">{checked && <Check size={16} />}</span></span>
      </span>
    </button>
  )
}

/** Casella di spunta con etichetta e, se serve, una riga di spiegazione. */
export function CheckRow({ checked, onChange, label, hint, className = '' }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; className?: string }) {
  return (
    <label className={`control-row flex cursor-pointer items-start gap-4 ${className}`}>
      <span className="control" data-on={checked || undefined}><input type="checkbox" className="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /></span>
      <span className="min-w-0 flex-1"><span className="block text-body-lg leading-6">{label}</span>{hint && <span className="block text-body-md text-on-surface-variant">{hint}</span>}</span>
    </label>
  )
}

/** Segno del pulsante di opzione, dentro una riga con `role="radio"` e classe `control-row`. */
export const RadioMark = ({ on }: { on: boolean }) => <span className="control" data-on={on || undefined} aria-hidden><span className="radio" /></span>

/** Campione di colore: quello scelto diventa un quadrato arrotondato con la spunta. */
export function Swatch({ color, on, onPick }: { color: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-label={`Colore ${color}`} aria-pressed={on} onClick={onPick}
      className={`state flex h-9 w-9 items-center justify-center text-white ${on ? 'rounded-md' : 'rounded-[18px]'}`} style={{ backgroundColor: color }}>
      {on && <Check />}
    </button>
  )
}

/** Icona a sinistra di una riga delle impostazioni, nel colore principale. */
export const LeadingIcon = ({ icon: I }: { icon: Icon }) => <I size={20} className="shrink-0 text-primary" />

/** Voce a scomparsa di un elenco: da chiusa mostra titolo e riepilogo, aperta anche il dettaglio. */
export function Accordion({ title, summary, icon, open, onToggle, children }: {
  title: string; summary?: ReactNode; icon: Icon; open: boolean; onToggle: () => void; children: ReactNode
}) {
  return (
    <section className="overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="state flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left">
        <LeadingIcon icon={icon} />
        <span className="min-w-0 flex-1">
          <span className={`block text-title-md ${open ? 'emphasized-bold' : ''}`}>{title}</span>
          {summary && !open && <span className="block truncate text-body-md text-on-surface-variant">{summary}</span>}
        </span>
        <Chevron open={open} />
      </button>
      <Expand open={open}><div className="px-4 pb-5 pt-2">{children}</div></Expand>
    </section>
  )
}

/** Freccia di ciò che si apre e si chiude. */
export const Chevron = ({ open }: { open: boolean }) => (
  <ChevronDown size={20} className={`text-on-surface-variant ${open ? 'rotate-180' : ''}`} style={{ transition: 'transform var(--md-sys-motion-spring-default-spatial)' }} />
)

/** Pulsante a due tocchi per le azioni distruttive: «Elimina» → «Tocca ancora per confermare». */
export function ConfirmButton({ label, confirmLabel = 'Tocca ancora per confermare', onConfirm, className = '', icon }: { label: string; confirmLabel?: string; onConfirm: () => void; className?: string; icon?: ReactNode }) {
  const [armed, setArmed] = useState(false)
  const t = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(t.current), [])
  return (
    <button type="button" data-armed={armed || undefined} className={`btn btn-danger ${className}`} onClick={() => {
      if (armed) { window.clearTimeout(t.current); setArmed(false); onConfirm(); return }
      setArmed(true); t.current = window.setTimeout(() => setArmed(false), 3500)
    }}>
      {icon}{armed ? confirmLabel : label}
    </button>
  )
}

interface FieldExtra { label: string; trailing?: ReactNode; wrapClassName?: string; /** testo di aiuto sotto il campo */ helper?: ReactNode; /** errore: prende il posto dell'aiuto e colora il campo */ error?: string }

/** Struttura comune dei campi: etichetta che sale, contorno con lo spazio per l'etichetta, aiuto o errore sotto. */
function FieldFrame({ id, label, trailing, wrapClassName = '', helper, error, padded, children }: FieldExtra & { id: string; padded?: boolean; children: ReactNode }) {
  return (
    <div className={`w-full ${wrapClassName}`}>
      <div className={`field ${padded ? 'field-trailing' : ''}`} data-error={error ? true : undefined}>
        {children}
        <label htmlFor={id}>{label}</label>
        <fieldset aria-hidden><legend><span>{label}</span></legend></fieldset>
        {trailing && <span className="trailing">{trailing}</span>}
      </div>
      {(error || helper) && <p id={`${id}-s`} className="field-support" data-error={error ? true : undefined}>{error && <AlertTriangle size={16} />}<span>{error || helper}</span></p>}
    </div>
  )
}
const described = (id: string, x: Pick<FieldExtra, 'helper' | 'error'>) => ({ 'aria-invalid': x.error ? true : undefined, 'aria-describedby': x.error || x.helper ? `${id}-s` : undefined })

/** Campo di testo con contorno. */
export function TextField({ label, trailing, wrapClassName, helper, error, id, placeholder, className = '', ...rest }: FieldExtra & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(), fid = id ?? auto
  return (
    <FieldFrame id={fid} {...{ label, trailing, wrapClassName, helper, error }} padded={!!trailing}>
      <input id={fid} className={className} placeholder={placeholder || ' '} {...described(fid, { helper, error })} {...rest} />
    </FieldFrame>
  )
}

export function TextArea({ label, wrapClassName, helper, error, id, placeholder, className = '', ...rest }: Omit<FieldExtra, 'trailing'> & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(), fid = id ?? auto
  return (
    <FieldFrame id={fid} {...{ label, wrapClassName, helper, error }}>
      <textarea id={fid} className={className} placeholder={placeholder || ' '} {...described(fid, { helper, error })} {...rest} />
    </FieldFrame>
  )
}

export function SelectField({ label, wrapClassName, helper, error, id, children, ...rest }: Omit<FieldExtra, 'trailing'> & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId(), fid = id ?? auto
  return (
    <FieldFrame id={fid} {...{ label, wrapClassName, helper, error }} trailing={<ChevronDown />} padded>
      <select id={fid} {...described(fid, { helper, error })} {...rest}>{children}</select>
    </FieldFrame>
  )
}

/** Campo password con mostra/nascondi. `ariaLabel` è il nome completo per i lettori di schermo, se diverso dall'etichetta. */
export function PasswordInput({ value, onChange, label, placeholder, autoComplete = 'off', mono = false, ariaLabel, helper, error }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; autoComplete?: string; mono?: boolean; ariaLabel?: string; helper?: ReactNode; error?: string }) {
  const [show, setShow] = useState(false)
  return (
    <TextField label={label} helper={helper} error={error} className={mono && show ? 'font-mono' : ''} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={ariaLabel ?? label}
      trailing={<button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Nascondi password' : 'Mostra password'} className="icon-btn">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>} />
  )
}
