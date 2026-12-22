import { useSyncExternalStore } from 'react'
import { RefreshCw } from './symbols'
import { applyUpdate, subscribeUpdate, updateAvailable } from '../lib/appUpdate'

/** «È disponibile una nuova versione · Aggiorna»: compare sopra a tutto quando c'è un aggiornamento pronto. */
export function UpdateBanner() {
  const available = useSyncExternalStore(subscribeUpdate, updateAvailable)
  if (!available) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex justify-center px-4 pt-safe" data-testid="update-banner">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-inverse-surface py-2 pl-4 pr-2 text-inverse-on-surface shadow-elevation-3" role="status">
        <RefreshCw size={20} />
        <span className="min-w-0 flex-1 text-body-md">È disponibile una nuova versione</span>
        <button className="btn text-inverse-primary" data-testid="update-apply" onClick={applyUpdate}>Aggiorna</button>
      </div>
    </div>
  )
}
