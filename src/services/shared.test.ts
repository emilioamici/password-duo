import { beforeAll, describe, expect, it } from 'vitest'
import { setDefaultIterForTests } from './cryptoService'
import {
  changeFamilyPassword, changePersonalSecret, createGroup, createVault, findGroup, makeMember, mergeFiles, parseVault, recoverFromStash, reopen,
  sameFile, sealFile, setMemberPub, unlockVault, upsertMember, withoutKey, type Session,
} from './vaultModel'
import type { Entry, VaultFile } from '../types'

beforeAll(() => setDefaultIterForTests(100_000))

const FAM = 'password-di-famiglia'
const PW = { anna: 'segreto-anna', bruno: 'segreto-bruno', carla: 'segreto-carla' }
const entry = (id: string, over: Partial<Entry> = {}): Entry => ({
  id, title: 'Netflix', categoryId: 'streaming', username: 'u', password: 'p4ss', url: '', notes: '', createdBy: 'm', createdAt: 1, updatedAt: 1, ...over,
})
const addTo = (s: Session, gid: string, e: Entry): Session => ({ ...s, groups: { ...s.groups, [gid]: { ...s.groups[gid], data: { entries: [...s.groups[gid].data.entries, e] } } } })

/** Anna (Capofamiglia), Bruno e Carla: tutti entrati una volta, quindi con la chiave pubblica nell'elenco membri. */
async function family() {
  const { file: f0, session: anna } = await createVault('Casa', { name: 'Anna', email: 'anna@example.com' }, FAM, PW.anna)
  const bruno = makeMember({ name: 'Bruno', email: 'bruno@example.com' }, 1)
  const carla = makeMember({ name: 'Carla', email: 'carla@example.com' }, 2)
  let file = upsertMember(upsertMember(f0, bruno), carla)
  const b = await unlockVault(file, bruno.id, FAM, PW.bruno); file = b.file
  const c = await unlockVault(file, carla.id, FAM, PW.carla); file = c.file
  return { file, anna, bruno: b.session, carla: c.session }
}

