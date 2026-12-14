import { describe, expect, it } from 'vitest'
import { googleName, makeMember, removeMember, syncMemberName } from './vaultModel'
import type { VaultFile } from '../types'

const block = { rev: 1, updatedAt: 1, kdf: { alg: 'PBKDF2-SHA256' as const, iter: 1, salt: '' }, iv: '', ct: '' }
const vault = (): VaultFile => ({
  schema: 'family-vault', version: 1, vaultId: 'v', houseName: 'Casa', lastUpdated: 1, common: block,
  members: [makeMember({ id: 'a', name: 'Anna Rossi', email: 'anna@example.com' }), makeMember({ id: 'b', name: 'bruno', email: 'bruno@example.com' }, 1)],
})

describe('nomi dei membri dall’account Google', () => {
  it('googleName usa il nome dell’account, o la parte prima della @ se manca', () => {
    expect(googleName({ name: '  Bruno   Rossi ', email: 'bruno@example.com' })).toBe('Bruno Rossi')
    expect(googleName({ name: '', email: 'bruno@example.com' })).toBe('bruno')
    expect(googleName({ email: 'carla@example.com' })).toBe('carla')
  })

  it('syncMemberName aggiorna solo il membro indicato e solo se il nome cambia', () => {
    const f = vault()
    const g = syncMemberName(f, 'b', 'Bruno Rossi')
    expect(g.members.find((m) => m.id === 'b')?.name).toBe('Bruno Rossi')
    expect(g.members.find((m) => m.id === 'a')?.name).toBe('Anna Rossi')
    expect(syncMemberName(g, 'b', 'Bruno Rossi')).toBe(g)
    expect(syncMemberName(f, 'b', '  ')).toBe(f)
    expect(syncMemberName(f, 'zz', 'X')).toBe(f)
  })

  it('non rinomina un membro rimosso', () => {
    const f = removeMember(vault(), 'b')
    expect(syncMemberName(f, 'b', 'Bruno Rossi')).toBe(f)
  })
})
