// Aggiornamento automatico: due versioni della build servite una dopo l'altra. A cassaforte sbloccata non succede nulla, appena si blocca l'app si aggiorna da sola.
const { chromium, devices } = require('playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const DIST = path.resolve('dist'), PORT = 4174
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
let release = 1
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = path.join(DIST, p === '/' ? 'index.html' : p)
  if (!file.startsWith(DIST) || !fs.existsSync(file)) { res.writeHead(404); return res.end() }
  let body = fs.readFileSync(file)
  if (p === '/sw.js') body = Buffer.concat([body, Buffer.from(`\n// versione ${release}`)]) // basta un byte diverso perché il browser veda una versione nuova
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(body)
})
const errs = []
const ok = (c, m) => { console.log(c ? '  ok  ' : '  FAIL', m); if (!c) errs.push(m) }

;(async () => {
  // le attese del service worker non hanno un limite proprio: senza questo, se qualcosa non va la prova resterebbe ferma per ore
  setTimeout(() => { console.error('  FAIL tempo scaduto (la build deve avere come base «/»)', errs); process.exit(1) }, 120_000)
  await new Promise((r) => server.listen(PORT, r))
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
  let loads = 0
  page.on('load', () => { loads++ })
  /** pubblica una versione nuova e aspetta che il browser l'abbia scaricata */
  const publish = async () => {
    release++
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
  }
  const waiting = () => page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting, null, { timeout: 15000 })
  const reloaded = async (n) => { for (let i = 0; i < 80 && loads < n; i++) await page.waitForTimeout(100); return loads === n }

  await page.goto(`http://localhost:${PORT}/`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // dalla seconda apertura la pagina è gestita dal service worker
  await page.click('text=Usa solo su questo dispositivo')
  await page.fill('#hn', 'Casa Rossi'); await page.fill('#on', 'Anna')
  for (const l of ['Password di Famiglia', 'Ripeti Password di Famiglia']) await page.fill(`[aria-label="${l}"]`, 'famiglia-segreta-2026')
  for (const l of ['Password personale', 'Ripeti password personale']) await page.fill(`[aria-label="${l}"]`, 'personale-anna-123')

  loads = 0
  await publish(); await waiting(); await page.waitForTimeout(2500)
  ok(loads === 0 && await page.inputValue('#on') === 'Anna', 'mentre si crea la cassaforte non si ricarica')
  await page.click('button:has-text("Crea cassaforte")')
  await page.waitForSelector('text=La cassaforte è vuota', { timeout: 20000 })
  await page.click('[aria-label="Nuova voce"]'); await page.fill('#et', 'Netflix')
  await page.waitForTimeout(2500)
  ok(loads === 0 && await page.inputValue('#et') === 'Netflix', 'mentre si scrive una voce non si ricarica')
  ok(await page.locator('button:has-text("Aggiorna")').count() === 0, 'nessun tasto «Aggiorna»')
  await page.click('button:has-text("Salva")'); await page.waitForSelector('[aria-label="Apri Netflix"]')
  await page.click('[aria-label="Blocca ora"]')
  ok(await reloaded(1), 'appena si blocca la cassaforte si aggiorna da sola')
  await page.waitForSelector('text=Cassaforte bloccata')
  ok(await page.evaluate(async () => !(await navigator.serviceWorker.getRegistration()).waiting), 'la versione nuova è attiva')

  await page.fill('[aria-label="Password personale"]', 'personale-anna-123')
  await publish(); await waiting(); await page.waitForTimeout(2500)
  ok(loads === 1, 'con la password già scritta non si ricarica')
  await page.click('button[type=submit]')
  await page.waitForSelector('[aria-label="Apri Netflix"]', { timeout: 20000 })
  ok(true, 'la voce salvata prima dell\'aggiornamento c\'è ancora')

  // due schede: l'aggiornamento parte da quella bloccata, quella in uso aspetta
  await page.click('[aria-label="Nuova voce"]'); await page.fill('#et', 'Spotify')
  const other = await ctx.newPage()
  await other.goto(`http://localhost:${PORT}/`); await other.waitForSelector('text=Cassaforte bloccata')
  await other.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration()).waiting, null, { timeout: 15000 })
  await page.waitForTimeout(2500)
  ok(loads === 1 && await page.inputValue('#et') === 'Spotify', 'se si aggiorna un\'altra scheda, quella in uso non perde nulla')
  await page.click('button:has-text("Salva")'); await page.waitForSelector('[aria-label="Apri Spotify"]')
  await page.click('[aria-label="Blocca ora"]')
  ok(await reloaded(2), 'poi si ricarica anche lei, una volta bloccata')

  // a cassaforte bloccata e senza toccare nulla
  await page.waitForSelector('text=Cassaforte bloccata')
  await publish()
  ok(await reloaded(3), 'a cassaforte bloccata si aggiorna da sola')
  await page.waitForTimeout(3000)
  ok(loads === 3, 'e si ricarica una volta sola')

  await browser.close(); server.close()
  console.log(errs.length ? errs : 'no errors')
  process.exit(errs.length ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
