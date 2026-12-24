import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8')
const css = read('src/styles/tokens.css')
const ref = Object.fromEntries([...css.matchAll(/(--md-ref-palette-[a-z-]+\d+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]))
const roles = (block: string) => Object.fromEntries([...block.matchAll(/--md-sys-color-([a-z-]+): var\((--md-ref-palette-[a-z-]+\d+)\);/g)].map((m) => [m[1], ref[m[2]]]))
const darkStart = css.indexOf("@media (prefers-color-scheme: dark)"), chosenStart = css.indexOf(":root[data-theme='dark'] {")
const THEMES = { chiaro: roles(css.slice(0, darkStart)), 'scuro (dispositivo)': roles(css.slice(darkStart, chosenStart)), 'scuro (scelto)': roles(css.slice(chosenStart)) }

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

const ACCENTS = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning']
const SURFACES = ['surface', 'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest']
/** testo → sfondo, come si usano nell'app: serve almeno 4,5:1 (WCAG 2.2 AA) */
const TEXT = [
  ...ACCENTS.flatMap((a) => [[`on-${a}`, a], [`on-${a}-container`, `${a}-container`]]),
  ...SURFACES.flatMap((s) => ['on-surface', 'on-surface-variant', 'primary', 'secondary', 'error', 'warning', 'success'].map((t) => [t, s])),
  ['on-surface', 'secondary-container'], ['on-surface-variant', 'secondary-container'],
  ['inverse-on-surface', 'inverse-surface'], ['inverse-primary', 'inverse-surface'],
]
/** segni e contorni che servono a capire un controllo: almeno 3:1 */
const MARKS = [['outline', 'surface'], ['outline', 'surface-container'], ['outline', 'surface-container-highest'], ['primary', 'secondary-container'], ['error', 'tertiary-container'], ['warning', 'tertiary-container'], ['success', 'tertiary-container']]

describe('token di Material Design 3', () => {
  for (const [name, t] of Object.entries(THEMES)) {
    it(`contrasto WCAG AA, tema ${name}`, () => {
      const low = [...TEXT.map((p) => [...p, 4.5]), ...MARKS.map((p) => [...p, 3])]
        .map(([a, b, min]) => ({ pair: `${a} su ${b}`, got: contrast(t[a as string], t[b as string]), min: min as number }))
        .filter((x) => !(x.got >= x.min))
      expect(low).toEqual([])
    })
  }
  it('tema scuro: superfici e contorni neutri, tra il nero e l’antracite scuro', () => {
    const t = THEMES['scuro (scelto)']
    for (const r of [...SURFACES, 'surface-dim', 'surface-bright', 'on-surface', 'on-surface-variant', 'outline', 'outline-variant']) expect(t[r], r).toMatch(/^#([0-9a-f]{2})\1\1$/)
    for (const r of [...SURFACES, 'surface-bright']) expect(parseInt(t[r].slice(1, 3), 16), r).toBeLessThanOrEqual(0x39)
  })
  it('i due blocchi del tema scuro sono uguali', () => expect(THEMES['scuro (dispositivo)']).toEqual(THEMES['scuro (scelto)']))
  it('lo sfondo scritto fuori dal CSS coincide con i token', () => {
    const { surface: light } = THEMES.chiaro, { surface: dark } = THEMES['scuro (scelto)']
    for (const f of ['index.html', 'src/lib/theme.ts', 'public/privacy.html']) { expect(read(f)).toContain(light); expect(read(f)).toContain(dark) }
    expect(read('vite.config.ts')).toContain(light)
  })
  it('nessun colore scritto a mano nei componenti', () => {
    const files = ['App.tsx', ...['ui', 'Chrome', 'Loading', 'EntrySheet', 'EntryBits', 'VaultView', 'SettingsView', 'HealthSheet', 'Gate', 'UnlockScreen', 'FamilyCard', 'AppearanceCard', 'GeneratorPanel', 'ConfirmDialog'].map((x) => `components/${x}.tsx`)]
    for (const f of files) expect(read('src/' + f).match(/#[0-9a-f]{6}\b|(?:rgb|hsl)a?\(/gi), f).toBeNull()
  })
})
