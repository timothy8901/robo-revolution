// ============ final grade: chroma split, sat/contrast, glitch, grain ============
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function makeGradePass() {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uGlitch: { value: 0 },
      uAberr: { value: 0.0022 },
      uSat: { value: 1.34 },
      uCon: { value: 1.14 },
      uVig: { value: 0.5 },
      uGrain: { value: 0.045 },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uTime, uGlitch, uAberr, uSat, uCon, uVig, uGrain, uFlash;
      varying vec2 vUv;

      float hash(float n) { return fract(sin(n) * 43758.5453123); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      void main() {
        vec2 uv = vUv;

        // glitch: horizontal band displacement + block tear
        if (uGlitch > 0.003) {
          float t = floor(uTime * 24.0);
          float band = floor(uv.y * 28.0);
          float h = hash(band * 7.31 + t * 0.713);
          float tear = step(1.0 - 0.35 * uGlitch, h);
          uv.x += (h - 0.5) * 0.12 * uGlitch * tear;
          // occasional vertical jump
          float vj = hash(t * 1.37);
          uv.y += (vj - 0.5) * 0.02 * uGlitch * step(0.8, vj);
        }

        vec2 d = uv - 0.5;
        float r2 = dot(d, d);
        float ab = uAberr * (1.0 + uGlitch * 7.0);

        // radial RGB split
        vec3 col;
        col.r = texture2D(tDiffuse, uv + d * (ab * 2.0 + ab * r2 * 6.0)).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - d * (ab * 2.0 + ab * r2 * 6.0)).b;

        // saturation
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat);

        // contrast S-curve + crushed blacks
        col = clamp((col - 0.5) * uCon + 0.5, 0.0, 1.0);
        col = pow(col, vec3(1.06));

        // vignette
        col *= 1.0 - uVig * r2 * 1.7;

        // impact frame: hard white flash
        col = mix(col, vec3(1.0), uFlash);

        // grain
        col += (hash2(uv * (1.0 + fract(uTime) * 9.0)) - 0.5) * uGrain * (1.0 - l * 0.6);

        gl_FragColor = vec4(col, 1.0);
      }`,
  };
  return new ShaderPass(shader);
}
