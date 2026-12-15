import { describe, expect, it } from 'vitest'
import { applyMapping, autoMap, categoryFor, detectSource, parseCsv, parseJsonTable } from './csv'

describe('csv', () => {
  it('gestisce virgolette, "" e a-capo nei campi', () => {
    const rows = parseCsv('"Account","Login Name","Password","Comments"\r\n"Net ""flix""","me@x.it","p,w","riga1\nriga2"\r\nb,u,pw,\r\n')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toEqual(['Net "flix"', 'me@x.it', 'p,w', 'riga1\nriga2'])
    expect(rows[2]).toEqual(['b', 'u', 'pw', ''])
  })
  it('riconosce il punto e virgola e il BOM', () => {
    expect(parseCsv('﻿title;password\na;b')[1]).toEqual(['a', 'b'])
  })
  it('mappa le colonne KeePass e applica la mappatura', () => {
    const rows = parseCsv('"Group","Title","Username","Password","URL","Notes"\n"Banche","Intesa","u","pw","https://x.it","n"')
    const map = autoMap(rows[0])
    expect(map).toMatchObject({ title: 1, username: 2, password: 3, url: 4, notes: 5, group: 0 })
    expect(applyMapping(rows.slice(1), map)[0]).toMatchObject({ title: 'Intesa', password: 'pw', group: 'Banche' })
  })
  it('JSON annidato (Bitwarden) diventa tabella', () => {
    const t = parseJsonTable(JSON.stringify({ items: [{ name: 'A', login: { username: 'u', password: 'p', uris: [{ uri: 'https://a.it' }] } }] }))
    const map = autoMap(t[0])
    expect(applyMapping(t.slice(1), map)[0]).toMatchObject({ title: 'A', username: 'u', password: 'p', url: 'https://a.it' })
  })
  it('i gruppi sconosciuti finiscono in Generale', () => {
    const cats = [{ id: 'finance', name: 'Finanza & Banche' }]
    expect(categoryFor('finanza & banche', cats)).toBe('finance')
    expect(categoryFor('Root/Altro', cats)).toBe('general')
  })
  it('Chrome: name,url,username,password,note', () => {
    const rows = parseCsv('name,url,username,password,note\nnetflix.com,https://www.netflix.com/login,me@x.it,pw1,nota\n')
    expect(detectSource(rows[0])).toBe('chrome')
    expect(applyMapping(rows.slice(1), autoMap(rows[0]))[0]).toEqual({ title: 'netflix.com', username: 'me@x.it', password: 'pw1', url: 'https://www.netflix.com/login', notes: 'nota', group: '' })
  })
  it('Bitwarden CSV: folder, name, login_uri, login_username, login_password', () => {
    const rows = parseCsv('folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\nBanche,,login,Intesa,n,,0,https://intesa.it,u,pw,\n')
    expect(detectSource(rows[0])).toBe('bitwarden')
    expect(applyMapping(rows.slice(1), autoMap(rows[0]))[0]).toEqual({ title: 'Intesa', username: 'u', password: 'pw', url: 'https://intesa.it', notes: 'n', group: 'Banche' })
  })
  it('KeePassXC e KeePass', () => {
    const xc = parseCsv('"Group","Title","Username","Password","URL","Notes","TOTP","Icon","Last Modified","Created"\n"Root/Banche","Intesa","u","pw","https://x.it","","","0","",""')
    expect(detectSource(xc[0])).toBe('keepassxc')
    expect(applyMapping(xc.slice(1), autoMap(xc[0]))[0]).toMatchObject({ title: 'Intesa', group: 'Root/Banche' })
    expect(categoryFor('Root/Finanza & Banche', [{ id: 'finance', name: 'Finanza & Banche' }])).toBe('finance')
    const kp = parseCsv('"Account","Login Name","Password","Web Site","Comments"\n"Posta","me","pw","https://p.it","c"')
    expect(detectSource(kp[0])).toBe('keepass')
    expect(applyMapping(kp.slice(1), autoMap(kp[0]))[0]).toEqual({ title: 'Posta', username: 'me', password: 'pw', url: 'https://p.it', notes: 'c', group: '' })
  })
})
