/** Attesa in stile M3 Expressive: una forma che si trasforma mentre ruota. `contained` la mette in un cerchio tonale, per le attese a tutta pagina. */
export function LoadingIndicator({ size = 38, contained = false }: { size?: number; contained?: boolean }) {
  const shape = <span aria-hidden className="loading" style={{ width: size, height: size }} />
  if (!contained) return shape
  return <span className="inline-flex items-center justify-center rounded-full bg-primary-container text-on-primary-container" style={{ width: size * 1.6, height: size * 1.6 }}>{shape}</span>
}

/** Avanzamento lineare ondulato (0–1): tratto attivo, spazio di 4 px, traccia e punto finale. */
export function WavyProgress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="flex h-2.5 w-full items-center gap-1 text-primary">
      <span className="wave" style={{ width: `${pct}%`, transition: 'width var(--md-sys-motion-spring-default-spatial)' }} />
      {pct < 100 && <span className="flex h-1 min-w-1 flex-1 justify-end rounded-full bg-secondary-container"><span className="h-1 w-1 rounded-full bg-primary" /></span>}
    </div>
  )
}

/** Colore di un punteggio o di una robustezza (0–100), con gli stessi livelli di `scoreLabel`. */
export const scoreRole = (s: number): 'error' | 'warning' | 'success' => (s >= 75 ? 'success' : s >= 50 ? 'warning' : 'error')
