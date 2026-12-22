import { Check } from './symbols'
import { useState } from 'react'
import { THEME_NAME, getTheme, setTheme, type Theme } from '../lib/theme'
import { MascotImg } from './Mascots'

const OPTIONS: Array<{ id: Theme; hint: string }> = [
  { id: 'auto', hint: 'Segue la modalità del telefono' },
  { id: 'light', hint: 'Chiara, verde acqua e arancio come il gatto bianco e arancione' },
  { id: 'dark', hint: 'Scura, verde notte come il gatto grigio scuro' },
]

/** Scelta del tema: Mochi (chiaro), Zenitsu (scuro) o automatico. */
export function AppearanceCard({ onChange }: { onChange?: (t: Theme) => void }) {
  const [theme, setT] = useState<Theme>(getTheme)
  return (
    <div role="radiogroup" aria-label="Tema dell’app" className="list">
      {OPTIONS.map((o) => {
        const on = theme === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => { setTheme(o.id); setT(o.id); onChange?.(o.id) }}
            className={`state flex w-full items-center gap-4 p-3 text-left ${on ? '!rounded-[20px] !bg-secondary-container !text-on-secondary-container' : '!bg-surface-container-high'}`}>
            {/* riquadri del colore del tema (eccezione ai token prevista dal Design System: anteprima del selettore) */}
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl" style={{ background: o.id === 'dark' ? '#0e1513' : o.id === 'light' ? '#f5fbf7' : 'linear-gradient(135deg,#f5fbf7 50%,#0e1513 50%)' }}>
              {o.id === 'auto' ? <MascotImg kind="pair" className="h-10 w-auto" /> : <MascotImg kind={o.id === 'dark' ? 'zenitsu' : 'mochi'} className="h-12 w-auto" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body-lg">{THEME_NAME[o.id]}</span>
              <span className="block text-body-md opacity-80">{o.hint}</span>
            </span>
            {on && <Check />}
          </button>
        )
      })}
    </div>
  )
}
