import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { Sheepmaker, BREEDS, BREED_IDS, NEONS } from './Sheepmaker.js'

/**
 * Herdunherd: the neon parade
 *
 * Everyone starts as the same grey sheep, marching in tidy squares.
 * Touch one and it is unherded: it pops into a wild neon breed and joins the parade behind you.
 * Every breed changes the parade. Lead it onto the stage and the whole line launches as fireworks.
 * The Algorithm hunts the tail of your parade and turns sheep grey again. Shout to stun it.
 * One purple sheep never marched. Bring her a real parade and she walks with you.
 */
const BUZZWORDS = [ 'optimize', 'best practice', 'on trend', 'engagement', 'make it pop', 'synergy', 'A/B test it', 'like the others', 'add a gradient', 'go viral' ]
const CLIENTS = [ 'pop’s diner', 'route 66 coffee', 'big sky jerky', 'lone star salsa', 'boardwalk fries', 'brooklyn bagel co.', 'gold rush denim', 'sunset surf wax', 'neon motel', 'motor city mufflers' ]
const CAP = 22

export class Herd
{
    constructor()
    {
        this.game = Game.getInstance()
        this.maker = Sheepmaker.get()
        this.isLow = this.game.quality.level === 1
        this.center = this.game.respawns.getByName('landing').position.clone()

        this.ready = false
        this.ticks = 0
        this.score = 0
        this.unherdedTotal = 0
        this.pending = 0
        this.reach = 1.7
        this.lineScale = 1
        this.magnet = false
        this.found = new Set()
        this.parade = []
        this.flying = []
        this.free = new Map()
        this.path = []
        this.hints = new Set()
        this.glowMaterials = new Map()
        this.glowGeometry = new THREE.CircleGeometry(0.75, 20)
        this.lastShout = - 10
        this.lastBubble = 0
        this.lastReherdNotice = - 100
        this.launching = false
        this.shepherdGround = this.center.y
        this.last = new THREE.Vector3(1e9, 0, 0)

        this.dummy = new THREE.Object3D()
        this.forward = new THREE.Vector3()

        this.setSounds()
        this.setBubbles()
        this.setBursts()
        this.setShepherd()
        this.setHud()

        this.game.inputs.events.on('honk', (action) =>
        {
            if(action.active)
                this.shout()
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 7)
    }

    /**
     * Liquid glass, painted: tinted body, top sheen, bright rim
     */
    glassPill(context, x, y, w, h, tint)
    {
        const r = h / 2
        context.save()
        context.beginPath(); context.roundRect(x, y, w, h, r)
        context.fillStyle = tint
        context.fill()
        context.clip()
        const sheen = context.createLinearGradient(0, y, 0, y + h * 0.6)
        sheen.addColorStop(0, 'rgba(255,255,255,0.8)')
        sheen.addColorStop(1, 'rgba(255,255,255,0)')
        context.fillStyle = sheen
        context.beginPath(); context.roundRect(x + r * 0.45, y + 5, w - r * 0.9, h * 0.46, h * 0.23); context.fill()
        context.restore()
        context.lineWidth = 4
        context.strokeStyle = 'rgba(255,255,255,0.92)'
        context.beginPath(); context.roundRect(x + 2, y + 2, w - 4, h - 4, r - 2); context.stroke()
    }

    pillMesh(text, tint, ink, width = 2.6)
    {
        const canvas = document.createElement('canvas')
        canvas.width = 640
        canvas.height = 150
        const context = canvas.getContext('2d')
        const draw = () =>
        {
            context.clearRect(0, 0, 640, 150)
            this.glassPill(context, 8, 14, 624, 118, tint)
            context.fillStyle = ink
            context.font = '900 62px Nunito, sans-serif'
            context.textAlign = 'center'
            context.textBaseline = 'middle'
            context.fillText(text, 320, 76)
        }
        draw()
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        document.fonts?.ready.then(() => { draw(); texture.needsUpdate = true })

        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 150 / 640), new THREE.MeshBasicNodeMaterial({ map: texture, transparent: true, depthWrite: false }))
        mesh.renderOrder = 10
        mesh.visible = false
        this.game.scene.add(mesh)
        return mesh
    }

    notify(html, id, duration = 2.6)
    {
        this.game.notifications.show(html, '', duration, null, id)
    }

    hint(key, html)
    {
        if(this.hints.has(key))
            return
        this.hints.add(key)
        this.notify(html, `hint-${key}`, 3.2)
    }

    vibrate(pattern)
    {
        if(navigator.vibrate && this.game.inputs.mode === 3)
            navigator.vibrate(pattern)
    }

    ground(x, z)
    {
        this.ray.origin = { x, y: this.center.y + 15, z }
        const hit = this.game.physics.world.castRay(this.ray, 40, true, undefined, undefined, undefined, undefined, this.rayFilter)
        return hit ? this.center.y + 15 - hit.timeOfImpact : null
    }

    flatSpot(minRadius, maxRadius, size, avoid = [], tries = 60)
    {
        for(let i = 0; i < tries; i++)
        {
            const a = Math.random() * Math.PI * 2
            const r = minRadius + Math.random() * (maxRadius - minRadius)
            const x = this.center.x + Math.cos(a) * r
            const z = this.center.z + Math.sin(a) * r
            if(avoid.some(o => Math.hypot(o.x - x, o.z - z) < o.keep))
                continue
            const y = this.ground(x, z)
            if(y === null || y < - 0.2 || y > 2.5)
                continue
            let ok = true
            // Rings of probes: catches crates, rocks, benches and slopes inside the spot
            for(let j = 0; j < 24 && ok; j++)
            {
                const b = (j / 8) * Math.PI * 2 + j
                const r = size * (j < 8 ? 1 : j < 16 ? 0.62 : 0.3)
                const h = this.ground(x + Math.cos(b) * r, z + Math.sin(b) * r)
                ok = h !== null && Math.abs(h - y) < 0.3
            }
            if(ok)
                return { x, y, z }
        }
        return null
    }

    setSounds()
    {
        this.pitch = 1
        const sound = (name, volume) => this.game.audio.register({
            path: `sounds/herd/${name}.mp3`,
            autoplay: false,
            loop: false,
            volume: volume,
            antiSpam: 0.08,
            onPlay: (item) => { item.rate = this.pitch * (0.95 + Math.random() * 0.1) }
        })
        this.sounds = {
            shout: sound('unherd', 0.4),
            ship: sound('ship', 0.3),
            pop: sound('born', 0.25),
            star: sound('couldbe', 0.35),
            stun: sound('fall', 0.3),
            reherd: sound('joined', 0.25)
        }
    }

    play(name, pitch = 1)
    {
        this.pitch = pitch
        this.sounds[name].play()
    }

    /**
     * Speech bubbles and emotes: pooled camera-facing glass pills
     */
    setBubbles()
    {
        this.bubbleMaterials = new Map()
        this.bubbles = []
        const geometry = new THREE.PlaneGeometry(1, 1)
        for(let i = 0; i < 5; i++)
        {
            const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial())
            mesh.visible = false
            mesh.renderOrder = 11
            this.game.scene.add(mesh)
            this.bubbles.push({ mesh, busy: false, grow: 0 })
        }
    }

    bubbleMaterial(text, emote)
    {
        if(this.bubbleMaterials.has(text))
            return this.bubbleMaterials.get(text)

        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')
        const font = emote ? '100px sans-serif' : '900 64px Nunito, sans-serif'
        context.font = font
        const width = emote ? 170 : Math.ceil(context.measureText(text).width + 100)
        canvas.width = width
        canvas.height = 160
        if(!emote)
            this.glassPill(context, 4, 6, width - 8, 148, 'rgba(255,255,255,0.55)')
        context.font = font
        context.fillStyle = '#3a2f55'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(text, width / 2, 84)

        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        const material = new THREE.MeshBasicNodeMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false })
        material.userData.aspect = width / 160
        this.bubbleMaterials.set(text, material)
        return material
    }

    say(target, text, emote = false, duration = 1.6, height = 1.5)
    {
        const bubble = this.bubbles.find(b => !b.busy)
        if(!bubble || target.saying)
            return
        const material = this.bubbleMaterial(text, emote)
        bubble.busy = true
        bubble.target = target
        bubble.height = height
        bubble.size = emote ? 0.75 : 0.62
        bubble.aspect = material.userData.aspect
        bubble.mesh.material = material
        bubble.mesh.visible = true
        target.saying = true

        const s = { v: 0 }
        gsap.timeline()
            .to(s, { v: 1, duration: 0.3, ease: 'back.out(2.5)', onUpdate: () => { bubble.grow = s.v } })
            .to(s, { v: 0, duration: 0.2, ease: 'power2.in', delay: duration, onUpdate: () => { bubble.grow = s.v }, onComplete: () =>
            {
                bubble.busy = false
                bubble.mesh.visible = false
                target.saying = false
            } })
    }

    /**
     * Firework rings: pooled, HDR so they bloom
     */
    setBursts()
    {
        this.bursts = []
        const geometry = new THREE.RingGeometry(0.72, 1, 40)
        for(let i = 0; i < 12; i++)
        {
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, opacity: 0 })
            material.fog = false
            const mesh = new THREE.Mesh(geometry, material)
            mesh.visible = false
            mesh.renderOrder = 8
            this.game.scene.add(mesh)
            this.bursts.push({ mesh, flat: false })
        }
        this.burstIndex = 0
    }

    burst(position, hex, size = 5, flat = false)
    {
        const burst = this.bursts[this.burstIndex++ % this.bursts.length]
        const mesh = burst.mesh
        mesh.material.color.set(hex).multiplyScalar(2.6)
        mesh.material.opacity = 1
        mesh.position.copy(position)
        mesh.scale.setScalar(0.3)
        mesh.visible = true
        burst.flat = flat
        if(flat)
            mesh.rotation.set(- Math.PI / 2, 0, 0)
        gsap.to(mesh.scale, { x: size, y: size, z: size, duration: 0.7, ease: 'power3.out', overwrite: true })
        gsap.to(mesh.material, { opacity: 0, duration: 0.7, ease: 'power2.in', overwrite: true, onComplete: () => { mesh.visible = false } })
    }

    /**
     * The shepherd rides the invisible vehicle body, so zones, map and camera still follow
     */
    setShepherd()
    {
        const root = new THREE.Group()
        const body = new THREE.Group()
        root.add(body)

        const M = this.maker
        const S = M.geometries
        const { put, flush } = M.builder()
        const dark = M.material('#2a2230', 'crisp')
        const white = M.material('#ffffff', 'neon')

        put(S.capsule, M.material('#ff4d6d', 'glow'), [ 0, 0.95, 0 ], [ 0.36, 0.4, 0.36 ])
        put(S.ring, M.material('#00f0ff', 'neon'), [ 0, 0.78, 0 ], 0.37, [ Math.PI / 2, 0, 0 ])
        put(S.sphere, M.material('#ffd9bf', 'glow'), [ 0, 1.62, 0 ], 0.33)
        put(S.sphere, M.material('#3e5aa8', 'glow'), [ 0, 1.7, 0 ], [ 0.34, 0.22, 0.34 ])
        put(S.sphere, M.material('#3e5aa8', 'glow'), [ 0.3, 1.72, 0 ], [ 0.2, 0.03, 0.22 ])
        put(S.smallSphere, M.material('#b6ff3a', 'neon'), [ 0, 1.93, 0 ], 0.06)
        for(const side of [ - 1, 1 ])
        {
            put(S.sphere, dark, [ 0.3, 1.62, side * 0.11 ], [ 0.04, 0.06, 0.045 ])
            put(S.smallSphere, white, [ 0.335, 1.645, side * 0.11 - 0.012 ], 0.016)
            put(S.sphere, M.material('#ff6fa5', 'neon'), [ 0.26, 1.53, side * 0.19 ], [ 0.03, 0.04, 0.06 ], [ 0, side * - 0.65, 0 ])
        }
        put(S.smile, dark, [ 0.32, 1.52, 0 ], 0.035, [ Math.PI, Math.PI / 2, 0 ], 'YXZ')
        flush(body)

        const legs = []
        for(const side of [ - 1, 1 ])
        {
            const pivot = new THREE.Group()
            pivot.position.set(0, 0.62, side * 0.15)
            put(S.capsule, M.material('#2b3a66', 'glow'), [ 0, - 0.3, 0 ], [ 0.1, 0.32, 0.1 ])
            put(S.sphere, M.material('#00f0ff', 'neon'), [ 0.05, - 0.56, 0 ], [ 0.13, 0.07, 0.1 ])
            flush(pivot)
            body.add(pivot)
            legs.push(pivot)
        }

        // The mop. It glows now
        const mop = new THREE.Group()
        mop.position.set(0.15, 1.05, - 0.42)
        put(S.capsule, M.material('#c98b5a', 'glow'), [ 0, 0.1, 0 ], [ 0.035, 1.8, 0.035 ])
        for(let i = 0; i < 9; i++)
            put(S.capsule, M.material(NEONS[i % 2], 'neon'), [ Math.cos(i * 0.7) * 0.09, - 0.95, Math.sin(i * 0.7) * 0.09 ], [ 0.045, 0.3, 0.045 ], [ 0, 0, Math.cos(i) * 0.25 ])
        flush(mop)
        mop.rotation.z = - 0.35
        body.add(mop)

        // Reach ring on the floor
        const reach = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.5, depthWrite: false }))
        reach.material.color.set('#00f0ff').multiplyScalar(2)
        reach.material.fog = false
        reach.rotation.x = - Math.PI / 2
        reach.position.y = 0.06
        reach.visible = false
        root.add(reach)

        this.game.scene.add(root)
        this.shepherd = { root, body, legs, mop, reach, phase: 0, groundOffset: null, swing: 0 }

        // No tire marks behind a shepherd
        const visualVehicle = this.game.world.visualVehicle
        if(visualVehicle?.wheels?.items)
            for(const wheel of visualVehicle.wheels.items)
                if(wheel.groundTrack)
                    wheel.groundTrack.update = () => {}
    }

    /**
     * Built once the physics world has settled: stage, grey flocks, the purple one, the Algorithm
     */
    setup()
    {
        const RAPIER = this.game.RAPIER
        this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: - 1, z: 0 })
        const chassis = this.game.physicalVehicle?.chassis?.physical?.body
        this.rayFilter = (collider) =>
        {
            const parent = collider.parent()
            return !parent || !chassis || parent.handle !== chassis.handle
        }

        this.setStage()
        this.setFlocks()
        this.setStar()
        this.setAlgorithm()
        return true
    }

    setStage()
    {
        const spot = this.flatSpot(0, 4, 4.4, [], 80) ?? { x: this.center.x, y: this.ground(this.center.x, this.center.z) ?? this.center.y - 1, z: this.center.z }
        this.stage = { ...spot, radius: 4.2, heat: 0 }

        const M = this.maker
        const group = new THREE.Group()
        group.position.set(spot.x, spot.y + 0.08, spot.z)

        const floor = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.12, depthWrite: false }))
        floor.material.color.set('#ff3df2').multiplyScalar(1.5)
        floor.rotation.x = - Math.PI / 2
        group.add(floor)

        const ringA = new THREE.Mesh(M.geometries.ring, M.material('#ff3df2', 'neon'))
        ringA.rotation.x = Math.PI / 2
        ringA.scale.set(4.2, 4.2, 1.6)
        const ringB = new THREE.Mesh(M.geometries.ring, M.material('#00f0ff', 'neon'))
        ringB.rotation.x = Math.PI / 2
        ringB.scale.set(3.7, 3.7, 1.2)
        group.add(ringA, ringB)

        // Light pillars
        const pillars = []
        const pillarGeometry = new THREE.CylinderGeometry(0.07, 0.07, 1, 8)
        pillarGeometry.translate(0, 0.5, 0)
        for(let i = 0; i < 8; i++)
        {
            const a = (i / 8) * Math.PI * 2
            const pillar = new THREE.Mesh(pillarGeometry, M.material(NEONS[i % NEONS.length], 'jelly'))
            pillar.position.set(Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2)
            group.add(pillar)
            pillars.push(pillar)
        }

        group.visible = false
        this.game.scene.add(group)
        Object.assign(this.stage, { group, floor, ringA, ringB, pillars })
        this.stage.sign = this.pillMesh('the stage', 'rgba(255,61,242,0.45)', '#ffffff', 2.2)
    }

    setFlocks()
    {
        const flockCount = this.isLow ? 5 : 8
        const avoid = [ { x: this.stage.x, z: this.stage.z, keep: 9 } ]
        this.flocks = []
        this.grey = []

        for(let i = 0; i < flockCount; i++)
        {
            const near = i < 2
            const spot = this.flatSpot(near ? 10 : 14, near ? 16 : 42, 3, avoid)
            if(!spot)
                continue
            avoid.push({ x: spot.x, z: spot.z, keep: 8 })
            const flock = { ...spot, seed: Math.random() * 10, direction: Math.random() < 0.5 ? 1 : - 1, cx: spot.x, cz: spot.z, heading: 0, cos: 1, sin: 0 }
            this.flocks.push(flock)
            for(let a = 0; a < 3; a++)
                for(let b = 0; b < 3; b++)
                    this.grey.push({ flock, ox: (a - 1) * 1.25, oz: (b - 1) * 1.05, x: spot.x, z: spot.z, y: spot.y, alive: true, scale: 1, respawn: 0, yaw: 0 })
        }

        this.greyMeshes = this.maker.herdParts().map(part =>
        {
            const mesh = new THREE.InstancedMesh(part.geometry, part.material, Math.max(1, this.grey.length))
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
            mesh.castShadow = true
            mesh.receiveShadow = true
            mesh.frustumCulled = false
            mesh.visible = false
            this.game.scene.add(mesh)
            return mesh
        })
    }

    setStar()
    {
        const M = this.maker
        const avoid = [ { x: this.stage.x, z: this.stage.z, keep: 7 }, ...this.flocks.map(f => ({ x: f.x, z: f.z, keep: 6 })) ]
        const spot = this.flatSpot(9, 15, 2, avoid) ?? { x: this.stage.x + 7, y: this.stage.y, z: this.stage.z }
        const look = M.buildLook({ wool: M.material('#8d5bff', 'neon'), face: M.material('#ffe9dc', 'glow'), crown: true, sparkle: '#e4d4ff' })
        const root = new THREE.Group()
        const inner = new THREE.Group()
        inner.add(look.group)
        root.add(inner)
        root.scale.setScalar(1.25)
        root.position.set(spot.x, spot.y + 0.47 * 1.25, spot.z)
        root.visible = false
        this.game.scene.add(root)

        this.star = { look, root, inner, id: 'star', hex: '#8d5bff', pos: root.position, scale: 1.25, yaw: 0, phase: 0, blink: 2, seed: 3, speed: 0, joined: false, near: 0, saying: false }
        this.star.label = this.pillMesh('this could be you.', 'rgba(190,160,255,0.5)', '#ffffff')
    }

    setAlgorithm()
    {
        const M = this.maker
        const S = M.geometries
        const { put, flush } = M.builder()
        const chrome = M.chromeMaterial
        const red = M.material('#ff2d55', 'neon')

        const root = new THREE.Group()
        const inner = new THREE.Group()
        root.add(inner)
        put(S.sphere, chrome, [ 0, 0.02, 0 ], [ 0.62, 0.48, 0.5 ])
        for(const [ x, z ] of [ [ 0.24, 0.18 ], [ 0.24, - 0.18 ], [ - 0.24, 0.18 ], [ - 0.24, - 0.18 ] ])
            put(S.capsule, chrome, [ x, - 0.36, z ], [ 0.08, 0.1, 0.08 ])
        put(S.sphere, chrome, [ 0.52, 0.24, 0 ], [ 0.32, 0.3, 0.33 ])
        // One red visor, no smile
        put(S.capsule, red, [ 0.8, 0.28, 0 ], [ 0.05, 0.2, 0.05 ], [ Math.PI / 2, 0, 0 ])
        put(S.capsule, chrome, [ 0.45, 0.68, 0 ], [ 0.015, 0.16, 0.015 ])
        put(S.smallSphere, red, [ 0.45, 0.88, 0 ], 0.06)
        // Little satellite ears
        for(const side of [ - 1, 1 ])
            put(S.cone, chrome, [ 0.45, 0.34, side * 0.36 ], [ 0.12, 0.1, 0.12 ], [ side * Math.PI / 2, 0, 0 ])
        flush(inner)

        root.scale.setScalar(2.3)
        root.visible = false
        this.game.scene.add(root)
        this.algo = { root, inner, active: false, x: 0, y: 0, z: 0, yaw: 0, stun: 0, chew: 0, vx: 0, vz: 0, saying: false, position: root.position }
    }

    /**
     * HUD: a tiny glass chip and, on touch, a round shout button
     */
    setHud()
    {
        const style = document.createElement('style')
        style.textContent = `
            .herd-chip{position:fixed;left:calc(14px + env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));z-index:5;padding:9px 16px 10px;border-radius:999px;font:800 15px Nunito,sans-serif;letter-spacing:.03em;white-space:nowrap;pointer-events:none;text-shadow:0 1px 2px rgba(20,10,30,.35);opacity:0;transform:translateY(10px);transition:opacity .6s,transform .6s cubic-bezier(.3,1.6,.6,1)}
            .herd-chip.is-on{opacity:1;transform:none}
            .herd-chip.is-pop{animation:herd-pop .5s cubic-bezier(.3,1.8,.6,1)}
            .herd-shout{display:none;position:fixed;right:calc(18px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));z-index:6;width:68px;height:68px;border-radius:50%;font-size:30px;line-height:68px;text-align:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .15s,opacity .3s;opacity:0;pointer-events:none}
            .herd-shout:active{transform:scale(.88)}
            .herd-shout{background:var(--glass-sheen),rgba(255,61,242,.45)!important}
            .herd-shout.is-cooling{opacity:.4!important}
            html.is-mode-touch .herd-shout{display:block}
            html.is-mode-touch .herd-shout.is-on{opacity:1;pointer-events:auto}
            @media (pointer:coarse){.herd-shout{display:block}.herd-shout.is-on{opacity:1;pointer-events:auto}}
            @media (max-width:520px){.herd-chip{font-size:13px;padding:7px 12px 8px}}
            @keyframes herd-pop{0%{transform:scale(1)}40%{transform:scale(1.18)}100%{transform:scale(1)}}
        `
        document.head.appendChild(style)

        this.chip = document.createElement('div')
        this.chip.className = 'herd-chip'
        document.body.appendChild(this.chip)

        this.shoutButton = document.createElement('button')
        this.shoutButton.className = 'herd-shout'
        this.shoutButton.setAttribute('aria-label', 'Shout')
        this.shoutButton.textContent = '📣'
        this.shoutButton.addEventListener('pointerdown', (event) =>
        {
            event.preventDefault()
            event.stopPropagation()
            this.shout()
        })
        document.body.appendChild(this.shoutButton)
        this.renderScore(false)
    }

    renderScore(pop = true)
    {
        this.chip.textContent = `✨ ${this.score} · 🐑 ${this.parade.length} · 🧬 ${this.found.size}/${BREED_IDS.length}`
        if(pop)
        {
            this.chip.classList.remove('is-pop')
            void this.chip.offsetWidth
            this.chip.classList.add('is-pop')
        }
    }

    /**
     * Shout: a neon shockwave. Every grey sheep in reach is unherded, the Algorithm is stunned
     */
    shout()
    {
        if(!this.ready || this.game.reveal.step < 1)
            return
        const now = this.game.ticker.elapsed
        if(now - this.lastShout < 2.5)
            return
        this.lastShout = now

        const car = this.game.physicalVehicle.position
        this.play('shout')
        this.shepherd.swing = 1
        this.vibrate(30)
        this.shoutButton.classList.add('is-cooling')
        setTimeout(() => this.shoutButton.classList.remove('is-cooling'), 2500)

        this.dummy.position.set(car.x, this.shepherdGround + 0.12, car.z)
        this.burst(this.dummy.position, '#ff3df2', 8.5, true)
        this.burst(this.dummy.position, '#00f0ff', 6, true)

        let delay = 0
        for(const g of this.grey)
        {
            if(!g.alive || Math.hypot(g.x - car.x, g.z - car.z) > 6.5)
                continue
            if(this.parade.length + this.pending >= CAP)
                break
            g.alive = false
            g.respawn = 30 + Math.random() * 25
            this.pending++
            gsap.delayedCall(delay, () => { this.pending--; this.spawn(g) })
            delay += 0.07
        }

        const algo = this.algo
        if(algo.active && Math.hypot(algo.x - car.x, algo.z - car.z) < 10)
            this.stun(algo, 5, car)
    }

    stun(algo, time, from)
    {
        if(algo.stun <= 0)
        {
            this.play('stun', 0.7)
            this.say(algo, '💫', true, 1.4, 3.2)
        }
        algo.stun = Math.max(algo.stun, time)
        const dx = algo.x - from.x
        const dz = algo.z - from.z
        const d = Math.max(0.001, Math.hypot(dx, dz))
        algo.vx = dx / d * 7
        algo.vz = dz / d * 7
    }

    pickBreed()
    {
        // The first few are always new, so the parade looks wild fast
        if(this.found.size < 4)
        {
            const fresh = [ 'cloud', 'disco', 'jelly', 'rocket', 'shroom', 'donut' ].filter(id => !this.found.has(id))
            return fresh[Math.floor(Math.random() * fresh.length)]
        }
        const weight = (id) => BREEDS[id].weight * (this.found.has(id) ? 1 : 2.5)
        let total = 0
        for(const id of BREED_IDS)
            total += weight(id)
        let roll = Math.random() * total
        for(const id of BREED_IDS)
        {
            roll -= weight(id)
            if(roll <= 0)
                return id
        }
        return 'cloud'
    }

    glowMaterial(hex)
    {
        if(!this.glowMaterials.has(hex))
        {
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.22, depthWrite: false })
            material.color.set(hex).multiplyScalar(1.6)
            material.fog = false
            this.glowMaterials.set(hex, material)
        }
        return this.glowMaterials.get(hex)
    }

    /**
     * A grey sheep pops into a breed and joins the tail of the parade
     */
    spawn(g)
    {
        const id = this.pickBreed()
        const hex = id === 'bulb' ? '#ffe14a' : NEONS[Math.floor(Math.random() * NEONS.length)]
        const key = `${id}${hex}`

        let sheep = this.free.get(key)?.pop()
        if(!sheep)
        {
            const look = this.maker.buildBreed(id, hex)
            const root = new THREE.Group()
            const inner = new THREE.Group()
            inner.add(look.group)
            root.add(inner)

            // Underglow
            const glow = new THREE.Mesh(this.glowGeometry, this.glowMaterial(hex))
            glow.rotation.x = - Math.PI / 2
            glow.position.y = - 0.44
            root.add(glow)

            this.game.scene.add(root)
            sheep = { look, root, inner, id, hex, key, pos: root.position, seed: Math.random() * 100 }
        }

        sheep.scale = 0.85 + Math.random() * 0.3
        sheep.yaw = g.yaw
        sheep.phase = Math.random() * 6
        sheep.blink = 1 + Math.random() * 3
        sheep.speed = 0
        sheep.pop = 0.01
        sheep.saying = false
        sheep.airborne = false
        sheep.root.visible = true
        sheep.inner.position.set(0, 0, 0)
        sheep.inner.rotation.set(0, 0, 0)
        sheep.pos.set(g.x, g.y + 0.47, g.z)
        gsap.to(sheep, { pop: 1, duration: 0.5, ease: 'back.out(3)', overwrite: true })

        this.parade.push(sheep)
        this.unherdedTotal++

        this.dummy.position.set(g.x, g.y + 0.6, g.z)
        this.burst(this.dummy.position, hex, 2.6)
        this.play('pop', 0.9 + Math.min(1, this.parade.length * 0.05))
        this.vibrate(12)

        if(!this.found.has(id))
        {
            this.found.add(id)
            const breed = BREEDS[id]
            this.notify(`${breed.emoji} <strong>new:</strong> ${breed.line}`, `breed-${id}`, 3)
            this.say(sheep, breed.emoji, true, 1.4)
            if(this.found.size === BREED_IDS.length)
                gsap.delayedCall(3.2, () => this.notify('every breed found. <strong>nobody looks the same.</strong>', 'all', 4))
        }

        if(this.parade.length === 3)
            this.hint('stage', 'lead your parade <strong>onto the stage.</strong>')
        if(this.parade.length >= CAP)
            this.hint('cap', 'the parade is full. <strong>go ship it.</strong>')
        if(this.unherdedTotal >= 4 && !this.algo.active)
            this.wakeAlgorithm()

        this.renderScore()
    }

    release(sheep)
    {
        sheep.root.visible = false
        const index = this.flying.indexOf(sheep)
        if(index !== - 1)
            this.flying.splice(index, 1)
        if(!this.free.has(sheep.key))
            this.free.set(sheep.key, [])
        this.free.get(sheep.key).push(sheep)
    }

    wakeAlgorithm()
    {
        const algo = this.algo
        const car = this.game.physicalVehicle.position
        const a = Math.random() * Math.PI * 2
        algo.x = car.x + Math.cos(a) * 26
        algo.z = car.z + Math.sin(a) * 26
        algo.y = this.ground(algo.x, algo.z) ?? this.shepherdGround
        algo.active = true
        algo.root.scale.setScalar(0.01)
        gsap.to(algo.root.scale, { x: 2.3, y: 2.3, z: 2.3, duration: 0.8, ease: 'back.out(2)' })
        this.notify('🤖 <strong>the algorithm</strong> noticed you.', 'algo', 3.2)
        gsap.delayedCall(3.4, () => this.hint('shout', this.game.inputs.mode === 3 ? 'tap 📣 to <strong>stun it.</strong>' : 'press H to <strong>stun it.</strong>'))
    }

    /**
     * The Algorithm caught one: back to grey
     */
    reherd(sheep)
    {
        const index = this.parade.indexOf(sheep)
        if(index === - 1)
            return
        this.parade.splice(index, 1)
        this.flying.push(sheep)
        this.play('reherd')
        this.burst(sheep.pos, '#8c88b8', 2.2)
        gsap.to(sheep, { pop: 0.01, duration: 0.3, ease: 'power2.in', overwrite: true, onComplete: () => this.release(sheep) })

        const now = this.game.ticker.elapsed
        if(now - this.lastReherdNotice > 6)
        {
            this.lastReherdNotice = now
            this.notify('the algorithm <strong>re-herded one.</strong>', 'reherd', 2)
        }
        this.renderScore()
    }

    /**
     * On stage: the whole parade launches, one by one, and bursts
     */
    launch()
    {
        const line = this.parade.splice(0)
        if(!line.length)
            return
        this.launching = true

        let worth = 0
        for(const sheep of line)
            worth += BREEDS[sheep.id].worth
        const multiplier = line.length >= 12 ? 3 : line.length >= 6 ? 2 : 1
        const gained = worth * multiplier

        line.forEach((sheep, i) =>
        {
            this.flying.push(sheep)
            sheep.airborne = true
            const state = { y: sheep.pos.y, spin: 0 }
            gsap.to(state, {
                y: sheep.pos.y + 11 + Math.random() * 3,
                spin: Math.PI * 4,
                duration: 0.85,
                delay: i * 0.11,
                ease: 'power2.in',
                onStart: () => { this.play('pop', 0.8 + i * 0.06) },
                onUpdate: () =>
                {
                    sheep.pos.y = state.y
                    sheep.inner.rotation.y = state.spin
                },
                onComplete: () =>
                {
                    this.burst(sheep.pos, sheep.hex, 6 + Math.random() * 3)
                    this.burst(sheep.pos, '#ffffff', 3)
                    if(i % 3 === 0)
                        this.game.world.confetti?.pop(sheep.pos.clone(), 3, 2)
                    this.release(sheep)
                }
            })
        })

        gsap.delayedCall(line.length * 0.11 + 0.9, () =>
        {
            this.launching = false
            this.score += gained
            this.renderScore()
            this.play('ship')
            this.vibrate([ 20, 40, 30 ])
            const client = CLIENTS[Math.floor(Math.random() * CLIENTS.length)]
            const html = multiplier === 3 ? `a parade of ${line.length}. <strong>triple. +${gained}.</strong>`
                : multiplier === 2 ? `a parade of ${line.length}. <strong>double. +${gained}.</strong>`
                    : `shipped to <strong>${client}</strong>. +${gained}.`
            this.notify(html, 'ship', 3.2)
            if(multiplier === 1)
                this.hint('bigger', 'six or more in line <strong>counts double.</strong>')
        })
        this.stage.heat = 1
        this.renderScore()
    }

    updateShepherd(delta, elapsed, vehicle, walkSpeed)
    {
        const car = vehicle.position
        const shepherd = this.shepherd

        const wheels = vehicle.wheels?.items ?? []
        const contacts = wheels.filter(wheel => wheel.inContact && wheel.contactPoint)
        if(contacts.length)
        {
            const groundY = contacts.reduce((sum, wheel) => sum + wheel.contactPoint.y, 0) / contacts.length
            const offset = car.y - groundY
            shepherd.groundOffset = shepherd.groundOffset === null ? offset : shepherd.groundOffset + (offset - shepherd.groundOffset) * 0.1
        }
        this.shepherdGround = car.y - (shepherd.groundOffset ?? 0.6)
        this.forward.set(1, 0, 0).applyQuaternion(vehicle.quaternion)

        shepherd.root.position.set(car.x, this.shepherdGround, car.z)
        shepherd.root.rotation.y = Math.atan2(- this.forward.z, this.forward.x)
        shepherd.phase += delta * Math.min(14, 3 + walkSpeed * 1.6)
        const stride = Math.min(0.7, walkSpeed * 0.12)
        shepherd.legs[0].rotation.z = Math.sin(shepherd.phase) * stride
        shepherd.legs[1].rotation.z = - Math.sin(shepherd.phase) * stride
        shepherd.body.position.y = Math.abs(Math.sin(shepherd.phase)) * stride * 0.18 + (stride < 0.05 ? Math.sin(elapsed * 2) * 0.015 : 0)
        shepherd.body.rotation.z = - Math.min(0.15, walkSpeed * 0.02)
        shepherd.swing = Math.max(0, shepherd.swing - delta * 3)
        shepherd.mop.rotation.z = - 0.35 - Math.sin(shepherd.swing * Math.PI) * 1.2

        shepherd.reach.scale.setScalar(this.reach * (1 + Math.sin(elapsed * 4) * 0.04))
        shepherd.reach.material.opacity = this.parade.length >= CAP ? 0.12 : 0.45
    }

    updateGrey(delta, elapsed, car, started)
    {
        const hop = Math.abs(Math.sin(elapsed * 8)) * 0.1
        const dummy = this.dummy
        const full = this.parade.length + this.pending >= CAP

        for(const flock of this.flocks)
        {
            const t = elapsed * 0.22 * flock.direction + flock.seed
            flock.cx = flock.x + Math.cos(t) * 1.6
            flock.cz = flock.z + Math.sin(t) * 1.6
            flock.heading = t + Math.PI / 2 * flock.direction
            flock.cos = Math.cos(flock.heading)
            flock.sin = Math.sin(flock.heading)
        }

        for(let i = 0; i < this.grey.length; i++)
        {
            const g = this.grey[i]
            const flock = g.flock
            const fx = flock.cx + g.ox * flock.cos - g.oz * flock.sin
            const fz = flock.cz + g.ox * flock.sin + g.oz * flock.cos

            if(!g.alive)
            {
                g.scale = 0
                g.respawn -= delta
                if(g.respawn <= 0 && Math.hypot(fx - car.x, fz - car.z) > 14)
                {
                    g.alive = true
                    g.x = fx
                    g.z = fz
                }
            }
            else
            {
                g.scale += (1 - g.scale) * Math.min(1, delta * 5)
                const toCar = Math.hypot(g.x - car.x, g.z - car.z)

                // Planet sheep pull the herd toward the parade
                if(this.magnet && !full && toCar < 9 && toCar > 0.5)
                {
                    g.x += (car.x - g.x) / toCar * delta * 2.4
                    g.z += (car.z - g.z) / toCar * delta * 2.4
                    g.yaw = Math.atan2(- (car.z - g.z), car.x - g.x)
                }
                else
                {
                    const k = Math.min(1, delta * 3)
                    g.x += (fx - g.x) * k
                    g.z += (fz - g.z) * k
                    g.yaw = - flock.heading
                }

                // Touch: unherded
                if(started && !full && !this.launching && toCar < this.reach)
                {
                    g.alive = false
                    g.respawn = 30 + Math.random() * 25
                    this.spawn(g)
                }
            }

            dummy.position.set(g.x, g.y + 0.47 + hop, g.z)
            dummy.rotation.set(0, g.yaw, 0)
            dummy.scale.setScalar(Math.max(0.0001, g.scale))
            dummy.updateMatrix()
            for(const mesh of this.greyMeshes)
                mesh.setMatrixAt(i, dummy.matrix)
        }

        for(const mesh of this.greyMeshes)
        {
            mesh.instanceMatrix.needsUpdate = true
            mesh.visible = started
        }
    }

    animate(sheep, delta, elapsed, index, dancing)
    {
        const look = sheep.look
        const id = sheep.id
        const moving = sheep.speed > 0.4
        const pop = (sheep.pop ?? 1) * sheep.scale * this.lineScale
        sheep.phase += delta * (5 + Math.min(8, sheep.speed * 2))

        let y = 0
        let squash = 0
        if(look.hover)
            y = look.hover + Math.sin(elapsed * 2.2 + sheep.seed) * 0.1
        else if(id === 'jelly')
        {
            const b = Math.abs(Math.sin(elapsed * 4 + sheep.seed))
            y = b * (moving ? 0.5 : 0.22)
            squash = (1 - b) * 0.22
        }
        else if(moving || dancing)
        {
            const b = Math.abs(Math.sin(dancing && !moving ? elapsed * 7 + index * 0.6 : sheep.phase))
            y = b * 0.15
            squash = Math.pow(1 - b, 6) * 0.1
        }
        else
            squash = Math.sin(elapsed * 2 + sheep.seed) * 0.015

        sheep.inner.position.y = y
        sheep.inner.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6)
        sheep.root.scale.setScalar(Math.max(0.001, pop))
        if(!sheep.airborne)
            sheep.inner.rotation.y = dancing && !moving ? Math.sin(elapsed * 7 + index) * 0.5 : sheep.inner.rotation.y * 0.8

        look.head.rotation.z = moving ? Math.sin(sheep.phase * 2) * 0.06 : Math.sin(elapsed * 0.8 + sheep.seed) * 0.08
        look.head.rotation.x = moving ? 0 : Math.sin(elapsed * 0.5 + sheep.seed * 2) * 0.16

        sheep.blink -= delta
        look.eyes.scale.y = sheep.blink < 0 ? 0.12 : 1
        if(sheep.blink < - 0.12)
            sheep.blink = 1.5 + Math.random() * 4

        if(look.spin)
            look.spin.rotation.y += delta * look.spinSpeed
        if(look.wings)
        {
            const flap = Math.sin(elapsed * 38) * 0.7
            look.wings[0].rotation.x = flap
            look.wings[1].rotation.x = - flap
        }
        if(look.flame)
        {
            const f = (moving ? 0.5 : 0.22) + Math.random() * 0.12
            look.flame.scale.set(0.09, f, 0.09)
            look.flame.position.x = - 0.55 - f * 0.4
        }
        if(look.sparkle)
        {
            look.sparkle.rotation.y = elapsed * 1.5
            look.sparkle.position.y = 1.0 + Math.sin(elapsed * 2.4) * 0.08
        }
    }

    updateParade(delta, elapsed, car, walkSpeed)
    {
        // Breadcrumbs: the parade walks exactly where you walked, stairs and all
        if(Math.hypot(car.x - this.last.x, car.z - this.last.z) > 0.25)
        {
            this.path.unshift({ x: car.x, y: this.shepherdGround, z: car.z })
            this.last.set(car.x, 0, car.z)
            if(this.path.length > 260)
                this.path.pop()
        }

        // What the parade is made of decides what you can do
        let rockets = 0
        let discos = 0
        let planets = 0
        let shrooms = 0
        for(const sheep of this.parade)
        {
            if(sheep.id === 'rocket') rockets++
            else if(sheep.id === 'disco') discos++
            else if(sheep.id === 'planet') planets++
            else if(sheep.id === 'shroom') shrooms++
        }
        this.magnet = planets > 0
        this.lineScale += ((shrooms ? 1.3 : 1) - this.lineScale) * Math.min(1, delta * 3)
        this.reach = (1.7 + Math.min(3, discos) * 0.7) * (this.star.joined ? 1.35 : 1)
        const boost = 1 + Math.min(3, rockets) * 0.2
        const vehicle = this.game.physicalVehicle
        vehicle.topSpeed = 5 * boost
        vehicle.topSpeedBoost = 10 * boost

        const dancing = discos > 0 && walkSpeed < 0.6
        const line = this.star.joined ? [ this.star, ...this.parade ] : this.parade
        const spacing = 1.25 * this.lineScale

        let acc = 0
        let px = car.x
        let py = this.shepherdGround
        let pz = car.z
        let idx = 0
        const k = 1 - Math.exp(- delta * 9)

        for(let i = 0; i < line.length; i++)
        {
            const sheep = line[i]
            const d = 1.5 + i * spacing
            let tx = px
            let ty = py
            let tz = pz
            while(idx < this.path.length)
            {
                const p = this.path[idx]
                const seg = Math.hypot(p.x - px, p.z - pz)
                if(acc + seg >= d && seg > 0.0001)
                {
                    const t = (d - acc) / seg
                    tx = px + (p.x - px) * t
                    ty = py + (p.y - py) * t
                    tz = pz + (p.z - pz) * t
                    break
                }
                acc += seg
                px = p.x
                py = p.y
                pz = p.z
                idx++
            }

            // Past the end of the breadcrumbs: keep the line straight behind the last known direction
            if(idx >= this.path.length)
            {
                const n = this.path.length
                let bx = - this.forward.x
                let bz = - this.forward.z
                if(n >= 2)
                {
                    bx = this.path[n - 1].x - this.path[n - 2].x
                    bz = this.path[n - 1].z - this.path[n - 2].z
                }
                const bl = Math.max(0.0001, Math.hypot(bx, bz))
                tx = px + bx / bl * (d - acc)
                ty = py
                tz = pz + bz / bl * (d - acc)
            }

            const pos = sheep.pos
            const ox = pos.x
            const oz = pos.z
            pos.x += (tx - pos.x) * k
            pos.z += (tz - pos.z) * k
            pos.y += (ty + 0.47 * sheep.scale * this.lineScale - pos.y) * k
            const mx = pos.x - ox
            const mz = pos.z - oz
            const moved = Math.hypot(mx, mz)
            sheep.speed = moved / Math.max(0.001, delta)
            if(moved > 0.004)
            {
                const target = Math.atan2(- mz, mx)
                let diff = target - sheep.yaw
                diff = Math.atan2(Math.sin(diff), Math.cos(diff))
                sheep.yaw += diff * Math.min(1, delta * 10)
            }
            sheep.root.rotation.y = sheep.yaw
            this.animate(sheep, delta, elapsed, i, dancing)
        }

        // Sheep in the air or being re-herded still animate
        for(const sheep of this.flying)
        {
            sheep.speed = 0
            this.animate(sheep, delta, elapsed, 0, false)
        }
    }

    updateStar(delta, elapsed, car, started)
    {
        const star = this.star
        star.root.visible = started
        if(star.joined)
            return

        const toCar = Math.hypot(star.pos.x - car.x, star.pos.z - car.z)
        star.root.rotation.y = Math.atan2(- (car.z - star.pos.z), car.x - star.pos.x)

        const look = star.look
        const breathe = Math.sin(elapsed * 2) * 0.02
        star.inner.scale.set(1 + breathe * 0.5, 1 - breathe, 1 + breathe * 0.5)
        look.head.rotation.x = Math.sin(elapsed * 0.7) * 0.2
        look.sparkle.rotation.y = elapsed * 1.5
        look.sparkle.position.y = 1.0 + Math.sin(elapsed * 2.4) * 0.08
        star.blink -= delta
        look.eyes.scale.y = star.blink < 0 ? 0.12 : 1
        if(star.blink < - 0.12)
            star.blink = 1.5 + Math.random() * 3

        star.label.visible = started && toCar < 24 && !star.saying
        star.label.position.set(star.pos.x, star.pos.y + 2.1 + Math.sin(elapsed * 1.5) * 0.06, star.pos.z)
        star.label.quaternion.copy(this.game.view.camera.quaternion)

        if(started && toCar < 4)
        {
            if(star.near === 0)
                this.play('star')
            star.near += delta
            if(this.parade.length >= 5)
            {
                star.joined = true
                star.label.visible = false
                this.say(star, '♥', true, 1.4, 2)
                this.burst(star.pos, '#8d5bff', 7)
                this.vibrate([ 15, 30, 15 ])
                this.notify('👑 she walks with you now. <strong>your reach grew.</strong>', 'star', 3.6)
            }
            else if(star.near > 1)
                this.hint('star', 'she only joins <strong>a parade of five.</strong>')
        }
        else
            star.near = 0
    }

    updateAlgorithm(delta, elapsed, car, started)
    {
        const algo = this.algo
        if(!algo.active)
            return

        // Knockback
        algo.x += algo.vx * delta
        algo.z += algo.vz * delta
        algo.vx *= Math.max(0, 1 - delta * 3)
        algo.vz *= Math.max(0, 1 - delta * 3)

        let speed = 0
        if(algo.stun > 0)
        {
            algo.stun -= delta
            algo.inner.rotation.y += delta * 9
            algo.inner.rotation.z = Math.sin(elapsed * 14) * 0.12
        }
        else
        {
            algo.inner.rotation.y *= 0.85
            algo.inner.rotation.z = 0
            algo.chew = Math.max(0, algo.chew - delta)

            // It goes for the tail. Ghosts don't count
            let target = null
            for(let i = this.parade.length - 1; i >= 0; i--)
                if(this.parade[i].id !== 'ghost')
                {
                    target = this.parade[i]
                    break
                }

            const tx = target ? target.pos.x : car.x
            const tz = target ? target.pos.z : car.z
            const dx = tx - algo.x
            const dz = tz - algo.z
            const d = Math.max(0.001, Math.hypot(dx, dz))

            if(d > (target ? 0 : 6) && algo.chew <= 0)
            {
                speed = target ? 2.7 : 1.6
                algo.x += dx / d * speed * delta
                algo.z += dz / d * speed * delta
                const yaw = Math.atan2(- dz, dx)
                let diff = yaw - algo.yaw
                diff = Math.atan2(Math.sin(diff), Math.cos(diff))
                algo.yaw += diff * Math.min(1, delta * 5)
            }

            // A cactus in the line stings it
            for(const sheep of this.parade)
                if(sheep.id === 'cactus' && Math.hypot(sheep.pos.x - algo.x, sheep.pos.z - algo.z) < 2.8)
                {
                    this.stun(algo, 4, sheep.pos)
                    this.say(sheep, '🌵', true, 1)
                    break
                }

            if(target && algo.stun <= 0 && algo.chew <= 0 && d < 2.3 && !this.launching)
            {
                algo.chew = 2.4
                this.reherd(target)
            }

            if(started && elapsed - this.lastBubble > 3.5 && Math.hypot(car.x - algo.x, car.z - algo.z) < 18)
            {
                this.lastBubble = elapsed
                this.say(algo, BUZZWORDS[Math.floor(Math.random() * BUZZWORDS.length)], false, 1.8, 3.2)
            }
        }

        const y = this.ground(algo.x, algo.z)
        if(y !== null)
            algo.y += (y - algo.y) * Math.min(1, delta * 8)
        const hop = speed > 0 ? Math.abs(Math.sin(elapsed * 6)) * 0.25 : 0
        algo.root.position.set(algo.x, algo.y + 0.47 * 2.3 + hop, algo.z)
        algo.root.rotation.y = algo.yaw
        algo.root.visible = started
    }

    updateStage(delta, elapsed, car, started)
    {
        const stage = this.stage
        const toStage = Math.hypot(car.x - stage.x, car.z - stage.z)
        const reveal = this.game.reveal
        const revealCenter = reveal.position2Uniform?.value
        const revealed = !revealCenter || reveal.distance.value > Math.hypot(stage.x - revealCenter.x, stage.z - revealCenter.y) + stage.radius
        stage.group.visible = started && revealed

        stage.heat = Math.max(0, stage.heat - delta * 0.5)
        const ready = this.parade.length > 0 ? 1 : 0
        const beat = 2 + ready * 3 + stage.heat * 8
        stage.ringA.rotation.z += delta * 0.4
        stage.ringB.rotation.z -= delta * 0.7
        const pulse = 1 + Math.sin(elapsed * beat) * 0.03
        stage.ringB.scale.set(3.7 * pulse, 3.7 * pulse, 1.2)
        stage.floor.material.opacity = 0.1 + ready * 0.08 + stage.heat * 0.3
        stage.pillars.forEach((pillar, i) =>
        {
            const h = 0.6 + (Math.sin(elapsed * beat + i * 0.9) * 0.5 + 0.5) * (1.5 + ready * 2 + stage.heat * 6)
            pillar.scale.y += (h - pillar.scale.y) * Math.min(1, delta * 8)
        })

        stage.sign.visible = started && revealed && toStage < 30
        stage.sign.position.set(stage.x, stage.y + 4 + Math.sin(elapsed * 1.5) * 0.08, stage.z)
        stage.sign.quaternion.copy(this.game.view.camera.quaternion)

        if(started && !this.launching && this.parade.length > 0 && toStage < stage.radius - 0.6)
            this.launch()
    }

    updateBubbles()
    {
        const cameraQuaternion = this.game.view.camera.quaternion
        for(const bubble of this.bubbles)
        {
            if(!bubble.busy)
                continue
            const p = bubble.target.pos ?? bubble.target.position
            bubble.mesh.position.set(p.x, p.y + bubble.height, p.z)
            bubble.mesh.quaternion.copy(cameraQuaternion)
            const g = Math.max(0.001, bubble.grow)
            bubble.mesh.scale.set(bubble.size * bubble.aspect * g, bubble.size * g, 1)
        }
        for(const burst of this.bursts)
            if(burst.mesh.visible && !burst.flat)
                burst.mesh.quaternion.copy(cameraQuaternion)
    }

    update()
    {
        const vehicle = this.game.physicalVehicle
        if(!vehicle)
            return

        const delta = Math.min(0.05, this.game.ticker.deltaScaled)
        const elapsed = this.game.ticker.elapsed
        const car = vehicle.position
        const walkSpeed = vehicle.xzSpeed ?? vehicle.speed ?? 0
        const started = this.game.reveal.step >= 1

        // Hide the car, keep its body
        const visualVehicle = this.game.world.visualVehicle
        if(visualVehicle?.parts?.chassis)
            visualVehicle.parts.chassis.visible = false

        this.updateShepherd(delta, elapsed, vehicle, walkSpeed)

        if(!this.ready)
        {
            if(++this.ticks > 20 && this.game.physics?.world && this.game.RAPIER)
                this.ready = this.setup()
            return
        }

        this.updateGrey(delta, elapsed, car, started)
        this.updateParade(delta, elapsed, car, walkSpeed)
        this.updateStar(delta, elapsed, car, started)
        this.updateAlgorithm(delta, elapsed, car, started)
        this.updateStage(delta, elapsed, car, started)
        this.updateBubbles()

        if(started)
            this.hint('start', 'walk into <strong>the grey herd.</strong>')

        this.shepherd.reach.visible = started
        this.chip.classList.toggle('is-on', started)
        this.shoutButton.classList.toggle('is-on', started)
    }
}
