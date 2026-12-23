import type { Transition } from 'framer-motion'

/** Una molla di M3 Expressive: [smorzamento, rigidità]. Gli stessi valori, come curve CSS, sono in scripts/generate_theme.mjs. */
const spring = (ratio: number, stiffness: number): Transition => ({ type: 'spring', stiffness, damping: 2 * ratio * Math.sqrt(stiffness), mass: 1 })

/** «spatial» per ciò che si muove o cambia forma (può rimbalzare), «effects» per colore e opacità (mai). */
export const SPRING = {
  fastSpatial: spring(0.6, 800),
  defaultSpatial: spring(0.8, 380),
  slowSpatial: spring(0.8, 200),
  defaultEffects: spring(1, 1600),
}

type Bezier = [number, number, number, number]
/** curve per entrate e uscite, dove una molla non serve */
export const EASE: Record<'emphasized' | 'decelerate' | 'accelerate', Bezier> = {
  emphasized: [0.2, 0, 0, 1],
  decelerate: [0.05, 0.7, 0.1, 1],
  accelerate: [0.3, 0, 0.8, 0.15],
}
