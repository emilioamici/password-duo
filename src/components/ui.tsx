import { animate, motion, useMotionValue } from 'framer-motion'
import { useCallback, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import type { MemberRec } from '../types'
import { estimateStrength } from '../services/cryptoService'
import { Check, ChevronDown, Eye, EyeOff, X, type Icon } from './symbols'

export function Avatar({ member, size = 32 }: { member?: Pick<MemberRec, 'avatar' | 'color'> | null; size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: member?.color ?? '#cbd5e1', fontSize: size * 0.55 }}>
      {member?.avatar ?? '👤'}
    </span>
  )
}

/** Indicatore lineare di robustezza (rosso → verde con tonalità calcolata). */
export function StrengthBar({ password }: { password: string }) {
  const s = estimateStrength(password)
  const pct = password ? Math.max(6, Math.min(100, (s.bits / 100) * 100)) : 0
  const hue = Math.round((Math.min(100, pct) / 100) * 140)
  return (
    <div className="px-1">
      <div className="flex h-1 w-full gap-1">
        <motion.div className="h-full rounded-full" initial={false} animate={{ width: `${pct}%`, backgroundColor: `hsl(${hue} 58% 45%)` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        <div className="h-full min-w-1 flex-1 rounded-full bg-secondary-container" />
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{password ? `${s.label} · circa ${s.bits} bit` : 'Nessuna password'}</p>
    </div>
  )
}

/** Gruppo di pulsanti collegati: la scelta attiva diventa una capsula piena. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-0.5" role="group">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`seg ${options.length > 3 ? 'px-1' : 'px-3'} ${value === o.id ? 'seg-on' : ''}`}>{o.label}</button>
      ))}
    </div>
  )
}

/** Chip di filtro: da attivo l'icona lascia il posto alla spunta. */
export function Chip({ on, icon, children, className = '', ...rest }: { on: boolean; icon?: ReactNode; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} className={`chip ${on || icon ? 'pl-2' : ''} ${on ? 'chip-on' : ''} ${className}`} {...rest}>
      {on ? <Check size={18} /> : icon}{children}
    </button>
  )
}

/** Barra in alto (64 px): resta fissa e cambia tono quando la pagina scorre. */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="app-bar">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-title-lg">{title}</h1>
        {subtitle && <p className="truncate text-label-md text-on-surface-variant">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">{right}</div>
    </header>
  )
}

/** Finestre aperte, dalla più vecchia alla più recente: Esc chiude solo l'ultima. */
const sheetStack: symbol[] = []

/** Foglio dal basso (dialogo al centro su schermi larghi): si chiude con la X, con Esc, toccando fuori o trascinando giù la maniglia. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  // chiusura con l'uscita verso il basso; a fine animazione il genitore smonta il foglio
  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true; setClosing(true)
  }, [])
  useEffect(() => {
    if (!open) return
    closingRef.current = false; setClosing(false)
    const id = Symbol('sheet')
    sheetStack.push(id)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && sheetStack[sheetStack.length - 1] === id && close()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      sheetStack.splice(sheetStack.indexOf(id), 1)
      document.body.style.overflow = prev
    }
  }, [open, close])

  // si trascina verso il basso solo dalla maniglia, per non litigare con lo scorrimento del contenuto: oltre 120 px, o veloce, chiude; altrimenti torna su a molla
  const dragY = useMotionValue(0)
  const grab = useRef<{ y: number; t: number } | null>(null)
  const onDown = (e: React.PointerEvent) => { grab.current = { y: e.clientY, t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId) }
  const onMove = (e: React.PointerEvent) => { if (grab.current) { const dy = e.clientY - grab.current.y; dragY.set(dy > 0 ? dy : 0) } }
  const onUp = (e: React.PointerEvent) => {
    const g = grab.current; grab.current = null
    if (!g) return
    const dy = e.clientY - g.y, v = (dy / Math.max(1, performance.now() - g.t)) * 1000
    if (dy > 120 || v > 600) close(); else animate(dragY, 0, { type: 'spring', stiffness: 380, damping: 38 })
  }
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: closing ? 0 : 1 }} transition={{ duration: 0.2 }} onClick={close} />
      <motion.div style={{ y: dragY }} className="relative flex w-full justify-center md:max-w-xl">
        <motion.div role="dialog" aria-modal="true" aria-label={title} className="relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface-container-low shadow-elevation-1 md:max-h-[86dvh] md:rounded-3xl md:shadow-elevation-3"
          initial={{ y: 64, opacity: 0 }} animate={closing ? { y: '100%', opacity: 0 } : { y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          onAnimationComplete={() => { if (closingRef.current) onClose() }}>
          <div className="flex cursor-grab touch-none justify-center pb-3 pt-4 md:hidden" data-testid="sheet-handle" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <div className="h-1 w-8 rounded-full bg-on-surface-variant" />
          </div>
          <div className="flex items-center justify-between gap-2 pb-2 pl-6 pr-3 md:pt-4">
            <h2 className="min-w-0 truncate text-headline-sm">{title}</h2>
            <button onClick={close} aria-label="Chiudi" className="icon-btn"><X /></button>
          </div>
          <div className="dialog-body min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
          {footer && <div className="px-6 pt-3" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>{footer}</div>}
        </motion.div>
      </motion.div>
    </div>,
    document.body,
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="group flex w-full items-center justify-between gap-4 py-2 text-left">
      <span className="min-w-0">
        <span className="block text-body-lg">{label}</span>
        {hint && <span className="block text-body-md text-on-surface-variant">{hint}</span>}
      </span>
      {/* interruttore 52×32: la maniglia cresce da 16 a 24 px quando è attivo, a 28 mentre lo tocchi */}
      <span className={`relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors duration-200 ${checked ? 'border-primary bg-primary' : 'border-outline bg-surface-container-highest'}`}>
        <span className={`absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-all duration-300 [transition-timing-function:var(--md-spring)] group-active:h-7 group-active:w-7 ${checked ? 'left-[34px] h-6 w-6 bg-on-primary text-primary' : 'left-[14px] h-4 w-4 bg-outline'}`}>
          {checked && <Check size={16} />}
        </span>
      </span>
    </button>
  )
}

