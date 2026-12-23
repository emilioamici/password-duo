import { Fingerprint, LockKeyhole, ScanFace } from './symbols'
import { LoadingIndicator } from './Loading'
import { useState } from 'react'
import { useHoldUpdate } from '../lib/appUpdate'
import { bioName, clearBio, getBio, readBio } from '../lib/biometric'
import { askConfirm } from '../lib/confirm'
import { detectPlatform } from '../lib/platform'
import { FamilyNeededError, UnlockError } from '../services/vaultModel'
import { useVault } from '../store/VaultContext'
import { MIN_PERSONAL } from './Gate'
import { MascotImg } from './Mascots'
import { Avatar, PasswordInput } from './ui'

/**
 * Schermata di sblocco: basta la password personale (o l'impronta / Face ID, se attivati).
 * La Password di Famiglia si chiede solo al primo accesso dopo un invito, la prima volta con questa versione
 * o quando il Capofamiglia la cambia: poi resta ricordata, cifrata, nel blocco personale.
 */
export function UnlockScreen() {
  const { file, meta, unlock, lockReason, status, setOfflineSkipped, disconnect } = useVault()
  const me = file?.members.find((m) => m.id === meta.memberId)
  const setup = !!me && !me.personal
  const [needFam, setNeedFam] = useState(setup)
  const [fam, setFam] = useState('')
  const [per, setPer] = useState(''); const [per2, setPer2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useHoldUpdate(busy || !!(fam || per || per2)) // si sta sbloccando: niente aggiornamento automatico
  const problem = setup && (per.length < MIN_PERSONAL || per !== per2)
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints)
  const [bio, setBio] = useState(() => (file && me && !setup ? getBio(file.vaultId, me.id) : null))
  const BioIcon = platform === 'ios' ? ScanFace : Fingerprint

  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
  const tryUnlock = async (family: string, personal: string) => {
    try { await unlock(family, personal) } catch (e) {
      if (e instanceof FamilyNeededError) { setNeedFam(true); setPer(personal) }
      throw e
    }
  }

  const submit = async () => {
    setBusy(true); setErr('')
    try { await tryUnlock(needFam ? fam : '', per) } catch (e) { setErr(message(e)) } finally { setBusy(false) }
  }

  /** Impronta / Face ID: la password personale salvata (cifrata) si apre solo dopo la verifica del dispositivo. */
  const bioUnlock = async () => {
    if (!bio) return
    setBusy(true); setErr('')
    try {
      const s = await readBio(bio)
      try { await tryUnlock(needFam ? fam : '', s.personal) } catch (e) {
        if (e instanceof UnlockError && e.which === 'personal') {
          clearBio(); setBio(null)
          throw new Error(`La password personale è cambiata: inserisci quella nuova, poi riattiva ${bioName(platform)} in Impostazioni → Sicurezza.`)
        }
        throw e
      }
    } catch (e) { setErr(message(e)) } finally { setBusy(false) }
  }

  const famField = <PasswordInput value={fam} onChange={setFam} autoComplete="off" label="Password di Famiglia" />

  return (
    <div className="flex min-h-full flex-col justify-center px-1 py-10">
      <div className="mb-6 text-center">
        <MascotImg kind="pair" className="mx-auto h-32 w-auto" />
        <h1 className="mt-4 font-brand text-display-sm emphasized">{setup ? 'Benvenuto!' : 'Cassaforte bloccata'}</h1>
        <p className="mt-2 flex items-center justify-center gap-2 text-body-lg text-on-surface-variant">{me && <Avatar member={me} size={24} />}{file?.houseName}{me ? ` · ${me.name}` : ''}</p>
      </div>
      <form className="card fields-outlined space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); if (!busy && !problem && per && (!needFam || fam)) void submit() }}>
        {lockReason && <p className="notice bg-secondary-container text-on-secondary-container">{lockReason}</p>}
        {err && <p role="alert" className="notice bg-error-container text-on-error-container">{err}</p>}
        {bio && (
          <div>
            <button type="button" className="btn btn-filled btn-lg w-full" disabled={busy || (needFam && !fam)} onClick={() => void bioUnlock()}>
              {busy ? <LoadingIndicator size={20} /> : <BioIcon size={18} />}Sblocca con {bioName(platform)}
            </button>
            <p className="mt-3 text-center text-body-sm text-on-surface-variant">oppure usa la password personale</p>
          </div>
        )}
        {setup && <p className="text-body-md text-on-surface-variant">Inserisci la <b>Password di Famiglia</b> che ti ha dato il Capofamiglia e scegli una <b>tua password personale</b>: dalla prossima volta basterà quella personale.</p>}
        {setup && famField}
        <PasswordInput value={per} onChange={setPer} autoComplete={setup ? 'new-password' : 'current-password'} label={setup ? 'Scegli la tua password personale' : 'Password personale'} ariaLabel="Password personale" helper={setup ? `Almeno ${MIN_PERSONAL} caratteri.` : undefined} />
        {setup && <PasswordInput value={per2} onChange={setPer2} autoComplete="new-password" label="Ripeti la password" ariaLabel="Ripeti password personale" error={per2 && per !== per2 ? 'Le due password personali non coincidono.' : undefined} />}
        {setup && <p className="px-1 text-body-sm text-on-surface-variant">Usa una frase lunga: chi ha accesso al file potrebbe provare a indovinare una password corta. Se la dimentichi non si recupera.</p>}
        {needFam && !setup && famField}
        <button type="submit" className={`${bio ? 'btn btn-tonal' : 'btn btn-filled'} btn-lg !mt-5 w-full`} disabled={busy || !per || problem || (needFam && !fam)}>
          {busy ? <LoadingIndicator size={20} /> : <LockKeyhole size={18} />}{setup ? 'Crea e sblocca' : 'Sblocca'}
        </button>
        {status === 'auth' && <button type="button" className="btn btn-text w-full" onClick={() => setOfflineSkipped(false)}>Riconnetti Google</button>}
        <button type="button" className="btn btn-text w-full" onClick={() => void askConfirm({ title: 'Scollegare la cassaforte?', text: meta.mode === 'local' ? 'Questa cassaforte esiste solo su questo dispositivo: scollegandola le password vanno perse.' : 'Viene tolta da questo dispositivo. Le password restano cifrate su Drive.', action: 'Scollega' }).then((ok) => { if (ok) void disconnect() })}>Scollega da questo dispositivo</button>
      </form>
    </div>
  )
}
