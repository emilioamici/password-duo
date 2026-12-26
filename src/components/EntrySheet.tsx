import { AlertTriangle, Archive, ArchiveRestore, BellRing,  Copy, ExternalLink, Eye, EyeOff, ImageUp, Pencil, QrCode, Search, Sparkles, Trash2, X } from 'lucide-react'
import { LoadingIndicator } from './Loading'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GENERAL_CATEGORY_ID, type Entry, type EntryKind, type Loc, type Scope, type Visibility } from '../types'
import { activeMembers, canEditCommon } from '../services/vaultModel'
import { copyText } from '../lib/clipboard'
import { liveCategories } from '../lib/entries'
import { KINDS, KIND_ORDER, cardBrand, expiryState, fmtDate, formatCardNumber, kindOf, luhnOk, normExpiry, type FieldSpec } from '../lib/kinds'
import { ISSUE_LABEL, ROTATE_OPTIONS, ageDays, reminderOf, reminderText } from '../lib/health'
import { pwnedCount } from '../lib/hibp'
import { putBreaches } from '../lib/breachStore'
import { useHealth } from './useHealth'
import { toLogo, validDomain } from '../lib/logo'
import { searchByName, searchBySite, searchLogos, type LogoCandidate } from '../lib/logoSearch'
import { useVault, type NewEntryInput } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { GeneratorPanel, quickGenerate } from './GeneratorPanel'
import { EntryLogo, ExpiryBadge, PeopleTags } from './EntryBits'
import { EntryHistory } from './EntryHistory'
import { KIND_ICONS, PICK_COLORS, autoColor, iconFor } from './icons'
import { WifiQr } from './WifiQr'
import { Avatar, CheckRow, Chip, ConfirmButton, Expand, PasswordInput, Segmented, Sheet, StrengthBar, Swatch, TextArea, TextField } from './ui'

const EMPTY: NewEntryInput = { kind: 'login', fields: {}, title: '', categoryId: GENERAL_CATEGORY_ID, username: '', password: '', url: '', notes: '' }
const toInput = (e: Entry): NewEntryInput => ({ kind: kindOf(e), fields: { ...e.fields }, title: e.title, categoryId: e.categoryId, username: e.username, password: e.password, url: e.url, notes: e.notes, color: e.color, logo: e.logo, expired: e.expired, rotateDays: e.rotateDays })

function safeUrl(u: string): string | null {
  const s = u.trim()
  if (!s) return null
  try { const x = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); return x.protocol === 'http:' || x.protocol === 'https:' ? x.toString() : null } catch { return null }
}

