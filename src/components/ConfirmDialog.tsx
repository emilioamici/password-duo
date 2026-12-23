import { motion } from 'framer-motion'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { SPRING } from '../lib/motion'
import { trapTab } from './ui'
import { pendingConfirm, subscribeConfirm } from '../lib/confirm'

/** Finestra di conferma (dialogo di Material Design): si annulla con Esc o toccando fuori. */
export function ConfirmHost() {
  const req = useSyncExternalStore(subscribeConfirm, pendingConfirm)
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!req) return
    const back = document.activeElement as HTMLElement | null
    cancel.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') req.done(false) }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); back?.focus?.() }
  }, [req])
  if (!req) return null
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-6">
      <motion.div className="absolute inset-0 bg-scrim/32" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: 'linear' }} onClick={() => req.done(false)} />
      <motion.div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text"
        className="relative w-full min-w-[280px] max-w-[400px] rounded-xl bg-surface-container-high p-6 shadow-elevation-3"
        onKeyDown={trapTab}
        initial={{ opacity: 0, scale: 0.85, y: -24 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={SPRING.defaultSpatial}>
        <h2 id="confirm-title" className="font-brand text-headline-sm emphasized">{req.title}</h2>
        <p id="confirm-text" className="mt-4 text-body-md text-on-surface-variant">{req.text}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancel} type="button" className="btn btn-text" onClick={() => req.done(false)}>Annulla</button>
          <button type="button" className="btn btn-text" data-testid="confirm-ok" onClick={() => req.done(true)}>{req.action}</button>
        </div>
      </motion.div>
    </div>,
    document.body,
  )
}
