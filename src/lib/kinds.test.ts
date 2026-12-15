import { describe, expect, it } from 'vitest'
import type { Entry } from '../types'
import { cardBrand, cleanFields, expiryState, formatCardNumber, kindOf, luhnOk, maskCard, normExpiry, searchText, summary, wifiQrText } from './kinds'

const base: Entry = { id: 'e1', title: 'Voce', categoryId: 'general', username: '', password: '', url: '', notes: '', createdBy: 'm1', createdAt: 0, updatedAt: 0 }

describe('tipi di voce', () => {
  it('le voci senza tipo sono account', () => {
    expect(kindOf(base)).toBe('login')
    expect(kindOf({ kind: 'wifi' })).toBe('wifi')
    expect(kindOf({ kind: 'boh' as never })).toBe('login')
  })
  it('tiene solo i campi del tipo, senza vuoti, e il numero della carta solo in cifre', () => {
    expect(cleanFields('card', { number: '4111 1111 1111 1111', cvv: ' ', ssid: 'x' })).toEqual({ number: '4111111111111111' })
    expect(cleanFields('wifi', { ssid: 'Casa', hidden: '1' })).toEqual({ ssid: 'Casa', hidden: '1' })
    expect(cleanFields('note', { ssid: 'x' })).toBeUndefined()
  })
  it('carte: circuito, controllo di Luhn, formato e mascheratura', () => {
    expect(cardBrand('4111111111111111')).toBe('Visa')
    expect(cardBrand('5500 0000 0000 0004')).toBe('Mastercard')
    expect(cardBrand('2221000000000009')).toBe('Mastercard')
    expect(cardBrand('378282246310005')).toBe('American Express')
    expect(luhnOk('4111 1111 1111 1111')).toBe(true)
    expect(luhnOk('4111 1111 1111 1112')).toBe(false)
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111')
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005')
    expect(maskCard('4111111111111111')).toBe('•••• 1111')
  })
  it('scadenza: normalizzata, e stato scaduta / in scadenza / valida', () => {
    expect(normExpiry('829')).toBe('08/29')
    expect(normExpiry('08/2029')).toBe('08/29')
    expect(normExpiry('13/29')).toBe('13/29')
    const now = new Date(2026, 11, 15)
    expect(expiryState({ kind: 'card', fields: { expiry: '11/26' } }, now)).toBe('expired')
    expect(expiryState({ kind: 'card', fields: { expiry: '12/26' } }, now)).toBe('soon')
    expect(expiryState({ kind: 'card', fields: { expiry: '08/29' } }, now)).toBe('ok')
    expect(expiryState({ kind: 'identity', fields: { expires: '2027-01-10' } }, now)).toBe('soon')
    expect(expiryState({ kind: 'identity', fields: { expires: '2026-12-14' } }, now)).toBe('expired')
    expect(expiryState({ kind: 'identity', fields: {} }, now)).toBeNull()
    expect(expiryState({}, now)).toBeNull()
  })
  it('QR del Wi‑Fi nel formato che riconoscono i telefoni, con i caratteri speciali protetti', () => {
    expect(wifiQrText('Casa', 'pw')).toBe('WIFI:T:WPA;S:Casa;P:pw;;')
    expect(wifiQrText('A;B', 'x:y"\\', 'WPA', true)).toBe('WIFI:T:WPA;S:A\\;B;P:x\\:y\\"\\\\;H:true;;')
    expect(wifiQrText('Ospiti', '', 'WPA')).toBe('WIFI:T:nopass;S:Ospiti;;')
    expect(wifiQrText('Ospiti', 'ignorata', 'nopass')).toBe('WIFI:T:nopass;S:Ospiti;;')
  })
  it('l\'elenco e la ricerca non mostrano mai i dati segreti', () => {
    const card: Entry = { ...base, kind: 'card', fields: { number: '4111111111111111', cvv: '123', expiry: '08/29', holder: 'Anna Rossi' } }
    expect(summary(card)).toBe('Visa · •••• 1111 · scad. 08/29')
    expect(searchText(card)).toContain('anna rossi')
    expect(searchText(card)).not.toContain('4111')
    expect(searchText(card)).not.toContain('123')
    const doc: Entry = { ...base, kind: 'identity', fields: { docType: 'patente', number: 'U1234', expires: '2030-05-01' } }
    expect(summary(doc)).toBe('Patente · scade 01/05/2030')
    expect(searchText(doc)).toContain('patente')
    expect(searchText(doc)).not.toContain('u1234')
    expect(summary({ ...base, kind: 'wifi', fields: { ssid: 'Casa' } })).toBe('Rete Casa')
    expect(summary({ ...base, kind: 'note', notes: 'segreto' })).toBe('Nota sicura')
  })
})

describe('cronologia dei nuovi tipi', () => {
  it('cambiare il numero della carta mette la versione di prima in cronologia, con i suoi campi', async () => {
    const { withHistory, changedFields } = await import('./history')
    const old: Entry = { ...base, kind: 'card', fields: { number: '4111111111111111' }, updatedAt: 1 }
    const next = withHistory(old, { ...old, fields: { number: '5500000000000004' }, updatedAt: 2 })
    expect(next.history).toHaveLength(1)
    expect(next.history![0].fields).toEqual({ number: '4111111111111111' })
    expect(changedFields(next.history![0], next)).toEqual(['fields'])
    expect(withHistory(next, { ...next, updatedAt: 3 }).history).toHaveLength(1)
  })
})
