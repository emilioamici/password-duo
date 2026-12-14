/**
 * Sblocco con impronta digitale o Face ID (passkey WebAuthn con l'estensione PRF).
 *
 * Come funziona:
 * - all'attivazione si crea una passkey sul dispositivo (Face ID / Touch ID su iPhone, impronta o blocco schermo su Android);
 * - l'estensione PRF fa calcolare all'autenticatore un segreto di 32 byte, legato alla passkey e a un salt casuale,
 *   che si ottiene SOLO dopo la verifica biometrica dell'utente;
 * - da quel segreto (HKDF-SHA256) si ricava una chiave AES-GCM che cifra la password personale (la Password di Famiglia è già
 *   ricordata dentro il blocco personale cifrato); il risultato resta
 *   solo su questo dispositivo (localStorage). Senza la passkey e la verifica dell'utente non si apre.
 * La password personale resta la via di riserva: se cambia o la passkey non c'è più, si torna a digitarla.
 */
import { b64, randomBytes, unb64 } from '../services/cryptoService'
import type { Platform } from './platform'

const KEY = 'pwduo:bio'
const INFO = new TextEncoder().encode('password-duo/bio/v1')
const enc = new TextEncoder()
const dec = new TextDecoder()

export interface BioRecord {
  v: 1
  vaultId: string
  memberId: string
  /** id della passkey (base64) */
  credId: string
  /** salt per la PRF (base64, 32 byte) */
  salt: string
  iv: string
  ct: string
}

export interface BioSecrets { personal: string }

export class BioError extends Error {
  constructor(message: string) { super(message); this.name = 'BioError' }
}

/** Nome dello sblocco da mostrare, secondo il dispositivo. */
export function bioName(p: Platform): string {
  return p === 'ios' ? 'Face ID' : p === 'android' ? 'impronta' : 'sblocco del dispositivo'
}

/** True se il browser ha WebAuthn con un autenticatore del dispositivo che verifica l'utente (biometria o PIN). */
export async function bioAvailable(): Promise<boolean> {
  try {
    if (!window.isSecureContext || typeof PublicKeyCredential === 'undefined') return false
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch { return false }
}

/* ---------- registro locale ---------- */
export function getBio(vaultId?: string, memberId?: string): BioRecord | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as BioRecord
    if (r?.v !== 1 || !r.credId || !r.salt || !r.iv || !r.ct) return null
    if (vaultId !== undefined && r.vaultId !== vaultId) return null
    if (memberId !== undefined && r.memberId !== memberId) return null
    return r
  } catch { return null }
}
export function clearBio(): void { try { localStorage.removeItem(KEY) } catch { /* noop */ } }
function saveBio(r: BioRecord): void { localStorage.setItem(KEY, JSON.stringify(r)) }

/* ---------- cifratura con il segreto PRF (testabile senza autenticatore) ---------- */
const aad = (vaultId: string, memberId: string) => enc.encode(`pwduo-bio|${vaultId}|${memberId}`)

async function wrapKey(prf: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (prf.byteLength < 32) throw new BioError('Segreto biometrico non valido.')
  const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function sealSecrets(prf: Uint8Array<ArrayBuffer>, s: BioSecrets, vaultId: string, memberId: string): Promise<{ iv: string; ct: string }> {
  const key = await wrapKey(prf)
  const iv = randomBytes(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(vaultId, memberId) }, key, enc.encode(JSON.stringify({ p: s.personal }))))
  return { iv: b64(iv), ct: b64(ct) }
}

export async function openSecrets(prf: Uint8Array<ArrayBuffer>, r: Pick<BioRecord, 'iv' | 'ct' | 'vaultId' | 'memberId'>): Promise<BioSecrets> {
  const key = await wrapKey(prf)
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(r.iv), additionalData: aad(r.vaultId, r.memberId) }, key, unb64(r.ct))
    const o = JSON.parse(dec.decode(plain)) as { p: string }
    return { personal: o.p }
  } catch { throw new BioError('Non riesco ad aprire la password salvata: riattiva lo sblocco in Impostazioni.') }
}

/* ---------- WebAuthn ---------- */
type PrfOut = { enabled?: boolean; results?: { first?: BufferSource } }
const prfOf = (c: PublicKeyCredential): PrfOut | undefined => (c.getClientExtensionResults() as { prf?: PrfOut }).prf
const toBytes = (b: BufferSource): Uint8Array<ArrayBuffer> => {
  const src = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
  const out = new Uint8Array(new ArrayBuffer(src.byteLength)); out.set(src); return out
}

function friendly(e: unknown): Error {
  if (e instanceof BioError) return e
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'AbortError') return new BioError('Operazione annullata.')
  if (name === 'InvalidStateError') return new BioError('Su questo dispositivo esiste già una passkey per questa cassaforte: riprova.')
  if (name === 'SecurityError') return new BioError('Lo sblocco biometrico funziona solo dall\'indirizzo ufficiale dell\'app (https).')
  return new BioError(e instanceof Error && e.message ? e.message : 'Sblocco biometrico non riuscito.')
}

const UNSUPPORTED = 'Questo dispositivo o browser non permette lo sblocco biometrico per le app web. Serve iOS 18 o più recente con Safari, oppure Android con Chrome e le passkey di Google.'

async function assertPrf(credId: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ type: 'public-key', id: credId }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null
  const first = cred && prfOf(cred)?.results?.first
  return first ? toBytes(first) : null
}

/**
 * Attiva lo sblocco: crea la passkey (una richiesta di impronta / Face ID, a volte due) e salva la password personale cifrata.
 * La password va verificata PRIMA di chiamarla.
 */
export async function enableBio(o: { vaultId: string; memberId: string; userName: string; secrets: BioSecrets }): Promise<void> {
  if (!(await bioAvailable())) throw new BioError(UNSUPPORTED)
  const salt = randomBytes(32)
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        rp: { name: 'Password Duo' },
        user: { id: randomBytes(16), name: o.userName, displayName: o.userName },
        challenge: randomBytes(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60_000,
        attestation: 'none',
        extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
      },
    }) as PublicKeyCredential | null
    if (!cred) throw new BioError('Operazione annullata.')
    const credId = new Uint8Array(cred.rawId)
    const ext = prfOf(cred)
    let prf = ext?.results?.first ? toBytes(ext.results.first) : null
    if (!prf && ext?.enabled === false) throw new BioError(UNSUPPORTED)
    // alcuni autenticatori (es. Android) danno il segreto solo alla prima verifica, non alla creazione
    if (!prf) prf = await assertPrf(credId, salt)
    if (!prf) throw new BioError(UNSUPPORTED)
    const box = await sealSecrets(prf, o.secrets, o.vaultId, o.memberId)
    saveBio({ v: 1, vaultId: o.vaultId, memberId: o.memberId, credId: b64(credId), salt: b64(salt), ...box })
  } catch (e) { throw friendly(e) }
}

/** Chiede l'impronta / Face ID e restituisce la password personale salvata. */
export async function readBio(r: BioRecord): Promise<BioSecrets> {
  try {
    const prf = await assertPrf(unb64(r.credId), unb64(r.salt))
    if (!prf) throw new BioError(UNSUPPORTED)
    return await openSecrets(prf, r)
  } catch (e) { throw friendly(e) }
}
