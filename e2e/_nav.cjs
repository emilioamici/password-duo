// Su telefono la barra in basso si nasconde scorrendo in giù e Impostazioni si apre dall'ingranaggio in alto nella Cassaforte:
// come farebbe una persona, si risale e poi si tocca la voce.
module.exports.goTab = async (page, name) => {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-nav-hidden'))
  if (name !== 'Impostazioni') { await page.click(`nav [aria-label="${name}"]`); return }
  await page.click('nav [aria-label="Cassaforte"]'); await page.click('[data-testid=settings-btn]')
}
