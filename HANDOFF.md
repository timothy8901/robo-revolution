# Robo Revolution: Handoff Package

**Date:** 2026-12-09 · **From:** Tim · **Status:** Playable; live on Floot and GitHub Pages; source on GitHub

---

## 1. What it is

A browser 3D mech arena battler: a fan-made tribute to *Custom Robo: Battle Revolution*. All code and art are original, and it is not affiliated with Nintendo or NOISE. It's built in plain JavaScript on three.js r170, with no framework and no install step.

**Game loop:** title → garage (build your robo) → launch intro → 1v1 arena battle → result/rematch.

**Content**
| Slot | Options |
|---|---|
| Bodies | STRIKER-X (balanced), AERO FANG (lightning), TITAN GUARD (fortress) |
| Guns | V-BLASTER (3-round burst), WIDE SPLITTER (5-way spread), ION LANCE (charged piercer), NEEDLE STORM (homing swarm) |
| Bombs | IMPACT BOMB (arc), GIGA CRUSH (slow nuke), FLASH PITCHER (fast flat throw) |
| Pods | SEEKER POD (homing drone), TWIN WASP (dual drones), SENTRY EYE (hover turret) |
| Legs | ROCKET (speed+), FEATHER (air+), ANCHOR (stability+) |
| AI | ROOKIE, ACE, LEGEND |

**Knockdowns:** hits fill a 100-point "down gauge"; when it fills, the robo is knocked down. TITAN resists knockdowns.

**Controls:** WASD move · Space jump/air-dash · Shift dash · H or left mouse = gun · J or right mouse = bomb · K (or E) = pod · P pause · M mute. Arrow keys also move.

**Look (current):** a Borderlands-style comic cel-shaded art pass from 2026-12-06. It has ink outlines, cross-hatched shadows, a sun-baked desert arena ("Dustbowl Holosseum"), inked fireball/smoke effects, BOOM!/K.O.! lettering and comic UI. The previous look was neon/anime ("Edgerunners" style).

---

## 2. Where everything lives

