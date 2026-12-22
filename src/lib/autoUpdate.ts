/**
 * Quando applicare un aggiornamento da soli: appena nessuno sta usando l'app. Chi ha qualcosa da non interrompere (cassaforte sbloccata, moduli
 * di accesso compilati, salvataggi, appunti da svuotare) mette un «fermo»; tolto l'ultimo, dopo una breve attesa la versione nuova si attiva e la
 * pagina si ricarica. Qui solo la logica, senza browser: il collegamento al service worker è in `appUpdate.ts`.
 */
export const QUIET_MS = 1000

export function createAutoUpdate(actions: { activate: () => void; reload: () => void }, quietMs = QUIET_MS) {
  const holds = new Set<symbol>()
  let state: 'none' | 'waiting' | 'activating' | 'activated' = 'none'
  let timer: ReturnType<typeof setTimeout> | undefined

  // l'attesa copre i passaggi da una schermata all'altra (tra un fermo tolto e quello dopo) e il salvataggio della copia cifrata al blocco
  const schedule = () => {
    clearTimeout(timer)
    if (holds.size > 0 || (state !== 'waiting' && state !== 'activated')) return
    timer = setTimeout(() => {
      if (state === 'waiting') { state = 'activating'; actions.activate() } else actions.reload()
    }, quietMs)
  }

  return {
    /** Ferma gli aggiornamenti finché non si chiama la funzione restituita. */
    hold(): () => void {
      const id = Symbol('fermo')
      holds.add(id); clearTimeout(timer)
      return () => { if (holds.delete(id)) schedule() }
    },
    /** Una versione nuova è stata scaricata ed è in attesa. */
    waiting() { state = 'waiting'; schedule() },
    /** La versione nuova è attiva (anche per mano di un'altra scheda del browser): manca solo ricaricare questa pagina. */
    activated() {
      state = 'activated'
      if (holds.size === 0) { clearTimeout(timer); actions.reload() } else schedule()
    },
  }
}
