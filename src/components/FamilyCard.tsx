import { useState } from 'react'
import { Crown, FolderOpen, Mail, ShieldCheck, UserMinus } from 'lucide-react'
import { LoadingIndicator } from './Loading'
import { activeMembers } from '../services/vaultModel'
import { askConfirm } from '../lib/confirm'
import { useVault, type DriveAccess } from '../store/VaultContext'
import { useUi } from '../store/UiContext'
import { Avatar, TextField } from './ui'
import { SubSection } from './SubSection'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
const SECTIONS = 'pwduo:familySections'

/** Gestione della famiglia: nome, membri (con il nome del loro account Google) (inviti per email / rimozioni) e posizione della cassaforte. */
export function FamilyCard() {
  const app = useVault()
  const { file, meta, isOwner, meId } = app
  const { showToast } = useUi()
  const [house, setHouse] = useState(file?.houseName ?? '')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [info, setInfo] = useState('')
  const [rotate, setRotate] = useState(false)
  const members = file ? activeMembers(file) : []
  const drive = meta.mode === 'drive'
  const guard = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); setInfo(''); try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) } }

  const saveHouse = () => { if (house.trim() && house.trim() !== file?.houseName) void guard(() => app.renameHouse(house)) }

  const invite = () => guard(async () => {
    const mail = email.trim()
    if (members.some((m) => m.email.toLowerCase() === mail.toLowerCase())) throw new Error('Questa persona è già nella famiglia.')
    await app.shareWith(mail)
    setInfo(`Invito inviato a ${mail}. Deve accedere all'app con quell'account Google; la Password di Famiglia dagliela di persona.`)
    showToast(`Invito inviato a ${mail}`)
    setEmail('')
  })

  const remove = (id: string, label: string) => {
    void askConfirm({ title: `Rimuovere ${label}?`, text: 'Perderà l’accesso al file su Drive.', action: 'Rimuovi' }).then((ok) => (ok ? guard(async () => {
      const { warning } = await app.removeFamilyMember(id)
      setRotate(true)
      if (warning) setErr(warning)
    }) : undefined))
  }

  return (
    <div>
      <TextField id="house" label="Nome della famiglia" value={house} readOnly={!isOwner} onChange={(e) => setHouse(e.target.value)} onBlur={saveHouse} onKeyDown={(e) => { if (e.key === 'Enter') saveHouse() }} />

      <p className="label">Membri</p>
      <ul className="mb-2" data-testid="family-members">
        {members.map((m) => {
          // per il Capofamiglia conta il suo ID (l'email nell'elenco la può cambiare chiunque scriva nel file); per gli altri è solo un'etichetta
          const chief = meta.mode === 'local' || isOwner ? m.id === meId : !!m.email && m.email.toLowerCase() === meta.ownerEmail.toLowerCase()
          return (
            <li key={m.id} className="flex min-h-14 items-center gap-4 py-2">
              <Avatar member={m} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-lg">{m.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-md text-on-surface-variant">
                  <span className="truncate">{m.email || 'solo locale'}</span>
                  {chief && <span className="badge bg-warning-container text-on-warning-container"><Crown size={14} />Capofamiglia</span>}
                  {m.id === meId && <span className="badge bg-primary-container text-on-primary-container">Tu</span>}
                  {!m.personal && !chief && <span className="badge bg-surface-container-highest text-on-surface-variant">Invitato</span>}
                </p>
              </div>
              {isOwner && !chief && m.id !== meId && (
                <button className="icon-btn" aria-label={`Rimuovi ${m.name}`} disabled={busy} onClick={() => remove(m.id, m.name)}><UserMinus /></button>
              )}
            </li>
          )
        })}
      </ul>
      {rotate && <p className="mb-2 notice bg-secondary-container text-on-secondary-container">Membro rimosso dal file. Conosceva la Password di Famiglia e potrebbe avere una copia vecchia del file: cambia la Password di Famiglia (Impostazioni → Sicurezza) e comunicala di persona agli altri.</p>}

      {drive && (isOwner ? (
        <SubSection storageKey={SECTIONS} id="invite" testId="family-invite" icon={<Mail size={24} />} title="Invita un membro" summary="Invia un invito per email">
          <TextField label="Email Google della persona" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="none" autoCorrect="off" aria-label="Email del familiare" />
          <button className="btn btn-filled w-full" disabled={busy || !validEmail(email)} onClick={() => void invite()}>{busy ? <LoadingIndicator size={20} /> : <Mail size={18} />}Invia invito</button>
          <p className="text-body-sm text-on-surface-variant">Il nome arriva dal suo <b>account Google</b> e si aggiorna quando entra nell’app. Gli arriva un’email di Drive con il link, che funziona solo con quell’account. La <b>Password di Famiglia</b> dagliela di persona: non viaggia mai con l’invito. Se l’app Google è in modalità <b>Testing</b>, aggiungi la stessa email anche tra gli <b>utenti di prova</b> in Google Cloud Console.</p>
        </SubSection>
      ) : (
        <p className="notice bg-surface-container-highest text-on-surface-variant">Solo il Capofamiglia ({meta.ownerEmail || 'proprietario del file'}) può invitare o rimuovere membri.</p>
      ))}
      {drive && isOwner && <DriveAccessList onError={setErr} />}
      {err && <p role="alert" className="mt-3 notice bg-error-container text-on-error-container">{err}</p>}
      {info && <p className="mt-3 notice bg-success-container text-on-success-container">{info}</p>}

      <SubSection storageKey={SECTIONS} id="location" testId="family-location" icon={<FolderOpen size={24} />} title="Posizione della cassaforte" summary={drive ? 'Google Drive del Capofamiglia' : 'Solo su questo dispositivo'}>
        {drive ? (
          <p className="text-body-sm text-on-surface-variant">File cifrato <span className="font-mono">family-vault-db.enc.json</span> nel Drive di <b className="text-on-surface">{meta.ownerEmail || 'Capofamiglia'}</b>, condiviso con i familiari.</p>
        ) : (
          <p className="text-body-sm text-on-surface-variant">La cassaforte è cifrata su questo dispositivo. Per condividerla con la famiglia collegala a Google Drive da «Sincronizzazione e account».</p>
        )}
      </SubSection>
    </div>
  )
}

