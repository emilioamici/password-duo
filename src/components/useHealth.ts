import { useMemo } from 'react'
import { listItems, type Item } from '../lib/entries'
import { analyze, type HealthReport } from '../lib/health'
import { useBreaches } from '../lib/breachStore'
import { useVault } from '../store/VaultContext'

/** Voci visibili e il loro rapporto di salute (ricalcolati quando cambiano le voci o i risultati delle violazioni). */
export function useHealth(): { items: Item[]; report: HealthReport; breaches: ReadonlyMap<string, number> } {
  const { session, file } = useVault()
  const breaches = useBreaches()
  const items = useMemo(() => (session && file ? listItems(session, file.members, file.shared) : []), [session, file])
  const report = useMemo(() => analyze(items.map((i) => i.entry), breaches), [items, breaches])
  return { items, report, breaches }
}
