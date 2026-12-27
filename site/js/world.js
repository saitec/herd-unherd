// The night plain: who stands where, what the fires do, and how the camera follows the walk.
// `T` is how far down the page the reader is: section k holds still from 2k to 2k+1, and travels on from 2k+1 to 2k+2.
import * as T from 'three'
import * as S from './shaders.js'
import * as M from './models.js'

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => t * t * (3 - 2 * t)
const HILL = 136
export const hill = (x, z) => 3.4 * Math.exp(-(((x - HILL) / 9) ** 2) - ((z / 8) ** 2))
const RING = { x: 88, z: 0, r: 5.2 }, FIELD = { x: 48, z: -5 }

// Where he is for each T.
const X = [-.6, 2.2, 45, 47.5, 88, 88, HILL - .8, HILL + .4]
function walk(t) {
  const i = Math.min(Math.floor(t), X.length - 2), f = clamp(t - i)
  if (i === 4) { const a = -Math.PI / 2 + f * Math.PI * 2; return [RING.x + Math.cos(a) * RING.r, Math.sin(a) * RING.r] }
  return [lerp(X[i], X[i + 1], i % 2 ? ease(f) : f), i === 3 ? -RING.r * ease(clamp(f * 2 - 1)) : i === 5 ? -RING.r * (1 - ease(f)) : 0]
}

// Camera at each T: how much it holds a fixed point (ax, az) over following him, height looked at, yaw, pitch, distance,
// where he sits in the frame (sx, sy, as shares of it), then fog and tilt-shift.
const V = (at, w, ty, yaw, pitch, dist, sx, sy, fog, tilt, dof) => ({ ax: at[0], az: at[1], w, ty, yaw, pitch, dist, sx, sy, fog, tilt, dof })
const O = [0, 0]
const WIDE = [
  V(O, 0, 1.25, .26, .10, 9.6, .21, .10, .034, .6, 1.4), V(O, 0, 1.25, .10, .12, 10.6, .21, .10, .034, .6, 1.4),
  V(O, 0, 1.1, -.22, .13, 12.5, .02, .24, .034, .5, 1.3), V(O, 0, 1.1, .06, .13, 11.5, .02, .24, .034, .5, 1.3),
  V(O, 0, 1.25, 0, .10, 10.4, .2, .19, .044, .4, 1.1), V(O, 0, 1.25, 0, .10, 10.4, .2, .19, .044, .4, 1.1),
  V(O, 0, 1.9, .10, -.09, 17, .2, .13, .016, .2, .5), V(O, 0, 1.9, -.03, -.10, 16, .2, .13, .016, .2, .5),
]
const FOG = ['#22153f', '#22153f', '#17123a', '#17123a', '#17123a', '#17123a', '#2a1c52', '#332262'].map((c) => new T.Color(c).multiplyScalar(.6))

