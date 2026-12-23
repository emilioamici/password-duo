/**
 * Tipi di voce oltre agli account: note sicure, carte di pagamento, documenti d'identità e reti Wi‑Fi.
 *
 * Una voce senza `kind` è un account (come prima). I campi propri di ogni tipo stanno in `Entry.fields`, cifrati con la voce.
 * Le reti Wi‑Fi usano `password` per la password della rete (così funzionano generatore, la copia veloce e forza della password).
 */
import type { Entry, EntryKind } from '../types'

export interface FieldSpec {
  key: string
  label: string
  /** nascosto finché non tocchi l'occhio (numero di carta, CVV, PIN…) */
  secret?: boolean
  mono?: boolean
  placeholder?: string
  inputMode?: 'text' | 'numeric' | 'url' | 'email' | 'tel'
  /** scelte fisse (la prima è quella predefinita) */
  options?: { id: string; label: string }[]
  /** data AAAA-MM-GG */
  date?: boolean
  /** mostrato nell'elenco sotto il titolo e usato nella ricerca (mai per i campi segreti) */
  copy?: boolean
}

export interface KindSpec {
  id: EntryKind
  label: string
  plural: string
  /** nome dell'icona Lucide (vedi components/icons) */
  icon: string
  placeholder: string
  fields: FieldSpec[]
}

export const DOC_TYPES = [
  { id: 'ci', label: 'Carta d’identità' },
  { id: 'patente', label: 'Patente' },
  { id: 'passaporto', label: 'Passaporto' },
  { id: 'ts', label: 'Tessera sanitaria' },
  { id: 'cf', label: 'Codice fiscale' },
  { id: 'altro', label: 'Altro documento' },
]

export const WIFI_SECURITY = [
  { id: 'WPA', label: 'WPA/WPA2/WPA3' },
  { id: 'WEP', label: 'WEP' },
  { id: 'nopass', label: 'Nessuna' },
]

export const KINDS: Record<EntryKind, KindSpec> = {
  login: { id: 'login', label: 'Account', plural: 'Account', icon: 'KeyRound', placeholder: 'Netflix, Banca, Posta…', fields: [] },
  note: { id: 'note', label: 'Nota sicura', plural: 'Note', icon: 'StickyNote', placeholder: 'Codici del cancello, combinazione…', fields: [] },
  card: {
    id: 'card', label: 'Carta', plural: 'Carte', icon: 'CreditCard', placeholder: 'Visa di Anna, Bancomat…',
    fields: [
      { key: 'holder', label: 'Intestatario', copy: true },
      { key: 'number', label: 'Numero della carta', secret: true, mono: true, inputMode: 'numeric', placeholder: '1234 5678 9012 3456' },
      { key: 'expiry', label: 'Scadenza (MM/AA)', mono: true, inputMode: 'numeric', placeholder: '08/29' },
      { key: 'cvv', label: 'CVV / CVC', secret: true, mono: true, inputMode: 'numeric', placeholder: '123' },
      { key: 'pin', label: 'PIN', secret: true, mono: true, inputMode: 'numeric' },
      { key: 'issuer', label: 'Banca / Emittente', copy: true },
    ],
  },
  identity: {
    id: 'identity', label: 'Documento', plural: 'Documenti', icon: 'IdCard', placeholder: 'Carta d’identità di Anna…',
    fields: [
      { key: 'docType', label: 'Tipo di documento', options: DOC_TYPES },
      { key: 'holder', label: 'Intestatario', copy: true },
      { key: 'number', label: 'Numero del documento', secret: true, mono: true, placeholder: 'CA12345AB' },
      { key: 'issued', label: 'Rilasciato il', date: true },
      { key: 'expires', label: 'Scade il', date: true },
      { key: 'authority', label: 'Rilasciato da', placeholder: 'Comune di…, Motorizzazione…' },
    ],
  },
  wifi: {
    id: 'wifi', label: 'Wi‑Fi', plural: 'Wi‑Fi', icon: 'Wifi', placeholder: 'Wi‑Fi di casa…',
    fields: [
      { key: 'ssid', label: 'Nome della rete (SSID)', copy: true, placeholder: 'Casa-Rossi' },
      { key: 'security', label: 'Protezione', options: WIFI_SECURITY },
    ],
  },
}
export const KIND_ORDER: EntryKind[] = ['login', 'note', 'card', 'identity', 'wifi']

export const kindOf = (e: Pick<Entry, 'kind'>): EntryKind => (e.kind && e.kind in KINDS ? e.kind : 'login')
export const field = (e: Pick<Entry, 'fields'>, k: string): string => e.fields?.[k] ?? ''

/** Tiene solo i campi del tipo (niente avanzi di un altro tipo), senza i vuoti. */
export function cleanFields(kind: EntryKind, f: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!f) return undefined
  const out: Record<string, string> = {}
  for (const s of KINDS[kind].fields) {
    const v = (f[s.key] ?? '').trim()
    if (v) out[s.key] = s.key === 'number' && kind === 'card' ? digits(v) : v
  }
  if (kind === 'wifi' && f.hidden === '1') out.hidden = '1'
  return Object.keys(out).length ? out : undefined
}

