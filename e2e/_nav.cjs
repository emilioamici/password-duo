// Su telefono la barra in basso si nasconde scorrendo in giù: come farebbe una persona, si risale e poi si tocca la voce.
module.exports.goTab = async (page, name) => {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-nav-hidden'))
  await page.click(`nav [aria-label="${name}"]`)
}
