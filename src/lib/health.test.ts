import { describe, expect, it } from 'vitest'
import { analyze, reminderOf, reminderText } from './health'
import { checkPasswords, countInRange, pwnedCount, sha1Hex } from './hibp'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 15)
const e = (id: string, password: string, extra: Record<string, unknown> = {}) => ({ id, password, updatedAt: NOW, ...extra })

describe('salute delle password', () => {
  it('trova deboli, riusate e vecchie, e ignora scadute e vuote', () => {
    const strong = 'K7#pQ2!vX9@mL4$wZ8'
    const r = analyze([
      e('a', '1234'), e('b', strong), e('c', strong), e('d', 'Un4-Password-Ben-Lunga!', { pwChangedAt: NOW - 400 * DAY }),
      e('x', '1234', { expired: true }), e('y', ''),
    ], new Map(), NOW)
    expect(r.total).toBe(4)
    expect(r.byId.get('a')!.issues).toEqual(['weak'])
    expect(r.byId.get('b')!.issues).toEqual(['reused'])
    expect(r.byId.get('b')!.reusedWith).toBe(1)
    expect(r.byId.get('d')!.issues).toEqual(['old'])
    expect(r.byId.has('x')).toBe(false)
    expect(r.counts).toMatchObject({ weak: 1, reused: 2, old: 1, breached: 0, due: 0 })
    expect(r.score).toBeLessThan(100)
  })
  it('conta le violazioni solo per le password controllate', () => {
    const pw = 'K7#pQ2!vX9@mL4$wZ8'
    expect(analyze([e('a', pw)], new Map(), NOW).byId.get('a')!.issues).toEqual([])
    expect(analyze([e('a', pw)], new Map([[pw, 3]]), NOW).byId.get('a')!.issues).toEqual(['breached'])
    expect(analyze([e('a', pw)], new Map([[pw, 0]]), NOW).score).toBe(100)
  })
  it('senza voci il punteggio è pieno', () => { expect(analyze([], new Map(), NOW).score).toBe(100) })
  it('promemoria di cambio: in arrivo, scaduto e assente', () => {
    expect(reminderOf({ updatedAt: NOW }, NOW)).toBeNull()
    const soon = reminderOf({ pwChangedAt: NOW - 80 * DAY, updatedAt: NOW, rotateDays: 90 }, NOW)!
    expect(soon).toMatchObject({ left: 10, soon: true, due: false })
    expect(reminderText(soon)).toBe('Da cambiare tra 10 giorni')
    const due = reminderOf({ pwChangedAt: NOW - 95 * DAY, updatedAt: NOW, rotateDays: 90 }, NOW)!
    expect(due).toMatchObject({ left: -5, due: true })
    expect(reminderText(due)).toBe('Da cambiare da 5 giorni')
    const r = analyze([e('a', 'K7#pQ2!vX9@mL4$wZ8', { pwChangedAt: NOW - 400 * DAY, rotateDays: 90 })], new Map(), NOW)
    expect(r.byId.get('a')!.issues).toEqual(['due']) // il promemoria scaduto prende il posto di «vecchia»
  })
})

describe('violazioni (k-anonimato)', () => {
  it('SHA-1 maiuscolo come lo vuole Have I Been Pwned', async () => {
    expect(await sha1Hex('password')).toBe('5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8')
  })
  it('legge il conteggio dalla risposta (con padding a 0)', () => {
    const body = '003D68EB55068C33ACE09247EE4C639306B:3\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0'
    expect(countInRange(body, '1e4c9b93f3f0682250b6cf8331b7ee68fd8')).toBe(9545824)
    expect(countInRange(body, 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF')).toBe(0)
    expect(countInRange(body, 'ABC')).toBe(0)
  })
  it('invia solo i primi 5 caratteri dell\'impronta, mai la password', async () => {
    const urls: string[] = []
    const fake = (async (u: string, init?: RequestInit) => {
      urls.push(u); expect((init?.headers as Record<string, string>)['Add-Padding']).toBe('true')
      return new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:42\n')
    }) as unknown as typeof fetch
    expect(await pwnedCount('password', fake)).toBe(42)
    expect(urls).toEqual(['https://api.pwnedpasswords.com/range/5BAA6'])
    const r = await checkPasswords(['password', 'password', ''], undefined, fake)
    expect(urls.length).toBe(2) // doppioni e vuote non si controllano
    expect(r.results.get('password')).toBe(42)
  })
  it('se il servizio non risponde, lo dice senza inventare risultati', async () => {
    const down = (async () => new Response('', { status: 503 })) as unknown as typeof fetch
    const r = await checkPasswords(['a', 'b'], undefined, down)
    expect(r.failed).toBe(2); expect(r.results.size).toBe(0)
  })
})
