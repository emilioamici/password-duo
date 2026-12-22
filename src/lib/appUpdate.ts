/**
 * Aggiornamenti dell'app: quando il server pubblica una versione nuova, il browser scarica il nuovo service worker e lo tiene «in attesa». Qui lo si
 * rileva (all'apertura, quando si torna sull'app e ogni mezz'ora) e lo si applica da soli, senza chiedere nulla, appena nessuno sta usando l'app:
 * di fatto a cassaforte bloccata, così non si perde ciò che si sta scrivendo e non si deve sbloccare una volta in più (vedi `autoUpdate.ts`).
 * Il service worker lo genera vite-plugin-pwa con `registerType: 'prompt'`: con 'autoUpdate' ricaricherebbe subito, anche a metà di una voce.
 */
import { useEffect } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { createAutoUpdate } from './autoUpdate'

let update: (() => Promise<void>) | null = null
const auto = createAutoUpdate({ activate: () => { void update?.() }, reload: () => location.reload() })

/** Ferma gli aggiornamenti finché non si chiama la funzione restituita. */
export const holdUpdate = auto.hold

/** Ferma gli aggiornamenti finché `active` è vero (cassaforte sbloccata, modulo compilato, operazione in corso). */
export function useHoldUpdate(active: boolean): void {
  useEffect(() => (active ? holdUpdate() : undefined), [active])
}

/** Registra il service worker e inizia a controllare gli aggiornamenti. */
export function startUpdateWatch(): void {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    onNeedRefresh: auto.waiting,
    onNeedReload: auto.activated,
    onRegisteredSW: (_url, reg) => {
      if (!reg) return
      const ask = () => { void reg.update().catch(() => undefined) }
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ask() })
      setInterval(ask, 30 * 60 * 1000)
    },
  })
}
