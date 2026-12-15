import { describe, expect, it, vi } from 'vitest'
import { findLogo, guessDomain, isLogo, validDomain } from './logo'
import { splitExpired } from './entries'
import type { Entry } from '../types'

describe('loghi delle voci', () => {
  it('ricava il dominio dal sito o, in mancanza, dal titolo', () => {
    expect(guessDomain('https://www.netflix.com/it/browse', 'x')).toBe('netflix.com')
    expect(guessDomain('accounts.google.com', '')).toBe('accounts.google.com')
    expect(guessDomain('', 'Netflix')).toBe('netflix.com')
    expect(guessDomain('', 'Poste Italiane')).toBe('poste.com')
    expect(guessDomain('', 'Amazon.it')).toBe('amazon.it')
    expect(guessDomain('', 'Città')).toBe('citta.com')
    expect(guessDomain('', ' ')).toBeNull()
    expect(guessDomain('javascript:alert(1)', '')).toBeNull()
  })

  it('accetta solo domini veri e immagini piccole in data URL', () => {
    expect(validDomain('esempio.it')).toBe(true)
    for (const d of ['localhost', '10.0.0.1', '-a.com', 'a..com', 'a.com/x', 'a.com:80']) expect(validDomain(d)).toBe(false)
    expect(isLogo('data:image/png;base64,iVBORw0KGgo=')).toBe(true)
    expect(isLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isLogo('https://evil.example/x.png')).toBe(false)
    expect(isLogo('data:image/png;base64,' + 'A'.repeat(70_000))).toBe(false)
  })

  it('se nessun servizio risponde con un\'immagine il logo non si trova (senza errori)', async () => {
    const f = vi.fn(async () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }))
    expect(await findLogo('esempio.it', f as unknown as typeof fetch)).toBeNull()
    expect(f).toHaveBeenCalledTimes(1) // senza Worker configurato: solo il servizio delle icone di Google
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('url=https%3A%2F%2Fesempio.it')
    const boom = vi.fn(async () => { throw new TypeError('CORS') })
    expect(await findLogo('esempio.it', boom as unknown as typeof fetch)).toBeNull()
    expect(await findLogo('localhost', f as unknown as typeof fetch)).toBeNull()
  })
})

describe('account scaduti', () => {
  it('finiscono in fondo, separati dagli attivi, mantenendo l\'ordine', () => {
    const e = (title: string, expired?: boolean) => ({ entry: { title, expired } as Entry })
    const { active, expired } = splitExpired([e('A'), e('B', true), e('C'), e('D', true)])
    expect(active.map((i) => i.entry.title)).toEqual(['A', 'C'])
    expect(expired.map((i) => i.entry.title)).toEqual(['B', 'D'])
  })
})
