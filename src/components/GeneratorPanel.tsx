import { Check, Copy, RefreshCw } from './symbols'
import { useEffect, useState, type CSSProperties } from 'react'
import { DEFAULT_GEN, generatePassword, type GenOptions } from '../services/cryptoService'
import { copyText } from '../lib/clipboard'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { Chip, StrengthBar } from './ui'

const KEY = 'pwduo:gen'
export function loadGenOptions(): GenOptions {
  try { return { ...DEFAULT_GEN, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<GenOptions>) } } catch { return DEFAULT_GEN }
}
/** Genera con le ultime opzioni usate (per il pulsante «Genera» dentro una voce). */
export function quickGenerate(): string {
  const o = loadGenOptions()
  try { return generatePassword(o) } catch { return generatePassword(DEFAULT_GEN) }
}

const TOGGLES: { k: 'upper' | 'lower' | 'digits' | 'symbols'; label: string }[] = [
  { k: 'upper', label: 'ABC' }, { k: 'lower', label: 'abc' }, { k: 'digits', label: '123' }, { k: 'symbols', label: '#$%' },
]

/** Generatore: lunghezza 8–64, gruppi di caratteri, robustezza, copia e uso in 1 tap. */
export function GeneratorPanel({ onUse, useLabel = 'Usa questa password' }: { onUse?: (pw: string) => void; useLabel?: string }) {
  const { prefs } = useVault()
  const { showToast } = useUi()
  const [opts, setOpts] = useState<GenOptions>(loadGenOptions)
  const [pw, setPw] = useState(() => { try { return generatePassword(loadGenOptions()) } catch { return generatePassword(DEFAULT_GEN) } })
  const [copied, setCopied] = useState(false)

  const regen = (o: GenOptions) => { try { setPw(generatePassword(o)) } catch { /* almeno un gruppo */ } }
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(opts)) } catch { /* noop */ } }, [opts])
  const change = (patch: Partial<GenOptions>) => {
    const next = { ...opts, ...patch }
    // almeno un gruppo sempre attivo
    if (!next.upper && !next.lower && !next.digits && !next.symbols) return
    setOpts(next); regen(next)
  }

  const copy = async () => {
    const ok = await copyText(pw, prefs.clearClipboard)
    if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); showToast(prefs.clearClipboard ? 'Password copiata · appunti svuotati tra 30 s' : 'Password copiata') }
    else showToast('Copia non riuscita: selezionala a mano')
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg-inc bg-surface-container-highest px-4 py-6">
        <p className="break-all text-center font-mono text-headline-sm" aria-live="polite" data-testid="generated">{pw}</p>
        <div className="mt-4"><StrengthBar password={pw} /></div>
      </div>
      <div className="flex gap-2">
        <button className="btn btn-tonal flex-1" onClick={() => regen(opts)}><RefreshCw size={18} />Rigenera</button>
        <button className="btn btn-tonal flex-1" onClick={() => void copy()}>{copied ? <Check size={18}  /> : <Copy size={18} />}{copied ? 'Copiata' : 'Copia'}</button>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="len" className="text-title-sm text-on-surface-variant">Lunghezza</label>
          <span className="rounded-full bg-secondary-container px-3 py-1 text-label-lg text-on-secondary-container">{opts.length}</span>
        </div>
        <input id="len" type="range" min={8} max={64} value={opts.length} onChange={(e) => change({ length: Number(e.target.value) })} className="slider mt-1" style={{ '--pct': (opts.length - 8) / 56 } as CSSProperties} />
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Caratteri da usare">
        {TOGGLES.map(({ k, label }) => (
          <Chip key={k} on={opts[k]} role="switch" aria-checked={opts[k]} aria-pressed={undefined} className="justify-center font-mono !gap-1 !px-1" onClick={() => change({ [k]: !opts[k] })}>{label}</Chip>
        ))}
      </div>
      {onUse && <button className="btn btn-filled w-full btn-lg" onClick={() => onUse(pw)}>{useLabel}</button>}
    </div>
  )
}