/** Casella di spunta con etichetta e, se serve, una riga di spiegazione. */
export function CheckRow({ checked, onChange, label, hint, className = '' }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; className?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 ${className}`}>
      <input type="checkbox" className="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1"><span className="block text-body-lg leading-6">{label}</span>{hint && <span className="block text-body-md text-on-surface-variant">{hint}</span>}</span>
    </label>
  )
}

/** Campione di colore: quello scelto diventa un quadrato arrotondato con la spunta. */
export function Swatch({ color, on, onPick }: { color: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-label={`Colore ${color}`} aria-pressed={on} onClick={onPick}
      className={`state flex h-9 w-9 items-center justify-center text-white ${on ? 'rounded-xl' : 'rounded-[18px]'}`} style={{ backgroundColor: color }}>
      {on && <Check />}
    </button>
  )
}

/** Icona di una riga dentro un cerchio tonale da 40 px. */
export function LeadingIcon({ icon: I, className = 'bg-secondary-container text-on-secondary-container' }: { icon: Icon; className?: string }) {
  return <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${className}`}><I size={24} /></span>
}

/** Voce a scomparsa di un elenco: da chiusa mostra titolo e riepilogo, aperta anche il dettaglio. */
export function Accordion({ title, summary, icon, open, onToggle, children }: {
  title: string; summary?: ReactNode; icon: Icon; open: boolean; onToggle: () => void; children: ReactNode
}) {
  return (
    <section className="overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="state flex min-h-[72px] w-full items-center gap-4 px-4 py-3 text-left">
        <LeadingIcon icon={icon} className={open ? 'bg-primary text-on-primary' : undefined} />
        <span className="min-w-0 flex-1">
          <span className="block text-title-md">{title}</span>
          {summary && !open && <span className="block truncate text-body-md text-on-surface-variant">{summary}</span>}
        </span>
        <ChevronDown className={`text-on-surface-variant transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-4 pb-5 pt-1">{children}</div>}
    </section>
  )
}

/** Pulsante a due tocchi per le azioni distruttive: «Elimina» → «Tocca ancora per confermare». */
export function ConfirmButton({ label, confirmLabel = 'Tocca ancora per confermare', onConfirm, className = '', icon }: { label: string; confirmLabel?: string; onConfirm: () => void; className?: string; icon?: ReactNode }) {
  const [armed, setArmed] = useState(false)
  const t = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(t.current), [])
  return (
    <button type="button" className={`btn-danger ${className}`} onClick={() => {
      if (armed) { window.clearTimeout(t.current); setArmed(false); onConfirm(); return }
      setArmed(true); t.current = window.setTimeout(() => setArmed(false), 3500)
    }}>
      {icon}{armed ? confirmLabel : label}
    </button>
  )
}

interface FieldExtra { label: string; trailing?: ReactNode; wrapClassName?: string }

/** Campo di testo pieno: l'etichetta sta dentro e sale quando il campo è attivo o compilato. */
export function TextField({ label, trailing, wrapClassName = '', id, placeholder, className = '', ...rest }: FieldExtra & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId()
  return (
    <div className={`field ${trailing ? 'field-trailing' : ''} ${wrapClassName}`}>
      <input id={id ?? auto} className={className} placeholder={placeholder || ' '} {...rest} />
      <label htmlFor={id ?? auto}>{label}</label>
      {trailing && <span className="trailing">{trailing}</span>}
    </div>
  )
}

export function TextArea({ label, wrapClassName = '', id, placeholder, className = '', ...rest }: Omit<FieldExtra, 'trailing'> & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId()
  return (
    <div className={`field ${wrapClassName}`}>
      <textarea id={id ?? auto} className={className} placeholder={placeholder || ' '} {...rest} />
      <label htmlFor={id ?? auto}>{label}</label>
    </div>
  )
}

export function SelectField({ label, wrapClassName = '', id, children, ...rest }: Omit<FieldExtra, 'trailing'> & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId()
  return (
    <div className={`field field-trailing ${wrapClassName}`}>
      <select id={id ?? auto} {...rest}>{children}</select>
      <label htmlFor={id ?? auto}>{label}</label>
      <span className="trailing"><ChevronDown /></span>
    </div>
  )
}

/** Campo password con mostra/nascondi. `ariaLabel` è il nome completo per i lettori di schermo, se diverso dall'etichetta. */
export function PasswordInput({ value, onChange, label, placeholder, autoComplete = 'off', mono = false, ariaLabel }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; autoComplete?: string; mono?: boolean; ariaLabel?: string }) {
  const [show, setShow] = useState(false)
  return (
    <TextField label={label} className={mono && show ? 'font-mono' : ''} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={ariaLabel ?? label}
      trailing={<button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Nascondi password' : 'Mostra password'} className="icon-btn">{show ? <EyeOff /> : <Eye />}</button>} />
  )
}
