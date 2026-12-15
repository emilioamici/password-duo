/**
 * Controllo delle violazioni con Have I Been Pwned (Pwned Passwords), con k-anonimato:
 * si calcola lo SHA-1 della password sul dispositivo e si inviano solo i primi 5 caratteri dell'hash.
 * Il servizio risponde con tutti i suffissi che iniziano così (centinaia, più altri finti grazie a «Add-Padding»)
 * e il confronto si fa qui: né la password né il suo hash completo lasciano mai il dispositivo.
 */

export const HIBP_RANGE = 'https://api.pwnedpasswords.com/range/'

export async function sha1Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Cerca il suffisso nella risposta di /range (righe «SUFFISSO:CONTEGGIO»; il padding ha conteggio 0). */
export function countInRange(body: string, suffix: string): number {
  const want = suffix.toUpperCase()
  for (const line of body.split('\n')) {
    const [s, c] = line.trim().split(':')
    if (s?.toUpperCase() === want) return Number.parseInt(c, 10) || 0
  }
  return 0
}

/** Quante volte la password compare nelle violazioni note (0 = mai). Lancia un errore se il servizio non risponde. */
export async function pwnedCount(password: string, fetcher: typeof fetch = fetch): Promise<number> {
  const h = await sha1Hex(password)
  const res = await fetcher(HIBP_RANGE + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, cache: 'no-store', referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(`Servizio delle violazioni non raggiungibile (${res.status})`)
  return countInRange(await res.text(), h.slice(5))
}

/**
 * Controlla più password (ognuna una sola volta), poche alla volta. Restituisce i risultati di quelle controllate;
 * se il servizio non risponde, quelle mancanti restano fuori e `failed` lo dice.
 */
export async function checkPasswords(passwords: string[], onProgress?: (done: number, total: number) => void, fetcher: typeof fetch = fetch): Promise<{ results: Map<string, number>; failed: number }> {
  const list = [...new Set(passwords.filter(Boolean))]
  const results = new Map<string, number>()
  let done = 0, failed = 0, next = 0
  const worker = async () => {
    while (next < list.length) {
      const pw = list[next++]
      try { results.set(pw, await pwnedCount(pw, fetcher)) } catch { failed++ }
      onProgress?.(++done, list.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker))
  return { results, failed }
}
