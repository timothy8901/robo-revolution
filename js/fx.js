// ============ particles, lightning, shards, rings, flashes, shake ============
import * as THREE from 'three';
import { FX_LAYER, comicMat } from './toon.js';
import { ComicFX } from './comicfx.js';

const MAX_P = 4096;
const TMP = new THREE.Vector3();
const TMP2 = new THREE.Vector3();
const CTMP = new THREE.Color();

function softCircleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// complementary neon for dual-color blasts
export function neonComplement(color) {
  CTMP.set(color);
  const hsl = {};
  CTMP.getHSL(hsl);
  CTMP.setHSL((hsl.h + 0.46) % 1, 1.0, 0.62);
  return CTMP.getHex();
}

const BOLT_SLOTS = 14;
const BOLTS_PER = 7;
const SEGS = 8;

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.trauma = 0;
    this.time = 0;
    this.pending = [];
    this.onImpact = null; // set by main: big-hit screen flash

    // ---- particle pool ----
    this.pos = new Float32Array(MAX_P * 3);
    this.vel = new Float32Array(MAX_P * 3);
    this.col = new Float32Array(MAX_P * 3);
    this.size = new Float32Array(MAX_P);
    this.alpha = new Float32Array(MAX_P);
    this.life = new Float32Array(MAX_P);
    this.maxLife = new Float32Array(MAX_P);
    this.grav = new Float32Array(MAX_P);
    this.drag = new Float32Array(MAX_P);
    this.head = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softCircleTexture() } },
      vertexShader: `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (340.0 / max(0.1, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex; varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vColor * 2.6, tex.a * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 50;
    scene.add(this.points);

    // ---- electric bolt pool ----
    this.bolts = [];
    for (let i = 0; i < BOLT_SLOTS; i++) {
      const bg = new THREE.BufferGeometry();
      const arr = new Float32Array(BOLTS_PER * SEGS * 2 * 3);
      bg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const bm = new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const mesh = new THREE.LineSegments(bg, bm);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 52;
      scene.add(mesh);
      this.bolts.push({ mesh, arr, t: 1, dur: 1, paths: [], c1: new THREE.Color(), c2: new THREE.Color() });
    }

    // ---- glowing debris shards ----
    const SHARDS = 48;
    this.shardCount = SHARDS;
    const shardGeo = new THREE.DodecahedronGeometry(0.12, 0);
    const shardMat = comicMat({ color: 0xffffff, hatch: 1, hatchFreq: 9, grime: 0.4, grimeFreq: 5, spec: 0.4 });
    this.shards = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shards.frustumCulled = false;
    this.shards.castShadow = true;
    this.shards.userData.inkId = 132;
    this.shardData = [];
    for (let i = 0; i < SHARDS; i++) {
      this.shardData.push({ life: 0, maxLife: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), av: new THREE.Vector3() });
      this.shards.setColorAt(i, new THREE.Color(0));
    }
    this.shardDummy = new THREE.Object3D();
    scene.add(this.shards);

    // ---- comic layer: inked puffs, star bursts, sound words, damage numbers, scorch ----
    this.comic = new ComicFX(scene);

    // ---- ring pool ----
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.92, 1.0, 56);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      m.visible = false;
      m.renderOrder = 49;
      m.layers.set(FX_LAYER);
      scene.add(m);
      this.rings.push({ mesh: m, t: 1, dur: 1, r0: 1, r1: 2 });
    }

    // ---- light pool ----
    this.lights = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 18, 1.8);
      l.visible = false;
      scene.add(l);
      this.lights.push({ light: l, t: 1, dur: 1, peak: 0 });
    }
  }

  schedule(t, fn) { this.pending.push({ t, fn }); }

  // ---- particles ----
  spawn(px, py, pz, vx, vy, vz, r, g, b, size, life, grav = 0, drag = 0) {
    const i = this.head; this.head = (this.head + 1) % MAX_P;
    const i3 = i * 3;
    this.pos[i3] = px; this.pos[i3 + 1] = py; this.pos[i3 + 2] = pz;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b;
    this.size[i] = size;
    this.life[i] = life; this.maxLife[i] = life;
    this.alpha[i] = 1;
    this.grav[i] = grav; this.drag[i] = drag;
  }

  burst(p, color, { count = 18, speed = 7, life = 0.55, size = 0.34, gravity = -4, up = 2, spread = 1, drag = 2, hueJitter = 0 } = {}) {
    const base = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      let c = base;
      if (hueJitter > 0) {
        c = CTMP.copy(base).offsetHSL((Math.random() - 0.5) * hueJitter, 0.1, Math.random() * 0.15);
      }
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.35) * Math.PI * spread;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.spawn(
        p.x, p.y, p.z,
        Math.cos(a) * Math.cos(el) * s, Math.sin(el) * s + up, Math.sin(a) * Math.cos(el) * s,
        c.r, c.g, c.b,
        size * (0.6 + Math.random() * 0.9),
        life * (0.6 + Math.random() * 0.8),
        gravity, drag
      );
    }
  }

  trail(p, color, size = 0.3, life = 0.22) {
    CTMP.set(color).offsetHSL((Math.random() - 0.5) * 0.05, 0, Math.random() * 0.12);
    this.spawn(
      p.x + (Math.random() - 0.5) * 0.06, p.y + (Math.random() - 0.5) * 0.06, p.z + (Math.random() - 0.5) * 0.06,
      0, 0, 0, CTMP.r, CTMP.g, CTMP.b, size, life, 0, 0
    );
  }

  jet(p, dir, color, scale = 1) {
    CTMP.set(color);
    this.spawn(
      p.x, p.y, p.z,
      -dir.x * 3 + (Math.random() - 0.5) * 1.4, -dir.y * 3 - 1.2, -dir.z * 3 + (Math.random() - 0.5) * 1.4,
      CTMP.r, CTMP.g, CTMP.b, 0.26 * scale, 0.28, 0, 1.5
    );
  }

  sparks(p, color, n = 8) {
    this.burst(p, color, { count: n, speed: 9, life: 0.3, size: 0.18, gravity: -14, up: 2.5, drag: 1, hueJitter: 0.1 });
  }

  // ---- electric bolts ----
  spawnBolts(p, colors, { count = 5, radius = 2.6, dur = 0.26, up = 0.3 } = {}) {
    const slot = this.bolts.find((b) => b.t >= b.dur) || this.bolts[0];
    slot.t = 0; slot.dur = dur;
    slot.c1.set(colors[0] ?? 0xffffff);
    slot.c2.set(colors[1] ?? 0x41e8ff);
    slot.paths.length = 0;
    const n = Math.min(BOLTS_PER, count);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.5 + up * 0.5) * Math.PI * 0.7;
      const r = radius * (0.55 + Math.random() * 0.7);
      slot.paths.push({
        ax: p.x, ay: p.y, az: p.z,
        bx: p.x + Math.cos(a) * Math.cos(el) * r,
        by: Math.max(0.1, p.y + Math.sin(el) * r),
        bz: p.z + Math.sin(a) * Math.cos(el) * r,
      });
    }
    slot.mesh.visible = true;
    this._jitterBolts(slot);
  }

  _jitterBolts(slot) {
    const arr = slot.arr;
    let w = 0;
    for (const path of slot.paths) {
      const dx = path.bx - path.ax, dy = path.by - path.ay, dz = path.bz - path.az;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const amp = len * 0.16;
      let px = path.ax, py = path.ay, pz = path.az;
      for (let s = 1; s <= SEGS; s++) {
        const k = s / SEGS;
        const env = Math.sin(k * Math.PI) * amp;
        let nx = path.ax + dx * k + (Math.random() - 0.5) * 2 * env;
        let ny = path.ay + dy * k + (Math.random() - 0.5) * 2 * env;
        let nz = path.az + dz * k + (Math.random() - 0.5) * 2 * env;
        if (s === SEGS) { nx = path.bx; ny = path.by; nz = path.bz; }
        arr[w++] = px; arr[w++] = py; arr[w++] = pz;
        arr[w++] = nx; arr[w++] = ny; arr[w++] = nz;
        px = nx; py = ny; pz = nz;
      }
    }
    slot.mesh.geometry.setDrawRange(0, (w / 3));
    slot.mesh.geometry.attributes.position.needsUpdate = true;
  }

  // ---- shards ----
  spawnShards(p, colors, { count = 12, speed = 9 } = {}) {
    let spawned = 0;
    for (let i = 0; i < this.shardCount && spawned < count; i++) {
      const s = this.shardData[i];
      if (s.life > 0) continue;
      spawned++;
      s.life = s.maxLife = 0.65 + Math.random() * 0.5;
      s.pos.copy(p);
      const a = Math.random() * Math.PI * 2;
      const el = Math.random() * Math.PI * 0.5 - 0.1;
      const sp = speed * (0.5 + Math.random());
      s.vel.set(Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp + 3, Math.sin(a) * Math.cos(el) * sp);
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.av.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
      this.shards.setColorAt(i, CTMP.set(colors[i % colors.length]));
    }
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }

  // ---- rings ----
  ring(p, color, { r0 = 0.4, r1 = 4, dur = 0.45, flat = true, opacity = 0.9 } = {}) {
    const slot = this.rings.find((r) => r.t >= r.dur) || this.rings[0];
    slot.t = 0; slot.dur = dur; slot.r0 = r0; slot.r1 = r1; slot.op = opacity;
    const m = slot.mesh;
    m.visible = true;
    m.position.copy(p);
    if (flat) { m.rotation.set(-Math.PI / 2, 0, 0); m.position.y = Math.max(0.06, p.y * 0.2); }
    else m.rotation.set(0, Math.random() * Math.PI, Math.random() * 0.6 - 0.3);
    m.material.color.set(color);
  }

  // ---- light flash ----
  flash(p, color, intensity = 60, dur = 0.32, dist = 16) {
    const slot = this.lights.find((l) => l.t >= l.dur) || this.lights[0];
    // tuned for the sunlit toon world: a flash should warm nearby surfaces, not white them out
    intensity *= 0.12;
    slot.t = 0; slot.dur = dur; slot.peak = intensity;
    const l = slot.light;
    l.visible = true;
    l.position.copy(p); l.position.y = Math.max(0.6, p.y);
    l.color.set(color);
    l.distance = dist;
    l.intensity = intensity;
  }

  setCamera(cam) { this.comic.setCamera(cam); }
  damageNumber(p, value, opts) { this.comic.number(p, value, opts); }
  word(p, kind, color) { this.comic.word(p, kind, color); }
  // kicked-up deck dust (landings, dashes, touchdowns)
  dust(p, size = 1) {
    this.comic.smoke({ x: p.x, y: 0.15, z: p.z }, { radius: 0.5 * size, count: Math.round(3 + 2 * size), dark: 0.78, rise: 0.3, spread: 2.4, life: 0.55 });
  }

  // ---- THE explosion: comic fireball, inked smoke, flash star, debris, sound word, scorch ----
  explosion(p, color, { radius = 3, big = 1, color2 = null, word = true, kind = null } = {}) {
    const C = this.comic;
    const pos = p.clone ? p.clone() : new THREE.Vector3(p.x, p.y, p.z);
    const cAlt = color2 ?? neonComplement(color);

    // flash frame: a big pale star with a smaller coloured one popping inside it
    C.star(pos, 0xfff1c0, { size: radius * (0.34 + big * 0.1), dur: 0.13 });
    C.star(pos, color, { size: radius * 0.24, dur: 0.1, delay: 0.025 });
    // fireball, then rolling smoke
    C.fireball(pos, { radius: radius * 0.4 * (0.85 + big * 0.2), count: Math.round(9 + 6 * big), tint: color });
    this.schedule(0.09, () => C.smoke(pos, { radius: radius * 0.48, count: Math.round(6 + 5 * big), dark: 0.34 }));
    // debris chunks, sparks, embers
    this.spawnShards(pos, [0x2e2724, 0x51463d, 0x8a7a68, color], { count: 6 + 5 * big, speed: 8 * big });
    this.burst(pos, 0xffd27a, { count: 14 * big, speed: 13, life: 0.38, size: 0.18, up: 3, gravity: -18, drag: 1 });
    this.burst(pos, color, { count: 10 * big, speed: 6, life: 0.7, size: 0.26, up: 3, gravity: -5, hueJitter: 0.05 });
    this.ring(pos, 0xfff1c8, { r0: 0.3, r1: radius * 1.5, dur: 0.42, opacity: 0.5 });
    this.flash(pos, 0xffb24a, 90 * big, 0.34, 9 + radius * 3);
    this.spawnBolts(pos, [cAlt, 0xffffff], { count: 2, radius: radius * 0.75, dur: 0.16 });
    if (word) C.word(new THREE.Vector3(pos.x, pos.y + radius * 0.55 + 0.7, pos.z), kind || (big >= 1.2 ? 'big' : 'mid'), color);
    if (pos.y < 1.8 && Math.abs(pos.x) < 13 && Math.abs(pos.z) < 13) C.scorch(pos, radius * 0.65);

    this.shake(0.36 * big);
    if (big >= 1.5 && this.onImpact) this.onImpact(big);
  }

  muzzle(p, color) {
    this.comic.star(p, 0xfff3c0, { size: 0.42, dur: 0.07 });
    this.burst(p, color, { count: 5, speed: 3, life: 0.14, size: 0.26, gravity: 0, up: 0.4, drag: 4 });
    this.flash(p, color, 14, 0.09, 6);
  }

  hitSpark(p, color) {
    this.comic.star(p, 0xffffff, { size: 0.6, dur: 0.09 });
    this.comic.star(p, color, { size: 0.36, dur: 0.07, delay: 0.02 });
    this.sparks(p, 0xffe08a, 10);
    this.flash(p, color, 22, 0.12, 7);
  }

  // ---- camera shake ----
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  applyShake(camera, dt) {
    if (this.trauma <= 0) return;
    const t = this.time * 31;
    const s = this.trauma * this.trauma;
    camera.position.x += (Math.sin(t * 1.3) + Math.sin(t * 2.7) * 0.5) * 0.16 * s;
    camera.position.y += (Math.sin(t * 1.7 + 4) + Math.sin(t * 3.1) * 0.5) * 0.13 * s;
    camera.rotation.z += Math.sin(t * 2.3 + 2) * 0.012 * s;
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
  }

  update(dt) {
    this.time += dt;
    this.comic.update(dt);

    // scheduled sub-stages
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const ev = this.pending[i];
      ev.t -= dt;
      if (ev.t <= 0) { this.pending.splice(i, 1); ev.fn(); }
    }

    // particles
    for (let i = 0; i < MAX_P; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const i3 = i * 3;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      const dragF = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dragF; this.vel[i3 + 1] *= dragF; this.vel[i3 + 2] *= dragF;
      this.vel[i3 + 1] += this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.04) { this.pos[i3 + 1] = 0.04; this.vel[i3 + 1] *= -0.3; }
      this.alpha[i] = Math.min(1, this.life[i] / (this.maxLife[i] * 0.55));
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;

    // bolts: re-jitter every frame for live electricity
    for (const b of this.bolts) {
      if (b.t >= b.dur) { b.mesh.visible = false; continue; }
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      this._jitterBolts(b);
      const flick = Math.random();
      b.mesh.material.color.copy(flick > 0.5 ? b.c1 : b.c2);
      b.mesh.material.opacity = (1 - k) * (0.55 + 0.45 * flick);
      b.mesh.visible = true;
    }

    // shards
    let shardDirty = false;
    for (let i = 0; i < this.shardCount; i++) {
      const s = this.shardData[i];
      if (s.life <= 0) continue;
      shardDirty = true;
      s.life -= dt;
      s.vel.y -= 16 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < 0.08) { s.pos.y = 0.08; s.vel.y *= -0.45; s.vel.x *= 0.7; s.vel.z *= 0.7; }
      s.rot.x += s.av.x * dt; s.rot.y += s.av.y * dt; s.rot.z += s.av.z * dt;
      const sc = s.life <= 0 ? 0 : Math.min(1, s.life / (s.maxLife * 0.4));
      this.shardDummy.position.copy(s.pos);
      this.shardDummy.rotation.copy(s.rot);
      this.shardDummy.scale.setScalar(Math.max(0.001, sc));
      this.shardDummy.updateMatrix();
      this.shards.setMatrixAt(i, this.shardDummy.matrix);
    }
    if (shardDirty) this.shards.instanceMatrix.needsUpdate = true;

    // rings
    for (const r of this.rings) {
      if (r.t >= r.dur) { r.mesh.visible = false; continue; }
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - Math.pow(1 - k, 3);
      const rad = r.r0 + (r.r1 - r.r0) * e;
      r.mesh.scale.set(rad, rad, rad);
      r.mesh.material.opacity = (r.op ?? 0.9) * (1 - k);
      r.mesh.visible = true;
    }

    // lights
    for (const l of this.lights) {
      if (l.t >= l.dur) { l.light.visible = false; l.light.intensity = 0; continue; }
      l.t += dt;
      const k = Math.min(1, l.t / l.dur);
      l.light.intensity = l.peak * (1 - k) * (1 - k);
    }
  }

  clearTransient() {
    this.life.fill(0); this.alpha.fill(0);
    this.pending.length = 0;
    for (const r of this.rings) { r.t = r.dur; r.mesh.visible = false; }
    for (const l of this.lights) { l.t = l.dur; l.light.visible = false; l.light.intensity = 0; }
    for (const b of this.bolts) { b.t = b.dur; b.mesh.visible = false; }
    for (const s of this.shardData) s.life = 0;
    this.comic.clear();
    this.trauma = 0;
  }
}
