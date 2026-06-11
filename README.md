# ROBO REVOLUTION

A fan-made tribute remake of **Custom Robo: Battle Revolution** (GameCube, 2004) — rebuilt as a
real-time 3D arena battler that runs in your browser. All code and art are original; not
affiliated with Nintendo or NOISE.

### ▶ [**Play it in your browser**](https://timothy8901.github.io/robo-revolution/)

A **Not Tim Games** joint · also try [Elder Story](https://timothy8901.github.io/elder-story-rpg/)

![genre](https://img.shields.io/badge/genre-arena%20battler-blue) ![engine](https://img.shields.io/badge/engine-three.js%20r170-black)

## Run it

The game uses ES modules, so it needs to be served over HTTP (not `file://`):

```bash
cd robo-revolution
python3 -m http.server 8000
# open http://localhost:8000
```

Everything is vendored locally — no internet required, no build step.

Useful URL flags: `?quick` jumps straight into a battle, `?debug` shows an FPS counter.

## How to play

Classic Custom Robo flow: **Garage → assemble your robo → launch into the Holosseum → 1v1.**

| Input | Action |
|---|---|
| `WASD` | Move (camera-relative) |
| `Space` | Jump — press again in the air to **air-dash** (body-dependent, up to 3) |
| `Shift` | Ground dash |
| `LMB` / `J` | Fire gun (auto-aims at the opponent, Custom Robo style) |
| `RMB` / `K` | Throw bomb (arcs to the target's predicted position) |
| `E` / `L` | Deploy pod |
| `Esc` | Pause · `M` mute · `Enter` (garage) launch |

**Down system:** every hit fills the yellow gauge under the HP bar. Fill it and the robo is
slammed into a knockdown — invincible while down and briefly while getting up, just like the
original. Drop the opponent's HP to zero for **BATTLE SET!**

## Customization

- **Bodies (3):** Striker-X (balanced) · Aero Fang (fast, 3 air-dashes, fragile) · Titan Guard (tank)
- **Guns (4):** V-Blaster (burst) · Wide Splitter (5-way) · Ion Lance (charged piercer) · Needle Storm (homing salvo)
- **Bombs (3):** Impact · Giga Crush · Flash Pitcher
- **Pods (3):** Seeker (homing drone) · Twin Wasp (dual drones) · Sentry Eye (hover turret)
- **Legs (3):** Rocket (speed) · Feather (air control) · Anchor (stability/defense)

Three AI difficulties (Rookie / Ace / Legend). Loadout and difficulty persist in `localStorage`.

## Tech notes

- three.js r170 (vendored in `vendor/`), HDR pipeline: MSAA half-float render target →
  `UnrealBloomPass` → ACES filmic tonemap via `OutputPass`
- Real planar floor reflections (`Reflector`) with automatic quality fallback if FPS drops
- ~4k-particle GPU point sprite system, pooled shockwave rings and flash lights
- Procedurally built, fully articulated robo models (no model files), procedural run/air/down animation
- All SFX + music synthesized at runtime with WebAudio — no audio files
- Module layout: `config` (balance data) · `robo` (model+physics) · `weapons` · `ai` · `fx` ·
  `arena` · `hud` · `garage` · `audio` · `main` (state machine)
