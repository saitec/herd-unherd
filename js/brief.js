// "Bring a brief": the button's own colour floods the page and becomes the brief.
// There is no server here, so the brief leaves as an email the sender only has to send.
const TO = 'hi@shopos.ai'
const $ = (id) => document.getElementById(id), box = $('brief'), form = $('ask'), key = document.querySelector('.key'), want = form.elements.want
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const flood = (open) => {
  const b = key.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const frames = [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }]
  return box.animate(open ? frames : frames.reverse(), { duration: still ? 0 : open ? 620 : 380, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'both' }).finished
}
const grow = () => { want.style.height = 'auto'; want.style.height = want.scrollHeight + 'px' }
let busy = false
const show = () => { box.classList.remove('sent'); box.showModal(); document.documentElement.classList.add('briefing'); grow(); form.elements.brand.focus({ preventScroll: true }); flood(true) }
const hide = async () => { if (busy) return; busy = true; await flood(false); busy = false; box.close() }

key.addEventListener('click', (e) => { e.preventDefault(); show() })
$('leave').addEventListener('click', hide)
box.addEventListener('cancel', (e) => { e.preventDefault(); hide() })
box.addEventListener('close', () => { document.documentElement.classList.remove('briefing'); key.focus({ preventScroll: true }); dispatchEvent(new Event('scroll')) })
want.addEventListener('input', grow); addEventListener('resize', () => box.open && grow())
want.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); form.elements.name.focus() } })

const words = () => { const v = Object.fromEntries([...new FormData(form)].map(([k, s]) => [k, s.trim()])); return { subject: `A brief from ${v.brand}`, body: `We are ${v.brand}.\nWe want to ${v.want}\n\nTalk to ${v.name} at ${v.mail}` } }
form.addEventListener('submit', (e) => {
  e.preventDefault(); const { subject, body } = words()
  $('mail').href = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`
  $('copy').textContent = 'Copy it instead'; box.classList.add('sent'); box.scrollTop = 0; $('after').focus({ preventScroll: true }); $('mail').click()
})
$('copy').addEventListener('click', async () => {
  const { subject, body } = words()
  try { await navigator.clipboard.writeText(`To: ${TO}\n${subject}\n\n${body}`); $('copy').textContent = 'Copied' } catch { $('copy').textContent = `Write to ${TO}` }
})
$('edit').addEventListener('click', () => { box.classList.remove('sent'); grow(); form.elements.want.focus() })
