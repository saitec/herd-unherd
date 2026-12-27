// Ties the page to the plain: where the reader is on the page is where he is on the road.
import { createWorld } from './world.js'

const $ = (id) => document.getElementById(id), canvas = $('night'), sections = [...document.querySelectorAll('section')]
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (x) => Math.min(1, Math.max(0, x))
let marks = []
const measure = () => { marks = sections.map((s) => { const top = s.offsetTop; return [top, top + s.offsetHeight - innerHeight] }) }
// Section k holds from 2k to 2k + 1; between sections the walk goes on.
const where = () => {
  const y = scrollY; let t = 0
  marks.forEach(([a, b], k) => { if (y >= a) t = 2 * k + clamp((y - a) / Math.max(1, b - a)); if (y > b && marks[k + 1]) t = 2 * k + 1 + clamp((y - b) / Math.max(1, marks[k + 1][0] - b)) })
  return t
}

const stages = sections.map((s) => s.firstElementChild), steps = [...$('steps').children]
let onStep = -1

let world
async function start() {
  world = createWorld(canvas, { still }); world.resize(); measure()
  const params = new URLSearchParams(location.search)
  let last = performance.now(), slow = 0, seen = 0, asked = false
  const draw = (dt) => {
    const t = where()
    // Words are only there while the walk holds still for them.
    stages.forEach((s, k) => { s.style.opacity = clamp(1 - Math.max(2 * k - t, t - 2 * k - 1, 0) * 3.2) })
    const { loop } = world.frame(dt, t)
    const now = Math.min(3, Math.floor(loop))
    if (now !== onStep) { onStep = now; steps.forEach((s, i) => { s.classList.toggle('on', i === now); i === now ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current') }) }
  }
  const tick = (now) => {
    asked = false; const gap = now - last; last = now; if (gap > 1000) slow = seen = 0; draw(Math.min(.05, gap / 1000))
    // A device that cannot keep up gets a softer picture, not a slower one.
    if (!still && gap < 400) { slow += gap; if (++seen === 50) { if (slow / seen > 26 && world.scale > .5) world.setScale(world.scale * .78); slow = seen = 0 } }
    if (!still) ask()
  }
  // ?film: nothing moves until the camera script asks for a frame.
  const film = params.has('film')
  const ask = () => { if (!film && !asked && !document.hidden && !$('brief').open) { asked = true; requestAnimationFrame(tick) } }
  addEventListener('scroll', ask, { passive: true })
  document.addEventListener('visibilitychange', () => { last = performance.now(); ask() })
  let w = innerWidth, h = innerHeight
  addEventListener('resize', () => { if (innerWidth !== w || Math.abs(innerHeight - h) > 120) { w = innerWidth; h = innerHeight; world.resize() } measure(); ask() })
  new ResizeObserver(() => { measure(); ask() }).observe(document.body)
  canvas.addEventListener('webglcontextlost', () => { canvas.style.display = 'none' })
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    world.state.mx = e.clientX / innerWidth * 2 - 1; world.state.my = e.clientY / innerHeight * 2 - 1
    document.documentElement.classList.toggle('over', e.target === canvas && !!world.pick(e.clientX, e.clientY))
  }, { passive: true })
  canvas.addEventListener('click', (e) => {
    const a = world.pick(e.clientX, e.clientY); if (!a) return
    world.unherd(a); ask()
  })
  if (film || params.has('probe')) window.__world = { world, draw, where }
  ask()
}
start().catch((e) => { console.error(e); canvas.style.display = 'none' })
