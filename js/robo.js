// ============ robo: modeled mech (or procedural frame), physics, states ============
import * as THREE from 'three';
import { BODIES, LEGS, DOWN_THRESHOLD } from './config.js';
import { comicMat, setInkId, toFxLayer } from './toon.js';
import { getMech } from './mechs.js';

const GRAV = 32;
const V = new THREE.Vector3();
const V2 = new THREE.Vector3();

function capsule(r, len, mat, cast = true) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
  m.castShadow = cast;
  return m;
}
function box(w, h, d, mat, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = cast;
  return m;
}
function sphere(r, mat, cast = true) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.castShadow = cast;
  return m;
}

export class Robo {
  constructor(G, loadout, { palette, name, isPlayer }) {
    this.G = G;
    this.loadout = loadout;
    this.palette = palette;
    this.name = name;
    this.isPlayer = isPlayer;

    const body = BODIES[loadout.body];
    const legs = LEGS[loadout.legs];
    this.body = body;
    this.legsCfg = legs;
    this.maxHp = body.hp * (legs.defMul < 1 ? 1.05 : 1);
    this.hp = this.maxHp;
    this.speed = body.speed * legs.speedMul;
    this.accel = body.accel;
    this.jumpV = body.jumpV * legs.jumpMul;
    this.maxAirDash = body.airDashes;
    this.dashSpeed = body.dashSpeed * (legs.speedMul * 0.5 + 0.5);
    this.defense = body.defense * legs.defMul;
    this.downResist = body.downResist;
    this.kbResist = legs.kbResist;
    this.landLagBase = legs.landLag;
    this.dashCd = 0.85 * legs.dashCdMul;
    this.radius = 0.55 * body.scale;

    this.vel = new THREE.Vector3();
    this.grounded = true;
    this.airDashLeft = this.maxAirDash;
    this.dashT = 0;
    this.landLag = 0;
    this.cd = { gun: 0, bomb: 0, pod: 0, dash: 0 };
    this.downGauge = 0;
    this.downDecayT = 0;
    this.state = 'active';
    this.stateT = 0;
    this.invulnT = 0;
    this.recoil = 0;
    this.hitFlash = 0;
    this.runPhase = 0;
    this.animT = Math.random() * 9;
    this.ghost = false;
    this.yaw = 0;
    this.stats = { dealt: 0, downs: 0 };

    this.buildMesh();
  }

