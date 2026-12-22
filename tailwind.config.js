const token = (name) => `rgb(var(--md-${name}) / <alpha-value>)`
// ruoli di colore di Material Design 3 (valori in src/index.css)
const ROLES = [
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'success', 'success-container', 'on-success-container', 'warning', 'warning-container', 'on-warning-container',
  'surface', 'on-surface', 'on-surface-variant',
  'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest',
  'outline', 'outline-variant', 'inverse-surface', 'inverse-on-surface', 'inverse-primary',
]
// scala tipografica di Material Design 3: [corpo, interlinea, spaziatura, peso]
const type = (size, lineHeight, letterSpacing, fontWeight) => [`${size / 16}rem`, { lineHeight: `${lineHeight / 16}rem`, letterSpacing: `${letterSpacing}px`, fontWeight: String(fontWeight) }]

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: Object.fromEntries(ROLES.map((r) => [r, token(r)])),
      fontFamily: {
        sans: ['Roboto', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['Roboto Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontSize: {
        'display-md': type(45, 52, 0, 400), 'display-sm': type(36, 44, 0, 400),
        'headline-md': type(28, 36, 0, 400), 'headline-sm': type(24, 32, 0, 400),
        'title-lg': type(22, 28, 0, 400), 'title-md': type(16, 24, 0.15, 500), 'title-sm': type(14, 20, 0.1, 500),
        'body-lg': type(16, 24, 0.5, 400), 'body-md': type(14, 20, 0.25, 400), 'body-sm': type(12, 16, 0.4, 400),
        'label-lg': type(14, 20, 0.1, 500), 'label-md': type(12, 16, 0.5, 500), 'label-sm': type(11, 16, 0.5, 500),
      },
      // forme di Material Design 3: xs 4, sm 8 (rounded-lg), md 12 (rounded-xl), lg 16 (rounded-2xl), xl 28 (rounded-3xl)
      borderRadius: { xs: '4px', '3xl': '28px' },
      boxShadow: { 'elevation-1': 'var(--md-elevation-1)', 'elevation-2': 'var(--md-elevation-2)', 'elevation-3': 'var(--md-elevation-3)' },
    },
  },
  plugins: [],
}
