// ============ modeled mechs: load GLBs, sort parts onto the rig, recolour per team ============
// Each body type has a Thrixel-built GLB whose top-level groups are body segments
// ("Left thigh_Group", "Right forearm cannon_Group", "Head_Group", ...). At load we:
//   1. bake every part into one normalised model space (feet on y=0, height TARGET_H, facing +Z)
//   2. sort parts into rig segments by group name, and into material ROLES by colour
//      (armor / trim / dark / glow) so each robot can be repainted in its team colours
//   3. merge each segment's parts per role (few draw calls) and work out joint pivots
// Robo (robo.js) then hangs the merged geometry on pivot groups and animates the joints.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MECH_FILES = {
  striker: 'assets/models/striker.glb',
  aerial: 'assets/models/aerial.glb',
  titan: 'assets/models/titan.glb',
};
const TARGET_H = 2.1;
const templates = {};

async function loadBytes(url) {
  const packed = window.__PACKED_ASSETS && window.__PACKED_ASSETS[url];
  if (packed) {
    const bin = atob(packed);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

export async function preloadMechs(timeoutMs = 20000) {
  const loader = new GLTFLoader();
  const jobs = Object.entries(MECH_FILES).map(async ([key, url]) => {
    try {
      const buf = await loadBytes(url);
      const gltf = await loader.parseAsync(buf, '');
      templates[key] = buildTemplate(gltf.scene, key);
      console.log(`[mechs] ${key}: ${templates[key].stats}`);
    } catch (e) {
      console.warn(`[mechs] ${key}: using procedural frame (${e.message})`);
    }
  });
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
  return Object.keys(templates);
}

export function getMech(key) { return templates[key] || null; }

// ---------- classification ----------
function segmentOf(name) {
  // three.js sanitises node names (spaces -> underscores), so normalise back to words
  const n = name.toLowerCase().replace(/[_.]+/g, ' ').replace(/\s*group\s*$/, '').trim();
  const left = /\bleft\b/.test(n) || /(^|[\s_.-])l([\s_.-]|$)/.test(n);
  const right = /\bright\b/.test(n) || /(^|[\s_.-])r([\s_.-]|$)/.test(n);
  const side = left ? 'L' : right ? 'R' : '';
  if (/head|helm|skull/.test(n)) return 'head';
  if (side && /thigh|upper leg|hip/.test(n)) return 'thigh' + side;
  if (side && /shin|foot|lower leg|calf|boot|leg/.test(n)) return 'shin' + side;
  if (side && /upper arm|shoulder|pauldron/.test(n)) return 'armUp' + side;
  if (side && /forearm|cannon|lower arm|hand|shield|gun|blade|gauntlet|projector|launcher|vambrace|bracer|blaster|barrel|buckler/.test(n)) return 'armLow' + side;
  if (side && /arm/.test(n)) return 'armUp' + side;
  return 'body';
}

const _tmpCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
function averageSRGB(mat) {
  const base = mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1); // linear
  const img = mat.map && mat.map.image;
  if (img && _tmpCanvas) {
    try {
      _tmpCanvas.width = _tmpCanvas.height = 8;
      const g = _tmpCanvas.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, 8, 8);
      g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      const tex = new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
      base.multiply(tex);
    } catch (e) { /* unreadable texture: fall back to the factor */ }
  }
  const out = {};
  base.getRGB(out, THREE.SRGBColorSpace);
  return out;
}

function glowOf(mat) {
  return mat.emissive ? Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) * (mat.emissiveIntensity ?? 1) : 0;
}

// roles are relative to the model: its brightest paints are the team armour, mid tones trim, darks frame
function assignRoles(mats) {
  const info = [...mats].map((m) => {
    const c = averageSRGB(m);
    return { m, c, baked: m.userData && m.userData.role, glow: glowOf(m) > 0.4, L: 0.299 * c.r + 0.587 * c.g + 0.114 * c.b };
  });
  const lit = info.filter((i) => !i.glow);
  const maxL = Math.max(...lit.map((i) => i.L), 0.01);
  const roles = new Map();
  for (const i of info) {
    let role;
    if (i.baked) role = i.baked;
    else if (i.glow) role = 'glow';
    else if (i.L >= maxL - 0.1) role = 'armor';
    else if (i.L < Math.min(0.32, maxL * 0.45)) role = 'dark';
    else role = 'trim';
    roles.set(i.m, role);
  }
  return { roles, info };
}

function cleanGeometry(src, matrix, group) {
  let g = src;
  if (group) {
    // pull one material group out of a multi-material geometry
    const idx = src.index;
    const sub = new THREE.BufferGeometry();
    sub.setAttribute('position', src.attributes.position);
    if (src.attributes.normal) sub.setAttribute('normal', src.attributes.normal);
    if (idx) sub.setIndex(new THREE.BufferAttribute(idx.array.slice(group.start, group.start + group.count), 1));
    else sub.setDrawRange(group.start, group.count);
    g = sub;
  }
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(matrix);
  return g;
}