/* ---------- carte ---------- */
export const digits = (s: string): string => s.replace(/\D/g, '')

/** «1234 5678 9012 3456» (American Express: 4‑6‑5). */
export function formatCardNumber(n: string): string {
  const d = digits(n)
  if (/^3[47]/.test(d)) return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(' ')
  return d.replace(/(.{4})/g, '$1 ').trim()
}
export const maskCard = (n: string): string => { const d = digits(n); return d.length >= 4 ? `•••• ${d.slice(-4)}` : '' }

export function cardBrand(n: string): string {
  const d = digits(n)
  if (/^4/.test(d)) return 'Visa'
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return 'Mastercard'
  if (/^3[47]/.test(d)) return 'American Express'
  if (/^(5018|5020|5038|5893|6304|6759|676[1-3])/.test(d)) return 'Maestro'
  if (/^(6011|65|64[4-9])/.test(d)) return 'Discover'
  if (/^35(2[89]|[3-8]\d)/.test(d)) return 'JCB'
  if (/^3(0[0-5]|[689])/.test(d)) return 'Diners Club'
  return ''
}

/** Controllo di Luhn: segnala un numero digitato male (non blocca il salvataggio). */
export function luhnOk(n: string): boolean {
  const d = digits(n)
  if (d.length < 12 || d.length > 19) return false
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let x = +d[d.length - 1 - i]
    if (i % 2) { x *= 2; if (x > 9) x -= 9 }
    sum += x
  }
  return sum % 10 === 0
}

/** «0829», «8/29», «08/2029» → «08/29»; altrimenti com'è. */
export function normExpiry(s: string): string {
  const m = s.trim().match(/^(\d{1,2})\s*[/\-.]?\s*(\d{2}|\d{4})$/)
  if (!m) return s.trim()
  const mm = +m[1]
  if (mm < 1 || mm > 12) return s.trim()
  return `${String(mm).padStart(2, '0')}/${m[2].slice(-2)}`
}

/** Ultimo giorno di validità: per le carte la fine del mese di scadenza, per i documenti la data scritta. */
export function expiryDate(e: Pick<Entry, 'kind' | 'fields'>): Date | null {
  const k = kindOf(e)
  if (k === 'card') {
    const m = normExpiry(field(e, 'expiry')).match(/^(\d{2})\/(\d{2})$/)
    return m ? new Date(2000 + +m[2], +m[1], 0, 23, 59, 59) : null
  }
  if (k === 'identity') {
    const m = field(e, 'expires').match(/^(\d{4})-(\d{2})-(\d{2})$/)
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59) : null
  }
  return null
}

export type ExpiryState = 'ok' | 'soon' | 'expired'
/** Scaduta, in scadenza (entro 60 giorni) o valida; null se il tipo non ha una scadenza o non è scritta. */
export function expiryState(e: Pick<Entry, 'kind' | 'fields'>, now = new Date()): ExpiryState | null {
  const d = expiryDate(e)
  if (!d) return null
  if (d.getTime() < now.getTime()) return 'expired'
  return d.getTime() - now.getTime() < 60 * 86400_000 ? 'soon' : 'ok'
}

export const fmtDate = (iso: string): string => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/* ---------- Wi‑Fi ---------- */
const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')
/** Testo del QR che i telefoni riconoscono per entrare nella rete: WIFI:T:WPA;S:<rete>;P:<password>;H:true;; */
export function wifiQrText(ssid: string, password: string, security = 'WPA', hidden = false): string {
  const t = security === 'nopass' || !password ? 'nopass' : security
  return `WIFI:T:${t};S:${esc(ssid)};${t === 'nopass' ? '' : `P:${esc(password)};`}${hidden ? 'H:true;' : ''};`
}

/** Riga sotto il titolo nell'elenco: mai un dato segreto. */
export function summary(e: Entry): string {
  const k = kindOf(e)
  if (k === 'login') return e.username || 'Nessun username'
  if (k === 'note') return 'Nota sicura'
  if (k === 'card') return [cardBrand(field(e, 'number')) || 'Carta', maskCard(field(e, 'number')), field(e, 'expiry') && `scad. ${field(e, 'expiry')}`].filter(Boolean).join(' · ')
  if (k === 'identity') return [DOC_TYPES.find((d) => d.id === field(e, 'docType'))?.label ?? 'Documento', field(e, 'holder'), field(e, 'expires') && `scade ${fmtDate(field(e, 'expires'))}`].filter(Boolean).join(' · ')
  return field(e, 'ssid') ? `Rete ${field(e, 'ssid')}` : 'Rete Wi‑Fi'
}

/** Testo non segreto in cui cercare (titolo, username, sito e i campi «copy»). */
export function searchText(e: Entry): string {
  const k = kindOf(e)
  const extra = KINDS[k].fields.filter((f) => f.copy || f.options).map((f) => (f.options ? f.options.find((o) => o.id === field(e, f.key))?.label ?? '' : field(e, f.key)))
  return [e.title, e.username, e.url, ...extra].join(' ').toLowerCase()
}
