// Walks the page as a visitor would. Exits 1 if anything is wrong.
import { readFile, access } from 'node:fs/promises'
import { open, goTo } from './browser.mjs'
const { site, browser, close } = await open(), bad = []
const ok = (yes, what) => { console.log(yes ? 'ok  ' : 'BAD ', what); if (!yes) bad.push(what) }
const visit = async (size, opts = {}, query = '?probe') => {
  const page = await (await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...opts })).newPage(), errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(site.url + query); await page.waitForFunction(() => window.__world, null, { timeout: 60000 }); return { page, errors }
}
// Every size: nothing broken, nothing off the side, every section's words on screen.
for (const size of [[320, 568], [390, 844], [768, 1024], [1280, 720], [1920, 1080]]) {
  const { page, errors } = await visit(size, { reducedMotion: 'reduce' }, '?film'), off = []
  for (let k = 0; k < 4; k++) {
    await goTo(page, 2 * k + .5)
    off.push(...await page.evaluate((k) => [...document.querySelectorAll('section')[k].querySelectorAll('h1,h2,p,li.on b,a,footer')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < -12 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) }).map((e) => e.textContent.trim().slice(0, 30) || e.id || e.tagName), k))
  }
  ok(!off.length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size.join('x')}: everything fits ${off.join(' | ')}`)
  ok(!errors.length, `${size.join('x')}: no errors ${errors.join(' | ')}`); await page.context().close()
}
// The things people touch.
{ const { page, errors } = await visit([640, 400], {}, '?film')
  const run = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__world.draw(.05) }, n)
  await goTo(page, 2.5); await run(45)
  const at = await page.evaluate(() => { for (let y = 40; y < 390; y += 8) for (let x = 10; x < 630; x += 8) { const a = window.__world.world.pick(x, y); if (a && document.elementFromPoint(x, y).id === 'night') { window.__a = a; return [x, y] } } })
  if (at) await page.mouse.click(...at)
  ok(at && await page.evaluate(() => !!window.__a.user), 'touching a sheep sets it on fire')
  for (const [t, word] of [[4.1, 'Brief'], [4.37, 'Flood'], [4.62, 'Cull'], [4.9, 'Make']]) { await goTo(page, t); await run(45); ok(await page.textContent('#steps .on b') === word, `the ring says ${word}`) }
  await goTo(page, 7); await run(45); ok(await page.getAttribute('.key', 'href') === 'https://shopos.ai', 'the end leads to ShopOS')
  ok(!errors.length, 'no errors on the way ' + errors.join(' | ')); await page.context().close() }
// No WebGL: the words over a still picture.
{ const page = await (await browser.newContext()).newPage(); await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.goto(site.url); await page.waitForTimeout(1500); ok(await page.locator('h1 img').isVisible() && await page.evaluate(() => [...document.querySelectorAll('.stage')].every((e) => +getComputedStyle(e).opacity === 1)), 'without WebGL the words are still there'); await page.context().close() }
// Reduced motion: the picture holds still.
{ const { page } = await visit([480, 300], { reducedMotion: 'reduce' }); await goTo(page, .5); await page.waitForTimeout(2500)
  const a = await page.screenshot(), b = (await page.waitForTimeout(1200), await page.screenshot()); ok(a.equals(b), 'reduced motion holds still'); await page.context().close() }
// Files the page and the docs point at.
for (const f of ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'THIRD-PARTY.md']) for (const [, link] of (await readFile(f, 'utf8')).matchAll(/(?:\]\(|src="|href=")([^)"#\s]+)/g)) if (!/^(https?:|mailto:)/.test(link)) await access(link).catch(() => ok(false, `${f} points at ${link}, which is missing`))
await close(); console.log(bad.length ? `${bad.length} wrong` : 'All good'); process.exit(bad.length ? 1 : 0)