function buildTemplate(root, key) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const s = TARGET_H / Math.max(0.001, box.max.y - box.min.y);
  const norm = new THREE.Matrix4().makeScale(s, s, s)
    .multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));

  const groups = root.children.length === 1 && !root.children[0].isMesh ? root.children[0].children : root.children;
  const bins = {}; // seg -> role -> [geometry]
  const allMats = new Set();
  root.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => allMats.add(m)); });
  const { roles: roleCache, info: matInfo } = assignRoles(allMats);
  let tris = 0;
  const gunSides = new Set();
  for (const grp of groups) {
    const seg = segmentOf(grp.name || '');
    if (/cannon|gun|projector|blaster|barrel|launcher|lance/i.test((grp.name || '').replace(/_/g, ' ')) && /[LR]$/.test(seg)) gunSides.add(seg.slice(-1));
    grp.traverse((o) => {
      if (!o.isMesh) return;
      const m = new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const parts = Array.isArray(o.material) && o.geometry.groups.length
        ? o.geometry.groups.map((gr) => [mats[gr.materialIndex], gr])
        : [[mats[0], null]];
      for (const [mat, gr] of parts) {
        const role = roleCache.get(mat) || 'armor';
        const geo = cleanGeometry(o.geometry, m, gr);
        tris += geo.attributes.position.count / 3;
        ((bins[seg] ||= {})[role] ||= []).push(geo);
      }
    });
  }

  // merge + bounds per segment
  const segs = {};
  for (const [seg, roles] of Object.entries(bins)) {
    const merged = {};
    const b = new THREE.Box3();
    for (const [role, list] of Object.entries(roles)) {
      const g = mergeGeometries(list, false);
      g.computeBoundingBox();
      b.union(g.boundingBox);
      merged[role] = g;
    }
    segs[seg] = { roles: merged, box: b };
  }
  // a frame without a thigh/shin split: the whole leg swings from the hip
  for (const sd of ['L', 'R']) {
    if (!segs['thigh' + sd] && segs['shin' + sd]) { segs['thigh' + sd] = segs['shin' + sd]; delete segs['shin' + sd]; }
    if (!segs['armUp' + sd] && segs['armLow' + sd]) { segs['armUp' + sd] = segs['armLow' + sd]; delete segs['armLow' + sd]; }
  }

  // joint pivots (normalised model space)
  const ctr = (b) => b.getCenter(new THREE.Vector3());
  for (const [seg, S] of Object.entries(segs)) {
    const b = S.box, c = ctr(b), h = b.max.y - b.min.y;
    if (seg === 'head') S.pivot = new THREE.Vector3(c.x, b.min.y + h * 0.15, c.z);
    else if (seg.startsWith('thigh')) S.pivot = new THREE.Vector3(c.x, b.max.y - h * 0.12, c.z);
    else if (seg.startsWith('shin')) S.pivot = new THREE.Vector3(c.x, b.max.y - Math.min(0.1, h * 0.1), c.z);
    else if (seg.startsWith('armUp')) S.pivot = new THREE.Vector3(c.x, b.max.y - h * 0.32, c.z);
    else if (seg.startsWith('armLow')) S.pivot = new THREE.Vector3(c.x, b.max.y - Math.min(0.06, h * 0.08), c.z);
    else S.pivot = new THREE.Vector3(0, 0, 0);
  }
  const hipY = ['thighL', 'thighR'].map((k) => segs[k]?.pivot.y).filter((v) => v != null);
  const info = {
    hipY: hipY.length ? hipY.reduce((a, v) => a + v, 0) / hipY.length : TARGET_H * 0.46,
    bodyBox: segs.body ? segs.body.box : new THREE.Box3(new THREE.Vector3(-0.4, 1, -0.3), new THREE.Vector3(0.4, 1.8, 0.3)),
  };
  // the gun arm is the forearm whose name said "cannon"/"gun", else the right one
  info.gunSide = gunSides.size === 1 ? [...gunSides][0] : 'R';
  const fore = segs['armLow' + info.gunSide] || segs['armUp' + info.gunSide];
  if (fore) {
    const b = fore.box, c = ctr(b);
    info.muzzle = new THREE.Vector3(c.x, b.min.y + 0.03, c.z + (b.max.z - b.min.z) * 0.12);
  }
  const matLog = matInfo.map((i) => `${i.m.name || '?'}=${i.L.toFixed(2)}:${roleCache.get(i.m)}`).join(', ');
  const matTable = matInfo.map((i) => ({ name: i.m.name, role: roleCache.get(i.m), rgb: [i.c.r, i.c.g, i.c.b].map((v) => +v.toFixed(4)) }));
  return { key, segs, info, matLog, matTable, stats: `${Math.round(tris)} tris, segments [${Object.keys(segs).join(' ')}], gun ${info.gunSide}` };
}
