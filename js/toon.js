// ============ comic cel material: hard bands, hatching, painted grime, glints ============
// Every lit surface in the game uses comicMat(). It is MeshToonMaterial (so shadows, fog,
// hemisphere fill and the toon ramp all come from three.js) with extra shader code injected:
//   - object-space triplanar cross-hatching that only appears where the surface is in shadow
//   - painted grime blotches, ink speckles and light paint scratches (procedural, no textures)
//   - a hard-edged "painted" specular glint and a soft rim
// The black ink LINES are not drawn here: they come from the screen-space ink pass (ink.js).
import * as THREE from 'three';

// objects on this layer are drawn in the colour pass but skipped by the ink prepass
export const FX_LAYER = 1;

// uniforms shared by every comic material (one object, updated once per frame)
export const COMIC = {
  uSunView: { value: new THREE.Vector3(0, 1, 0) }, // sun direction in VIEW space
  uSunStrength: { value: 3.0 },                    // sun intensity * luminance(colour)
};

let _ramp = null;
// 3-tone ramp: shadow (dotNL<0) / terminator band (0..0.22) / lit
export function toonRamp() {
  if (_ramp) return _ramp;
  const v = [0, 0, 0, 0, 0, 0, 0, 0, 120, 120, 255, 255, 255, 255, 255, 255];
  const data = new Uint8Array(v.length * 4);
  v.forEach((x, i) => { data[i * 4] = x; data[i * 4 + 1] = x; data[i * 4 + 2] = x; data[i * 4 + 3] = 255; });
  _ramp = new THREE.DataTexture(data, v.length, 1, THREE.RGBAFormat);
  _ramp.minFilter = _ramp.magFilter = THREE.NearestFilter;
  _ramp.generateMipmaps = false;
  _ramp.needsUpdate = true;
  return _ramp;
}

const NOISE_GLSL = /* glsl */`
  float cm_h3(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float cm_noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cm_h3(i), cm_h3(i + vec3(1,0,0)), f.x), mix(cm_h3(i + vec3(0,1,0)), cm_h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(cm_h3(i + vec3(0,0,1)), cm_h3(i + vec3(1,0,1)), f.x), mix(cm_h3(i + vec3(0,1,1)), cm_h3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float cm_fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * cm_noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // anti-aliased parallel lines along direction d; fades out when lines get sub-pixel
  float cm_lines(vec2 uv, vec2 d, float width) {
    float v = dot(uv, d);
    float w = fwidth(v);
    float f = abs(fract(v) - 0.5);
    float line = 1.0 - smoothstep(width - w, width + w, f);
    return line * (1.0 - smoothstep(0.18, 0.45, w));
  }
`;

/**
 * Create a comic cel-shaded material.
 * opts: color, map, emissive, hatch (0..1), hatchFreq (lines per unit), grime (0..1), grimeFreq,
 *       grimeColor, scratch (0..1), spec (0..1), specPow, rim (0..1), rimColor, side, fog,
 *       vertexColors, transparent, opacity
 */