| Thing | Location | State |
|---|---|---|
| Git repo | https://github.com/timothy8901/robo-revolution (`main`) | **Current comic version** (pushed 2026-12-09) |
| GitHub Pages | https://timothy8901.github.io/robo-revolution/ | Live, **current comic version** |
| Floot arcade (Pixel Pigeon) | https://pixel-pigeon-arcade.floot.app/play/robo-revolution | Live, **current comic version** (published 2026-12-06) |
| 3D mech models | `assets/models/{striker,aerial,titan}.glb` (2.7 MB total) | In the repo |
| Model source | Thrixel project "Robo Revolution" (Tim's account) | Regenerating needs Tim's access |
| Demo media | `demo/` (trailer + demo mp4, screenshots) | Git-ignored, local only |

Access you'd need from Tim: the GitHub repo (collaborator), the Floot project (to republish the arcade build) and Thrixel (only if you want new models).

---

## 3. Run it locally

It's ES modules, so it has to be served over HTTP; opening it as `file://` won't work.

```bash
python3 tools/devserver.py 8133
```
Then open http://localhost:8133.

- Use `tools/devserver.py`, **not** `python3 -m http.server`. The stock server has a listen backlog of 5, and the game fires ~30 module requests at once, so modules fail at random. The dev server is threaded and sends `no-store`, so you never get stale files.
- `?quick`: skip straight to a battle.
- `?debug`: FPS counter.
- `window.__game` is a debug API: `step(seconds)` advances the game synchronously, which is useful because browsers pause `requestAnimationFrame` in background tabs. It also exposes `set`, `state`, `launch`, `hurtEnemy` and `pos`.

three.js is vendored in `vendor/` (no CDN, works offline). The repo has no `package.json`.

---

## 4. Code map

| File | Lines | What it does |
|---|---|---|
| `js/main.js` | 594 | Boot, renderer, post-processing chain, state machine, main loop, debug API |
| `js/robo.js` | 664 | Robo build (from GLB or procedural fallback), movement, procedural animation, damage/knockdown |
| `js/arena.js` | 807 | Desert arena: sky, sun, mesas, deck, crates/barriers (colliders), fence, props |
| `js/weapons.js` | 426 | Guns, bombs, pods, projectiles |
| `js/fx.js` | 458 | Explosions, sparks, debris, screen shake. Uses `comicfx.js` |
| `js/comicfx.js` | 341 | Inked fireballs/smoke, starbursts, BOOM!/K.O.! words, damage numbers, scorch marks |
| `js/toon.js` | 173 | `comicMat()`: three-band toon shading + hatching, grime, glints (shader injection) |
| `js/ink.js` | 159 | Ink-line pass: normal/ID/depth prepass + edge detection |
| `js/post.js` | 67 | Comic colour grade: split tone, paper grain, action lines, impact flash |
| `js/mechs.js` | 213 | Loads the GLBs, splits them into limbs by node name, sets joint pivots |
| `js/config.js` | 159 | **All balance data**: parts, stats, AI difficulty, colour palettes |
| `js/ai.js` | 105 | Enemy AI |
| `js/hud.js`, `js/garage.js`, `js/input.js`, `js/audio.js` | ~440 | HUD, garage UI, input, synthesized WebAudio SFX |
| `css/style.css`, `index.html` | 459 | Comic UI and page shell (stage + controls legend + footer banner) |

**Render pipeline:** ink prepass → scene render → ink edges → bloom (low) → output → comic grade.

**Rendering rule of thumb:** anything on `FX_LAYER` (1) is drawn but skipped by the ink pass. Effects, sky and glows go there so they don't get outlined. Each object's outline identity comes from `userData.inkId`.

---

## 5. Tools and builds

| Command | Purpose |
|---|---|
| `node tools/build.mjs check` | Bundle in memory, report errors and size |
| `node tools/build.mjs pack` | Build `dist/robo-revolution.html`: **one self-contained file** (~4.5 MB, models inlined as base64). Used for the Floot arcade |
| `node tools/optimize-glb.mjs` | Strip and optimize raw Thrixel GLBs and bake material roles from `tools/mech-materials.json` (Node built-ins only) |

`build.mjs` needs **esbuild**. It looks in `ESBUILD_PATH`, then `./node_modules`, then a path on Tim's machine. On a new machine, run `npm i -D esbuild` or set `ESBUILD_PATH`.

---

## 6. Deploying

**GitHub Pages:** commit and push to `main`. Pages serves the repo root, with a `.nojekyll` file. `dist/` is git-ignored, since Pages doesn't need it.

**Floot arcade (Pixel Pigeon):**
1. Run `node tools/build.mjs pack`.
2. Upload `dist/robo-revolution.html` to the Floot project's storage as a `.html.txt` file.
3. Point the `robo-revolution` entry in `helpers/games.tsx` at the new file URL.
4. Typecheck, create a checkpoint, then publish.
5. Confirm the new `x-floot-release` header on the live site.

Watch out for two things in Floot's hosted test browser:
- It renders WebGL in software and restarts if you step many heavy frames.
- It has no Mac fonts, which is why the CSS uses a long cross-platform font stack.

---

## 7. Verified vs not verified

**Verified (2026-12-06)**
- Full game loop plays end to end: title, garage, battle, explosions, KO, result.
- Frame cost is ~2.8 ms per frame at 2240×1260 on Tim's Mac, with an adaptive resolution drop if FPS falls below 42.
- The packed single file runs standalone with zero external requests, and boots inside the Floot arcade player.

**Not tested**
- Gamepad support (there is none yet).
- Mobile/touch.
- Safari/Firefox, beyond Tim's Chrome-based testing.
- Low-end GPUs.

---

## 8. Open items

| # | Item | State |
|---|---|---|
| 1 | Mech animation is procedural (no rig or animation clips) | Known limitation |
| 2 | Only one arena | Known limitation |
| 3 | Rapid hits can stack damage numbers on top of each other | Minor, cosmetic |
| 4 | Controller mapping, more customization, more fight animations | Ideas, not started (user deferred these behind visuals) |

---

## 9. Gotchas learned the hard way

- three.js turns spaces in GLB node names into underscores. `mechs.js` normalizes names before keyword matching; keep that if you swap models.
- `Color.lerp()` given a `Vector3` produces NaN, which bloom blows up into a full-screen white blob. Use a `Color` for lerps.
- In the packer, `String.replace` must use **replacer functions**, because minified code contains `$&`, which a string replacement would expand.
- Effects that shouldn't be outlined must go on `FX_LAYER`, or they get inked.