/** Foglio di una voce: nuova (modifica diretta), oppure esistente (consultazione con copia e mostra/nascondi, poi «Modifica»). */
export function EntrySheet() {
  const { entrySheet, openEntrySheet, showToast } = useUi()
  const { session, isOwner, meId, addEntry, updateEntry, deleteEntry, prefs, file } = useVault()
  const open = !!entrySheet
  const found = useMemo(() => {
    if (!entrySheet?.id || !session) return null
    const places: { loc: Loc; list: Entry[] }[] = [
      { loc: { scope: 'common' }, list: session.common.entries },
      { loc: { scope: 'personal' }, list: session.personal.entries },
      ...Object.entries(session.groups).map(([gid, g]) => ({ loc: { scope: 'shared' as const, groupId: gid }, list: g.data.entries })),
    ]
    for (const { loc, list } of places) {
      const e = list.find((x) => x.id === entrySheet.id && !x.deleted)
      if (e) return { entry: e, loc, scope: loc.scope, members: loc.groupId ? file?.shared?.find((g) => g.id === loc.groupId)?.members ?? [] : [] }
    }
    return null
  }, [entrySheet, session, file])
  // gli altri familiari con cui si può condividere (io escluso)
  const others = useMemo(() => (file ? activeMembers(file).filter((m) => m.id !== meId) : []), [file, meId])
  const cats = session ? liveCategories(session) : []

  const [editing, setEditing] = useState(false)
  const [scope, setScope] = useState<Scope>('personal')
  const [sel, setSel] = useState<string[]>([]) // con chi condividere (solo per «Alcuni»)
  const [f, setF] = useState<NewEntryInput>(EMPTY)
  const [showPw, setShowPw] = useState(false)
  const [gen, setGen] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoResults, setLogoResults] = useState<LogoCandidate[] | null>(null)
  const [logoError, setLogoError] = useState(false)
  const [logoQuery, setLogoQuery] = useState('')
  const logoRun = useRef(0) // la ricerca in corso: se intanto si apre un'altra voce, il suo risultato si scarta
  const fileInput = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState<Record<string, boolean>>({}) // campi segreti mostrati (in consultazione)
  const [qr, setQr] = useState(false)
  const { report, breaches } = useHealth()
  const [pwnBusy, setPwnBusy] = useState(false)

  // Il form si azzera SOLO all'apertura del foglio (o su un'altra voce), mai perché una sincronizzazione in background
  // ha rigenerato gli oggetti decifrati: altrimenti si perderebbe quanto stai scrivendo.
  const foundRef = useRef(found)
  foundRef.current = found
  useEffect(() => {
    if (!entrySheet) return
    setShowPw(false); setGen(false); logoRun.current++; setLogoBusy(false); setLogoResults(null); setLogoQuery(''); setShown({}); setQr(false)
    const cur = foundRef.current
    if (cur) {
      const e: Entry = cur.entry
      setF(toInput(e))
      setScope(cur.scope); setSel(cur.members.filter((id) => id !== meId)); setEditing(false)
    } else {
      setF({ ...EMPTY, fields: {}, kind: entrySheet.kind ?? 'login', password: entrySheet.password ?? '' }); setScope(entrySheet.scope ?? 'personal'); setSel(entrySheet.with ?? []); setEditing(true)
    }
  }, [entrySheet])
  // in sola consultazione i valori seguono la voce (se un familiare la aggiorna); in modifica non si tocca nulla
  useEffect(() => {
    if (editing || !found) return
    const e = found.entry
    setF(toInput(e))
    setScope(found.scope); setSel(found.members.filter((id) => id !== meId))
  }, [found, editing, meId])

  const close = () => openEntrySheet(null)
  const canEdit = !found || found.scope === 'personal' || canEditCommon(found.entry, meId, isOwner)
  const sharedWith = found?.scope === 'shared' ? others.filter((m) => found.members.includes(m.id)) : found?.scope === 'common' ? others : []
  // un familiare rimosso nel frattempo non conta
  const picked = sel.filter((id) => others.some((m) => m.id === id))
  const vis: Visibility = scope === 'shared' ? { scope: 'shared', members: picked } : { scope }
  const valid = !!f.title.trim() && (scope !== 'shared' || picked.length > 0)
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const authorName = found ? file?.members.find((m) => m.id === found.entry.createdBy)?.name : undefined
  const set = <K extends keyof NewEntryInput>(k: K, v: NewEntryInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const setField = (k: string, v: string) => setF((x) => ({ ...x, fields: { ...x.fields, [k]: v } }))
  const fv = (k: string) => f.fields?.[k] ?? ''
  const kind: EntryKind = f.kind ?? 'login'
  const spec = KINDS[kind]
  const isLogin = kind === 'login'
  const copy = async (what: string, value: string) => {
    if (!value) return
    const ok = await copyText(value, prefs.clearClipboard)
    showToast(ok ? `${what} copiato${what === 'Password' && prefs.clearClipboard ? ' · appunti svuotati tra 30 s' : ''}` : 'Copia non riuscita')
  }
  const save = () => {
    if (!valid) return
    // i campi che il tipo non usa non si salvano (per esempio se hai cambiato tipo mentre scrivevi)
    const out: NewEntryInput = isLogin ? f : { ...f, username: '', url: '', password: kind === 'wifi' && f.fields?.security !== 'nopass' ? f.password : '' }
    if (found) updateEntry(found.loc, found.entry.id, out, vis); else addEntry(vis, out)
    showToast(found ? 'Voce aggiornata' : scope === 'common' ? 'Voce comune salvata' : scope === 'shared' ? 'Voce condivisa salvata' : 'Voce personale salvata')
    close()
  }
  /** cerca il logo per nome e sito della voce, oppure per il testo scritto in «Altro nome o sito»; poi si sceglie tra quelli trovati */
  const searchLogo = async (query?: string) => {
    const q = query?.trim()
    const site = q?.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
    const run = ++logoRun.current
    setLogoBusy(true); setLogoError(false)
    let list: LogoCandidate[] = [], failed = false
    try { list = await (!q ? searchLogos(f.title, f.url) : site && validDomain(site) ? searchBySite([site]) : searchByName(q)) } catch { failed = true }
    if (run !== logoRun.current) return
    setLogoBusy(false); setLogoError(failed); setLogoResults(list)
  }
  const pickLogo = (logo: string) => { set('logo', logo); setLogoResults(null); setLogoQuery('') }
  const uploadLogo = async (file: File | undefined) => {
    if (!file) return
    try { set('logo', await toLogo(file)) } catch (e) { showToast(e instanceof Error ? e.message : 'Immagine non valida') }
  }
  const toggleExpired = () => {
    if (!found) return
    updateEntry(found.loc, found.entry.id, { ...toInput(found.entry), expired: !found.entry.expired })
    showToast(found.entry.expired ? (isLogin ? 'Account riattivato' : 'Rimessa in uso') : 'Spostata tra gli scaduti e non più in uso')
    close()
  }
  /** controlla solo questa password (k-anonimato: escono solo 5 caratteri dell'impronta SHA-1) */
  const checkOne = async () => {
    if (!f.password) return
    setPwnBusy(true)
    try {
      const n = await pwnedCount(f.password)
      putBreaches(new Map([[f.password, n]]))
      showToast(n ? `Compare ${n.toLocaleString('it-IT')} ${n === 1 ? 'volta' : 'volte'} in violazioni note: cambiala` : 'Non compare nelle violazioni note')
    } catch { showToast('Servizio delle violazioni non raggiungibile: riprova più tardi') } finally { setPwnBusy(false) }
  }
  const health = found ? report.byId.get(found.entry.id) : undefined
  const reminder = found ? reminderOf(found.entry) : null
  const pwned = f.password ? breaches.get(f.password) : undefined
  const color = f.color ?? autoColor(f.title || 'x')
  const Cat = f.categoryId === GENERAL_CATEGORY_ID && !isLogin ? KIND_ICONS[spec.icon] : iconFor(cats.find((c) => c.id === f.categoryId)?.icon ?? 'Folder')
  const exp = found ? expiryState({ kind: kind === 'login' ? undefined : kind, fields: f.fields }) : null

  const pwEditor = (
    <>
      <PasswordInput value={f.password} onChange={(v) => set('password', v)} mono label={kind === 'wifi' ? 'Password della rete' : 'Password'} ariaLabel="Password della voce" />
      <div className="mt-2"><StrengthBar password={f.password} /></div>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn btn-tonal flex-1" onClick={() => { set('password', quickGenerate()); setGen(false) }}><Sparkles size={18} />Genera</button>
        <button type="button" className="btn btn-outlined flex-1" aria-expanded={gen} onClick={() => setGen((g) => !g)}>{gen ? 'Chiudi opzioni' : 'Opzioni generatore'}</button>
      </div>
      <Expand open={gen}><div className="panel mt-3"><GeneratorPanel useLabel="Inserisci" onUse={(pw) => { set('password', pw); setGen(false) }} /></div></Expand>
    </>
  )

  return (
    <Sheet open={open} onClose={close} title={!found ? `Nuova voce · ${spec.label}` : editing ? 'Modifica voce' : f.title}
      save={editing ? { form: 'entry-form', disabled: !valid } : undefined} onCancel={editing && found ? () => setEditing(false) : undefined}>
      {editing ? (
        <form id="entry-form" onSubmit={(e) => { e.preventDefault(); save() }}>
          {!found && (
            <>
              <p className="label !mt-1">Tipo</p>
              <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 py-1" role="group" aria-label="Tipo di voce" data-testid="kind-picker">
                {KIND_ORDER.map((k) => { const I = KIND_ICONS[KINDS[k].icon]; return <Chip key={k} on={kind === k} icon={<I size={18} />} onClick={() => set('kind', k)}>{KINDS[k].label}</Chip> })}
              </div>
            </>
          )}
          <p className="label">Visibilità</p>
          <Segmented<Scope> label="Visibilità" value={scope} onChange={setScope} options={[{ id: 'personal', label: 'Personale' }, { id: 'shared', label: 'Con alcuni' }, { id: 'common', label: 'Comune' }]} />
          <p className="hint">{scope === 'personal' ? 'Solo tu puoi leggerla (cifrata con la tua password personale).' : scope === 'shared' ? 'La vedono solo i familiari che scegli qui sotto, oltre a te (cifrata con una chiave che hanno solo loro).' : 'La vedono e la usano tutti i familiari (cifrata con la Password di Famiglia).'}</p>
          {scope === 'shared' && (
            others.length === 0
              ? <p className="mt-2 notice bg-surface-container-highest text-on-surface-variant">Non ci sono altri familiari: invitali da Impostazioni → Famiglia.</p>
              : (
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Condividi con" data-testid="share-with">
                  {others.map((m) => {
                    const on = picked.includes(m.id)
                    const ready = !!m.pub || on
                    return (
                      <Chip key={m.id} on={on} icon={<Avatar member={m} size={20} />} disabled={!ready} onClick={() => toggle(m.id)} title={ready ? undefined : 'Deve prima aprire l’app aggiornata'}>
                        {m.name}
                        {!ready && <span className="text-label-sm">· non ancora entrato</span>}
                      </Chip>
                    )
                  })}
                </div>
              )
          )}
          {scope === 'shared' && others.some((m) => !m.pub) && <p className="hint">Chi non è ancora entrato con l’app aggiornata si potrà scegliere dopo il suo prossimo accesso.</p>}

          <p className="label">Dettagli</p>
          <div className="flex items-center gap-3">
            <EntryLogo title="" logo={f.logo} color={color} Icon={Cat} size={56} />
            <TextField id="et" label={isLogin ? 'Titolo o servizio' : 'Titolo'} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={spec.placeholder} autoFocus={!found} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(isLogin || kind === 'card') && <button type="button" className="chip chip-assist" onClick={() => void searchLogo()} disabled={logoBusy || (f.title.trim().length < 2 && !f.url.trim())}>{logoBusy ? <LoadingIndicator size={20} /> : <Search size={18} />}{logoBusy ? 'Cerco il logo…' : 'Cerca il logo online'}</button>}
            <button type="button" className="chip chip-assist" onClick={() => fileInput.current?.click()}><ImageUp size={18} />Carica logo</button>
            {f.logo && <button type="button" className="chip chip-assist" onClick={() => set('logo', undefined)}><X size={18} />Togli logo</button>}
            <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="File del logo" data-testid="logo-file" onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          {logoResults && (
            <div className="mt-3 panel" data-testid="logo-results">
              <div className="flex items-center justify-between gap-2">
                <p className="text-title-sm" role="status">{logoResults.length ? 'Tocca il logo giusto' : logoError ? 'Servizio dei loghi non raggiungibile' : 'Nessun logo trovato'}</p>
                <button type="button" className="icon-btn" onClick={() => setLogoResults(null)} aria-label="Chiudi i loghi trovati"><X /></button>
              </div>
              {logoResults.length > 0 ? (
                <div className="mt-2 grid grid-cols-2 gap-2 medium:grid-cols-3">
                  {logoResults.map((r) => (
                    <button key={r.id} type="button" onClick={() => pickLogo(r.logo)} aria-label={`Usa il logo di ${r.label}`} title={r.label} className={`flex min-w-0 flex-col items-center rounded-md p-2 text-center state ${f.logo === r.logo ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container-highest text-on-surface'}`}>
                      <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-inset ring-outline-variant"><img src={r.logo} alt="" className="h-12 w-12 object-contain" /></span>
                      <span className="mt-1.5 w-full truncate text-label-lg">{r.label}</span>
                      {r.description && <span className="line-clamp-2 w-full text-body-sm">{r.description}</span>}
                    </button>
                  ))}
                </div>
              ) : <p className="hint">{logoError ? 'Rete assente o servizio occupato: riprova tra poco, oppure carica tu il logo.' : 'Prova con un altro nome o con il sito, oppure carica tu il logo.'}</p>}
              <div className="mt-3 flex items-center gap-2">
                <TextField label="Altro nome o sito" value={logoQuery} onChange={(e) => setLogoQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!logoBusy && logoQuery.trim().length > 1) void searchLogo(logoQuery) } }} placeholder="es. Poste o poste.it" aria-label="Nome o sito con cui cercare il logo" autoCapitalize="none" autoCorrect="off" />
                <button type="button" className="btn btn-tonal" onClick={() => void searchLogo(logoQuery)} disabled={logoBusy || logoQuery.trim().length < 2}>Cerca</button>
              </div>
            </div>
          )}
          {!f.logo && !logoResults && (isLogin || kind === 'card') && <p className="hint">La ricerca online invia solo il titolo e il sito, mai username o password. Senza logo si usa l’iniziale sul colore che scegli.</p>}
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Colore">
            {PICK_COLORS.map((c) => <Swatch key={c} color={c} on={color === c} onPick={() => set('color', c)} />)}
          </div>

          <p className="label">Categoria</p>
          <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 py-1">
            {cats.map((c) => { const I = iconFor(c.icon); return <Chip key={c.id} on={f.categoryId === c.id} icon={<I size={18} />} onClick={() => set('categoryId', c.id)}>{c.name}</Chip> })}
          </div>

          {isLogin && (
            <>
              <p className="label">Accesso</p>
              <TextField id="eu" label="Username o email" wrapClassName="mb-3" value={f.username} onChange={(e) => set('username', e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" />
            </>
          )}
          {spec.fields.map((fs) => (
            <Fragment key={kind + fs.key}>
              <FieldInput spec={fs} value={fv(fs.key)} onChange={(v) => setField(fs.key, v)} />
              {kind === 'card' && fs.key === 'number' && fv('number') && (
                <p className={`mt-1.5 px-1 text-body-sm ${luhnOk(fv('number')) ? 'text-on-surface-variant' : 'text-error'}`}>{luhnOk(fv('number')) ? (cardBrand(fv('number')) || 'Numero valido') : 'Il numero sembra sbagliato: ricontrollalo (puoi salvarlo comunque).'}</p>
              )}
            </Fragment>
          ))}
          {kind === 'wifi' && fv('security') !== 'nopass' && (
            <>
              <div className="mt-3">{pwEditor}</div>
            </>
          )}
          {kind === 'wifi' && (
            <CheckRow className="mt-4" checked={fv('hidden') === '1'} onChange={(v) => setField('hidden', v ? '1' : '')} label="Rete nascosta" hint="Non compare nell’elenco delle reti." />
          )}
          {isLogin && (
            <>
              {pwEditor}

              <TextField id="ew" label="Sito web" wrapClassName="mt-3" value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" autoCorrect="off" />
            </>
          )}

          {isLogin && (
            <>
              <p className="label">Promemoria di cambio</p>
              <Segmented<string> label="Promemoria di cambio" value={String(ROTATE_OPTIONS.some((o) => o.days === (f.rotateDays ?? 0)) ? (f.rotateDays ?? 0) : 0)} onChange={(v) => set('rotateDays', Number(v) || undefined)} options={ROTATE_OPTIONS.map((o) => ({ id: String(o.days), label: o.label }))} />
              <p className="hint">{f.rotateDays ? `Ti avvisa quando la password ha ${ROTATE_OPTIONS.find((o) => o.days === f.rotateDays)?.label ?? `${f.rotateDays} giorni`}: il conto riparte ogni volta che la cambi.` : 'Facoltativo: un avviso nella Cassaforte quando è ora di cambiarla.'}</p>
            </>
          )}

          <TextArea id="en" label={kind === 'note' ? 'Testo della nota' : 'Note sicure'} wrapClassName="mt-5" rows={kind === 'note' ? 6 : 3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder={kind === 'note' ? 'Scrivi qui: è cifrata come le password.' : kind === 'login' ? 'PIN, domande di sicurezza, codici di recupero 2FA…' : 'Altri dettagli…'} />

          <CheckRow className="mt-5" checked={!!f.expired} onChange={(v) => set('expired', v)} label={isLogin ? 'Account scaduto' : 'Non più in uso'} hint="Resta salvata in fondo all’elenco, nella sezione «Scaduti e non più in uso»." />
        </form>
      ) : (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="badge bg-tertiary-container text-on-tertiary-container">{scope === 'common' ? 'Comune' : scope === 'shared' ? 'Con alcuni' : 'Personale'}</span>
            <PeopleTags people={sharedWith} max={8} />
            {!isLogin && <span className="badge bg-surface-container-highest text-on-surface-variant">{spec.label}</span>}
            {f.expired && <span className="badge bg-error-container text-on-error-container">{isLogin ? 'Scaduto' : 'Non più in uso'}</span>}
            {exp && exp !== 'ok' && <ExpiryBadge state={exp} />}
            <span className="badge bg-surface-container-highest text-on-surface-variant">{cats.find((c) => c.id === f.categoryId)?.name ?? 'Generale'}</span>
            {scope !== 'personal' && authorName && <span className="pl-1 text-body-sm text-on-surface-variant">di {authorName}</span>}
          </div>
          <div className="rows empty:hidden">
          {isLogin && <Row label="Username o email" value={f.username} onCopy={() => void copy('Username', f.username)} />}
          {spec.fields.map((fs) => <FieldView key={fs.key} kind={kind} spec={fs} value={fv(fs.key)} shown={!!shown[fs.key]} onToggle={() => setShown((x) => ({ ...x, [fs.key]: !x[fs.key] }))} onCopy={(v) => void copy(fs.label, v)} expiry={exp} />)}
          {(isLogin || (kind === 'wifi' && fv('security') !== 'nopass' && f.password)) && (
            <div>
              <DetailRow label={kind === 'wifi' ? 'Password della rete' : 'Password'} actions={<>
                <button className="icon-btn" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Nascondi password' : 'Mostra password'}>{showPw ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                <button className="icon-btn icon-btn-tonal" onClick={() => void copy('Password', f.password)} aria-label="Copia password"><Copy size={20} /></button>
              </>}><span className="font-mono" data-testid="pw-value">{showPw ? f.password : '•'.repeat(Math.min(f.password.length || 8, 20))}</span></DetailRow>
              {(showPw || (!!f.password && !f.expired)) && <div className="px-4 pb-3">
                {showPw && <div className="-mx-1"><StrengthBar password={f.password} /></div>}
                {!!f.password && !f.expired && (
                  <div className="mt-2 flex flex-wrap items-center gap-1" data-testid="entry-health">
                    {health?.issues.map((k) => <span key={k} className={`badge ${k === 'breached' || k === 'weak' ? 'bg-error-container text-on-error-container' : 'bg-warning-container text-on-warning-container'}`}><AlertTriangle size={14} />{k === 'reused' ? (health.reusedWith === 1 ? 'Uguale a un’altra voce' : `Uguale ad altre ${health.reusedWith} voci`) : k === 'breached' ? `In ${pwned?.toLocaleString('it-IT')} violazioni` : ISSUE_LABEL[k]}</span>)}
                    {pwned === 0 && <span className="badge bg-success-container text-on-success-container">Mai vista in violazioni</span>}
                    {pwned === undefined && <button className="chip chip-assist" onClick={() => void checkOne()} disabled={pwnBusy}>{pwnBusy ? <LoadingIndicator size={20} /> : <Search size={18} />}Controlla violazioni</button>}
                  </div>
                )}
              </div>}
            </div>
          )}
          {safeUrl(f.url) && (
            <a href={safeUrl(f.url)!} target="_blank" rel="noopener noreferrer" className="state block">
              <DetailRow label="Sito web" actions={<span className="p-2 text-on-surface-variant"><ExternalLink /></span>}><span className="text-primary">{f.url}</span></DetailRow>
            </a>
          )}
          {kind === 'wifi' && fv('hidden') === '1' && <DetailRow label="Visibilità della rete">Nascosta</DetailRow>}
          {f.notes && <DetailRow label={kind === 'note' ? 'Nota' : 'Note sicure'}><span className="whitespace-pre-wrap">{f.notes}</span></DetailRow>}
          </div>
          {isLogin && found && !f.expired && !!f.password && (
            <p className={`flex items-center gap-2 px-1 text-body-sm ${reminder?.due || reminder?.soon ? 'font-medium text-warning' : 'text-on-surface-variant'}`} data-testid="entry-reminder">
              {reminder && <BellRing size={18} />}
              {reminder ? `${reminderText(reminder)} · promemoria ogni ${ROTATE_OPTIONS.find((o) => o.days === found.entry.rotateDays)?.label ?? `${found.entry.rotateDays} giorni`}` : 'Nessun promemoria di cambio'}
              {` · password di ${ageDays(found.entry) < 1 ? 'oggi' : `${ageDays(found.entry)} ${ageDays(found.entry) === 1 ? 'giorno' : 'giorni'} fa`}`}
            </p>
          )}
          {kind === 'wifi' && fv('ssid') && (
            qr
              ? <><WifiQr ssid={fv('ssid')} password={f.password} security={fv('security') || 'WPA'} hidden={fv('hidden') === '1'} /><button className="btn btn-tonal w-full" onClick={() => setQr(false)}><X size={18} />Nascondi QR</button></>
              : <button className="btn btn-tonal w-full" onClick={() => setQr(true)}><QrCode size={18} />Mostra QR per condividere la rete</button>
          )}
          {found && <p className="px-1 text-body-sm text-on-surface-variant">Aggiornata il {new Date(found.entry.updatedAt).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
          {found && (
            <EntryHistory entry={found.entry} canEdit={canEdit} onCopy={(pw) => void copy('Password', pw)} onRestore={(v) => {
              updateEntry(found.loc, found.entry.id, { ...toInput(found.entry), title: v.title, username: v.username, password: v.password, url: v.url, notes: v.notes, fields: { ...v.fields } })
              showToast('Versione ripristinata')
            }} />
          )}
          {canEdit && found && (
            <button className="btn btn-tonal w-full" onClick={toggleExpired}>{found.entry.expired ? <><ArchiveRestore size={18} />{isLogin ? 'Riattiva account' : 'Rimetti in uso'}</> : <><Archive size={18} />{isLogin ? 'Segna come scaduto' : 'Segna come non più in uso'}</>}</button>
          )}
          {canEdit ? (
            <div className="flex gap-2 pt-1">
              <ConfirmButton label="Elimina" icon={<Trash2 size={18} />} className="flex-1" onConfirm={() => { if (found) { deleteEntry(found.loc, found.entry.id); showToast('Voce eliminata'); close() } }} />
              <button className="btn btn-filled flex-[2]" onClick={() => setEditing(true)}><Pencil size={18} />Modifica</button>
            </div>
          ) : <p className="notice bg-surface-container-highest text-on-surface-variant">Solo chi l’ha creata ({authorName ?? 'un altro familiare'}) o il Capofamiglia può modificare questa voce {scope === 'shared' ? 'condivisa' : 'comune'}.</p>}
        </div>
      )}
    </Sheet>
  )
}

/** Riga di consultazione: etichetta piccola, valore grande e azioni a destra. */
function DetailRow({ label, actions, children }: { label: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-1 py-2 pl-4 pr-2">
      <div className="min-w-0 flex-1">
        <p className="text-body-sm text-on-surface-variant">{label}</p>
        <p className="break-words text-body-lg [overflow-wrap:anywhere]">{children}</p>
      </div>
      {actions}
    </div>
  )
}

function Row({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  if (!value) return null
  return <DetailRow label={label} actions={<button className="icon-btn icon-btn-tonal" onClick={onCopy} aria-label={`Copia ${label}`}><Copy size={20} /></button>}>{value}</DetailRow>
}

/** Un campo di un tipo di voce, in modifica. */
function FieldInput({ spec, value, onChange }: { spec: FieldSpec; value: string; onChange: (v: string) => void }) {
  const id = `ef-${spec.key}`
  if (spec.options) {
    const cur = value || spec.options[0].id
    return (
      <>
        <p className="label">{spec.label}</p>
        {spec.options.length <= 3
          ? <Segmented<string> label={spec.label} value={cur} onChange={onChange} options={spec.options} />
          : <div className="flex flex-wrap gap-2" role="group" aria-label={spec.label}>{spec.options.map((o) => <Chip key={o.id} on={cur === o.id} onClick={() => onChange(o.id)}>{o.label}</Chip>)}</div>}
      </>
    )
  }
  return (
    <div className="mt-3">
      {spec.secret
        ? <PasswordInput value={spec.key === 'number' && spec.inputMode === 'numeric' ? formatCardNumber(value) : value} onChange={onChange} mono={spec.mono} label={spec.label} placeholder={spec.placeholder} />
        : <TextField id={id} label={spec.label} className={spec.mono ? 'font-mono' : ''} type={spec.date ? 'date' : 'text'} value={value} onChange={(e) => onChange(e.target.value)}
          onBlur={spec.key === 'expiry' ? () => onChange(normExpiry(value)) : undefined}
          placeholder={spec.placeholder} inputMode={spec.inputMode} autoCapitalize={spec.key === 'holder' || spec.key === 'issuer' || spec.key === 'authority' ? 'words' : 'none'} autoCorrect="off" autoComplete="off" />}
    </div>
  )
}

/** Un campo di un tipo di voce, in consultazione: i segreti restano nascosti finché non tocchi l'occhio. */
function FieldView({ kind, spec, value, shown, onToggle, onCopy, expiry }: { kind: EntryKind; spec: FieldSpec; value: string; shown: boolean; onToggle: () => void; onCopy: (v: string) => void; expiry: ReturnType<typeof expiryState> }) {
  if (!value) return null
  if (spec.options) {
    const label = spec.options.find((o) => o.id === value)?.label ?? value
    return <DetailRow label={spec.label}>{label}</DetailRow>
  }
  const isCard = kind === 'card' && spec.key === 'number'
  const text = spec.date ? fmtDate(value) : isCard ? formatCardNumber(value) : value
  const copyValue = isCard ? value.replace(/\D/g, '') : value
  const isExpiry = spec.key === 'expiry' || spec.key === 'expires'
  return (
    <DetailRow label={spec.label} actions={<>
      {isExpiry && expiry && expiry !== 'ok' && <ExpiryBadge state={expiry} />}
      {spec.secret && <button className="icon-btn" onClick={onToggle} aria-label={shown ? `Nascondi ${spec.label}` : `Mostra ${spec.label}`}>{shown ? <EyeOff size={20} /> : <Eye size={20} />}</button>}
      {!spec.date && !isExpiry && <button className="icon-btn icon-btn-tonal" onClick={() => onCopy(copyValue)} aria-label={`Copia ${spec.label}`}><Copy size={20} /></button>}
    </>}><span className={spec.mono ? 'font-mono' : ''} data-testid={`field-${spec.key}`}>{spec.secret && !shown ? '•'.repeat(Math.min(text.length || 8, 20)) : text}</span></DetailRow>
  )
}
