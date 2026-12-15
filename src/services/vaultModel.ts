/**
 * Modello della cassaforte: creazione, sblocco, cifratura a blocchi e unione (merge) tra copie.
 *
 * Struttura del file (`family-vault-db.enc.json`):
 * - `common`: blocco cifrato con la Password di Famiglia → categorie + voci comuni;
 * - `members[]`: elenco in chiaro (id, nome, email…) e, per ciascun membro, il suo blocco personale
 *   cifrato con una chiave derivata dalla SUA password personale (indipendente da quella di famiglia).
 *
 * - `shared[]`: gruppi di condivisione con alcuni membri. Ogni gruppo ha una chiave casuale, cifrata per ciascuno dei suoi
 *   membri con la sua chiave pubblica (ECDH P-256); la chiave privata sta nel blocco personale del membro.
 *
 * Regola d'oro del merge: un dispositivo decifra solo il blocco comune e il proprio blocco personale.
 * I blocchi personali degli altri vengono copiati byte per byte, mai ricostruiti.
 */
import {
  DecryptError, decryptJson, deriveKey, encryptJson, importGroupKey, importPrivateKey, newGroupKey, newKdf, newKeyPair, uid, unwrapGroupKey, wrapGroupKey,
} from './cryptoService'
import { mergeEntryCopies } from '../lib/history'
import {
  GENERAL_CATEGORY_ID, type Block, type Category, type CommonData, type Entry, type Kdf, type KeyPairRec, type MemberRec,
  type PersonalData, type Sealed, type SharedData, type SharedRec, type VaultFile,
} from '../types'

export const VAULT_SCHEMA = 'family-vault'
export const MEMBER_COLORS = ['#c9692a', '#e0a93e', '#5b6577', '#2a8f78', '#c0506a', '#3f87b8']
export const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦉', '🐙', '🐝', '🦄']

/** Password di famiglia o personale sbagliata. `which` dice quale. */
export class UnlockError extends Error {
  constructor(public which: 'common' | 'personal') {
    super(which === 'common' ? 'Password di Famiglia errata.' : 'Password personale errata.')
    this.name = 'UnlockError'
  }
}
/** Per sbloccare serve (una volta) la Password di Famiglia: primo accesso con questa versione, oppure è stata cambiata. */
export class FamilyNeededError extends Error {
  constructor() { super('Inserisci la Password di Famiglia: serve solo questa volta, poi basterà la tua password personale.'); this.name = 'FamilyNeededError' }
}
/** Il blocco è stato cifrato con un'altra chiave (password cambiata altrove): serve reinserire la password. */
export class KeyMismatchError extends Error {
  constructor(public which: 'common' | 'personal') {
    super(which === 'common' ? 'La Password di Famiglia è stata cambiata: inserisci quella nuova.' : 'La password personale è stata cambiata: inseriscila di nuovo.')
    this.name = 'KeyMismatchError'
  }
}

export interface HeldKey { key: CryptoKey; kdf: Kdf }
export interface GroupState { key: CryptoKey; data: SharedData }

/** Stato sbloccato: chiavi e dati in chiaro. Esiste solo in memoria e viene buttato al blocco. */
export interface Session {
  memberId: string
  commonKey: HeldKey
  personalKey: HeldKey
  common: CommonData
  personal: PersonalData
  /** chiavi private (per chiave pubblica) con cui aprire le chiavi dei gruppi */
  privs: Record<string, CryptoKey>
  /** gruppi di condivisione di cui faccio parte, già aperti */
  groups: Record<string, GroupState>
}

const aadCommon = (vaultId: string) => `fv1|common|${vaultId}`
const aadPersonal = (vaultId: string, memberId: string) => `fv1|personal|${vaultId}|${memberId}`
const aadShared = (vaultId: string, groupId: string) => `fv1|shared|${vaultId}|${groupId}`
const aadWrap = (vaultId: string, groupId: string, memberId: string) => `fv1|wrap|${vaultId}|${groupId}|${memberId}`

