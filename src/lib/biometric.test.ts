import { describe, expect, it } from 'vitest'
import { BioError, openSecrets, sealSecrets } from './biometric'

const prf = (fill: number) => { const b = new Uint8Array(new ArrayBuffer(32)); b.fill(fill); return b }

describe('sblocco biometrico: cifratura della password personale con il segreto PRF', () => {
  it('apre con lo stesso segreto, stessa cassaforte e stesso membro', async () => {
    const box = await sealSecrets(prf(7), { personal: 'personale-123' }, 'v1', 'm1')
    expect(box.ct).not.toContain('personale')
    await expect(openSecrets(prf(7), { ...box, vaultId: 'v1', memberId: 'm1' })).resolves.toEqual({ personal: 'personale-123' })
  })
  it('rifiuta un altro segreto, un\'altra cassaforte o un altro membro', async () => {
    const box = await sealSecrets(prf(7), { personal: 'b' }, 'v1', 'm1')
    await expect(openSecrets(prf(8), { ...box, vaultId: 'v1', memberId: 'm1' })).rejects.toBeInstanceOf(BioError)
    await expect(openSecrets(prf(7), { ...box, vaultId: 'v2', memberId: 'm1' })).rejects.toBeInstanceOf(BioError)
    await expect(openSecrets(prf(7), { ...box, vaultId: 'v1', memberId: 'm2' })).rejects.toBeInstanceOf(BioError)
  })
  it('rifiuta un segreto troppo corto', async () => {
    await expect(sealSecrets(new Uint8Array(new ArrayBuffer(16)), { personal: 'b' }, 'v', 'm')).rejects.toBeInstanceOf(BioError)
  })
})