export function comicMat(opts = {}) {
  const m = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    gradientMap: toonRamp(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: !!opts.vertexColors,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
  });
  if (opts.fog === false) m.fog = false;
  const u = {
    uHatch: { value: opts.hatch ?? 1.0 },
    uHatchFreq: { value: opts.hatchFreq ?? 10.0 },
    uGrime: { value: opts.grime ?? 0.3 },
    uGrimeFreq: { value: opts.grimeFreq ?? 2.0 },
    uGrimeColor: { value: new THREE.Color(opts.grimeColor ?? 0x4a3a2c) },
    uScratch: { value: opts.scratch ?? 0.0 },
    uSpec: { value: opts.spec ?? 0.0 },
    uSpecPow: { value: opts.specPow ?? 48.0 },
    uRim: { value: opts.rim ?? 0.12 },
    uRimColor: { value: new THREE.Color(opts.rimColor ?? 0xfff1d6) },
  };
  m.userData.comic = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, COMIC);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCmPos;\nvarying vec3 vCmNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCmPos = position;\nvCmNrm = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCmPos; varying vec3 vCmNrm;
        uniform vec3 uSunView; uniform float uSunStrength;
        uniform float uHatch, uHatchFreq, uGrime, uGrimeFreq, uScratch, uSpec, uSpecPow, uRim;
        uniform vec3 uGrimeColor, uRimColor;
        ${NOISE_GLSL}`)
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          // how lit is this pixel by the sun? (0 shadow .. 1 fully lit), from the toon direct term
          float cmBase = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.004);
          float cmLit = clamp(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)) / cmBase * 3.14159 / max(uSunStrength, 0.01), 0.0, 1.0);
          float cmShade = 1.0 - cmLit;

          // painted grime + ink speckles + light scratches (object space)
          vec3 gp = vCmPos * uGrimeFreq;
          float g = cm_fbm(gp);
          float grime = smoothstep(0.5, 0.74, g) * uGrime;
          outgoingLight = mix(outgoingLight, outgoingLight * uGrimeColor * 1.6, grime * 0.55);
          float speck = smoothstep(0.88, 0.93, cm_noise(gp * 7.3)) * uGrime;
          outgoingLight *= 1.0 - speck * 0.6;
          float scr = cm_noise(vec3(gp.x * 11.0, gp.y * 1.3, gp.z * 11.0));
          float scratch = smoothstep(0.93, 0.97, 1.0 - abs(scr * 2.0 - 1.0)) * smoothstep(0.55, 0.7, cm_noise(gp * 1.7 + 4.0)) * uScratch;
          outgoingLight = mix(outgoingLight, vec3(0.92, 0.88, 0.8) * max(cmLit, 0.45), scratch * 0.8);

          // triplanar cross-hatching in the shadows
          vec3 an = abs(normalize(vCmNrm));
          vec3 w = pow(an, vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
          vec3 hp = vCmPos * uHatchFreq;
          float h1 = cm_lines(hp.zy, vec2(0.7071, 0.7071), 0.17) * w.x
                   + cm_lines(hp.xz, vec2(0.7071, 0.7071), 0.17) * w.y
                   + cm_lines(hp.xy, vec2(0.7071, 0.7071), 0.17) * w.z;
          float h2 = cm_lines(hp.zy, vec2(-0.7071, 0.7071), 0.15) * w.x
                   + cm_lines(hp.xz, vec2(-0.7071, 0.7071), 0.15) * w.y
                   + cm_lines(hp.xy, vec2(-0.7071, 0.7071), 0.15) * w.z;
          float hatch = max(h1 * smoothstep(0.42, 0.62, cmShade), h2 * smoothstep(0.8, 0.97, cmShade)) * uHatch;
          outgoingLight *= 1.0 - hatch * 0.55;

          // hard painted glint + rim
          vec3 cmV = normalize(vViewPosition);
          vec3 cmH = normalize(uSunView + cmV);
          float sp = pow(max(dot(normal, cmH), 0.0), uSpecPow);
          outgoingLight += vec3(1.0, 0.97, 0.9) * smoothstep(0.5, 0.56, sp) * cmLit * uSpec;
          float rimF = pow(1.0 - clamp(dot(normal, cmV), 0.0, 1.0), 3.0);
          outgoingLight += uRimColor * smoothstep(0.35, 0.65, rimF) * uRim * (0.35 + 0.65 * cmLit);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'comic-v1';
  return m;
}

// flat unlit colour that still takes part in ink lines (glowing visors, lamp faces, fire cores)
export function glowMat(color, intensity = 1.6) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: true });
}

// assign one ink id to a whole object (ids < 255). Same id = no thick silhouette between parts.
export function setInkId(obj, id) {
  obj.traverse((o) => { o.userData.inkId = id; });
}

// move an object (recursively) to the FX layer: visible, but no ink lines
export function toFxLayer(obj) {
  obj.traverse((o) => o.layers.set(FX_LAYER));
}

// a canvas texture drawn by a callback (used for painted decals, signs, sky art)
export function canvasTex(w, h, draw, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// a seeded RNG so the hand-placed world looks the same every run
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
