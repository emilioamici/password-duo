import { HttpError, readJson } from './index'

/**
 * Logo di un sito per le voci della cassaforte (POST /icon { domain }). Il browser non può leggere le icone degli altri
 * siti (CORS), il Worker sì: prova l'icona del sito (apple-touch-icon) e poi quella che conosce Google. Riceve solo il
 * nome del sito, mai password o altri dati della voce, e non salva nulla.
 */
const MAX_ICON_BYTES = 300_000
const DOMAIN = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/

export const validIconDomain = (d: unknown): d is string => typeof d === 'string' && d.length <= 253 && DOMAIN.test(d)

async function image(url: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'PasswordDuo-Icon/1.0' }, redirect: 'follow', signal: AbortSignal.timeout(6000) })
    const type = (r.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
    if (!r.ok || !/^image\/(png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon|svg\+xml)$/.test(type)) return null
    const bytes = await r.arrayBuffer()
    return bytes.byteLength > 0 && bytes.byteLength <= MAX_ICON_BYTES ? { bytes, type } : null
  } catch {
    return null
  }
}

export async function icon(req: Request, headers: Record<string, string>): Promise<Response> {
  const domain = String((await readJson(req)).domain ?? '').toLowerCase()
  if (!validIconDomain(domain)) throw new HttpError(400, 'Sito non valido')
  const found = (await image(`https://${domain}/apple-touch-icon.png`))
    ?? (await image(`https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=${encodeURIComponent(`https://${domain}`)}`))
  if (!found) throw new HttpError(404, 'Logo non trovato')
  return new Response(found.bytes, { status: 200, headers: { 'Content-Type': found.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } })
}
