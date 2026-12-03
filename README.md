<div align="center">

<img src="docs/media/herdunherd-world.png" alt="A shepherd leads a parade of neon sheep toward the stage" width="100%" />

# herd unherd

**The Herdunherd gaming experience.**

If you're part of the herd, you won't stand out.
A creative studio for a post-slop world. The website is a game.

</div>

```
        ╭──────────────────────────────────────────────╮
        │   everyone starts grey.                      │
        │   same face. same tie. same march.           │
        │   touch one and it's unherded.               │
        │   now it's a disco ball. or a cactus.        │
        │                                              │
        │   p.s. one purple sheep never marched.       │
        ╰──────────────────────────────────────────────╯
```

---

## how it plays

```
   grey herd ──(you touch it)──▶ pops into a neon breed ──▶ joins your parade
                                                                  │
        the algorithm 🤖 eats the tail ◀── shout to stun it       │
                                                                  ▼
                              walk onto the stage ──▶ the whole line launches as fireworks ✨
```

- **Walk**: arrows / WASD, or drag on a phone.
- **Unherd**: walk into a grey sheep. The cyan ring on the floor is your reach.
- **Shout**: `H`, or the 📣 button. A shockwave unherds every grey sheep near you and stuns the algorithm.
- **The stage**: lead the parade in. Six or more counts double. Twelve or more counts triple.
- **The purple one** only joins a parade of five. She never gets shipped, and your reach grows.

### the breeds

| | breed | what it does in your parade |
| --- | --- | --- |
| ☁️ | cloud | floats, rains neon |
| 🍮 | jelly | bounces, counts double |
| 🪩 | disco | the line dances, your reach grows |
| 🚀 | rocket | you run faster |
| 🌵 | cactus | stings the algorithm |
| 👻 | ghost | can't be re-herded |
| 🪐 | planet | pulls the grey herd toward you |
| 🍄 | shroom | the whole line grows |
| 🍩 | donut | counts double |
| 🐝 | bee | never lands |
| 🦖 | dino | very old school |
| 💡 | bright idea | rare, counts for five |

It's always night, so the neon reads.

---

## run it

```bash
npm install
npm run dev        # local, hot reload
npm run build      # static site in dist/
```

### ship it as a Claude artifact

The artifact host refuses `.glb` and `.ktx`, and holds at most 512 files. So:

```bash
npm run build
python3 scripts/artifact-pack.py dist   # glb ➜ base64 .glb.txt, drops ktx/wav/eot
```

The loader tries `.glb` first and quietly falls back to `.glb.txt`. Any normal host works with plain `dist/`.

---

## where things live

| file | what it does |
| --- | --- |
| `sources/Game/World/Herd.js` | the whole game: shepherd, instanced grey herd, parade, stage, the algorithm, HUD |
| `sources/Game/World/Sheepmaker.js` | builds every breed from round shapes, merged per material |
| `sources/Game/World/Intro.js` | the loading circle, now with a sheep trotting on its tip |
| `sources/style/glass.styl` | the liquid glass material for every piece of UI |
| `sources/index.html` | copy, controls, the `#liquid-glass` SVG refraction filter |
| `sources/data/projects.js` | the service boards (What, How, Why) |
| `scripts/saitec-letters.mjs` | rebuilds the giant physics letters (`HERDUNHERD`) |
| `scripts/artifact-pack.py` | packs `dist/` for the artifact host |

The car still exists. It's just invisible. The shepherd rides its physics body, so zones, map and camera all keep working.

---

## credits

Built on [Bruno Simon's folio-2025](https://github.com/brunosimon/folio-2025) (MIT), by way of [folio 2026](https://github.com/saitec/folio-2026/tree/main).
three.js (WebGPU + TSL), Rapier, Howler, gsap, Vite. Sheep and glass by Herdunherd.
