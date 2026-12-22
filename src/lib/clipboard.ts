/** Copia negli appunti e, se richiesto, li svuota dopo 30 secondi (best effort: il browser può rifiutare se la pagina non ha il focus). */
import { holdUpdate } from './appUpdate'

let timer: number | undefined
let release: (() => void) | undefined
export const CLIPBOARD_CLEAR_MS = 30_000

export async function copyText(text: string, clearAfter: boolean): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      if (!ok) return false
    } catch { return false }
  }
  window.clearTimeout(timer); release?.(); release = undefined
  if (clearAfter) {
    const done = release = holdUpdate() // ricaricando la pagina gli appunti non si svuoterebbero più
    timer = window.setTimeout(() => { void Promise.resolve(navigator.clipboard?.writeText('')).catch(() => undefined).finally(done) }, CLIPBOARD_CLEAR_MS)
  }
  return true
}
