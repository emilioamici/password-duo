import { describe, expect, it } from 'vitest'
import { detectPlatform } from './platform'
import { aboutLinks } from './about'

describe('piattaforma e info', () => {
  it('riconosce iPhone, iPad che si presenta come Mac, Android e computer', () => {
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios')
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios')
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('desktop')
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android')
  })
  it('i collegamenti senza https non compaiono', () => {
    expect(aboutLinks({ author: 'X', linkedin: 'https://a', instagram: '', github: 'http://b' }).map((l) => l.id)).toEqual(['linkedin'])
  })
})