describe('voci condivise con alcuni familiari', () => {
  it('ogni membro ha una chiave pubblica in chiaro e la privata solo nel blocco personale', async () => {
    const { file, bruno } = await family()
    expect(file.members.every((m) => typeof m.pub === 'string' && m.pub.length > 40)).toBe(true)
    expect(bruno.personal.keys?.[0].pub).toBe(file.members.find((m) => m.id === bruno.memberId)!.pub)
    expect(JSON.stringify(file)).not.toContain('"d":') // nessuna chiave privata (JWK) in chiaro
  })

  it('una voce condivisa con Bruno la vedono Anna e Bruno, non Carla', async () => {
    const { file, anna, bruno, carla } = await family()
    const g = await createGroup(file, anna, [bruno.memberId])
    const s = addTo(g.session, g.groupId, entry('e1', { title: 'Conto cointestato', password: 'SegretoCondiviso' }))
    const sealed = await sealFile(g.file, s, { groups: [g.groupId] })
    expect(sealed.version).toBe(2)
    const text = JSON.stringify(sealed)
    for (const x of ['Conto cointestato', 'SegretoCondiviso']) expect(text).not.toContain(x)

    const b = await unlockVault(sealed, bruno.memberId, '', PW.bruno)
    expect(b.session.groups[g.groupId].data.entries.map((e) => e.title)).toEqual(['Conto cointestato'])
    const c = await unlockVault(sealed, carla.memberId, '', PW.carla)
    expect(Object.keys(c.session.groups)).toEqual([])
    // anche con la Password di Famiglia Carla non apre il gruppo
    expect(Object.keys((await reopen(sealed, carla)).groups)).toEqual([])
    // Anna la ritrova dopo un nuovo sblocco
    const a = await unlockVault(sealed, anna.memberId, '', PW.anna)
    expect(a.session.groups[g.groupId].data.entries).toHaveLength(1)
    expect(findGroup(sealed, a.session, [bruno.memberId, anna.memberId])).toBe(g.groupId)
    expect(findGroup(sealed, a.session, [carla.memberId, anna.memberId])).toBeNull()
  })

  it('non si condivide con chi non è ancora entrato (manca la chiave pubblica)', async () => {
    const { file, anna } = await family()
    const dario = makeMember({ name: 'Dario', email: 'dario@example.com' }, 3)
    const f = upsertMember(file, dario)
    expect(withoutKey(f, [dario.id]).map((m) => m.name)).toEqual(['Dario'])
    await expect(createGroup(f, anna, [dario.id])).rejects.toThrow(/Dario/)
  })

  it('le modifiche concorrenti allo stesso gruppo si uniscono, e un merge senza chiavi conserva il gruppo', async () => {
    const { file, anna, bruno } = await family()
    const g = await createGroup(file, anna, [bruno.memberId])
    const base = await sealFile(g.file, addTo(g.session, g.groupId, entry('x')), { groups: [g.groupId] })
    const a = await unlockVault(base, anna.memberId, '', PW.anna)
    const b = await unlockVault(base, bruno.memberId, '', PW.bruno)
    const fa = await sealFile(base, addTo(a.session, g.groupId, entry('ya', { updatedAt: 5 })), { groups: [g.groupId] })
    const fb = await sealFile(base, addTo(b.session, g.groupId, entry('yb', { updatedAt: 6 })), { groups: [g.groupId] })
    const m = await mergeFiles(fa, fb, b.session)
    expect(m.session!.groups[g.groupId].data.entries.map((e) => e.id).sort()).toEqual(['x', 'ya', 'yb'])
    const again = await unlockVault(m.file, anna.memberId, '', PW.anna)
    expect(again.session.groups[g.groupId].data.entries).toHaveLength(3)
    // chi non fa parte del gruppo (o è bloccato) lo copia così com'è
    const blind = await mergeFiles(base, m.file, null)
    expect(blind.file.shared).toHaveLength(1)
    expect(blind.file.version).toBe(2)
    // un gruppo nuovo arrivato con la sync si apre subito
    const fresh = await mergeFiles(file, m.file, a.session)
    expect(fresh.session!.groups[g.groupId].data.entries).toHaveLength(3)
  })

  it('un file senza gruppi resta alla versione 1; i file 2 si leggono', async () => {
    const { file, anna } = await family()
    expect(file.version).toBe(1)
    const g = await createGroup(file, anna, [])
    expect(parseVault(JSON.parse(JSON.stringify(g.file))).version).toBe(2)
    expect(sameFile(file, g.file)).toBe(false)
  })

  it('cambiare la password personale o quella di famiglia non tocca le voci condivise', async () => {
    const { file, anna, bruno } = await family()
    const g = await createGroup(file, anna, [bruno.memberId])
    const f1 = await sealFile(g.file, addTo(g.session, g.groupId, entry('k')), { groups: [g.groupId] })
    const b = await unlockVault(f1, bruno.memberId, '', PW.bruno)
    const p = await changePersonalSecret(f1, b.session, 'nuovo-segreto-bruno')
    const f = await changeFamilyPassword(p.file, (await unlockVault(p.file, anna.memberId, '', PW.anna)).session, 'nuova-famiglia')
    const b2 = await unlockVault(f.file, bruno.memberId, 'nuova-famiglia', 'nuovo-segreto-bruno')
    expect(b2.session.groups[g.groupId].data.entries.map((e) => e.id)).toEqual(['k'])
  })

  it('un membro entrato con una versione vecchia riceve la chiave al prossimo sblocco', async () => {
    const { file, bruno } = await family()
    // simula un file scritto da una versione senza chiavi: pub assente
    const old: VaultFile = { ...file, members: file.members.map((m) => (m.id === bruno.memberId ? { ...m, pub: undefined } : m)) }
    const r = await unlockVault(old, bruno.memberId, '', PW.bruno)
    expect(r.resealPersonal).toBe(false) // la chiave privata c'era già
    expect(r.publishPub).toBe(bruno.personal.keys![0].pub)
    expect(setMemberPub(old, bruno.memberId, r.publishPub!).members.find((m) => m.id === bruno.memberId)!.pub).toBe(r.publishPub)
    // una copia senza pub non cancella quella che c'è
    const merged = await mergeFiles(file, { ...old, lastUpdated: file.lastUpdated + 1, members: old.members.map((m) => ({ ...m, updatedAt: m.updatedAt + 10 })) }, null)
    expect(merged.file.members.find((m) => m.id === bruno.memberId)!.pub).toBe(bruno.personal.keys![0].pub)
  })

  it('le voci condivise messe da parte si recuperano', async () => {
    const { file, anna, bruno } = await family()
    const g = await createGroup(file, anna, [bruno.memberId])
    const base = await sealFile(g.file, g.session, { groups: [g.groupId] })
    const b = await unlockVault(base, bruno.memberId, '', PW.bruno)
    const stash = await sealFile(base, addTo(b.session, g.groupId, entry('offline')), { groups: [g.groupId] })
    const r = await recoverFromStash(stash, b.session)
    expect(r.groups).toEqual([g.groupId])
    expect(r.session.groups[g.groupId].data.entries.map((e) => e.id)).toEqual(['offline'])
  })
})
