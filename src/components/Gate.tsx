import { Folder, Loader2, RefreshCw, ShieldCheck, Smartphone, UserRound, Users } from './symbols'
import { useEffect, useRef, useState } from 'react'
import * as drive from '../services/googleDriveService'
import { useHoldUpdate } from '../lib/appUpdate'
import { hasSession } from '../services/broker'
import { clearInvite, pendingInvite } from '../services/invite'
import { useVault } from '../store/VaultContext'
import { PasswordInput, StrengthBar, TextField } from './ui'

type Phase = 'login' | 'choose' | 'none' | 'invite' | 'local'
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const MIN_FAMILY = 10
export const MIN_PERSONAL = 8

/** Form di creazione: nome della casa, nome del Capofamiglia (solo in locale: su Drive viene dall'account Google), Password di Famiglia e password personale. */
function NewHouseForm({ busy, submitLabel, askName, onSubmit }: { busy: boolean; submitLabel: string; askName: boolean; onSubmit: (a: { houseName: string; ownerName: string; familyPassword: string; personalSecret: string }) => void }) {
  const [houseName, setHouseName] = useState('La nostra famiglia')
  const [ownerName, setOwnerName] = useState('')
  const [fam, setFam] = useState(''); const [fam2, setFam2] = useState('')
  const [per, setPer] = useState(''); const [per2, setPer2] = useState('')
  const problem =
    fam.length < MIN_FAMILY ? `La Password di Famiglia deve avere almeno ${MIN_FAMILY} caratteri.`
    : fam !== fam2 ? 'Le due Password di Famiglia non coincidono.'
    : per.length < MIN_PERSONAL ? `La password personale deve avere almeno ${MIN_PERSONAL} caratteri.`
    : per !== per2 ? 'Le due password personali non coincidono.'
    : per === fam ? 'La password personale deve essere diversa da quella di famiglia.'
    : ''
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!problem && !busy) onSubmit({ houseName, ownerName, familyPassword: fam, personalSecret: per }) }}>
      <TextField id="hn" label="Nome della famiglia" value={houseName} onChange={(e) => setHouseName(e.target.value)} />
      {askName ? (
        <TextField id="on" label="Il tuo nome" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Come ti chiamano a casa" />
      ) : (
        <p className="px-1 text-body-sm text-on-surface-variant">Il tuo nome nella famiglia è quello del tuo account Google, come per tutti i familiari.</p>
      )}
      <PasswordInput value={fam} onChange={setFam} autoComplete="new-password" label="Password di Famiglia" />
      <StrengthBar password={fam} />
      <PasswordInput value={fam2} onChange={setFam2} autoComplete="new-password" label="Ripeti la password" ariaLabel="Ripeti Password di Famiglia" />
      <p className="px-1 pb-2 text-body-sm text-on-surface-variant">Cifra le password <b>comuni</b>. La conoscono tutti i familiari: condividila di persona, mai via email.</p>
      <PasswordInput value={per} onChange={setPer} autoComplete="new-password" label="Password personale" />
      <PasswordInput value={per2} onChange={setPer2} autoComplete="new-password" label="Ripeti la password" ariaLabel="Ripeti password personale" />
      <p className="px-1 pb-2 text-body-sm text-on-surface-variant">Cifra le tue password <b>personali</b>: gli altri non possono leggerle. Usa una frase lunga, non un PIN corto: chiunque abbia il file potrebbe provare a indovinarla.</p>
      <p className="notice bg-error-container text-on-error-container">Se dimentichi queste password i dati non si possono recuperare: nessuno, nemmeno io, può decifrarli.</p>
      {problem && fam && <p className="px-1 text-body-sm text-on-surface-variant">{problem}</p>}
      <button type="submit" className="btn-primary btn-lg w-full" disabled={busy || !!problem}>
        {busy ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}{submitLabel}
      </button>
    </form>
  )
}

/**
 * Prima pagina: «Accedi con Google». Dopo l'accesso la cassaforte viene ritrovata su Drive e collegata in automatico;
 * se non c'è se ne crea una o ci si unisce a quella di un altro (invito, ID famiglia o selettore di Google).
 */
