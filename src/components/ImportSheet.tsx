import { FileUp, KeyRound, Loader2 } from './symbols'
import { useMemo, useRef, useState } from 'react'
import { FIELDS, SOURCE_NAME, applyMapping, autoMap, categoryFor, detectSource, parseCsv, parseJsonTable, type Field, type Source } from '../lib/csv'
import { dupKey, isBackup, openBackup, type BackupData, type BackupFile } from '../lib/backup'
import { liveCategories } from '../lib/entries'
import { useVault, type ImportItem } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { PasswordInput, Segmented, SelectField, Sheet } from './ui'

const NO_MAP: Record<Field, number> = { title: -1, username: -1, password: -1, url: -1, notes: -1, group: -1 }
const HOW: { name: string; how: string }[] = [
  { name: 'Chrome / Edge', how: 'Gestore delle password → Impostazioni → Esporta password (CSV)' },
  { name: 'Bitwarden', how: 'Strumenti → Esporta cassaforte → formato .csv o .json (non cifrato)' },
  { name: 'KeePass / KeePassXC', how: 'File → Esporta → CSV' },
  { name: 'Password Duo', how: 'il backup cifrato (.json) fatto da Impostazioni → Backup e dati' },
]

/**
 * Importazione: CSV o JSON (Chrome, Bitwarden, KeePass…) con mappatura dei campi e anteprima, oppure un backup cifrato
 * di Password Duo (chiede la sua password). Le voci già presenti (stesso titolo, username e password) si saltano.
 */
