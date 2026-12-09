// ============ ROBO REVOLUTION — parts data & balance ============

export const ARENA = {
  half: 12.5,          // playable half-extent
  wallH: 5.0,
  // axis-aligned cover blocks {x, z, hx, hz, h}
  blocks: [
    { x:  5.6, z: -5.6, hx: 1.0, hz: 1.0, h: 3.4 },   // tall pillar
    { x: -5.6, z:  5.6, hx: 1.0, hz: 1.0, h: 3.4 },   // tall pillar
    { x: -5.6, z: -5.6, hx: 1.7, hz: 0.8, h: 1.2 },   // low slab
    { x:  5.6, z:  5.6, hx: 0.8, hz: 1.7, h: 1.2 },   // low slab
  ],
};

export const BODIES = {
  striker: {
    name: 'STRIKER-X', kind: 'BALANCED FRAME',
    blurb: 'The all-rounder. Reliable armor, honest speed, two air-dashes. A champion\'s baseline.',
    hp: 1000, speed: 7.6, accel: 52, jumpV: 11.6, airDashes: 2, dashSpeed: 15.5,
    defense: 1.0, downResist: 1.0, scale: 1.0, gunMod: 1.0,
  },
  aerial: {
    name: 'AERO FANG', kind: 'LIGHTNING FRAME',
    blurb: 'Featherweight interceptor. Three air-dashes and blistering pace — but thin plating.',
    hp: 860, speed: 8.7, accel: 60, jumpV: 12.6, airDashes: 3, dashSpeed: 17.5,
    defense: 1.14, downResist: 1.12, scale: 0.92, gunMod: 0.94,
  },
  titan: {
    name: 'TITAN GUARD', kind: 'FORTRESS FRAME',
    blurb: 'A walking bunker. Massive armor and knockdown resistance; do not expect it to hurry.',
    hp: 1200, speed: 6.3, accel: 44, jumpV: 10.4, airDashes: 1, dashSpeed: 13.5,
    defense: 0.82, downResist: 0.78, scale: 1.15, gunMod: 1.08,
  },
};

export const GUNS = {
  blaster: {
    name: 'V-BLASTER', kind: '3-ROUND BURST',
    blurb: 'Standard issue burst rifle. Three quick bolts, dependable at mid range.',
    kind2: 'burst', shots: 3, gap: 0.075, dmg: 34, down: 15, speed: 30, life: 1.4,
    cd: 0.82, size: 1.0, color: 0x4be8ff, atk: 0.55, rangeIdeal: 9,
  },
  splitter: {
    name: 'WIDE SPLITTER', kind: '5-WAY SPREAD',
    blurb: 'Five-bolt fan. Devastating up close, harmless at a distance. Get in their face.',
    kind2: 'spread', shots: 5, spreadDeg: 44, dmg: 23, down: 11, speed: 24, life: 0.42,
    cd: 1.1, size: 0.85, color: 0xffd34b, atk: 0.62, rangeIdeal: 5,
  },
  lance: {
    name: 'ION LANCE', kind: 'CHARGED PIERCER',
    blurb: 'A single hyper-velocity spear. Brief wind-up, brutal damage, huge knockdown.',
    kind2: 'single', shots: 1, windup: 0.16, dmg: 118, down: 55, speed: 48, life: 1.2,
    cd: 1.55, size: 1.5, color: 0xc44dff, atk: 0.78, rangeIdeal: 12,
  },
  storm: {
    name: 'NEEDLE STORM', kind: 'HOMING SWARM',
    blurb: 'Four seeking needles that hunt the target. Weak alone, relentless together.',
    kind2: 'salvo', shots: 4, gap: 0.085, dmg: 21, down: 9, speed: 17, life: 2.6,
    homing: true, turn: 3.4, cd: 1.7, size: 0.8, color: 0x7dff3a, atk: 0.5, rangeIdeal: 12,
  },
};

export const BOMBS = {
  impact: {
    name: 'IMPACT BOMB', kind: 'STANDARD ARC',
    blurb: 'Classic lobbed shell. Solid blast radius, solid knockdown — solid everything.',
    dmg: 105, down: 45, radius: 3.1, cd: 2.7, arcT: 0.95, color: 0xff8a3d, atk: 0.6,
  },
  heavy: {
    name: 'GIGA CRUSH', kind: 'SLOW NUKE',
    blurb: 'A slow, heavy warhead with a monstrous blast. Lead your target — it will not.',
    dmg: 150, down: 75, radius: 4.1, cd: 3.8, arcT: 1.3, color: 0xff2d5e, atk: 0.85,
  },
  flash: {
    name: 'FLASH PITCHER', kind: 'FAST FLAT THROW',
    blurb: 'Snappy low-arc grenade. Small burst, quick recycle — keeps the pressure on.',
    dmg: 68, down: 26, radius: 2.4, cd: 1.8, arcT: 0.6, color: 0xffe65a, atk: 0.42,
  },
};

