import { describe, expect, it, vi } from 'vitest'
import { domainCandidates, findLogo, findLogos, guessDomain, isLogo, validDomain } from './logo'
import { splitExpired } from './entries'
import type { Entry } from '../types'

describe('loghi delle voci', () => {
  it('ricava il dominio dal sito o, in mancanza, dal titolo', () => {
    expect(guessDomain('https://www.netflix.com/it/browse', 'x')).toBe('netflix.com')
    expect(guessDomain('accounts.google.com', '')).toBe('accounts.google.com')
    expect(guessDomain('', 'Netflix')).toBe('netflix.com')
    expect(guessDomain('', 'Poste Italiane')).toBe('poste.it')
    expect(guessDomain('', 'Amazon.it')).toBe('amazon.it')
    expect(guessDomain('', 'Città')).toBe('citta.it')
    expect(guessDomain('', ' ')).toBeNull()
    expect(guessDomain('javascript:alert(1)', '')).toBeNull()
  })

  it('prova più siti: indirizzo, servizi noti e il titolo con diversi domini', () => {
    expect(domainCandidates('', 'Poste Italiane')).toEqual(['poste.it', 'posteitaliane.it', 'poste-italiane.it', 'poste.com', 'posteitaliane.com', 'poste-italiane.com', 'poste.net', 'posteitaliane.net', 'poste-italiane.net', 'poste.eu'])
    expect(domainCandidates('', 'Intesa Sanpaolo').slice(0, 3)).toEqual(['intesasanpaolo.com', 'intesa.it', 'intesasanpaolo.it'])
    expect(domainCandidates('', 'Spotify').slice(0, 3)).toEqual(['spotify.com', 'spotify.it', 'spotify.net'])
    expect(domainCandidates('', 'Esselunga')[0]).toBe('esselunga.it')
    expect(domainCandidates('', 'Banca XYZ').slice(0, 4)).toEqual(['banca.it', 'bancaxyz.it', 'banca-xyz.it', 'banca.com'])
    expect(domainCandidates('https://my.site.it/login', 'Netflix').slice(0, 2)).toEqual(['my.site.it', 'netflix.com'])
    expect(domainCandidates('', 'Netflix', 50).every(validDomain)).toBe(true)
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

describe('ricerca su più siti', () => {
  it('restituisce solo i siti che hanno risposto, nell\'ordine dei candidati', async () => {
    const f = vi.fn(async () => { throw new TypeError('rete') })
    expect(await findLogos(['a.it', 'b.com'], f as unknown as typeof fetch)).toEqual([])
    expect(f).toHaveBeenCalledTimes(2)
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
