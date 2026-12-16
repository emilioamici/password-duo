import { authCallback, authConfigured, authLogout, authRefresh, authStart } from './auth'
import { icon } from './icon'
import { bridgeEnabled, dbMeta, dbRead, dbWrite, houseDeny, houseJoin, houseMine, houseRegister } from './bridge'

/**
 * Worker di Password Duo:
 * - accesso persistente a Google (broker OAuth): tiene il token di rinnovo di Google, cifrato, e dà all'app token d'accesso freschi;
 * - «ponte» e codice famiglia (come MoneyDuo e Clean Duo): chi è invitato apre il file della cassaforte senza il Selettore di Google.
 * Non vede mai il contenuto della cassaforte: il file che passa dal ponte è sempre cifrato e il Worker non ha le password.
 * - loghi dei siti per le voci (POST /icon): solo il nome del sito, niente dati della cassaforte.
 * (A differenza di Clean Duo qui non ci sono notifiche push né dispositivi.)
 */

/** Minimo indispensabile dell'archivio KV di Cloudflare (così il codice si prova anche in Node). */
export interface KV {
  get(key: string): Promise<string | null>
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>
  delete(key: string): Promise<void>
}

export interface Env {
  SUBS: KV
  /** origini autorizzate a usare il server, separate da virgola (es. https://utente.github.io) */
  ALLOWED_ORIGINS: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** 32 byte casuali in base64url (node worker/scripts/generate-session-key.mjs) */
  SESSION_KEY?: string
  /** altri client OAuth (oltre a GOOGLE_CLIENT_ID) i cui token il ponte accetta, separati da virgola */
  ALLOWED_CLIENT_IDS?: string
  /** solo test: indirizzi di Google */
  GOOGLE_API?: string
  GOOGLE_AUTH_URL?: string
  GOOGLE_OAUTH_API?: string
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const validFileId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{10,100}$/.test(s)

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const text = await req.text()
    if (text.length > 8000) throw new HttpError(413, 'Richiesta troppo grande')
    const o = JSON.parse(text)
    if (!o || typeof o !== 'object') throw new Error()
    return o as Record<string, unknown>
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, 'Richiesta non valida')
  }
}

/** Verifica il token Google: ritorna l'email (verificata da Google) e controlla che l'account abbia accesso DIRETTO al file. Il token non viene salvato. */
export async function authenticate(env: Env, req: Request, fileId: string): Promise<string> {
  const google = env.GOOGLE_API || 'https://www.googleapis.com'
  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) throw new HttpError(401, 'Accesso mancante')
  const auth = { Authorization: `Bearer ${token}` }
  const about = await fetch(`${google}/drive/v3/about?fields=user(emailAddress)`, { headers: auth })
  if (about.status === 401) throw new HttpError(401, 'Sessione Google non valida o scaduta')
  if (!about.ok) throw new HttpError(502, 'Google non risponde')
  const email = ((await about.json()) as { user?: { emailAddress?: string } }).user?.emailAddress
  if (!email) throw new HttpError(401, 'Account Google non riconosciuto')
  const file = await fetch(`${google}/drive/v3/files/${encodeURIComponent(fileId)}?fields=id&supportsAllDrives=true`, { headers: auth })
  if (file.status === 404 || file.status === 403) throw new HttpError(403, 'Nessun accesso alla cassaforte della famiglia')
  if (!file.ok) throw new HttpError(502, 'Google non risponde')
  return email.toLowerCase()
}

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  return allowed.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : {}
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(env, req)
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
    const { pathname } = new URL(req.url)
    if (req.method === 'OPTIONS') return new Response(null, { status: headers['Access-Control-Allow-Origin'] ? 204 : 403, headers })
    if (pathname === '/health') return json(200, { ok: true, auth: authConfigured(env), bridge: bridgeEnabled(env) })
    // l'accesso passa da due pagine aperte nel browser (GET): Google rimanda qui dopo il consenso
    if (req.method === 'GET' && pathname === '/auth/start') return authStart(env, req)
    if (req.method === 'GET' && pathname === '/auth/callback') return authCallback(env, req)
    if (req.method !== 'POST') return json(404, { error: 'Non trovato' })
    // le chiamate dal browser devono arrivare da un'origine autorizzata
    if (!headers['Access-Control-Allow-Origin']) return json(403, { error: 'Origine non autorizzata' })
    try {
      if (pathname === '/auth/refresh') { const r = await authRefresh(env, req); return json(r.status, r.body) }
      if (pathname === '/auth/logout') { const r = await authLogout(env, req); return json(r.status, r.body) }
      if (pathname === '/house/register') return json(200, await houseRegister(env, req))
      if (pathname === '/house/join') return json(200, await houseJoin(env, req))
      if (pathname === '/house/mine') return json(200, await houseMine(env, req))
      if (pathname === '/house/deny') return json(200, await houseDeny(env, req))
      if (pathname === '/db/meta') return json(200, await dbMeta(env, req))
      if (pathname === '/db/read') return await dbRead(env, req, headers)
      if (pathname === '/db/write') return json(200, await dbWrite(env, req))
      if (pathname === '/icon') return await icon(req, headers)
      return json(404, { error: 'Non trovato' })
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message })
      return json(500, { error: 'Errore interno' })
    }
  },
}
