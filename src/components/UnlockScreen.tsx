import { Fingerprint, Loader2, LockKeyhole, ScanFace } from 'lucide-react'
import { useState } from 'react'
import { useHoldUpdate } from '../lib/appUpdate'
import { bioName, clearBio, getBio, readBio } from '../lib/biometric'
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
  const problem = setup && (per.length < MIN_PERSONAL ? `La password personale deve avere almeno ${MIN_PERSONAL} caratteri.` : per !== per2 ? 'Le due password personali non coincidono.' : '')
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

  const famField = (first: boolean) => (
    <>
      <label className={`label ${first ? '!mt-0' : ''}`}>Password di Famiglia</label>
      <PasswordInput value={fam} onChange={setFam} autoComplete="off" ariaLabel="Password di Famiglia" />
    </>
  )

  return (
    <div className="flex min-h-full flex-col justify-center px-1 py-10">
      <div className="mb-6 text-center">
        <MascotImg kind="pair" className="mx-auto h-28 w-auto" />
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{setup ? 'Benvenuto!' : 'Cassaforte bloccata'}</h1>
        <p className="mt-1 flex items-center justify-center gap-2 text-sm text-muted">{me && <Avatar member={me} size={22} />}{file?.houseName}{me ? ` · ${me.name}` : ''}</p>
      </div>
      <form className="glass-strong space-y-1 rounded-3xl p-5" onSubmit={(e) => { e.preventDefault(); if (!busy && !problem && per && (!needFam || fam)) void submit() }}>
        {lockReason && <p className="mb-2 rounded-xl bg-brand/10 p-3 text-sm text-brand">{lockReason}</p>}
        {err && <p role="alert" className="mb-2 rounded-xl bg-exp/10 p-3 text-sm text-exp">{err}</p>}
        {bio && (
          <div className="mb-3">
            <button type="button" className="btn-primary w-full !py-3" disabled={busy || (needFam && !fam)} onClick={() => void bioUnlock()}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <BioIcon size={18} />}Sblocca con {bioName(platform)}
            </button>
            <p className="mt-3 text-center text-xs text-muted">oppure usa la password personale</p>
          </div>
        )}
        {setup && <p className="mb-2 text-sm text-muted">Inserisci la <b>Password di Famiglia</b> che ti ha dato il Capofamiglia e scegli una <b>tua password personale</b>: dalla prossima volta basterà quella personale.</p>}
        {setup && famField(true)}
        <label className={`label ${setup ? '' : '!mt-0'}`}>{setup ? 'Scegli la tua password personale' : 'Password personale'}</label>
        <PasswordInput value={per} onChange={setPer} autoComplete={setup ? 'new-password' : 'current-password'} ariaLabel="Password personale" />
        {setup && <div className="pt-2"><PasswordInput value={per2} onChange={setPer2} autoComplete="new-password" placeholder="Ripetila" ariaLabel="Ripeti password personale" /></div>}
        {setup && <p className="px-1 pt-1 text-xs text-muted">Usa una frase lunga: chi ha accesso al file potrebbe provare a indovinare una password corta. Se la dimentichi non si recupera.</p>}
        {problem && per && <p className="px-1 pt-1 text-xs text-muted">{problem}</p>}
        {needFam && !setup && famField(false)}
        <button type="submit" className={`${bio ? 'btn-soft' : 'btn-primary'} !mt-4 w-full !py-3`} disabled={busy || !per || !!problem || (needFam && !fam)}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <LockKeyhole size={18} />}{setup ? 'Crea e sblocca' : 'Sblocca'}
        </button>
        {status === 'auth' && <button type="button" className="btn-soft mt-2 w-full !text-xs" onClick={() => setOfflineSkipped(false)}>Riconnetti Google</button>}
        <button type="button" className="btn-soft mt-2 w-full !text-xs" onClick={() => { if (window.confirm('Scollegare questa cassaforte dal dispositivo? Le password restano cifrate su Drive.')) void disconnect() }}>Scollega da questo dispositivo</button>
      </form>
    </div>
  )
}
