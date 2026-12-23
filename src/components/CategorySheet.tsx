import { useEffect, useRef, useState } from 'react'
import { GENERAL_CATEGORY_ID } from '../types'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { CATEGORY_ICONS, PICK_COLORS } from './icons'
import { ConfirmButton, Sheet, Swatch, TextField } from './ui'

/** Creazione e modifica di una categoria: solo il Capofamiglia ci arriva. */
export function CategorySheet() {
  const { categorySheet, openCategorySheet, showToast } = useUi()
  const { session, saveCategory, deleteCategory, isOwner } = useVault()
  const existing = categorySheet?.id ? session?.common.categories.find((c) => c.id === categorySheet.id && !c.deleted) : undefined
  const [name, setName] = useState(''); const [icon, setIcon] = useState('Folder'); const [color, setColor] = useState(PICK_COLORS[0])
  // si azzera solo all'apertura: una sincronizzazione in background non deve cancellare quanto stai scrivendo
  const existingRef = useRef(existing)
  existingRef.current = existing
  useEffect(() => {
    if (!categorySheet) return
    const e = existingRef.current
    setName(e?.name ?? ''); setIcon(e?.icon ?? 'Folder'); setColor(e?.color ?? PICK_COLORS[0])
  }, [categorySheet])
  const close = () => openCategorySheet(null)
  if (!isOwner) return null
  return (
    <Sheet open={!!categorySheet} onClose={close} title={existing ? 'Modifica categoria' : 'Nuova categoria'}>
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; saveCategory({ id: existing?.id, name, icon, color }); showToast('Categoria salvata'); close() }}>
        <TextField id="cn" label="Nome" wrapClassName="mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Scuola" autoFocus />
        <p className="label">Icona</p>
        <div className="grid grid-cols-6 gap-2">
          {Object.entries(CATEGORY_ICONS).map(([k, I]) => (
            <button key={k} type="button" aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)} className={`state flex h-12 items-center justify-center ${icon === k ? 'rounded-xl bg-primary text-on-primary' : 'rounded-md bg-surface-container-high text-on-surface-variant'}`}><I /></button>
          ))}
        </div>
        <p className="label">Colore del badge</p>
        <div className="flex flex-wrap gap-1.5">
          {PICK_COLORS.map((c) => <Swatch key={c} color={c} on={color === c} onPick={() => setColor(c)} />)}
        </div>
        <div className="mt-6 flex items-center gap-2">
          {existing && existing.id !== GENERAL_CATEGORY_ID && <ConfirmButton label="Elimina" className="flex-1" onConfirm={() => { deleteCategory(existing.id); showToast('Categoria eliminata: le voci sono passate a «Generale»'); close() }} />}
          <button type="submit" className="btn btn-filled flex-[2] btn-lg" disabled={!name.trim()}>Salva</button>
        </div>
        {existing?.id === GENERAL_CATEGORY_ID && <p className="mt-2 px-1 text-body-sm text-on-surface-variant">«Generale» raccoglie le voci senza categoria e non si può eliminare.</p>}
      </form>
    </Sheet>
  )
}
