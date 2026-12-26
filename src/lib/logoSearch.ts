import { domainCandidates, findLogos, sureDomains, toLogo, validDomain } from './logo'

/**
 * Ricerca del logo per nome, come in Money Duo, su due fonti pubbliche: l'App Store di Apple (l'icona dell'app) e
 * Wikidata / Wikimedia Commons (il logo ufficiale). A queste si aggiunge l'icona del sito della voce (`logo.ts`).
 * Parte solo quando lo chiedi tu. Fuori dal dispositivo vanno solo il nome (ripulito da email e numeri lunghi) e il sito:
 * mai username, password, note o altri campi.
 */
export interface LogoCandidate {
  id: string
  label: string
  description: string
  /** immagine 64×64 in data URL, pronta da salvare nella voce */
  logo: string
}

const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const ITUNES = 'https://itunes.apple.com/search'

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const STOP_WORDS = new Set(['conto', 'conti', 'carta', 'carte', 'card', 'account', 'banca', 'bank', 'corrente', 'credito', 'debito', 'risparmio', 'risparmi', 'deposito', 'prepagata', 'personale', 'comune', 'famiglia', 'family', 'the', 'del', 'della', 'dei', 'delle', 'per', 'con', 'login', 'accesso', 'password', 'sito', 'web', 'app', 'email', 'mail', 'posta', 'vecchio', 'vecchia', 'nuovo', 'nuova', 'lavoro', 'casa'])

/** Il nome da mandare ai servizi: senza indirizzi email né numeri lunghi (telefono, codice cliente, carta), e senza «www» e dominio se è un sito. */
export function publicName(title: string): string {
  const s = title.replace(/\S+@\S+/g, ' ').replace(/\+?\d(?:[\s.\-/]*\d){4,}/g, ' ').replace(/\s+/g, ' ').trim()
  const d = s.toLowerCase().replace(/^www\./, '')
  return validDomain(d) ? d.replace(/\.[a-z]+$/, '') : s
}

