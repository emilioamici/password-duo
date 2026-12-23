/**
 * Onda di Material Design: parte dal punto toccato e si allarga, poi svanisce al rilascio (ma dopo un tocco rapido si vede comunque tutta).
 * Anima due proprietà CSS registrate (--ripple, il raggio, e --ripple-opacity); il disegno è in index.css. Con «Riduci movimento» non parte.
 */
const TARGETS = '.state, .btn, .chip, .icon-btn, .fab, .seg'
const GROW_MS = 450
const MIN_MS = 225
const FADE_MS = 200

function press(el: HTMLElement, x: number, y: number, until: (release: () => void) => void): void {
  if (!el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.style.setProperty('--rx', `${Math.round(x)}px`)
  el.style.setProperty('--ry', `${Math.round(y)}px`)
  const t0 = performance.now()
  const strength = { '--ripple-opacity': '10%' }
  const grow = el.animate([{ '--ripple': '0%', ...strength }, { '--ripple': '110%', ...strength }], { duration: GROW_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' })
  let released = false
  until(() => {
    if (released) return
    released = true
    window.setTimeout(() => {
      const fade = el.animate([strength, { '--ripple-opacity': '0%' }], { duration: FADE_MS, easing: 'linear', fill: 'forwards' })
      fade.onfinish = () => { grow.cancel(); fade.cancel() }
    }, Math.max(0, MIN_MS - (performance.now() - t0)))
  })
}

const target = (e: Event) => {
  const at = e.target as Element | null
  // nella navigazione l'onda sta sulla pillola, qualunque punto della voce si tocchi
  const el = at?.closest?.('.nav-tab')?.querySelector<HTMLElement>('.nav-item') ?? at?.closest?.<HTMLElement>(TARGETS)
  return el && !el.matches(':disabled') ? el : null
}

export function startRipple(): void {
  document.addEventListener('pointerdown', (e) => {
    const el = target(e)
    if (!el || e.button !== 0) return
    const r = el.getBoundingClientRect()
    press(el, e.clientX - r.left, e.clientY - r.top, (release) => {
      // `pointercancel` arriva quando il tocco diventa uno scorrimento
      for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, release, { once: true, passive: true })
    })
  }, { passive: true })
  // da tastiera l'onda parte dal centro
  document.addEventListener('keydown', (e) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return
    const el = target(e)
    if (el) press(el, el.clientWidth / 2, el.clientHeight / 2, (release) => window.addEventListener('keyup', release, { once: true }))
  })
}
