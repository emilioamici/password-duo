import { ChevronRight, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { listItems, liveCategories } from '../lib/entries'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { Fab, LockButton, SyncButton } from './Chrome'
import { iconFor, tonal } from './icons'
import { PageHeader } from './ui'

export function CategoriesView() {
  const { session, file, isOwner } = useVault()
  const { openCategorySheet, setTab } = useUi()
  const cats = session ? liveCategories(session) : []
  const counts = useMemo(() => {
    const m = new Map<string, { n: number; exp: number }>()
    if (session && file) for (const i of listItems(session, file.members, file.shared)) {
      const c = m.get(i.category.id) ?? { n: 0, exp: 0 }
      if (i.entry.expired) c.exp++; else c.n++
      m.set(i.category.id, c)
    }
    return m
  }, [session, file])

  return (
    <>
      <PageHeader title="Categorie" right={<><SyncButton /><LockButton /></>} />
        <div className="card mt-2 flex items-center gap-4 p-4">
          <ShieldCheck className="shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-title-md">{isOwner ? 'Sei il Capofamiglia' : 'Gestite dal Capofamiglia'}</p>
            <p className="text-body-md">{isOwner ? 'Puoi aggiungere, rinominare ed eliminare le categorie. Le voci di una categoria eliminata passano a «Generale».' : 'Puoi usarle per ordinare le tue password, ma solo il Capofamiglia può modificarle.'}</p>
          </div>
        </div>

      <ul className="list mt-3">
        {cats.map((c) => {
          const I = iconFor(c.icon)
          const { n, exp } = counts.get(c.id) ?? { n: 0, exp: 0 }
          const inner = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={tonal(c.color)}><I /></span>
              <span className="min-w-0 flex-1 text-left"><span className="block truncate text-body-lg">{c.name}</span><span className="block text-body-md text-on-surface-variant">{n} {n === 1 ? 'voce' : 'voci'}{exp > 0 && ` · ${exp} ${exp === 1 ? 'scaduta' : 'scadute'}`}</span></span>
              {isOwner && <ChevronRight size={20} className="text-on-surface-variant" />}
            </>
          )
          return (
            <li key={c.id} className="overflow-hidden">
              {isOwner
                ? <button className="state flex min-h-16 w-full items-center gap-4 px-4 py-3" onClick={() => openCategorySheet({ id: c.id })} aria-label={`Modifica ${c.name}`}>{inner}</button>
                : <button className="state flex min-h-16 w-full items-center gap-4 px-4 py-3" onClick={() => setTab('vault')} aria-label={c.name}>{inner}</button>}
            </li>
          )
        })}
      </ul>
      {isOwner && <Fab label="Nuova categoria" onClick={() => openCategorySheet({})} />}
    </>
  )
}
