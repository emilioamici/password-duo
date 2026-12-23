// I valori stanno tutti in src/styles/tokens.css (token ufficiali di Material Design 3): qui si dà solo il nome alle classi.
const ROLES = [
  ...['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'].flatMap((r) => [r, `on-${r}`, `${r}-container`, `on-${r}-container`]),
  'surface', 'surface-dim', 'surface-bright', 'on-surface', 'on-surface-variant',
  'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest',
  'outline', 'outline-variant', 'inverse-surface', 'inverse-on-surface', 'inverse-primary', 'scrim',
]
/** colore pieno, oppure velato quando la classe chiede un'opacità (`bg-scrim/32`) */
const role = (r) => ({ opacityValue }) => {
  const v = `var(--md-sys-color-${r})`
  return opacityValue === undefined || String(opacityValue).startsWith('var(') ? v : `color-mix(in srgb, ${v} ${Number(opacityValue) * 100}%, transparent)`
}
const SIZES = { lg: 'large', md: 'medium', sm: 'small' }
const type = Object.fromEntries(['display', 'headline', 'title', 'body', 'label'].flatMap((t) => Object.entries(SIZES).map(([k, size]) => {
  const v = (p) => `var(--md-sys-typescale-${t}-${size}-${p})`
  return [`${t}-${k}`, [v('size'), { lineHeight: v('line-height'), letterSpacing: v('tracking'), fontWeight: v('weight') }]]
})))
const corner = (n) => `var(--md-sys-shape-corner-${n})`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // classi di finestra di Material Design 3: compatta (telefono), media (tablet), espansa, grande (computer)
    screens: { medium: '600px', expanded: '840px', large: '1200px' },
    // bianco solo dietro loghi e codici QR, che non sono dell'app
    colors: { transparent: 'transparent', current: 'currentColor', inherit: 'inherit', white: '#fff', ...Object.fromEntries(ROLES.map((r) => [r, role(r)])) },
    fontSize: type,
    fontFamily: { sans: 'var(--md-ref-typeface-plain)', brand: 'var(--md-ref-typeface-brand)', mono: 'var(--md-ref-typeface-mono)' },
    borderRadius: {
      none: corner('none'), xs: corner('extra-small'), sm: corner('small'), md: corner('medium'), lg: corner('large'), 'lg-inc': corner('large-increased'),
      xl: corner('extra-large'), 'xl-inc': corner('extra-large-increased'), xxl: corner('extra-extra-large'), full: corner('full'),
    },
    boxShadow: { none: 'none', 'elevation-1': 'var(--md-sys-elevation-level1)', 'elevation-2': 'var(--md-sys-elevation-level2)', 'elevation-3': 'var(--md-sys-elevation-level3)' },
    extend: { opacity: { 32: '0.32', 38: '0.38' } },
  },
  plugins: [],
}
