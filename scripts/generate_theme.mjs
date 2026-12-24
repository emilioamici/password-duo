/**
 * Genera src/styles/tokens.css: tutti i token di Material Design 3 / M3 Expressive usati dall'app (colori, testi, forme, elevazione, stati, movimento).
 *
 *   node scripts/generate_theme.mjs                      colori attuali
 *   node scripts/generate_theme.mjs '#6750A4'            altro colore di partenza (il terziario si ricava dal colore)
 *   node scripts/generate_theme.mjs '#c7e1d8' '#b0520f'  colore di partenza e terziario
 *
 * Aggiorna anche il colore di sfondo scritto fuori dal CSS (index.html, manifest, src/lib/theme.ts, public/privacy.html).
 * Il contrasto WCAG AA di ogni coppia è controllato da src/styles/tokens.test.ts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { Hct, TonalPalette, argbFromHex, hexFromArgb } from '@material/material-color-utilities'

const DEFAULT_SEED = '#c7e1d8' // verde acqua dell'icona
const DEFAULT_TERTIARY = '#b0520f' // arancio di Mochi
const HEX = /^#[0-9a-f]{6}$/i
const seed = process.argv[2] ?? DEFAULT_SEED
const third = process.argv[3] ?? (seed.toLowerCase() === DEFAULT_SEED ? DEFAULT_TERTIARY : undefined)
for (const c of [seed, third]) if (c !== undefined && !HEX.test(c)) { console.error(`Colore non valido: ${c} (serve un HEX come #6750A4)`); process.exit(1) }

// ── Palette tonali ───────────────────────────────────────────────────────────────────────────────────────────────
const hct = (hex) => Hct.fromInt(argbFromHex(hex))
const s = hct(seed), t = third ? hct(third) : null
const PALETTES = {
  primary: TonalPalette.fromHueAndChroma(s.hue, Math.max(40, s.chroma)),
  secondary: TonalPalette.fromHueAndChroma(s.hue, 18),
  tertiary: TonalPalette.fromHueAndChroma(t ? t.hue : (s.hue + 60) % 360, t ? 48 : 32),
  neutral: TonalPalette.fromHueAndChroma(s.hue, 6),
  'neutral-variant': TonalPalette.fromHueAndChroma(s.hue, 9),
  // superfici del tema scuro: grigi senza tinta (croma 0), tra il nero e l'antracite scuro, come in Money Duo
  'neutral-dark': TonalPalette.fromHueAndChroma(s.hue, 0),
  error: TonalPalette.fromHueAndChroma(25, 84),
  // colori estesi, con le stesse tonalità dei ruoli
  success: TonalPalette.fromHueAndChroma(150, 44),
  warning: TonalPalette.fromHueAndChroma(80, 39),
}
const N = 'neutral', NV = 'neutral-variant', ND = 'neutral-dark'
/** ruolo → [palette, tono chiaro, tono scuro]; nel tema scuro i neutri vengono sempre da `neutral-dark` */
const ROLES = {}
for (const p of ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning']) {
  ROLES[p] = [p, 40, 80]; ROLES[`on-${p}`] = [p, 100, 20]
  ROLES[`${p}-container`] = [p, 90, 30]; ROLES[`on-${p}-container`] = [p, 30, 90]
}
Object.assign(ROLES, {
  surface: [N, 98, 6], 'surface-dim': [N, 87, 6], 'surface-bright': [N, 98, 24],
  'surface-container-lowest': [N, 100, 4], 'surface-container-low': [N, 96, 10], 'surface-container': [N, 94, 12],
  'surface-container-high': [N, 92, 17], 'surface-container-highest': [N, 90, 22],
  'on-surface': [N, 10, 90], 'on-surface-variant': [NV, 30, 80], outline: [NV, 50, 60], 'outline-variant': [NV, 80, 30],
  'inverse-surface': [N, 20, 90], 'inverse-on-surface': [N, 95, 20], 'inverse-primary': ['primary', 80, 40],
  scrim: [N, 0, 0], shadow: [N, 0, 0],
})
const paletteOf = (p, dark) => (dark && (p === N || p === NV) ? ND : p)
const tones = {}
for (const [p, l, d] of Object.values(ROLES)) { (tones[p] ??= new Set()).add(l); (tones[paletteOf(p, true)] ??= new Set()).add(d) }
const hex = (p, tone) => hexFromArgb(PALETTES[p].tone(tone))
const ref = Object.entries(tones).flatMap(([p, set]) => [...set].sort((a, b) => a - b).map((x) => `  --md-ref-palette-${p}${x}: ${hex(p, x)};`))
const sys = (i, pad) => Object.entries(ROLES).map(([r, v]) => `${pad}--md-sys-color-${r}: var(--md-ref-palette-${paletteOf(v[0], i === 2)}${v[i]});`)

