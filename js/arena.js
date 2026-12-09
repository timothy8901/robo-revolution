// ============ the Dustbowl Holosseum — a sun-baked comic-book arena ============
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA } from './config.js';
import { comicMat, glowMat, setInkId, toFxLayer, canvasTex, rng, COMIC, FX_LAYER } from './toon.js';

// sun comes from behind the player's shoulder so fights read clearly; shadows fall toward the enemy
export const SUN_DIR = new THREE.Vector3(0.46, 0.74, 0.49).normalize();
export const SKY = {
  zenith: 0x1d63bd, mid: 0x5eb0ea, horizon: 0xf7e1b2, ground: 0xd9a26b,
  fog: 0xeed6ab, ink: 0x120b08,
};

const INK = '#170e0a';

// ---------- hand-inked canvas helpers ----------
function jitterLine(g, x1, y1, x2, y2, w, R, jit = 1.2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.round(len / 18));
  const nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
  g.lineWidth = w;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const k = i / n, j = (R() - 0.5) * jit * 2;
    const x = x1 + (x2 - x1) * k + nx * j, y = y1 + (y2 - y1) * k + ny * j;
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
}
function blot(g, x, y, r, color, alpha) {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, color.replace(')', `,${alpha})`).replace('rgb', 'rgba'));
  grd.addColorStop(1, color.replace(')', ',0)').replace('rgb', 'rgba'));
  g.fillStyle = grd;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
