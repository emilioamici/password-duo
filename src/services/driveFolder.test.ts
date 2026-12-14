import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDb, ensureDefaultFolder, setToken } from './googleDriveService'
import type { VaultFile } from '../types'

/** Un finto Drive: cartelle in memoria, cercate per nome e «'<padre>' in parents». */
function fakeDrive(initial: { id: string; name: string; parent: string }[] = []) {
  const folders = [...initial]
  const created: string[] = []
  const files: { parents?: string[] }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
    const u = decodeURIComponent(url)
    if (u.includes('/upload/') && init?.method === 'POST') {
      const meta = JSON.parse(String(init.body).split('\r\n')[3]) as { parents?: string[] }
      files.push(meta)
      return ok({ id: 'db', name: 'family-vault-db.enc.json', version: '1', modifiedTime: 'now', owners: [{ emailAddress: 'a@b.it' }] })
    }
    if (init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as { name: string; parents?: string[] }
      const f = { id: `f${folders.length + 1}`, name: b.name, parent: b.parents?.[0] ?? 'root' }
      folders.push(f); created.push(`${f.parent}/${f.name}`)
      return ok({ id: f.id })
    }
    const m = /name='([^']+)' and '([^']+)' in parents/.exec(u)
    return ok({ files: folders.filter((f) => f.name === m?.[1] && f.parent === m?.[2]).map(({ id, name }) => ({ id, name })) })
  }))
  return { created, files }
}

beforeEach(() => setToken('t', 3600))
afterEach(() => vi.unstubAllGlobals())

describe('cartella _password-duo-DB', () => {
  it('crea _password-duo-DB nella radice se manca', async () => {
    const d = fakeDrive()
    expect(await ensureDefaultFolder()).toBe('f1')
    expect(d.created).toEqual(['root/_password-duo-DB'])
  })

  it('riusa la cartella che esiste già', async () => {
    const d = fakeDrive([{ id: 'a', name: '_password-duo-DB', parent: 'root' }])
    expect(await ensureDefaultFolder()).toBe('a')
    expect(d.created).toEqual([])
  })

  it('due richieste insieme non duplicano la cartella', async () => {
    const d = fakeDrive()
    const [x, y] = await Promise.all([ensureDefaultFolder(), ensureDefaultFolder()])
    expect(x).toBe(y)
    expect(d.created).toHaveLength(1)
  })

  it('il file della cassaforte nasce dentro _password-duo-DB', async () => {
    const d = fakeDrive([{ id: 'a', name: '_password-duo-DB', parent: 'root' }])
    await createDb({ schema: 'family-vault', version: 1, vaultId: 'v', houseName: 'Casa', lastUpdated: 1, common: { rev: 1, updatedAt: 1, kdf: { alg: 'PBKDF2-SHA256', iter: 600000, salt: 's' }, iv: 'i', ct: 'c' }, members: [] } as VaultFile)
    expect(d.files[0].parents).toEqual(['a'])
  })
})
