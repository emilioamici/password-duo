import { describe, expect, it } from 'vitest'
import { HISTORY_MAX, changedFields, mergeEntryCopies, mergeHistory, withHistory } from './history'
import { mergeEntries } from '../services/vaultModel'
import type { Entry } from '../types'

const e = (over: Partial<Entry> = {}): Entry => ({ id: 'e1', title: 'Netflix', categoryId: 'general', username: 'u', password: 'p1', url: '', notes: '', createdBy: 'm', createdAt: 1, updatedAt: 1, ...over })

describe('cronologia delle voci', () => {
  it('a ogni cambio di password la versione di prima entra in cima alla cronologia', () => {
    const v1 = e()
    const v2 = withHistory(v1, e({ password: 'p2', updatedAt: 2 }))
    const v3 = withHistory(v2, e({ password: 'p3', updatedAt: 3 }))
    expect(v3.history?.map((h) => h.password)).toEqual(['p2', 'p1'])
    expect(v3.history?.[0].at).toBe(2)
    expect(changedFields(v3.history![0], v3)).toEqual(['password'])
  })
  it('logo, colore, categoria o «scaduto» non creano versioni', () => {
    const v2 = withHistory(e(), e({ color: '#fff', categoryId: 'x', expired: true, updatedAt: 2 }))
    expect(v2.history).toBeUndefined()
  })
  it('tiene al massimo 10 versioni', () => {
    let cur = e()
    for (let i = 2; i < 20; i++) cur = withHistory(cur, e({ password: `p${i}`, updatedAt: i }))
    expect(cur.history).toHaveLength(HISTORY_MAX)
    expect(cur.history![0].password).toBe('p18')
  })
  it('ripristinare una versione la toglie dai doppioni e tiene quella attuale', () => {
    const v2 = withHistory(e(), e({ password: 'p2', updatedAt: 2 }))
    const back = withHistory(v2, e({ password: 'p1', updatedAt: 3 }))
    expect(back.password).toBe('p1')
    expect(back.history?.map((h) => h.password)).toEqual(['p2']) // p1 è quella attuale: non si ripete
  })
  it('merge tra dispositivi: due modifiche contemporanee non si perdono', () => {
    const base = e()
    const a = withHistory(base, e({ password: 'da-A', updatedAt: 5 }))
    const b = withHistory(base, e({ password: 'da-B', updatedAt: 6 }))
    const m = mergeEntries([a], [b])[0]
    expect(m.password).toBe('da-B')
    expect(m.history?.map((h) => h.password)).toEqual(['da-A', 'p1'])
    // simmetrico e stabile
    expect(mergeEntries([b], [a])[0]).toEqual(m)
    expect(mergeEntries([m], [a])[0]).toEqual(m)
  })
  it('una copia scritta da una versione vecchia dell\'app (senza cronologia) non la cancella', () => {
    const withH = withHistory(e(), e({ password: 'p2', updatedAt: 2 }))
    const oldApp = e({ password: 'p3', updatedAt: 3 })
    const m = mergeEntries([withH], [oldApp])[0]
    expect(m.history?.map((h) => h.password)).toEqual(['p2', 'p1'])
  })
  it('le voci eliminate non portano cronologia', () => {
    const del = { ...e({ updatedAt: 9 }), deleted: true, password: '' }
    expect(mergeEntryCopies(del, withHistory(e(), e({ password: 'x', updatedAt: 2 })))).toBe(del)
  })
  it('mergeHistory scarta dati rovinati e doppioni', () => {
    const h = mergeHistory(null, [{ title: 't', username: '', password: 'a', url: '', notes: '', at: 1 }], [{ title: 't', username: '', password: 'a', url: '', notes: '', at: 1 }, null as never])
    expect(h).toHaveLength(1)
  })
})
