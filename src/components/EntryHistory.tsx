import { ChevronDown, Copy, Eye, EyeOff, History, RotateCcw } from 'lucide-react'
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
    <div className="rounded-2xl border border-line bg-bg/60" data-testid="entry-history">
      <button type="button" className="flex w-full items-center gap-2 px-3.5 py-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <History size={18} className="text-brand" />
        <span className="flex-1 text-sm font-semibold">Cronologia · {list.length === 1 ? '1 versione precedente' : `${list.length} versioni precedenti`}</span>
        <ChevronDown size={18} className={`text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="space-y-2 px-3 pb-3">
          {list.map((v, i) => {
            const next = i === 0 ? entry : list[i - 1]
            const fields = changedFields(v, next).map((f) => FIELD_LABEL[f])
            return (
              <li key={`${v.at}-${i}`} className="rounded-xl border border-line bg-surface p-3 text-sm" data-testid="history-item">
                <p className="text-xs text-muted">Versione del {when(v.at)}{fields.length ? ` · poi cambiato: ${fields.join(', ').toLowerCase()}` : ''}</p>
                {v.title !== entry.title && <p className="mt-1 font-semibold">{v.title}</p>}
                {v.username && <p className="truncate text-xs text-muted">{v.username}</p>}
                {(v.password || !entry.kind) && <div className="mt-1.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-all font-mono text-[13px]" data-testid="history-pw">{shown === i ? v.password || '—' : '•'.repeat(Math.min(v.password.length || 6, 16))}</span>
                  <button type="button" className="p-1 text-muted" onClick={() => setShown(shown === i ? null : i)} aria-label={shown === i ? 'Nascondi password precedente' : 'Mostra password precedente'}>{shown === i ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  {v.password && <button type="button" className="p-1 text-brand" onClick={() => onCopy(v.password)} aria-label="Copia password precedente"><Copy size={16} /></button>}
                </div>}
                {canEdit && (
                  <button type="button" className="btn-soft mt-2 w-full !py-1.5 !text-xs" onClick={() => { if (armed === i) { setArmed(null); onRestore(v) } else setArmed(i) }}>
                    <RotateCcw size={14} />{armed === i ? 'Tocca ancora per ripristinare' : 'Ripristina questa versione'}
                  </button>
                )}
              </li>
            )
          })}
          <p className="px-1 text-xs text-muted">Si tengono le ultime 10 versioni, cifrate insieme alla voce. Ripristinando, la versione attuale resta in cronologia.</p>
        </ul>
      )}
    </div>
  )
}