// ── Testi: [corpo, interlinea, spaziatura, peso, peso «emphasized»] ──────────────────────────────────────────────
const TYPE = {
  'display-large': [57, 64, -0.25, 400, 500], 'display-medium': [45, 52, 0, 400, 500], 'display-small': [36, 44, 0, 400, 500],
  'headline-large': [32, 40, 0, 400, 500], 'headline-medium': [28, 36, 0, 400, 500], 'headline-small': [24, 32, 0, 400, 500],
  'title-large': [22, 28, 0, 400, 500], 'title-medium': [16, 24, 0.15, 500, 700], 'title-small': [14, 20, 0.1, 500, 700],
  'body-large': [16, 24, 0.5, 400, 500], 'body-medium': [14, 20, 0.25, 400, 500], 'body-small': [12, 16, 0.4, 400, 500],
  'label-large': [14, 20, 0.1, 500, 700], 'label-medium': [12, 16, 0.5, 500, 700], 'label-small': [11, 16, 0.5, 500, 700],
}
const type = Object.entries(TYPE).flatMap(([k, [size, line, track, w, e]]) => {
  const n = `  --md-sys-typescale-${k}`
  return [`${n}-size: ${size / 16}rem; ${n.trim()}-line-height: ${line / 16}rem; ${n.trim()}-tracking: ${track / 16}rem; ${n.trim()}-weight: ${w}; ${n.trim()}-emphasized-weight: ${e};`]
})

// ── Movimento: le molle di M3 Expressive come curve linear() (con una cubic-bezier di riserva) ───────────────────
/** nome → [smorzamento, rigidità, curva di riserva]: tabella «Convert springs to curves» di m3.material.io; gli stessi numeri sono in src/lib/motion.ts */
const SPRINGS = {
  'fast-spatial': [0.6, 800, '350ms cubic-bezier(0.42, 1.67, 0.21, 0.9)'], 'default-spatial': [0.8, 380, '500ms cubic-bezier(0.38, 1.21, 0.22, 1)'], 'slow-spatial': [0.8, 200, '650ms cubic-bezier(0.39, 1.29, 0.35, 0.98)'],
  'fast-effects': [1, 3800, '150ms cubic-bezier(0.31, 0.94, 0.34, 1)'], 'default-effects': [1, 1600, '200ms cubic-bezier(0.34, 0.8, 0.34, 1)'], 'slow-effects': [1, 800, '300ms cubic-bezier(0.34, 0.88, 0.34, 1)'],
}
function spring(z, k) {
  const w = Math.sqrt(k)
  const x = (t) => {
    if (z === 1) return 1 - Math.exp(-w * t) * (1 + w * t)
    const d = w * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t))
  }
  let end = 0
  for (let t = 0; t < 3; t += 0.001) if (Math.abs(1 - x(t)) > 0.004) end = t
  const n = 24
  return { ms: Math.ceil((end * 1000) / 10) * 10, curve: `linear(${Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : +x((end * i) / n).toFixed(3))).join(', ')})` }
}
const springs = Object.entries(SPRINGS).map(([k, [z, stiff, alt]]) => ({ k, alt, ...spring(z, stiff) }))

// ── Forme di M3 Expressive come poligoni con lo stesso numero di punti, così possono trasformarsi l'una nell'altra ─
const POINTS = 90
const polygon = (r) => {
  const pts = Array.from({ length: POINTS }, (_, i) => { const a = (i / POINTS) * 2 * Math.PI; const q = r(a); return [q * Math.sin(a), -q * Math.cos(a)] })
  const max = Math.max(...pts.flat().map(Math.abs))
  return `polygon(${pts.map(([x, y]) => `${+(50 + (x / max) * 50).toFixed(1)}% ${+(50 + (y / max) * 50).toFixed(1)}%`).join(',')})`
}
const ellipse = (b, rot) => (a) => b / Math.hypot(b * Math.cos(a - rot), Math.sin(a - rot))
const SHAPES = {
  circle: () => 1,
  'cookie-9': (a) => 1 + 0.07 * Math.cos(9 * a),
  'cookie-4': (a) => 1 + 0.13 * Math.cos(4 * a + Math.PI),
  sunny: (a) => 1 + 0.09 * Math.cos(8 * a) - 0.02 * Math.cos(16 * a),
  'soft-burst': (a) => 1 + 0.12 * Math.cos(10 * a) + 0.02 * Math.cos(20 * a),
  pentagon: (a) => 1 + 0.07 * Math.cos(5 * a) + 0.012 * Math.cos(10 * a),
  oval: ellipse(0.68, Math.PI / 4),
}

// ── Scrittura ────────────────────────────────────────────────────────────────────────────────────────────────────
const OUT = new URL('../src/styles/tokens.css', import.meta.url)
const old = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
const oldTone = (p, n) => old.match(new RegExp(`--md-ref-palette-${p}${n}: (#[0-9a-f]{6})`))?.[1]
const dark = (pad) => [...sys(2, pad), `${pad}--md-sys-color-tint-base: var(--md-sys-color-surface-container-highest);`, `${pad}color-scheme: dark;`].join('\n')

