// Draws the wordmark: Almendra Bold, warped and bevelled like carved bone. Usage: node logo.cjs Almendra-Bold.ttf > ../img/logo.svg
const ot = require('opentype.js'); const font = ot.loadSync(process.argv[2])
const line = (text, size, y, bulge, tilt) => {
  const w = font.getAdvanceWidth(text, size), out = []
  let x = -w / 2
  ;[...text].forEach((ch, i) => {
    const g = font.charToGlyph(ch), adv = g.advanceWidth / font.unitsPerEm * size
    const n = text.length - 1, u = i / n * 2 - 1
    const s = 1 + bulge * u * u, rot = u * tilt, dy = -(1 - u * u) * tilt * 95 + (i % 2 ? 3 : -3)
    const p = font.charToGlyph(ch).getPath(-adv / 2, 0, size)
    const f = (a, b) => { a *= 1.02; b *= s; const c = Math.cos(rot), d = Math.sin(rot); return [(a * c - b * d + x + adv / 2).toFixed(1), (a * d + b * c + y + dy).toFixed(1)].join(' ') }
    out.push(p.commands.map(c => c.type === 'Z' ? 'Z' : c.type + (c.x1 !== undefined ? f(c.x1, c.y1) + ' ' : '') + (c.x2 !== undefined ? f(c.x2, c.y2) + ' ' : '') + f(c.x, c.y)).join(''))
    x += adv * 1.03
  })
  return out.join('')
}
const d = line('HERD', 190, 0, .1, .1) + line('UNHERD', 212, 172, .14, .07)
console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-466 -166 932 384" role="img" aria-label="Herd Unherd"><defs><path id="w" d="${d}"/><clipPath id="c"><use href="#w"/></clipPath></defs><g stroke-linejoin="round"><use href="#w" y="9" fill="#160b26" stroke="#160b26" stroke-width="30"/><use href="#w" y="7" fill="#5b3f86" stroke="#5b3f86" stroke-width="9"/><use href="#w" fill="#b48f9f"/><g clip-path="url(#c)"><use href="#w" x="-5" y="-6" fill="#f7e5c6"/><use href="#w" x="-13" y="-15" fill="#fff6df" opacity=".75"/><path d="M-470 90q235 26 470 0t470 0V240H-470z" fill="#7a4fa0" opacity=".13"/></g></g></svg>`)