export function Gate({ reconnect = false }: { reconnect?: boolean }) {
  const app = useVault()
  const { config, user } = app
  const [phase, setPhase] = useState<Phase>('login')
  const [files, setFiles] = useState<drive.DriveMeta[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [joinId, setJoinId] = useState('')
  useHoldUpdate(busy || phase !== 'login') // accesso o creazione in corso: niente aggiornamento automatico
  const pickerOk = drive.pickerAvailable(config)

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  const started = useRef(false)
  const invite = pendingInvite()

  /** Dopo l'accesso: con un invito si apre quel file; se l'app non ha ancora il permesso si chiede un tocco sul Picker. */
  const afterConnect = async (found: drive.DriveMeta[]) => {
    const inv = pendingInvite()
    if (inv) {
      try { await app.joinHouse(inv, false); return } catch (e) { if (!(e instanceof drive.NotFoundError)) throw e; if (!pickerOk) setErr(e.message) }
      setPhase('invite'); return
    }
    if (found.length === 1) await app.joinHouse(found[0].id, false) // una sola casa: collegamento automatico
    else { setFiles(found); setPhase(found.length > 1 ? 'choose' : 'none') }
  }
  const afterLogin = async () => { await afterConnect(await app.connect()) }

  // ritorno dal login di Google (pagina intera): la sessione c'è già, si prosegue da soli
  useEffect(() => {
    if (!reconnect && !started.current && (drive.hasValidToken() || hasSession())) { started.current = true; void guard(afterLogin) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = () => guard(async () => {
    if (reconnect) { await app.reconnect(); return }
    await afterLogin()
  })

  /** Codice famiglia (= ID del file): accesso diretto, poi il ponte del Worker (che ti aggiunge alla famiglia); se non basta, un tocco sul Picker. */
  const joinWithId = async () => {
    try { await app.joinHouse(joinId, false) } catch (e) {
      if (e instanceof drive.NotFoundError && pickerOk) await app.joinHouse(joinId, true)
      else if (e instanceof drive.NotFoundError) throw new Error(e.message && e.message !== new drive.NotFoundError().message ? e.message : 'Non riesco ad aprire la cassaforte: controlla il codice e che il Capofamiglia abbia aperto l’app di recente con l’accesso persistente (oppure configuri il selettore di Google, vedi README).')
      else throw e
    }
  }

  const search = () => guard(async () => { await afterConnect(await drive.findAllHouses()) })

  return (
    <div className="flex min-h-full flex-col justify-center px-1 py-10">
      <div className="mb-8 text-center">
        <img src={import.meta.env.BASE_URL + 'app-icon.png'} alt="" draggable={false} className="mx-auto mb-4 h-32 w-32 rounded-[36px]" />
        <h1 className="text-headline-md">Password <span className="text-primary">Duo</span></h1>
        <p className="mx-auto mt-2 max-w-xs text-body-lg text-on-surface-variant">La cassaforte di famiglia. Cifrata sul tuo dispositivo, sincronizzata nel tuo Google Drive.</p>
      </div>

      <div className="space-y-4 rounded-3xl bg-surface-container-low p-5">
        {err && <p role="alert" className="notice bg-error-container text-on-error-container">{err}</p>}

        {phase === 'login' && reconnect && (
          <>
            <h2 className="text-title-lg">Sessione Google scaduta</h2>
            <p className="text-body-md text-on-surface-variant">{user?.email ? <>Per continuare a sincronizzare accedi di nuovo come <b>{user.email}</b>.</> : 'Per continuare a sincronizzare accedi di nuovo.'} Le password restano cifrate al sicuro su Drive e su questo dispositivo.</p>
          </>
        )}
        {phase === 'login' && !reconnect && invite && (
          <p className="notice bg-secondary-container text-on-secondary-container">Hai un invito per una cassaforte: accedi con Google per entrare.</p>
        )}
        {phase === 'login' && !reconnect && (
          <p className="text-body-md text-on-surface-variant">Accedi con il <b>tuo account Google</b>. Se la cassaforte di famiglia è già su Drive la ritrovo io; altrimenti puoi crearne una nuova.</p>
        )}

        {phase === 'login' && (
          <>
            {!config.clientId && (
              <div className="notice bg-secondary-container text-on-secondary-container">
                <p className="mb-2">Manca il Client ID OAuth di Google Cloud (vedi README).</p>
                <TextField label="Google Client ID" placeholder="xxxx.apps.googleusercontent.com" autoCapitalize="none" autoCorrect="off"
                  onBlur={(e) => app.setConfig({ ...config, clientId: e.target.value.trim() })} />
              </div>
            )}
            <button className="btn-primary w-full btn-lg" disabled={busy || !config.clientId} onClick={() => void login()}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <UserRound size={18} />}Accedi con Google
            </button>
            {reconnect ? (
              <>
                <button className="btn-ghost w-full" disabled={busy} onClick={() => app.setOfflineSkipped(true)}>Continua senza sincronizzare</button>
                <button className="btn-ghost w-full" disabled={busy} onClick={() => void app.disconnect()}>Scollega questa cassaforte</button>
              </>
            ) : (
              <button className="btn-ghost w-full" disabled={busy} onClick={() => setPhase('local')}><Smartphone size={18} />Usa solo su questo dispositivo</button>
            )}
          </>
        )}

        {phase === 'local' && (
          <>
            <h2 className="text-title-lg">Cassaforte solo locale</h2>
            <p className="text-body-md text-on-surface-variant">Resta cifrata su questo dispositivo, senza Google. Potrai collegarla a Drive più tardi dalla scheda Famiglia.</p>
            <NewHouseForm busy={busy} submitLabel="Crea cassaforte" askName onSubmit={(a) => void guard(() => app.createLocal(a))} />
            <button className="btn-ghost w-full" disabled={busy} onClick={() => setPhase('login')}>Indietro</button>
          </>
        )}

        {phase === 'invite' && invite && (
          <>
            <h2 className="text-title-lg">Ti hanno invitato in una famiglia</h2>
            <p className="text-body-md text-on-surface-variant">Per entrare tocca il pulsante e scegli il file della cassaforte: serve a dare a Password Duo il permesso di aprirlo. Si fa una volta sola.</p>
            {pickerOk ? (
              <button className="btn-primary w-full btn-lg" disabled={busy} onClick={() => void guard(() => app.joinHouse(invite, true))}>
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Folder size={18} />}Scegli il file e unisciti
              </button>
            ) : <p className="notice bg-secondary-container text-on-secondary-container">Il selettore di Google non è configurato in questa installazione (servono VITE_GOOGLE_API_KEY e VITE_GOOGLE_APP_ID, vedi README).</p>}
            <button className="btn-ghost w-full" disabled={busy} onClick={() => { clearInvite(); setPhase('none') }}>Non è il mio invito</button>
          </>
        )}

        {phase === 'choose' && (
          <>
            <p className="text-body-md text-on-surface-variant">Hai accesso a più cassaforti. Quale vuoi aprire?</p>
            <div className="list">
              {files.map((f) => (
                <button key={f.id} disabled={busy} onClick={() => void guard(() => app.joinHouse(f.id, false))} className="state w-full px-4 py-3 text-left">
                  <p className="truncate text-body-lg">{f.name}</p>
                  <p className="text-body-sm text-on-surface-variant">Proprietario: {f.ownerEmail || '—'} · aggiornata {new Date(f.modifiedTime).toLocaleDateString('it-IT')}</p>
                </button>
              ))}
            </div>
          </>
        )}

        {phase === 'none' && (
          <>
            <p className="text-body-md">Nessuna cassaforte trovata per <b>{user?.email ?? 'questo account'}</b>.</p>

            <div className="space-y-3 rounded-2xl bg-surface-container-high p-4">
              <p className="flex items-center gap-2 text-title-md"><Users size={24} className="text-primary" />Crea la cassaforte di famiglia</p>
              <p className="text-body-sm text-on-surface-variant">Sarai il <b>Capofamiglia</b>: il file vive nel tuo Drive e solo tu potrai invitare i familiari e gestire le categorie.</p>
              <NewHouseForm busy={busy} submitLabel="Crea cassaforte" askName={false} onSubmit={(a) => void guard(() => app.createHouse(a))} />
            </div>

            <div className="space-y-3 rounded-2xl bg-surface-container-high p-4">
              <p className="flex items-center gap-2 text-title-md"><Folder size={24} className="text-primary" />Entra con il codice famiglia</p>
              <p className="text-body-sm text-on-surface-variant">Il Capofamiglia ti manda il codice (o il link d’invito) che trova in Famiglia → Membri e condivisione. Incollalo qui.</p>
              <TextField className="font-mono" label="Codice famiglia o link" value={joinId} onChange={(e) => setJoinId(e.target.value)} autoCapitalize="none" autoCorrect="off" aria-label="Codice famiglia" />
              <button className="btn-primary w-full" disabled={busy || !joinId.trim()} onClick={() => void guard(joinWithId)}>
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Folder size={18} />}Entra
              </button>
              {pickerOk && <p className="text-body-sm text-on-surface-variant">Se il server di accesso non ti riconosce, Google può chiederti di confermare il file con un tocco: serve a dare a Password Duo il permesso di aprirlo.</p>}
            </div>

            <p className="notice bg-secondary-container text-on-secondary-container">
              Aspetti un invito? Chiedi di aggiungere <b>{user?.email ?? 'la tua email'}</b>, poi
              <button className="ml-1 inline-flex items-center gap-1 font-medium text-primary underline" disabled={busy} onClick={() => void search()}><RefreshCw size={18} />cerca di nuovo</button>.
            </p>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-body-sm text-on-surface-variant">Su Drive finisce solo un file cifrato: Google, il server di accesso e chiunque lo trovi non vedono mai le tue password.</p>
      <p className="mt-2 text-center text-body-sm"><a className="text-primary underline" href={import.meta.env.BASE_URL + 'privacy.html'} target="_blank" rel="noopener" data-testid="gate-privacy-link">Privacy, cookie e condizioni d’uso</a></p>
    </div>
  )
}
