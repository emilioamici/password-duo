import { ChevronDown, Copy, Eye, EyeOff, History, RotateCcw } from './symbols'
import { useEffect, useState } from 'react'
import type { Entry, EntryVersion } from '../types'
import { FIELD_LABEL, changedFields } from '../lib/history'

const when = (t: number) => new Date(t).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Cronologia di una voce: le versioni precedenti (la più recente in alto) con la password nascosta, da mostrare o copiare,
 * e «Ripristina» (la versione attuale entra a sua volta nella cronologia, quindi si può sempre tornare avanti).
 */
export function EntryHistory({ entry, canEdit, onCopy, onRestore }: { entry: Entry; canEdit: boolean; onCopy: (pw: string) => void; onRestore: (v: EntryVersion) => void }) {
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<number | null>(null)
  const [armed, setArmed] = useState<number | null>(null) // «Ripristina» va toccato due volte
  const list = entry.history ?? []
  // la voce è cambiata (ripristino, modifica altrove): si rinasconde tutto
  useEffect(() => { setShown(null); setArmed(null) }, [entry.updatedAt])
  if (!list.length) return null
  return (
    <div className="overflow-hidden rounded-[20px] bg-surface-container-high" data-testid="entry-history">
      <button type="button" className="state flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <History className="text-on-surface-variant" />
        <span className="flex-1 text-title-sm">Cronologia · {list.length === 1 ? '1 versione precedente' : `${list.length} versioni precedenti`}</span>
        <ChevronDown className={`text-on-surface-variant transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="space-y-2 px-3 pb-3">
          {list.map((v, i) => {
            const next = i === 0 ? entry : list[i - 1]
            const fields = changedFields(v, next).map((f) => FIELD_LABEL[f])
            return (
              <li key={`${v.at}-${i}`} className="rounded-xl bg-surface-container-lowest p-3 text-body-md" data-testid="history-item">
                <p className="text-body-sm text-on-surface-variant">Versione del {when(v.at)}{fields.length ? ` · poi cambiato: ${fields.join(', ').toLowerCase()}` : ''}</p>
                {v.title !== entry.title && <p className="mt-1 text-body-lg">{v.title}</p>}
                {v.username && <p className="truncate text-body-sm text-on-surface-variant">{v.username}</p>}
                {(v.password || !entry.kind) && <div className="mt-1.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-all font-mono text-body-md" data-testid="history-pw">{shown === i ? v.password || '—' : '•'.repeat(Math.min(v.password.length || 6, 16))}</span>
                  <button type="button" className="icon-btn" onClick={() => setShown(shown === i ? null : i)} aria-label={shown === i ? 'Nascondi password precedente' : 'Mostra password precedente'}>{shown === i ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                  {v.password && <button type="button" className="icon-btn" onClick={() => onCopy(v.password)} aria-label="Copia password precedente"><Copy size={20} /></button>}
                </div>}
                {canEdit && (
                  <button type="button" className="btn-soft mt-2 w-full" onClick={() => { if (armed === i) { setArmed(null); onRestore(v) } else setArmed(i) }}>
                    <RotateCcw size={18} />{armed === i ? 'Tocca ancora per ripristinare' : 'Ripristina questa versione'}
                  </button>
                )}
              </li>
            )
          })}
          <p className="px-1 text-body-sm text-on-surface-variant">Si tengono le ultime 10 versioni, cifrate insieme alla voce. Ripristinando, la versione attuale resta in cronologia.</p>
        </ul>
      )}
    </div>
  )
}