export function ImportSheet() {
  const { importOpen, openImport, showToast } = useUi()
  const { session, importEntries } = useVault()
  const [table, setTable] = useState<string[][] | null>(null)
  const [source, setSource] = useState<Source>(null)
  const [locked, setLocked] = useState<BackupFile | null>(null) // backup scelto, da aprire con la password
  const [backup, setBackup] = useState<BackupData | null>(null)
  const [bpw, setBpw] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [map, setMap] = useState<Record<Field, number>>(NO_MAP)
  const [scope, setScope] = useState<'common' | 'personal'>('personal') // le voci importate partono come personali
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const reset = () => { setTable(null); setLocked(null); setBackup(null); setBpw(''); setErr(''); setName(''); setSource(null) }
  const close = () => { openImport(false); reset() }

  const headers = table?.[0] ?? []
  const cats = session ? liveCategories(session) : []
  const existing = useMemo(() => {
    if (!session) return new Set<string>()
    const all = [...session.common.entries, ...session.personal.entries, ...Object.values(session.groups).flatMap((g) => g.data.entries)]
    return new Set(all.filter((e) => !e.deleted).map(dupKey))
  }, [session])

  // voci pronte da importare, da CSV/JSON o dal backup
  const items = useMemo<(ImportItem & { group: string })[]>(() => {
    if (backup) {
      const byId = new Map(backup.categories.map((c) => [c.id, c.name]))
      return backup.entries.map((e) => {
        const catId = cats.some((c) => c.id === e.categoryId) ? e.categoryId : categoryFor(byId.get(e.categoryId) ?? '', cats)
        return { kind: e.kind, fields: e.fields, title: e.title || 'Senza titolo', categoryId: catId, username: e.username ?? '', password: e.password ?? '', url: e.url ?? '', notes: e.notes ?? '', color: e.color, logo: e.logo, expired: e.expired, rotateDays: e.rotateDays, pwChangedAt: e.pwChangedAt, history: e.history, group: '' }
      })
    }
    if (!table) return []
    return applyMapping(table.slice(1), map).map((r) => ({ title: r.title, categoryId: categoryFor(r.group, cats), username: r.username, password: r.password, url: r.url, notes: r.notes, group: r.group }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, map, backup, session])
  const fresh = useMemo(() => {
    const seen = new Set(existing)
    return items.filter((i) => { const k = dupKey(i); if (seen.has(k)) return false; seen.add(k); return true })
  }, [items, existing])
  const dups = items.length - fresh.length

  const onFile = async (f: File | undefined) => {
    if (!f) return
    reset()
    try {
      if (f.size > 20_000_000) throw new Error('File troppo grande (massimo 20 MB).')
      const text = await f.text()
      const looksJson = f.name.toLowerCase().endsWith('.json') || /^\s*[[{]/.test(text)
      if (looksJson) {
        const j = JSON.parse(text) as unknown
        if (isBackup(j)) { setLocked(j); setName(f.name); return }
      }
      const t = looksJson ? parseJsonTable(text) : parseCsv(text)
      if (t.length < 2) throw new Error('Il file non contiene righe da importare.')
      setTable(t); setMap(autoMap(t[0])); setSource(detectSource(t[0])); setName(f.name)
    } catch (e) { setErr(e instanceof SyntaxError ? 'File JSON non valido.' : e instanceof Error ? e.message : String(e)); setTable(null) }
  }

  const unlockBackup = async () => {
    if (!locked || busy) return
    setBusy(true); setErr('')
    try { setBackup(await openBackup(locked, bpw)); setBpw('') } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  const confirm = () => {
    const n = importEntries(fresh.map(({ group: _g, ...i }) => i), scope)
    showToast(`${n} voci importate (${scope === 'common' ? 'comuni' : 'personali'})${dups ? ` · ${dups} già presenti` : ''}`)
    close()
  }

  const ready = !!backup || !!table
  return (
    <Sheet open={importOpen} onClose={close} title="Importa password">
      {locked && !backup ? (
        <form className="space-y-3 pt-1" onSubmit={(e) => { e.preventDefault(); void unlockBackup() }}>
          <p className="text-body-md text-on-surface-variant">{name} · backup cifrato di Password Duo{locked.count ? ` con ${locked.count} voci` : ''}, del {new Date(locked.createdAt).toLocaleDateString('it-IT', { dateStyle: 'medium' })}.</p>
          <PasswordInput value={bpw} onChange={setBpw} autoComplete="off" label="Password del backup" />
          {err && <p role="alert" className="notice bg-error-container text-on-error-container">{err}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-soft flex-1" onClick={reset}>Indietro</button>
            <button type="submit" className="btn-primary flex-[2]" disabled={!bpw || busy}>{busy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}Apri il backup</button>
          </div>
        </form>
      ) : !ready ? (
        <div className="space-y-3 pt-1">
          <p className="text-body-md text-on-surface-variant">Esporta le password dal vecchio programma e scegli qui il file. Il file viene letto solo su questo dispositivo.</p>
          <ul className="space-y-2 rounded-2xl bg-surface-container-high p-4 text-body-md text-on-surface-variant">
            {HOW.map((h) => <li key={h.name}><b className="text-on-surface">{h.name}</b>: {h.how}</li>)}
          </ul>
          <button className="btn-primary btn-lg w-full" onClick={() => input.current?.click()}><FileUp size={18} />Scegli file CSV o JSON</button>
          <input ref={input} type="file" accept=".csv,.json,text/csv,application/json,text/plain" className="hidden" data-testid="import-file" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          {err && <p role="alert" className="notice bg-error-container text-on-error-container">{err}</p>}
          <p className="notice bg-secondary-container text-on-secondary-container">Poi cancella il file esportato dal vecchio programma: contiene le password in chiaro.</p>
        </div>
      ) : (
        <div className="pt-1">
          <p className="text-body-md text-on-surface-variant" data-testid="import-summary">
            {name} · {items.length} voci{backup ? ` · backup${backup.houseName ? ` di «${backup.houseName}»` : ''}` : source ? ` · riconosciuto: ${SOURCE_NAME[source]}` : ''}
          </p>
          {table && (
            <>
              <p className="label">Mappatura dei campi</p>
              <div className="space-y-2">
                {FIELDS.map((f) => (
                  <SelectField key={f.id} label={f.label} value={map[f.id]} onChange={(e) => setMap((m) => ({ ...m, [f.id]: Number(e.target.value) }))}>
                    <option value={-1}>— nessuna —</option>
                    {headers.map((h, i) => <option key={i} value={i}>{h || `Colonna ${i + 1}`}</option>)}
                  </SelectField>
                ))}
              </div>
            </>
          )}
          <p className="label">Anteprima ({Math.min(5, fresh.length)} di {fresh.length})</p>
          <ul className="list">
            {fresh.slice(0, 5).map((r, i) => (
              <li key={i} className="px-4 py-3 text-body-md">
                <p className="text-body-lg">{r.title}</p>
                <p className="truncate text-body-sm text-on-surface-variant">{r.username || '—'} · {'•'.repeat(Math.min(r.password.length, 10)) || 'nessuna password'}</p>
                <p className="truncate text-body-sm text-on-surface-variant">Categoria: {cats.find((c) => c.id === r.categoryId)?.name ?? 'Generale'}{r.history?.length ? ` · ${r.history.length} versioni precedenti` : ''}</p>
              </li>
            ))}
          </ul>
          {dups > 0 && <p className="mt-2 notice bg-surface-container-highest text-on-surface-variant" data-testid="import-dups">{dups === 1 ? '1 voce è già' : `${dups} voci sono già`} nella cassaforte (stesso titolo, username e password): non verrà importata di nuovo.</p>}
          <p className="label">Importa come</p>
          <Segmented<'common' | 'personal'> value={scope} onChange={setScope} options={[{ id: 'personal', label: 'Personali' }, { id: 'common', label: 'Comuni' }]} />
          <p className="hint">{backup ? 'Le voci finiscono tutte qui, anche quelle che nel backup erano condivise con alcuni: poi puoi cambiare chi le vede. ' : ''}Le categorie che non esistono in questa cassaforte diventano «Generale»: l’importazione non crea categorie.</p>
          <div className="mt-6 flex gap-2">
            <button className="btn-soft flex-1" onClick={reset}>Indietro</button>
            <button className="btn-primary flex-[2]" disabled={!fresh.length || (!!table && map.password < 0 && map.username < 0)} onClick={confirm}>Importa {fresh.length} voci</button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
