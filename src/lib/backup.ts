/**
 * Backup cifrato portatile: le voci che vedi (comuni, condivise con te e personali), con categorie, loghi e cronologia,
 * cifrate con una password scelta solo per il backup (PBKDF2-SHA256 → AES-GCM-256). Si riapre con «Importa» su qualsiasi
 * cassaforte di Password Duo, anche di un'altra famiglia, senza la Password di Famiglia né quella personale.
 */
import { DecryptError, decryptJson, deriveKey, encryptJson, newKdf } from '../services/cryptoService'
import type { Entry, Kdf, Scope } from '../types'

export const BACKUP_SCHEMA = 'password-duo-backup'
export const MIN_BACKUP_PW = 10

export interface BackupFile { schema: typeof BACKUP_SCHEMA; version: 1; createdAt: number; count: number; kdf: Kdf; iv: string; ct: string }
export interface BackupEntry extends Entry { scope: Scope }
export interface BackupData { houseName: string; exportedAt: number; categories: { id: string; name: string }[]; entries: BackupEntry[] }

export class BackupPasswordError extends Error {
  constructor() { super('Password del backup errata (o file rovinato).'); this.name = 'BackupPasswordError' }
}

const aad = (createdAt: number) => `pwduo-backup|1|${createdAt}`

export async function makeBackup(data: BackupData, password: string): Promise<BackupFile> {
  if (password.length < MIN_BACKUP_PW) throw new Error(`La password del backup deve avere almeno ${MIN_BACKUP_PW} caratteri.`)
  const kdf = newKdf()
  const createdAt = data.exportedAt
  const { iv, ct } = await encryptJson(await deriveKey(password, kdf), data, aad(createdAt))
  return { schema: BACKUP_SCHEMA, version: 1, createdAt, count: data.entries.length, kdf, iv, ct }
}

export function isBackup(v: unknown): v is BackupFile {
  const o = v as Partial<BackupFile> | null
  return !!o && typeof o === 'object' && o.schema === BACKUP_SCHEMA
}

export async function openBackup(file: BackupFile, password: string): Promise<BackupData> {
  if (file.version !== 1 || typeof file.createdAt !== 'number' || !file.kdf || !file.iv || !file.ct) throw new Error('Backup di una versione non supportata: aggiorna l’app.')
  let data: BackupData
  try { data = await decryptJson<BackupData>(await deriveKey(password, file.kdf), file, aad(file.createdAt)) } catch (e) {
    if (e instanceof DecryptError) throw new BackupPasswordError()
    throw e
  }
  if (!data || !Array.isArray(data.entries)) throw new Error('Backup non valido.')
  return { houseName: String(data.houseName ?? ''), exportedAt: Number(data.exportedAt) || file.createdAt, categories: Array.isArray(data.categories) ? data.categories : [], entries: data.entries.filter((e) => e && !e.deleted) }
}

/** Nome del file: password-duo-backup-2026-12-15.json */
export const backupFileName = (d = new Date()) => `password-duo-backup-${d.toISOString().slice(0, 10)}.json`

/** Chiave per riconoscere una voce già presente (stesso titolo, username e password). */
import { fieldsKey } from './history'

export const dupKey = (e: { title: string; username: string; password: string; kind?: string; fields?: Record<string, string> }) => `${e.title.trim().toLowerCase()}\u0000${e.username.trim().toLowerCase()}\u0000${e.password}\u0000${e.kind ?? ''}\u0000${fieldsKey(e.fields)}`
