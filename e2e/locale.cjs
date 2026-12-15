const { chromium, devices } = require('playwright')
const S = process.argv[2] || 'e2e/out'; require('fs').mkdirSync(S + '/shots', { recursive: true })
;(async () => {
  const browser = await chromium.launch()
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], colorScheme: scheme, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
    await page.goto('http://localhost:4173/')
    await page.waitForSelector('text=Accedi con Google')
    await page.screenshot({ path: `${S}/shots/${scheme}-1-gate.png` })
    await page.click('text=Usa solo su questo dispositivo')
    await page.fill('#hn', 'Casa Rossi'); await page.fill('#on', 'Anna')
    await page.fill('[aria-label="Password di Famiglia"]', 'famiglia-segreta-2026')
    await page.fill('[aria-label="Ripeti Password di Famiglia"]', 'famiglia-segreta-2026')
    await page.fill('[aria-label="Password personale"]', 'personale-anna-123')
    await page.fill('[aria-label="Ripeti password personale"]', 'personale-anna-123')
    await page.screenshot({ path: `${S}/shots/${scheme}-2-create.png` })
    await page.click('button:has-text("Crea cassaforte")')
    await page.waitForSelector('text=La cassaforte è vuota', { timeout: 20000 })
    await page.screenshot({ path: `${S}/shots/${scheme}-3-empty.png` })
    // nuova voce personale
    await page.click('[aria-label="Nuova voce"]')
    await page.fill('#et', 'Netflix'); await page.fill('#eu', 'anna@example.com')
    await page.getByRole('button', { name: 'Genera', exact: true }).click()
    await page.fill('#ew', 'netflix.com'); await page.fill('#en', 'PIN 4321')
    await page.screenshot({ path: `${S}/shots/${scheme}-4-entry.png` })
    await page.click('button:has-text("Salva")')
    // nuova voce comune
    await page.click('[aria-label="Nuova voce"]')
    await page.click('button:has-text("Comune")')
    await page.fill('#et', 'Wi-Fi Casa'); await page.fill('#eu', 'router')
    await page.getByRole('button', { name: 'Genera', exact: true }).click(); await page.click('button:has-text("Salva")')
    await page.waitForSelector('[data-testid=count]:has-text("2")')
    await page.screenshot({ path: `${S}/shots/${scheme}-5-vault.png` })
    // logo caricato dal dispositivo e account scaduto in fondo, nella sezione collassata
    await page.click('[aria-label="Apri Netflix"]'); await page.click('button:has-text("Modifica")')
    // «Cerca logo»: il servizio delle icone (finto) risponde solo per netflix.com e netflix.it → due loghi tra cui scegliere
    const png = require('fs').readFileSync('public/favicon.png'), png2 = require('fs').readFileSync('public/apple-touch-icon.png')
    await page.route('https://t1.gstatic.com/**', (r) => {
      const u = decodeURIComponent(r.request().url())
      const body = u.includes('netflix.com') ? png : u.includes('netflix.it') ? png2 : null
      return body ? r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body }) : r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: '' })
    })
    await page.click('button:has-text("Cerca logo")')
    await page.waitForSelector('[data-testid=logo-results] [aria-label="Usa il logo di netflix.it"]')
    const nFound = await page.locator('[data-testid=logo-results] [aria-label^="Usa il logo di"]').count()
    if (nFound !== 2) errs.push('loghi trovati: ' + nFound + ' invece di 2')
    await page.screenshot({ path: `${S}/shots/${scheme}-4-logo-results.png` })
    await page.click('[aria-label="Usa il logo di netflix.it"]')
    await page.unroute('https://t1.gstatic.com/**')
    await page.setInputFiles('[data-testid=logo-file]', 'public/favicon.png')
    await page.waitForSelector('[role=dialog] [data-testid=entry-logo], [data-testid=entry-logo]')
    await page.click('button:has-text("Salva")')
    await page.waitForSelector('[aria-label="Apri Netflix"] [data-testid=entry-logo]')
    await page.click('[aria-label="Apri Wi-Fi Casa"]'); await page.click('button:has-text("Segna come scaduto")')
    await page.waitForSelector('[data-testid=expired-section]')
    await page.waitForFunction(() => !document.querySelector('[aria-label="Apri Wi-Fi Casa"]'), null, { timeout: 3000 }).catch(() => errs.push('l\'account scaduto non è collassato'))
    await page.click('button:has-text("Account scaduti")')
    await page.waitForSelector('[aria-label="Apri Wi-Fi Casa"]')
    await page.screenshot({ path: `${S}/shots/${scheme}-5-vault-expired.png`, fullPage: true })
    await page.click('[aria-label="Apri Wi-Fi Casa"]'); await page.click('button:has-text("Riattiva account")')
    await page.waitForFunction(() => !document.querySelector('[data-testid=expired-section]'))
    // salute password: una voce debole e riusata, promemoria di cambio e controllo violazioni (servizio finto, solo il prefisso dell'impronta)
    await page.click('[aria-label="Nuova voce"]')
    await page.fill('#et', 'Vecchio forum'); await page.fill('[aria-label="Password della voce"]', '1234')
    await page.click('button:has-text("3 mesi")')
    await page.click('button:has-text("Salva")')
    await page.click('[aria-label="Nuova voce"]')
    await page.fill('#et', 'Altro forum'); await page.fill('[aria-label="Password della voce"]', '1234'); await page.click('button:has-text("Salva")')
    await page.waitForSelector('[data-testid=count]:has-text("4")')
    await page.waitForSelector('[aria-label="Apri Vecchio forum"] [data-testid=tag-weak]')
    const ranges = []
    await page.route('https://api.pwnedpasswords.com/range/**', (r) => {
      const u = r.request().url(); ranges.push(u)
      // SHA-1 di «1234» = 7110EDA4D09E062AA5E4A390B0A572AC0D2C0220
      return r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: u.endsWith('/7110E') ? 'DA4D09E062AA5E4A390B0A572AC0D2C0220:2584512\r\n0000000000000000000000000000000000A:0' : '0000000000000000000000000000000000A:0' })
    })
    await page.click('[data-testid=health-card]')
    await page.waitForSelector('[data-testid=health-weak]'); await page.waitForSelector('[data-testid=health-reused]')
    await page.click('button:has-text("Controlla violazioni")')
    await page.waitForSelector('[data-testid=health-breached]')
    if (ranges.some((u) => !/\/range\/[0-9A-F]{5}$/.test(u))) errs.push('violazioni: richiesta diversa dal solo prefisso: ' + ranges.join(' '))
    if (ranges.some((u) => u.includes('1234'))) errs.push('violazioni: la password è uscita dal dispositivo')
    await page.screenshot({ path: `${S}/shots/${scheme}-5-health.png` })
    await page.click('[aria-label="Sistema Vecchio forum"]')
    await page.waitForSelector('[data-testid=entry-reminder]:has-text("Da cambiare tra 90 giorni")')
    await page.waitForSelector('[data-testid=entry-health]:has-text("violazioni")')
    await page.screenshot({ path: `${S}/shots/${scheme}-5-entry-health.png` })
    await page.unroute('https://api.pwnedpasswords.com/range/**')
    // le due voci deboli si eliminano: il resto della prova conta 2 voci
    const del = async () => { await page.click('button:has-text("Elimina")'); await page.click('button:has-text("Tocca ancora per confermare")'); await page.waitForTimeout(600) }
    await del() // «Vecchio forum», già aperta
    await page.click('[aria-label="Apri Altro forum"]'); await del()
    await page.waitForSelector('[data-testid=count]:has-text("2")')
    for (const [name, shot] of [['Generatore', 'generator'], ['Categorie', 'categories'], ['Impostazioni', 'settings']]) {
      await page.click(`nav [aria-label="${name}"]`); await page.waitForTimeout(500)
      await page.screenshot({ path: `${S}/shots/${scheme}-6-${shot}.png` })
    }
    // Impostazioni: Famiglia e Info sull'app aperte
    for (const t of ['Famiglia', 'Info sull’app']) await page.click(`button[aria-expanded]:has-text("${t}")`)
    await page.waitForTimeout(300); await page.screenshot({ path: `${S}/shots/${scheme}-6-settings-open.png`, fullPage: true })
    await page.click('button:has-text("Novità")'); await page.waitForSelector('text=Cosa c\'è di nuovo'); await page.waitForTimeout(500)
    await page.screenshot({ path: `${S}/shots/${scheme}-6-whatsnew.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(600)
    // la cache contiene solo testo cifrato
    const dump = await page.evaluate(async () => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('pwduo', 1); r.onsuccess = () => res(r.result); r.onerror = rej })
      return await new Promise((res) => { const rq = db.transaction('kv').objectStore('kv').get('vault'); rq.onsuccess = () => res(JSON.stringify(rq.result)) })
    })
    for (const s of ['Netflix', 'Wi-Fi Casa', 'anna@example.com'.replace('anna', 'ZZ'), 'PIN 4321', 'famiglia-segreta']) if (dump.includes(s)) errs.push('PLAINTEXT in cache: ' + s)
    // blocco e sblocco
    await page.click('nav [aria-label="Cassaforte"]'); await page.waitForTimeout(400)
    await page.click('[aria-label="Blocca ora"]')
    await page.waitForSelector('text=Cassaforte bloccata')
    await page.screenshot({ path: `${S}/shots/${scheme}-7-locked.png` })
    // basta la password personale: la Password di Famiglia non si chiede
    if (await page.locator('[aria-label="Password di Famiglia"]').count()) errs.push('lo sblocco chiede ancora la Password di Famiglia')
    await page.fill('[aria-label="Password personale"]', 'sbagliata-sbagliata')
    await page.click('button:has-text("Sblocca")')
    await page.waitForSelector('text=Password personale errata.', { timeout: 20000 })
    await page.fill('[aria-label="Password personale"]', 'personale-anna-123')
    await page.click('button:has-text("Sblocca")')
    await page.waitForSelector('[data-testid=count]:has-text("2")', { timeout: 20000 })
    // dopo ricarica la copia cifrata torna bloccata e si sblocca con i dati
    await page.reload(); await page.waitForSelector('text=Cassaforte bloccata')
    await page.fill('[aria-label="Password personale"]', 'personale-anna-123')
    await page.click('button:has-text("Sblocca")'); await page.waitForSelector('[data-testid=count]:has-text("2")', { timeout: 20000 })
    // apri dettaglio e controlla mostra/nascondi
    await page.click('[aria-label="Apri Netflix"]'); await page.waitForSelector('[data-testid=pw-value]')
    const hidden = await page.textContent('[data-testid=pw-value]')
    await page.click('[aria-label="Mostra password"]')
    const shown = await page.textContent('[data-testid=pw-value]')
    if (!/^•+$/.test(hidden) || /•/.test(shown)) errs.push('mostra/nascondi non funziona')
    await page.screenshot({ path: `${S}/shots/${scheme}-8-detail.png` })
    if (scheme === 'light') {
      // cronologia: cambio la password, la vecchia resta in cronologia e si ripristina
      const closeSheet = async () => { await page.click('[role=dialog] [aria-label="Chiudi"]'); await page.waitForSelector('[role=dialog]', { state: 'detached' }) }
      await closeSheet()
      await page.click('[aria-label="Apri Netflix"]'); await page.click('button:has-text("Modifica")')
      await page.fill('[aria-label="Password della voce"]', 'nuova-password-e2e'); await page.click('button:has-text("Salva")')
      await page.click('[aria-label="Apri Netflix"]'); await page.click('[data-testid=entry-history] button[aria-expanded]')
      if (await page.locator('[data-testid=history-item]').count() !== 1) errs.push('cronologia: attesa 1 versione')
      await page.click('[aria-label="Mostra password precedente"]')
      if ((await page.textContent('[data-testid=history-pw]')) !== shown) errs.push('cronologia: password precedente sbagliata')
      await page.screenshot({ path: `${S}/shots/${scheme}-9-history.png` })
      await page.click('button:has-text("Ripristina questa versione")'); await page.click('button:has-text("Tocca ancora per ripristinare")')
      await page.waitForSelector('text=Versione ripristinata')
      await page.click('[aria-label="Mostra password"]')
      if ((await page.textContent('[data-testid=pw-value]')) !== shown) errs.push('ripristino non riuscito')
      if ((await page.textContent('[data-testid=history-item]')).includes('nuova-password-e2e')) errs.push('la password mostrata senza toccare «Mostra»')
      await closeSheet()
      // backup cifrato: si scarica e si reimporta (tutte le voci sono già presenti → nessun doppione)
      await page.click('nav [aria-label="Impostazioni"]'); await page.waitForTimeout(300)
      if (!(await page.locator('[data-testid=backup-open]').count())) await page.click('button[aria-expanded]:has-text("Backup e dati")')
      await page.click('[data-testid=backup-open]')
      await page.fill('[aria-label="Password del backup"]', 'backup-e2e-2026'); await page.fill('[aria-label="Ripeti la password del backup"]', 'backup-e2e-2026')
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('button:has-text("Scarica backup")')])
      const bpath = `${S}/backup.json`; await dl.saveAs(bpath)
      const btext = require('fs').readFileSync(bpath, 'utf8')
      for (const x of ['Netflix', 'nuova-password-e2e', shown]) if (btext.includes(x)) errs.push('PLAINTEXT nel backup: ' + x)
      await page.click('[data-testid=import-open]')
      await page.setInputFiles('[data-testid=import-file]', bpath)
      await page.fill('[aria-label="Password del backup"]', 'sbagliata-davvero'); await page.click('button:has-text("Apri il backup")')
      await page.waitForSelector('text=Password del backup errata', { timeout: 20000 })
      await page.fill('[aria-label="Password del backup"]', 'backup-e2e-2026'); await page.click('button:has-text("Apri il backup")')
      await page.waitForSelector('[data-testid=import-dups]', { timeout: 20000 })
      if (!(await page.locator('button:has-text("Importa 0 voci")').isDisabled())) errs.push('backup: doppioni non saltati')
      await page.click('button:has-text("Indietro")')
      // CSV esportato da Chrome
      const csv = `${S}/chrome.csv`; require('fs').writeFileSync(csv, 'name,url,username,password,note\nposte.it,https://www.poste.it/,anna@example.com,pw-poste-1,\n')
      await page.setInputFiles('[data-testid=import-file]', csv)
      await page.waitForSelector('[data-testid=import-summary]:has-text("Chrome")')
      await page.screenshot({ path: `${S}/shots/${scheme}-10-import.png` })
      await page.click('button:has-text("Importa 1 voci")')
      await page.click('nav [aria-label="Cassaforte"]'); await page.waitForSelector('[data-testid=count]:has-text("3")')
    }
    // controlli di design
    const checks = await page.evaluate(() => {
      const bf = (el) => el ? getComputedStyle(el).backdropFilter : 'none'
      return {
        cardBlur: bf(document.querySelector('.card')),
        navBlur: bf(document.querySelector('nav')),
        scrollX: document.documentElement.scrollWidth > innerWidth,
      }
    })
    console.log(scheme, JSON.stringify(checks), errs.length ? errs : 'no errors')
    if (errs.some((e) => /cronologia|ripristino|backup|PLAINTEXT|Mostra/.test(e))) process.exitCode = 1
    await ctx.close()
  }
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
