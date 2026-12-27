# For coding agents

One scrolling page over one three.js scene. Plain ES modules, no bundler.

## Commands

- `npm run dev` serves `site/` on port 8000.
- `npm run check` opens the page at five sizes and uses it. Run it before every push. Needs `npm install` and `npx playwright install chromium`.
- `npm run shots` retakes `docs/screens` and the share pictures. `npm run film` retakes `docs/media`.

## Where things are

- `site/js/main.js`: scroll position in, `T` out. Section k holds still from 2k to 2k + 1 and travels to the next from 2k + 1 to 2k + 2.
- `site/js/world.js`: everything indexed by `T`. `X`, `WIDE` and `FOG` have one entry per whole number, two per section. Add a section and all three grow by two.
- `site/js/shaders.js`: `hill()` here and in `world.js` must stay the same sum.
- `site/js/brief.js`: the brief that opens from the last button. It doesn't touch the 3D, so it works without WebGL.
- `site/js/models.js`: seeded, so the plain is the same on every load.

## Done means

- `npm run check` passes.
- You looked at desktop and phone pictures of what you changed.
- Pictures and film are retaken if the look changed, and the README is still true.

## Rules

- `site/` holds only what visitors download. Keep paths relative; it is served from `/herd-unherd/`.
- No models or textures from A Goose Tale. Some of them don't allow commercial use.
- The name is Herd Unherd. "Unheard" is the pun, not the name.
- Four sections, very few words, very big. No scrims or shadows behind text. "A ShopOS lab" stays tiny, in the last corner.
- The hero is large and lit in every scene, with empty dark sky for the words. No moon behind text.
- Copy is plain and dry. No em dashes, no slogans in threes.
- No credits for agents in files, commits or pull requests.

## Traps

- `?film` stops the page's own loop so a script can step it with `window.__world.draw(seconds)`. `?probe` exposes the same without stopping it.
- Software WebGL runs at a few frames a second. Step frames; don't wait on the clock.
