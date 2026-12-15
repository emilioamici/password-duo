import { beforeAll, describe, expect, it } from 'vitest'
import { BackupPasswordError, dupKey, isBackup, makeBackup, openBackup, type BackupData } from './backup'
import { setDefaultIterForTests } from '../services/cryptoService'

beforeAll(() => setDefaultIterForTests(100_000))

const data: BackupData = {
  houseName: 'Casa', exportedAt: 1765800000000, categories: [{ id: 'finance', name: 'Finanza & Banche' }],
  entries: [{ id: 'e1', title: 'Banca', categoryId: 'finance', username: 'u', password: 'segreta', url: '', notes: '', createdBy: 'm', createdAt: 1, updatedAt: 2, scope: 'personal', history: [{ title: 'Banca', username: 'u', password: 'vecchia', url: '', notes: '', at: 1 }] }],
}

describe('backup cifrato', () => {
  it('si apre solo con la sua password e non contiene testo in chiaro', async () => {
    const f = await makeBackup(data, 'password-del-backup')
    const text = JSON.stringify(f)
    expect(isBackup(JSON.parse(text))).toBe(true)
    expect(text).not.toContain('segreta')
    expect(text).not.toContain('Banca')
    expect(f.count).toBe(1)
    const back = await openBackup(JSON.parse(text), 'password-del-backup')
    expect(back.entries[0]).toMatchObject({ title: 'Banca', password: 'segreta' })
    expect(back.entries[0].history?.[0].password).toBe('vecchia')
    await expect(openBackup(f, 'password-sbagliata')).rejects.toBeInstanceOf(BackupPasswordError)
  })
  it('rifiuta password del backup troppo corte e file alterati', async () => {
    await expect(makeBackup(data, 'corta')).rejects.toThrow()
    const f = await makeBackup(data, 'password-del-backup')
    await expect(openBackup({ ...f, createdAt: f.createdAt + 1 }, 'password-del-backup')).rejects.toBeInstanceOf(BackupPasswordError)
  })
  it('riconosce i doppioni ignorando maiuscole nel titolo e nell\'username', () => {
    expect(dupKey({ title: ' Banca ', username: 'U', password: 'x' })).toBe(dupKey({ title: 'banca', username: 'u', password: 'x' }))
    expect(dupKey({ title: 'banca', username: 'u', password: 'X' })).not.toBe(dupKey({ title: 'banca', username: 'u', password: 'x' }))
  })
})
