// ============ the Holosseum arena — Night City edition ============
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ARENA } from './config.js';

const NEONS = [0xff2d96, 0x41e8ff, 0xffe34b, 0x7dff3a, 0xc44dff];
const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789';

function gridTexture(emissiveOnly) {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = emissiveOnly ? '#000000' : '#070b18';
  g.fillRect(0, 0, S, S);
  if (!emissiveOnly) {
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${8 + Math.random() * 10 | 0}, ${12 + Math.random() * 14 | 0}, ${28 + Math.random() * 18 | 0}, 0.5)`;
      const x = Math.floor(Math.random() * 8) * (S / 8), y = Math.floor(Math.random() * 8) * (S / 8);
      g.fillRect(x, y, S / 8, S / 8);
    }
  }
  const cells = 16, w = S / cells;
  // dual-tone grid: cyan one way, magenta the other
  g.lineWidth = 2;
  g.strokeStyle = emissiveOnly ? 'rgba(70, 225, 255, 0.95)' : 'rgba(70, 200, 255, 0.28)';
  for (let i = 0; i <= cells; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, S); g.stroke(); }
  g.strokeStyle = emissiveOnly ? 'rgba(255, 45, 150, 0.8)' : 'rgba(255, 45, 150, 0.22)';
  for (let i = 0; i <= cells; i++) { g.beginPath(); g.moveTo(0, i * w); g.lineTo(S, i * w); g.stroke(); }
  // center emblem — hot magenta rings + cyan cross
  g.strokeStyle = emissiveOnly ? 'rgba(255, 60, 170, 1)' : 'rgba(255, 60, 170, 0.4)';
  g.lineWidth = 5;
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.18, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.06, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = emissiveOnly ? 'rgba(120, 240, 255, 1)' : 'rgba(120, 240, 255, 0.4)';
  g.beginPath(); g.moveTo(S / 2 - S * 0.24, S / 2); g.lineTo(S / 2 + S * 0.24, S / 2); g.stroke();
  g.beginPath(); g.moveTo(S / 2, S / 2 - S * 0.24); g.lineTo(S / 2, S / 2 + S * 0.24); g.stroke();
  // border frame
  g.lineWidth = 10;
  g.strokeStyle = emissiveOnly ? 'rgba(90, 235, 255, 1)' : 'rgba(90, 220, 255, 0.5)';
  g.strokeRect(6, 6, S - 12, S - 12);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function wallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  g.lineWidth = 1;
  for (let y = 0; y < 128; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x < 256; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 2);
  return t;
}

function signTexture(color, chars) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 416;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 416);
  const col = '#' + new THREE.Color(color).getHexString();
  g.strokeStyle = col;
  g.lineWidth = 4;
  g.strokeRect(6, 6, 116, 404);
  g.font = '900 86px "Hiragino Sans", sans-serif';
  g.textAlign = 'center';
  g.fillStyle = col;
  g.shadowColor = col;
  g.shadowBlur = 22;
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], 64, 105 + i * 98);
  }
  return new THREE.CanvasTexture(c);
}

export function buildArena(G) {
  const { scene } = G;
  const H = ARENA.half;
  const group = new THREE.Group();
  scene.add(group);

  // ---------- lights: anime cross-light ----------
  const hemi = new THREE.HemisphereLight(0x3a3f78, 0x05050e, 0.5);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xb8ccff, 1.9);
  key.position.set(14, 22, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -18; key.shadow.camera.right = 18;
  key.shadow.camera.top = 18; key.shadow.camera.bottom = -18;
  key.shadow.camera.far = 60;
  key.shadow.normalBias = 0.03;
  scene.add(key);
  const rimMag = new THREE.DirectionalLight(0xff2d96, 1.7);   // hot magenta backlight
  rimMag.position.set(-10, 8, -16);
  scene.add(rimMag);
  const rimCyan = new THREE.DirectionalLight(0x35e0ff, 1.0);  // cyan counter-rim
  rimCyan.position.set(14, 5, 12);
  scene.add(rimCyan);
  const cornerA = new THREE.PointLight(0x41e8ff, 20, 28, 1.6);
  cornerA.position.set(-H, 3.5, -H);
  scene.add(cornerA);
  const cornerB = new THREE.PointLight(0xff2d96, 20, 28, 1.6);
  cornerB.position.set(H, 3.5, H);
  scene.add(cornerB);

  scene.fog = new THREE.FogExp2(0x030310, 0.012);

  // ---------- floor stack: base box + mirror + grid skin ----------
  const F = H * 2 + 1.4;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(F + 1.6, 1.6, F + 1.6),
    new THREE.MeshStandardMaterial({ color: 0x090e1f, metalness: 0.7, roughness: 0.45 })
  );
  base.position.y = -0.81;
  base.receiveShadow = true;
  group.add(base);

  const rimGlow = new THREE.Mesh(
    new THREE.BoxGeometry(F + 1.7, 0.18, F + 1.7),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2d96, emissiveIntensity: 1.6 })
  );
  rimGlow.position.y = -0.12;
  group.add(rimGlow);

  const mirror = new Reflector(new THREE.PlaneGeometry(F, F), {
    textureWidth: 1024, textureHeight: 1024, color: 0x3a4250, clipBias: 0.004,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.0;
  group.add(mirror);
  G.mirror = mirror;

  const floorSkin = new THREE.Mesh(
    new THREE.PlaneGeometry(F, F),
    new THREE.MeshStandardMaterial({
      map: gridTexture(false), emissiveMap: gridTexture(true),
      emissive: 0xffffff, emissiveIntensity: 0.62,
      color: 0x0b1124, metalness: 0.5, roughness: 0.55,
      transparent: true, opacity: 0.84,
    })
  );
  floorSkin.rotation.x = -Math.PI / 2;
  floorSkin.position.y = 0.012;
  floorSkin.receiveShadow = true;
  group.add(floorSkin);

  // ---------- cover blocks ----------
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x10162e, metalness: 0.75, roughness: 0.35 });
  let blockIdx = 0;
  for (const b of ARENA.blocks) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2, b.h, b.hz * 2), blockMat);
    m.position.set(b.x, b.h / 2, b.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    // glowing top frame — alternating pink / cyan
    const frameColor = blockIdx++ % 2 === 0 ? 0x41e8ff : 0xff2d96;
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: frameColor, emissiveIntensity: 1.6 });
    const bar = (w, d, dx, dz) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), edgeMat);
      e.position.set(b.x + dx, b.h + 0.03, b.z + dz);
      group.add(e);
    };
    bar(b.hx * 2 + 0.1, 0.08, 0, -b.hz); bar(b.hx * 2 + 0.1, 0.08, 0, b.hz);
    bar(0.08, b.hz * 2 + 0.1, -b.hx, 0); bar(0.08, b.hz * 2 + 0.1, b.hx, 0);
  }

  // ---------- energy walls: cyan + magenta pairs ----------
  const wallTex = wallTexture();
  const walls = [];
  const wallGeo = new THREE.PlaneGeometry(F, ARENA.wallH);
  const wallDefs = [
    { x: 0, z: -H - 0.7, ry: 0, color: 0x41e8ff },
    { x: 0, z: H + 0.7, ry: Math.PI, color: 0x41e8ff },
    { x: -H - 0.7, z: 0, ry: Math.PI / 2, color: 0xff2d96 },
    { x: H + 0.7, z: 0, ry: -Math.PI / 2, color: 0xff2d96 },
  ];
  for (const w of wallDefs) {
    const m = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({
      map: wallTex, transparent: true, opacity: 0.11, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, color: w.color, fog: false,
    }));
    m.position.set(w.x, ARENA.wallH / 2, w.z);
    m.rotation.y = w.ry;
    group.add(m);
    walls.push(m);
  }
  // neon tube corner pylons
  const postMat = new THREE.MeshStandardMaterial({ color: 0x0c1224, metalness: 0.8, roughness: 0.3 });
  let postIdx = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * (H + 1.1), pz = sz * (H + 1.1);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, ARENA.wallH + 0.6, 8), postMat);
    p.position.set(px, (ARENA.wallH + 0.6) / 2, pz);
    p.castShadow = true;
    group.add(p);
    const neonColor = postIdx++ % 2 === 0 ? 0xff2d96 : 0x41e8ff;
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: neonColor, emissiveIntensity: 2.2 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, ARENA.wallH + 0.3, 6), tubeMat);
    tube.position.set(px - sx * 0.18, (ARENA.wallH + 0.3) / 2, pz - sz * 0.18);
    group.add(tube);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), tubeMat);
    tip.position.set(px, ARENA.wallH + 0.72, pz);
    group.add(tip);
  }

  // ---------- skybox: night void with hot horizon ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform float uTime;
      void main(){
        vec3 d = normalize(vP);
        float h = d.y * 0.5 + 0.5;
        vec3 deep = vec3(0.004, 0.005, 0.022);
        vec3 mid  = vec3(0.035, 0.018, 0.10);
        vec3 col = mix(deep, mid, smoothstep(0.0, 0.65, h));
        // hot magenta horizon
        float band = exp(-pow((d.y - 0.03) * 9.0, 2.0));
        float swirl = 0.5 + 0.5 * sin(atan(d.z, d.x) * 3.0 + uTime * 0.12);
        col += vec3(0.20, 0.03, 0.135) * band * (0.55 + 0.45 * swirl);
        // razor-thin orange line at the horizon
        float line = exp(-pow((d.y - 0.012) * 60.0, 2.0));
        col += vec3(0.55, 0.18, 0.03) * line;
        // cyan counter-glow low
        float band2 = exp(-pow((d.y + 0.22) * 5.5, 2.0));
        col += vec3(0.02, 0.10, 0.13) * band2;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), skyMat);
  scene.add(sky);

  // ---------- synthwave sun behind the enemy side ----------
  const sunMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float y = vUv.y;
        vec3 top = vec3(1.0, 0.83, 0.22);
        vec3 midc = vec3(1.0, 0.22, 0.42);
        vec3 bot = vec3(0.62, 0.08, 0.72);
        vec3 col = mix(bot, mix(midc, top, smoothstep(0.45, 1.0, y)), smoothstep(0.0, 0.6, y));
        float slit = 1.0;
        if (y < 0.5) {
          float w = mix(0.62, 0.12, y / 0.5);
          slit = step(w, fract(y * 16.0 + uTime * 0.22));
        }
        float edge = smoothstep(1.0, 0.9, r);
        gl_FragColor = vec4(col * 1.2, edge * slit * 0.62);
      }`,
  });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(52, 48), sunMat);
  sun.position.set(0, 12, -215);
  scene.add(sun);

  // ---------- floating neon signs ----------
  const signs = [];
  for (let i = 0; i < 9; i++) {
    const color = NEONS[i % NEONS.length];
    let chars = '';
    const n = 3 + Math.floor(Math.random() * 2);
    for (let j = 0; j < n; j++) chars += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    const tex = signTexture(color, chars);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 6.8),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0.85 })
    );
    const a = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
    const r = 26 + Math.random() * 26;
    m.position.set(Math.cos(a) * r, 2 + Math.random() * 13, Math.sin(a) * r);
    m.lookAt(0, m.position.y * 0.7, 0);
    scene.add(m);
    signs.push({ mesh: m, base: 0.7 + Math.random() * 0.3, freq: 2 + Math.random() * 5, ph: Math.random() * 9, drop: 0 });
  }

  // ---------- stars / dust ----------
  const starGeo = new THREE.BufferGeometry();
  const starN = 1100, sp = new Float32Array(starN * 3), sc = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const r = 120 + Math.random() * 140;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(Math.random() * 2 - 1);
    sp[i * 3] = r * Math.sin(ph) * Math.cos(th);
    sp[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.7 - 14;
    sp[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const c = new THREE.Color().setHSL(Math.random(), 0.85, 0.6 + Math.random() * 0.3);
    sc[i * 3] = c.r; sc[i * 3 + 1] = c.g; sc[i * 3 + 2] = c.b;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 0.55, vertexColors: true, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, sizeAttenuation: true,
  }));
  scene.add(stars);

  // ---------- giant holo rings ----------
  const holoRings = [];
  const ringDefs = [
    { r: 46, tilt: 0.5, speed: 0.05, color: 0xff2d96, op: 0.12 },
    { r: 74, tilt: -0.3, speed: -0.03, color: 0x41e8ff, op: 0.1 },
    { r: 105, tilt: 0.15, speed: 0.018, color: 0xffe34b, op: 0.06 },
  ];
  for (const rd of ringDefs) {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(rd.r, 0.35, 8, 120),
      new THREE.MeshBasicMaterial({ color: rd.color, transparent: true, opacity: rd.op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    m.rotation.x = Math.PI / 2 + rd.tilt;
    m.position.y = 6;
    scene.add(m);
    holoRings.push({ mesh: m, speed: rd.speed });
  }

  // ---------- drifting hex panels, multicolor ----------
  const hexGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.08, 6);
  const hexMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const hexes = new THREE.InstancedMesh(hexGeo, hexMat, 34);
  const hexData = [];
  const dummy = new THREE.Object3D();
  const hc = new THREE.Color();
  for (let i = 0; i < 34; i++) {
    const r = 30 + Math.random() * 60;
    const a = Math.random() * Math.PI * 2;
    hexData.push({ x: Math.cos(a) * r, y: -6 + Math.random() * 30, z: Math.sin(a) * r, ph: Math.random() * 9, rs: (Math.random() - 0.5) * 0.4 });
    hexes.setColorAt(i, hc.set(NEONS[i % NEONS.length]));
  }
  scene.add(hexes);

  let t = 0;
  const update = (dt) => {
    t += dt;
    skyMat.uniforms.uTime.value = t;
    sunMat.uniforms.uTime.value = t;
    stars.rotation.y += dt * 0.004;
    for (const hr of holoRings) hr.mesh.rotation.z += hr.speed * dt;
    for (let i = 0; i < hexData.length; i++) {
      const h = hexData[i];
      dummy.position.set(h.x, h.y + Math.sin(t * 0.4 + h.ph) * 1.6, h.z);
      dummy.rotation.set(0.3, t * h.rs, 0.1);
      dummy.updateMatrix();
      hexes.setMatrixAt(i, dummy.matrix);
    }
    hexes.instanceMatrix.needsUpdate = true;
    for (const w of walls) { w.material.map.offset.y -= dt * 0.06; }
    rimGlow.material.emissiveIntensity = 1.4 + Math.sin(t * 2.2) * 0.35;
    // neon sign flicker
    for (const s of signs) {
      if (s.drop > 0) { s.drop -= dt; s.mesh.material.opacity = 0.1; continue; }
      if (Math.random() < 0.004) s.drop = 0.06 + Math.random() * 0.1;
      s.mesh.material.opacity = s.base * (0.8 + 0.2 * Math.sin(t * s.freq + s.ph));
    }
  };

  return {
    group,
    colliders: { half: H, blocks: ARENA.blocks },
    update,
    setWallPulse: (k) => { for (const w of walls) w.material.opacity = 0.11 + k * 0.2; },
  };
}