export const PODS = {
  seeker: {
    name: 'SEEKER POD', kind: 'HOMING DRONE',
    blurb: 'Deploys, locks, hunts. One large detonation on contact.',
    type: 'chase', count: 1, dmg: 80, down: 35, speed: 12.5, life: 6, blast: 2.2,
    cd: 3.4, color: 0x4be8ff, atk: 0.55,
  },
  twin: {
    name: 'TWIN WASP', kind: 'DUAL DRONES',
    blurb: 'Two fast micro-drones. Each stings lightly — dodging both is the hard part.',
    type: 'chase', count: 2, dmg: 42, down: 16, speed: 14.5, life: 5, blast: 1.7,
    cd: 3.9, color: 0xffd34b, atk: 0.5,
  },
  sentry: {
    name: 'SENTRY EYE', kind: 'HOVER TURRET',
    blurb: 'A floating gun emplacement. Parks where you drop it and opens fire.',
    type: 'turret', count: 1, shots: 4, shotDmg: 15, shotDown: 7, shotCd: 0.55,
    shotSpeed: 26, life: 4.5, cd: 4.2, color: 0xc44dff, atk: 0.45,
  },
};

export const LEGS = {
  rocket: {
    name: 'ROCKET LEGS', kind: 'SPEED +',
    blurb: 'Overtuned thrusters. Faster ground speed and a shorter dash cooldown.',
    speedMul: 1.13, jumpMul: 1.0, dashCdMul: 0.85, landLag: 0.16, kbResist: 1.0, defMul: 1.0, air: 0.2,
  },
  feather: {
    name: 'FEATHER LEGS', kind: 'AIR +',
    blurb: 'Vector fins for the sky-dancer. Higher jumps and almost no landing recovery.',
    speedMul: 1.02, jumpMul: 1.17, dashCdMul: 1.0, landLag: 0.06, kbResist: 1.0, defMul: 1.0, air: 0.5,
  },
  anchor: {
    name: 'ANCHOR LEGS', kind: 'STABILITY +',
    blurb: 'Magnetic clamps. Shrugs off knockback and tightens the frame\'s defense.',
    speedMul: 0.95, jumpMul: 0.97, dashCdMul: 1.0, landLag: 0.14, kbResist: 0.5, defMul: 0.92, air: 0.0,
  },
};

export const DIFFICULTY = {
  rookie: { name: 'ROOKIE', reaction: 0.6,  aimErr: 0.17, aggression: 0.65, dodge: 0.2, hpMul: 0.9 },
  ace:    { name: 'ACE',    reaction: 0.36, aimErr: 0.1,  aggression: 1.0, dodge: 0.5,  hpMul: 1.0 },
  legend: { name: 'LEGEND', reaction: 0.2,  aimErr: 0.03, aggression: 1.3, dodge: 0.75, hpMul: 1.12 },
};

// comic team colours: hero blue + gold trim vs. raider red + bone trim
export const PALETTES = {
  player: { armor: 0x2f6fd8, armorDark: 0x262a33, trim: 0xf2c24c, accent: 0x6fe6ff, glow: 0x6fe6ff, rim: 0xfff0d6 },
  enemy:  { armor: 0xd23b2b, armorDark: 0x2c2320, trim: 0xece2cc, accent: 0xffa53a, glow: 0xffb347, rim: 0xfff0d6 },
};

export const DEFAULT_LOADOUT = { body: 'striker', gun: 'blaster', bomb: 'impact', pod: 'seeker', legs: 'rocket' };

export const ENEMY_NAMES = [
  'RAVAGER-09', 'CRIMSON FANG', 'VOLT BARON', 'NIGHT HOWL', 'IRON JACKAL',
  'ZERO REAPER', 'BLAZE WIDOW', 'GHOST PIKE', 'WAR HERON', 'OMEGA STRAY',
];

export const DOWN_THRESHOLD = 100;

export const CATS = { body: BODIES, gun: GUNS, bomb: BOMBS, pod: PODS, legs: LEGS };

// derived stats 0..1 for garage bars
export function computeStats(lo) {
  const b = BODIES[lo.body], g = GUNS[lo.gun], bo = BOMBS[lo.bomb], p = PODS[lo.pod], l = LEGS[lo.legs];
  const hp = (b.hp * (l.defMul < 1 ? 1.06 : 1) / b.defense) / 1700;
  const speed = (b.speed * l.speedMul) / 10.5;
  const air = (b.airDashes / 3) * 0.55 + (b.jumpV * l.jumpMul) / 14 * 0.3 + l.air * 0.15;
  const atk = (g.atk * b.gunMod) * 0.55 + bo.atk * 0.25 + p.atk * 0.2;
  const down = ((g.down * g.shots) / 60) * 0.5 + (bo.down / 75) * 0.35 + ((p.down || p.shotDown * p.shots) / 40) * 0.15;
  return { hp: clamp01(hp), speed: clamp01(speed), air: clamp01(air), atk: clamp01(atk), down: clamp01(down) };
}

export function randomEnemyLoadout(rng = Math.random) {
  const pick = (o) => { const k = Object.keys(o); return k[Math.floor(rng() * k.length)]; };
  return { body: pick(BODIES), gun: pick(GUNS), bomb: pick(BOMBS), pod: pick(PODS), legs: pick(LEGS) };
}

function clamp01(v) { return Math.min(1, Math.max(0.06, v)); }
