import * as THREE from 'three/webgpu'
import { color, mix, normalWorld, time, float, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

/**
 * Sheepmaker
 * Every sheep is built from round primitives, merged per material so one sheep is a handful of draw calls.
 * The grey herd is one shape, instanced. Unherded sheep come in breeds, each with its own body and trick.
 */
export const NEONS = [ '#ff3df2', '#00f0ff', '#b6ff3a', '#ffe14a', '#ff7a2f', '#8d5bff', '#ff4d6d', '#3dffb0' ]

// weight = how often it shows up. worth = what it counts for on stage.
export const BREEDS = {
    cloud:  { emoji: '☁️', line: 'cloud sheep. it just floats.', weight: 10, worth: 1 },
    jelly:  { emoji: '🍮', line: 'jelly sheep. counts double on stage.', weight: 8, worth: 2 },
    disco:  { emoji: '🪩', line: 'disco sheep. your reach grows.', weight: 7, worth: 1 },
    rocket: { emoji: '🚀', line: 'rocket sheep. you run faster.', weight: 7, worth: 1 },
    cactus: { emoji: '🌵', line: 'cactus sheep. it stings the algorithm.', weight: 6, worth: 1 },
    ghost:  { emoji: '👻', line: 'ghost sheep. it can’t be re-herded.', weight: 6, worth: 1 },
    planet: { emoji: '🪐', line: 'planet sheep. it pulls the herd in.', weight: 6, worth: 1 },
    shroom: { emoji: '🍄', line: 'shroom sheep. the whole line grows.', weight: 6, worth: 1 },
    donut:  { emoji: '🍩', line: 'donut sheep. counts double on stage.', weight: 6, worth: 2 },
    bee:    { emoji: '🐝', line: 'bee sheep. it never lands.', weight: 6, worth: 1 },
    dino:   { emoji: '🦖', line: 'dino sheep. very old school.', weight: 5, worth: 1 },
    bulb:   { emoji: '💡', line: 'a bright idea. counts for five.', weight: 2, worth: 5 }
}
export const BREED_IDS = Object.keys(BREEDS)

export class Sheepmaker
{
    static instances = new Map()

    static get(hasReveal = true)
    {
        if(!Sheepmaker.instances.has(hasReveal))
            Sheepmaker.instances.set(hasReveal, new Sheepmaker(hasReveal))
        return Sheepmaker.instances.get(hasReveal)
    }

    constructor(hasReveal = true)
    {
        this.dummy = new THREE.Object3D()
        this.extra = hasReveal ? {} : { hasReveal: false, hasLightBounce: false }
        this.materialCache = new Map()

        this.geometries = {
            sphere: new THREE.SphereGeometry(1, 16, 12),
            smallSphere: new THREE.SphereGeometry(1, 10, 8),
            capsule: new THREE.CapsuleGeometry(1, 1, 4, 10),
            smile: new THREE.TorusGeometry(1, 0.28, 6, 14, Math.PI),
            arc: new THREE.TorusGeometry(1, 0.07, 6, 24, Math.PI),
            torus: new THREE.TorusGeometry(1, 0.42, 12, 24),
            ring: new THREE.TorusGeometry(1, 0.06, 8, 32),
            cone: new THREE.ConeGeometry(1, 1, 14, 1),
            facets: new THREE.IcosahedronGeometry(1, 1)
        }

        // Liquid chrome: one smooth shine, identical on every herd sheep
        const band = normalWorld.y.mul(2.6).add(normalWorld.x.mul(1.3)).add(time.mul(0.6)).sin().mul(0.5).add(0.5)
        this.chromeMaterial = new MeshDefaultMaterial({ colorNode: mix(color('#5d5a78'), color('#c9c6e0'), band), ...this.extra })

        // Mirror ball: every facet throws its own colour
        const n = normalWorld
        this.discoMaterial = new THREE.MeshBasicNodeMaterial()
        this.discoMaterial.colorNode = vec3(
            n.x.mul(5).add(time.mul(2.0)).sin(),
            n.y.mul(5).add(time.mul(2.6)).add(2).sin(),
            n.z.mul(5).add(time.mul(1.7)).add(4).sin()
        ).mul(0.5).add(0.5).pow(2).mul(3.2)
        this.discoMaterial.fog = false
    }

    /**
     * kinds
     *  wool   lit, soft top light
     *  flat   lit
     *  crisp  lit, no shadows (eyes)
     *  glow   lit but boosted
     *  neon   unlit, blooms, shaded just enough to keep its shape
     *  jelly  neon, see-through
     */
    material(hex, kind = 'flat')
    {
        const key = `${hex}-${kind}`
        if(this.materialCache.has(key))
            return this.materialCache.get(key)

        const base = color(hex)
        let material = null

        if(kind === 'neon' || kind === 'jelly')
        {
            material = new THREE.MeshBasicNodeMaterial({ transparent: kind === 'jelly' })
            const shade = normalWorld.y.mul(0.5).add(0.5).mul(0.75).add(0.45)
            material.colorNode = base.mul(shade).mul(kind === 'jelly' ? 1.7 : 2.1)
            if(kind === 'jelly')
            {
                material.opacity = 0.62
                material.depthWrite = false
            }
            material.fog = false
        }
        else if(kind === 'wool')
            material = new MeshDefaultMaterial({ colorNode: mix(base.mul(0.9), base.mul(1.06).add(0.05), normalWorld.y.mul(0.5).add(0.5)), ...this.extra })
        else if(kind === 'glow')
            material = new MeshDefaultMaterial({ colorNode: base.mul(float(1.6)), hasCoreShadows: false, ...this.extra })
        else if(kind === 'crisp')
            material = new MeshDefaultMaterial({ colorNode: base, hasCoreShadows: false, hasDropShadows: false, ...this.extra })
        else
            material = new MeshDefaultMaterial({ colorNode: base, ...this.extra })

        material.userData.prevent = true
        this.materialCache.set(key, material)
        return material
    }

    /**
     * Collect transformed primitives per material, merge into one mesh each
     */
    builder()
    {
        const buckets = new Map()
        const dummy = this.dummy

        const put = (geometry, material, position, scale, rotation = [ 0, 0, 0 ], order = 'XYZ') =>
        {
            const g = geometry.clone()
            dummy.position.set(position[0], position[1], position[2])
            if(typeof scale === 'number')
                dummy.scale.setScalar(scale)
            else
                dummy.scale.set(scale[0], scale[1], scale[2])
            dummy.rotation.set(rotation[0], rotation[1], rotation[2], order)
            dummy.updateMatrix()
            g.applyMatrix4(dummy.matrix)

            if(!buckets.has(material))
                buckets.set(material, [])
            buckets.get(material).push(g)
        }

        const collect = () =>
        {
            const parts = []
            buckets.forEach((geometries, material) =>
            {
                const merged = mergeGeometries(geometries)
                geometries.forEach(g => g.dispose())
                parts.push({ geometry: merged, material })
            })
            buckets.clear()
            return parts
        }

        const flush = (parent, shadows = true) =>
        {
            for(const part of collect())
            {
                const mesh = new THREE.Mesh(part.geometry, part.material)
                mesh.castShadow = shadows && !part.material.transparent
                mesh.receiveShadow = shadows
                parent.add(mesh)
            }
        }

        return { put, flush, collect }
    }

    legs(put, material, hoof, y = - 0.36, spread = 0.22)
    {
        const S = this.geometries
        for(const [ x, z ] of [ [ spread, 0.16 ], [ spread, - 0.16 ], [ - spread, 0.16 ], [ - spread, - 0.16 ] ])
        {
            put(S.capsule, material, [ x, y, z ], [ 0.07, 0.1, 0.07 ])
            put(S.sphere, hoof, [ x + 0.01, y - 0.1, z ], [ 0.075, 0.045, 0.075 ])
        }
    }

    /**
     * The kawaii face: big head, droopy ears, smile, blush. Eyes go in their own group so they can blink.
     */
    face(put, faceMaterial, options = {})
    {
        const S = this.geometries
        const dark = this.material('#2a2230', 'crisp')

        put(S.sphere, faceMaterial, [ 0, 0, 0 ], [ 0.3, 0.28, 0.31 ])
        if(options.ears !== false)
            for(const side of [ - 1, 1 ])
                put(S.sphere, faceMaterial, [ -0.03, 0.06, side * 0.3 ], [ 0.07, 0.045, 0.15 ], [ side * 0.5, 0, side * - 0.2 ])

        if(options.flat)
            put(S.capsule, dark, [ 0.29, -0.08, 0 ], [ 0.008, 0.05, 0.008 ], [ Math.PI / 2, 0, 0 ])
        else
        {
            put(S.smile, dark, [ 0.285, -0.065, 0 ], 0.03, [ Math.PI, Math.PI / 2, 0 ], 'YXZ')
            const blush = this.material('#ff6fa5', 'neon')
            for(const side of [ - 1, 1 ])
                put(S.sphere, blush, [ 0.22, -0.06, side * 0.18 ], [ 0.03, 0.04, 0.06 ], [ 0, side * - 0.65, 0 ])
        }
    }

    eyes(put, options = {})
    {
        const S = this.geometries
        const dark = this.material('#2a2230', 'crisp')
        const white = this.material('#ffffff', 'neon')
        for(const side of [ - 1, 1 ])
        {
            if(options.flat)
                put(S.sphere, dark, [ 0.26, 0.03, side * 0.12 ], [ 0.03, 0.012, 0.05 ])
            else
            {
                put(S.sphere, dark, [ 0.255, 0.03, side * 0.12 ], [ 0.04, 0.068, 0.05 ])
                put(S.smallSphere, white, [ 0.29, 0.06, side * 0.12 - 0.015 ], 0.019)
                put(S.smallSphere, white, [ 0.29, 0.005, side * 0.12 + 0.016 ], 0.01)
            }
        }
    }

    puffs(put, material, count = 12, rx = 0.36, rz = 0.27, size = 0.19)
    {
        const S = this.geometries
        put(S.sphere, material, [ 0, 0.02, 0 ], [ 0.46, 0.4, 0.4 ])
        for(let i = 0; i < count; i++)
        {
            const a = (i / count) * Math.PI * 2 + Math.random() * 0.3
            put(S.sphere, material, [ Math.cos(a) * rx, (i % 3) * 0.1 - 0.04, Math.sin(a) * rz ], size + Math.random() * 0.06)
        }
        put(S.sphere, material, [ -0.05, 0.3, 0.05 ], 0.2)
        put(S.sphere, material, [ 0.12, 0.28, -0.08 ], 0.18)
        put(S.sphere, material, [ -0.2, 0.24, -0.1 ], 0.17)
        put(S.sphere, material, [ -0.52, 0.12, 0 ], 0.12)
    }

    /**
     * The grey herd. One shape. Flat eyes, flat mouth, tiny tie. Returned as parts for instancing.
     */
    herdParts()
    {
        const S = this.geometries
        const { put, collect } = this.builder()
        const chrome = this.chromeMaterial
        const dark = this.material('#2a2230', 'crisp')

        put(S.sphere, chrome, [ 0, 0.02, 0 ], [ 0.6, 0.46, 0.46 ])
        for(const [ x, z ] of [ [ 0.22, 0.16 ], [ 0.22, - 0.16 ], [ - 0.22, 0.16 ], [ - 0.22, - 0.16 ] ])
            put(S.capsule, chrome, [ x, - 0.36, z ], [ 0.07, 0.1, 0.07 ])
        put(S.sphere, chrome, [ 0.5, 0.24, 0 ], [ 0.3, 0.28, 0.31 ])
        for(const side of [ - 1, 1 ])
        {
            put(S.sphere, chrome, [ 0.47, 0.3, side * 0.3 ], [ 0.07, 0.045, 0.15 ], [ side * 0.5, 0, side * - 0.2 ])
            put(S.sphere, dark, [ 0.76, 0.27, side * 0.12 ], [ 0.03, 0.012, 0.05 ])
        }
        put(S.capsule, dark, [ 0.79, 0.16, 0 ], [ 0.008, 0.05, 0.008 ], [ Math.PI / 2, 0, 0 ])
        put(S.smallSphere, dark, [ 0.5, - 0.06, 0 ], 0.045)
        put(S.smallSphere, dark, [ 0.53, - 0.18, 0 ], [ 0.035, 0.11, 0.06 ], [ 0, 0, 0.18 ])

        return collect()
    }

    /**
     * One unherded sheep of a breed, in a neon colour
     * Returns { group, body, head, eyes, spin?, wings?, flame?, hover, id, hex }
     */
    buildBreed(id, hex)
    {
        const S = this.geometries
        const B = this.builder()
        const put = B.put

        const group = new THREE.Group()
        const body = new THREE.Group()
        const head = new THREE.Group()
        const eyes = new THREE.Group()
        group.add(body, head)
        head.add(eyes)
        head.position.set(0.5, 0.24, 0)

        const look = { group, body, head, eyes, id, hex, hover: 0 }
        const neon = this.material(hex, 'neon')
        const face = this.material('#ffe9dc', 'glow')
        const hoof = this.material('#3b3040')
        const white = this.material('#ffffff', 'neon')
        let faceMaterial = face
        let legs = true
        let ears = true

        switch(id)
        {
            case 'cloud':
            {
                const cloud = this.material('#eaf6ff', 'neon')
                this.puffs(put, cloud, 14, 0.42, 0.32, 0.22)
                // a little neon rain underneath
                for(let i = 0; i < 6; i++)
                    put(S.capsule, neon, [ - 0.3 + i * 0.12, - 0.5 - (i % 2) * 0.12, (i % 3 - 1) * 0.14 ], [ 0.018, 0.05, 0.018 ])
                legs = false
                look.hover = 0.45
                break
            }
            case 'jelly':
            {
                const jelly = this.material(hex, 'jelly')
                put(S.sphere, jelly, [ 0, 0.06, 0 ], [ 0.56, 0.46, 0.5 ])
                put(S.sphere, neon, [ 0, 0.02, 0 ], [ 0.2, 0.16, 0.18 ])
                put(S.smallSphere, white, [ - 0.2, 0.3, 0.2 ], 0.05)
                put(S.smallSphere, white, [ - 0.3, 0.2, 0.26 ], 0.025)
                break
            }
            case 'disco':
            {
                const spin = new THREE.Group()
                const ball = new THREE.Mesh(S.facets, this.discoMaterial)
                ball.scale.setScalar(0.5)
                spin.add(ball)
                spin.position.y = 0.06
                body.add(spin)
                look.spin = spin
                look.spinSpeed = 2.2
                put(S.ring, neon, [ 0, 0.06, 0 ], 0.62, [ Math.PI / 2, 0, 0 ])
                break
            }
            case 'rocket':
            {
                this.puffs(put, neon, 10, 0.34, 0.24, 0.17)
                const metal = this.material('#e9ecff', 'glow')
                put(S.capsule, metal, [ - 0.15, 0.5, 0 ], [ 0.11, 0.3, 0.11 ], [ 0, 0, Math.PI / 2 ])
                put(S.cone, this.material('#ff4d6d', 'neon'), [ 0.24, 0.5, 0 ], [ 0.11, 0.2, 0.11 ], [ 0, 0, - Math.PI / 2 ])
                put(S.sphere, this.material('#ff4d6d', 'neon'), [ - 0.45, 0.5, 0 ], [ 0.05, 0.14, 0.02 ])
                const flame = new THREE.Mesh(S.cone, this.material('#ffe14a', 'neon'))
                flame.rotation.z = Math.PI / 2
                flame.position.set(- 0.68, 0.5, 0)
                flame.scale.set(0.09, 0.4, 0.09)
                body.add(flame)
                look.flame = flame
                break
            }
            case 'cactus':
            {
                const green = this.material('#3dffb0', 'neon')
                put(S.capsule, green, [ 0, 0.08, 0 ], [ 0.36, 0.26, 0.34 ], [ 0, 0, Math.PI / 2 ])
                put(S.capsule, green, [ - 0.15, 0.5, 0.26 ], [ 0.09, 0.12, 0.09 ])
                put(S.capsule, green, [ 0.05, 0.42, - 0.3 ], [ 0.08, 0.1, 0.08 ])
                for(let i = 0; i < 16; i++)
                {
                    const a = i * 2.4
                    const x = - 0.35 + (i / 16) * 0.6
                    put(S.cone, white, [ x, 0.08 + Math.cos(a) * 0.36, Math.sin(a) * 0.36 ], [ 0.018, 0.09, 0.018 ], [ a, 0, 0 ])
                }
                for(let i = 0; i < 5; i++)
                {
                    const a = (i / 5) * Math.PI * 2
                    put(S.smallSphere, neon, [ - 0.15 + Math.cos(a) * 0.06, 0.72, 0.26 + Math.sin(a) * 0.06 ], [ 0.045, 0.02, 0.045 ])
                }
                put(S.smallSphere, this.material('#ffe14a', 'neon'), [ - 0.15, 0.74, 0.26 ], 0.03)
                faceMaterial = green
                ears = false
                break
            }
            case 'ghost':
            {
                const sheet = this.material(hex, 'jelly')
                put(S.sphere, sheet, [ 0, 0.14, 0 ], [ 0.5, 0.46, 0.44 ])
                for(let i = 0; i < 7; i++)
                {
                    const a = (i / 7) * Math.PI * 2
                    put(S.sphere, sheet, [ Math.cos(a) * 0.36, - 0.22, Math.sin(a) * 0.3 ], [ 0.13, 0.2, 0.13 ])
                }
                faceMaterial = this.material('#ffffff', 'jelly')
                legs = false
                ears = false
                look.hover = 0.55
                break
            }
            case 'planet':
            {
                put(S.sphere, neon, [ 0, 0.06, 0 ], 0.46)
                put(S.sphere, this.material('#ffffff', 'jelly'), [ 0.1, 0.2, 0.1 ], [ 0.3, 0.1, 0.3 ])
                const spin = new THREE.Group()
                spin.position.y = 0.06
                spin.rotation.x = 0.45
                const r = this.builder()
                r.put(S.ring, white, [ 0, 0, 0 ], [ 0.74, 0.74, 0.3 ], [ Math.PI / 2, 0, 0 ])
                r.put(S.ring, this.material('#ffe14a', 'neon'), [ 0, 0, 0 ], [ 0.86, 0.86, 0.3 ], [ Math.PI / 2, 0, 0 ])
                r.put(S.smallSphere, this.material('#ffe14a', 'neon'), [ 0.95, 0, 0 ], 0.08)
                r.flush(spin, false)
                body.add(spin)
                look.spin = spin
                look.spinSpeed = 1.1
                break
            }
            case 'shroom':
            {
                const stem = this.material('#fff3e0', 'glow')
                put(S.sphere, stem, [ 0, 0, 0 ], [ 0.4, 0.34, 0.36 ])
                put(S.sphere, neon, [ - 0.05, 0.4, 0 ], [ 0.6, 0.3, 0.56 ])
                for(let i = 0; i < 7; i++)
                {
                    const a = i * 2.39
                    const r = 0.18 + (i % 3) * 0.12
                    put(S.smallSphere, white, [ - 0.05 + Math.cos(a) * r, 0.62 - r * 0.45, Math.sin(a) * r ], [ 0.07, 0.03, 0.07 ])
                }
                break
            }
            case 'donut':
            {
                const dough = this.material('#ffcf9a', 'glow')
                put(S.torus, dough, [ 0, 0.06, 0 ], 0.36, [ Math.PI / 2, 0, 0 ])
                put(S.torus, neon, [ 0, 0.14, 0 ], [ 0.36, 0.36, 0.22 ], [ Math.PI / 2, 0, 0 ])
                for(let i = 0; i < 14; i++)
                {
                    const a = i * 2.39
                    const sprinkle = this.material(NEONS[i % NEONS.length], 'neon')
                    put(S.capsule, sprinkle, [ Math.cos(a) * 0.36, 0.26, Math.sin(a) * 0.36 ], [ 0.018, 0.035, 0.018 ], [ Math.PI / 2, a * 3, 0 ])
                }
                break
            }
            case 'bee':
            {
                const yellow = this.material('#ffe14a', 'neon')
                const black = this.material('#2a2230')
                put(S.sphere, yellow, [ 0, 0.06, 0 ], [ 0.52, 0.4, 0.4 ])
                put(S.torus, black, [ 0.12, 0.06, 0 ], [ 0.3, 0.3, 0.14 ], [ 0, Math.PI / 2, 0 ])
                put(S.torus, black, [ - 0.16, 0.06, 0 ], [ 0.28, 0.28, 0.14 ], [ 0, Math.PI / 2, 0 ])
                put(S.cone, black, [ - 0.58, 0.06, 0 ], [ 0.06, 0.16, 0.06 ], [ 0, 0, Math.PI / 2 ])
                const wings = []
                for(const side of [ - 1, 1 ])
                {
                    const wing = new THREE.Group()
                    wing.position.set(- 0.02, 0.4, side * 0.12)
                    const mesh = new THREE.Mesh(S.sphere, this.material('#bff6ff', 'jelly'))
                    mesh.scale.set(0.16, 0.02, 0.3)
                    mesh.position.z = side * 0.28
                    wing.add(mesh)
                    body.add(wing)
                    wings.push(wing)
                }
                look.wings = wings
                legs = false
                look.hover = 0.6
                break
            }
            case 'dino':
            {
                this.puffs(put, neon, 10, 0.36, 0.26, 0.18)
                const plate = this.material('#ffe14a', 'neon')
                for(let i = 0; i < 6; i++)
                    put(S.cone, plate, [ 0.3 - i * 0.15, 0.48 - Math.abs(i - 2) * 0.03, 0 ], [ 0.07, 0.2 - Math.abs(i - 2) * 0.02, 0.03 ])
                put(S.cone, neon, [ - 0.66, 0.02, 0 ], [ 0.13, 0.42, 0.13 ], [ 0, 0, Math.PI / 2 + 0.25 ])
                put(S.cone, plate, [ - 0.72, 0.16, 0 ], [ 0.04, 0.12, 0.02 ])
                break
            }
            case 'bulb':
            {
                const glass = this.material('#ffe14a', 'neon')
                put(S.sphere, glass, [ 0, 0.14, 0 ], 0.48)
                put(S.sphere, this.material('#ffffff', 'neon'), [ 0, 0.16, 0 ], 0.2)
                put(S.capsule, this.material('#c9c6e0', 'glow'), [ - 0.5, 0.06, 0 ], [ 0.16, 0.08, 0.16 ], [ 0, 0, Math.PI / 2 ])
                for(let i = 0; i < 8; i++)
                {
                    const a = (i / 8) * Math.PI * 2
                    put(S.capsule, white, [ 0, 0.14 + Math.cos(a) * 0.72, Math.sin(a) * 0.72 ], [ 0.02, 0.07, 0.02 ], [ a, 0, 0 ])
                }
                break
            }
        }

        if(legs)
            this.legs(put, faceMaterial === face ? face : faceMaterial, hoof)
        B.flush(body)

        // Head
        this.face(put, faceMaterial, { ears })
        if(ears && id !== 'disco' && id !== 'shroom' && id !== 'bulb')
        {
            const tuft = id === 'cloud' ? this.material('#eaf6ff', 'neon') : neon
            put(S.sphere, tuft, [ -0.04, 0.25, 0 ], 0.11)
            put(S.sphere, tuft, [ 0.04, 0.24, 0.08 ], 0.09)
            put(S.sphere, tuft, [ 0.04, 0.24, -0.08 ], 0.09)
        }
        if(id === 'disco')
        {
            // shades, obviously
            const shades = this.material('#14101c', 'crisp')
            put(S.sphere, shades, [ 0.26, 0.04, 0.12 ], [ 0.05, 0.075, 0.1 ])
            put(S.sphere, shades, [ 0.26, 0.04, - 0.12 ], [ 0.05, 0.075, 0.1 ])
            put(S.capsule, shades, [ 0.27, 0.06, 0 ], [ 0.012, 0.06, 0.012 ], [ Math.PI / 2, 0, 0 ])
        }
        if(id === 'bee')
            for(const side of [ - 1, 1 ])
            {
                put(S.capsule, this.material('#2a2230'), [ 0.1, 0.34, side * 0.1 ], [ 0.012, 0.08, 0.012 ], [ 0, 0, - 0.4 ])
                put(S.smallSphere, this.material('#ffe14a', 'neon'), [ 0.15, 0.44, side * 0.1 ], 0.035)
            }
        if(id === 'dino')
            for(const side of [ - 1, 1 ])
                put(S.cone, white, [ 0.2, - 0.16, side * 0.07 ], [ 0.02, 0.06, 0.02 ], [ Math.PI, 0, 0 ])
        B.flush(head)

        if(id !== 'disco')
            this.eyes(put)
        B.flush(eyes, false)

        if(look.hover)
            body.position.y = 0

        return look
    }

    /**
     * Free-form look, kept for the loading circle and the purple one
     * style: { wool, face, accessory, sparkle }
     */
    buildLook(style)
    {
        const S = this.geometries
        const B = this.builder()
        const put = B.put

        const group = new THREE.Group()
        const body = new THREE.Group()
        const head = new THREE.Group()
        const eyes = new THREE.Group()
        group.add(body, head)
        head.add(eyes)
        head.position.set(0.5, 0.24, 0)

        this.puffs(put, style.wool)
        this.legs(put, style.face, this.material('#3b3040'))
        B.flush(body)

        this.face(put, style.face)
        put(S.sphere, style.wool, [ -0.04, 0.25, 0 ], 0.11)
        put(S.sphere, style.wool, [ 0.04, 0.24, 0.08 ], 0.09)
        put(S.sphere, style.wool, [ 0.04, 0.24, -0.08 ], 0.09)
        if(style.crown)
        {
            const gold = this.material('#ffe14a', 'neon')
            for(let i = 0; i < 5; i++)
            {
                const a = (i / 5) * Math.PI * 2
                put(S.cone, gold, [ - 0.02 + Math.cos(a) * 0.1, 0.4, Math.sin(a) * 0.1 ], [ 0.035, 0.12, 0.035 ])
            }
            put(S.ring, gold, [ - 0.02, 0.34, 0 ], 0.11, [ Math.PI / 2, 0, 0 ])
        }
        B.flush(head)

        this.eyes(put)
        B.flush(eyes, false)

        let sparkle = null
        if(style.sparkle)
        {
            sparkle = new THREE.Group()
            sparkle.position.set(0.5, 1.0, 0)
            const glow = this.material(style.sparkle, 'neon')
            put(S.sphere, glow, [ 0, 0, 0 ], [ 0.03, 0.16, 0.03 ])
            put(S.sphere, glow, [ 0, 0, 0 ], [ 0.16, 0.03, 0.03 ])
            put(S.sphere, glow, [ 0, 0, 0 ], 0.04)
            B.flush(sparkle, false)
            group.add(sparkle)
        }

        return { group, body, head, eyes, sparkle, hover: 0 }
    }
}
