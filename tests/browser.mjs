import { chromium } from 'playwright'
import { serve } from './serve.mjs'
export const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
export const open = async () => { const site = await serve(), browser = await chromium.launch({ args: GL }); return { site, browser, close: async () => { await browser.close(); site.close() } } }
// Scroll to a place on the walk. Section k holds from 2k to 2k + 1.
export const goTo = (page, t) => page.evaluate((t) => {
  document.documentElement.style.scrollBehavior = 'auto'
  const m = [...document.querySelectorAll('section')].map((s) => [s.offsetTop, s.offsetTop + s.offsetHeight - innerHeight]), k = Math.min(m.length - 1, Math.floor(t / 2)), f = t - 2 * k
  scrollTo(0, f <= 1 ? m[k][0] + (m[k][1] - m[k][0]) * f : m[k][1] + (m[k + 1][0] - m[k][1]) * (f - 1))
}, t)
