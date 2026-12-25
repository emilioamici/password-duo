import { useState } from 'react'
import { THEME_NAME, getTheme, setTheme, type Theme } from '../lib/theme'
import { MascotImg } from './Mascots'
import { Check } from 'lucide-react'

const OPTIONS: Array<{ id: Theme; hint: string }> = [
  { id: 'auto', hint: 'Segue la modalità del telefono' },
  { id: 'light', hint: 'Chiara, verde acqua e arancio come il gatto bianco e arancione' },
  { id: 'dark', hint: 'Scura, nera e antracite come il gatto grigio scuro' },
]

/** Scelta del tema: Mochi (chiaro), Zenitsu (scuro) o automatico. */
export function AppearanceCard({ onChange }: { onChange?: (t: Theme) => void }) {
  const [theme, setT] = useState<Theme>(getTheme)
  return (
    <div role="radiogroup" aria-label="Tema dell’app" className="space-y-2">
      {OPTIONS.map((o) => {
        const on = theme === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => { setTheme(o.id); setT(o.id); onChange?.(o.id) }}
            className={`state flex w-full items-center gap-3 rounded-lg border p-3 text-left ${on ? 'border-primary bg-primary/10' : 'border-outline-variant'}`}>
            {/* riquadri del colore del tema (presi dalla palette: ogni riquadro mostra il suo tema, non quello attivo) */}
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg" style={{ background: o.id === 'dark' ? 'var(--md-ref-palette-neutral-dark6)' : o.id === 'light' ? 'var(--md-ref-palette-neutral98)' : 'linear-gradient(135deg, var(--md-ref-palette-neutral98) 50%, var(--md-ref-palette-neutral-dark6) 50%)' }}>
              {o.id === 'auto' ? <MascotImg kind="pair" className="h-10 w-auto" /> : <MascotImg kind={o.id === 'dark' ? 'zenitsu' : 'mochi'} className="h-12 w-auto" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body-lg emphasized">{THEME_NAME[o.id]}</span>
              <span className="block text-body-sm text-on-surface-variant">{o.hint}</span>
            </span>
            {on && <Check size={20} className="shrink-0 text-primary" />}
          </button>
        )
      })}
    </div>
  )
}
