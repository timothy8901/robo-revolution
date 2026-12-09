// ============ comic VFX: inked fire & smoke puffs, star bursts, sound words, damage numbers, scorch ============
// Fireballs and smoke are instanced toon spheres on the INK layer, so the screen-space ink pass
// outlines each cluster like a cartoon cloud. Words and numbers are canvas sprites drawn with a
// heavy stroke; they are never inked (sprites are skipped by the prepass).
import * as THREE from 'three';
import { comicMat, toFxLayer, rng } from './toon.js';

const FONT = '"Impact","Haettenschweiler","Futura Condensed ExtraBold","Avenir Next Condensed","Roboto Condensed","Arial Narrow","DejaVu Sans Condensed","Liberation Sans Narrow","Arial Black",sans-serif';
const INK = '#130b08';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
const _v = new THREE.Vector3(), _e = new THREE.Euler();

const WORDS = {
  big: ['KA-BOOM!', 'KRAKOOM!', 'BOOM!'],
  mid: ['BLAM!', 'WHAM!', 'POW!', 'BOOM!'],
  zap: ['ZZAP!', 'BZZT!', 'FZZT!'],
  hit: ['KRAK!', 'THUNK!', 'WHAM!'],
  ko: ['K.O.!'],
};

function starGeometry(points, inner, R) {
  const sh = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + (R() - 0.5) * 0.12;
    const r = i % 2 ? inner * (0.8 + R() * 0.35) : 0.78 + R() * 0.4;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? sh.lineTo(x, y) : sh.moveTo(x, y);
  }
  sh.closePath();
  return new THREE.ShapeGeometry(sh);
}

