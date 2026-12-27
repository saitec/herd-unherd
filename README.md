# Herd Unherd

**Stay in the herd and you go unheard.** The website of Herd Unherd, a creative lab inside ShopOS.

**Hosted version:** https://saitec.github.io/herd-unherd/

![Scrolling through the site: a pale sheep carries a torch through a dark herd](docs/media/walk.gif)

[Watch it at full size](docs/media/walk.mp4)

Herd Unherd works with very few brands: the ones ready to build creative systems for a world after AI. The site says so in four scrolls and about thirty words. A pale sheep carries a torch through a herd with glowing eyes, and scrolling walks him along.

## The walk

| | |
| --- | --- |
| ![](docs/screens/1-gate.jpg) **Gate.** The herd goes one way, he goes the other. | ![](docs/screens/2-few.jpg) **Few.** One other sheep is lit. Touch any of them and it catches fire. |
| ![](docs/screens/3-brief.jpg) **Brief.** The first quarter of the ring. | ![](docs/screens/4-flood.jpg) **Flood.** The herd crowds in behind him. |
| ![](docs/screens/5-cull.jpg) **Cull.** Hardly any are left. | ![](docs/screens/6-make.jpg) **Make.** The ones that made it burn. |
| ![](docs/screens/7-hill.jpg) **Hill.** The moon rises behind him. | ![](docs/screens/8-brief.jpg) **Bring a brief.** The button floods the page and becomes four blanks to fill in. |

On a phone:

<img src="docs/screens/1-gate-phone.jpg" width="24%" alt="Gate on a phone"> <img src="docs/screens/2-few-phone.jpg" width="24%" alt="Few on a phone"> <img src="docs/screens/4-flood-phone.jpg" width="24%" alt="Flood on a phone"> <img src="docs/screens/8-brief-phone.jpg" width="24%" alt="The brief on a phone">

## Run it

The site has no build step. You only need Node 22 to serve it:

```bash
npm run dev
```

Then open http://localhost:8000.

## I want to change

| This | Open |
| --- | --- |
| Any words | `site/index.html` |
| Where briefs are sent | `TO` at the top of `site/js/brief.js`, and the two `hi@shopos.ai` links in `site/index.html` |
| How long a section lasts | `--h` on that section in `site/index.html`, in hundredths of a screen height |
| Where he walks, where the camera sits | `X` and `WIDE` in `site/js/world.js` |
| Night colours | `FOG` in `site/js/world.js` |
| Light, brushwork, fire, sky | `site/js/shaders.js` |
| The sheep, trees and stones | `site/js/models.js`, where every model is made in code |
| The wordmark | `tools/logo.cjs` |

## How it goes live

Push to `main`. The workflow in `.github/workflows/live.yml` checks the page, copies `site/` to the `gh-pages` branch, and compares every live file with the repo.

GitHub Pages has to be on, once: Settings, Pages, Deploy from a branch, `gh-pages`, `/ (root)`.

## What it takes to keep going

- No server, no database, no accounts, no keys. Nothing to renew.
- A brief leaves as an email the visitor sends from their own email app. The site stores nothing, so an unsent brief is never seen.
- three.js is a copy in `site/vendor`, so it never updates by itself and never breaks by itself.
- The herd is a lot of triangles. The page lowers its own sharpness on a device that can't keep up. Try changes to the herd on an ordinary phone.
- Visitors who ask for reduced motion get a still picture that changes as they scroll. Without WebGL the page shows `site/img/poster.jpg` behind the words.
- After a visual change, retake the pictures: `npm install`, then `npm run shots` and `npm run film` (the film needs ffmpeg).

## The game that was here

This repo used to hold a neon sheep game. It's kept whole on the [`neon-game`](https://github.com/saitec/herd-unherd/tree/neon-game) branch.

## More

[CONTRIBUTING.md](CONTRIBUTING.md) is for people changing something. [AGENTS.md](AGENTS.md) is for coding agents. [THIRD-PARTY.md](THIRD-PARTY.md) lists other people's work.
