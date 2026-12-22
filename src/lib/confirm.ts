/** Richiesta di conferma nello stile dell'app, al posto di `window.confirm`: la disegna <ConfirmHost /> (components/ConfirmDialog). */
export interface ConfirmRequest { title: string; text: string; action: string }
type Pending = ConfirmRequest & { done: (ok: boolean) => void }

let current: Pending | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())

export const subscribeConfirm = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const pendingConfirm = () => current

export function askConfirm(req: ConfirmRequest): Promise<boolean> {
  current?.done(false)
  return new Promise((resolve) => {
    current = { ...req, done: (ok) => { current = null; emit(); resolve(ok) } }
    emit()
  })
}