/* ---------- utilità ---------- */
/** JSON canonico (chiavi ordinate) per confrontare il contenuto. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`
  }
  return JSON.stringify(v)
}

interface Rec { id: string; updatedAt: number; deleted?: boolean }
/** Unione per record: vince l'`updatedAt` più recente; a parità, scelta deterministica. Le cancellazioni sono tombstone. */
export function mergeRecords<T extends Rec>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>()
  for (const r of [...a, ...b]) {
    const cur = map.get(r.id)
    if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && canon(r) > canon(cur))) map.set(r.id, r)
  }
  return [...map.values()].sort((x, y) => (x.id < y.id ? -1 : 1))
}

/** Come mergeRecords, ma per le voci: la copia che perde lascia la sua versione (e la sua cronologia) nella cronologia di quella che vince. */
export function mergeEntries(a: Entry[], b: Entry[]): Entry[] {
  const won = mergeRecords(a, b)
  const all = new Map<string, Entry[]>()
  for (const e of [...a, ...b]) all.set(e.id, [...(all.get(e.id) ?? []), e])
  return won.map((w) => (all.get(w.id) ?? []).reduce((acc, x) => (x === w ? acc : mergeEntryCopies(acc, x)), w))
}

export const mergeCommon = (a: CommonData, b: CommonData): CommonData => ({
  categories: mergeRecords(a.categories, b.categories),
  entries: mergeEntries(a.entries, b.entries),
})
/** Le chiavi private non si buttano mai (servono ad aprire i gruppi creati per ciascuna): unione, la più vecchia per prima. */
export function mergeKeys(a: KeyPairRec[] = [], b: KeyPairRec[] = []): KeyPairRec[] {
  const map = new Map<string, KeyPairRec>()
  for (const k of [...a, ...b]) if (!map.has(k.pub)) map.set(k.pub, k)
  return [...map.values()].sort((x, y) => x.at - y.at || (x.pub < y.pub ? -1 : 1))
}
export const mergePersonal = (a: PersonalData, b: PersonalData): PersonalData => {
  const family = !a.family ? b.family : !b.family ? a.family : b.family.at > a.family.at ? b.family : a.family
  const keys = mergeKeys(a.keys, b.keys)
  const out: PersonalData = { entries: mergeEntries(a.entries, b.entries) }
  if (family) out.family = family
  if (keys.length) out.keys = keys
  return out
}
export const mergeShared = (a: SharedData, b: SharedData): SharedData => ({ entries: mergeEntries(a.entries, b.entries) })

export function defaultCategories(now = Date.now()): Category[] {
  const c = (id: string, name: string, icon: string, color: string): Category => ({ id, name, icon, color, updatedAt: now })
  return [
    c(GENERAL_CATEGORY_ID, 'Generale', 'Folder', '#5b6577'),
    c('streaming', 'Streaming & Abbonamenti', 'Tv', '#8a5fa8'),
    c('utilities', 'Utenze & Casa', 'Home', '#e0a93e'),
    c('finance', 'Finanza & Banche', 'Landmark', '#2a8f78'),
    c('social', 'Social & Email', 'AtSign', '#3f87b8'),
    c('wifi', 'Wi-Fi & Dispositivi', 'Wifi', '#c9692a'),
  ]
}

export function tombstoneEntry(e: Entry, now = Date.now()): Entry {
  return { id: e.id, title: '', categoryId: GENERAL_CATEGORY_ID, username: '', password: '', url: '', notes: '', createdBy: e.createdBy, createdAt: e.createdAt, updatedAt: now, deleted: true }
}
export function tombstoneCategory(c: Category, now = Date.now()): Category {
  return { id: c.id, name: '', icon: 'Folder', color: '#5b6577', updatedAt: now, deleted: true }
}

/** Solo chi ha creato una voce comune (o il Capofamiglia) può modificarla o eliminarla. */
export const canEditCommon = (e: Entry, memberId: string, isOwner: boolean): boolean => isOwner || e.createdBy === memberId

/* ---------- blocchi ---------- */
async function sealBlock(held: HeldKey, data: unknown, aad: string, rev: number): Promise<Block> {
  const { iv, ct } = await encryptJson(held.key, data, aad)
  return { rev, updatedAt: Date.now(), kdf: held.kdf, iv, ct }
}

async function openBlock<T>(block: Block, held: HeldKey, aad: string, which: 'common' | 'personal'): Promise<T> {
  if (block.kdf.salt !== held.kdf.salt || block.kdf.iter !== held.kdf.iter) throw new KeyMismatchError(which)
  try { return await decryptJson<T>(held.key, block, aad) } catch (e) {
    if (e instanceof DecryptError) throw new KeyMismatchError(which)
    throw e
  }
}

