/** Onda di Material Design: scrive sull'elemento premuto il punto toccato (--rx / --ry); il disegno è tutto in index.css. */
const TARGETS = '.state, .btn, .chip, .icon-btn, .fab, .seg, .nav-item'

export function startRipple(): void {
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(TARGETS)
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--rx', `${Math.round(e.clientX - r.left)}px`)
    el.style.setProperty('--ry', `${Math.round(e.clientY - r.top)}px`)
  }, { passive: true })
}