  buildMesh() {
    const P = this.palette;
    this.matArmor = comicMat({ color: P.armor, hatch: 1, hatchFreq: 13, grime: 0.28, grimeFreq: 2.6, scratch: 0.55, spec: 0.5, specPow: 46, rim: 0.16, rimColor: P.rim ?? 0xfff0d6 });
    this.matDark = comicMat({ color: P.armorDark, hatch: 1, hatchFreq: 15, grime: 0.3, grimeFreq: 3.0, scratch: 0.35, spec: 0.35, specPow: 40, rim: 0.1 });
    this.matTrim = comicMat({ color: P.trim, hatch: 1, hatchFreq: 14, grime: 0.22, grimeFreq: 2.8, scratch: 0.4, spec: 0.85, specPow: 70, rim: 0.14 });
    this.matGlow = new THREE.MeshStandardMaterial({ color: 0x05070d, emissive: P.glow, emissiveIntensity: 2.4, metalness: 0, roughness: 1 });
    this.matExhaust = new THREE.MeshBasicMaterial({ color: P.accent, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.flashMats = [this.matArmor, this.matTrim, this.matDark];
    this.kneeL = this.kneeR = this.elbowL = this.elbowR = null;
    this.aimT = 0; this.aimBlend = 0;

    const g = new THREE.Group();
    this.group = g;
    const rig = new THREE.Group();
    this.rig = rig;
    g.add(rig);

    const T = getMech(this.loadout.body);
    if (T) this.buildFromTemplate(T); else this.buildProcedural();

    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    setInkId(g, this.isPlayer ? 100 : 101);
    for (const j of this.jets) { toFxLayer(j); j.castShadow = false; }
    g.scale.setScalar(this.body.scale);
    this.G.scene.add(g);
  }

  // modeled mech: hang each segment on a pivot group at its joint
  buildFromTemplate(T) {
    const roleMat = { armor: this.matArmor, trim: this.matTrim, dark: this.matDark, glow: this.matGlow };
    const I = T.info;
    const hang = (parent, seg, pivot) => {
      const S = T.segs[seg];
      if (!S) return;
      for (const [role, geo] of Object.entries(S.roles)) {
        const m = new THREE.Mesh(geo, roleMat[role] || this.matArmor);
        m.position.copy(pivot).negate();
        m.userData.sharedGeo = true;
        parent.add(m);
      }
    };
    const joint = (parent, parentPivot, seg) => {
      const grp = new THREE.Group();
      parent.add(grp);
      const S = T.segs[seg];
      if (!S) return grp;
      grp.position.copy(S.pivot).sub(parentPivot);
      hang(grp, seg, S.pivot);
      return grp;
    };
    const waistY = I.hipY + 0.06;
    const hipsW = new THREE.Vector3(0, I.hipY, 0), torsoW = new THREE.Vector3(0, waistY, 0);
    this.hips = new THREE.Group(); this.hips.position.copy(hipsW); this.rig.add(this.hips);
    this.torso = new THREE.Group(); this.torso.position.copy(torsoW); this.rig.add(this.torso);
    hang(this.torso, 'body', torsoW);

    this.legL = joint(this.hips, hipsW, 'thighL');
    this.legR = joint(this.hips, hipsW, 'thighR');
    if (T.segs.shinL) this.kneeL = joint(this.legL, T.segs.thighL.pivot, 'shinL');
    if (T.segs.shinR) this.kneeR = joint(this.legR, T.segs.thighR.pivot, 'shinR');
    this.head = joint(this.torso, torsoW, 'head');
    // "armR" is always the gun arm for the animation code, whichever side the cannon is on
    const gs = I.gunSide, ss = gs === 'R' ? 'L' : 'R';
    this.armR = joint(this.torso, torsoW, 'armUp' + gs);
    this.armL = joint(this.torso, torsoW, 'armUp' + ss);
    if (T.segs['armLow' + gs]) this.elbowR = joint(this.armR, T.segs['armUp' + gs].pivot, 'armLow' + gs);
    if (T.segs['armLow' + ss]) this.elbowL = joint(this.armL, T.segs['armUp' + ss].pivot, 'armLow' + ss);

    this.muzzle = new THREE.Object3D();
    const mParent = this.elbowR || this.armR;
    const mPivot = this.elbowR ? T.segs['armLow' + gs].pivot : (T.segs['armUp' + gs]?.pivot || torsoW);
    this.muzzle.position.copy(I.muzzle || new THREE.Vector3(0, 0.9, 0.3)).sub(mPivot);
    mParent.add(this.muzzle);

    const bb = I.bodyBox;
    this.jets = [];
    for (const sx of [-1, 1]) {
      const ex = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.46, 10), this.matExhaust);
      ex.rotation.x = Math.PI + 0.5;
      ex.position.set(sx * (bb.max.x - bb.min.x) * 0.16, (bb.min.y + bb.max.y) * 0.5 + 0.05 - waistY, bb.min.z - 0.1);
      this.torso.add(ex);
      this.jets.push(ex);
    }
    this.modeled = true;
  }

