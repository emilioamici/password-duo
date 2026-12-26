import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseAppStore, parseLogoFile, parseSearch, parseThumbs, publicName, relevantApps, searchLogos, searchTerms } from './logoSearch'
import { sureDomains } from './logo'

afterEach(() => vi.unstubAllGlobals())

describe('ricerca del logo: cosa si cerca', () => {
  it('cerca il nome completo e le singole parole utili, senza parole generiche', () => {
    expect(searchTerms('Conto Revolut Personale')).toEqual(['Conto Revolut Personale', 'revolut'])
    expect(searchTerms('Intesa Sanpaolo')).toEqual(['Intesa Sanpaolo', 'intesa', 'sanpaolo'])
    expect(searchTerms('N26')).toEqual(['N26'])
    expect(searchTerms(' x ')).toEqual([])
  })
  it('toglie email e numeri lunghi dal nome, e il dominio se il titolo è un sito', () => {
    expect(publicName('Gmail anna.rossi@example.com')).toBe('Gmail')
    expect(publicName('Fineco 1234 5678 9012')).toBe('Fineco')
    expect(publicName('TIM +39 333 1234567')).toBe('TIM')
    expect(publicName('Canale 5')).toBe('Canale 5')
    expect(publicName('www.amazon.it')).toBe('amazon')
    expect(searchTerms('anna@example.com')).toEqual([])
  })
  it('i siti sicuri non contengono ipotesi', () => {
    expect(sureDomains('https://www.netflix.com/it', 'Netflix')).toEqual(['netflix.com'])
    expect(sureDomains('', 'Poste Italiane')).toEqual(['poste.it'])
    expect(sureDomains('', 'Forum della scuola')).toEqual([])
  })
})

describe('ricerca del logo: risposte dei servizi', () => {
  it('legge le app e le loro icone, solo da server di Apple', () => {
    expect(parseAppStore({ results: [
      { trackId: 1, trackName: 'Revolut', sellerName: 'Revolut Ltd', artworkUrl512: 'https://is1-ssl.mzstatic.com/a.jpg' },
      { trackId: 2, trackName: 'Falsa', artworkUrl512: 'https://example.com/evil.png' }, { trackName: 'Senza icona' }, null,
    ] })).toEqual([{ id: '1', label: 'Revolut', description: 'Revolut Ltd', icon: 'https://is1-ssl.mzstatic.com/a.jpg' }])
    expect(parseAppStore(undefined)).toEqual([])
  })
  it('scarta le app che non c\'entrano, se ce n\'è almeno una giusta', () => {
    const app = (label: string) => ({ id: label, label, description: '', icon: '' })
    expect(relevantApps([app('FINECO: Home Banking'), app('ChatGPT')], 'Fineco').map((h) => h.label)).toEqual(['FINECO: Home Banking'])
    expect(relevantApps([app('ChatGPT')], 'Fineco')).toHaveLength(1)
  })
  it('legge i candidati di Wikidata e il file del logo, mai uno deprecato', () => {
    expect(parseSearch({ search: [{ id: 'Q1', label: 'Coop', description: 'supermercati' }, { id: 'boh' }, null] })).toEqual([{ id: 'Q1', label: 'Coop', description: 'supermercati' }])
    const c = (value: string, rank: string) => ({ rank, mainsnak: { datavalue: { value } } })
    expect(parseLogoFile({ claims: { P154: [c('Vecchio.svg', 'normal'), c('Nuovo.svg', 'preferred')] } })).toBe('Nuovo.svg')
    expect(parseLogoFile({ claims: { P154: [c('Errato.svg', 'deprecated')] } })).toBeNull()
  })
  it('accetta solo anteprime di Wikimedia', () => {
    const page = (title: string, thumburl: string) => ({ title, imageinfo: [{ thumburl }] })
    expect(Object.keys(parseThumbs({ query: { pages: { 1: page('File:A.svg', 'https://upload.wikimedia.org/a.png'), 2: page('File:B.svg', 'https://example.com/b.png') } } }))).toEqual(['File:A.svg'])
  })
})

describe('ricerca del logo: richieste', () => {
  const stub = (reply: () => Response) => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(decodeURIComponent(u)); return reply() }))
    return urls
  }
  it('prova i siti ipotizzati solo se non trova altro, e non lancia se i servizi rispondono a vuoto', async () => {
    const urls = stub(() => Response.json({}))
    expect(await searchLogos('Forum scuola', '')).toEqual([])
    expect(urls.findIndex((u) => u.includes('gstatic'))).toBeGreaterThan(Math.max(...urls.map((u, i) => (/itunes|wikidata/.test(u) ? i : -1))))
    expect(urls.some((u) => u.endsWith('https://forum.it'))).toBe(true)
  })
  it('un\'email nel titolo non esce, nemmeno nei siti ipotizzati', async () => {
    const urls = stub(() => Response.json({}))
    await searchLogos('Forum anna.rossi@example.com', '')
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.some((u) => /anna|rossi|example/.test(u))).toBe(false)
  })
  it('se nessun servizio risponde lo dice', async () => {
    stub(() => new Response('', { status: 503 }))
    await expect(searchLogos('Netflix', '')).rejects.toThrow()
  })
})
