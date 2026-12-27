// Every model on the plain, built here from simple shapes. No files to load, no licences to mind.
import * as T from 'three'
import { mergeGeometries, mergeVertices } from '../vendor/BufferGeometryUtils.js'

export const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

const smooth = (g) => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3); g.computeVertexNormals(); return g }
const bare = (g) => { g.deleteAttribute('uv'); return g.index ? g : mergeVertices(g, 1e-4) }
const tag = (g, part, mat) => {
  const n = g.attributes.position.count
  g.setAttribute('aPart', new T.BufferAttribute(new Float32Array(n).fill(part), 1))
  g.setAttribute('aMat', new T.BufferAttribute(new Float32Array(n).fill(mat), 1))
  return g
}
// A cloud of wool: a ball pushed out into overlapping puffs.
const wool = (detail, puffs, rx, ry, rz, depth, seed = 0) => {
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new T.Vector3(), c = [], r = rng(puffs + seed * 7)
  // Best of thirty throws each time: even enough to cover him, loose enough not to line up.
  for (let i = 0; i < puffs; i++) { let far = -1, pick; for (let j = 0; j < 30; j++) { const y = 2 * r() - 1, a = r() * 6.2832, k = Math.sqrt(1 - y * y), q = new T.Vector3(k * Math.cos(a), y, k * Math.sin(a)), d = Math.min(9, ...c.map((o) => o.distanceTo(q))); if (d > far) { far = d; pick = q } } c.push(pick) }
  const size = 2.35 / Math.sqrt(puffs)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let best = 9; for (const q of c) best = Math.min(best, v.distanceTo(q))
    const k = 1 - depth + depth * 1.6 * Math.sqrt(Math.max(0, 1 - (best / size) ** 2))
    p.setXYZ(i, v.x * k * rx, v.y * k * ry, v.z * k * rz)
  }
  const o = smooth(g), n = o.attributes.normal, q = o.attributes.position, e = new T.Vector3()
  // Shade him as one big shape with puffs on it, not as forty small ones.
  for (let i = 0; i < n.count; i++) { e.set(q.getX(i) / rx ** 2, q.getY(i) / ry ** 2, q.getZ(i) / rz ** 2).normalize(); v.fromBufferAttribute(n, i).lerp(e, .58).normalize(); n.setXYZ(i, v.x, v.y, v.z) }
  return o
}
const ball = (d, x, y, z, rx, ry, rz) => smooth(new T.IcosahedronGeometry(1, d)).scale(rx, ry, rz).translate(x, y, z)

