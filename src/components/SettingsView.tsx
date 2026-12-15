import { useEffect, useState } from 'react'
import { ChevronRight, Fingerprint, ScanFace, Cloud, CloudOff, Database, Download, FileUp, KeyRound, Loader2, Lock, LogOut, Palette, RefreshCw, ShieldCheck, UserRound, Users } from 'lucide-react'
import { activeMembers, verifyPersonalSecret } from '../services/vaultModel'
import { bioAvailable, bioName, clearBio, enableBio, getBio } from '../lib/biometric'
import { detectPlatform } from '../lib/platform'
import { MIN_BACKUP_PW, backupFileName } from '../lib/backup'
import { THEME_NAME, getTheme } from '../lib/theme'
import { useVault } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { AppearanceCard } from './AppearanceCard'
import { AppInfo } from './AppInfo'
import { FamilyCard } from './FamilyCard'
import { MIN_FAMILY, MIN_PERSONAL } from './Gate'
import { LockButton, SyncPill } from './Chrome'
import { MascotPeek } from './Mascots'
import { Accordion, ConfirmButton, PageHeader, PasswordInput, StrengthBar, Toggle } from './ui'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const OPEN_KEY = 'pwduo:settingsOpen'
type Section = 'look' | 'family' | 'sync' | 'security' | 'data' | 'about'
const loadOpen = (): Partial<Record<Section, boolean>> => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') } catch { return {} } }

/** Cambio di una password (famiglia o personale) con doppia digitazione. */
function ChangePassword({ label, min, onSave, hint }: { label: string; min: number; hint: string; onSave: (pw: string) => Promise<void> }) {
  const [a, setA] = useState(''); const [b, setB] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ok, setOk] = useState(false)
  const bad = a.length < min ? `Almeno ${min} caratteri.` : a !== b ? 'Le due password non coincidono.' : ''
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault(); if (bad || busy) return
      setBusy(true); setErr(''); setOk(false)
      try { await onSave(a); setA(''); setB(''); setOk(true) } catch (x) { setErr(msg(x)) } finally { setBusy(false) }
    }}>
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-xs text-muted">{hint}</p>
      <PasswordInput value={a} onChange={setA} autoComplete="new-password" placeholder="Nuova password" ariaLabel={`Nuova ${label}`} />
      <StrengthBar password={a} />
      <PasswordInput value={b} onChange={setB} autoComplete="new-password" placeholder="Ripetila" ariaLabel={`Ripeti ${label}`} />
      {err && <p role="alert" className="rounded-xl bg-exp/10 p-2 text-xs text-exp">{err}</p>}
      {ok && <p className="rounded-xl bg-inc/10 p-2 text-xs text-inc">Password cambiata.</p>}
      <button type="submit" className="btn-soft w-full" disabled={busy || !!bad}>{busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}Cambia</button>
    </form>
  )
}

