import { animate, motion, useMotionValue } from 'framer-motion'
import { ChevronDown, Eye, EyeOff, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { MemberRec } from '../types'
import { estimateStrength } from '../services/cryptoService'

export function Avatar({ member, size = 32 }: { member?: Pick<MemberRec, 'avatar' | 'color'> | null; size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-surface shadow-sm" style={{ width: size, height: size, background: member?.color ?? '#cbd5e1', fontSize: size * 0.55 }}>
      {member?.avatar ?? '👤'}
    </span>
  )
}

/** Barra di robustezza: stessi token del resto dell'app (rosso → verde con tonalità calcolata, come la barra di pulizia). */
export function StrengthBar({ password }: { password: string }) {
  const s = estimateStrength(password)
  const pct = password ? Math.max(6, Math.min(100, (s.bits / 100) * 100)) : 0
  const hue = Math.round((Math.min(100, pct) / 100) * 140)
  return (
    <div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full" initial={false} animate={{ width: `${pct}%`, backgroundColor: `hsl(${hue} 58% 48%)` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
      </div>
      <p className="mt-1 text-xs text-muted">{password ? `${s.label} · circa ${s.bits} bit` : 'Nessuna password'}</p>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const group = `seg-${options.map((o) => o.id).join('-')}` // due selettori nella stessa pagina non si «rubano» l'indicatore
  return (
    <div className="trough relative flex rounded-full p-1">
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)}
          className={`relative flex-1 whitespace-nowrap rounded-full ${options.length > 3 ? 'px-1.5' : 'px-3'} py-1.5 text-sm font-semibold transition-transform duration-300 [transition-timing-function:var(--spring)] active:scale-95`}>
          {value === o.id && (
            <motion.span layoutId={group} className="lens absolute inset-0 rounded-full" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />
          )}
          <span className={`relative ${value === o.id ? 'text-brand' : 'text-muted'}`}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function PageHeader({ title, subtitle, right, left }: { title: string; subtitle?: string; right?: ReactNode; left?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 pb-3 pt-3">
      <div className="flex min-w-0 items-center gap-2">
        {left}
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{right}</div>
    </header>
  )
}

/** Finestre aperte, dalla più vecchia alla più recente: Esc chiude solo l'ultima. */
const sheetStack: symbol[] = []

/** Foglio di vetro dal basso (al centro su schermi larghi), come in Money Duo: si chiude con la X, con Esc, toccando fuori o trascinando giù la maniglia. */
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
      <motion.div className="absolute inset-0 bg-ink/30 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: closing ? 0 : 1 }} transition={{ duration: 0.2 }} onClick={close} />
      <motion.div style={{ y: dragY }} className="relative flex w-full justify-center md:max-w-lg">
        <motion.div role="dialog" aria-modal="true" aria-label={title} className="glass-strong relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl md:rounded-2xl"
          initial={{ y: 48, opacity: 0 }} animate={closing ? { y: '100%', opacity: 0 } : { y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          onAnimationComplete={() => { if (closingRef.current) onClose() }}>
          <div className="flex cursor-grab touch-none justify-center pb-1 pt-3" data-testid="sheet-handle" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <div className="h-1.5 w-10 rounded-full bg-muted/50" />
          </div>
          <div className="flex items-center justify-between px-5 pb-2">
            <h2 className="text-lg font-bold">{title}</h2>
            <button onClick={close} aria-label="Chiudi" className="icon-btn text-muted"><X size={20} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
          {footer && <div className="border-t border-line/70 px-5 py-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>{footer}</div>}
        </motion.div>
      </motion.div>
    </div>,
    document.body,
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="group flex w-full items-center justify-between gap-3 py-1 text-left">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      {/* il cursore è di vetro (lente) e si allarga mentre lo tocchi */}
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 ${checked ? 'bg-brand' : 'trough'}`}>
        <span className={`lens absolute top-0.5 h-5 rounded-full transition-all duration-300 [transition-timing-function:var(--spring)] group-active:w-6 ${checked ? 'left-[22px] w-5 group-active:left-[18px]' : 'left-0.5 w-5'}`} />
      </span>
    </button>
  )
}

/** Scheda a scomparsa: da chiusa mostra titolo e riepilogo, aperta anche il dettaglio. */
export function Accordion({ title, summary, icon, open, onToggle, children }: {
  title: string; summary?: ReactNode; icon: ReactNode; open: boolean; onToggle: () => void; children: ReactNode
}) {
  return (
    <section className="card overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left active:bg-line/30">
        <span className="text-brand">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          {summary && !open && <span className="block truncate text-xs text-muted">{summary}</span>}
        </span>
        <ChevronDown size={20} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-line/60 p-4">{children}</div>}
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

/** Campo password con mostra/nascondi. */
export function PasswordInput({ value, onChange, placeholder, autoComplete = 'off', mono = false, ariaLabel }: { value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; mono?: boolean; ariaLabel?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input className={`input !pr-11 ${mono && show ? 'font-mono' : ''}`} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={ariaLabel} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Nascondi password' : 'Mostra password'} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted active:scale-90">
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