function hazard(g, x, y, w, h, stripe, R) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#f0bd2c'; g.fillRect(x, y, w, h);
  g.fillStyle = '#1b130e';
  for (let s = -h; s < w + h; s += stripe * 2) {
    g.beginPath();
    g.moveTo(x + s, y + h); g.lineTo(x + s + stripe, y + h); g.lineTo(x + s + stripe + h, y); g.lineTo(x + s + h, y);
    g.closePath(); g.fill();
  }
  // chipped paint
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = `rgba(120,118,104,${0.35 + R() * 0.4})`;
    g.beginPath(); g.arc(x + R() * w, y + R() * h, 1 + R() * 3.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.strokeStyle = INK;
  jitterLine(g, x, y, x + w, y, 4, R); jitterLine(g, x, y + h, x + w, y + h, 4, R);
}
function stencil(g, text, x, y, size, color, rot = 0, align = 'center') {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.font = `900 ${size}px "Impact","Haettenschweiler","Futura Condensed ExtraBold","Avenir Next Condensed","Roboto Condensed","Arial Narrow","DejaVu Sans Condensed","Liberation Sans Narrow","Arial Black",sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = color; g.fillText(text, 0, 0);
  g.restore();
}

// ---------- textures ----------
function floorTexture(F) {
  const R = rng(7);
  return canvasTex(2048, 2048, (g, S) => {
    const u = S / F; // px per world unit
    g.fillStyle = '#7b8d86'; g.fillRect(0, 0, S, S);
    // plates with tonal variation + some diamond-plate walkways
    const N = 6, ps = S / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = 0.92 + R() * 0.14;
      g.fillStyle = `rgb(${Math.round(123 * v)},${Math.round(141 * v)},${Math.round(134 * v)})`;
      g.fillRect(i * ps, j * ps, ps, ps);
      if ((i + j) % 3 === 0) {
        g.strokeStyle = 'rgba(30,24,20,0.22)'; g.lineWidth = 3;
        for (let a = 10; a < ps; a += 26) for (let b = 10; b < ps; b += 26) {
          const o = ((b / 26) | 0) % 2 ? 13 : 0;
          g.beginPath(); g.moveTo(i * ps + a + o, j * ps + b); g.lineTo(i * ps + a + o + 9, j * ps + b + 5); g.stroke();
        }
      }
    }
    // grime, oil, scuffs, skid marks
    for (let k = 0; k < 90; k++) blot(g, R() * S, R() * S, 30 + R() * 140, 'rgb(46,36,28)', 0.12 + R() * 0.18);
    for (let k = 0; k < 26; k++) blot(g, R() * S, R() * S, 18 + R() * 50, 'rgb(20,16,14)', 0.35);
    g.strokeStyle = 'rgba(235,228,205,0.28)';
    for (let k = 0; k < 240; k++) {
      const x = R() * S, y = R() * S, a = R() * Math.PI, l = 10 + R() * 50;
      g.lineWidth = 1 + R() * 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.strokeStyle = 'rgba(25,20,16,0.2)'; g.lineWidth = 18;
    for (let k = 0; k < 10; k++) {
      const x = R() * S, y = R() * S;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 500, y + (R() - 0.5) * 500, x + (R() - 0.5) * 700, y + (R() - 0.5) * 700); g.stroke();
    }
    // inked plate seams with a light bevel next to them
    for (let i = 0; i <= N; i++) {
      g.strokeStyle = 'rgba(230,236,220,0.35)';
      jitterLine(g, i * ps + 5, 0, i * ps + 5, S, 2.5, R, 0.8);
      jitterLine(g, 0, i * ps + 5, S, i * ps + 5, 2.5, R, 0.8);
      g.strokeStyle = INK;
      jitterLine(g, i * ps, 0, i * ps, S, 7, R);
      jitterLine(g, 0, i * ps, S, i * ps, 7, R);
    }
    // bolts
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (const [ox, oy] of [[14, 14], [-14, 14], [14, -14], [-14, -14]]) {
      const x = i * ps + ox, y = j * ps + oy;
      if (x < 0 || y < 0 || x > S || y > S) continue;
      g.fillStyle = '#a9b8ad'; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = INK; g.fillRect(x - 3.5, y - 0.8, 7, 1.6);
    }
    // centre emblem — worn white paint
    const c = S / 2;
    g.save();
    g.globalAlpha = 0.82;
    g.strokeStyle = '#f4efe0';
    g.lineWidth = u * 0.42; g.beginPath(); g.arc(c, c, u * 3.3, 0, Math.PI * 2); g.stroke();
    g.lineWidth = u * 0.16; g.beginPath(); g.arc(c, c, u * 2.4, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#f4efe0';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.save(); g.translate(c + Math.cos(a) * u * 3.3, c + Math.sin(a) * u * 3.3); g.rotate(a);
      g.fillRect(-u * 0.32, -u * 0.32, u * 0.64, u * 0.64); g.restore();
    }
    // star
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k / 10) * Math.PI * 2, rr = k % 2 ? u * 0.75 : u * 1.75;
      k ? g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr) : g.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    g.restore();
    // wear on the emblem
    for (let k = 0; k < 160; k++) {
      const a = R() * Math.PI * 2, rr = u * (1 + R() * 2.6);
      g.fillStyle = 'rgba(123,141,134,0.75)';
      g.beginPath(); g.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 2 + R() * 9, 0, Math.PI * 2); g.fill();
    }
    // spawn pads (enemy = top of canvas = -z)
    const pad = (z, col, label) => {
      const y = c + z * u;
      g.fillStyle = col; g.globalAlpha = 0.85;
      g.beginPath(); g.arc(c, y, u * 1.25, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#fbf3df';
      const dir = z > 0 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        const yy = y + dir * (k * u * 0.38 - u * 0.3);
        g.beginPath(); g.moveTo(c - u * 0.55, yy); g.lineTo(c, yy + dir * u * 0.38); g.lineTo(c + u * 0.55, yy);
        g.lineTo(c + u * 0.55, yy - dir * u * 0.16); g.lineTo(c, yy + dir * u * 0.22); g.lineTo(c - u * 0.55, yy - dir * u * 0.16);
        g.closePath(); g.fill();
      }
      stencil(g, label, c, y + dir * -u * 1.75, u * 0.42, 'rgba(244,239,224,0.78)');
    };
    pad(7.5, '#2f74d0', 'BLUE CORNER');
    pad(-7.5, '#d4472d', 'RED CORNER');
    // hazard border
    const hb = u * 0.8;
    hazard(g, 0, 0, S, hb, u * 0.42, R); hazard(g, 0, S - hb, S, hb, u * 0.42, R);
    g.save(); g.translate(0, 0); g.rotate(Math.PI / 2); hazard(g, 0, -hb, S, hb, u * 0.42, R); g.restore();
    g.save(); g.translate(S, 0); g.rotate(Math.PI / 2); hazard(g, 0, 0, S, hb, u * 0.42, R); g.restore();
    stencil(g, 'SECTOR 7  ·  DUSTBOWL HOLOSSEUM', c, hb + u * 0.55, u * 0.36, 'rgba(244,239,224,0.6)');
  });
}

function platformSideTexture() {
  const R = rng(11);
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#5b6b66'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) blot(g, R() * w, R() * h, 10 + R() * 40, 'rgb(40,30,22)', 0.18);
    hazard(g, 0, 6, w, 30, 18, R);
    g.strokeStyle = INK;
    for (let x = 0; x <= w; x += 128) jitterLine(g, x, 36, x, h, 4, R);
    for (let x = 20; x < w; x += 64) for (const y of [52, 110]) {
      g.fillStyle = '#93a39c'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
      g.lineWidth = 2; g.stroke();
    }
    // rust drips
    for (let k = 0; k < 14; k++) {
      const x = R() * w, y0 = 40 + R() * 20, l = 20 + R() * 60;
      const grd = g.createLinearGradient(x, y0, x, y0 + l);
      grd.addColorStop(0, 'rgba(140,70,30,0.55)'); grd.addColorStop(1, 'rgba(140,70,30,0)');
      g.fillStyle = grd; g.fillRect(x, y0, 3 + R() * 4, l);
    }
  }, { repeat: [10, 1] });
}

function crateTexture(base, label, seed) {
  const R = rng(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // corrugation ribs
    for (let x = 24; x < w - 24; x += 34) {
      g.fillStyle = 'rgba(255,240,210,0.18)'; g.fillRect(x, 26, 10, h - 52);
      g.fillStyle = 'rgba(20,12,8,0.22)'; g.fillRect(x + 14, 26, 8, h - 52);
      g.strokeStyle = 'rgba(23,14,10,0.55)'; jitterLine(g, x + 12, 26, x + 12, h - 26, 2, R, 0.6);
    }
    // frame
    g.strokeStyle = INK; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = 'rgba(30,22,18,0.65)';
    g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22);
    // rust + grime
    for (let k = 0; k < 18; k++) blot(g, R() * w, R() * h, 18 + R() * 70, 'rgb(90,44,20)', 0.25);
    for (let k = 0; k < 12; k++) {
      const x = R() * w, l = 40 + R() * 160;
      const grd = g.createLinearGradient(x, 22, x, 22 + l);
      grd.addColorStop(0, 'rgba(110,52,20,0.5)'); grd.addColorStop(1, 'rgba(110,52,20,0)');
      g.fillStyle = grd; g.fillRect(x, 22, 4 + R() * 6, l);
    }
    // stencil
    g.save(); g.globalAlpha = 0.85;
    stencil(g, label, w / 2, h * 0.42, 74, '#f6efdc');
    stencil(g, '▲ THIS SIDE UP ▲', w / 2, h * 0.62, 30, '#f6efdc');
    g.restore();
    g.strokeStyle = 'rgba(240,232,210,0.4)';
    for (let k = 0; k < 40; k++) {
      const x = R() * w, y = R() * h, a = R() * Math.PI;
      g.lineWidth = 1 + R() * 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); g.stroke();
    }
  });
}

function sandTexture() {
  const R = rng(3);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#ddb27b'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 50; k++) blot(g, R() * w, R() * h, 30 + R() * 80, 'rgb(196,142,92)', 0.25);
    g.strokeStyle = 'rgba(250,226,180,0.55)';
    for (let k = 0; k < 40; k++) {
      const x = R() * w, y = R() * h, l = 30 + R() * 70;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 6, x + l, y); g.stroke();
    }
    g.strokeStyle = 'rgba(120,72,40,0.35)';
    for (let k = 0; k < 30; k++) {
      const x = R() * w, y = R() * h, l = 20 + R() * 40;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + 5, x + l, y); g.stroke();
    }
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(90,55,30,${0.2 + R() * 0.3})`; g.fillRect(R() * w, R() * h, 2, 2); }
  }, { repeat: [60, 60] });
}

