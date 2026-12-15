import { useSyncExternalStore } from 'react'

/**
 * Risultati del controllo violazioni, solo in memoria finché la cassaforte è sbloccata (chiave: la password, che è già
 * in memoria decifrata): non si salvano mai, nemmeno come hash, e si cancellano al blocco.
 */
let map: ReadonlyMap<string, number> = new Map()
let checkedAt = 0
const subs = new Set<() => void>()
const emit = () => { for (const f of subs) f() }

export function putBreaches(r: ReadonlyMap<string, number>) {
  const m = new Map(map); for (const [k, v] of r) m.set(k, v)
  map = m; checkedAt = Date.now(); emit()
}
export function clearBreaches() { if (map.size || checkedAt) { map = new Map(); checkedAt = 0; emit() } }

const snap = { get: () => map }
export function useBreaches(): ReadonlyMap<string, number> {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, snap.get)
}
export const breachesCheckedAt = () => checkedAt
