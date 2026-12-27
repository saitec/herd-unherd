// Retakes docs/screens and the share pictures. node tests/shots.mjs [desktop|phone|share]
import { open, goTo } from './browser.mjs'
const fill = async (p) => { for (const [k, v] of [['brand', 'Oat & Ember'], ['want', 'sell porridge to people who hate mornings'], ['name', 'Ada'], ['mail', 'ada@example.com']]) await p.fill(`[name=${k}]`, v) }
const only = process.argv[2], names = ['gate', 'few', 'brief', 'flood', 'cull', 'make', 'hill'], at = [.4, 2.7, 4.12, 4.4, 4.62, 4.9, 6.9]
const { site, browser, close } = await open()
const shoot = async (w, h, scale, list, css = '') => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, reducedMotion: 'reduce' })).newPage()
  await page.goto(site.url + '?film'); await page.waitForFunction(() => window.__world, null, { timeout: 60000 }); if (css) await page.addStyleTag({ content: css })
  for (const [t, path] of list) { await goTo(page, t); await page.evaluate(() => { const W = window.__world; W.world.state.fade = 0; for (let i = 0; i < 3; i++) W.draw(.05) }); await page.waitForTimeout(900); await page.screenshot({ path, type: 'jpeg', quality: 80 }) }
  if (list[0][1].startsWith('docs')) { await page.click('.key'); await fill(page); await page.waitForTimeout(300); await page.screenshot({ path: list[0][1].replace('1-gate', '8-brief'), type: 'jpeg', quality: 80 }) }
  await page.context().close()
}
if (!only || only === 'desktop') await shoot(1440, 810, 1, names.map((n, i) => [at[i], `docs/screens/${i + 1}-${n}.jpg`]))
if (!only || only === 'phone') await shoot(390, 844, 1.5, names.map((n, i) => [at[i], `docs/screens/${i + 1}-${n}-phone.jpg`]))
if (!only || only === 'share') { await shoot(1200, 630, 1, [[.3, 'site/img/og.jpg']], '.follow{display:none!important}'); await shoot(1600, 900, 1, [[.3, 'site/img/poster.jpg']], 'main{opacity:0}') }
await close()
