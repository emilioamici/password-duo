import { useState, type ReactNode } from 'react'
import { ChevronDown } from './symbols'

const load = (key: string): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') } catch { return {} } }

/**
 * Sotto-sezione a scomparsa dentro una scheda: da chiusa mostra titolo e un riepilogo in una riga, aperta mostra il contenuto.
 * Lo stato aperto/chiuso si ricorda su questo dispositivo (`storageKey` per scheda, `id` per sezione).
 */
export function SubSection({ storageKey, id, testId, icon, title, summary, badge, children }: {
  storageKey: string; id: string; testId: string; icon: ReactNode; title: string; summary?: string; badge?: ReactNode; children: ReactNode
}) {
  const [open, setOpen] = useState(() => !!load(storageKey)[id])
  const flip = () => setOpen((o) => {
    const n = !o
    try { localStorage.setItem(storageKey, JSON.stringify({ ...load(storageKey), [id]: n })) } catch { /* noop */ }
    return n
  })
  return (
    <div data-testid={testId} data-open={open || undefined} className="mt-2 overflow-hidden rounded-2xl bg-surface-container-high">
      <button type="button" onClick={flip} aria-expanded={open} className="state flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className="shrink-0 text-on-surface-variant">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-title-sm">{title}</span>
          {!open && summary && <span className="block truncate text-body-sm text-on-surface-variant">{summary}</span>}
        </span>
        {badge}
        <ChevronDown size={24} className={`shrink-0 text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="space-y-3 px-4 pb-4 pt-1">{children}</div>}
    </div>
  )
}