writeFileSync(OUT, `/* File generato da scripts/generate_theme.mjs: non modificarlo a mano.
   Token di Material Design 3 / M3 Expressive. Colore di partenza ${seed}${third ? `, terziario ${third}` : ''}. */
:root {
  /* palette tonali (reference token) */
${ref.join('\n')}

  /* ruoli di colore, tema chiaro (system token) */
${sys(1, '  ').join('\n')}
  --md-sys-color-tint-base: var(--md-sys-color-surface-container-lowest); /* base su cui si stemperano i colori scelti dall'utente */
  color-scheme: light dark;

  /* testi */
  --md-ref-typeface-brand: 'Google Sans Flex', Roboto, system-ui, -apple-system, 'Segoe UI', sans-serif;
  --md-ref-typeface-plain: var(--md-ref-typeface-brand);
  --md-ref-typeface-mono: 'Roboto Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
${type.join('\n')}

  /* forme */
  --md-sys-shape-corner-none: 0px;
  --md-sys-shape-corner-extra-small: 4px;
  --md-sys-shape-corner-small: 8px;
  --md-sys-shape-corner-medium: 12px;
  --md-sys-shape-corner-large: 16px;
  --md-sys-shape-corner-large-increased: 20px;
  --md-sys-shape-corner-extra-large: 28px;
  --md-sys-shape-corner-extra-large-increased: 32px;
  --md-sys-shape-corner-extra-extra-large: 48px;
  --md-sys-shape-corner-full: 9999px;
${Object.entries(SHAPES).map(([k, r]) => `  --md-sys-shape-${k}: ${polygon(r)};`).join('\n')}

  /* elevazione: ombre solo per ciò che galleggia (FAB, finestre, avvisi); il resto usa i toni di surface-container */
  --md-sys-elevation-level0: none;
  --md-sys-elevation-level1: 0 1px 2px rgb(0 0 0 / .3), 0 1px 3px 1px rgb(0 0 0 / .15);
  --md-sys-elevation-level2: 0 1px 2px rgb(0 0 0 / .3), 0 2px 6px 2px rgb(0 0 0 / .15);
  --md-sys-elevation-level3: 0 1px 3px rgb(0 0 0 / .3), 0 4px 8px 3px rgb(0 0 0 / .15);

  /* livelli di stato */
  --md-sys-state-hover-state-layer-opacity: 8%;
  --md-sys-state-focus-state-layer-opacity: 10%;
  --md-sys-state-pressed-state-layer-opacity: 10%;
  --md-sys-state-dragged-state-layer-opacity: 16%;
  --md-sys-state-disabled-container-opacity: 12%;
  --md-sys-state-disabled-content-opacity: 38%;

  /* movimento */
  --md-sys-motion-easing-emphasized: cubic-bezier(0.2, 0, 0, 1);
  --md-sys-motion-easing-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1);
  --md-sys-motion-easing-emphasized-accelerate: cubic-bezier(0.3, 0, 0.8, 0.15);
  --md-sys-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1);
${[['short1', 50], ['short2', 100], ['short3', 150], ['short4', 200], ['medium1', 250], ['medium2', 300], ['medium4', 400], ['long2', 500]].map(([k, v]) => `  --md-sys-motion-duration-${k}: ${v}ms;`).join('\n')}
${springs.map((x) => `  --md-sys-motion-spring-${x.k}: ${x.alt};`).join('\n')}
}
@supports (transition-timing-function: linear(0, 1)) {
  :root {
${springs.map((x) => `    --md-sys-motion-spring-${x.k}: ${x.ms}ms ${x.curve};`).join('\n')}
  }
}

/* tema scuro: quello del dispositivo, se non si è scelto il chiaro, oppure quello scelto nelle impostazioni */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${dark('    ')}
  }
}
:root[data-theme='dark'] {
${dark('  ')}
}
:root[data-theme='light'] { color-scheme: light; }
/* «Aumenta contrasto»: contorni e testi secondari più netti */
@media (prefers-contrast: more) {
  :root:root { --md-sys-color-outline-variant: var(--md-sys-color-outline); --md-sys-color-on-surface-variant: var(--md-sys-color-on-surface); }
}
`)

// lo sfondo scritto fuori dal CSS (barra di stato del telefono, manifest, pagina della privacy)
const swap = [[oldTone(N, 98), hex(N, 98)], [oldTone(ND, 6) ?? oldTone(N, 6), hex(ND, 6)]].filter(([a, b]) => a && a !== b)
if (swap.length) for (const f of ['index.html', 'vite.config.ts', 'src/lib/theme.ts', 'public/privacy.html']) {
  const u = new URL('../' + f, import.meta.url)
  writeFileSync(u, swap.reduce((x, [a, b]) => x.replaceAll(a, b), readFileSync(u, 'utf8')))
}
console.log(`tokens.css aggiornato: seed ${seed}, sfondo ${hex(N, 98)} / ${hex(ND, 6)}`)