// A sheep looking along +x. Parts: 0 body, 1 to 4 legs, 5 head. Materials: wool, skin, eye, hoof, bell, branch, mouth.
export function sheep(fine) {
  const D = fine ? 14 : 4, seg = fine ? 12 : 6, out = []
  out.push(tag(wool(D, fine ? 27 : 30, .80, .60, .56, fine ? .20 : .17).translate(-.03, .98, 0), 0, 0))
  out.push(tag(wool(fine ? 7 : 1, 9, .17, .16, .15, .2).translate(-.84, 1.12, 0), 0, 0))
  out.push(tag(wool(fine ? 8 : 2, 14, .34, .36, .33, .17).translate(.50, 1.18, 0), 0, 0))
  ;[[.42, .24], [.42, -.24], [-.42, .24], [-.42, -.24]].forEach(([x, z], i) => {
    out.push(tag(bare(new T.CylinderGeometry(.085, .062, .52, seg)).translate(x, .40, z), i + 1, 1))
    out.push(tag(bare(new T.CylinderGeometry(.072, .092, .15, seg)).translate(x + .015, .075, z), i + 1, 3))
  })
  // the head: a long soft wedge, muzzle down a little
  const h = smooth(new T.IcosahedronGeometry(1, fine ? 8 : 2)), p = h.attributes.position
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = (x + 1) / 2, w = 1.04 - .24 * t; p.setXYZ(i, x * .30, y * .215 * w - t * t * .10, z * .19 * w) }
  h.computeVertexNormals(); out.push(tag(h.translate(.86, 1.46, 0), 5, 1))
  out.push(tag(wool(fine ? 8 : 2, 13, .23, .19, .22, .2, 1).translate(.70, 1.64, 0), 5, 0))
  for (const s of [1, -1]) {
    const e = ball(fine ? 4 : 1, 0, 0, 0, .19, .045, .085); e.rotateX(s * -.5); e.rotateY(s * -1.25); e.rotateZ(-.1); out.push(tag(e.translate(.66, 1.50, s * .30), 5, 1))
    out.push(tag(ball(fine ? 4 : 1, fine ? .922 : .915, 1.505, s * (fine ? .160 : .150), fine ? .034 : .062, fine ? .046 : .068, fine ? .03 : .035), 5, 2))
    if (fine) out.push(tag(ball(3, .905, 1.505, s * .137, .058, .072, .036), 5, 6))
    if (fine) out.push(tag(ball(2, 1.115, 1.40, s * .055, .02, .013, .016), 5, 2))
  }
  if (fine) {
    const mouth = bare(new T.TorusGeometry(.085, .009, 5, 12, 2.0)); mouth.rotateX(Math.PI / 2 - .2); mouth.rotateY(-1); out.push(tag(mouth.translate(1.05, 1.325, 0), 5, 3))
    out.push(tag(bare(new T.TorusGeometry(.355, .05, 8, 30)).rotateY(Math.PI / 2).rotateZ(.62).translate(.60, 1.27, 0), 0, 4))
    out.push(tag(bare(new T.CylinderGeometry(.055, .125, .17, 14)).translate(.86, .89, 0), 0, 4))
    // the branch in his mouth, reaching out toward the viewer's side and up
    const path = new T.CatmullRomCurve3([[1.04, 1.315, -.20], [1.06, 1.32, .06], [1.16, 1.36, .24], [1.22, 1.52, .33], [1.32, 1.72, .36], [1.36, 1.93, .37]].map((a) => new T.Vector3(...a)))
    out.push(tag(bare(new T.TubeGeometry(path, 22, .034, 6)), 5, 5))
    out.push(tag(ball(2, 1.36, 1.95, .37, .06, .08, .06), 5, 5))
    out.push(tag(bare(new T.ConeGeometry(.022, .2, 5)).rotateZ(-1).translate(1.29, 1.55, .35), 5, 5))
  }
  return mergeGeometries(out)
}
export const TORCH = new T.Vector3(1.37, 1.96, .37)

const tint = (g, hex) => { g = bare(g); const c = new T.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g }
const jitter = (g, k, r) => { const p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!m.has(key)) m.set(key, [r() - .5, r() - .5, r() - .5]); const o = m.get(key); p.setXYZ(i, p.getX(i) + o[0] * k, p.getY(i) + o[1] * k, p.getZ(i) + o[2] * k) } g.computeVertexNormals(); return g }
const STONE = '#8a86a0', BARK = '#5d4866', IRON = '#3a3346'

// A block with chamfered, slightly wonky edges.
const block = (w, h, d, r, hex = STONE) => {
  const s = new T.Shape(), b = Math.min(w, h) * .09; s.moveTo(-w / 2 + b, -h / 2); s.lineTo(w / 2 - b, -h / 2); s.lineTo(w / 2, -h / 2 + b); s.lineTo(w / 2, h / 2 - b); s.lineTo(w / 2 - b, h / 2); s.lineTo(-w / 2 + b, h / 2); s.lineTo(-w / 2, h / 2 - b); s.lineTo(-w / 2, -h / 2 + b)
  const g = new T.ExtrudeGeometry(s, { depth: d - b, bevelSize: b * .6, bevelThickness: b * .5, bevelSegments: 1, steps: 1 }).translate(0, 0, -(d - b) / 2)
  return tint(jitter(g, b * .35, r), hex)
}

// Standing stone for the ring.
export const menhir = (r) => { const g = new T.CylinderGeometry(.34, .56, 2.3, 6, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * 1.15 + y * .06); p.setZ(i, p.getZ(i) * .72); if (y > 1.1) p.setY(i, y + p.getX(i) * .45) } return tint(jitter(g, .16, r).translate(0, 1.0, 0), STONE) }