/**
 * Le condivisioni reali del file su Drive: sono queste (non l'elenco dei membri, che chiunque scriva nel file può modificare)
 * a decidere chi può leggere e scrivere la cassaforte, anche passando dal ponte. Un account senza membro corrispondente va tolto.
 */
function DriveAccessList({ onError }: { onError: (m: string) => void }) {
  const app = useVault()
  const { showToast } = useUi()
  const [list, setList] = useState<DriveAccess[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = async () => { setBusy(true); try { setList(await app.listDriveAccess()) } catch (e) { onError(msg(e)) } finally { setBusy(false) } }
  const revoke = async (a: DriveAccess) => {
    if (!(await askConfirm({ title: 'Togliere l’accesso al file?', text: `${a.email || a.name} non potrà più leggerlo. Per rientrare gli servirà un tuo nuovo invito.`, action: 'Togli accesso' }))) return
    setBusy(true)
    try { await app.revokeDriveAccess(a.id, a.email); showToast('Accesso tolto'); setList(await app.listDriveAccess()) } catch (e) { onError(msg(e)) } finally { setBusy(false) }
  }
  const strangers = list?.filter((a) => a.role !== 'owner' && !a.member).length ?? 0
  return (
    <SubSection storageKey={SECTIONS} id="access" testId="family-access" icon={<ShieldCheck size={24} />} title="Accessi al file su Drive" summary="Chi può davvero aprire il file">
      <p className="text-body-sm text-on-surface-variant">Sono le condivisioni del file su Google Drive. Se c’è un account che non riconosci, o che non è tra i membri, toglilo.</p>
      {list === null ? (
        <button className="btn btn-tonal w-full" disabled={busy} onClick={() => void load()}>{busy ? <LoadingIndicator size={20} /> : <ShieldCheck size={18} />}Controlla gli accessi</button>
      ) : (
        <>
          {strangers > 0 && <p role="alert" className="notice bg-error-container text-on-error-container">{strangers === 1 ? '1 account può aprire il file ma non è tra i membri.' : `${strangers} account possono aprire il file ma non sono tra i membri.`}</p>}
          <ul className="" data-testid="family-access-list">
            {list.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-title-sm">{a.email || a.name || 'Account sconosciuto'}</p>
                  <p className="text-body-sm text-on-surface-variant">{a.role === 'owner' ? 'Proprietario (Capofamiglia)' : a.member ? `Membro: ${a.member}` : <span className="font-medium text-error">Non è tra i membri</span>}</p>
                </div>
                {a.role !== 'owner' && (
                  <button className="icon-btn" aria-label={`Togli l'accesso a ${a.email || a.name}`} disabled={busy} onClick={() => void revoke(a)}><UserMinus /></button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </SubSection>
  )
}