/** Sblocco con impronta o Face ID: si attiva reinserendo la password personale, che viene salvata cifrata solo su questo dispositivo. */
function BiometricSetting() {
  const { file, meta } = useVault()
  const { showToast } = useUi()
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints)
  const name = bioName(platform)
  const Icon = platform === 'ios' ? ScanFace : Fingerprint
  const me = file?.members.find((m) => m.id === meta.memberId)
  const [on, setOn] = useState(() => !!(file && getBio(file.vaultId, meta.memberId)))
  const [available, setAvailable] = useState<boolean | null>(null)
  const [form, setForm] = useState(false)
  const [per, setPer] = useState('')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  useEffect(() => { void bioAvailable().then(setAvailable) }, [])
  const reset = () => { setForm(false); setPer(''); setVerified(false); setErr('') }

  const flip = (v: boolean) => {
    if (!v) { clearBio(); setOn(false); reset(); showToast(`Sblocco con ${name} disattivato`); return }
    setForm(true); setErr('')
  }
  // 1° passo: controlla la password (richiede qualche istante)
  const verify = async () => {
    if (!file) return
    setBusy(true); setErr('')
    try { if (await verifyPersonalSecret(file, meta.memberId, per)) setVerified(true); else setErr('Password personale errata.') }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  // 2° passo: tocco dedicato, così iPhone accetta di chiedere Face ID
  const activate = async () => {
    if (!file) return
    setBusy(true); setErr('')
    try {
      await enableBio({ vaultId: file.vaultId, memberId: meta.memberId, userName: `${me?.name ?? 'Io'} · ${file.houseName}`, secrets: { personal: per } })
      setOn(true); reset(); showToast(`Sblocco con ${name} attivo`)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-2" data-testid="bio-setting">
      <Toggle checked={on || form} onChange={flip} label={`Sblocca con ${name}`}
        hint={available === false && !on ? 'Non disponibile su questo browser: serve iOS 18 o più recente (Safari) oppure Android con Chrome.' : 'La password personale resta la via di riserva. Se la cambi, lo sblocco si disattiva e va riattivato.'} />
      {form && !on && (
        <form className="space-y-2 rounded-2xl bg-bg p-3" onSubmit={(e) => { e.preventDefault(); if (!busy && per && !verified) void verify() }}>
          <p className="text-xs text-muted">Inserisci la tua password personale un'ultima volta: viene salvata <b>cifrata solo su questo dispositivo</b> e si apre solo con {name}.</p>
          <PasswordInput value={per} onChange={(v) => { setPer(v); setVerified(false) }} autoComplete="current-password" placeholder="Password personale" ariaLabel="Password personale per lo sblocco biometrico" />
          {err && <p role="alert" className="rounded-xl bg-exp/10 p-2 text-xs text-exp">{err}</p>}
          {verified
            ? <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => void activate()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}Attiva {name}</button>
            : <button type="submit" className="btn-soft w-full" disabled={busy || !per}>{busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}Controlla la password</button>}
          <button type="button" className="btn-ghost w-full !text-xs" onClick={reset}>Annulla</button>
        </form>
      )}
    </div>
  )
}