  // procedural frame (used when a model file is missing)
  buildProcedural() {
    const rig = this.rig;
    // ----- legs -----
    const hips = new THREE.Group();
    hips.position.y = 1.08;
    rig.add(hips);
    this.hips = hips;
    hips.add(box(0.46, 0.24, 0.34, this.matDark));

    const mkLeg = (side) => {
      const piv = new THREE.Group();
      piv.position.set(0.18 * side, 0, 0);
      const thigh = capsule(0.105, 0.34, this.matArmor);
      thigh.position.y = -0.26;
      const shin = capsule(0.085, 0.36, this.matDark);
      shin.position.set(0, -0.64, 0.02);
      const knee = box(0.16, 0.14, 0.16, this.matTrim);
      knee.position.set(0, -0.46, 0.04);
      const foot = box(0.19, 0.1, 0.36, this.matDark);
      foot.position.set(0, -0.96, 0.07);
      const heel = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 10), this.matGlow);
      heel.rotation.x = Math.PI / 2 + 0.4;
      heel.position.set(0, -0.88, -0.17);
      piv.add(thigh, shin, knee, foot, heel);
      hips.add(piv);
      return piv;
    };
    this.legL = mkLeg(-1);
    this.legR = mkLeg(1);

    // ----- torso -----
    const torso = new THREE.Group();
    torso.position.y = 1.32;
    rig.add(torso);
    this.torso = torso;

    const chest = box(0.56, 0.48, 0.4, this.matArmor);
    chest.position.y = 0.26;
    torso.add(chest);
    const chestPlate = box(0.34, 0.26, 0.07, this.matTrim);
    chestPlate.position.set(0, 0.3, 0.22);
    torso.add(chestPlate);
    const core = sphere(0.07, this.matGlow, false);
    core.position.set(0, 0.3, 0.24);
    torso.add(core);
    this.core = core;
    const waist = box(0.36, 0.18, 0.28, this.matDark);
    waist.position.y = -0.02;
    torso.add(waist);

    // head
    const head = new THREE.Group();
    head.position.y = 0.62;
    torso.add(head);
    this.head = head;
    const skull = sphere(0.15, this.matArmor);
    skull.scale.set(1, 0.95, 1.08);
    head.add(skull);
    const jaw = box(0.2, 0.1, 0.18, this.matDark);
    jaw.position.set(0, -0.08, 0.04);
    head.add(jaw);
    const visor = box(0.23, 0.06, 0.1, this.matGlow, false);
    visor.position.set(0, 0.0, 0.12);
    head.add(visor);
    const crest = box(0.045, 0.18, 0.24, this.matTrim);
    crest.position.set(0, 0.14, -0.02);
    crest.rotation.x = -0.25;
    head.add(crest);

    // shoulders
    for (const side of [-1, 1]) {
      const sh = sphere(0.15, this.matArmor);
      sh.scale.set(1.2, 0.85, 1.05);
      sh.position.set(0.41 * side, 0.44, 0);
      torso.add(sh);
    }

    // left arm + shield
    const armL = new THREE.Group();
    armL.position.set(-0.44, 0.42, 0);
    torso.add(armL);
    this.armL = armL;
    const upL = capsule(0.085, 0.24, this.matArmor);
    upL.position.y = -0.17;
    const foL = capsule(0.075, 0.22, this.matDark);
    foL.position.set(0, -0.44, 0.03);
    const shield = box(0.07, 0.34, 0.26, this.matArmor);
    shield.position.set(-0.12, -0.42, 0.02);
    const shieldGlow = box(0.02, 0.26, 0.18, this.matGlow, false);
    shieldGlow.position.set(-0.16, -0.42, 0.02);
    armL.add(upL, foL, shield, shieldGlow);

    // right arm + gun
    const armR = new THREE.Group();
    armR.position.set(0.44, 0.42, 0);
    torso.add(armR);
    this.armR = armR;
    const upR = capsule(0.085, 0.24, this.matArmor);
    upR.position.y = -0.17;
    const housing = box(0.18, 0.2, 0.42, this.matTrim);
    housing.position.set(0.02, -0.42, 0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.6, 12), this.matDark);
    barrel.castShadow = true;
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0.02, -0.42, 0.45);
    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 18), this.matGlow);
    muzzleRing.position.set(0.02, -0.42, 0.72);
    armR.add(upR, housing, barrel, muzzleRing);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.02, -0.42, 0.8);
    armR.add(this.muzzle);

    // backpack + jets
    const pack = box(0.42, 0.4, 0.16, this.matDark);
    pack.position.set(0, 0.3, -0.3);
    torso.add(pack);
    this.jets = [];
    for (const side of [-1, 1]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 10), this.matTrim);
      noz.rotation.x = Math.PI / 2.6;
      noz.position.set(0.14 * side, 0.16, -0.4);
      torso.add(noz);
      const ex = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 10), this.matExhaust);
      ex.rotation.x = -Math.PI / 2.6 + Math.PI;
      ex.position.set(0.14 * side, 0.04, -0.5);
      torso.add(ex);
      this.jets.push(ex);
    }

  }

  get pos() { return this.group.position; }
  chestPos(out = V) { return out.set(this.pos.x, this.pos.y + 1.5 * this.body.scale, this.pos.z); }
  muzzleWorld(out) { return this.muzzle.getWorldPosition(out); }
  get alive() { return this.state !== 'dead'; }
  get vulnerable() { return this.state === 'active' && this.invulnT <= 0 && !this.ghost; }

  reset(x, z, yaw) {
    this.hp = this.maxHp;
    this.downGauge = 0;
    this.state = 'active';
    this.stateT = 0;
    this.invulnT = 0;
    this.vel.set(0, 0, 0);
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.group.rotation.set(0, yaw, 0);
    this.rig.rotation.set(0, 0, 0);
    this.rig.position.set(0, 0, 0);
    this.cd = { gun: 0, bomb: 0, pod: 0, dash: 0 };
    this.airDashLeft = this.maxAirDash;
    this.grounded = true;
    this.ghost = false;
    this.group.visible = true;
    this.stats = { dealt: 0, downs: 0 };
  }

  update(dt, cmd, enemy) {
    this.target = enemy;
    const G = this.G;
    this.animT += dt;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.recoil *= Math.exp(-11 * dt);
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 6);
      const k = this.hitFlash * 0.45;
      for (const m of this.flashMats) { m.emissive.setRGB(k, k, k); m.emissiveIntensity = 1; }
      if (this.hitFlash === 0) for (const m of this.flashMats) m.emissive.setRGB(0, 0, 0);
    }
    // down gauge decay
    if (this.downDecayT > 0) this.downDecayT -= dt;
    else this.downGauge = Math.max(0, this.downGauge - 26 * dt);

    if (this.ghost) { this.updateAnim(dt, enemy, { x: 0, z: 0 }); return; }

    const wasGrounded = this.grounded;

    if (this.state === 'down' || this.state === 'dead') {
      this.stateT += dt;
      this.physics(dt, { x: 0, z: 0 });
      // fall over
      const k = Math.min(1, this.stateT / 0.3);
      this.rig.rotation.x = -1.5 * k;
      this.rig.position.y = 0.25 * k;
      if (this.state === 'down' && this.stateT > 1.45 && this.grounded) {
        this.state = 'getup';
        this.stateT = 0;
        this.G.audio.jump();
      }
      this.updateJets(dt, false);
      return;
    }

    if (this.state === 'getup') {
      this.stateT += dt;
      const k = Math.min(1, this.stateT / 0.55);
      this.rig.rotation.x = -1.5 * (1 - k);
      this.rig.position.y = 0.25 * (1 - k);
      this.group.visible = (this.animT * 16) % 2 < 1.3; // flicker
      if (k >= 1) {
        this.state = 'active';
        this.stateT = 0;
        this.invulnT = 0.55;
        this.group.visible = true;
      }
      return;
    }

    // invuln flicker after getup
    this.group.visible = this.invulnT > 0 ? (this.animT * 16) % 2 < 1.45 : true;

    this.landLag = Math.max(0, this.landLag - dt);
    const canAct = this.landLag <= 0;
    const move = canAct ? cmd.move : { x: 0, z: 0 };

    // --- jump / air dash ---
    if (canAct && cmd.jump) {
      if (this.grounded) {
        this.vel.y = this.jumpV;
        this.grounded = false;
        G.audio.jump();
        G.fx.ring(this.pos, this.palette.glow, { r0: 0.2, r1: 1.3, dur: 0.3, opacity: 0.5 });
      } else if (this.airDashLeft > 0) {
        let dx = move.x, dz = move.z;
        if (Math.hypot(dx, dz) < 0.1) { // default: dash toward enemy
          V.copy(enemy.pos).sub(this.pos); V.y = 0; V.normalize();
          dx = V.x; dz = V.z;
        }
        this.vel.x = dx * this.dashSpeed * 1.1;
        this.vel.z = dz * this.dashSpeed * 1.1;
        this.vel.y = Math.max(this.vel.y, 1.8);
        this.dashT = 0.22;
        this.airDashLeft--;
        G.audio.dash();
        G.fx.burst(this.chestPos(V2), this.palette.glow, { count: 10, speed: 4, life: 0.3, size: 0.3, gravity: 0, drag: 4 });
        G.fx.spawnBolts(this.chestPos(V2), [this.palette.accent, 0xffffff], { count: 3, radius: 1.2, dur: 0.16 });
      }
    }
    // --- ground dash ---
    if (canAct && cmd.dash && this.grounded && this.cd.dash <= 0) {
      let dx = move.x, dz = move.z;
      if (Math.hypot(dx, dz) < 0.1) { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); }
      this.vel.x += dx * this.dashSpeed;
      this.vel.z += dz * this.dashSpeed;
      this.cd.dash = this.dashCd;
      this.dashT = 0.18;
      G.audio.dash();
      G.fx.dust(this.pos, 0.8);
    }

    this.physics(dt, move);

    // landing
    if (!wasGrounded && this.grounded) {
      this.airDashLeft = this.maxAirDash;
      this.landLag = this.landLagBase;
      G.audio.land();
      G.fx.dust(this.pos, 1);
    }

    // --- face the enemy (signature auto-aim) ---
    const targetYaw = Math.atan2(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z);
    let d = targetYaw - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, 11 * dt);
    this.group.rotation.y = this.yaw;

    // --- weapons ---
    if (canAct && this.state === 'active') {
      if (cmd.fire) G.weapons.tryGun(this, enemy);
      if (cmd.bomb) G.weapons.tryBomb(this, enemy);
      if (cmd.pod) G.weapons.tryPod(this, enemy);
    }

    this.updateAnim(dt, enemy, move);
  }

  physics(dt, move) {
    const inDash = this.dashT > 0;
    this.dashT = Math.max(0, this.dashT - dt);

    const wish = Math.hypot(move.x, move.z) > 0.01;
    const ctrl = this.grounded ? 1 : 0.38;
    if (wish && !inDash) {
      this.vel.x += move.x * this.accel * ctrl * dt;
      this.vel.z += move.z * this.accel * ctrl * dt;
    }
    // clamp horizontal speed (soft in dash)
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const maxS = inDash ? this.dashSpeed * 1.2 : this.speed;
    if (hs > maxS) {
      const k = inDash ? 1 : Math.exp(-8 * dt);
      const target = maxS + (hs - maxS) * k;
      this.vel.x *= target / hs; this.vel.z *= target / hs;
    }
    if (!wish && this.grounded && !inDash) {
      const f = Math.exp(-9 * dt);
      this.vel.x *= f; this.vel.z *= f;
    }
    // gravity (suspended during air dash)
    if (!(inDash && !this.grounded)) this.vel.y -= GRAV * dt;
    else this.vel.y *= Math.exp(-8 * dt);

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    // arena bounds
    const A = this.G.arena.colliders;
    const lim = A.half - this.radius;
    if (this.pos.x < -lim) { this.pos.x = -lim; this.vel.x = Math.max(0, this.vel.x); }
    if (this.pos.x > lim) { this.pos.x = lim; this.vel.x = Math.min(0, this.vel.x); }
    if (this.pos.z < -lim) { this.pos.z = -lim; this.vel.z = Math.max(0, this.vel.z); }
    if (this.pos.z > lim) { this.pos.z = lim; this.vel.z = Math.min(0, this.vel.z); }

    // blocks: land on top or push out
    let groundY = 0;
    for (const b of A.blocks) {
      const dx = this.pos.x - b.x, dz = this.pos.z - b.z;
      const inX = Math.abs(dx) < b.hx + this.radius * 0.7;
      const inZ = Math.abs(dz) < b.hz + this.radius * 0.7;
      if (inX && inZ) {
        if (this.pos.y >= b.h - 0.35 && this.vel.y <= 0.01) {
          groundY = Math.max(groundY, b.h);
        } else if (this.pos.y < b.h - 0.3) {
          // push out along smaller penetration
          const px = (b.hx + this.radius * 0.7) - Math.abs(dx);
          const pz = (b.hz + this.radius * 0.7) - Math.abs(dz);
          if (px < pz) { this.pos.x += px * Math.sign(dx); this.vel.x = 0; }
          else { this.pos.z += pz * Math.sign(dz); this.vel.z = 0; }
        }
      }
    }

    // ground
    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      this.vel.y = Math.max(0, this.vel.y);
      this.grounded = true;
    } else {
      this.grounded = this.pos.y <= groundY + 0.02;
    }
    // walked off a ledge
    if (this.grounded && this.pos.y > groundY + 0.02) this.grounded = false;
  }

  updateAnim(dt, enemy, move) {
    const speed01 = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / this.speed);
    const moving = speed01 > 0.12 && this.grounded;
    if (moving) this.runPhase += dt * (7 + 5 * speed01);
    const t = this.animT;
    const k6 = Math.min(1, 6 * dt), k8 = Math.min(1, 8 * dt), k10 = Math.min(1, 10 * dt);
    const bend = (n, v, k) => { if (n) n.rotation.x = lerpA(n.rotation.x, v, k); };

    if (this.state === 'active') {
      if (!this.grounded) {
        // tuck: thighs forward, knees folded
        this.legL.rotation.x = lerpA(this.legL.rotation.x, -0.55, k10);
        this.legR.rotation.x = lerpA(this.legR.rotation.x, -0.12, k10);
        bend(this.kneeL, 1.0, k10); bend(this.kneeR, 0.55, k10);
        this.rig.rotation.x = lerpA(this.rig.rotation.x, this.vel.y > 2 ? 0.12 : -0.06, k6);
        this.rig.position.y = 0;
      } else if (moving) {
        const ph = this.runPhase;
        const sw = Math.sin(ph) * 0.62 * speed01;
        this.legL.rotation.x = sw;
        this.legR.rotation.x = -sw;
        bend(this.kneeL, Math.max(0, Math.sin(ph + 1.7)) * 1.05 * speed01 + 0.06, 1);
        bend(this.kneeR, Math.max(0, Math.sin(ph + 1.7 + Math.PI)) * 1.05 * speed01 + 0.06, 1);
        this.armL.rotation.x = -sw * 0.45 - 0.12;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const fwd = move.x * fx + move.z * fz;
        const side = move.x * fz - move.z * fx;
        this.rig.rotation.x = lerpA(this.rig.rotation.x, fwd * 0.16, k8);
        this.rig.rotation.z = lerpA(this.rig.rotation.z, -side * 0.12, k8);
        this.rig.position.y = Math.abs(Math.sin(ph)) * 0.05;
      } else {
        this.legL.rotation.x = lerpA(this.legL.rotation.x, 0, k8);
        this.legR.rotation.x = lerpA(this.legR.rotation.x, 0, k8);
        bend(this.kneeL, 0.08, k8); bend(this.kneeR, 0.08, k8);
        this.armL.rotation.x = lerpA(this.armL.rotation.x, -0.18, k8);
        this.rig.rotation.x = lerpA(this.rig.rotation.x, 0, k6);
        this.rig.rotation.z = lerpA(this.rig.rotation.z, 0, k6);
        this.rig.position.y = Math.sin(t * 2.4) * 0.028 - 0.015;
      }
      // shield arm guards, cannon arm comes up to point at the target while firing
      bend(this.elbowL, -0.55, k8);
      this.aimT = Math.max(0, this.aimT - dt);
      const aimTarget = this.aimT > 0 ? 1 : 0;
      this.aimBlend += (aimTarget - this.aimBlend) * Math.min(1, (aimTarget ? 16 : 3.5) * dt);
      this.applyAim();
      this.torso.rotation.x = -this.aimPitch() * 0.18 - this.recoil * 0.08;
      this.head.rotation.x = -this.aimPitch() * 0.3;
      this.matGlow.emissiveIntensity = 2.1 + Math.sin(t * 5) * 0.35 + this.recoil * 1.6;
    }

    this.updateJets(dt, !this.grounded || this.dashT > 0);
  }

  aimPitch() {
    const e = this.target;
    if (!e) return 0;
    const dy = e.pos.y - this.pos.y;
    const dist = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    return Math.atan2(dy, Math.max(2, dist));
  }

  applyAim() {
    const ab = this.aimBlend;
    this.armR.rotation.x = lerpA(-0.12, -1.45 - this.aimPitch(), ab) - this.recoil * 0.45;
    if (this.elbowR) this.elbowR.rotation.x = lerpA(-0.3, -0.04, ab) - this.recoil * 0.3;
  }

  // called by the weapon code the instant a gun fires, so the first shot leaves the barrel
  snapAim(target) {
    if (target) this.target = target;
    this.aimT = Math.max(this.aimT, 1.1);
    this.aimBlend = 1;
    this.applyAim();
  }

  updateJets(dt, on) {
    for (const j of this.jets) {
      const target = on ? 1 + Math.random() * 0.45 : 0.001;
      j.scale.y += (target - j.scale.y) * Math.min(1, 14 * dt);
      j.scale.x = j.scale.z = 0.6 + j.scale.y * 0.4;
      j.material.opacity = Math.min(0.95, j.scale.y);
    }
    if (on && Math.random() < 0.7) {
      const fwd = V.set(Math.sin(this.yaw), -0.4, Math.cos(this.yaw));
      this.chestPos(V2);
      V2.x -= fwd.x * 0.4; V2.z -= fwd.z * 0.4; V2.y -= 0.2;
      this.G.fx.jet(V2, fwd, this.palette.accent, this.body.scale);
    }
  }

  applyDamage({ dmg, down = 0, from, kb = 1 }) {
    if (!this.vulnerable) return 0;
    const dealt = dmg * this.defense;
    this.hp = Math.max(0, this.hp - dealt);
    this.hitFlash = 1;
    this.downDecayT = 1.2;
    this.downGauge += down * this.downResist;

    // knockback away from source
    V.copy(this.pos).sub(from); V.y = 0;
    if (V.lengthSq() < 0.01) V.set(Math.sin(this.yaw + Math.PI), 0, Math.cos(this.yaw + Math.PI));
    V.normalize();
    const power = (1.3 + down * 0.05) * kb * this.kbResist;
    this.vel.x += V.x * power;
    this.vel.z += V.z * power;

    this.G.audio[this.isPlayer ? 'hurt' : 'hit']();
    if (dealt > 0.5) this.G.fx.damageNumber(this.chestPos(V2), dealt, { big: dealt >= 60, down: down >= 40 });

    if (this.hp <= 0) {
      this.die(V);
    } else if (this.downGauge >= DOWN_THRESHOLD) {
      this.startDown(V);
    }
    return dealt;
  }

  startDown(dir) {
    this.state = 'down';
    this.stateT = 0;
    this.downGauge = 0;
    this.stats.downs++;
    this.vel.x = dir.x * 8.5 * this.kbResist;
    this.vel.z = dir.z * 8.5 * this.kbResist;
    this.vel.y = 6.5;
    this.grounded = false;
    const G = this.G;
    G.audio.down();
    G.fx.ring(this.chestPos(V2), 0xffd34b, { r0: 0.3, r1: 2.6, dur: 0.45, flat: false, opacity: 0.8 });
    G.fx.sparks(this.chestPos(V2), 0xffd34b, 14);
    G.fx.spawnBolts(this.chestPos(V2), [0xffe65a, this.palette.glow], { count: 6, radius: 1.8, dur: 0.45 });
    G.fx.shake(0.42);
    G.hitStop(0.09, 0.05);
    if (G.glitch) G.glitch(0.55);
    G.hud.announce('DOWN!', this.isPlayer ? 'warn' : '', 700);
    G.fx.word(this.chestPos(V2).add(V.set(0, 1.1, 0)), 'hit', 0xffd34b);
  }

  die(dir) {
    this.state = 'dead';
    this.stateT = 0;
    this.vel.x = dir.x * 7;
    this.vel.z = dir.z * 7;
    this.vel.y = 5.5;
    this.grounded = false;
  }

  dispose() {
    this.G.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); });
    for (const m of [this.matArmor, this.matDark, this.matTrim, this.matGlow, this.matExhaust]) m.dispose();
  }
}

function lerpA(a, b, k) { return a + (b - a) * Math.min(1, k); }