const sameBlock = (a: Sealed, b: Sealed) => a.iv === b.iv && a.ct === b.ct
/** Tra due blocchi che non si possono leggere: vince il `rev` più alto, poi il più recente, poi un confronto deterministico. */
function pickBlock<B extends Sealed>(a: B, b: B): B {
  if (a.rev !== b.rev) return a.rev > b.rev ? a : b
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  return a.iv >= b.iv ? a : b
}

/** Unisce due copie leggibili di un blocco: se l'unione coincide con la copia vincente non si ricifra nulla. */
async function mergeSealed<T, B extends Sealed>(a: B, b: B, open: (x: B) => Promise<T>, seal: (data: T, rev: number) => Promise<B>, merge: (x: T, y: T) => T): Promise<{ block: B; data: T }> {
  if (sameBlock(a, b)) return { block: a, data: await open(a) }
  const [da, db] = await Promise.all([open(a), open(b)])
  const merged = merge(da, db)
  const winner = pickBlock(a, b)
  const winnerData = winner === a ? da : db
  if (canon(merged) === canon(winnerData)) return { block: winner, data: merged } // niente da riscrivere
  return { block: await seal(merged, Math.max(a.rev, b.rev) + 1), data: merged }
}
const mergeReadable = <T>(a: Block, b: Block, held: HeldKey, aad: string, which: 'common' | 'personal', merge: (x: T, y: T) => T) =>
  mergeSealed<T, Block>(a, b, (x) => openBlock<T>(x, held, aad, which), (d, rev) => sealBlock(held, d, aad, rev), merge)

/* ---------- gruppi di condivisione ---------- */
async function sealShared(key: CryptoKey, data: SharedData, aad: string, rev: number): Promise<Sealed> {
  const { iv, ct } = await encryptJson(key, data, aad)
  return { rev, updatedAt: Date.now(), iv, ct }
}
const openShared = (block: Sealed, key: CryptoKey, aad: string) => decryptJson<SharedData>(key, block, aad)

