/**
 * Aggiornamenti dell'app (come in Money Duo): quando il server pubblica una versione nuova, il browser scarica il nuovo service worker e lo tiene
 * «in attesa». Qui lo si rileva (all'apertura, quando si torna sull'app e ogni mezz'ora) e si espone `available`: l'interfaccia mostra il tasto
 * «Aggiorna», che attiva la versione nuova e ricarica la pagina. Nessun ricaricamento automatico: non si perde ciò che si sta scrivendo.
 * Il service worker lo genera vite-plugin-pwa (`registerType: 'prompt'`).
 */
import { registerSW } from 'virtual:pwa-register'

type Listener = () => void

let available = false
let update: ((reload?: boolean) => Promise<void>) | null = null
const listeners = new Set<Listener>()

export const updateAvailable = (): boolean => available
export const subscribeUpdate = (l: Listener): (() => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const set = (v: boolean) => { if (available !== v) { available = v; listeners.forEach((l) => l()) } }

/** Attiva la versione nuova e ricarica. */
export function applyUpdate(): void {
  if (!update) return void location.reload()
  void update(true)
}

/** Registra il service worker e inizia a controllare gli aggiornamenti. */
export function startUpdateWatch(): void {
  if (!('serviceWorker' in navigator)) return
  update = registerSW({
    onNeedRefresh: () => set(true),
    onRegisteredSW: (_url, reg) => {
      if (!reg) return
      const ask = () => { void reg.update().catch(() => undefined) }
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ask() })
      setInterval(ask, 30 * 60 * 1000)
    },
  })
}