export function arch(r) {
  const out = []
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) out.push(block(1.0 + r() * .12, .74, .95 + r() * .1, r).translate(s * 1.85, .37 + i * .74, 0))
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + .5) / 9; out.push(block(.92, .74, .95, r).rotateZ(a).translate(Math.cos(a) * 1.85, 3.72 + Math.sin(a) * 1.85, 0)) }
  return mergeGeometries(out)
}
export function brazier() {
  const out = [], bowl = [[.10, 0], [.34, .08], [.50, .28], [.56, .5], [.62, .52], [.62, .58], [.50, .58], [.42, .4], [0, .36]].map((a) => new T.Vector2(...a))
  out.push(tint(new T.LatheGeometry(bowl, 12).translate(0, .95, 0), IRON))
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + .4, c = new T.CatmullRomCurve3([new T.Vector3(Math.cos(a) * .52, 1.3, Math.sin(a) * .52), new T.Vector3(Math.cos(a) * .22, .75, Math.sin(a) * .22), new T.Vector3(Math.cos(a) * .55, 0, Math.sin(a) * .55)]); out.push(tint(new T.TubeGeometry(c, 8, .045, 5), IRON)) }
  for (let i = 0; i < 5; i++) out.push(tint(new T.CylinderGeometry(.06, .07, .75, 5).rotateZ(1.2).rotateY(i * 1.3).translate(0, 1.5 + i * .03, 0), BARK))
  return mergeGeometries(out)
}
export const rock = (r) => tint(jitter(new T.IcosahedronGeometry(.7, 1), .22, r).scale(1.2, .75, 1), STONE)

// A bare tree: a bent trunk that keeps splitting.
export function tree(seed) {
  const r = rng(seed), out = []
  const grow = (from, dir, len, rad, depth) => {
    const pts = [from.clone()], d = dir.clone(); let p = from.clone()
    for (let i = 0; i < 4; i++) { d.x += (r() - .5) * .55; d.y += (r() - .35) * .3; d.z += (r() - .5) * .45; d.normalize(); p = p.clone().addScaledVector(d, len / 4); pts.push(p) }
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 7, 1, depth > 2 ? 8 : 5), a = g.attributes.position, c = new T.CatmullRomCurve3(pts), ring = (depth > 2 ? 8 : 5) + 1, v = new T.Vector3()
    for (let i = 0; i < a.count; i++) { const u = Math.floor(i / ring) / 7, q = c.getPointAt(u); let k = rad * (1 - .42 * u); if (depth === 4) k *= 1 + .9 * Math.pow(1 - u, 5); v.fromBufferAttribute(a, i).sub(q).multiplyScalar(k).add(q); a.setXYZ(i, v.x, v.y, v.z) }
    g.computeVertexNormals(); out.push(tint(g, BARK))
    if (!depth) return
    const n = depth > 2 ? 3 : 2
    for (let i = 0; i < n; i++) { const s = d.clone(); s.x += (r() - .5) * 2.3; s.y += r() * .5; s.z += (r() - .5) * 1.6; s.normalize(); grow(depth > 2 && i ? c.getPointAt(.55 + i * .14) : p, s, len * (.62 + r() * .2), rad * .55, depth - 1) }
  }
  grow(new T.Vector3(0, -.2, 0), new T.Vector3((r() - .5) * .4, 1, 0).normalize(), 3.3, .36, 4)
  return mergeGeometries(out)
}
export function grass() {
  const p = [], ix = []
  for (let i = 0; i < 4; i++) { const a = i * 1.7, x = Math.cos(a), z = Math.sin(a), l = .10 + i * .04, b = i * 3; p.push(x * l - z * .05, 0, z * l + x * .05, x * l + z * .05, 0, z * l - x * .05, x * (l + .22), .75 + (i % 2) * .3, z * (l + .22)); ix.push(b, b + 1, b + 2) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g
}
