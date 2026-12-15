import { AlertTriangle, Archive, ArchiveRestore, BellRing, Check, Copy, ExternalLink, Eye, EyeOff, ImageUp, Loader2, Pencil, QrCode, Search, Sparkles, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { GENERAL_CATEGORY_ID, type Entry, type EntryKind, type Loc, type Scope, type Visibility } from '../types'
import { activeMembers, canEditCommon } from '../services/vaultModel'
import { copyText } from '../lib/clipboard'
import { liveCategories } from '../lib/entries'
import { KINDS, KIND_ORDER, cardBrand, expiryState, fmtDate, formatCardNumber, kindOf, luhnOk, normExpiry, type FieldSpec } from '../lib/kinds'
import { ISSUE_LABEL, ROTATE_OPTIONS, ageDays, reminderOf, reminderText } from '../lib/health'
import { pwnedCount } from '../lib/hibp'
import { putBreaches } from '../lib/breachStore'
import { useHealth } from './useHealth'
import { domainCandidates, findLogos, toLogo, validDomain, type FoundLogo } from '../lib/logo'
import { useVault, type NewEntryInput } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { GeneratorPanel, quickGenerate } from './GeneratorPanel'
import { EntryLogo, ExpiryBadge, PeopleTags } from './EntryBits'
import { EntryHistory } from './EntryHistory'
import { KIND_ICONS, PICK_COLORS, autoColor, iconFor } from './icons'
import { WifiQr } from './WifiQr'
import { Avatar, ConfirmButton, PasswordInput, Segmented, Sheet, StrengthBar } from './ui'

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
  const [logoResults, setLogoResults] = useState<FoundLogo[] | null>(null)
  const [logoSite, setLogoSite] = useState('')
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
    setShowPw(false); setGen(false); setLogoResults(null); setLogoSite(''); setShown({}); setQr(false)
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
  /** cerca su più siti (dall'indirizzo, dai servizi noti e dal titolo con .it, .com…) e fa scegliere tra i loghi trovati */
  const searchLogo = async (site?: string) => {
    const s = site?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
    if (site !== undefined && !(s && validDomain(s))) { showToast('Scrivi un sito valido, per esempio poste.it'); return }
    const ds = s ? [s] : domainCandidates(f.url, f.title)
    if (!ds.length) { showToast('Scrivi il titolo o il sito web per cercare il logo'); return }
    setLogoBusy(true)
    try {
      const found = await findLogos(ds)
      setLogoResults((prev) => (s && prev ? [...found, ...prev.filter((p) => !found.some((x) => x.logo === p.logo))] : found))
      if (!found.length) showToast(s ? `Nessun logo trovato su ${s}` : 'Nessun logo trovato: prova con il sito o caricalo tu')
    } finally { setLogoBusy(false) }
  }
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
      <PasswordInput value={f.password} onChange={(v) => set('password', v)} mono ariaLabel="Password della voce" />
      <div className="mt-2"><StrengthBar password={f.password} /></div>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn-soft flex-1 !text-xs" onClick={() => { set('password', quickGenerate()); setGen(false) }}><Sparkles size={14} />Genera</button>
        <button type="button" className="btn-soft flex-1 !text-xs" onClick={() => setGen((g) => !g)}>{gen ? 'Chiudi opzioni' : 'Opzioni generatore'}</button>
      </div>
      {gen && <div className="mt-3 rounded-2xl border border-line bg-bg/60 p-3"><GeneratorPanel useLabel="Inserisci" onUse={(pw) => { set('password', pw); setGen(false) }} /></div>}
    </>
  )

  return (
    <Sheet open={open} onClose={close} title={!found ? `Nuova voce · ${spec.label}` : editing ? 'Modifica voce' : f.title}>
      {editing ? (
        <form onSubmit={(e) => { e.preventDefault(); save() }}>
          {!found && (
            <>
              <label className="label !mt-1">Tipo</label>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Tipo di voce" data-testid="kind-picker">
                {KIND_ORDER.map((k) => { const I = KIND_ICONS[KINDS[k].icon]; return <button key={k} type="button" className={`chip ${kind === k ? 'chip-on' : ''}`} aria-pressed={kind === k} onClick={() => set('kind', k)}><I size={14} />{KINDS[k].label}</button> })}
              </div>
            </>
          )}
          <label className="label">Visibilità</label>
          <Segmented<Scope> value={scope} onChange={setScope} options={[{ id: 'personal', label: 'Personale' }, { id: 'shared', label: 'Con alcuni' }, { id: 'common', label: 'Comune' }]} />
          <p className="mt-1.5 px-1 text-xs text-muted">{scope === 'personal' ? 'Solo tu puoi leggerla (cifrata con la tua password personale).' : scope === 'shared' ? 'La vedono solo i familiari che scegli qui sotto, oltre a te (cifrata con una chiave che hanno solo loro).' : 'La vedono e la usano tutti i familiari (cifrata con la Password di Famiglia).'}</p>
          {scope === 'shared' && (
            others.length === 0
              ? <p className="mt-2 rounded-xl bg-line/50 p-3 text-xs text-muted">Non ci sono altri familiari: invitali da Impostazioni → Famiglia.</p>
              : (
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Condividi con" data-testid="share-with">
                  {others.map((m) => {
                    const on = picked.includes(m.id)
                    const ready = !!m.pub || on
                    return (
                      <button key={m.id} type="button" className={`chip ${on ? 'chip-on' : ''}`} aria-pressed={on} disabled={!ready} onClick={() => toggle(m.id)} title={ready ? undefined : 'Deve prima aprire l’app aggiornata'}>
                        <Avatar member={m} size={18} />{m.name}{on && <Check size={14} />}
                        {!ready && <span className="text-[11px] font-normal">· non ancora entrato</span>}
                      </button>
                    )
                  })}
                </div>
              )
          )}
          {scope === 'shared' && others.some((m) => !m.pub) && <p className="mt-1.5 px-1 text-xs text-muted">Chi non è ancora entrato con l’app aggiornata si potrà scegliere dopo il suo prossimo accesso.</p>}

          <label className="label" htmlFor="et">{isLogin ? 'Titolo / Servizio' : 'Titolo'}</label>
          <div className="flex items-center gap-3">
            <EntryLogo title="" logo={f.logo} color={color} Icon={Cat} />
            <input id="et" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={spec.placeholder} autoFocus={!found} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(isLogin || kind === 'card') && <button type="button" className="chip !text-xs" onClick={() => void searchLogo()} disabled={logoBusy || (!f.title.trim() && !f.url.trim())}>{logoBusy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}Cerca logo</button>}
            <button type="button" className="chip !text-xs" onClick={() => fileInput.current?.click()}><ImageUp size={14} />Carica logo</button>
            {f.logo && <button type="button" className="chip !text-xs" onClick={() => set('logo', undefined)}><X size={14} />Togli logo</button>}
            <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="File del logo" data-testid="logo-file" onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          {logoResults && (
            <div className="mt-2 rounded-2xl border border-line bg-bg/60 p-3" data-testid="logo-results">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">{logoResults.length ? 'Tocca il logo giusto' : 'Nessun logo trovato'}</p>
                <button type="button" className="p-1 text-muted" onClick={() => setLogoResults(null)} aria-label="Chiudi i loghi trovati"><X size={16} /></button>
              </div>
              {logoResults.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {logoResults.map((r) => (
                    <button key={r.domain} type="button" onClick={() => { set('logo', r.logo); setLogoResults(null) }} aria-label={`Usa il logo di ${r.domain}`} className={`flex w-[72px] flex-col items-center gap-1 rounded-xl p-1.5 active:scale-95 ${f.logo === r.logo ? 'bg-brand/10 ring-2 ring-brand' : ''}`}>
                      <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white"><img src={r.logo} alt="" className="h-[78%] w-[78%] object-contain" /></span>
                      <span className="w-full truncate text-center text-[10px] text-muted">{r.domain}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-2 flex gap-2">
                <input className="input !py-2 !text-sm" value={logoSite} onChange={(e) => setLogoSite(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void searchLogo(logoSite) } }} placeholder="Altro sito, es. poste.it" aria-label="Sito in cui cercare il logo" inputMode="url" autoCapitalize="none" autoCorrect="off" />
                <button type="button" className="btn-soft !px-3 !text-xs" onClick={() => void searchLogo(logoSite)} disabled={logoBusy || !logoSite.trim()}>Cerca</button>
              </div>
            </div>
          )}
          {!f.logo && !logoResults && isLogin && <p className="mt-1.5 px-1 text-xs text-muted">«Cerca logo» prova il sito web e il titolo con più domini (.it, .com…) e ti fa scegliere il logo giusto; senza logo si usa l’iniziale sul colore che scegli.</p>}
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Colore">
            {PICK_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Colore ${c}`} aria-pressed={color === c} onClick={() => set('color', c)} className={`h-7 w-7 rounded-full transition active:scale-90 ${color === c ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} />
            ))}
          </div>

          <label className="label">Categoria</label>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {cats.map((c) => { const I = iconFor(c.icon); return <button key={c.id} type="button" className={`chip ${f.categoryId === c.id ? 'chip-on' : ''}`} onClick={() => set('categoryId', c.id)}><I size={14} />{c.name}</button> })}
          </div>

          {isLogin && (
            <>
              <label className="label" htmlFor="eu">Username / Email</label>
              <input id="eu" className="input" value={f.username} onChange={(e) => set('username', e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" />
            </>
          )}
          {spec.fields.map((fs) => (
            <Fragment key={kind + fs.key}>
              <FieldInput spec={fs} value={fv(fs.key)} onChange={(v) => setField(fs.key, v)} />
              {kind === 'card' && fs.key === 'number' && fv('number') && (
                <p className={`mt-1.5 px-1 text-xs ${luhnOk(fv('number')) ? 'text-muted' : 'text-exp'}`}>{luhnOk(fv('number')) ? (cardBrand(fv('number')) || 'Numero valido') : 'Il numero sembra sbagliato: ricontrollalo (puoi salvarlo comunque).'}</p>
              )}
            </Fragment>
          ))}
          {kind === 'wifi' && fv('security') !== 'nopass' && (
            <>
              <label className="label">Password della rete</label>
              {pwEditor}
            </>
          )}
          {kind === 'wifi' && (
            <label className="mt-3 flex cursor-pointer items-center gap-3 px-1 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={fv('hidden') === '1'} onChange={(e) => setField('hidden', e.target.checked ? '1' : '')} />
              Rete nascosta (non compare nell’elenco delle reti)
            </label>
          )}
          {isLogin && (
            <>
              <label className="label">Password</label>
              {pwEditor}

              <label className="label" htmlFor="ew">Sito web</label>
              <input id="ew" className="input" value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" autoCorrect="off" />
            </>
          )}

          {isLogin && (
            <>
              <label className="label">Promemoria di cambio</label>
              <Segmented<string> value={String(ROTATE_OPTIONS.some((o) => o.days === (f.rotateDays ?? 0)) ? (f.rotateDays ?? 0) : 0)} onChange={(v) => set('rotateDays', Number(v) || undefined)} options={ROTATE_OPTIONS.map((o) => ({ id: String(o.days), label: o.label }))} />
              <p className="mt-1.5 px-1 text-xs text-muted">{f.rotateDays ? `Ti avvisa quando la password ha ${ROTATE_OPTIONS.find((o) => o.days === f.rotateDays)?.label ?? `${f.rotateDays} giorni`}: il conto riparte ogni volta che la cambi.` : 'Facoltativo: un avviso nella Cassaforte quando è ora di cambiarla.'}</p>
            </>
          )}

          <label className="label" htmlFor="en">{kind === 'note' ? 'Testo della nota' : 'Note sicure'}</label>
          <textarea id="en" className={`input ${kind === 'note' ? 'min-h-40' : 'min-h-24'}`} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder={kind === 'note' ? 'Scrivi qui: è cifrata come le password.' : kind === 'login' ? 'PIN, domande di sicurezza, codici di recupero 2FA…' : 'Altri dettagli…'} />

          <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-bg/60 px-3.5 py-3">
            <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={!!f.expired} onChange={(e) => set('expired', e.target.checked)} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{isLogin ? 'Account scaduto' : 'Non più in uso'}</span><span className="block text-xs text-muted">Non la usi più: resta salvata in fondo all’elenco, nella sezione «Scaduti e non più in uso».</span></span>
          </label>

          <div className="mt-5 flex gap-2">
            {found && <button type="button" className="btn-soft flex-1" onClick={() => setEditing(false)}>Annulla</button>}
            <button type="submit" className="btn-primary flex-[2] !py-3" disabled={!valid}>Salva</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand">{scope === 'common' ? 'Comune' : scope === 'shared' ? 'Con alcuni' : 'Personale'}</span>
            <PeopleTags people={sharedWith} max={8} />
            {!isLogin && <span className="rounded-full bg-line/70 px-2 py-0.5 font-semibold text-muted">{spec.label}</span>}
            {f.expired && <span className="rounded-full bg-exp/10 px-2 py-0.5 font-semibold text-exp">{isLogin ? 'Scaduto' : 'Non più in uso'}</span>}
            {exp && exp !== 'ok' && <ExpiryBadge state={exp} />}
            <span className="rounded-full bg-line/70 px-2 py-0.5 font-semibold text-muted">{cats.find((c) => c.id === f.categoryId)?.name ?? 'Generale'}</span>
            {scope !== 'personal' && authorName && <span className="text-muted">di {authorName}</span>}
          </div>
          {isLogin && <Row label="Username / Email" value={f.username} onCopy={() => void copy('Username', f.username)} />}
          {spec.fields.map((fs) => <FieldView key={fs.key} kind={kind} spec={fs} value={fv(fs.key)} shown={!!shown[fs.key]} onToggle={() => setShown((x) => ({ ...x, [fs.key]: !x[fs.key] }))} onCopy={(v) => void copy(fs.label, v)} expiry={exp} />)}
          {kind === 'wifi' && fv('hidden') === '1' && <p className="px-1 text-xs text-muted">Rete nascosta</p>}
          {(isLogin || (kind === 'wifi' && fv('security') !== 'nopass' && f.password)) && (
            <>
              <div>
                <p className="label !mt-0">{kind === 'wifi' ? 'Password della rete' : 'Password'}</p>
                <div className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5 py-2.5">
                  <span className="min-w-0 flex-1 break-all font-mono text-[15px]" data-testid="pw-value">{showPw ? f.password : '•'.repeat(Math.min(f.password.length || 8, 20))}</span>
                  <button className="p-1.5 text-muted active:scale-90" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Nascondi password' : 'Mostra password'}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                  <button className="p-1.5 text-brand active:scale-90" onClick={() => void copy('Password', f.password)} aria-label="Copia password"><Copy size={18} /></button>
                </div>
                {showPw && <div className="mt-2"><StrengthBar password={f.password} /></div>}
                {!!f.password && !f.expired && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="entry-health">
                    {health?.issues.map((k) => <span key={k} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${k === 'breached' || k === 'weak' ? 'bg-exp/10 text-exp' : 'bg-warn/15 text-warn'}`}><AlertTriangle size={11} />{k === 'reused' ? (health.reusedWith === 1 ? 'Uguale a un’altra voce' : `Uguale ad altre ${health.reusedWith} voci`) : k === 'breached' ? `In ${pwned?.toLocaleString('it-IT')} violazioni` : ISSUE_LABEL[k]}</span>)}
                    {pwned === 0 && <span className="rounded-full bg-inc/10 px-2 py-0.5 text-[11px] font-semibold text-inc">Mai vista in violazioni</span>}
                    {pwned === undefined && <button className="chip !py-0.5 !text-[11px]" onClick={() => void checkOne()} disabled={pwnBusy}>{pwnBusy ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}Controlla violazioni</button>}
                  </div>
                )}
              </div>
            </>
          )}
          {isLogin && found && !f.expired && !!f.password && (
            <p className={`flex items-center gap-1.5 px-1 text-xs ${reminder?.due || reminder?.soon ? 'font-semibold text-warn' : 'text-muted'}`} data-testid="entry-reminder">
              {reminder && <BellRing size={13} />}
              {reminder ? `${reminderText(reminder)} · promemoria ogni ${ROTATE_OPTIONS.find((o) => o.days === found.entry.rotateDays)?.label ?? `${found.entry.rotateDays} giorni`}` : 'Nessun promemoria di cambio'}
              {` · password di ${ageDays(found.entry) < 1 ? 'oggi' : `${ageDays(found.entry)} ${ageDays(found.entry) === 1 ? 'giorno' : 'giorni'} fa`}`}
            </p>
          )}
          {kind === 'wifi' && fv('ssid') && (
            qr
              ? <><WifiQr ssid={fv('ssid')} password={f.password} security={fv('security') || 'WPA'} hidden={fv('hidden') === '1'} /><button className="btn-soft w-full" onClick={() => setQr(false)}><X size={16} />Nascondi QR</button></>
              : <button className="btn-soft w-full" onClick={() => setQr(true)}><QrCode size={16} />Mostra QR per condividere la rete</button>
          )}
          {safeUrl(f.url) && (
            <div>
              <p className="label !mt-0">Sito web</p>
              <a href={safeUrl(f.url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5 py-2.5 text-[15px] font-semibold text-brand"><span className="min-w-0 flex-1 truncate">{f.url}</span><ExternalLink size={16} /></a>
            </div>
          )}
          {f.notes && <div><p className="label !mt-0">{kind === 'note' ? 'Nota' : 'Note sicure'}</p><p className="whitespace-pre-wrap rounded-2xl border border-line bg-bg px-3.5 py-2.5 text-sm">{f.notes}</p></div>}
          {found && <p className="px-1 text-xs text-muted">Aggiornata il {new Date(found.entry.updatedAt).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
          {found && (
            <EntryHistory entry={found.entry} canEdit={canEdit} onCopy={(pw) => void copy('Password', pw)} onRestore={(v) => {
              updateEntry(found.loc, found.entry.id, { ...toInput(found.entry), title: v.title, username: v.username, password: v.password, url: v.url, notes: v.notes, fields: { ...v.fields } })
              showToast('Versione ripristinata')
            }} />
          )}
          {canEdit && found && (
            <button className="btn-soft w-full" onClick={toggleExpired}>{found.entry.expired ? <><ArchiveRestore size={16} />{isLogin ? 'Riattiva account' : 'Rimetti in uso'}</> : <><Archive size={16} />{isLogin ? 'Segna come scaduto' : 'Segna come non più in uso'}</>}</button>
          )}
          {canEdit ? (
            <div className="flex gap-2 pt-2">
              <ConfirmButton label="Elimina" icon={<Trash2 size={16} />} className="flex-1" onConfirm={() => { if (found) { deleteEntry(found.loc, found.entry.id); showToast('Voce eliminata'); close() } }} />
              <button className="btn-primary flex-[2]" onClick={() => setEditing(true)}><Pencil size={16} />Modifica</button>
            </div>
          ) : <p className="rounded-xl bg-line/50 p-3 text-xs text-muted">Solo chi l’ha creata ({authorName ?? 'un altro familiare'}) o il Capofamiglia può modificare questa voce {scope === 'shared' ? 'condivisa' : 'comune'}.</p>}
        </div>
      )}
    </Sheet>
  )
}

function Row({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  if (!value) return null
  return (
    <div>
      <p className="label !mt-0">{label}</p>
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5 py-2.5">
        <span className="min-w-0 flex-1 break-all text-[15px]">{value}</span>
        <button className="p-1.5 text-brand active:scale-90" onClick={onCopy} aria-label={`Copia ${label}`}><Copy size={18} /></button>
      </div>
    </div>
  )
}

/** Un campo di un tipo di voce, in modifica. */
function FieldInput({ spec, value, onChange }: { spec: FieldSpec; value: string; onChange: (v: string) => void }) {
  const id = `ef-${spec.key}`
  if (spec.options) {
    const cur = value || spec.options[0].id
    return (
      <>
        <label className="label">{spec.label}</label>
        {spec.options.length <= 3
          ? <Segmented<string> value={cur} onChange={onChange} options={spec.options} />
          : <div className="flex flex-wrap gap-2" role="group" aria-label={spec.label}>{spec.options.map((o) => <button key={o.id} type="button" className={`chip ${cur === o.id ? 'chip-on' : ''}`} aria-pressed={cur === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>}
      </>
    )
  }
  return (
    <>
      <label className="label" htmlFor={id}>{spec.label}</label>
      {spec.secret
        ? <PasswordInput value={spec.key === 'number' && spec.inputMode === 'numeric' ? formatCardNumber(value) : value} onChange={onChange} mono={spec.mono} ariaLabel={spec.label} placeholder={spec.placeholder} />
        : <input id={id} className={`input ${spec.mono ? 'font-mono' : ''}`} type={spec.date ? 'date' : 'text'} value={value} onChange={(e) => onChange(e.target.value)}
          onBlur={spec.key === 'expiry' ? () => onChange(normExpiry(value)) : undefined}
          placeholder={spec.placeholder} inputMode={spec.inputMode} autoCapitalize={spec.key === 'holder' || spec.key === 'issuer' || spec.key === 'authority' ? 'words' : 'none'} autoCorrect="off" autoComplete="off" />}
    </>
  )
}

/** Un campo di un tipo di voce, in consultazione: i segreti restano nascosti finché non tocchi l'occhio. */
function FieldView({ kind, spec, value, shown, onToggle, onCopy, expiry }: { kind: EntryKind; spec: FieldSpec; value: string; shown: boolean; onToggle: () => void; onCopy: (v: string) => void; expiry: ReturnType<typeof expiryState> }) {
  if (!value) return null
  if (spec.options) {
    const label = spec.options.find((o) => o.id === value)?.label ?? value
    return <div><p className="label !mt-0">{spec.label}</p><p className="rounded-2xl border border-line bg-bg px-3.5 py-2.5 text-[15px]">{label}</p></div>
  }
  const isCard = kind === 'card' && spec.key === 'number'
  const text = spec.date ? fmtDate(value) : isCard ? formatCardNumber(value) : value
  const copyValue = isCard ? value.replace(/\D/g, '') : value
  const isExpiry = spec.key === 'expiry' || spec.key === 'expires'
  return (
    <div>
      <p className="label !mt-0">{spec.label}</p>
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5 py-2.5">
        <span className={`min-w-0 flex-1 break-all text-[15px] ${spec.mono ? 'font-mono' : ''}`} data-testid={`field-${spec.key}`}>{spec.secret && !shown ? '•'.repeat(Math.min(text.length || 8, 20)) : text}</span>
        {isExpiry && expiry && expiry !== 'ok' && <ExpiryBadge state={expiry} small />}
        {spec.secret && <button className="p-1.5 text-muted active:scale-90" onClick={onToggle} aria-label={shown ? `Nascondi ${spec.label}` : `Mostra ${spec.label}`}>{shown ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
        {!spec.date && !isExpiry && <button className="p-1.5 text-brand active:scale-90" onClick={() => onCopy(copyValue)} aria-label={`Copia ${spec.label}`}><Copy size={18} /></button>}
      </div>
    </div>
  )
}
