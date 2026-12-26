import { authUrl } from '../services/authUrl'

/**
 * Logo di una voce: un'immagine piccola (64×64 PNG in data URL) salvata DENTRO la voce, quindi cifrata e sincronizzata
 * con il resto. Si cerca solo quando lo chiedi tu (pulsante «Cerca il logo online», `logoSearch.ts`), così l'elenco non manda a nessuno i siti
 * delle tue password; oppure la carichi dal dispositivo.
 */
export const LOGO_PX = 64
/** tetto di sicurezza per un logo salvato (un PNG 64×64 pesa pochi KB) */
export const MAX_LOGO_CHARS = 60_000

/** Servizi comuni (soprattutto italiani) il cui sito non è semplicemente «nome.com». Chiave: il titolo senza spazi né accenti. */
const KNOWN: Record<string, string> = {
  poste: 'poste.it', posteitaliane: 'poste.it', postepay: 'postepay.it', bancoposta: 'poste.it',
  intesa: 'intesasanpaolo.com', intesasanpaolo: 'intesasanpaolo.com', unicredit: 'unicredit.it', fineco: 'finecobank.com',
  bper: 'bper.it', bnl: 'bnl.it', mps: 'mps.it', montedeipaschi: 'mps.it', ing: 'ing.it', mediolanum: 'bancamediolanum.it',
  hype: 'hype.it', satispay: 'satispay.com', revolut: 'revolut.com', n26: 'n26.com', paypal: 'paypal.com',
  inps: 'inps.it', spid: 'spid.gov.it', agenziaentrate: 'agenziaentrate.gov.it', entrate: 'agenziaentrate.gov.it', cie: 'cartaidentita.interno.gov.it',
  tim: 'tim.it', vodafone: 'vodafone.it', windtre: 'windtre.it', wind: 'windtre.it', iliad: 'iliad.it', fastweb: 'fastweb.it', ho: 'ho-mobile.it', homobile: 'ho-mobile.it', verymobile: 'verymobile.it', kena: 'kenamobile.it', kenamobile: 'kenamobile.it',
  enel: 'enel.it', enelenergia: 'enel.it', eni: 'eniplenitude.com', plenitude: 'eniplenitude.com', edison: 'edisonenergia.it', a2a: 'a2a.it', hera: 'gruppohera.it', iren: 'irenlucegas.it', sorgenia: 'sorgenia.it',
  trenitalia: 'trenitalia.com', italo: 'italotreno.com', italotreno: 'italotreno.com', ita: 'ita-airways.com', itaairways: 'ita-airways.com', ryanair: 'ryanair.com', easyjet: 'easyjet.com', telepass: 'telepass.com', autostrade: 'autostrade.it',
  esselunga: 'esselunga.it', coop: 'e-coop.it', conad: 'conad.it', carrefour: 'carrefour.it', mediaworld: 'mediaworld.it', unieuro: 'unieuro.it', zalando: 'zalando.it', vinted: 'vinted.it', subito: 'subito.it', ikea: 'ikea.com',
  amazon: 'amazon.it', amazonprime: 'amazon.it', primevideo: 'primevideo.com', ebay: 'ebay.it', aliexpress: 'aliexpress.com', glovo: 'glovoapp.com', deliveroo: 'deliveroo.it', justeat: 'justeat.it',
  netflix: 'netflix.com', disney: 'disneyplus.com', disneyplus: 'disneyplus.com', dazn: 'dazn.com', sky: 'sky.it', skygo: 'sky.it', now: 'nowtv.it', nowtv: 'nowtv.it', infinity: 'mediasetinfinity.mediaset.it', raiplay: 'raiplay.it', spotify: 'spotify.com', youtube: 'youtube.com', twitch: 'twitch.tv', appletv: 'tv.apple.com',
  google: 'google.com', gmail: 'gmail.com', apple: 'apple.com', icloud: 'icloud.com', appleid: 'apple.com', microsoft: 'microsoft.com', outlook: 'outlook.com', hotmail: 'outlook.com', office: 'office.com', xbox: 'xbox.com', playstation: 'playstation.com', psn: 'playstation.com', nintendo: 'nintendo.com', steam: 'steampowered.com', epic: 'epicgames.com', epicgames: 'epicgames.com',
  facebook: 'facebook.com', instagram: 'instagram.com', whatsapp: 'whatsapp.com', x: 'x.com', twitter: 'x.com', tiktok: 'tiktok.com', linkedin: 'linkedin.com', telegram: 'telegram.org', reddit: 'reddit.com', pinterest: 'pinterest.com', discord: 'discord.com', snapchat: 'snapchat.com',
  libero: 'libero.it', virgilio: 'virgilio.it', aruba: 'aruba.it', pec: 'aruba.it', dropbox: 'dropbox.com', github: 'github.com', booking: 'booking.com', airbnb: 'airbnb.it', uber: 'uber.com', freenow: 'free-now.com',
}
const TLDS = ['it', 'com', 'net', 'eu', 'org', 'io']

const hostOf = (u: string): string | null => {
  try {
    const h = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, '')
    return validDomain(h) ? h : null
  } catch { return null }
}

const wordsOf = (title: string) => title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' ').split(/[^a-z0-9]+/).filter(Boolean)

/** Siti sicuri di una voce: quello dell'indirizzo, il titolo se è già un sito, un servizio noto. Nessuna ipotesi. */
export function sureDomains(url: string, title: string): string[] {
  const t = title.trim().toLowerCase().replace(/^www\./, '')
  const words = wordsOf(title)
  const all = [url.trim() ? hostOf(url.trim()) : null, validDomain(t) ? t : null, KNOWN[words.join('')], KNOWN[words[0] ?? '']]
  return [...new Set(all.filter((d): d is string => !!d))]
}

/**
 * Siti da provare per il logo, dal più probabile: quello dell'indirizzo, poi un servizio noto, poi il titolo con
 * diversi domini («Poste Italiane» → poste.it, posteitaliane.it, poste.com, posteitaliane.com, poste-italiane.it…).
 */
export function domainCandidates(url: string, title: string, max = 10): string[] {
  const out = sureDomains(url, title)
  const words = wordsOf(title)
  const bases = [...new Set([words[0] ?? '', words.join(''), words.join('-')].filter((b) => b.length >= 2))]
  for (const tld of TLDS) for (const b of bases) { const d = `${b}.${tld}`; if (validDomain(d) && !out.includes(d)) out.push(d) }
  return out.slice(0, max)
}

/** Il sito più probabile (il primo dei candidati). */
export const guessDomain = (url: string, title: string): string | null => domainCandidates(url, title, 1)[0] ?? null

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

export interface FoundLogo { domain: string; logo: string }

/** Cerca il logo su più siti insieme e restituisce quelli trovati (senza doppioni), nell'ordine dei candidati. */
export async function findLogos(domains: string[], fetcher: typeof fetch = fetch): Promise<FoundLogo[]> {
  const res = await Promise.all(domains.map(async (domain) => ({ domain, logo: await findLogo(domain, fetcher).catch(() => null) })))
  const seen = new Set<string>()
  return res.filter((r): r is FoundLogo => !!r.logo && !seen.has(r.logo) && !!seen.add(r.logo))
}
