// ============ ROBO REVOLUTION — orchestration ============
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeGradePass } from './post.js';
import { InkPrepass, makeInkPass } from './ink.js';
import { COMIC, FX_LAYER } from './toon.js';
import { preloadMechs } from './mechs.js';

import { PALETTES, BODIES, DIFFICULTY, DEFAULT_LOADOUT, ENEMY_NAMES, randomEnemyLoadout } from './config.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { FX } from './fx.js';
import { buildArena, SUN_DIR } from './arena.js';
import { Robo } from './robo.js';
import { Weapons } from './weapons.js';
import { AI } from './ai.js';
import { HUD } from './hud.js';
import { Garage } from './garage.js';

// ---------- error surface ----------
const banner = document.getElementById('banner');
function showError(msg) {
  banner.classList.remove('hidden');
  banner.textContent += msg + '\n';
}
window.addEventListener('error', (e) => showError(`[error] ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => showError(`[promise] ${e.reason}`));

// ---------- renderer ----------
// The renderer is sized to the game stage, not the window: in the arcade iframe the stage
// is shorter than the page so a controls strip fits underneath.
const canvas = document.getElementById('gl');
const stageEl = document.getElementById('stage') || document.body;
function viewSize() {
  const r = stageEl.getBoundingClientRect();
  return { w: Math.max(2, Math.round(r.width)), h: Math.max(2, Math.round(r.height)) };
}
let VS = viewSize();
let pixelRatio = Math.min(window.devicePixelRatio, 1.75);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(VS.w, VS.h);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, VS.w / VS.h, 0.1, 600);
camera.position.set(0, 4, 16);
camera.layers.enable(FX_LAYER);

// pipeline: ink prepass (normals + ids + depth) -> colour (MSAA HDR) -> ink lines -> light bloom
//           -> neutral tone map -> comic grade
const rt = new THREE.WebGLRenderTarget(VS.w * pixelRatio, VS.h * pixelRatio, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const inkPre = new InkPrepass(scene, camera, VS.w * pixelRatio, VS.h * pixelRatio);
composer.addPass(inkPre);
composer.addPass(new RenderPass(scene, camera));
const inkPass = makeInkPass(inkPre, camera);
composer.addPass(inkPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(VS.w, VS.h), 0.32, 0.35, 0.93);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = makeGradePass();
composer.addPass(grade);

function syncPostSizes() {
  const bw = VS.w * pixelRatio, bh = VS.h * pixelRatio;
  inkPass.uniforms.uTexel.value.set(1 / bw, 1 / bh);
  inkPass.uniforms.uThick.value = Math.max(1, bh / 1080) * 1.05;
  grade.uniforms.uAspect.value = VS.w / VS.h;
}
syncPostSizes();

function onResize() {
  VS = viewSize();
  camera.aspect = VS.w / VS.h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(VS.w, VS.h);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(VS.w, VS.h);
  syncPostSizes();
  if (G.state === 'garage') applyGarageViewOffset();
}
window.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(() => onResize()).observe(stageEl);

// ---------- game context ----------
const params = new URLSearchParams(location.search);
const G = {
  scene, camera, renderer, composer, canvas,
  audio, input,
  fx: null, hud: null, weapons: null, arena: null, mirror: null,
  player: null, enemy: null, ai: null,
  loadout: { ...DEFAULT_LOADOUT },
  difficulty: 'ace',
  state: 'boot',
  paused: false,
  hitT: 0, hitScale: 0.06,
  slowT: 0, slowScale: 0.24,
  glitchV: 0, flashV: 0,
  hitStop(dur, scale = 0.06) { this.hitT = dur; this.hitScale = scale; },
  slowMo(dur, scale = 0.24) { this.slowT = dur; this.slowScale = scale; },
  glitch(v) { this.glitchV = Math.max(this.glitchV, v); },
  impactFlash(v) { this.flashV = Math.max(this.flashV, v); },
  setState: null,
};

const saved = Garage.load();
if (saved) { G.loadout = { ...DEFAULT_LOADOUT, ...saved.loadout }; G.difficulty = saved.difficulty; }

G.fx = new FX(scene);
G.fx.onImpact = () => G.impactFlash(0.45);
G.fx.setCamera(camera);
G.arena = buildArena(G);
G.weapons = new Weapons(G);
G.hud = new HUD();
input.init(canvas);

const SPAWN = { px: 0, pz: 7.5, ex: 0, ez: -7.5 };

// ---------- robos ----------
function makePlayer() {
  if (G.player) G.player.dispose();
  G.player = new Robo(G, { ...G.loadout }, { palette: PALETTES.player, name: BODIES[G.loadout.body].name, isPlayer: true });
  G.player.reset(SPAWN.px, SPAWN.pz, Math.PI);
}
function makeEnemy(reroll = true) {
  const lo = reroll || !G.enemyLoadout ? randomEnemyLoadout() : G.enemyLoadout;
  G.enemyLoadout = lo;
  if (G.enemy) G.enemy.dispose();
  G.enemy = new Robo(G, { ...lo }, { palette: PALETTES.enemy, name: ENEMY_NAMES[Math.floor(Math.random() * ENEMY_NAMES.length)], isPlayer: false });
  G.enemy.reset(SPAWN.ex, SPAWN.ez, 0);
}

// ---------- camera helpers ----------
const VEC = new THREE.Vector3();
const VEC2 = new THREE.Vector3();
let camFov = 56;

function camYaw() {
  camera.getWorldDirection(VEC);
  return Math.atan2(VEC.x, VEC.z);
}

function battleCamera(dt, snap = false) {
  const p = G.player, e = G.enemy;
  VEC.copy(p.pos).sub(e.pos); VEC.y = 0;
  const dist = VEC.length();
  if (dist < 0.1) VEC.set(0, 0, 1); else VEC.normalize();
  const closeBoost = Math.max(0, Math.min(1.6, (7 - dist) * 0.3));
  VEC2.copy(p.pos).addScaledVector(VEC, 6.6 + closeBoost);
  VEC2.y = p.pos.y * 0.45 + 3.4;
  // keep the camera inside the arena; rise to look over a cornered fight
  const LIM = 12.0;
  const cx = Math.max(-LIM, Math.min(LIM, VEC2.x));
  const cz = Math.max(-LIM, Math.min(LIM, VEC2.z));
  const clampDist = Math.hypot(VEC2.x - cx, VEC2.z - cz);
  VEC2.x = cx; VEC2.z = cz;
  VEC2.y += Math.min(2.6, clampDist * 0.6);
  if (snap) camera.position.copy(VEC2);
  else camera.position.lerp(VEC2, 1 - Math.exp(-5.5 * dt));
  if (camera.position.y < 0.9) camera.position.y = 0.9;
  VEC2.copy(p.pos).lerp(e.pos, 0.3); VEC2.y += 1.2;
  // cornered fight: keep the player firmly in frame
  if (clampDist > 0.4) {
    VEC.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
    VEC2.lerp(VEC, Math.min(0.75, clampDist * 0.22));
  }
  camera.lookAt(VEC2);
  const targetFov = 56 + (p.dashT > 0 ? 6 : 0) + (G.slowT > 0 ? -6 : 0);
  camFov += (targetFov - camFov) * Math.min(1, 8 * dt);
  if (Math.abs(camFov - camera.fov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }
}

function applyGarageViewOffset() {
  const w = VS.w, h = VS.h;
  camera.setViewOffset(w, h, Math.min(w * 0.16, 240), 0, w, h);
}

// ---------- states ----------
const states = {};
let stateData = {};

function setState(name) {
  const prev = states[G.state];
  if (prev && prev.exit) prev.exit();
  G.state = name;
  stateData = {};
  const st = states[name];
  if (st && st.enter) st.enter();
}
G.setState = setState;

// ----- TITLE -----
states.title = {
  enter() {
    G.paused = false;
    G.weapons.clear();
    G.fx.clearTransient();
    G.hud.showPanel('title');
    G.hud.clearAnnounce();
    G.hud.letterbox(false);
    if (!G.player) makePlayer(); else G.player.reset(SPAWN.px, SPAWN.pz, Math.PI);
    if (!G.enemy) makeEnemy(); else G.enemy.reset(SPAWN.ex, SPAWN.ez, 0);
    G.player.ghost = true;
    G.enemy.ghost = true;
    audio.playMusic('title');
    input.onAny(() => {
      audio.ensure();
      audio.playMusic('title');
      audio.ui();
      setState('garage');
    });
    stateData.t = 0;
  },
  update(dt, raw) {
    stateData.t += raw;
    const t = stateData.t;
    const a = t * 0.12;
    camera.position.set(Math.sin(a) * 14.5, 4.6 + Math.sin(t * 0.33) * 1.2, Math.cos(a) * 14.5);
    camera.lookAt(0, 1.6, 0);
    G.player.update(raw, null, G.enemy);
    G.enemy.update(raw, null, G.player);
  },
  exit() { input.onAny(null); input.anyCallback = null; },
};

// ----- GARAGE -----
states.garage = {
  enter() {
    G.paused = false;
    G.hud.showPanel('garage');
    garage.open();
    applyGarageViewOffset();
    G.player.reset(SPAWN.px, SPAWN.pz, Math.PI);
    G.player.ghost = true;
    G.enemy.ghost = true;
    stateData.t = 0;
  },
  update(dt, raw) {
    stateData.t += raw;
    const t = stateData.t;
    const p = G.player.pos;
    const a = Math.PI + Math.sin(t * 0.21) * 0.55;
    camera.position.set(p.x + Math.sin(a) * 4.6, 2.2 + Math.sin(t * 0.4) * 0.25, p.z + Math.cos(a) * 4.6);
    camera.lookAt(p.x, 1.25, p.z);
    G.player.group.rotation.y = Math.PI + t * 0.45;
    G.player.update(raw, null, G.enemy);
    G.enemy.update(raw, null, G.player);
    if (input.hit('Escape')) setState('title');
    if (input.hit('Enter')) { audio.go(); launchBattle(); }
  },
  exit() { camera.clearViewOffset(); },
};

// ----- INTRO -----
states.intro = {
  enter() {
    G.paused = false;
    G.weapons.clear();
    G.fx.clearTransient();
    G.hud.showPanel('hud');
    G.hud.letterbox(true);
    G.hud.setLoadoutLabels(G.loadout);
    G.hud.setNames(G.player.name, G.enemy.name);
    G.hud.ghostLv = 1; G.hud.ghostRv = 1;

    // difficulty scaling on enemy hp
    const e = G.enemy;
    if (e.baseMax == null) e.baseMax = e.maxHp;
    e.maxHp = e.baseMax * DIFFICULTY[G.difficulty].hpMul;

    G.player.reset(SPAWN.px, SPAWN.pz, Math.PI);
    G.enemy.reset(SPAWN.ex, SPAWN.ez, 0);
    G.player.ghost = true;
    G.enemy.ghost = true;
    G.player.group.position.y = 18;
    G.enemy.group.position.y = 18;
    G.ai = new AI(G.enemy, G.player, G.difficulty);
    stateData.t = 0;
    stateData.landed = { p: false, e: false };
    stateData.cued = {};
    audio.launch();
  },
  update(dt, raw) {
    stateData.t += raw;
    const t = stateData.t;
    const cue = (key, at, fn) => { if (t >= at && !stateData.cued[key]) { stateData.cued[key] = true; fn(); } };

    // flights
    const fly = (robo, x, z, t0, t1, landKey) => {
      const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      const e = 1 - Math.pow(1 - k, 3);
      robo.group.position.set(x, 18 * (1 - e), z);
      robo.group.rotation.y = robo.yaw + (1 - e) * 7;
      if (k > 0 && k < 1) {
        robo.chestPos(VEC);
        G.fx.trail(VEC, robo.palette.glow, 0.5, 0.3);
        robo.updateJets(raw, true);
      }
      if (k >= 1 && !stateData.landed[landKey]) {
        stateData.landed[landKey] = true;
        G.fx.ring(robo.pos, robo.palette.glow, { r0: 0.3, r1: 2.6, dur: 0.5 });
        G.fx.dust(robo.pos, 1.8);
        G.fx.comic.star(VEC.set(robo.pos.x, 0.6, robo.pos.z), 0xfff1c0, { size: 1.1, dur: 0.12 });
        G.fx.shake(0.3);
        audio.land();
        robo.updateJets(raw, false);
      }
    };
    fly(G.player, SPAWN.px, SPAWN.pz, 0.15, 0.75, 'p');
    fly(G.enemy, SPAWN.ex, SPAWN.ez, 0.55, 1.15, 'e');

    // camera sweep into battle position
    const ck = Math.min(1, t / 2.3);
    const ce = 1 - Math.pow(1 - ck, 2);
    const ang = Math.PI * 0.75 - ce * Math.PI * 0.75;
    const r = 17 - ce * 9.5;
    camera.position.set(Math.sin(ang) * r, 10.5 - ce * 7.4, Math.cos(ang) * r + ce * G.player.pos.z * 0.9);
    VEC.set(0, 1.4, 0).lerp(VEC2.copy(G.player.pos).lerp(G.enemy.pos, 0.34).setY(1.8), ce);
    camera.lookAt(VEC);

    cue('ready', 1.55, () => { G.hud.announce('READY…', '', 650); audio.ready(); });
    cue('go', 2.35, () => {
      G.hud.announce('BATTLE START!!', '', 850);
      audio.go();
      audio.playMusic('battle');
      G.hud.letterbox(false);
    });
    if (t >= 2.5) {
      G.player.ghost = false;
      G.enemy.ghost = false;
      setState('battle');
    }
  },
};

// ----- BATTLE -----
states.battle = {
  enter() {
    stateData.time = 0;
    stateData.lastHp = G.player.hp;
    stateData.over = false;
    stateData.overT = 0;
    battleCamera(0.016, true);
  },
  update(dt, raw) {
    if (G.paused) {
      if (input.hit('KeyP', 'Escape')) togglePause(false);
      return;
    }
    if (input.hit('KeyP', 'Escape') && !stateData.over) { togglePause(true); return; }

    stateData.time += dt;

    if (!stateData.over) {
      const cmd = input.command(camYaw());
      G.player.update(dt, cmd, G.enemy);
      const aiCmd = G.ai.update(dt, G);
      G.enemy.update(dt, aiCmd, G.player);
      separate(G.player, G.enemy);
    } else {
      // corpse physics
      G.player.update(dt, NULL_CMD, G.enemy);
      G.enemy.update(dt, NULL_CMD, G.player);
    }

    G.weapons.update(dt);

    // player damage feedback
    if (G.player.hp < stateData.lastHp) {
      G.hud.damageFlash();
      if (stateData.lastHp - G.player.hp > 70) G.glitch(0.3); // heavy hits tear the feed
    }
    stateData.lastHp = G.player.hp;

    battleCamera(raw);
    G.hud.update(G, raw);

    // end check
    if (!stateData.over && (!G.player.alive || !G.enemy.alive)) {
      stateData.over = true;
      stateData.win = !G.enemy.alive;
      const loser = stateData.win ? G.enemy : G.player;
      loser.chestPos(VEC);
      G.fx.explosion(VEC.clone(), 0xff8a3d, { radius: 3.6, big: 1.6, word: false });
      G.fx.word(VEC.clone().setY(VEC.y + 2.6), 'ko', 0xff5a2e);
      audio.explosion(1.4);
      G.hitStop(0.18, 0.04);
      G.slowMo(1.6, 0.22);
      G.glitch(1.0);
      G.impactFlash(0.75);
      G.hud.announce('BATTLE SET!', stateData.win ? '' : 'warn', 1400);
      audio.stopMusic();
    }
    if (stateData.over) {
      stateData.overT += raw;
      // sparks off the loser as they lie there
      const loser = stateData.win ? G.enemy : G.player;
      if (Math.random() < 0.12) {
        loser.chestPos(VEC);
        G.fx.sparks(VEC, 0xffd34b, 5);
      }
      if (stateData.overT > 2.1) {
        finishBattle(stateData.win, stateData.time);
      }
    }
  },
};

const NULL_CMD = { move: { x: 0, z: 0 }, jump: false, dash: false, fire: false, bomb: false, pod: false };

function separate(a, b) {
  if (a.ghost || b.ghost) return;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  const d = Math.hypot(dx, dz);
  const min = a.radius + b.radius + 0.05;
  if (d > 0.001 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d, nz = dz / d;
    a.pos.x -= nx * push; a.pos.z -= nz * push;
    b.pos.x += nx * push; b.pos.z += nz * push;
  }
}

function finishBattle(win, time) {
  setState('result');
  stateData.win = win;
  stateData.t = 0;
  const p = G.player, e = G.enemy;
  G.hud.result(win, [
    `TIME  ${time.toFixed(1)}s`,
    `DAMAGE DEALT  ${Math.round(p.stats.dealt)}`,
    `KNOCKDOWNS  ${e.stats.downs}  /  TAKEN ${p.stats.downs}`,
    `OPPONENT  ${e.name} (${DIFFICULTY[G.difficulty].name})`,
  ]);
  if (win) audio.win(); else audio.lose();
}

// ----- RESULT -----
states.result = {
  enter() {
    G.hud.showPanel('result');
    G.hud.showHud(false);
  },
  update(dt, raw) {
    stateData.t = (stateData.t || 0) + raw;
    // slow orbit around the winner
    const winner = stateData.win === false ? G.enemy : G.player;
    const a = stateData.t * 0.35;
    camera.position.set(
      winner.pos.x + Math.sin(a) * 5.2,
      2.4 + Math.sin(stateData.t * 0.5) * 0.4,
      winner.pos.z + Math.cos(a) * 5.2
    );
    camera.lookAt(winner.pos.x, 1.3, winner.pos.z);
    winner.update(raw, NULL_CMD, winner === G.player ? G.enemy : G.player);
    if (input.hit('Escape')) setState('garage');
  },
};

// ---------- pause ----------
function togglePause(v) {
  G.paused = v;
  audio.ui();
  if (v) G.hud.showPanel('pause');
  else G.hud.showPanel('hud');
}

// ---------- garage wiring ----------
const garage = new Garage(G, {
  onChange: () => {
    makePlayer();
    G.player.ghost = true;
  },
  onLaunch: launchBattle,
});

function launchBattle() {
  makeEnemy(true);
  G.enemy.ghost = true;
  setState('intro');
}

document.getElementById('btn-resume').addEventListener('click', () => togglePause(false));
document.getElementById('btn-pause-garage').addEventListener('click', () => { togglePause(false); setState('garage'); });
document.getElementById('btn-pause-title').addEventListener('click', () => { togglePause(false); setState('title'); });
document.getElementById('btn-rematch').addEventListener('click', () => { audio.go(); setState('intro'); });
document.getElementById('btn-result-garage').addEventListener('click', () => { audio.ui(); setState('garage'); });
document.getElementById('btn-result-title').addEventListener('click', () => { audio.ui(); setState('title'); });

// ---------- debug api ----------
window.__game = {
  G,
  state: () => G.state,
  set: setState,
  start: () => { audio.ensure(); setState('garage'); },
  launch: launchBattle,
  skipIntro: () => { if (G.state === 'intro') { G.player.ghost = false; G.enemy.ghost = false; G.player.group.position.y = 0; G.enemy.group.position.y = 0; setState('battle'); } },
  hurtEnemy: (n = 250) => G.enemy.applyDamage({ dmg: n, down: 35, from: G.player.pos, kb: 1 }),
  hurtPlayer: (n = 250) => G.player.applyDamage({ dmg: n, down: 35, from: G.enemy.pos, kb: 1 }),
  pos: () => ({ p: G.player.pos.toArray().map((v) => +v.toFixed(2)), e: G.enemy.pos.toArray().map((v) => +v.toFixed(2)) }),
  fps: () => fpsNow,
  // advance the game synchronously (testing aid for throttled rAF)
  step: (sec = 1, fps = 60) => {
    const n = Math.max(1, Math.round(sec * fps));
    for (let i = 0; i < n; i++) tick(1 / fps);
    return { state: G.state, php: Math.round(G.player?.hp ?? 0), ehp: Math.round(G.enemy?.hp ?? 0) };
  },
};

// ---------- main loop ----------
let last = performance.now();
let fpsAcc = 0, fpsFrames = 0, fpsNow = 0, lowFpsT = 0, mirrorKilled = false;
const showFps = params.has('debug');
if (showFps) document.getElementById('fps').classList.remove('hidden');

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(raw);
}

function tick(raw) {
  let scale = 1;
  if (G.hitT > 0) { G.hitT -= raw; scale *= G.hitScale; }
  else if (G.slowT > 0) { G.slowT -= raw; scale *= G.slowScale; }
  const dt = G.paused ? 0 : raw * scale;

  if (input.hit('KeyM')) audio.toggleMute();

  const st = states[G.state];
  if (st && st.update) st.update(dt, G.paused ? 0 : raw);

  if (!G.paused) {
    G.fx.update(Math.max(dt, raw * 0.25)); // fx keep moving a bit even in hitstop
    G.arena.update(raw * scale);
    G.fx.applyShake(camera, raw);
  }

  // comic grade: action lines (knockdowns/KOs) + impact frame decay
  G.glitchV = Math.max(0, G.glitchV - raw * 1.8);
  G.flashV = Math.max(0, G.flashV - raw * 6.5);
  grade.uniforms.uTime.value += raw;
  grade.uniforms.uPunch.value = Math.min(1, G.glitchV);
  grade.uniforms.uFlash.value = Math.min(0.85, G.flashV);

  // the cel shader's painted glint needs the sun in view space
  camera.updateMatrixWorld();
  COMIC.uSunView.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);

  composer.render();
  input.endFrame();

  // fps + adaptive resolution
  fpsAcc += raw; fpsFrames++;
  if (fpsAcc >= 0.5) {
    fpsNow = Math.round(fpsFrames / fpsAcc);
    fpsAcc = 0; fpsFrames = 0;
    if (showFps) G.hud.setFps(`${fpsNow} fps · ${pixelRatio.toFixed(2)}x`);
    if (fpsNow < 42 && document.visibilityState === 'visible') lowFpsT += 0.5; else lowFpsT = 0;
    if (lowFpsT >= 3 && pixelRatio > 1.0 && !mirrorKilled) {
      lowFpsT = 0;
      pixelRatio = Math.max(1.0, pixelRatio - 0.35);
      if (pixelRatio <= 1.0) mirrorKilled = true;
      onResize();
      console.log('[quality] low fps — render scale', pixelRatio.toFixed(2));
    }
  }
}

// ---------- boot ----------
// mech models load first (from the page bundle when packed, else from assets/models)
(async () => {
  const press = document.getElementById('press-start');
  const pressText = press ? press.innerHTML : '';
  if (press) press.textContent = 'LOADING HANGAR…';
  try { G.mechsLoaded = await preloadMechs(); } catch (e) { console.warn('[boot] mech preload failed', e); }
  if (press) press.innerHTML = pressText;
  makePlayer();
  makeEnemy();
  if (params.has('quick')) setState('intro');
  else setState('title');
  last = performance.now();
  requestAnimationFrame(frame);
  console.log('[robo-revolution] booted', G.mechsLoaded);
})();