function comicText(g, text, w, h, size, fill1, fill2, skew = -0.18) {
  g.clearRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.transform(1, 0, skew, 1, 0, 0);
  let s = size;
  g.font = `900 ${s}px ${FONT}`;
  while (g.measureText(text).width > w * 0.84 && s > 18) { s -= 4; g.font = `900 ${s}px ${FONT}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // offset ink shadow, outline, gradient fill, then a thin highlight
  g.fillStyle = INK; g.strokeStyle = INK;
  g.lineWidth = s * 0.3; g.strokeText(text, s * 0.07, s * 0.09); g.fillText(text, s * 0.07, s * 0.09);
  g.lineWidth = s * 0.24; g.strokeText(text, 0, 0);
  const grd = g.createLinearGradient(0, -s * 0.45, 0, s * 0.45);
  grd.addColorStop(0, fill1); grd.addColorStop(1, fill2);
  g.fillStyle = grd; g.fillText(text, 0, 0);
  g.lineWidth = Math.max(1.5, s * 0.025); g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.strokeText(text, -s * 0.015, -s * 0.03);
  g.restore();
}

function newPuff() { return { life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), s0: 0.2, s1: 1, rot: new THREE.Quaternion(), tint: new THREE.Color(), dead: true }; }

export class ComicFX {
  constructor(scene) {
    this.scene = scene;
    this.camera = null;
    this.R = rng(2024);
    const R = this.R;

    // ---- fire + smoke puffs (inked) ----
    this.PU = 140;
    const geo = new THREE.IcosahedronGeometry(1, 1);
    this.fireMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.PU);
    this.smokeMesh = new THREE.InstancedMesh(geo, comicMat({ color: 0xffffff, hatch: 1, hatchFreq: 2.6, grime: 0, rim: 0.06 }), this.PU);
    _m.makeScale(0, 0, 0);
    for (const [im, id] of [[this.fireMesh, 130], [this.smokeMesh, 131]]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.userData.inkId = id;
      for (let i = 0; i < this.PU; i++) { im.setMatrixAt(i, _m); im.setColorAt(i, _c.setRGB(1, 1, 1)); }
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
    }
    this.smokeMesh.castShadow = true;
    this.fires = Array.from({ length: this.PU }, newPuff);
    this.smokes = Array.from({ length: this.PU }, newPuff);
    this.fireHead = 0; this.smokeHead = 0;

    // ---- star bursts (inked flash frames) ----
    const starGeos = [starGeometry(9, 0.42, R), starGeometry(12, 0.5, R), starGeometry(7, 0.36, R), starGeometry(14, 0.55, R)];
    this.stars = [];
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(starGeos[i % starGeos.length], new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      mesh.visible = false;
      mesh.userData.inkId = 133;
      mesh.renderOrder = 60;
      scene.add(mesh);
      this.stars.push({ mesh, t: 1, dur: 1, size: 1, delay: 0, spin: 0 });
    }

    // ---- sound words + damage numbers (sprites) ----
    const mkSprite = (w, h) => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      spr.visible = false;
      spr.renderOrder = 998;
      toFxLayer(spr);
      scene.add(spr);
      return { spr, canvas, g: canvas.getContext('2d'), tex, t: 1, dur: 1, vel: new THREE.Vector3(), base: 1 };
    };
    this.words = Array.from({ length: 7 }, () => mkSprite(512, 256));
    this.nums = Array.from({ length: 18 }, () => mkSprite(256, 128));
    this.wordHead = 0; this.numHead = 0;

    // ---- scorch decals on the deck ----
    const scorchTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      g.translate(128, 128);
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        const n = 16;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2, r = (70 + R() * 50) * (1 - k * 0.28);
          i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fillStyle = `rgba(28,18,12,${0.35 + k * 0.25})`; g.fill();
      }
      g.strokeStyle = 'rgba(20,12,8,0.7)'; g.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const a = R() * Math.PI * 2, r0 = 30 + R() * 40, r1 = r0 + 30 + R() * 50;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.scorches = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: scorchTex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2,
      }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      toFxLayer(m);
      scene.add(m);
      this.scorches.push({ m, life: 0, max: 10 });
    }
    this.scorchHead = 0;
  }

  setCamera(cam) { this.camera = cam; }

  // ---------- spawners ----------
  fireball(p, { radius = 1, count = 10, tint = 0xff8a3d } = {}) {
    const R = this.R;
    const tc = new THREE.Color(tint);
    for (let i = 0; i < count; i++) {
      const f = this.fires[this.fireHead]; this.fireHead = (this.fireHead + 1) % this.PU;
      f.dead = false;
      f.max = f.life = 0.32 + R() * 0.28;
      f.pos.set(p.x + (R() - 0.5) * radius * 0.8, p.y + (R() - 0.3) * radius * 0.6, p.z + (R() - 0.5) * radius * 0.8);
      _v.set(R() - 0.5, R() * 0.8 + 0.2, R() - 0.5).normalize().multiplyScalar(radius * (2.5 + R() * 3));
      f.vel.copy(_v);
      f.s0 = radius * (0.2 + R() * 0.2);
      f.s1 = radius * (0.55 + R() * 0.55);
      f.rot.setFromEuler(_e.set(R() * 6, R() * 6, R() * 6));
      f.tint.copy(tc);
    }
  }

  smoke(p, { radius = 1, count = 8, dark = 0.3, rise = 1, spread = 1, life = 1 } = {}) {
    const R = this.R;
    for (let i = 0; i < count; i++) {
      const f = this.smokes[this.smokeHead]; this.smokeHead = (this.smokeHead + 1) % this.PU;
      f.dead = false;
      f.max = f.life = (0.9 + R() * 0.8) * life;
      f.pos.set(p.x + (R() - 0.5) * radius, p.y + R() * radius * 0.5, p.z + (R() - 0.5) * radius);
      f.vel.set((R() - 0.5) * 1.6 * spread, (1.0 + R() * 1.6) * rise, (R() - 0.5) * 1.6 * spread);
      f.s0 = radius * (0.25 + R() * 0.2);
      f.s1 = radius * (0.6 + R() * 0.6);
      f.rot.setFromEuler(_e.set(R() * 6, R() * 6, R() * 6));
      f.tint.setRGB(dark + R() * 0.08, dark * 0.9 + R() * 0.06, dark * 0.85 + R() * 0.05);
    }
  }

  star(p, color, { size = 1, dur = 0.12, delay = 0 } = {}) {
    const st = this.stars.find((s) => s.t >= s.dur + s.delay) || this.stars[0];
    st.t = 0; st.dur = dur; st.size = size; st.delay = delay; st.spin = (this.R() - 0.5) * 2;
    st.mesh.position.copy(p);
    st.mesh.material.color.set(color);
    st.mesh.visible = false;
  }

  word(p, kind = 'mid', color = 0xffb43c) {
    const list = WORDS[kind] || WORDS.mid;
    const text = list[(this.R() * list.length) | 0];
    const w = this.words[this.wordHead]; this.wordHead = (this.wordHead + 1) % this.words.length;
    const c = new THREE.Color(color);
    const hsl = {}; c.getHSL(hsl);
    const top = new THREE.Color().setHSL(hsl.h, 1, 0.72).getStyle();
    const bot = new THREE.Color().setHSL((hsl.h + 0.96) % 1, 1, 0.5).getStyle();
    comicText(w.g, text, 512, 256, 150, kind === 'zap' ? '#e9fbff' : '#fff6b8', kind === 'zap' ? top : bot);
    w.tex.needsUpdate = true;
    w.t = 0; w.dur = 0.95; w.base = kind === 'big' ? 3.4 : 2.6;
    w.spr.position.copy(p);
    w.spr.material.rotation = (this.R() - 0.5) * 0.5;
    w.vel.set((this.R() - 0.5) * 0.6, 0.9, 0);
    w.spr.visible = true;
  }

  number(p, value, { big = false, down = false } = {}) {
    const n = this.nums[this.numHead]; this.numHead = (this.numHead + 1) % this.nums.length;
    const v = Math.max(1, Math.round(value));
    const fill = down ? ['#ffe9a8', '#ff5a2e'] : big ? ['#fff1a0', '#ffad2e'] : ['#ffffff', '#cfe8ff'];
    comicText(n.g, String(v), 256, 128, 96, fill[0], fill[1], -0.12);
    n.tex.needsUpdate = true;
    n.t = 0; n.dur = 0.95;
    n.base = 0.75 + Math.min(1, v / 140) * 0.65;
    n.spr.position.set(p.x + (this.R() - 0.5) * 0.5, p.y + 0.35, p.z + (this.R() - 0.5) * 0.5);
    n.vel.set((this.R() - 0.5) * 2.2, 3.2 + this.R() * 1.2, (this.R() - 0.5) * 2.2);
    n.spr.material.rotation = (this.R() - 0.5) * 0.25;
    n.spr.visible = true;
  }

  scorch(p, radius = 1.5) {
    const s = this.scorches[this.scorchHead]; this.scorchHead = (this.scorchHead + 1) % this.scorches.length;
    s.life = s.max;
    s.m.position.set(p.x, 0.02, p.z);
    s.m.rotation.z = this.R() * Math.PI * 2;
    s.m.scale.setScalar(radius * 2.2);
    s.m.material.opacity = 0.85;
    s.m.visible = true;
  }

  // ---------- update ----------
  update(dt) {
    // fire puffs: white-hot -> tinted yellow -> orange -> dark red, swell then collapse
    let dirtyF = false, dirtyS = false;
    for (let i = 0; i < this.PU; i++) {
      const f = this.fires[i];
      if (f.dead) continue;
      dirtyF = true;
      f.life -= dt;
      if (f.life <= 0) { f.dead = true; _m.makeScale(0, 0, 0); this.fireMesh.setMatrixAt(i, _m); continue; }
      const k = 1 - f.life / f.max;
      f.vel.multiplyScalar(Math.max(0, 1 - 5.5 * dt));
      f.vel.y += 2.0 * dt;
      f.pos.addScaledVector(f.vel, dt);
      const grow = 1 - Math.pow(1 - Math.min(1, k / 0.35), 3);
      let s = f.s0 + (f.s1 - f.s0) * grow;
      if (k > 0.55) s *= Math.max(0, 1 - (k - 0.55) / 0.45);
      _s.setScalar(Math.max(0.0001, s));
      _m.compose(f.pos, f.rot, _s);
      this.fireMesh.setMatrixAt(i, _m);
      // colour ramp (HDR so the cores bloom a touch)
      if (k < 0.18) _c.setRGB(1.7, 1.55, 1.15);
      else if (k < 0.45) _c.setRGB(1.55, 1.02, 0.28).lerp(_c2.copy(f.tint).multiplyScalar(1.4), 0.25);
      else if (k < 0.75) _c.setRGB(1.2, 0.45, 0.09);
      else _c.setRGB(0.5, 0.1, 0.04);
      this.fireMesh.setColorAt(i, _c);
    }
    for (let i = 0; i < this.PU; i++) {
      const f = this.smokes[i];
      if (f.dead) continue;
      dirtyS = true;
      f.life -= dt;
      if (f.life <= 0) { f.dead = true; _m.makeScale(0, 0, 0); this.smokeMesh.setMatrixAt(i, _m); continue; }
      const k = 1 - f.life / f.max;
      f.vel.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
      f.vel.y += 0.6 * dt;
      f.pos.addScaledVector(f.vel, dt);
      let s = f.s0 + (f.s1 - f.s0) * (1 - Math.pow(1 - k, 2));
      if (k > 0.78) s *= Math.max(0, 1 - (k - 0.78) / 0.22);
      _s.setScalar(Math.max(0.0001, s));
      _m.compose(f.pos, f.rot, _s);
      this.smokeMesh.setMatrixAt(i, _m);
      const d = 1 - k * 0.35;
      this.smokeMesh.setColorAt(i, _c.setRGB(f.tint.r * d, f.tint.g * d, f.tint.b * d));
    }
    if (dirtyF) { this.fireMesh.instanceMatrix.needsUpdate = true; this.fireMesh.instanceColor.needsUpdate = true; }
    if (dirtyS) { this.smokeMesh.instanceMatrix.needsUpdate = true; this.smokeMesh.instanceColor.needsUpdate = true; }

    // star bursts: pop, hold, collapse (scale, not opacity, so the ink outline goes with it)
    for (const st of this.stars) {
      if (st.t >= st.dur + st.delay) { st.mesh.visible = false; continue; }
      st.t += dt;
      const tt = st.t - st.delay;
      if (tt < 0) { st.mesh.visible = false; continue; }
      const k = tt / st.dur;
      let s = k < 0.3 ? 0.4 + 0.75 * (k / 0.3) : 1.15 - 0.15 * Math.min(1, (k - 0.3) / 0.2);
      if (k > 0.65) s *= Math.max(0, 1 - (k - 0.65) / 0.35);
      st.mesh.scale.setScalar(Math.max(0.001, s * st.size));
      if (this.camera) {
        st.mesh.quaternion.copy(this.camera.quaternion);
        st.mesh.rotateZ(st.spin + k * st.spin * 0.6);
      }
      st.mesh.visible = k < 1;
    }

    // words
    for (const w of this.words) {
      if (!w.spr.visible) continue;
      w.t += dt;
      const k = w.t / w.dur;
      if (k >= 1) { w.spr.visible = false; continue; }
      let s = k < 0.12 ? 0.3 + 0.95 * (k / 0.12) : 1.25 - 0.25 * Math.min(1, (k - 0.12) / 0.1);
      if (k > 0.78) s *= Math.max(0, 1 - (k - 0.78) / 0.22);
      w.spr.scale.set(w.base * 2 * s, w.base * s, 1);
      w.spr.position.addScaledVector(w.vel, dt);
      w.spr.material.opacity = k > 0.85 ? (1 - k) / 0.15 : 1;
    }
    // damage numbers arc up and fall
    for (const n of this.nums) {
      if (!n.spr.visible) continue;
      n.t += dt;
      const k = n.t / n.dur;
      if (k >= 1) { n.spr.visible = false; continue; }
      n.vel.y -= 7.5 * dt;
      n.spr.position.addScaledVector(n.vel, dt);
      const s = k < 0.1 ? 0.4 + 1.0 * (k / 0.1) : 1.4 - 0.4 * Math.min(1, (k - 0.1) / 0.12);
      n.spr.scale.set(n.base * 2 * s, n.base * s, 1);
      n.spr.material.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
    // scorch fade
    for (const sc of this.scorches) {
      if (!sc.m.visible) continue;
      sc.life -= dt;
      if (sc.life <= 0) { sc.m.visible = false; continue; }
      sc.m.material.opacity = 0.85 * Math.min(1, sc.life / 3);
    }
  }

  clear() {
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.PU; i++) {
      this.fires[i].dead = true; this.smokes[i].dead = true;
      this.fireMesh.setMatrixAt(i, _m); this.smokeMesh.setMatrixAt(i, _m);
    }
    this.fireMesh.instanceMatrix.needsUpdate = true; this.smokeMesh.instanceMatrix.needsUpdate = true;
    for (const st of this.stars) { st.t = st.dur + st.delay; st.mesh.visible = false; }
    for (const w of this.words) w.spr.visible = false;
    for (const n of this.nums) n.spr.visible = false;
    for (const sc of this.scorches) sc.m.visible = false;
  }
}