/** I testi da cercare: il nome completo, poi (fino a 3) le sue parole utili, senza articoli e parole generiche come «conto» o «banca». */
export function searchTerms(title: string): string[] {
  const full = publicName(title)
  if (full.length < 2) return []
  const words: string[] = []
  for (const w of full.split(/[\s,;:/+&()'’\-]+/)) {
    const k = w.toLowerCase()
    if (k.length >= 3 && !STOP_WORDS.has(k) && k !== full.toLowerCase() && !words.includes(k)) words.push(k)
  }
  return [full, ...words.slice(0, 3)]
}

export interface AppHit { id: string; label: string; description: string; icon: string }

/** Risposta dell'App Store (iTunes Search API) → app con la loro icona; si accettano solo immagini dei server di Apple. */
export function parseAppStore(json: unknown): AppHit[] {
  const list = isObj(json) && Array.isArray(json.results) ? json.results : []
  const out: AppHit[] = []
  for (const x of list) {
    if (!isObj(x) || typeof x.trackName !== 'string') continue
    const icon = [x.artworkUrl512, x.artworkUrl100, x.artworkUrl60].find((u): u is string => typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\//.test(u))
    if (icon) out.push({ id: String(x.trackId ?? x.trackName), label: x.trackName, description: str(x.sellerName) || str(x.artistName), icon })
  }
  return out
}

/** L'App Store aggiunge app che non c'entrano: se qualcuna contiene davvero una parola cercata, si tengono solo quelle. */
export function relevantApps(hits: AppHit[], q: string): AppHit[] {
  const words = plain(q).split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
  const good = hits.filter((h) => { const text = plain(`${h.label} ${h.description}`); return words.some((w) => text.includes(w)) })
  return good.length ? good : hits
}

export interface WikidataHit { id: string; label: string; description: string }

/** Risultati di wbsearchentities → candidati (id, nome, descrizione). */
export function parseSearch(json: unknown): WikidataHit[] {
  const list = isObj(json) && Array.isArray(json.search) ? json.search : []
  return list.filter(isObj).filter((x) => /^Q\d+$/.test(str(x.id))).map((x) => ({ id: str(x.id), label: str(x.label), description: str(x.description) }))
}

/** Dal risultato di wbgetclaims (proprietà P154), il nome del file del logo, se c'è; il valore «preferito» vince. */
export function parseLogoFile(json: unknown): string | null {
  const claims = isObj(json) && isObj(json.claims) && Array.isArray(json.claims.P154) ? json.claims.P154 : []
  const usable = claims.filter(isObj).filter((c) => c.rank !== 'deprecated')
  const best = usable.find((c) => c.rank === 'preferred') ?? usable[0]
  return (best && isObj(best.mainsnak) && isObj(best.mainsnak.datavalue) && str(best.mainsnak.datavalue.value)) || null
}

/** Dal risultato di imageinfo di Commons, l'anteprima di ogni file (per titolo «File:nome»); solo immagini di Wikimedia. */
export function parseThumbs(json: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  const pages = isObj(json) && isObj(json.query) && isObj(json.query.pages) ? Object.values(json.query.pages) : []
  for (const p of pages) {
    if (!isObj(p) || typeof p.title !== 'string' || !Array.isArray(p.imageinfo) || !isObj(p.imageinfo[0])) continue
    const url = p.imageinfo[0].thumburl ?? p.imageinfo[0].url
    if (typeof url === 'string' && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url)) out[p.title] = url
  }
  return out
}

const get = async (url: string, signal: AbortSignal): Promise<Response> => {
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r
}
const getJson = async (url: string, signal: AbortSignal): Promise<unknown> => (await get(url, signal)).json()
const qs = (o: Record<string, string>) => new URLSearchParams({ format: 'json', origin: '*', ...o }).toString()
/** un'immagine che non si legge si salta */
const fetchLogo = async (url: string, signal: AbortSignal): Promise<string | null> => {
  try { return await toLogo(await (await get(url, signal)).blob()) } catch { return null }
}

/** Icone delle app dell'App Store italiano che corrispondono al testo. */
async function appLogos(q: string, limit: number, signal: AbortSignal): Promise<LogoCandidate[]> {
  const json = await getJson(`${ITUNES}?${new URLSearchParams({ term: q, entity: 'software', country: 'it', limit: String(limit) })}`, signal)
  const hits = relevantApps(parseAppStore(json), q).slice(0, limit)
  const imgs = await Promise.all(hits.map((h) => fetchLogo(h.icon, signal)))
  return hits.flatMap((h, i) => { const logo = imgs[i]; return logo ? [{ id: 'app:' + h.id, label: h.label, description: h.description, logo }] : [] })
}

/** Loghi ufficiali di Wikidata e Commons: una ricerca, una richiesta piccola per il logo di ogni candidato, una per le anteprime, poi le immagini. */
async function wikidataLogos(q: string, limit: number, signal: AbortSignal): Promise<LogoCandidate[]> {
  const hits = parseSearch(await getJson(`${WIKIDATA}?${qs({ action: 'wbsearchentities', search: q, language: 'it', uselang: 'it', type: 'item', limit: '8' })}`, signal)).slice(0, 6)
  const files = await Promise.all(hits.map(async (h) => {
    try { return parseLogoFile(await getJson(`${WIKIDATA}?${qs({ action: 'wbgetclaims', entity: h.id, property: 'P154' })}`, signal)) } catch { return null }
  }))
  // Commons normalizza i titoli (spazi al posto dei trattini bassi)
  const norm = (s: string) => s.replace(/_/g, ' ')
  const withLogo = hits.flatMap((h, i) => { const file = files[i]; return file ? [{ ...h, file: norm('File:' + file) }] : [] }).slice(0, limit)
  if (!withLogo.length) return []
  const thumbs = parseThumbs(await getJson(`${COMMONS}?${qs({ action: 'query', titles: withLogo.map((h) => h.file).join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: '256' })}`, signal))
  const byTitle = new Map(Object.entries(thumbs).map(([k, v]) => [norm(k), v]))
  const imgs = await Promise.all(withLogo.map((h) => { const url = byTitle.get(h.file); return url ? fetchLogo(url, signal) : null }))
  return withLogo.flatMap(({ id, label, description }, i) => { const logo = imgs[i]; return logo ? [{ id, label, description, logo }] : [] })
}

const unique = (list: LogoCandidate[]): LogoCandidate[] => {
  const seen = new Set<string>()
  return list.filter((c) => { const dup = seen.has(c.id) || seen.has(c.logo); seen.add(c.id); seen.add(c.logo); return !dup })
}

/** Fino a `limit` loghi per un nome: prima il nome completo, poi le sue parole. Lancia se nessuna fonte risponde. */
export async function searchByName(title: string, limit = 8): Promise<LogoCandidate[]> {
  const terms = searchTerms(title)
  if (!terms.length) return []
  const c = new AbortController()
  const timer = setTimeout(() => c.abort(), 12_000)
  try {
    const settled = await Promise.allSettled(terms.flatMap((q, i) => [appLogos(q, i === 0 ? 4 : 2, c.signal), wikidataLogos(q, i === 0 ? 4 : 2, c.signal)]))
    if (settled.every((r) => r.status === 'rejected')) throw new Error('Nessuna fonte risponde')
    return unique(settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))).slice(0, limit)
  } finally { clearTimeout(timer) }
}

/** I loghi trovati sui siti dati, nella stessa forma di quelli trovati per nome. */
export const searchBySite = async (domains: string[]): Promise<LogoCandidate[]> =>
  (await findLogos(domains)).map((r) => ({ id: 'site:' + r.domain, label: r.domain, description: 'Icona del sito', logo: r.logo }))

/**
 * Ricerca completa per una voce: per nome, più l'icona del suo sito (quello scritto o quello di un servizio noto).
 * I domini solo ipotizzati dal titolo (nome.it, nome.com…) si provano soltanto se non si è trovato altro.
 */
export async function searchLogos(title: string, url: string): Promise<LogoCandidate[]> {
  const sure = sureDomains(url, title)
  let failed: unknown
  const [byName, bySite] = await Promise.all([searchByName(title).catch((e: unknown) => { failed = e ?? true; return [] }), searchBySite(sure)])
  const found = unique([...byName, ...bySite])
  if (found.length) return found
  const guessed = await searchBySite(domainCandidates(url, publicName(title)).filter((d) => !sure.includes(d)))
  if (!guessed.length && failed) throw failed
  return guessed
}
