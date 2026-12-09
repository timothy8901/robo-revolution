// ============ guns, bombs, pods — pooled projectiles ============
import * as THREE from 'three';
import { GUNS, BOMBS, PODS, ARENA } from './config.js';
import { FX_LAYER } from './toon.js';

const T1 = new THREE.Vector3();
const T2 = new THREE.Vector3();
const T3 = new THREE.Vector3();
const ZAXIS = new THREE.Vector3(0, 0, 1);
const BOMB_GRAV = 22;

function glowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Weapons {
  constructor(G) {
    this.G = G;
    this.pending = [];
    this.glowTex = glowSpriteTexture();

    // ---- shot pool ----
    this.shots = [];
    const shotGeo = new THREE.SphereGeometry(0.1, 10, 8);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
      const mesh = new THREE.Mesh(shotGeo, mat);
      const sprMat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const spr = new THREE.Sprite(sprMat);
      spr.scale.setScalar(0.85);
      mesh.add(spr);
      mesh.visible = false;
      G.scene.add(mesh);
      this.shots.push({ active: false, mesh, vel: new THREE.Vector3(), life: 0, dmg: 0, down: 0, owner: null, target: null, homing: false, turn: 0, color: 0xffffff, size: 1 });
    }

    // ---- bomb pool ----
    this.bombs = [];
    const bombGeo = new THREE.SphereGeometry(0.17, 12, 10);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x222630, emissive: 0xff8a3d, emissiveIntensity: 2.4, metalness: 0.6, roughness: 0.4 });
      const mesh = new THREE.Mesh(bombGeo, mat);
      const sprMat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff8a3d, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const spr = new THREE.Sprite(sprMat);
      spr.scale.setScalar(1.1);
      mesh.add(spr);
      mesh.visible = false;
      G.scene.add(mesh);
      this.bombs.push({ active: false, mesh, vel: new THREE.Vector3(), cfg: null, owner: null, target: null, t: 0 });
    }

    // ---- pod pool ----
    this.pods = [];
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({ color: 0x10141f, emissive: 0x4be8ff, emissiveIntensity: 2.6, metalness: 0.7, roughness: 0.35 })
      );
      body.castShadow = true;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.02, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0x4be8ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
      );
      ring.rotation.x = Math.PI / 2;
      ring.layers.set(FX_LAYER);
      const sprMat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0x4be8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const spr = new THREE.Sprite(sprMat);
      spr.scale.setScalar(1.0);
      grp.add(body, ring, spr);
      grp.visible = false;
      G.scene.add(grp);
      this.pods.push({ active: false, grp, body, ring, cfg: null, owner: null, target: null, phase: 'rise', t: 0, life: 0, shotsLeft: 0, shotT: 0, wobble: Math.random() * 9 });
    }
  }

  schedule(t, fn) { this.pending.push({ t, fn }); }

  // ================= GUN =================
  tryGun(owner, target) {
    if (owner.cd.gun > 0 || !owner.alive) return false;
    const key = owner.loadout.gun;
    const cfg = GUNS[key];
    owner.cd.gun = cfg.cd;
    if (owner.snapAim) owner.snapAim(target);   // raise the arm cannon before the first round

    if (cfg.kind2 === 'spread') {
      owner.recoil = 1;
      this.G.audio.shot(key);
      const half = (cfg.spreadDeg * Math.PI / 180) / 2;
      for (let i = 0; i < cfg.shots; i++) {
        const a = -half + (i / (cfg.shots - 1)) * half * 2;
        this._gunShot(owner, target, cfg, key, a);
      }
    } else if (cfg.kind2 === 'single') {
      // windup charge
      owner.muzzleWorld(T1);
      this.G.fx.burst(T1, cfg.color, { count: 10, speed: -2.5, life: 0.16, size: 0.3, gravity: 0, drag: 0 });
      this.G.fx.flash(T1, cfg.color, 14, 0.18, 5);
      this.schedule(cfg.windup, () => {
        if (!owner.alive) return;
        owner.recoil = 1.4;
        this.G.audio.shot(key);
        this._gunShot(owner, target, cfg, key, 0);
      });
    } else { // burst / salvo
      for (let i = 0; i < cfg.shots; i++) {
        this.schedule(i * cfg.gap, () => {
          if (!owner.alive || owner.state !== 'active') return;
          owner.recoil = 0.8;
          this.G.audio.shot(key);
          const fan = cfg.kind2 === 'salvo' ? (i - (cfg.shots - 1) / 2) * 0.22 : 0;
          this._gunShot(owner, target, cfg, key, fan);
        });
      }
    }
    return true;
  }

  _gunShot(owner, target, cfg, key, angleOff) {
    const from = owner.muzzleWorld(T1).clone();
    const aim = target.chestPos(T2).clone();
    // lead the target a bit (auto-aim assist)
    if (!cfg.homing) {
      const dist = from.distanceTo(aim);
      const t = dist / cfg.speed;
      aim.x += target.vel.x * t * 0.55;
      aim.z += target.vel.z * t * 0.55;
      aim.y += target.vel.y * t * 0.3;
    }
    const dir = aim.sub(from).normalize();
    // horizontal fan + AI aim error
    const err = (owner.aimErr || 0);
    const yawOff = angleOff + (Math.random() - 0.5) * 2 * err;
    const pitchOff = (Math.random() - 0.5) * err;
    rotateY(dir, yawOff);
    dir.y += pitchOff;
    dir.normalize();

    this.G.fx.muzzle(from, cfg.color);
    this._spawnShot({
      from, dir, speed: cfg.speed, life: cfg.life,
      dmg: cfg.dmg * owner.body.gunMod, down: cfg.down,
      owner, target, color: cfg.color, size: cfg.size,
      homing: !!cfg.homing, turn: cfg.turn || 0,
    });
  }

  _spawnShot({ from, dir, speed, life, dmg, down, owner, target, color, size, homing, turn }) {
    const s = this.shots.find((x) => !x.active);
    if (!s) return;
    s.active = true;
    s.mesh.visible = true;
    s.mesh.position.copy(from);
    s.vel.copy(dir).multiplyScalar(speed);
    s.life = life;
    s.dmg = dmg; s.down = down;
    s.owner = owner; s.target = target;
    s.homing = homing; s.turn = turn;
    s.color = color; s.size = size;
    s.mesh.material.color.set(color);
    s.mesh.children[0].material.color.set(color);
    s.mesh.scale.setScalar(size);
  }

  // ================= BOMB =================
  tryBomb(owner, target) {
    if (owner.cd.bomb > 0 || !owner.alive) return false;
    const cfg = BOMBS[owner.loadout.bomb];
    owner.cd.bomb = cfg.cd;
    const b = this.bombs.find((x) => !x.active);
    if (!b) return false;

    owner.muzzleWorld(T1);
    // predict landing point
    const T = cfg.arcT;
    T2.copy(target.pos);
    T2.x += target.vel.x * T * 0.6;
    T2.z += target.vel.z * T * 0.6;
    const H = ARENA.half - 0.5;
    T2.x = Math.max(-H, Math.min(H, T2.x));
    T2.z = Math.max(-H, Math.min(H, T2.z));
    T2.y = 0;

    b.active = true;
    b.mesh.visible = true;
    b.mesh.position.copy(T1);
    b.vel.set(
      (T2.x - T1.x) / T,
      (T2.y - T1.y + 0.5 * BOMB_GRAV * T * T) / T,
      (T2.z - T1.z) / T
    );
    b.cfg = cfg; b.owner = owner; b.target = target; b.t = 0;
    b.mesh.material.emissive.set(cfg.color);
    b.mesh.children[0].material.color.set(cfg.color);
    owner.recoil = 0.7;
    this.G.audio.bombThrow();
    return true;
  }

  // ================= POD =================
  tryPod(owner, target) {
    if (owner.cd.pod > 0 || !owner.alive) return false;
    const cfg = PODS[owner.loadout.pod];
    owner.cd.pod = cfg.cd;
    this.G.audio.podDeploy();
    for (let i = 0; i < cfg.count; i++) {
      this.schedule(i * 0.18, () => {
        if (!owner.alive) return;
        const p = this.pods.find((x) => !x.active);
        if (!p) return;
        p.active = true;
        p.grp.visible = true;
        // spawn over the left shoulder
        const lx = Math.cos(owner.yaw), lz = -Math.sin(owner.yaw);
        p.grp.position.set(
          owner.pos.x + lx * (0.8 + i * 0.5) - Math.sin(owner.yaw) * 0.4,
          owner.pos.y + 1.5,
          owner.pos.z + lz * (0.8 + i * 0.5) - Math.cos(owner.yaw) * 0.4
        );
        p.cfg = cfg; p.owner = owner; p.target = target;
        p.phase = 'rise'; p.t = 0; p.life = cfg.life;
        p.shotsLeft = cfg.shots || 0; p.shotT = 0.4;
        p.body.material.emissive.set(cfg.color);
        p.ring.material.color.set(cfg.color);
        p.grp.children[2].material.color.set(cfg.color);
      });
    }
    return true;
  }

  // ================= EXPLOSION =================
  explodeAt(pos, { dmg, down, radius, color }, owner) {
    const G = this.G;
    G.fx.explosion(pos, color, { radius, big: Math.max(0.7, radius / 3) });
    G.audio.explosion(Math.max(0.7, radius / 3));
    const victim = owner === G.player ? G.enemy : G.player;
    if (victim && victim.vulnerable) {
      victim.chestPos(T3);
      if (T3.distanceTo(pos) < radius + 0.7) {
        const dealt = victim.applyDamage({ dmg, down, from: pos, kb: 2.3 });
        owner.stats.dealt += dealt;
        if (dealt > 0 && victim.grounded) victim.vel.y += 4.5; // pop up
      }
    }
  }

  // ================= UPDATE =================
  update(dt) {
    const G = this.G;
    // pending events
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); }
    }

    const H = ARENA.half;

    // ---- shots ----
    for (const s of this.shots) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { this._killShot(s); continue; }
      if (s.homing && s.target.alive) {
        s.target.chestPos(T1);
        T2.copy(T1).sub(s.mesh.position).normalize();
        const sp = s.vel.length();
        T3.copy(s.vel).normalize().lerp(T2, Math.min(1, s.turn * dt)).normalize();
        s.vel.copy(T3).multiplyScalar(sp);
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      T3.copy(s.vel).normalize();
      s.mesh.quaternion.setFromUnitVectors(ZAXIS, T3);
      s.mesh.scale.set(s.size, s.size, s.size * 2.4);
      const p = s.mesh.position;
      G.fx.trail(p, s.color, 0.26 * s.size, 0.16);

      // hit target robo
      const tgt = s.target;
      if (tgt.vulnerable) {
        tgt.chestPos(T1);
        if (p.distanceTo(T1) < 0.95 * tgt.body.scale) {
          const dealt = tgt.applyDamage({ dmg: s.dmg, down: s.down, from: s.owner.pos, kb: 1 });
          s.owner.stats.dealt += dealt;
          G.fx.hitSpark(p, s.color);
          this._killShot(s);
          continue;
        }
      }
      // blocks
      let hitBlock = false;
      for (const b of ARENA.blocks) {
        if (Math.abs(p.x - b.x) < b.hx + 0.1 && Math.abs(p.z - b.z) < b.hz + 0.1 && p.y < b.h + 0.05) {
          hitBlock = true; break;
        }
      }
      if (hitBlock || p.y < 0.04 || Math.abs(p.x) > H + 0.6 || Math.abs(p.z) > H + 0.6 || p.y > 40) {
        G.fx.sparks(p, s.color, 6);
        this._killShot(s);
      }
    }

    // ---- bombs ----
    for (const b of this.bombs) {
      if (!b.active) continue;
      b.t += dt;
      b.vel.y -= BOMB_GRAV * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 9;
      b.mesh.rotation.z += dt * 7;
      const p = b.mesh.position;
      G.fx.trail(p, b.cfg.color, 0.3, 0.25);

      let boom = p.y <= 0.14;
      // block tops
      if (!boom) for (const bl of ARENA.blocks) {
        if (Math.abs(p.x - bl.x) < bl.hx + 0.15 && Math.abs(p.z - bl.z) < bl.hz + 0.15 && p.y <= bl.h + 0.15) { boom = true; break; }
      }
      // direct hit
      if (!boom && b.target.vulnerable) {
        b.target.chestPos(T1);
        if (p.distanceTo(T1) < 1.0) boom = true;
      }
      if (boom || b.t > 4) {
        b.active = false;
        b.mesh.visible = false;
        this.explodeAt(p.clone(), b.cfg, b.owner);
      }
    }

    // ---- pods ----
    for (const pod of this.pods) {
      if (!pod.active) continue;
      pod.t += dt;
      pod.ring.rotation.z += dt * 4;
      pod.body.rotation.y += dt * 5;
      const p = pod.grp.position;

      if (pod.phase === 'rise') {
        p.y += dt * 2.6;
        if (pod.t > 0.8) { pod.phase = 'act'; pod.t = 0; }
        continue;
      }
      pod.life -= dt;
      if (pod.cfg.type === 'chase') {
        pod.target.chestPos(T1);
        T2.copy(T1).sub(p).normalize();
        const wob = Math.sin(pod.wobble + pod.t * 7) * 0.35;
        T2.y += wob * 0.25;
        rotateY(T2, wob * 0.4);
        p.addScaledVector(T2.multiplyScalar(pod.cfg.speed), dt);
        G.fx.trail(p, pod.cfg.color, 0.3, 0.2);
        const close = pod.target.vulnerable && p.distanceTo(pod.target.chestPos(T1)) < 1.15;
        if (close || pod.life <= 0) {
          pod.active = false; pod.grp.visible = false;
          this.explodeAt(p.clone(), { dmg: pod.cfg.dmg, down: pod.cfg.down, radius: pod.cfg.blast, color: pod.cfg.color }, pod.owner);
        }
      } else { // turret
        p.y += Math.sin(pod.t * 3) * 0.004;
        pod.shotT -= dt;
        if (pod.shotsLeft > 0 && pod.shotT <= 0) {
          pod.shotT = pod.cfg.shotCd;
          pod.shotsLeft--;
          pod.target.chestPos(T1);
          T2.copy(T1).sub(p).normalize();
          this.G.audio.podShot();
          this.G.fx.muzzle(p, pod.cfg.color);
          this._spawnShot({
            from: p, dir: T2, speed: pod.cfg.shotSpeed, life: 1.6,
            dmg: pod.cfg.shotDmg, down: pod.cfg.shotDown,
            owner: pod.owner, target: pod.target, color: pod.cfg.color, size: 0.8,
            homing: false, turn: 0,
          });
        }
        if (pod.life <= 0 || (pod.shotsLeft <= 0 && pod.shotT < -0.4)) {
          pod.active = false; pod.grp.visible = false;
          G.fx.burst(p, pod.cfg.color, { count: 10, speed: 4, life: 0.35, size: 0.3 });
        }
      }
    }
  }

  _killShot(s) { s.active = false; s.mesh.visible = false; }

  // soonest incoming threat for AI dodging — returns time-to-impact or Infinity
  incomingThreat(robo, horizon = 0.6) {
    let soonest = Infinity;
    robo.chestPos(T1);
    for (const s of this.shots) {
      if (!s.active || s.target !== robo) continue;
      const d = T1.distanceTo(s.mesh.position);
      const tti = d / Math.max(1, s.vel.length());
      if (tti < horizon) soonest = Math.min(soonest, tti);
    }
    for (const b of this.bombs) {
      if (!b.active || b.target !== robo) continue;
      const d = T1.distanceTo(b.mesh.position);
      if (d < b.cfg.radius + 2.5 && b.vel.y < 0) soonest = Math.min(soonest, 0.3);
    }
    return soonest;
  }

  clear() {
    this.pending.length = 0;
    for (const s of this.shots) this._killShot(s);
    for (const b of this.bombs) { b.active = false; b.mesh.visible = false; }
    for (const p of this.pods) { p.active = false; p.grp.visible = false; }
  }
}

function rotateY(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = v.x * c + v.z * s;
  v.z = -v.x * s + v.z * c;
  v.x = x;
}
