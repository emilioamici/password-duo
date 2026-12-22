/**
 * Stato dell'app: file cifrato (sempre cifrato), sessione sbloccata (solo in memoria), sincronizzazione con Drive,
 * blocco automatico e identità.
 *
 * Regole di sicurezza che questo file fa rispettare:
 * - la copia locale e quella su Drive sono SEMPRE testo cifrato: ogni modifica ricifra subito il blocco interessato;
 * - il blocco (manuale o automatico) butta chiavi e dati in chiaro, ma prima aspetta che le modifiche siano state ricifrate;
 * - non si carica mai su Drive se la copia locale non è allineata (cache persa) o se il blocco comune non si apre con la chiave in memoria.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clearBio } from '../lib/biometric'
import { isLogo } from '../lib/logo'
import { cleanFields } from '../lib/kinds'
import { mergeHistory, withHistory } from '../lib/history'
import { makeBackup, type BackupEntry } from '../lib/backup'
import {
  GENERAL_CATEGORY_ID, type Category, type Entry, type EntryKind, type EntryVersion, type Loc, type Prefs, type Visibility, type VaultFile,
} from '../types'
import { uid } from '../services/cryptoService'
import {
  AVATARS, KeyMismatchError, MEMBER_COLORS, activeMembers, canEditCommon, changeFamilyPassword, changePersonalSecret, createVault,
  createGroup, findGroup, googleName, makeMember, mergeFiles, parseVault, recoverFromStash, removeMember, reopen, sameFile, sealFile, setMemberPub, tombstoneCategory, tombstoneEntry, unlockVault,
  syncMemberName, upsertMember, type SealParts, type Session,
} from '../services/vaultModel'
import * as drive from '../services/googleDriveService'
import { hasSession } from '../services/broker'
import { denyOnBridge, ensureRegistered } from '../services/bridge'
import { clearInvite, inviteLink } from '../services/invite'
import { loadCache, loadStash, saveCache, saveStash } from '../services/cache'

export type SyncStatus = 'local' | 'idle' | 'syncing' | 'offline' | 'auth' | 'error'
export interface Meta {
  mode: 'none' | 'local' | 'drive'
  fileId: string
  /** `version` di Drive dell'ultima copia letta/scritta */
  version: string
  dirty: boolean
  lastSyncAt: number
  memberId: string
  ownerEmail: string
  canShare: boolean
}
const EMPTY_META: Meta = { mode: 'none', fileId: '', version: '', dirty: false, lastSyncAt: 0, memberId: '', ownerEmail: '', canShare: false }
const META_KEY = 'pwduo:sync'
const PREFS_KEY = 'pwduo:prefs'
const CONFIG_KEY = 'pwduo:config'
const EMAIL_KEY = 'pwduo:email'
const STASH_KEY = 'pwduo:stash'
const LOCK_REASON_KEY = 'pwduo:lockReason'
const DEFAULT_PREFS: Prefs = { autoLockMin: 2, lockOnHide: true, clearClipboard: true }
/** Tolleranza prima di bloccare quando l'app va in background (serve a incollare altrove una password appena copiata). */
const HIDE_GRACE_MS = 20_000

function readJson<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? { ...fallback, ...(JSON.parse(raw) as object) } as T : fallback } catch { return fallback }
}
function writeJson(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* noop */ } }

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

export interface NewEntryInput { kind?: EntryKind; fields?: Record<string, string>; title: string; categoryId: string; username: string; password: string; url: string; notes: string; color?: string; logo?: string; expired?: boolean; rotateDays?: number }
/** una condivisione del file su Drive, come la vede il Capofamiglia */
export interface DriveAccess { id: string; email: string; name: string; role: string; member?: string }

/** voce da importare: come una nuova, più l'eventuale cronologia (dai backup di Password Duo) */
export interface ImportItem extends NewEntryInput { history?: EntryVersion[]; /** dai backup: quando era cambiata la password (per i promemoria) */ pwChangedAt?: number }

interface Ctx {
  ready: boolean
  meta: Meta
  file: VaultFile | null
  session: Session | null
  locked: boolean
  status: SyncStatus
  statusMessage: string
  user: drive.GoogleUser | null
  config: drive.GoogleConfig
  setConfig: (c: drive.GoogleConfig) => void
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  isOwner: boolean
  /** id del membro corrente (chi ha fatto l'accesso) */
  meId: string
  offlineSkipped: boolean
  setOfflineSkipped: (v: boolean) => void
  /** per mostrare un avviso dopo un blocco automatico o un cambio password altrove */
  lockReason: string
  notice: string
  setNotice: (s: string) => void
  /* accesso e case */
  connect: () => Promise<drive.DriveMeta[]>
  reconnect: () => Promise<void>
  createHouse: (a: { houseName: string; ownerName: string; familyPassword: string; personalSecret: string }) => Promise<void>
  createLocal: (a: { houseName: string; ownerName: string; familyPassword: string; personalSecret: string }) => Promise<void>
  upgradeToDrive: () => Promise<void>
  joinHouse: (idOrLink: string, usePicker: boolean) => Promise<void>
  disconnect: () => Promise<void>
  /* sblocco */
  unlock: (familyPassword: string, personalSecret: string) => Promise<{ setup: boolean }>
  lock: (reason?: string) => Promise<void>
  /* dati */
  addEntry: (vis: Visibility, input: NewEntryInput) => void
  updateEntry: (loc: Loc, id: string, input: NewEntryInput, vis?: Visibility) => void
  deleteEntry: (loc: Loc, id: string) => void
  importEntries: (items: ImportItem[], scope: 'common' | 'personal') => number
  saveCategory: (c: { id?: string; name: string; icon: string; color: string }) => void
  deleteCategory: (id: string) => void
  /* famiglia */
  shareWith: (email: string) => Promise<void>
  /** toglie il membro dalla famiglia e il suo accesso al file su Drive; `warning` se su Drive non c'era una condivisione con la sua email */
  removeFamilyMember: (id: string) => Promise<{ warning?: string }>
  /** le condivisioni reali del file su Drive (solo il Capofamiglia), con il membro della famiglia che corrisponde a ciascuna */
  listDriveAccess: () => Promise<DriveAccess[]>
  /** toglie una condivisione del file su Drive (per esempio di un account che non è nell'elenco dei membri) */
  revokeDriveAccess: (permissionId: string, email: string) => Promise<void>
  renameHouse: (name: string) => Promise<void>
  changeFamilyPw: (newPassword: string) => Promise<void>
  changePersonalPw: (newSecret: string) => Promise<void>
  exportBackup: () => string
  /** backup cifrato con una password a parte: le voci che vedo, con categorie, loghi e cronologia (JSON da scaricare) */
  exportEncrypted: (password: string) => Promise<string>
  syncNow: () => Promise<void>
  resetLocal: () => Promise<void>
}

