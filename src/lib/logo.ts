import { authUrl } from '../services/authUrl'

/**
 * Logo di una voce: un'immagine piccola (64×64 PNG in data URL) salvata DENTRO la voce, quindi cifrata e sincronizzata
 * con il resto. Si cerca solo quando lo chiedi tu (pulsante «Cerca logo»), così l'elenco non manda a nessuno i siti
 * delle tue password; oppure la carichi dal dispositivo.
 */
export const LOGO_PX = 64
/** tetto di sicurezza per un logo salvato (un PNG 64×64 pesa pochi KB) */
export const MAX_LOGO_CHARS = 60_000

/** Dominio da un indirizzo («https://www.netflix.com/it» → «netflix.com») o, se non c'è, un'ipotesi dal titolo («Netflix» → «netflix.com»). */
export function guessDomain(url: string, title: string): string | null {
  const u = url.trim()
  if (u) {
    try {
      const h = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, '')
      if (validDomain(h)) return h
    } catch { /* indirizzo non valido: si prova col titolo */ }
  }
  const t = title.trim().toLowerCase()
  if (!t) return null
  if (validDomain(t)) return t.replace(/^www\./, '')
  const slug = t.normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[\s(/,–-]+/)[0].replace(/[^a-z0-9]/g, '')
  return slug.length >= 2 ? `${slug}.com` : null
}

export const validDomain = (d: string): boolean =>
  d.length <= 253 && /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/.test(d)

export const isLogo = (s: unknown): s is string => typeof s === 'string' && s.length <= MAX_LOGO_CHARS && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)

/** Ridimensiona un'immagine qualsiasi a un quadrato 64×64 (centrata, sfondo trasparente) e la restituisce come data URL PNG. */
export async function toLogo(blob: Blob): Promise<string> {
  if (!blob.type.startsWith('image/') && blob.type !== '') throw new Error('Il file non è un\'immagine')
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((ok, ko) => { img.onload = () => ok(); img.onerror = () => ko(new Error('Immagine non leggibile')); img.src = url })
    const w = img.naturalWidth || LOGO_PX, h = img.naturalHeight || LOGO_PX
    if (w < 8 || h < 8) throw new Error('Immagine troppo piccola')
    const c = document.createElement('canvas')
    c.width = c.height = LOGO_PX
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Immagine non leggibile')
    ctx.imageSmoothingQuality = 'high'
    const k = Math.min(LOGO_PX / w, LOGO_PX / h)
    ctx.drawImage(img, (LOGO_PX - w * k) / 2, (LOGO_PX - h * k) / 2, w * k, h * k)
    const out = c.toDataURL('image/png')
    if (!isLogo(out)) throw new Error('Immagine troppo grande')
    return out
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function imageFrom(res: Response): Promise<Blob | null> {
  if (!res.ok) return null
  const b = await res.blob()
  return b.size > 0 && b.type.startsWith('image/') ? b : null
}

/**
 * Cerca il logo di un sito su internet: prima dal nostro Worker (se configurato: legge l'icona del sito o quella che
 * conosce Google), poi direttamente dal servizio delle icone di Google. `null` se non si trova.
 */
export async function findLogo(domain: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  if (!validDomain(domain)) return null
  const tries: (() => Promise<Response>)[] = []
  const base = authUrl()
  if (base) tries.push(() => fetcher(`${base}/icon`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain }) }))
  tries.push(() => fetcher(`https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=${encodeURIComponent(`https://${domain}`)}`, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }))
  for (const t of tries) {
    try {
      const b = await imageFrom(await t())
      if (b) return await toLogo(b)
    } catch { /* rete, CORS o immagine non valida: si prova la prossima */ }
  }
  return null
}
