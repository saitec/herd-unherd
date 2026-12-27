// Films the walk one frame at a time, so a slow machine makes the same film as a fast one. Needs ffmpeg.
// node tests/film.mjs        every scene, then docs/media/walk.mp4 and walk.gif
// node tests/film.mjs 3      one scene; run several at once, then: node tests/film.mjs join
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { open, goTo } from './browser.mjs'
const FPS = 20, out = 'tests/out', arg = process.argv[2]
const SCENES = [[.1, 1.3, 70], [2, 3, 80, 'touch'], [4.02, 4.5, 80], [4.5, 5, 80], [5.4, 7, 100], [7, 7, 130, 'brief']]
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
async function scene(n) {
  const [a, b, len, act] = SCENES[n], dir = `${out}/${n}`; await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true })
  const { site, browser, close } = await open(), page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  await page.goto(site.url + '?film'); await page.waitForFunction(() => window.__world, null, { timeout: 60000 })
  // The flood runs on the film's clock, not the wall's.
  await page.evaluate(() => { const f = Element.prototype.animate; Element.prototype.animate = function (...x) { const m = f.apply(this, x); if (this.id === 'brief') { m.pause(); window.__flood = m } return m } })
  const typed = [['brand', 'Oat & Ember'], ['want', 'sell porridge to people who hate mornings'], ['name', 'Ada'], ['mail', 'ada@example.com']].flatMap(([k, v]) => v.match(/.{1,2}/g).map((_, i, all) => [k, all.slice(0, i + 1).join('')]))
  await goTo(page, a); await page.evaluate((a) => { const w = window.__world; w.world.state.T = a; w.world.state.fade = 0; for (let i = 0; i < 12; i++) w.draw(.05) }, a)
  for (let i = 0; i < len; i++) {
    if (act === 'brief') {
      if (i === 14) await page.click('.key')
      if (i >= 14 && i < 30) await page.evaluate((ms) => { window.__flood.currentTime = Math.min(620, ms) }, (i - 14) * 50)
      const t = typed[i - 36]; if (t) await page.fill(`[name=${t[0]}]`, t[1])
    } else await goTo(page, a + (b - a) * i / (len - 1))
    if (act === 'touch' && i > 14 && i % 9 === 0) await page.evaluate(() => { const w = window.__world.world; for (let k = 0; k < 400; k++) { const x = 60 + Math.random() * 640, y = 200 + Math.random() * 330, s = w.pick(x, y); if (s) { w.unherd(s); break } } })
    await page.evaluate((dt) => window.__world.draw(dt), 1 / FPS)
    await page.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 })
  }
  await close(); ff('-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', `${out}/${n}.mp4`)
}
if (arg !== undefined && arg !== 'join') await scene(+arg)
else {
  if (arg !== 'join') for (let i = 0; i < SCENES.length; i++) await scene(i)
  await writeFile(`${out}/list.txt`, SCENES.map((_, i) => `file '${i}.mp4'`).join('\n')); await mkdir('docs/media', { recursive: true })
  ff('-f', 'concat', '-i', `${out}/list.txt`, '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'docs/media/walk.mp4')
  ff('-i', 'docs/media/walk.mp4', '-vf', 'setpts=PTS/1.5,fps=9,scale=520:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=72[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', 'docs/media/walk.gif')
}