const C = createContext<Ctx | null>(null)
export function useVault(): Ctx {
  const c = useContext(C)
  if (!c) throw new Error('useVault fuori da VaultProvider')
  return c
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [meta, setMetaState] = useState<Meta>(() => readJson(META_KEY, EMPTY_META))
  const [file, setFileState] = useState<VaultFile | null>(null)
  const [session, setSessionState] = useState<Session | null>(null)
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [statusMessage, setStatusMessage] = useState('')
  const [user, setUser] = useState<drive.GoogleUser | null>(null)
  const [config, setConfigState] = useState<drive.GoogleConfig>(() => ({
    clientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '',
    apiKey: (import.meta.env.VITE_GOOGLE_API_KEY as string | undefined) ?? '',
    appId: (import.meta.env.VITE_GOOGLE_APP_ID as string | undefined) ?? '',
    ...readJson<Partial<drive.GoogleConfig>>(CONFIG_KEY, {}),
  }))
  const [prefs, setPrefsState] = useState<Prefs>(() => readJson(PREFS_KEY, DEFAULT_PREFS))
  const [offlineSkipped, setOfflineSkipped] = useState(false)
  const [lockReason, setLockReasonState] = useState(() => { try { return sessionStorage.getItem(LOCK_REASON_KEY) ?? '' } catch { return '' } })
  const [notice, setNotice] = useState('')

  // copie "vive" per le funzioni asincrone
  const metaRef = useRef(meta); const fileRef = useRef<VaultFile | null>(null); const sessionRef = useRef<Session | null>(null)
  const configRef = useRef(config); const prefsRef = useRef(prefs); const userRef = useRef<drive.GoogleUser | null>(null)
  configRef.current = config; prefsRef.current = prefs; userRef.current = user

  const setMeta = useCallback((patch: Partial<Meta> | Meta) => {
    metaRef.current = { ...metaRef.current, ...patch }
    setMetaState(metaRef.current); writeJson(META_KEY, metaRef.current)
  }, [])
  /** Il motivo del blocco resta anche se, a cassaforte bloccata, l'app si aggiorna da sola e la pagina si ricarica. */
  const setLockReason = useCallback((r: string) => {
    setLockReasonState(r)
    try { if (r) sessionStorage.setItem(LOCK_REASON_KEY, r); else sessionStorage.removeItem(LOCK_REASON_KEY) } catch { /* noop */ }
  }, [])
  const setFile = useCallback((f: VaultFile | null) => { fileRef.current = f; setFileState(f) }, [])
  const setSession = useCallback((s: Session | null) => { sessionRef.current = s; setSessionState(s) }, [])

  /* ---------- cache locale (solo testo cifrato) ---------- */
  const persistTimer = useRef<number | undefined>(undefined)
  const persist = useCallback(() => {
    window.clearTimeout(persistTimer.current)
    persistTimer.current = window.setTimeout(() => { void saveCache(fileRef.current) }, 250)
  }, [])
  useEffect(() => {
    const flush = () => { window.clearTimeout(persistTimer.current); void saveCache(fileRef.current) }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])

  /* ---------- coda di cifratura: ogni modifica ricifra subito, in ordine ---------- */
  const queue = useRef<Promise<void>>(Promise.resolve())
  const syncTimer = useRef<number | undefined>(undefined)
  const runSyncRef = useRef<() => Promise<void>>(async () => undefined)

  const scheduleSync = useCallback(() => {
    if (metaRef.current.mode !== 'drive') return
    window.clearTimeout(syncTimer.current)
    syncTimer.current = window.setTimeout(() => void runSyncRef.current(), 2000)
  }, [])

  const enqueueSeal = useCallback((parts: SealParts) => {
    setMeta({ dirty: true })
    queue.current = queue.current.then(async () => {
      const s = sessionRef.current; const f = fileRef.current
      if (!s || !f) return
      try {
        setFile(await sealFile(f, s, parts))
        persist(); scheduleSync()
      } catch (e) { setStatus('error'); setStatusMessage(errMsg(e)) }
    })
  }, [persist, scheduleSync, setFile, setMeta])

  /** Aggiorna il file senza toccare la sessione (elenco membri, nome casa…). */
  const enqueueFile = useCallback((fn: (f: VaultFile) => VaultFile) => {
    setMeta({ dirty: true })
    queue.current = queue.current.then(() => {
      const f = fileRef.current
      if (!f) return
      setFile(fn(f)); persist(); scheduleSync()
    })
    return queue.current
  }, [persist, scheduleSync, setFile, setMeta])

  /* ---------- blocco ---------- */
  const lock = useCallback(async (reason = '') => {
    await queue.current // prima che le modifiche in corso siano ricifrate: niente si perde
    setSession(null)
    setLockReason(reason)
    void saveCache(fileRef.current)
  }, [setSession])

  /* ---------- avvio: carica la copia cifrata ---------- */
  useEffect(() => {
    let alive = true
    void (async () => {
      const cached = await loadCache()
      if (!alive) return
      if (cached) { fileRef.current = cached; setFileState(cached) }
      else if (metaRef.current.mode === 'local') setMeta({ ...EMPTY_META })
      else if (metaRef.current.mode === 'drive') {
        // copia locale persa: si adotta Drive così com'è; eventuali modifiche non caricate stavano nella copia persa
        setMeta({ dirty: false, version: '' })
      }
      setStatus(metaRef.current.mode === 'local' ? 'local' : 'idle')
      setReady(true)
    })()
    return () => { alive = false }
  }, [setMeta])

  /* ---------- sincronizzazione ---------- */
  const syncing = useRef(false)
  const again = useRef(false)

  const handleSyncError = useCallback((e: unknown) => {
    if (e instanceof drive.AuthError) { setStatus('auth'); setStatusMessage(e.message) }
    else if (e instanceof drive.NetworkError) { setStatus('offline'); setStatusMessage('') }
    else if (e instanceof drive.NotFoundError) { setStatus('error'); setStatusMessage(e.message) }
    else { setStatus('error'); setStatusMessage(errMsg(e)) }
  }, [])

  /**
   * Il Capofamiglia (proprietario del file, con accesso persistente) affida la famiglia al ponte del Worker: così gli invitati
   * entrano con il link o il codice famiglia senza il Selettore di Google. Ogni 3 giorni; `force` subito (dopo un invito o la creazione).
   */
  const registerOnBridge = (fileId: string, ownerEmail: string, force = false) => {
    const me = userRef.current?.email ?? (() => { try { return localStorage.getItem(EMAIL_KEY) } catch { return null } })()
    const token = drive.currentToken()
    if (!token || !me || !ownerEmail || drive.isBridged(fileId)) return
    void ensureRegistered(fileId, token, { owner: me.toLowerCase() === ownerEmail.toLowerCase(), force })
  }

  /** Una password è cambiata altrove: si adotta la copia di Drive, ma le modifiche locali non sincronizzate vengono messe da parte (cifrate) per recuperarle allo sblocco. */
  const adoptAfterMismatch = useCallback(async (e: KeyMismatchError, local: VaultFile | null, dirty: boolean, remote: VaultFile, remoteVersion: string) => {
    if (dirty && local) {
      await saveStash(local)
      try { localStorage.setItem(STASH_KEY, e.which) } catch { /* noop */ }
    }
    setFile(remote); setMeta({ version: remoteVersion, dirty: false }); setSession(null)
    setLockReason(dirty ? `${e.message} Le modifiche non sincronizzate sono state messe da parte e si recuperano dopo lo sblocco.` : e.message)
    persist(); setStatus('idle')
  }, [persist, setFile, setMeta, setSession])

  const runSync = useCallback(async () => {
    if (metaRef.current.mode !== 'drive' || !metaRef.current.fileId) return
    if (syncing.current) { again.current = true; return }
    syncing.current = true
    setStatus('syncing'); setStatusMessage('')
    try {
      await queue.current
      if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, false)
      const fileId = metaRef.current.fileId
      let done = false
      for (let attempt = 0; attempt < 5 && !done; attempt++) {
        // Si lavora su una "fotografia" di file e sessione: se uno dei due cambia durante le attese di rete
        // (modifica, blocco, sblocco) non si applica nulla e si riparte. Così una sync lenta non può riaprire
        // una cassaforte appena bloccata né sovrascrivere una modifica appena fatta.
        const local = fileRef.current
        const sessAtStart = sessionRef.current
        const stale = () => fileRef.current !== local || sessionRef.current !== sessAtStart
        const head = await drive.getMeta(fileId)
        setMeta({ ownerEmail: head.ownerEmail, canShare: head.canShare })
        if (attempt === 0) registerOnBridge(fileId, head.ownerEmail)
        const known = metaRef.current.version
        let remote: VaultFile | null = null
        let remoteVersion = head.version
        // non allineati (cache persa o versione cambiata): si rilegge Drive
        if (!local || head.version !== known) { const r = await drive.readDb(fileId); remote = r.file; remoteVersion = r.meta.version }
        let merged = local
        let sess = sessAtStart
        const dirty = metaRef.current.dirty && !!local
        if (remote) {
          if (!local || !dirty) {
            merged = remote
            if (sess) {
              try { sess = await reopen(remote, sess) } catch (e) {
                if (e instanceof KeyMismatchError) { if (stale()) { again.current = true; continue } await adoptAfterMismatch(e, local, false, remote, remoteVersion); return }
                throw e
              }
            }
          } else if (!sess) {
            // modifiche locali + novità su Drive, ma la cassaforte è bloccata: non si può unire senza chiavi
            setStatus('idle'); setStatusMessage('Ci sono modifiche da unire: sblocca la cassaforte per sincronizzare.')
            return
          } else {
            try {
              const r = await mergeFiles(local!, remote, sess)
              merged = r.file; sess = r.session
            } catch (e) {
              if (e instanceof KeyMismatchError) { if (stale()) { again.current = true; continue } await adoptAfterMismatch(e, local, true, remote, remoteVersion); return }
              throw e
            }
          }
        }
        if (!merged) throw new Error('Cassaforte non disponibile.')
        if (stale()) { again.current = true; continue }
        const needsUpload = remote ? !sameFile(merged, remote) : dirty
        let version = remoteVersion
        if (needsUpload) {
          try { version = (await drive.writeDb(fileId, merged, remoteVersion)).version } catch (e) {
            if (e instanceof drive.ConflictError) continue // qualcuno ha scritto: rileggi, unisci, riprova
            throw e
          }
        }
        if (stale()) { again.current = true; continue } // il file su Drive è già aggiornato: la prossima passata riunisce la modifica nuova
        setFile(merged)
        if (sess && sess !== sessAtStart) setSession(sess)
        setMeta({ version, dirty: false, lastSyncAt: Date.now() })
        persist()
        done = true
      }
      if (!done && !again.current) throw new Error('Troppi conflitti: riprova tra poco.')
      setStatus('idle'); setStatusMessage('')
    } catch (e) {
      handleSyncError(e)
    } finally {
      syncing.current = false
      if (again.current) { again.current = false; window.setTimeout(() => void runSyncRef.current(), 300) }
    }
  }, [adoptAfterMismatch, handleSyncError, persist, setFile, setMeta, setSession])
  runSyncRef.current = runSync

  const syncNow = useCallback(async () => { await runSync() }, [runSync])

  // sync all'apertura, al ritorno in primo piano, quando torna la rete e ogni 2 minuti
  useEffect(() => {
    if (!ready || meta.mode !== 'drive') return
    void runSync()
    const onVis = () => { if (document.visibilityState === 'visible') void runSync() }
    const onOnline = () => void runSync()
    document.addEventListener('visibilitychange', onVis); window.addEventListener('online', onOnline)
    const iv = window.setInterval(() => { if (document.visibilityState === 'visible') void runSync() }, 120_000)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOnline); window.clearInterval(iv) }
  }, [ready, meta.mode, runSync])

  // sessione persistente (Worker): rinnovo del token prima della scadenza, senza popup
  useEffect(() => {
    if (meta.mode !== 'drive') return
    const iv = window.setInterval(() => {
      if (hasSession() && drive.tokenRemainingMs() < 10 * 60_000) void drive.renewWithSession().catch((e) => handleSyncError(e))
    }, 60_000)
    return () => window.clearInterval(iv)
  }, [meta.mode, handleSyncError])

  // senza Worker: rinnovo silenzioso del token a ogni tocco (gesto dell'utente), quando restano meno di 15 minuti e l'ultimo tentativo è di oltre 10 minuti fa
  useEffect(() => {
    if (meta.mode !== 'drive') return
    let lastTry = 0
    const onDown = () => {
      if (hasSession() || !configRef.current.clientId || !drive.hasValidToken() || drive.tokenRemainingMs() > 15 * 60_000 || Date.now() - lastTry < 10 * 60_000) return
      lastTry = Date.now()
      void drive.renewSilently(configRef.current.clientId).catch(() => undefined)
    }
    window.addEventListener('pointerdown', onDown, { capture: true, passive: true })
    return () => window.removeEventListener('pointerdown', onDown, { capture: true })
  }, [meta.mode])

  // identità Google (per capire se sono il Capofamiglia)
  useEffect(() => {
    if (!ready || meta.mode !== 'drive' || user) return
    if (!drive.hasValidToken() && !hasSession()) return
    void drive.getUser().then((u) => { setUser(u); try { localStorage.setItem(EMAIL_KEY, u.email) } catch { /* noop */ } }).catch(() => undefined)
  }, [ready, meta.mode, user, status])

  // il mio nome nella famiglia segue quello del mio account Google (anche se lo cambio su Google)
  useEffect(() => {
    if (!ready || meta.mode !== 'drive' || !user || !meta.memberId) return
    const f = fileRef.current
    const mine = f?.members.find((m) => m.id === meta.memberId && !m.deleted)
    if (!mine || mine.email.toLowerCase() !== user.email.toLowerCase() || mine.name === googleName(user)) return
    void enqueueFile((x) => syncMemberName(x, meta.memberId, googleName(user)))
  }, [ready, meta.mode, meta.memberId, user, file, enqueueFile])

  /* ---------- blocco automatico ---------- */
  useEffect(() => {
    if (!session) return
    let last = Date.now()
    let hiddenAt = 0
    const touch = () => { last = Date.now() }
    const evs = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel'] as const
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }))
    const tick = window.setInterval(() => {
      if (Date.now() - last > prefsRef.current.autoLockMin * 60_000) void lock('Bloccata per inattività.')
    }, 5000)
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt) {
        if (prefsRef.current.lockOnHide && Date.now() - hiddenAt > HIDE_GRACE_MS) void lock('Bloccata perché l’app era in background.')
        hiddenAt = 0; last = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { evs.forEach((e) => window.removeEventListener(e, touch, { capture: true })); window.clearInterval(tick); document.removeEventListener('visibilitychange', onVis) }
  }, [session, lock])

  /* ---------- accesso e case ---------- */
  const setConfig = useCallback((c: drive.GoogleConfig) => { setConfigState(c); writeJson(CONFIG_KEY, c) }, [])
  const setPrefs = useCallback((p: Partial<Prefs>) => { setPrefsState((cur) => { const n = { ...cur, ...p }; writeJson(PREFS_KEY, n); return n }) }, [])

  const reconnect = useCallback(async () => {
    try {
      await drive.signIn(configRef.current.clientId, true)
      setStatus('idle'); setOfflineSkipped(false)
      await runSyncRef.current()
    } catch (e) { handleSyncError(e) }
  }, [handleSyncError])

  const connect = useCallback(async () => {
    await drive.signIn(configRef.current.clientId, true)
    const u = await drive.getUser()
    setUser(u); try { localStorage.setItem(EMAIL_KEY, u.email) } catch { /* noop */ }
    return drive.findAllHouses()
  }, [])

  const create = useCallback(async (a: { houseName: string; ownerName: string; familyPassword: string; personalSecret: string }, toDrive: boolean) => {
    let email = ''
    if (toDrive) {
      if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
      const u = userRef.current ?? (await drive.getUser())
      setUser(u); email = u.email
    }
    // su Drive il nome è quello dell'account Google; solo in locale lo si scrive a mano
    const name = (toDrive && userRef.current ? googleName(userRef.current) : a.ownerName.trim()) || 'Io'
    const { file: f, session: s } = await createVault(a.houseName, { name, email, color: MEMBER_COLORS[0], avatar: AVATARS[0] }, a.familyPassword, a.personalSecret)
    if (toDrive) {
      const created = await drive.createDb(f)
      setMeta({ mode: 'drive', fileId: created.id, version: created.version, dirty: false, lastSyncAt: Date.now(), memberId: s.memberId, ownerEmail: created.ownerEmail || email, canShare: true })
      setStatus('idle')
    } else {
      setMeta({ mode: 'local', fileId: '', version: '', dirty: false, lastSyncAt: 0, memberId: s.memberId, ownerEmail: '', canShare: false })
      setStatus('local')
    }
    setFile(f); setSession(s); setLockReason('')
    await saveCache(f)
  }, [setFile, setMeta, setSession])

  const createHouse: Ctx['createHouse'] = (a) => create(a, true)
  const createLocal: Ctx['createLocal'] = (a) => create(a, false)

  /** Da cassaforte solo locale a cassaforte su Drive (il file cifrato viene caricato così com'è). */
  const upgradeToDrive = useCallback(async () => {
    const f = fileRef.current
    if (!f || metaRef.current.mode !== 'local') return
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const u = userRef.current ?? (await drive.getUser())
    setUser(u)
    await queue.current
    const mine = f.members.find((m) => m.id === metaRef.current.memberId)
    const withEmail = mine ? upsertMember(f, { ...mine, email: u.email, name: googleName(u), updatedAt: Date.now() }) : f
    const created = await drive.createDb(withEmail)
    setFile(withEmail)
    setMeta({ mode: 'drive', fileId: created.id, version: created.version, dirty: false, lastSyncAt: Date.now(), ownerEmail: created.ownerEmail || u.email, canShare: true })
    setStatus('idle'); persist()
  }, [persist, setFile, setMeta])

  const joinHouse: Ctx['joinHouse'] = useCallback(async (idOrLink, usePicker) => {
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    let id: string | null
    if (usePicker) id = await drive.pickDbFile(configRef.current, idOrLink ? drive.parseFileId(idOrLink) : undefined)
    else id = idOrLink ? drive.parseFileId(idOrLink) : null
    if (!id) return
    // prima l'accesso diretto; con il permesso ristretto `drive.file` un file altrui di solito non si vede: allora il ponte del Worker
    let opened: { meta: drive.DriveMeta; file: VaultFile } | null = null
    try { opened = await drive.readDb(id) } catch (e) {
      if (!(e instanceof drive.NotFoundError) || usePicker) throw e
      const viaBridge = await drive.readViaBridge(id)
      if (!viaBridge || 'why' in viaBridge) throw viaBridge?.why ? new drive.NotFoundError(viaBridge.why) : e
      opened = viaBridge
    }
    const { meta: rm, file: remote } = opened
    const u = userRef.current ?? (await drive.getUser())
    setUser(u)
    // l'account Google è associato al membro tramite l'email; chi non c'è ancora viene aggiunto (idempotente: mai duplicati)
    let joined = remote
    let dirty = false
    let me = remote.members.find((m) => !m.deleted && m.email.toLowerCase() === u.email.toLowerCase())
    if (!me) {
      const n = activeMembers(remote).length
      me = makeMember({ name: googleName(u), email: u.email }, n)
      joined = upsertMember(remote, me); dirty = true
    } else if (me.name !== googleName(u)) {
      joined = syncMemberName(remote, me.id, googleName(u)); dirty = true
    }
    setFile(joined); setSession(null)
    setMeta({ mode: 'drive', fileId: id, version: rm.version, dirty, lastSyncAt: Date.now(), memberId: me.id, ownerEmail: rm.ownerEmail, canShare: rm.canShare })
    setStatus('idle'); setLockReason(''); clearInvite()
    await saveCache(joined)
    if (dirty) window.setTimeout(() => void runSyncRef.current(), 300)
  }, [setFile, setMeta, setSession])

  const disconnect = useCallback(async () => {
    await queue.current
    if (metaRef.current.fileId) drive.setBridged(metaRef.current.fileId, false)
    if (metaRef.current.mode === 'drive') drive.signOut()
    setSession(null); setFile(null); setUser(null)
    setMeta({ ...EMPTY_META })
    setStatus('idle'); setOfflineSkipped(false); setLockReason('')
    clearBio()
    await saveCache(null)
  }, [setFile, setMeta, setSession])

  /* ---------- sblocco ---------- */
  const unlock: Ctx['unlock'] = useCallback(async (familyPassword, personalSecret) => {
    const f = fileRef.current
    if (!f) throw new Error('Nessuna cassaforte.')
    const r = await unlockVault(f, metaRef.current.memberId, familyPassword, personalSecret)
    setSession(r.session); setLockReason('')
    if (r.setup) {
      setFile(r.file); setMeta({ dirty: true }); persist(); scheduleSync()
    } else {
      if (r.resealPersonal) enqueueSeal({ personal: true }) // ricorda la Password di Famiglia (o la nuova chiave per le condivisioni) nel blocco personale
      const pub = r.publishPub
      if (pub) void enqueueFile((x) => setMemberPub(x, r.session.memberId, pub)) // così gli altri possono condividere voci con me
      if (metaRef.current.dirty || metaRef.current.mode === 'drive') void runSyncRef.current() // unisce eventuali modifiche rimaste in attesa
    }
    // modifiche messe da parte quando una password è cambiata altrove: si recuperano i blocchi la cui chiave non è cambiata
    const stash = await loadStash()
    if (stash && stash.vaultId === f.vaultId) {
      const rec = await recoverFromStash(stash, r.session)
      let which = ''
      try { which = localStorage.getItem(STASH_KEY) ?? '' } catch { /* noop */ }
      const any = rec.common || rec.personal || rec.groups.length > 0
      if (any) { setSession(rec.session); enqueueSeal({ common: rec.common, personal: rec.personal, groups: rec.groups }) }
      const lost = which === 'common' ? 'comuni' : which === 'personal' ? 'personali' : ''
      setNotice(any
        ? `Recuperate le modifiche non sincronizzate${lost ? `; quelle ${lost} fatte prima del cambio password non erano recuperabili` : ''}.`
        : lost ? `Le modifiche ${lost} non sincronizzate fatte prima del cambio password non erano recuperabili.` : '')
      await saveStash(null)
      try { localStorage.removeItem(STASH_KEY) } catch { /* noop */ }
    }
    return { setup: r.setup }
  }, [enqueueFile, enqueueSeal, persist, scheduleSync, setFile, setMeta, setSession])

  /* ---------- modifiche ai dati ---------- */
  const mine = () => sessionRef.current?.memberId ?? ''
  const ownerNow = () => metaRef.current.mode === 'local' || (!!userRef.current && !!metaRef.current.ownerEmail && userRef.current.email === metaRef.current.ownerEmail)

  const patchSession = useCallback((fn: (s: Session) => Session, parts: SealParts) => {
    const s = sessionRef.current
    if (!s) return
    setSession(fn(s))
    enqueueSeal(parts)
  }, [enqueueSeal, setSession])

  const build = (id: string, i: NewEntryInput, base?: Entry): Entry => {
    const now = Date.now()
    const kind = i.kind && i.kind !== 'login' ? i.kind : undefined
    const fields = cleanFields(i.kind ?? 'login', i.fields)
    return { id, ...(kind ? { kind } : {}), ...(fields ? { fields } : {}), title: i.title.trim(), categoryId: i.categoryId || GENERAL_CATEGORY_ID, username: i.username.trim(), password: i.password, url: i.url.trim(), notes: i.notes, color: i.color, ...(i.logo && isLogo(i.logo) ? { logo: i.logo } : {}), ...(i.expired ? { expired: true } : {}), ...(i.rotateDays && i.rotateDays > 0 ? { rotateDays: Math.round(i.rotateDays) } : {}),
      // la data di cambio della password resta quella di prima se la password non cambia
      pwChangedAt: base && base.password === i.password ? (base.pwChangedAt ?? base.updatedAt) : now, createdBy: base?.createdBy ?? mine(), createdAt: base?.createdAt ?? now, updatedAt: now }
  }

  /* dove sta una voce: comune, personale o in un gruppo di condivisione */
  const listAt = (s: Session, loc: Loc): Entry[] =>
    loc.scope === 'common' ? s.common.entries : loc.scope === 'personal' ? s.personal.entries : (s.groups[loc.groupId ?? '']?.data.entries ?? [])
  const editAt = (s: Session, loc: Loc, fn: (l: Entry[]) => Entry[]): Session => {
    if (loc.scope === 'common') return { ...s, common: { ...s.common, entries: fn(s.common.entries) } }
    if (loc.scope === 'personal') return { ...s, personal: { ...s.personal, entries: fn(s.personal.entries) } }
    const g = s.groups[loc.groupId ?? '']
    return g ? { ...s, groups: { ...s.groups, [loc.groupId!]: { ...g, data: { ...g.data, entries: fn(g.data.entries) } } } } : s
  }
  const partsOf = (...locs: Loc[]): SealParts => ({
    common: locs.some((l) => l.scope === 'common'), personal: locs.some((l) => l.scope === 'personal'),
    groups: locs.filter((l) => l.scope === 'shared' && l.groupId).map((l) => l.groupId!),
  })
  const sameLoc = (a: Loc, b: Loc) => a.scope === b.scope && (a.scope !== 'shared' || a.groupId === b.groupId)
  const reportError = (e: unknown) => { setStatus('error'); setStatusMessage(errMsg(e)); setNotice(errMsg(e)) }

  /**
   * Trova (o crea) il posto per una visibilità. Per «alcuni familiari» si riusa il gruppo con esattamente quei membri,
   * altrimenti se ne crea uno (serve cifrare la chiave per ciascuno: si fa in coda, dopo le modifiche in corso).
   */
  const withLoc = (vis: Visibility, fn: (loc: Loc) => void) => {
    if (vis.scope !== 'shared') { fn({ scope: vis.scope }); return }
    queue.current = queue.current.then(async () => {
      const s = sessionRef.current; const f = fileRef.current
      if (!s || !f) return
      const ids = [...new Set([s.memberId, ...vis.members])]
      let gid = findGroup(f, s, ids)
      if (!gid) {
        const r = await createGroup(f, s, ids)
        setFile(r.file); setSession(r.session); gid = r.groupId
      }
      fn({ scope: 'shared', groupId: gid })
    }).catch(reportError)
  }

  const addEntry: Ctx['addEntry'] = (vis, input) => {
    const e = build(uid('e'), input)
    withLoc(vis, (loc) => patchSession((s) => editAt(s, loc, (l) => [...l, e]), partsOf(loc)))
  }

  const updateEntry: Ctx['updateEntry'] = (loc, id, input, vis) => {
    const s = sessionRef.current
    if (!s) return
    const old = listAt(s, loc).find((x) => x.id === id)
    if (!old) return
    if (loc.scope !== 'personal' && !canEditCommon(old, s.memberId, ownerNow())) return
    const e = withHistory(old, build(id, input, old)) // la versione di prima entra nella cronologia
    const target = vis ?? (loc.scope === 'shared' ? null : { scope: loc.scope } as Visibility)
    if (!target) { patchSession((x) => editAt(x, loc, (l) => l.map((y) => (y.id === id ? e : y))), partsOf(loc)); return }
    withLoc(target, (to) => {
      if (sameLoc(loc, to)) { patchSession((x) => editAt(x, loc, (l) => l.map((y) => (y.id === id ? e : y))), partsOf(loc)); return }
      // cambia chi la vede: sparisce da dov'era (tombstone) e compare nel posto nuovo, come voce mia
      patchSession((x) => editAt(editAt(x, loc, (l) => l.map((y) => (y.id === id ? tombstoneEntry(old) : y))), to, (l) => [...l.filter((y) => y.id !== id), { ...e, createdBy: x.memberId }]), partsOf(loc, to))
    })
  }

  const deleteEntry: Ctx['deleteEntry'] = (loc, id) => {
    const s = sessionRef.current
    if (!s) return
    const old = listAt(s, loc).find((x) => x.id === id)
    if (!old) return
    if (loc.scope !== 'personal' && !canEditCommon(old, s.memberId, ownerNow())) return
    patchSession((x) => editAt(x, loc, (l) => l.map((y) => (y.id === id ? tombstoneEntry(old) : y))), partsOf(loc))
  }

  const importEntries: Ctx['importEntries'] = (items, scope) => {
    const s = sessionRef.current
    if (!s || !items.length) return 0
    // un membro non può creare categorie: i gruppi sconosciuti finiscono in «Generale»
    const known = new Set(s.common.categories.filter((c) => !c.deleted).map((c) => c.id))
    const made = items.map((i) => {
      const b = build(uid('e'), { ...i, categoryId: known.has(i.categoryId) ? i.categoryId : GENERAL_CATEGORY_ID })
      const e = i.pwChangedAt && i.pwChangedAt > 0 && i.pwChangedAt <= b.pwChangedAt! ? { ...b, pwChangedAt: i.pwChangedAt } : b
      const history = mergeHistory(e, i.history)
      return history.length ? { ...e, history } : e
    })
    patchSession((x) => editAt(x, { scope }, (l) => [...l, ...made]), partsOf({ scope }))
    return made.length
  }

  const saveCategory: Ctx['saveCategory'] = (c) => {
    if (!ownerNow()) return // solo il Capofamiglia
    const now = Date.now()
    patchSession((s) => {
      const cat: Category = { id: c.id ?? uid('c'), name: c.name.trim(), icon: c.icon, color: c.color, updatedAt: now }
      const has = s.common.categories.some((x) => x.id === cat.id)
      return { ...s, common: { ...s.common, categories: has ? s.common.categories.map((x) => (x.id === cat.id ? cat : x)) : [...s.common.categories, cat] } }
    }, { common: true })
  }

  const deleteCategory: Ctx['deleteCategory'] = (id) => {
    if (!ownerNow() || id === GENERAL_CATEGORY_ID) return
    const now = Date.now()
    patchSession((s) => ({
      ...s,
      common: {
        categories: s.common.categories.map((x) => (x.id === id ? tombstoneCategory(x, now) : x)),
        // le voci comuni di questa categoria passano a «Generale» (le personali degli altri ricadono su «Generale» in visualizzazione)
        entries: s.common.entries.map((e) => (e.categoryId === id && !e.deleted ? { ...e, categoryId: GENERAL_CATEGORY_ID, updatedAt: now } : e)),
      },
      personal: { ...s.personal, entries: s.personal.entries.map((e) => (e.categoryId === id && !e.deleted ? { ...e, categoryId: GENERAL_CATEGORY_ID, updatedAt: now } : e)) },
      groups: Object.fromEntries(Object.entries(s.groups).map(([gid, g]) => [gid, { ...g, data: { entries: g.data.entries.map((e) => (e.categoryId === id && !e.deleted ? { ...e, categoryId: GENERAL_CATEGORY_ID, updatedAt: now } : e)) } }])),
    }), { common: true, personal: true, groups: Object.keys(sessionRef.current?.groups ?? {}) })
  }

  /* ---------- famiglia ---------- */
  const shareWith: Ctx['shareWith'] = async (email) => {
    const id = metaRef.current.fileId
    const f = fileRef.current
    if (!id || !f) throw new Error('Collega prima la cassaforte a Google Drive.')
    if (!ownerNow()) throw new Error('Solo il Capofamiglia può invitare.')
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const addr = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) throw new Error('Indirizzo email non valido.')
    void denyOnBridge(id, drive.currentToken() ?? '', { remove: [addr] }) // se era stato tolto, ora può rientrare anche con il codice
    const { displayName } = await drive.shareFile(id, addr, `Ti invito nella cassaforte di famiglia «${f.houseName}» su Password Duo. Apri questo link e accedi con questo account Google: ${inviteLink(id)} (oppure apri l’app e inserisci il codice famiglia: ${id}) — poi ti serviranno la Password di Famiglia (te la dà chi ti ha invitato di persona) e una tua password personale.`)
    if (!f.members.some((m) => !m.deleted && m.email === addr)) {
      const n = activeMembers(f).length
      // il nome dell'account Google, se Drive lo dà subito; altrimenti la parte prima della @, finché la persona non entra
      await enqueueFile((x) => upsertMember(x, makeMember({ name: googleName({ name: displayName, email: addr }), email: addr }, n)))
    }
    registerOnBridge(id, metaRef.current.ownerEmail, true) // il nuovo invitato deve trovare subito la famiglia dal ponte
    void runSyncRef.current()
  }

  const removeFamilyMember: Ctx['removeFamilyMember'] = async (id) => {
    const f = fileRef.current
    const m = f?.members.find((x) => x.id === id)
    if (!f || !m || !ownerNow()) return {}
    // per ID, non per email: l'email dell'elenco dei membri la può cambiare chiunque scriva nel file
    if (m.id === metaRef.current.memberId) throw new Error('Il Capofamiglia non si può rimuovere.')
    let warning: string | undefined
    if (metaRef.current.mode === 'drive') {
      const fileId = metaRef.current.fileId
      if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
      const revoked = m.email ? await drive.removeShare(fileId, m.email) : []
      if (revoked.length) void denyOnBridge(fileId, drive.currentToken() ?? '', { add: revoked }) // e non rientra con il codice famiglia
      else warning = `Su Drive non c'è una condivisione con l'email ${m.email || 'di questo membro'}: controlla «Accessi al file su Drive» e togli gli accessi che non riconosci.`
    }
    await enqueueFile((x) => removeMember(x, id))
    void runSyncRef.current()
    return { warning }
  }

  const listDriveAccess: Ctx['listDriveAccess'] = async () => {
    const f = fileRef.current
    if (!f || metaRef.current.mode !== 'drive' || !ownerNow()) return []
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const perms = await drive.listPermissions(metaRef.current.fileId)
    const byEmail = new Map(activeMembers(f).filter((m) => m.email).map((m) => [m.email.toLowerCase(), m.name]))
    return perms.map((p) => {
      const email = (p.emailAddress ?? '').toLowerCase()
      return { id: p.id, email, name: p.displayName ?? '', role: p.role, member: byEmail.get(email) }
    })
  }

  const revokeDriveAccess: Ctx['revokeDriveAccess'] = async (permissionId, email) => {
    if (metaRef.current.mode !== 'drive' || !ownerNow()) throw new Error('Solo il Capofamiglia può togliere gli accessi.')
    const fileId = metaRef.current.fileId
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const perm = (await drive.listPermissions(fileId)).find((p) => p.id === permissionId)
    if (!perm) return
    if (perm.role === 'owner') throw new Error('Il proprietario del file non si può togliere.')
    await drive.removePermission(fileId, permissionId)
    const addr = (perm.emailAddress ?? email).toLowerCase()
    if (addr) void denyOnBridge(fileId, drive.currentToken() ?? '', { add: [addr] })
    // se un membro attivo ha quell'email, esce anche dall'elenco
    const m = fileRef.current?.members.find((x) => !x.deleted && x.email.toLowerCase() === addr && x.id !== metaRef.current.memberId)
    if (m) { await enqueueFile((x) => removeMember(x, m.id)); void runSyncRef.current() }
  }

  const renameHouse: Ctx['renameHouse'] = async (name) => { await enqueueFile((f) => ({ ...f, houseName: name.trim() || f.houseName, lastUpdated: Date.now() })) }

  const changeFamilyPw: Ctx['changeFamilyPw'] = async (newPassword) => {
    const s = sessionRef.current; const f = fileRef.current
    if (!s || !f) return
    await queue.current
    const r = await changeFamilyPassword(fileRef.current!, sessionRef.current!, newPassword)
    setSession(r.session); setFile(r.file); setMeta({ dirty: true }); persist()
    await runSyncRef.current()
  }
  const changePersonalPw: Ctx['changePersonalPw'] = async (newSecret) => {
    const s = sessionRef.current; const f = fileRef.current
    if (!s || !f) return
    await queue.current
    const r = await changePersonalSecret(fileRef.current!, sessionRef.current!, newSecret)
    setSession(r.session); setFile(r.file); setMeta({ dirty: true }); persist()
    clearBio() // la password salvata per l'impronta / Face ID non vale più
    await runSyncRef.current()
  }

  const exportBackup = useCallback(() => JSON.stringify(parseVault(fileRef.current), null, 2), [])

  const exportEncrypted = useCallback(async (password: string) => {
    const s = sessionRef.current; const f = fileRef.current
    if (!s || !f) throw new Error('Sblocca prima la cassaforte.')
    const live = (l: Entry[], scope: BackupEntry['scope']) => l.filter((e) => !e.deleted).map((e) => ({ ...e, scope }))
    const entries = [...live(s.common.entries, 'common'), ...Object.values(s.groups).flatMap((g) => live(g.data.entries, 'shared')), ...live(s.personal.entries, 'personal')]
    const categories = s.common.categories.filter((c) => !c.deleted).map((c) => ({ id: c.id, name: c.name }))
    return JSON.stringify(await makeBackup({ houseName: f.houseName, exportedAt: Date.now(), categories, entries }, password), null, 2)
  }, [])

  const resetLocal = useCallback(async () => { await disconnect() }, [disconnect])

  const isOwner = meta.mode === 'local' || (!!user && !!meta.ownerEmail && user.email === meta.ownerEmail)

  const value = useMemo<Ctx>(() => ({
    ready, meta, file, session, locked: !!file && !session, status, statusMessage, user, config, setConfig, prefs, setPrefs, isOwner,
    meId: meta.memberId, offlineSkipped, setOfflineSkipped, lockReason, notice, setNotice,
    connect, reconnect, createHouse, createLocal, upgradeToDrive, joinHouse, disconnect, unlock, lock,
    addEntry, updateEntry, deleteEntry, importEntries, saveCategory, deleteCategory,
    shareWith, removeFamilyMember, listDriveAccess, revokeDriveAccess, renameHouse, changeFamilyPw, changePersonalPw, exportBackup, exportEncrypted, syncNow, resetLocal,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ready, meta, file, session, status, statusMessage, user, config, prefs, isOwner, offlineSkipped, lockReason, notice])

  return <C.Provider value={value}>{children}</C.Provider>
}

export { MEMBER_COLORS }