function strataTexture() {
  const R = rng(5);
  return canvasTex(256, 512, (g, w, h) => {
    const cols = ['#c8693c', '#b35232', '#d9894f', '#e8b479', '#a8452c', '#cf7442', '#e1a066'];
    let y = 0;
    while (y < h) {
      const bh = 20 + R() * 60;
      g.fillStyle = cols[(R() * cols.length) | 0];
      g.fillRect(0, y, w, bh);
      g.strokeStyle = 'rgba(40,20,12,0.85)';
      jitterLine(g, 0, y, w, y, 3, R, 2.5);
      y += bh;
    }
    // vertical cracks
    g.strokeStyle = 'rgba(50,24,14,0.7)';
    for (let k = 0; k < 9; k++) {
      let x = R() * w, yy = R() * h * 0.3;
      g.lineWidth = 2; g.beginPath(); g.moveTo(x, yy);
      for (let s = 0; s < 8; s++) { x += (R() - 0.5) * 16; yy += 20 + R() * 40; g.lineTo(x, yy); }
      g.stroke();
    }
  }, { repeat: [3, 1] });
}

function posterTexture() {
  return canvasTex(1024, 576, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#ffcf3f'); grd.addColorStop(1, '#ff7a2e');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // burst rays
    g.save(); g.translate(w * 0.5, h * 0.55);
    for (let k = 0; k < 24; k++) {
      g.rotate(Math.PI / 12);
      g.fillStyle = k % 2 ? 'rgba(255,236,170,0.55)' : 'rgba(255,150,60,0.25)';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -700); g.lineTo(60, -700); g.fill();
    }
    g.restore();
    // halftone dots
    g.fillStyle = 'rgba(160,40,20,0.22)';
    for (let y = 0; y < h; y += 14) for (let x = (y / 14) % 2 ? 7 : 0; x < w; x += 14) {
      const r = 1 + 4.5 * (y / h);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const word = (t, x, y, size, fill, rot) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.transform(1, 0, -0.18, 1, 0, 0);
      g.font = `900 ${size}px "Impact","Haettenschweiler","Futura Condensed ExtraBold","Avenir Next Condensed","Roboto Condensed","Arial Narrow","DejaVu Sans Condensed","Liberation Sans Narrow","Arial Black",sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = INK; g.lineWidth = size * 0.22; g.strokeText(t, 0, 0);
      g.fillStyle = fill; g.fillText(t, 0, 0);
      g.restore();
    };
    word('ROBO', w * 0.5, h * 0.3, 150, '#fffdf2', -0.05);
    word('REVOLUTION', w * 0.5, h * 0.56, 108, '#3fd6ff', -0.05);
    word('HOLOSSEUM GRAND PRIX  ★  LIVE TONIGHT', w * 0.5, h * 0.82, 40, '#fffdf2', -0.03);
    g.strokeStyle = INK; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
  });
}

function hexFenceTexture() {
  return canvasTex(256, 222, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = 32, hh = Math.sqrt(3) * r;
    g.strokeStyle = 'rgba(140,236,255,0.95)'; g.lineWidth = 3;
    for (let row = -1; row < 4; row++) for (let col = -1; col < 5; col++) {
      const cx = col * r * 3 + (row % 2 ? r * 1.5 : 0), cy = row * hh / 2;
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  }, { repeat: [6, 2], srgb: true });
}

function planetTexture() {
  const R = rng(9);
  return canvasTex(512, 256, (g, w, h) => {
    const cols = ['#e9c6d9', '#cfa6d4', '#f2dcc8', '#b98fc9', '#e7b9b0', '#d7c3ec'];
    let y = 0;
    while (y < h) {
      const bh = 8 + R() * 30;
      g.fillStyle = cols[(R() * cols.length) | 0]; g.fillRect(0, y, w, bh);
      y += bh;
    }
    g.strokeStyle = 'rgba(90,50,110,0.35)';
    for (let k = 0; k < 18; k++) { const yy = R() * h; jitterLine(g, 0, yy, w, yy, 2, R, 3); }
    blot(g, w * 0.66, h * 0.62, 26, 'rgb(170,90,130)', 0.6);
  });
}

// ---------- geometry builders ----------
function mesaGeometry(R, scale) {
  const parts = [];
  const tiers = 2 + Math.floor(R() * 2);
  let y = 0, rad = (6 + R() * 7) * scale;
  for (let t = 0; t < tiers; t++) {
    const hgt = (5 + R() * 12) * scale * (t === 0 ? 1.4 : 1);
    const seg = 7 + Math.floor(R() * 4);
    const geo = new THREE.CylinderGeometry(rad * (0.9 + R() * 0.08), rad, hgt, seg, 1, false);
    const pos = geo.attributes.position;
    const offs = Array.from({ length: seg + 1 }, () => 0.72 + R() * 0.5);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const k = Math.round(((a + Math.PI) / (Math.PI * 2)) * seg) % seg;
      pos.setX(i, x * offs[k]); pos.setZ(i, z * offs[k]);
    }
    geo.translate(0, y + hgt / 2, 0);
    geo.computeVertexNormals();
    parts.push(geo.toNonIndexed());
    y += hgt;
    rad *= 0.55 + R() * 0.2;
  }
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

function cloudGeometry(R) {
  const puffs = [];
  const n = 5 + Math.floor(R() * 5);
  for (let i = 0; i < n; i++) {
    const r = 5 + R() * 7;
    const s = new THREE.IcosahedronGeometry(r, 2);
    const x = (i - n / 2) * 6 + (R() - 0.5) * 4;
    const y = Math.max(0, r * 0.45 + (R() - 0.2) * 5 - Math.abs(i - n / 2) * 1.5);
    s.scale(1.25, 0.8, 1);
    s.translate(x, y, (R() - 0.5) * 6);
    puffs.push(s);
  }
  return mergeGeometries(puffs);
}

// ======================= BUILD =======================
export function buildArena(G) {
  const { scene } = G;
  const H = ARENA.half;
  const group = new THREE.Group();
  scene.add(group);
  G.mirror = null;
  const R = rng(42);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xa9d3ff, 0xd9a874, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 3.1);
  sun.position.copy(SUN_DIR).multiplyScalar(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  COMIC.uSunStrength.value = 3.1 * 0.96;

  scene.fog = new THREE.FogExp2(SKY.fog, 0.0027);
  scene.background = null;

  // ---------- sky dome (no ink) ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: SUN_DIR.clone() },
      uZen: { value: new THREE.Color(SKY.zenith) }, uMid: { value: new THREE.Color(SKY.mid) },
      uHor: { value: new THREE.Color(SKY.horizon) }, uGnd: { value: new THREE.Color(SKY.ground) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 uSun, uZen, uMid, uHor, uGnd;
      float h3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 d = normalize(vP);
        float h = d.y;
        vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.15, h));
        c = mix(c, uZen, smoothstep(0.13, 0.72, h));
        c = mix(c, uGnd, smoothstep(0.0, -0.25, h));
        // painterly brush streaks
        float b = n3(vec3(d.x * 4.0, d.y * 26.0, d.z * 4.0)) * 0.6 + n3(d * 11.0) * 0.4;
        c *= 0.95 + b * 0.09;
        // sun bloom wash
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.82, 0.5) * (pow(s, 12.0) * 0.35 + pow(s, 120.0) * 0.6);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat);
  toFxLayer(sky);
  scene.add(sky);

  // comic sun disc with ray wedges
  const sunTex = canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    g.translate(c, c);
    for (let k = 0; k < 16; k++) {
      g.rotate(Math.PI / 8);
      g.fillStyle = k % 2 ? 'rgba(255,240,190,0.55)' : 'rgba(255,214,140,0.35)';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-26, -250); g.lineTo(26, -250); g.fill();
    }
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120,70,30,0.8)'; g.lineWidth = 8; g.stroke();
  });
  const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false }));
  sunDisc.position.copy(SUN_DIR).multiplyScalar(270);
  sunDisc.lookAt(0, 0, 0);
  toFxLayer(sunDisc);
  scene.add(sunDisc);

  // ringed planet (inked)
  const planet = new THREE.Group();
  const pMat = comicMat({ map: planetTexture(), hatch: 0.7, hatchFreq: 0.35, grime: 0, rim: 0.3, rimColor: 0xffe2f0, fog: false });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(34, 48, 24), pMat);
  const ringMat = comicMat({ color: 0xf3d7c4, hatch: 0.4, hatchFreq: 0.3, grime: 0, side: THREE.DoubleSide, fog: false });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(46, 60, 72), ringMat);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(63, 68, 72), ringMat);
  for (const rg of [ring1, ring2]) { rg.rotation.x = -Math.PI / 2 + 0.38; rg.rotation.y = 0.2; }
  planet.add(ball, ring1, ring2);
  planet.position.set(-95, 92, -235);
  planet.rotation.z = 0.25;
  setInkId(planet, 150);
  scene.add(planet);

  // comic clouds (inked)
  const cloudMat = comicMat({ color: 0xfffaf0, hatch: 0.55, hatchFreq: 0.16, grime: 0, rim: 0.2, fog: false });
  const clouds = new THREE.Group();
  for (let i = 0; i < 11; i++) {
    const m = new THREE.Mesh(cloudGeometry(R), cloudMat);
    const a = (i / 11) * Math.PI * 2 + R() * 0.4;
    const r = 175 + R() * 70;
    m.position.set(Math.cos(a) * r, 34 + R() * 46, Math.sin(a) * r);
    m.lookAt(0, m.position.y, 0);
    m.scale.setScalar(0.9 + R() * 0.8);
    setInkId(m, 120 + i);
    clouds.add(m);
  }
  scene.add(clouds);

  // ---------- desert ----------
  const sandMat = comicMat({ map: sandTexture(), hatch: 0.5, hatchFreq: 0.6, grime: 0.15, grimeFreq: 0.04 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(420, 72), sandMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.7;
  ground.receiveShadow = true;
  setInkId(ground, 5);
  scene.add(ground);

  // dunes
  const duneMat = comicMat({ color: 0xe3b47a, hatch: 0.6, hatchFreq: 0.35, grime: 0.2, grimeFreq: 0.05 });
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), duneMat);
    const a = R() * Math.PI * 2, r = 36 + R() * 50;
    d.scale.set(10 + R() * 16, 2 + R() * 4, 7 + R() * 10);
    d.position.set(Math.cos(a) * r, -1.75, Math.sin(a) * r);
    d.rotation.y = R() * Math.PI;
    setInkId(d, 6);
    scene.add(d);
  }

  // mesas
  const mesaMat = comicMat({ map: strataTexture(), hatch: 0.85, hatchFreq: 0.45, grime: 0.25, grimeFreq: 0.06, rim: 0.15 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + (R() - 0.5) * 0.25;
    const r = 70 + R() * 85;
    const m = new THREE.Mesh(mesaGeometry(R, 0.8 + R() * 0.9), mesaMat);
    m.position.set(Math.cos(a) * r, -1.8, Math.sin(a) * r);
    m.rotation.y = R() * Math.PI;
    setInkId(m, 60 + i);
    scene.add(m);
  }
  // nearby boulders
  const rockMat = comicMat({ color: 0xc27347, hatch: 0.9, hatchFreq: 2.2, grime: 0.35, grimeFreq: 0.6 });
  for (let i = 0; i < 18; i++) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    const m = new THREE.Mesh(g, rockMat);
    const a = R() * Math.PI * 2, r = 22 + R() * 26;
    m.scale.set(1 + R() * 2.4, 0.8 + R() * 1.8, 1 + R() * 2.2);
    m.position.set(Math.cos(a) * r, -1.5, Math.sin(a) * r);
    m.rotation.set(R(), R() * 3, R());
    m.castShadow = true;
    setInkId(m, 90 + i);
    scene.add(m);
  }

  // ---------- arena platform ----------
  const F = H * 2 + 1.4;
  const floorMat = comicMat({ map: floorTexture(F), hatch: 1.0, hatchFreq: 3.2, grime: 0.0, spec: 0.12, specPow: 30 });
  const sideMat = comicMat({ map: platformSideTexture(), hatch: 0.8, hatchFreq: 3, grime: 0.2, grimeFreq: 0.8 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(F, 1.7, F), [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
  deck.position.y = -0.85;
  deck.receiveShadow = true;
  setInkId(deck, 1);
  group.add(deck);

  // painted lip around the deck edge
  const lipMat = comicMat({ color: 0xe0ac2c, hatch: 0.8, hatchFreq: 4, grime: 0.45, grimeFreq: 1.4, scratch: 0.6 });
  const lipGeo = [];
  for (const [w, d, x, z] of [[F + 0.5, 0.25, 0, -F / 2], [F + 0.5, 0.25, 0, F / 2], [0.25, F + 0.5, -F / 2, 0], [0.25, F + 0.5, F / 2, 0]]) {
    const b = new THREE.BoxGeometry(w, 0.22, d); b.translate(x, 0.05, z); lipGeo.push(b);
  }
  const lip = new THREE.Mesh(mergeGeometries(lipGeo), lipMat);
  lip.castShadow = lip.receiveShadow = true;
  setInkId(lip, 2);
  group.add(lip);

  // ---------- cover blocks ----------
  const crateMats = [
    comicMat({ map: crateTexture('#d77a2e', 'RR-07', 21), hatch: 1, hatchFreq: 5, grime: 0.25, grimeFreq: 1.2, spec: 0.15 }),
    comicMat({ map: crateTexture('#2f8c86', 'HX-21', 22), hatch: 1, hatchFreq: 5, grime: 0.25, grimeFreq: 1.2, spec: 0.15 }),
  ];
  const steelMat = comicMat({ color: 0x3c3f45, hatch: 1, hatchFreq: 7, grime: 0.4, grimeFreq: 1.8, scratch: 0.8, spec: 0.5 });
  const concreteMat = comicMat({ color: 0xcfc2ad, hatch: 1, hatchFreq: 4, grime: 0.7, grimeFreq: 0.9, scratch: 0.3 });
  const hazardBandTex = canvasTex(256, 64, (g, w, h) => hazard(g, 0, 0, w, h, 16, rng(31)), { repeat: [3, 1] });
  const bandMat = comicMat({ map: hazardBandTex, hatch: 0.8, hatchFreq: 5, grime: 0.3, grimeFreq: 1 });

  ARENA.blocks.forEach((b, bi) => {
    const blk = new THREE.Group();
    blk.position.set(b.x, 0, b.z);
    if (b.h > 2) {
      // stacked cargo crates with steel corner posts
      const ch = b.h / 2;
      for (let s = 0; s < 2; s++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2 - 0.04, ch - 0.04, b.hz * 2 - 0.04), crateMats[(bi + s) % 2]);
        crate.position.y = ch * s + ch / 2;
        crate.rotation.y = s ? (bi % 2 ? 0.07 : -0.06) : 0;
        crate.castShadow = crate.receiveShadow = true;
        blk.add(crate);
        const posts = [];
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const p = new THREE.BoxGeometry(0.16, ch, 0.16);
          p.translate(sx * (b.hx - 0.06), ch / 2, sz * (b.hz - 0.06));
          posts.push(p);
        }
        for (const yy of [0.06, ch - 0.06]) for (const [w, d, x, z] of [[b.hx * 2, 0.16, 0, -(b.hz - 0.06)], [b.hx * 2, 0.16, 0, b.hz - 0.06], [0.16, b.hz * 2, -(b.hx - 0.06), 0], [0.16, b.hz * 2, b.hx - 0.06, 0]]) {
          const r = new THREE.BoxGeometry(w, 0.14, d); r.translate(x, yy, z); posts.push(r);
        }
        const frame = new THREE.Mesh(mergeGeometries(posts), steelMat);
        frame.position.y = ch * s;
        frame.rotation.y = crate.rotation.y;
        frame.castShadow = true;
        blk.add(frame);
      }
    } else {
      // concrete jersey barrier with a painted hazard band
      const long = b.hx > b.hz ? b.hx * 2 : b.hz * 2;
      const wid = b.hx > b.hz ? b.hz * 2 : b.hx * 2;
      const shape = new THREE.Shape();
      const hw = wid / 2, top = wid * 0.18;
      shape.moveTo(-hw, 0); shape.lineTo(hw, 0); shape.lineTo(hw, 0.26); shape.lineTo(top * 1.4, 0.58);
      shape.lineTo(top, b.h); shape.lineTo(-top, b.h); shape.lineTo(-top * 1.4, 0.58); shape.lineTo(-hw, 0.26); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: long - 0.06, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
      geo.translate(0, 0, -(long - 0.06) / 2);
      const bar = new THREE.Mesh(geo, concreteMat);
      if (b.hx > b.hz) bar.rotation.y = Math.PI / 2;
      bar.castShadow = bar.receiveShadow = true;
      blk.add(bar);
      for (const sd of [-1, 1]) {
        const band = new THREE.Mesh(new THREE.PlaneGeometry(long - 0.2, 0.18), bandMat);
        band.position.set(0, 0.14, sd * (hw + 0.045));
        band.rotation.y = sd < 0 ? Math.PI : 0;
        const holder = new THREE.Group();
        holder.add(band);
        if (b.hx > b.hz) holder.rotation.y = Math.PI / 2;
        blk.add(holder);
      }
    }
    setInkId(blk, 10 + bi);
    group.add(blk);
  });

  // ---------- energy fence ----------
  const postGeo = new THREE.BoxGeometry(0.42, ARENA.wallH * 0.62, 0.42);
  postGeo.translate(0, ARENA.wallH * 0.31, 0);
  const postMat = comicMat({ map: canvasTex(128, 512, (g, w, h) => { hazard(g, 0, 0, w, h, 18, rng(77)); }), hatch: 1, hatchFreq: 6, grime: 0.4, grimeFreq: 1.5, scratch: 0.5 });
  const capGeo = new THREE.BoxGeometry(0.56, 0.3, 0.56);
  capGeo.translate(0, ARENA.wallH * 0.62 + 0.15, 0);
  const capMat = steelMat;
  const lampGeo = new THREE.BoxGeometry(0.3, 0.18, 0.3);
  lampGeo.translate(0, ARENA.wallH * 0.62 + 0.39, 0);
  const lampMat = glowMat(0xffa531, 2.2);
  const postSpots = [];
  const edge = H + 0.7, step = (edge * 2) / 5;
  for (let i = 0; i <= 5; i++) {
    const t = -edge + i * step;
    postSpots.push([t, -edge], [t, edge]);
    if (i > 0 && i < 5) postSpots.push([-edge, t], [edge, t]);
  }
  const mkInst = (geo, mat, id) => {
    const im = new THREE.InstancedMesh(geo, mat, postSpots.length);
    const d = new THREE.Object3D();
    postSpots.forEach(([x, z], i) => { d.position.set(x, 0, z); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.castShadow = true;
    im.userData.inkId = id;
    group.add(im);
    return im;
  };
  mkInst(postGeo, postMat, 3);
  mkInst(capGeo, capMat, 3);
  const lamps = mkInst(lampGeo, lampMat, 3);

  const fenceTex = hexFenceTexture();
  const fenceMat = new THREE.MeshBasicMaterial({
    map: fenceTex, color: 0x7fe6ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const walls = [];
  for (const [x, z, ry] of [[0, -edge, 0], [0, edge, Math.PI], [-edge, 0, Math.PI / 2], [edge, 0, -Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(edge * 2, ARENA.wallH * 0.62), fenceMat);
    m.position.set(x, ARENA.wallH * 0.31, z);
    m.rotation.y = ry;
    toFxLayer(m);
    group.add(m);
    walls.push(m);
  }

  // ---------- outside dressing ----------
  // floodlight towers
  const latticeMat = comicMat({ color: 0x48443f, hatch: 1, hatchFreq: 6, grime: 0.5, grimeFreq: 1.5, scratch: 0.5, spec: 0.3 });
  const lampFace = glowMat(0xfff1c4, 2.4);
  const towers = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const t = new THREE.Group();
    const parts = [];
    const hgt = 13, w = 1.1;
    for (const ox of [-w, w]) for (const oz of [-w, w]) {
      const l = new THREE.BoxGeometry(0.18, hgt, 0.18); l.translate(ox * 0.6, hgt / 2, oz * 0.6); parts.push(l);
    }
    for (let y = 1.2; y < hgt; y += 1.6) {
      for (const [a, b2] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
        const ax = a[0] * w * 0.6, az = a[1] * w * 0.6, bx = b2[0] * w * 0.6, bz = b2[1] * w * 0.6;
        const len = Math.hypot(bx - ax, bz - az);
        const br = new THREE.BoxGeometry(len, 0.09, 0.09);
        br.rotateY(-Math.atan2(bz - az, bx - ax));
        br.translate((ax + bx) / 2, y, (az + bz) / 2);
        parts.push(br);
      }
    }
    const plat = new THREE.BoxGeometry(3.2, 0.25, 1.6); plat.translate(0, hgt, 0); parts.push(plat);
    const lattice = new THREE.Mesh(mergeGeometries(parts), latticeMat);
    lattice.castShadow = true;
    t.add(lattice);
    const head = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.6), latticeMat);
      box.position.set((k - 1) * 0.95, hgt + 0.75, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), lampFace);
      face.position.set((k - 1) * 0.95, hgt + 0.75, 0.31);
      head.add(box, face);
    }
    head.lookAt(new THREE.Vector3(-sx * 20, -6, -sz * 20));
    t.add(head);
    t.position.set(sx * (H + 6), -1.7, sz * (H + 6));
    t.lookAt(0, -1.7, 0);
    setInkId(t, 20 + towers.length);
    scene.add(t);
    towers.push({ face: lampFace });
  }

  // billboard behind the red corner
  const board = new THREE.Group();
  const boardMat = comicMat({ map: posterTexture(), hatch: 0.6, hatchFreq: 2, grime: 0.2, grimeFreq: 0.6 });
  const face = new THREE.Mesh(new THREE.BoxGeometry(13, 7.3, 0.35), [latticeMat, latticeMat, latticeMat, latticeMat, boardMat, latticeMat]);
  face.position.y = 10.5;
  const legs = [];
  for (const ox of [-4.2, 4.2]) { const l = new THREE.BoxGeometry(0.45, 10.5, 0.45); l.translate(ox, 5.25, -0.4); legs.push(l); }
  const legM = new THREE.Mesh(mergeGeometries(legs), latticeMat);
  board.add(face, legM);
  board.position.set(-3, -1.7, -(H + 13));
  board.rotation.y = 0.12;
  board.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  setInkId(board, 30);
  scene.add(board);

  // scrap piles + barrels
  const rustMat = comicMat({ color: 0x9a4f2a, hatch: 1, hatchFreq: 4, grime: 0.6, grimeFreq: 1.4, scratch: 0.4 });
  const tireMat = comicMat({ color: 0x2b2624, hatch: 1, hatchFreq: 6, grime: 0.3, grimeFreq: 2 });
  const barrelMats = [comicMat({ color: 0xc7382d, hatch: 1, hatchFreq: 6, grime: 0.5, grimeFreq: 1.6, scratch: 0.6, spec: 0.3 }),
    comicMat({ color: 0xe0b02f, hatch: 1, hatchFreq: 6, grime: 0.5, grimeFreq: 1.6, scratch: 0.6, spec: 0.3 })];
  const pileSpots = [[-1, -0.35], [1, -0.55], [-1, 0.6], [1, 0.42], [-0.3, 1], [0.55, -1], [-0.6, -1], [0.25, 1]];
  pileSpots.forEach(([fx, fz], pi) => {
    const pile = new THREE.Group();
    const steel = [], rust = [], tires = [];
    for (let k = 0; k < 7; k++) {
      if (R() < 0.5) {
        const g = new THREE.BoxGeometry(0.4 + R() * 2.6, 0.25 + R() * 0.6, 0.3 + R() * 1.2);
        g.rotateY(R() * Math.PI); g.rotateZ((R() - 0.5) * 0.7);
        g.translate((R() - 0.5) * 2.4, R() * 0.7, (R() - 0.5) * 2.4);
        (R() < 0.5 ? steel : rust).push(g);
      } else {
        const g = new THREE.TorusGeometry(0.42, 0.18, 6, 12);
        g.rotateX(Math.PI / 2 + (R() - 0.5) * 0.9);
        g.translate((R() - 0.5) * 2.2, 0.18 + k * 0.12, (R() - 0.5) * 2.2);
        tires.push(g);
      }
    }
    if (steel.length) pile.add(new THREE.Mesh(mergeGeometries(steel), steelMat));
    if (rust.length) pile.add(new THREE.Mesh(mergeGeometries(rust), rustMat));
    if (tires.length) pile.add(new THREE.Mesh(mergeGeometries(tires), tireMat));
    for (let k = 0; k < 2; k++) {
      const bg = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14);
      const brl = new THREE.Mesh(bg, barrelMats[(pi + k) % 2]);
      brl.position.set((R() - 0.5) * 3, 0.57, (R() - 0.5) * 3);
      if (R() < 0.3) { brl.rotation.z = Math.PI / 2; brl.position.y = 0.42; }
      pile.add(brl);
    }
    pile.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    pile.position.set(fx * (H + 4.5), -1.7, fz * (H + 4.5));
    setInkId(pile, 32 + pi);
    scene.add(pile);
  });

  // ---------- drifting dust (no ink) ----------
  const DUST = 420;
  const dpos = new Float32Array(DUST * 3);
  const dvel = [];
  for (let i = 0; i < DUST; i++) {
    dpos[i * 3] = (R() - 0.5) * 70; dpos[i * 3 + 1] = R() * 9; dpos[i * 3 + 2] = (R() - 0.5) * 70;
    dvel.push(0.6 + R() * 1.4);
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dustTex = canvasTex(32, 32, (g) => {
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,240,210,0.9)'); grd.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  });
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ map: dustTex, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false, color: 0xffe7c2 }));
  toFxLayer(dust);
  scene.add(dust);

  let t = 0;
  const update = (dt) => {
    t += dt;
    fenceTex.offset.y -= dt * 0.05;
    clouds.rotation.y += dt * 0.0035;
    lampMat.color.setRGB(2.2, 1.1 + Math.sin(t * 6) * 0.25, 0.25);
    const p = dgeo.attributes.position;
    for (let i = 0; i < DUST; i++) {
      let x = p.getX(i) + dvel[i] * dt, y = p.getY(i) + Math.sin(t * 0.7 + i) * 0.004;
      if (x > 35) x = -35;
      p.setX(i, x); p.setY(i, y);
    }
    p.needsUpdate = true;
  };

  return {
    group,
    sun,
    colliders: { half: H, blocks: ARENA.blocks },
    update,
    setWallPulse: (k) => { fenceMat.opacity = 0.22 + k * 0.3; },
  };
}
