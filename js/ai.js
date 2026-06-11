// ============ enemy pilot: range control, strafing, dodges ============
import { GUNS, DIFFICULTY } from './config.js';

export class AI {
  constructor(robo, target, diffKey) {
    this.robo = robo;
    this.target = target;
    this.diff = DIFFICULTY[diffKey];
    robo.aimErr = this.diff.aimErr;

    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeT = 1.5;
    this.thinkT = 0;
    this.fireT = this.diff.reaction * 2;
    this.bombT = 2 + Math.random() * 2;
    this.podT = 3 + Math.random() * 2;
    this.jumpT = 1 + Math.random() * 2;
    this.panicT = 0;
    this.mode = 'fight'; // fight | safe
  }

  update(dt, G) {
    const me = this.robo, foe = this.target;
    const cmd = { move: { x: 0, z: 0 }, jump: false, dash: false, fire: false, bomb: false, pod: false };
    if (me.state !== 'active') return cmd;

    const dx = foe.pos.x - me.pos.x;
    const dz = foe.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz);
    const nx = dx / (dist || 1), nz = dz / (dist || 1);
    const aggr = this.diff.aggression;

    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeDir *= -1;
      this.strafeT = 1.0 + Math.random() * 1.8;
    }
    // flip strafe near walls
    const H = G.arena.colliders.half - 1.6;
    const sx = -nz * this.strafeDir, sz = nx * this.strafeDir;
    if (Math.abs(me.pos.x + sx * 2.5) > H || Math.abs(me.pos.z + sz * 2.5) > H) {
      this.strafeDir *= -1;
      this.strafeT = 1.2;
    }

    // mode: play safe while down-gauge is hot
    this.mode = me.downGauge > 68 ? 'safe' : 'fight';

    const gun = GUNS[me.loadout.gun];
    let ideal = gun.rangeIdeal * (this.mode === 'safe' ? 1.5 : 1);
    if (foe.state !== 'active') ideal = Math.max(ideal, 9); // back off from a downed foe

    // radial + tangential blend
    const radial = Math.max(-1, Math.min(1, (dist - ideal) * 0.4)) * (this.mode === 'safe' ? 1.2 : aggr);
    let mx = nx * radial + (-nz * this.strafeDir) * 0.85;
    let mz = nz * radial + (nx * this.strafeDir) * 0.85;
    const ml = Math.hypot(mx, mz) || 1;
    cmd.move.x = mx / ml;
    cmd.move.z = mz / ml;

    // dodge incoming fire
    const threat = G.weapons.incomingThreat(me, 0.55);
    if (threat < 0.55 && this.panicT <= 0) {
      if (Math.random() < this.diff.dodge) {
        if (me.grounded && Math.random() < 0.5) cmd.dash = true;
        else cmd.jump = true;
        // dodge perpendicular
        cmd.move.x = -nz * this.strafeDir;
        cmd.move.z = nx * this.strafeDir;
      }
      this.panicT = 0.4;
    }
    this.panicT -= dt;

    // hop around sometimes / chase airborne foes
    this.jumpT -= dt;
    if (this.jumpT <= 0) {
      this.jumpT = 1.4 + Math.random() * 2.4 / aggr;
      if (Math.random() < 0.55 || foe.pos.y > 1.5) cmd.jump = true;
    }

    // fire control — only when foe is targetable
    this.fireT -= dt;
    if (foe.state === 'active' && this.fireT <= 0 && dist < 18 && this.mode === 'fight') {
      cmd.fire = true;
      if (me.cd.gun <= 0) this.fireT = this.diff.reaction * (0.6 + Math.random() * 0.9);
    }

    // bombs: zone a grounded foe at mid range
    this.bombT -= dt;
    if (this.bombT <= 0 && foe.state === 'active' && me.cd.bomb <= 0 && dist > 4.5 && dist < 13 && foe.pos.y < 1.2) {
      cmd.bomb = true;
      this.bombT = (2.2 + Math.random() * 2.5) / aggr;
    }

    // pods on cooldown-ish cadence
    this.podT -= dt;
    if (this.podT <= 0 && foe.state === 'active' && me.cd.pod <= 0) {
      cmd.pod = true;
      this.podT = (3 + Math.random() * 3) / aggr;
    }

    return cmd;
  }
}