function saveFile(text: string, name: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** Backup cifrato con una password solo sua: si riapre con «Importa», anche su un'altra cassaforte. */
function EncryptedBackup() {
  const { exportEncrypted } = useVault()
  const { showToast } = useUi()
  const [open, setOpen] = useState(false)
  const [a, setA] = useState(''); const [b, setB] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const bad = a.length < MIN_BACKUP_PW ? `Almeno ${MIN_BACKUP_PW} caratteri.` : a !== b ? 'Le due password non coincidono.' : ''
  if (!open) return <button className="btn-primary w-full" onClick={() => setOpen(true)} data-testid="backup-open"><ShieldCheck size={18} />Backup cifrato</button>
  return (
    <form className="space-y-2 rounded-2xl bg-bg p-3" onSubmit={async (e) => {
      e.preventDefault(); if (bad || busy) return
      setBusy(true); setErr('')
      try { saveFile(await exportEncrypted(a), backupFileName()); showToast('Backup cifrato scaricato'); setA(''); setB(''); setOpen(false) } catch (x) { setErr(msg(x)) } finally { setBusy(false) }
    }}>
      <p className="text-sm font-semibold">Backup cifrato</p>
      <p className="text-xs text-muted">Contiene le password che vedi (comuni, condivise con te e personali) con categorie, loghi e cronologia, cifrate con una password scelta ora. Si riapre da «Importa». Conserva la password a parte: senza, il backup non si apre.</p>
      <PasswordInput value={a} onChange={setA} autoComplete="new-password" placeholder="Password del backup" ariaLabel="Password del backup" />
      <StrengthBar password={a} />
      <PasswordInput value={b} onChange={setB} autoComplete="new-password" placeholder="Ripetila" ariaLabel="Ripeti la password del backup" />
      {err && <p role="alert" className="rounded-xl bg-exp/10 p-2 text-xs text-exp">{err}</p>}
      {a && bad && <p className="px-1 text-xs text-muted">{bad}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-soft flex-1" onClick={() => { setOpen(false); setA(''); setB(''); setErr('') }}>Annulla</button>
        <button type="submit" className="btn-primary flex-[2]" disabled={busy || !!bad}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}Scarica backup</button>
      </div>
    </form>
  )
}

/** Impostazioni a schede, come in Money Duo: ognuna si apre e si chiude (lo stato si ricorda su questo dispositivo). */
export function SettingsView() {
  const app = useVault()
  const { file, meta, isOwner, user, prefs, setPrefs, status, statusMessage } = app
  const { openImport, showToast } = useUi()
  const [open, setOpen] = useState(loadOpen)
  const flip = (k: Section) => setOpen((o) => { const n = { ...o, [k]: !o[k] }; try { localStorage.setItem(OPEN_KEY, JSON.stringify(n)) } catch { /* noop */ } return n })
  const [themeName, setThemeName] = useState(THEME_NAME[getTheme()])
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const guard = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) } }
  const n = file ? activeMembers(file).length : 0
  const drive = meta.mode === 'drive'

  const download = () => {
    saveFile(app.exportBackup(), `family-vault-db-${new Date().toISOString().slice(0, 10)}.enc.json`)
    showToast('Copia del file di famiglia scaricata')
  }

  const syncLabel = !drive ? 'Solo su questo dispositivo' : status === 'idle' ? 'Sincronizzata con Google Drive' : status === 'offline' ? 'Offline' : status === 'auth' ? 'Riconnessione necessaria' : status === 'error' ? 'Errore' : 'Sincronizzazione…'

  return (
    <div>
      <PageHeader title="Impostazioni" subtitle={file?.houseName} right={<><SyncPill /><LockButton /></>} />
      <div className="space-y-3">
        <MascotPeek kind="pair">
          <Accordion title="Aspetto" icon={<Palette size={20} />} open={!!open.look} onToggle={() => flip('look')} summary={themeName}>
            <AppearanceCard onChange={(t) => setThemeName(THEME_NAME[t])} />
          </Accordion>
        </MascotPeek>

        <Accordion title="Famiglia" icon={<Users size={20} />} open={!!open.family} onToggle={() => flip('family')}
          summary={`${file?.houseName ?? ''} · ${n === 1 ? '1 membro' : `${n} membri`}`}>
          <FamilyCard />
        </Accordion>

        <Accordion title="Sincronizzazione e account" icon={<Cloud size={20} />} open={!!open.sync} onToggle={() => flip('sync')}
          summary={`${syncLabel}${user?.email ? ` · ${user.email}` : ''}`}>
          <div className="mb-3 flex items-center gap-3">
            <span className={`rounded-full p-2.5 ${drive && status === 'idle' ? 'bg-inc/15 text-inc' : 'bg-line text-muted'}`}>{!drive || status === 'offline' ? <CloudOff size={20} /> : <Cloud size={20} />}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Sincronizzazione Google Drive</p>
              <p className="truncate text-xs text-muted">{syncLabel}{drive && meta.lastSyncAt ? ` · ${new Date(meta.lastSyncAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
            </div>
          </div>
          {drive ? (
            <>
              {user && <p className="mb-3 flex items-center gap-2 text-sm text-muted"><UserRound size={15} />{user.email}</p>}
              {statusMessage && <p className="mb-3 rounded-xl bg-brand/10 p-3 text-xs text-brand">{statusMessage}</p>}
              <p className="mb-3 text-xs text-muted">Il controllo dei conflitti usa la <i>versione</i> del file su Drive: prima di scrivere si rilegge, si uniscono le modifiche e si riprova.</p>
              {status === 'auth'
                ? <button className="btn-primary w-full" onClick={() => void app.reconnect()}>Riconnetti Google Drive</button>
                : <button className="btn-soft w-full" disabled={status === 'syncing'} onClick={() => void app.syncNow()}><RefreshCw size={18} className={status === 'syncing' ? 'animate-spin' : ''} />Sincronizza ora</button>}
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">Collegandola a Google Drive potrai condividerla con la famiglia: il file caricato resta cifrato.</p>
              <button className="btn-primary w-full" disabled={busy} onClick={() => void guard(app.upgradeToDrive)}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Cloud size={16} />}Collega a Google Drive</button>
            </>
          )}
          {err && <p role="alert" className="mt-3 rounded-xl bg-exp/10 p-3 text-sm text-exp">{err}</p>}
          <div className="mt-3 border-t border-line/70 pt-3">
            <ConfirmButton label="Scollega da questo dispositivo" confirmLabel="Tocca ancora per scollegare" className="w-full !text-xs" icon={<LogOut size={16} />} onConfirm={() => void app.disconnect()} />
            <p className="mt-2 px-1 text-xs text-muted">{drive ? 'Le password restano cifrate su Drive; qui viene rimossa la copia locale.' : 'Attenzione: in modalità solo locale cancella la cassaforte da questo dispositivo. Esporta prima un backup.'}</p>
          </div>
        </Accordion>

        <Accordion title="Sicurezza" icon={<Lock size={20} />} open={!!open.security} onToggle={() => flip('security')} summary={`Blocco dopo ${prefs.autoLockMin} min${prefs.lockOnHide ? ' · e in background' : ''}`}>
          <div className="space-y-4">
            <div>
              <label className="label !mt-0" htmlFor="al">Blocco automatico dopo</label>
              <select id="al" className="input" value={prefs.autoLockMin} onChange={(e) => setPrefs({ autoLockMin: Number(e.target.value) })}>
                {[1, 2, 5, 10, 15].map((m) => <option key={m} value={m}>{m} {m === 1 ? 'minuto' : 'minuti'} di inattività</option>)}
              </select>
            </div>
            <Toggle checked={prefs.lockOnHide} onChange={(v) => setPrefs({ lockOnHide: v })} label="Blocca quando l’app va in background" hint="Dopo 20 secondi, il tempo di incollare una password altrove." />
            <Toggle checked={prefs.clearClipboard} onChange={(v) => setPrefs({ clearClipboard: v })} label="Svuota gli appunti dopo 30 secondi" hint="Se il browser lo consente: con l’app non in primo piano potrebbe non riuscire." />
            <BiometricSetting />
            <button className="btn-soft w-full" onClick={() => void app.lock()}><Lock size={16} />Blocca ora</button>
            <hr className="border-line/60" />
            <ChangePassword label="Password personale" min={MIN_PERSONAL} hint="Cifra le tue password personali. Gli altri dispositivi con cui entri dovranno usare quella nuova." onSave={app.changePersonalPw} />
            {isOwner ? (
              <>
                <hr className="border-line/60" />
                <ChangePassword label="Password di Famiglia" min={MIN_FAMILY} hint="Ricifra le password comuni. Dopo il cambio ogni familiare dovrà inserire la nuova password una volta, al prossimo sblocco: comunicala di persona." onSave={app.changeFamilyPw} />
              </>
            ) : <p className="rounded-xl bg-bg p-3 text-xs text-muted">La Password di Famiglia può cambiarla solo il Capofamiglia.</p>}
          </div>
        </Accordion>

        <a className="card flex w-full items-center gap-3 p-4 text-left" href={import.meta.env.BASE_URL + 'privacy.html'} target="_blank" rel="noopener" data-testid="privacy-link">
          <ShieldCheck className="text-brand" /><span className="flex-1"><span className="block font-bold">Privacy e contatti</span><span className="text-xs text-muted">Dove stanno i tuoi dati e come scriverci</span></span><ChevronRight className="text-muted" />
        </a>

        <Accordion title="Backup e dati" icon={<Database size={20} />} open={!!open.data} onToggle={() => flip('data')} summary="Backup cifrato, importa da Chrome, Bitwarden, KeePass">
          <div className="space-y-2">
            <EncryptedBackup />
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-soft" onClick={() => openImport(true)} data-testid="import-open"><FileUp size={18} />Importa</button>
              <button className="btn-soft !text-xs" onClick={download}><Download size={16} />File di famiglia</button>
            </div>
          </div>
          <p className="mt-3 px-1 text-xs text-muted">«Importa» legge le esportazioni di Chrome, Bitwarden e KeePass (CSV o JSON) e i backup cifrati di Password Duo; le voci già presenti si saltano. «File di famiglia» scarica una copia del file <span className="font-mono">.enc.json</span> com’è su Drive: resta cifrata e si apre solo con le vostre password.</p>
        </Accordion>

        <AppInfo open={!!open.about} onToggle={() => flip('about')} />

        <p className="flex gap-2 px-1 pb-4 text-xs text-muted"><KeyRound size={16} className="shrink-0" />Le password sono cifrate su questo dispositivo prima di partire: su Google Drive, nella copia locale e nel server Cloudflare (se attivo) non c’è mai testo in chiaro. Nessun dato è nel repository del codice.</p>
      </div>
    </div>
  )
}
