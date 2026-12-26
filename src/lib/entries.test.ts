import { describe, expect, it } from 'vitest'
import { initial } from './entries'

describe('iniziale del nome (avatar delle persone)', () => {
  it('prima lettera, maiuscola, senza spazi davanti', () => {
    expect(initial({ name: 'Anna Rossi' })).toBe('A')
    expect(initial({ name: '  èlia' })).toBe('È')
  })
  it('non spezza i caratteri fuori dal piano base e regge un nome vuoto', () => {
    expect(initial({ name: '𝒜da' })).toBe('𝒜')
    expect(initial({ name: ' ' })).toBe('?')
  })
})