export function createWorld(canvas, { still = false } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600
  const gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  gl.autoClear = false; gl.outputColorSpace = T.LinearSRGBColorSpace
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .5, 260), r = M.rng(7)

  const U = {
    uTime: { value: 0 }, uFires: { value: Array.from({ length: S.FIRES }, () => new T.Vector4()) }, uFireCol: { value: new T.Color(2.5, 1.12, .38) },
    uMoonDir: { value: new T.Vector3(-.55, .62, -.42).normalize() }, uMoonCol: { value: new T.Color(.31, .26, .82) }, uAmb: { value: new T.Color(.21, .165, .38) },
    uFog: { value: new T.Color() }, uFogD: { value: .03 }, uTorch: { value: new T.Vector4() },
    uRing: { value: new T.Vector4(RING.x, RING.z, RING.r, 0) },
  }
  const mat = (v, f, u = {}, o = {}) => new T.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...U, ...u }, ...o })
  const add = (g, m, order = 0) => { const o = g.isObject3D ? g : new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o }
  const inst = (base, n, attrs) => { const g = new T.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); for (const k in attrs) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(n * attrs[k]), attrs[k]).setUsage(T.DynamicDrawUsage)); g.instanceCount = 0; return g }
  const shade = { transparent: true, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp }

  // ground and sky
  const gg = new T.PlaneGeometry(250, 90, 250, 90).rotateX(-Math.PI / 2).translate(68, 0, -14); add(gg, mat(S.groundVert, S.groundFrag), 0)
  const sky = mat(S.skyVert, S.skyFrag, { uMoonAt: { value: new T.Vector3(.09, .10, -1).normalize() }, uMoonR: { value: .062 }, uRidge: { value: 1 } }, { side: T.BackSide, depthWrite: false })
  add(new T.SphereGeometry(100, 32, 24), sky, -5)

  // grass, thick near the path and thinning off
  { const n = small ? 4200 : 7000, g = inst(M.grass(), n, { iG: 4, iS: 1 }); let k = 0
    while (k < n) { const x = -24 + r() * 190, z = 9 - Math.pow(r(), 1.3) * 36, d = Math.hypot(x - RING.x, z), onRing = Math.abs(d - RING.r) < 1.4
      if ((d > RING.r && Math.abs(z) < 1.5) || onRing) continue
      g.attributes.iG.setXYZW(k, x, z, .35 + r() * r() * .85, r() * 6.3); g.attributes.iS.setX(k++, r()) }
    g.instanceCount = n; add(g, mat(S.grassVert, S.grassFrag, {}, { side: T.DoubleSide }), 1) }

  // stone, bark and iron
  const pm = mat(S.propVert, S.propFrag), ps = mat(S.propShadowVert, S.shadowFrag, {}, shade), dummy = new T.Object3D()
  const place = (geo, list, shadow = true) => { const m = new T.InstancedMesh(geo, pm, list.length); list.forEach((p, i) => { dummy.position.set(p[0], hill(p[0], p[1]) + (p[5] || 0), p[1]); dummy.rotation.set(p[6] || 0, p[2] || 0, p[4] || 0); dummy.scale.setScalar(p[3] || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix) }); add(m, null, 1); if (shadow) { const s = new T.InstancedMesh(geo, ps, list.length); s.instanceMatrix = m.instanceMatrix; add(s, null, 2) } }
  const trees = [[], [], [], []]
  const plant = (x, z, s) => trees[Math.floor(r() * 4)].push([x, z, r() * 6.3, s, 0])
  for (let x = -22; x < 118; x += 4.2) { if ((x > 24 && x < 72) || Math.abs(x - RING.x) < 15) continue; plant(x + r() * 3, -12 - r() * 11, 1 + r() * .7) }
  for (const [x, z, s] of [[-7, 5, .9], [30, -21, 1.6], [66, -24, 1.7], [120, -13, 1.6], [152, -15, 1.7], [157, -6, 1.3]]) plant(x, z, s)
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283 + r() * .2, d = 15 + r() * 7; if (Math.cos(a) > .5 && Math.sin(a) > -.75) continue; plant(RING.x + Math.cos(a) * d, Math.sin(a) * d, 1.1 + r() * .7) }
  trees.forEach((l, i) => place(M.tree(11 + i * 5), l))
  const fires = []
  const BR = [[6, -2.9], [18, -2.9], [71, -2.6], [104, -2.6], [116, -2.6]]
  place(M.brazier(), BR.map(([x, z]) => [x, z, x])); BR.forEach(([x, z]) => fires.push({ x, y: 1.52, z, s: 1.0, r: 8.5, at: x - 3.5, on: 0 }))
  const men = []; for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i + .97) / 4 * Math.PI * 2, d = RING.r + 2.9, x = RING.x + Math.cos(a) * d, z = Math.sin(a) * d; men.push([x, z, -a + Math.PI / 2, r() * .1 + .68, 0]); fires.push({ x, y: 1.47, z, s: .62, r: 8.5, ring: i, on: 0 }) }
  place(M.menhir(M.rng(3)), men)
  place(M.arch(M.rng(9)), [[24, -.1, Math.PI / 2 - .25, 1]])
  const rocks = []; for (let i = 0; i < 50; i++) { const x = -20 + r() * 180, z = r() < .3 ? 4 + r() * 4 : -4 - r() * 14; if (Math.hypot(x - RING.x, z) < 13 || (x > 25 && x < 71 && z > -17) || Math.abs(x - HILL) < 13) continue; rocks.push([x, z, r() * 6, .4 + r() * .9, 0, .05]) }
  place(M.rock(M.rng(5)), rocks)

  // ---------- the herd ----------
  const herd = [], one = (o) => { const s = { x: 0, z: 0, h: Math.PI, k: .82 + r() * .26, seed: r(), lit: 0, want: 0, px: 0, pz: 0, ph: r() * 6.3, show: 1, ...o }; herd.push(s); return s }
  const few = small ? .7 : 1
  for (let i = 0; i < 165 * few; i++) one({ zone: 'stream', x: -20 + r() * 54, z: (r() < .68 ? -1.6 - Math.pow(r(), 1.2) * 13 : 2.2 + r() * 3.3), h: Math.PI + (r() - .5) * .2, v: .42 + r() * .16 })
  const cols = small ? 20 : 25, rows = small ? 13 : 16, cells = []; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) cells.push([i, j, r()])
  cells.sort((a, b) => a[2] - b[2]); cells.forEach(([i, j], n) => { const x = FIELD.x + (i - (cols - 1) / 2) * 1.75 + (r() - .5) * 1.5, z = FIELD.z + (j - (rows - 1) / 2) * 1.45 + (r() - .5) * 1.3; if (Math.abs(z) < 1.4) return; one({ zone: 'field', x, z, h: Math.PI / 2 + (r() - .5) * 1.3, k: .82 + r() * .38, gold: false }) })
  herd.filter((a) => a.zone === 'field').sort((a, b) => Math.hypot(a.x - 51.4, a.z + 3.6) - Math.hypot(b.x - 51.4, b.z + 3.6))[0].gold = true
  for (let i = 0; i < 70 * few; i++) { const a = r() * 6.3, d = 12.5 + r() * 6; one({ zone: 'ring', x: RING.x + Math.cos(a) * d, z: Math.sin(a) * d, h: a + Math.PI }) }
  // The flood: a crowd that gathers behind him on the second quarter of the ring, and is gone by the third.
  for (let i = 0; i < 120; i++) { const o = i / 120, keep = i % 60 === 59, last = i % 40 === 20, a = -Math.PI / 2 + (keep ? 3.18 + (i > 60 ? .24 : 0) : last ? 2.25 + o * .55 : .9 + o * 1.75) / 4 * Math.PI * 2, d = RING.r + (keep ? 2.1 : last ? 2.4 : 1.7 + r() * 4.6); one({ zone: 'core', x: RING.x + Math.cos(a) * d, z: Math.sin(a) * d, h: a + Math.PI + (r() - .5) * .9, k: .8 + r() * .25, show: 0, keep, last, order: o }) }
  for (let i = 0; i < 230 * few; i++) { const x = HILL - 24 + r() * 48, z = 9 - r() * 29; if (Math.hypot((x - HILL) / 1.2, z) < 6.5 || (z > 0 && Math.abs(x - HILL) < 4.5) || (z > -6.5 && x < HILL - 10)) continue; one({ zone: 'hill', x, z, h: Math.atan2(-z, HILL - x) + (r() - .5) * .8, order: r() }) }
  const MAX = 520
  const looks = { uWool: { value: new T.Color('#5a4668') }, uSkin: { value: new T.Color('#3a2a48') }, uWoolLit: { value: new T.Color('#f0dcc0') }, uSkinLit: { value: new T.Color('#6d4a58') }, uEyes: { value: 1 } }
  const hg = inst(M.sheep(false), MAX, { iA: 4, iB: 4 }); add(hg, mat(S.sheepVert, S.sheepFrag, looks), 1); add(hg, mat(S.sheepShadowVert, S.shadowFrag, {}, shade), 2)
  const me = inst(M.sheep(true), 1, { iA: 4, iB: 4 }); me.instanceCount = 1
  add(me, mat(S.sheepVert, S.sheepFrag, { ...looks, uWool: { value: new T.Color('#ead9c4') }, uSkin: { value: new T.Color('#6d4a58') }, uEyes: { value: 0 } }), 1); add(me, mat(S.sheepShadowVert, S.shadowFrag, {}, shade), 2)

  // fire, its glow on the grass, embers and leaves
  const fq = new T.BufferGeometry(); fq.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); fq.setIndex([0, 1, 2, 0, 2, 3])
  const sq = new T.PlaneGeometry(1, 1); sq.deleteAttribute('normal'); sq.deleteAttribute('uv')
  const NF = 320, ff = inst(fq, NF, { iF: 4, iS: 1 }), gf = inst(sq, NF, { iF: 4, iS: 1 }), ef = new T.BufferGeometry(), NE = small ? 90 : 170
  add(gf, mat(S.glowVert, S.glowFrag, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 3); add(ff, mat(S.flameVert, S.flameFrag, {}, { side: T.DoubleSide }), 4)
  ef.setAttribute('position', new T.BufferAttribute(new Float32Array(NE * 3), 3)); ef.setAttribute('iF', new T.BufferAttribute(new Float32Array(NE * 4), 4).setUsage(T.DynamicDrawUsage))
  const uPx = { value: 1000 }, seeds = Array.from({ length: NE }, () => .06 + r() * .94); add(new T.Points(ef, mat(S.emberVert, S.emberFrag, { uPx }, { transparent: true, depthWrite: false, blending: T.AdditiveBlending })), null, 5)
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 0, .5, .15, 1, 0, 0, 0, -.5, .15], 3)); lg.setIndex([0, 1, 2, 0, 2, 3])
  const NL = small ? 12 : 20, lf = inst(lg, NL, { iF: 4 }), uAt = { value: new T.Vector3() }; for (let i = 0; i < NL; i++) lf.attributes.iF.setXYZW(i, r() * 26, r() * 7, r() * 18, r()); lf.instanceCount = NL; add(lf, mat(S.leafVert, S.leafFrag, { uAt }, { side: T.DoubleSide }), 1)

  // ---------- the frame after the scene ----------
  const half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }
  const main = new T.WebGLRenderTarget(4, 4, { ...half, depthBuffer: true, stencilBuffer: true, samples: small ? 2 : 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedInt248Type); main.depthTexture.format = T.DepthStencilFormat
  const rt = Array.from({ length: 6 }, () => new T.WebGLRenderTarget(4, 4, half)), qs = new T.Scene(), qc = new T.Camera()
  const quad = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; qs.add(quad)
  const blur = new T.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: S.blurFrag, uniforms: { tA: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } }, depthTest: false, depthWrite: false })
  const fin = new T.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: S.finalFrag, uniforms: { ...U, tS: { value: main.texture }, tD: { value: main.depthTexture }, tB1: { value: rt[1].texture }, tB2: { value: rt[3].texture }, tG: { value: rt[5].texture }, uRes: { value: new T.Vector2() }, uNear: { value: cam.near }, uFar: { value: cam.far }, uFocus: { value: 10 }, uDof: { value: 1 }, uTilt: { value: 1 }, uFade: { value: 1 }, uPaint: { value: small ? 0 : 1 } }, depthTest: false, depthWrite: false })
  const pass = (m, to) => { quad.material = m; gl.setRenderTarget(to); gl.render(qs, qc) }
  const soften = (from, a, b, k, cut) => { const u = blur.uniforms; u.tA.value = from; u.uStep.value.set(k / a.width, 0); u.uCut.value = cut; pass(blur, a); u.tA.value = a.texture; u.uStep.value.set(0, k / a.height); u.uCut.value = 0; pass(blur, b) }

  let W = 1, H = 1, tall = false, scale = 1
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; tall = W / H < .85
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.5) * scale; gl.setPixelRatio(dpr); gl.setSize(W, H, false)
    const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); main.setSize(w, h)
    rt[0].setSize(w >> 1, h >> 1); rt[1].setSize(w >> 1, h >> 1); for (let i = 2; i < 6; i++) rt[i].setSize(w >> 2, h >> 2)
    fin.uniforms.uRes.value.set(w, h); uPx.value = h * 1.9
  }

  const st = { T: 0, x: X[0], z: 0, head: 0, ph: 0, go: 0, fade: 1, mx: 0, my: 0, time: 0, hover: null }
  const torch = new T.Vector3(), tmp = new T.Vector3(), look = new T.Vector3(), ray = new T.Raycaster(), near = []
  const col = new T.Color()

  function frame(dt, target) {
    st.time += dt; U.uTime.value = still ? 2.4 : st.time
    const was = st.T; st.T += (target - st.T) * (still ? 1 : 1 - Math.exp(-dt * 4.2)); if (Math.abs(target - st.T) < 1e-4) st.T = target
    const t = clamp(st.T, 0, 6.999), i = Math.floor(t), f = ease(t - i)
    // him
    const [x, z] = walk(t), dx = x - st.x, dz = z - st.z, gone = Math.hypot(dx, dz); st.x = x; st.z = z
    // He faces along the path, or back down it while the reader scrolls up.
    const a0 = walk(Math.max(0, t - .004)), a1 = walk(Math.min(6.999, t + .004)), ux = a1[0] - a0[0], uz = a1[1] - a0[1]
    const aim = (Math.hypot(ux, uz) > 1e-5 ? Math.atan2(uz, ux) : 0) + (target < was - .002 ? Math.PI : 0)
    let turn = aim - st.head; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); st.head += turn * (still || Math.abs(target - was) > .5 ? 1 : 1 - Math.exp(-dt * 12))
    st.ph += clamp(gone * 3.6, 0, dt * 15) * Math.sign(target - was || 1); st.go += (clamp(gone / Math.max(dt, .001) / 1.4) - st.go) * (1 - Math.exp(-dt * 8))
    me.attributes.iA.setXYZW(0, x, z, st.head, 1.06); me.attributes.iB.setXYZW(0, st.ph, st.go, 0, .3); me.attributes.iA.needsUpdate = me.attributes.iB.needsUpdate = true
    const c = Math.cos(st.head), s = Math.sin(st.head), gy = hill(x, z), q = M.TORCH; torch.set(x + (q.x * c - q.z * s) * 1.06, gy + q.y * 1.06 + Math.abs(Math.sin(st.ph)) * .05 * st.go, z + (q.x * s + q.z * c) * 1.06)

    // the camera
    const A = WIDE[i], B = WIDE[i + 1], m = (k) => lerp(A[k], B[k], f), w = m('w')
    let ax = lerp(x, A.w ? A.ax : B.ax || x, w), az = lerp(z, A.w ? A.az : B.az, w); if (A.w && B.w) { ax = lerp(A.ax, B.ax, f); az = lerp(A.az, B.az, f) }
    let dist = m('dist'), sx = m('sx'), sy = m('sy'); const as = W / H
    if (tall) { const n = Math.floor(i / 2), m2 = Math.min(3, n + 1), K = [1.5, 1.35, 1.2, 1.35], S2 = [-.09, -.05, -.13, -.05], j = i % 2 ? f : 0; dist *= lerp(K[n], K[m2], j); sx = lerp(S2[n], S2[m2], j); sy = .19 } else if (as < 1.45) { dist *= 1 + (1.45 - as) * .5; }
    const yaw = (i === 4 ? -(t - i) * Math.PI * 2 : m('yaw')) + st.mx * .05, pitch = m('pitch') + st.my * .02, ty = m('ty') + hill(ax, az) * .55
    look.set(ax, ty, az); cam.position.set(ax + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, az + Math.cos(yaw) * Math.cos(pitch) * dist)
    cam.position.y = Math.max(cam.position.y, .55); cam.aspect = as; cam.lookAt(look); cam.setViewOffset(W, H, -sx * W, -sy * H, W, H); cam.updateMatrixWorld()
    U.uFog.value.copy(col.copy(FOG[i]).lerp(FOG[i + 1], f)); U.uFogD.value = m('fog'); const end = clamp(t - 5)
    sky.uniforms.uMoonR.value = lerp(.05, tall ? .135 : .16, ease(end)); sky.uniforms.uRidge.value = lerp(1, .55, end)
    // Out of the way of the words until the hill, where it rises straight behind him.
    sky.uniforms.uMoonAt.value.set(lerp(t < 1.6 ? .34 : .8, 0, end), .13, -1).normalize(); if (end > 0) { tmp.set(x + .25, gy + 1.55, z).sub(cam.position).normalize(); sky.uniforms.uMoonAt.value.lerp(tmp, ease(end)).normalize() }
    const F = fin.uniforms; F.uFocus.value = cam.position.distanceTo(tmp.set(lerp(x, ax, w), 1, lerp(z, az, w))); F.uDof.value = m('dof'); F.uTilt.value = m('tilt'); st.fade += ((target === null ? 1 : 0) - st.fade) * (still ? 1 : 1 - Math.exp(-dt * 1.3)); F.uFade.value = st.fade
    uAt.value.set(ax, 3, az); U.uTorch.value.set(torch.x, torch.y, torch.z, 9)

    // fires: his own first, then whichever burn nearest to what is looked at
    const flick = 1 + .07 * Math.sin(st.time * 11) * Math.sin(st.time * 7.3); near.length = 0; let nf = 0, ng = 0
    const flame = (fx, fy, fz, size, glow = 0) => { if (nf < NF) { ff.attributes.iF.setXYZW(nf, fx, fy, fz, size); ff.attributes.iS.setX(nf++, (fx * .37 + fz * .71) % 1 + 1) } if (glow && ng < NF) { gf.attributes.iF.setXYZW(ng, fx, 0, fz, 1); gf.attributes.iS.setX(ng++, glow) } }
    const loop = clamp((t - 4) * 4, 0, 4)
    for (const a of fires) { const on = a.ring !== undefined ? clamp((loop - a.ring - .85) * 6) : clamp((x - a.at) / 2.5); a.on += (on - a.on) * (still ? 1 : 1 - Math.exp(-dt * 6)); if (a.on < .02 || Math.abs(a.x - ax) > 34) continue
      flame(a.x, a.y, a.z, a.s * a.on)
      near.push([Math.abs(a.x - ax) + Math.abs(a.z - az) * .3, a]) }
    near.sort((a, b) => a[0] - b[0]); const FU = U.uFires.value; FU[0].set(torch.x, torch.y + .3, torch.z, 9.5 * flick)
    for (let k = 1; k < S.FIRES; k++) { const a = near[k - 1]?.[1]; if (a) FU[k].set(a.x, a.y + .9 * a.s, a.z, a.r * a.on * (1 + .05 * Math.sin(st.time * 9 + a.x))); else FU[k].w = 0 }
    flame(torch.x, torch.y - .05, torch.z, .82)

    // the herd: the dark keeps out of his light
    let n = 0; const reach = lerp(26, 40, clamp(1 - Math.abs(t - 2.5) / 1.2)) + (t > 5.2 ? 8 : 0), HA = hg.attributes.iA, HB = hg.attributes.iB
    for (const a of herd) {
      let walkk = 0
      if (a.zone === 'stream') { a.x -= a.v * dt * (still ? 0 : 1); if (a.x < -20) a.x += 54; a.ph += a.v * dt * 4.4; walkk = .75 }
      if (Math.abs(a.x - ax) > reach) continue
      if (a.zone === 'field') a.want = a.user || (a.gold && t > 2.3) ? 1 : 0
      if (a.zone === 'core') { const on = a.keep ? loop > 2.5 : loop > .72 + a.order * .4 && (a.user || loop < (a.last ? 2.85 : 2.08 + a.order * .3)); a.show += ((on ? 1 : 0) - a.show) * (still ? 1 : 1 - Math.exp(-dt * 8)); a.want = a.user || a.keep && loop > 3.05 ? 1 : 0; if (a.show < .02) continue }
      if (a.zone === 'hill') a.want = a.user || (t - 5.3) * .022 > a.order ? 1 : 0
      a.lit += clamp(a.want - a.lit, -dt * 2, still ? 1 : dt * 2)
      let ox = 0, oz = 0
      if (a.zone !== 'core') { const ux = a.x - x, uz = a.z - z, d = Math.hypot(ux, uz) || 1, R = a.lit > .5 ? 1.7 : a.zone === 'hill' ? 2.5 : 3.1; if (d < R) { const push = R - d; ox = ux / d * push * .45; oz = (Math.abs(uz) < .3 ? Math.sign(a.seed - .5) : Math.sign(uz)) * push } }
      // Nobody stands between him and the reader.
      if ((a.zone === 'stream' || a.zone === 'field') && a.z > 1.2) { const ux = a.x - x - .3; if (Math.abs(ux) < 4.2) ox += Math.sign(ux || 1) * (4.2 - Math.abs(ux)) }
      const e = still ? 1 : 1 - Math.exp(-dt * 5); a.px += (ox - a.px) * e; a.pz += (oz - a.pz) * e
      if (n >= MAX) break
      const px = a.x + a.px, pz = a.z + a.pz, k = a.k * (a.show < 1 ? a.show * (1 + .5 * Math.sin(a.show * Math.PI)) : 1)
      HA.setXYZW(n, px, pz, a.h + (a.zone === 'stream' ? Math.sin(st.time * .5 + a.seed * 30) * .08 : 0), k); HB.setXYZW(n++, a.ph, walkk, a.lit, a.seed)
      a.sx = px; a.sz = pz
      if (a.lit > .5) { const hc = Math.cos(a.h), hs = Math.sin(a.h); flame(px + hc * .72 * k, hill(px, pz) + 1.74 * k, pz + hs * .72 * k, .62 * k * clamp(a.lit * 2 - 1), a.zone === 'hill' ? 1.3 : 1.9) }
    }
    hg.instanceCount = n; HA.needsUpdate = HB.needsUpdate = true; ff.instanceCount = nf; gf.instanceCount = ng; for (const g of [ff, gf]) g.attributes.iF.needsUpdate = g.attributes.iS.needsUpdate = true
    // embers from the torch and the three nearest fires
    for (let k = 0; k < NE; k++) { const a = k % 3 ? near[k % Math.min(4, near.length || 1)]?.[1] : null; if (a) ef.attributes.iF.setXYZW(k, a.x, a.y + a.s * .5, a.z, a.on > .5 ? seeds[k] : 0); else ef.attributes.iF.setXYZW(k, torch.x, torch.y + .2, torch.z, seeds[k]) } ef.attributes.iF.needsUpdate = true

    gl.setRenderTarget(main); gl.setClearColor(U.uFog.value, 1); gl.clear(true, true, true); gl.render(scene, cam)
    soften(main.texture, rt[0], rt[1], 1, 0); soften(rt[1].texture, rt[2], rt[3], 1, 0); soften(rt[3].texture, rt[2], rt[3], 1.3, 0); soften(rt[1].texture, rt[4], rt[5], 1, .85); soften(rt[5].texture, rt[4], rt[5], 1.7, 0); soften(rt[5].texture, rt[4], rt[5], 3, 0)
    pass(fin, null)
    return { loop }
  }

  // Which sheep is under the pointer.
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -.9), p2 = new T.Vector2()
  function pick(cx, cy) { p2.set(cx / W * 2 - 1, 1 - cy / H * 2); ray.setFromCamera(p2, cam); let best = null, bd = 9
    for (const a of herd) { if (a.sx === undefined || a.lit > .4 || a.show < .5 || Math.abs(a.sx - cam.position.x) > 45) continue; const d = ray.ray.distanceToPoint(tmp.set(a.sx, hill(a.sx, a.sz) + .95 * a.k, a.sz)); if (d < .72 && tmp.distanceTo(cam.position) - 0 < 60 && d < bd) { bd = d; best = a } } return best }
  const unherd = (a) => { a.user = true; a.want = 1 }
  return { frame, resize, pick, unherd, state: st, setScale: (s) => { scale = s; resize() }, get scale() { return scale }, herd, info: () => gl.info }
}