/** Importa le chiavi private del blocco personale, indicizzate per chiave pubblica. */
export async function importPrivs(keys: KeyPairRec[] = []): Promise<Record<string, CryptoKey>> {
  const out: Record<string, CryptoKey> = {}
  for (const k of keys) { try { out[k.pub] = await importPrivateKey(k.priv) } catch { /* chiave rovinata: si salta */ } }
  return out
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|')

/** La chiave di un gruppo per me, se ne faccio parte e ho la chiave privata giusta. */
async function groupKeyFor(file: VaultFile, g: SharedRec, memberId: string, privs: Record<string, CryptoKey>): Promise<CryptoKey | null> {
  const w = g.members.includes(memberId) ? g.keys[memberId] : undefined
  const priv = w && privs[w.to]
  if (!w || !priv) return null
  try { return await unwrapGroupKey(w, priv, aadWrap(file.vaultId, g.id, memberId)) } catch { return null }
}

/** Apre tutti i gruppi di cui faccio parte. Le chiavi già aperte (`known`) si riusano. Un gruppo illeggibile si salta. */
export async function openGroups(file: VaultFile, memberId: string, privs: Record<string, CryptoKey>, known: Record<string, GroupState> = {}): Promise<Record<string, GroupState>> {
  const out: Record<string, GroupState> = {}
  for (const g of file.shared ?? []) {
    const key = known[g.id]?.key ?? await groupKeyFor(file, g, memberId, privs)
    if (!key) continue
    try { out[g.id] = { key, data: g.block ? await openShared(g.block, key, aadShared(file.vaultId, g.id)) : { entries: [] } } } catch { /* blocco alterato: si salta */ }
  }
  return out
}

/** Il gruppo che ho già aperto con esattamente questi membri, se c'è. */
export function findGroup(file: VaultFile, s: Session, members: string[]): string | null {
  const g = (file.shared ?? []).filter((x) => s.groups[x.id] && sameSet(x.members, members)).sort((x, y) => (x.id < y.id ? -1 : 1))[0]
  return g ? g.id : null
}

/** Membri che non possono ancora ricevere voci condivise (non sono entrati con questa versione: manca la chiave pubblica). */
export const withoutKey = (file: VaultFile, ids: string[]): MemberRec[] => file.members.filter((m) => ids.includes(m.id) && !m.deleted && !m.pub)

/**
 * Crea un gruppo di condivisione per questi membri (me compreso): chiave casuale cifrata per ciascuno con la sua chiave pubblica.
 * Restituisce il file con il gruppo (ancora senza voci) e la sessione che lo ha già aperto.
 */
export async function createGroup(file: VaultFile, s: Session, memberIds: string[]): Promise<{ file: VaultFile; session: Session; groupId: string }> {
  const ids = [...new Set([s.memberId, ...memberIds])].sort()
  const recs = ids.map((id) => file.members.find((m) => m.id === id && !m.deleted))
  if (recs.some((m) => !m)) throw new Error('Uno dei familiari scelti non fa più parte della famiglia.')
  const missing = recs.filter((m) => !m!.pub)
  if (missing.length) throw new Error(`${missing.map((m) => m!.name).join(', ')} deve prima entrare una volta nell'app aggiornata.`)
  const id = uid('g')
  const raw = newGroupKey()
  const keys: Record<string, SharedRec['keys'][string]> = {}
  for (const m of recs) keys[m!.id] = await wrapGroupKey(raw, m!.pub!, aadWrap(file.vaultId, id, m!.id))
  const key = await importGroupKey(raw)
  raw.fill(0)
  const g: SharedRec = { id, members: ids, keys, block: null, createdBy: s.memberId, updatedAt: Date.now() }
  return {
    file: { ...file, version: 2, shared: [...(file.shared ?? []), g], lastUpdated: Date.now() },
    session: { ...s, groups: { ...s.groups, [id]: { key, data: { entries: [] } } } },
    groupId: id,
  }
}

/* ---------- creazione ---------- */
export interface NewMember { id?: string; name: string; email: string; color?: string; avatar?: string }

export function makeMember(m: NewMember, index = 0): MemberRec {
  return {
    id: m.id ?? uid('m'), name: m.name.trim() || m.email.split('@')[0], email: m.email.trim().toLowerCase(),
    color: m.color ?? MEMBER_COLORS[index % MEMBER_COLORS.length], avatar: m.avatar ?? AVATARS[index % AVATARS.length],
    updatedAt: Date.now(), personal: null,
  }
}

export async function createVault(houseName: string, owner: NewMember, familyPassword: string, personalSecret: string): Promise<{ file: VaultFile; session: Session }> {
  const vaultId = uid('v')
  const member = makeMember(owner)
  const ckdf = newKdf(); const pkdf = newKdf()
  const [ckey, pkey] = await Promise.all([deriveKey(familyPassword, ckdf), deriveKey(personalSecret, pkdf)])
  const commonKey: HeldKey = { key: ckey, kdf: ckdf }
  const personalKey: HeldKey = { key: pkey, kdf: pkdf }
  const common: CommonData = { categories: defaultCategories(), entries: [] }
  const kp = await newKeyPair()
  const personal: PersonalData = { entries: [], family: { pw: familyPassword, at: Date.now() }, keys: [kp] }
  member.pub = kp.pub
  member.personal = await sealBlock(personalKey, personal, aadPersonal(vaultId, member.id), 1)
  const file: VaultFile = {
    schema: VAULT_SCHEMA, version: 1, vaultId, houseName: houseName.trim() || 'La nostra famiglia', lastUpdated: Date.now(),
    common: await sealBlock(commonKey, common, aadCommon(vaultId), 1),
    members: [member],
  }
  return { file, session: { memberId: member.id, commonKey, personalKey, common, personal, privs: await importPrivs(personal.keys), groups: {} } }
}

export function parseVault(json: unknown): VaultFile {
  const f = json as Partial<VaultFile> | null
  if (!f || f.schema !== VAULT_SCHEMA || (f.version !== 1 && f.version !== 2) || typeof f.vaultId !== 'string' || !f.common || !Array.isArray(f.members)) {
    throw new Error('File non valido: non è una cassaforte Password Duo.')
  }
  return f as VaultFile
}

/* ---------- sblocco ---------- */
export interface UnlockResult {
  file: VaultFile
  session: Session
  /** true se è stata creata ora la password personale del membro */
  setup: boolean
  /** true se il blocco personale va ricifrato (si è appena ricordata la Password di Famiglia o si è creata la chiave per le condivisioni) */
  resealPersonal: boolean
  /** chiave pubblica da pubblicare nell'elenco membri (se manca o è diversa), altrimenti null */
  publishPub: string | null
}

/** Assicura che il blocco personale abbia una chiave per le condivisioni. */
async function ensureKeys(personal: PersonalData): Promise<{ personal: PersonalData; created: boolean }> {
  if (personal.keys?.length) return { personal, created: false }
  return { personal: { ...personal, keys: [await newKeyPair()] }, created: true }
}

export function setMemberPub(file: VaultFile, memberId: string, pub: string): VaultFile {
  const m = file.members.find((x) => x.id === memberId && !x.deleted)
  if (!m || m.pub === pub) return file
  return upsertMember(file, { ...m, pub, updatedAt: Date.now() })
}

/**
 * Sblocca con la password personale. La Password di Famiglia è ricordata dentro il blocco personale (cifrato):
 * si chiede solo al primo accesso o quando il Capofamiglia la cambia (`FamilyNeededError`), poi viene ricordata.
 * Se il membro non ha ancora un blocco personale (primo accesso dopo l'invito), lo crea con la password data.
 */
export async function unlockVault(file: VaultFile, memberId: string, familyPassword: string, personalSecret: string): Promise<UnlockResult> {
  const rec = file.members.find((m) => m.id === memberId && !m.deleted)
  if (!rec) throw new Error('Membro non trovato nella cassaforte.')
  if (!rec.personal && !familyPassword) throw new FamilyNeededError()
  const pkdf = rec.personal ? rec.personal.kdf : newKdf()
  // con la Password di Famiglia già digitata le due derivazioni (lente apposta) vanno in parallelo
  const [pkey, typed] = await Promise.all([deriveKey(personalSecret, pkdf), familyPassword ? deriveKey(familyPassword, file.common.kdf) : Promise.resolve(null)])
  const personalKey: HeldKey = { key: pkey, kdf: pkdf }
  const openCommon = async (key: CryptoKey) => { try { return await decryptJson<CommonData>(key, file.common, aadCommon(file.vaultId)) } catch { return null } }

  if (!rec.personal) {
    const common = await openCommon(typed!)
    if (!common) throw new UnlockError('common')
    const kp = await newKeyPair()
    const personal: PersonalData = { entries: [], family: { pw: familyPassword, at: Date.now() }, keys: [kp] }
    const block = await sealBlock(personalKey, personal, aadPersonal(file.vaultId, rec.id), 1)
    const next = { ...file, lastUpdated: Date.now(), members: file.members.map((m) => (m.id === rec.id ? { ...m, personal: block, pub: kp.pub, updatedAt: Date.now() } : m)) }
    const privs = await importPrivs(personal.keys)
    return { file: next, session: { memberId, commonKey: { key: typed!, kdf: file.common.kdf }, personalKey, common, personal, privs, groups: {} }, setup: true, resealPersonal: false, publishPub: null }
  }

  let personal: PersonalData
  try { personal = await decryptJson<PersonalData>(pkey, rec.personal, aadPersonal(file.vaultId, rec.id)) } catch { throw new UnlockError('personal') }
  let ckey: CryptoKey; let common: CommonData | null; let used: string
  if (typed) {
    ckey = typed; used = familyPassword; common = await openCommon(typed)
    if (!common) throw new UnlockError('common')
  } else {
    if (!personal.family?.pw) throw new FamilyNeededError()
    used = personal.family.pw; ckey = await deriveKey(used, file.common.kdf); common = await openCommon(ckey)
    if (!common) throw new FamilyNeededError() // cambiata dal Capofamiglia
  }
  const rememberFamily = personal.family?.pw !== used
  if (rememberFamily) personal = { ...personal, family: { pw: used, at: Date.now() } }
  const k = await ensureKeys(personal)
  personal = k.personal
  const privs = await importPrivs(personal.keys)
  const pub = personal.keys![0].pub
  const groups = await openGroups(file, memberId, privs)
  return {
    file, session: { memberId, commonKey: { key: ckey, kdf: file.common.kdf }, personalKey, common, personal, privs, groups },
    setup: false, resealPersonal: rememberFamily || k.created, publishPub: rec.pub === pub ? null : pub,
  }
}

/** Ricostruisce i dati in chiaro da un file usando le chiavi già in memoria (dopo aver adottato la copia di Drive). */
export async function reopen(file: VaultFile, held: Pick<Session, 'memberId' | 'commonKey' | 'personalKey' | 'privs' | 'groups'>): Promise<Session> {
  const rec = file.members.find((m) => m.id === held.memberId && !m.deleted)
  if (!rec) throw new Error('Non fai più parte di questa cassaforte.')
  if (!rec.personal) throw new KeyMismatchError('personal')
  const [common, personal] = await Promise.all([
    openBlock<CommonData>(file.common, held.commonKey, aadCommon(file.vaultId), 'common'),
    openBlock<PersonalData>(rec.personal, held.personalKey, aadPersonal(file.vaultId, rec.id), 'personal'),
  ])
  const privs = { ...held.privs, ...await importPrivs(personal.keys) }
  return { ...held, common, personal, privs, groups: await openGroups(file, held.memberId, privs, held.groups) }
}

/* ---------- scrittura ---------- */
/** Ricifra il blocco comune e/o il proprio blocco personale con i dati correnti della sessione. */
export interface SealParts { common?: boolean; personal?: boolean; groups?: string[] }
export async function sealFile(file: VaultFile, s: Session, parts: SealParts): Promise<VaultFile> {
  const now = Date.now()
  let common = file.common
  if (parts.common) common = await sealBlock(s.commonKey, s.common, aadCommon(file.vaultId), file.common.rev + 1)
  let members = file.members
  if (parts.personal) {
    const mine = file.members.find((m) => m.id === s.memberId)
    const block = await sealBlock(s.personalKey, s.personal, aadPersonal(file.vaultId, s.memberId), (mine?.personal?.rev ?? 0) + 1)
    members = file.members.map((m) => (m.id === s.memberId ? { ...m, personal: block, updatedAt: now } : m))
  }
  let shared = file.shared
  if (parts.groups?.length && shared) {
    const next: SharedRec[] = []
    for (const g of shared) {
      const st = parts.groups.includes(g.id) ? s.groups[g.id] : undefined
      next.push(st ? { ...g, block: await sealShared(st.key, st.data, aadShared(file.vaultId, g.id), (g.block?.rev ?? 0) + 1), updatedAt: now } : g)
    }
    shared = next
  }
  return shared ? { ...file, common, members, shared, lastUpdated: now } : { ...file, common, members, lastUpdated: now }
}

/** Cambia la Password di Famiglia: nuovo salt, nuova chiave, blocco comune ricifrato. */
export async function changeFamilyPassword(file: VaultFile, s: Session, newPassword: string): Promise<{ file: VaultFile; session: Session }> {
  const kdf = newKdf()
  const session: Session = { ...s, commonKey: { key: await deriveKey(newPassword, kdf), kdf }, personal: { ...s.personal, family: { pw: newPassword, at: Date.now() } } }
  return { file: await sealFile(file, session, { common: true, personal: true }), session }
}

/** Cambia la password personale del membro: nuovo salt, nuova chiave, blocco personale ricifrato. */
export async function changePersonalSecret(file: VaultFile, s: Session, newSecret: string): Promise<{ file: VaultFile; session: Session }> {
  const kdf = newKdf()
  const session: Session = { ...s, personalKey: { key: await deriveKey(newSecret, kdf), kdf } }
  return { file: await sealFile(file, session, { personal: true }), session }
}

/** Verifica una password personale senza modificare nulla (per conferme sensibili). */
export async function verifyPersonalSecret(file: VaultFile, memberId: string, secret: string): Promise<boolean> {
  const rec = file.members.find((m) => m.id === memberId)
  if (!rec?.personal) return false
  try { await decryptJson(await deriveKey(secret, rec.personal.kdf), rec.personal, aadPersonal(file.vaultId, memberId)); return true } catch { return false }
}

/* ---------- elenco membri ---------- */
export const activeMembers = (f: VaultFile): MemberRec[] => f.members.filter((m) => !m.deleted)

/** Il nome da mostrare per un account Google: il nome dell'account, o la parte dell'email prima della @ se Google non lo dà. */
export const googleName = (u: { name?: string; email: string }): string => (u.name ?? '').trim().replace(/\s+/g, ' ') || u.email.split('@')[0]

/** Allinea il nome di un membro a quello del suo account Google. Restituisce lo stesso file se non cambia nulla. */
export function syncMemberName(file: VaultFile, memberId: string, name: string): VaultFile {
  const m = file.members.find((x) => x.id === memberId && !x.deleted)
  const next = name.trim()
  if (!m || !next || m.name === next) return file
  return upsertMember(file, { ...m, name: next, updatedAt: Date.now() })
}

export function upsertMember(file: VaultFile, m: MemberRec): VaultFile {
  const exists = file.members.some((x) => x.id === m.id)
  return { ...file, lastUpdated: Date.now(), members: exists ? file.members.map((x) => (x.id === m.id ? m : x)) : [...file.members, m] }
}

/** Rimuove il membro dall'elenco (tombstone) e butta il suo blocco personale. */
export function removeMember(file: VaultFile, id: string): VaultFile {
  const now = Date.now()
  return { ...file, lastUpdated: now, members: file.members.map((m) => (m.id === id ? { ...m, deleted: true, personal: null, updatedAt: now } : m)) }
}

/* ---------- merge tra due copie del file ---------- */
function mergeMemberRec(a: MemberRec, b: MemberRec): MemberRec {
  // a parità di istante la rimozione vince (un membro rimosso non deve risorgere)
  const newer = a.updatedAt !== b.updatedAt ? (a.updatedAt > b.updatedAt ? a : b)
    : !!a.deleted !== !!b.deleted ? (a.deleted ? a : b)
    : canon({ ...a, personal: null }) >= canon({ ...b, personal: null }) ? a : b
  if (newer.deleted) return { ...newer, personal: null }
  // il blocco personale viaggia per conto suo: vince il più recente (rev), mai ricostruito
  const personal = a.personal && b.personal ? pickBlock(a.personal, b.personal) : (a.personal ?? b.personal ?? null)
  // la chiave pubblica non si perde se una copia (anche di una versione vecchia dell'app) non la conosce
  const pub = newer.pub ?? (newer === a ? b.pub : a.pub)
  return pub ? { ...newer, personal, pub } : { ...newer, personal }
}

/**
 * Unisce due copie del file. Con una sessione sbloccata unisce anche il contenuto del blocco comune e del
 * proprio blocco personale; senza, sceglie blocco per blocco la copia più recente (solo se non si deve fondere).
 */
export async function mergeFiles(local: VaultFile, remote: VaultFile, session: Session | null): Promise<{ file: VaultFile; session: Session | null }> {
  if (local.vaultId !== remote.vaultId) throw new Error('Il file su Drive è un\'altra cassaforte.')
  const byId = new Map<string, MemberRec>()
  for (const m of [...local.members, ...remote.members]) {
    const cur = byId.get(m.id)
    byId.set(m.id, cur ? mergeMemberRec(cur, m) : m)
  }
  const members = [...byId.values()].sort((x, y) => (x.id < y.id ? -1 : 1))
  const newer = local.lastUpdated >= remote.lastUpdated ? local : remote
  let common = pickBlock(local.common, remote.common)
  let next: Session | null = session
  if (session) {
    const c = await mergeReadable<CommonData>(local.common, remote.common, session.commonKey, aadCommon(local.vaultId), 'common', mergeCommon)
    common = c.block
    const mineL = local.members.find((m) => m.id === session.memberId)?.personal
    const mineR = remote.members.find((m) => m.id === session.memberId)?.personal
    let personalData = session.personal
    if (mineL && mineR) {
      const p = await mergeReadable<PersonalData>(mineL, mineR, session.personalKey, aadPersonal(local.vaultId, session.memberId), 'personal', mergePersonal)
      personalData = p.data
      const i = members.findIndex((m) => m.id === session.memberId)
      if (i >= 0) members[i] = { ...members[i], personal: p.block }
    }
    next = { ...session, common: c.data, personal: personalData }
  }
  // gruppi di condivisione: si uniscono per id; i propri si fondono nel contenuto, gli altri si copiano così come sono
  const groups = new Map<string, { l?: SharedRec; r?: SharedRec }>()
  for (const g of local.shared ?? []) groups.set(g.id, { l: g })
  for (const g of remote.shared ?? []) groups.set(g.id, { ...groups.get(g.id), r: g })
  const shared: SharedRec[] = []
  const open: Record<string, GroupState> = {}
  for (const [id, { l, r }] of [...groups.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const base = l && r ? { ...(l.updatedAt >= r.updatedAt ? l : r), keys: { ...r.keys, ...l.keys } } : (l ?? r)!
    let block = l?.block && r?.block ? pickBlock(l.block, r.block) : (l?.block ?? r?.block ?? null)
    if (next) {
      const key = next.groups[id]?.key ?? await groupKeyFor(local, base, next.memberId, next.privs)
      if (key) {
        const aad = aadShared(local.vaultId, id)
        try {
          if (l?.block && r?.block) {
            const m = await mergeSealed<SharedData, Sealed>(l.block, r.block, (x) => openShared(x, key, aad), (d, rev) => sealShared(key, d, aad, rev), mergeShared)
            block = m.block; open[id] = { key, data: m.data }
          } else open[id] = { key, data: block ? await openShared(block, key, aad) : { entries: [] } }
        } catch { /* blocco alterato: si tiene la copia più recente */ }
      }
    }
    shared.push({ ...base, block })
  }
  if (next) next = { ...next, groups: open }
  const out: VaultFile = { ...newer, houseName: newer.houseName, common, members, lastUpdated: Math.max(local.lastUpdated, remote.lastUpdated) }
  if (shared.length) { out.shared = shared; out.version = 2 }
  return { file: out, session: next }
}

/**
 * Recupera le modifiche non sincronizzate di una copia locale messa da parte (perché una password è cambiata altrove).
 * Ogni blocco si prova per conto suo con le chiavi di ORA: quello la cui chiave non è cambiata si apre e viene unito;
 * l'altro, cifrato con la chiave vecchia, non è recuperabile.
 */
export async function recoverFromStash(stash: VaultFile, s: Session): Promise<{ session: Session; common: boolean; personal: boolean; groups: string[] }> {
  let next = s; let common = false; let personal = false
  try {
    const d = await openBlock<CommonData>(stash.common, s.commonKey, aadCommon(stash.vaultId), 'common')
    const m = mergeCommon(s.common, d)
    if (canon(m) !== canon(s.common)) { next = { ...next, common: m }; common = true }
  } catch { /* chiave vecchia: non recuperabile */ }
  const mine = stash.members.find((m) => m.id === s.memberId)?.personal
  if (mine) {
    try {
      const d = await openBlock<PersonalData>(mine, s.personalKey, aadPersonal(stash.vaultId, s.memberId), 'personal')
      const m = mergePersonal(next.personal, d)
      if (canon(m) !== canon(next.personal)) { next = { ...next, personal: m }; personal = true }
    } catch { /* idem */ }
  }
  // gruppi: la chiave di un gruppo non cambia mai, quindi le voci condivise si recuperano sempre
  const groups: string[] = []
  for (const g of stash.shared ?? []) {
    const st = next.groups[g.id]
    if (!st || !g.block) continue
    try {
      const d = await openShared(g.block, st.key, aadShared(stash.vaultId, g.id))
      const m = mergeShared(st.data, d)
      if (canon(m) !== canon(st.data)) { next = { ...next, groups: { ...next.groups, [g.id]: { ...st, data: m } } }; groups.push(g.id) }
    } catch { /* blocco alterato */ }
  }
  return { session: next, common, personal, groups }
}

/** Le due copie hanno lo stesso contenuto? (per sapere se serve caricare) */
const sharedSig = (f: VaultFile) => canon((f.shared ?? []).map((g) => ({ ...g, block: g.block ? { iv: g.block.iv, ct: g.block.ct } : null })).sort((x, y) => (x.id < y.id ? -1 : 1)))
export const sameFile = (a: VaultFile, b: VaultFile): boolean =>
  a.houseName === b.houseName && a.version === b.version && sharedSig(a) === sharedSig(b) && sameBlock(a.common, b.common) && a.members.length === b.members.length &&
  canon(a.members.map((m) => ({ ...m, personal: m.personal ? { iv: m.personal.iv, ct: m.personal.ct } : null })).sort((x, y) => (x.id < y.id ? -1 : 1))) ===
  canon(b.members.map((m) => ({ ...m, personal: m.personal ? { iv: m.personal.iv, ct: m.personal.ct } : null })).sort((x, y) => (x.id < y.id ? -1 : 1)))
