// ============ final comic grade: split-tone, paper grain, action lines, impact frame ============
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function makeGradePass() {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
      uSat: { value: 1.2 },
      uCon: { value: 1.1 },
      uVig: { value: 0.42 },
      uGrain: { value: 0.035 },
      uPunch: { value: 0 },   // action lines (knockdowns, KOs, big hits)
      uFlash: { value: 0 },   // white impact frame
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uTime, uAspect, uSat, uCon, uVig, uGrain, uPunch, uFlash;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453123); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));

        // saturation + gentle S-curve
        col = mix(vec3(l), col, uSat);
        col = clamp((col - 0.5) * uCon + 0.5, 0.0, 1.0);

        // split tone: cool teal shadows, warm sunny highlights
        vec3 shadowTint = vec3(0.86, 0.98, 1.06);
        vec3 lightTint = vec3(1.05, 1.0, 0.92);
        col *= mix(shadowTint, lightTint, smoothstep(0.15, 0.75, l));

        // vignette (warm, printed)
        vec2 d = vUv - 0.5;
        float r2 = dot(d * vec2(uAspect / 1.6, 1.0), d * vec2(uAspect / 1.6, 1.0));
        col *= 1.0 - uVig * smoothstep(0.08, 0.55, r2) * vec3(1.0, 1.04, 1.12);

        // manga action lines from the frame edge
        if (uPunch > 0.01) {
          float ang = atan(d.y, d.x * uAspect);
          float rad = length(d * vec2(uAspect, 1.0));
          float k = (ang + 3.14159) / 6.28318 * 120.0;
          float seg = floor(k);
          float rnd = hash(seg * 1.7 + floor(uTime * 24.0) * 3.1);
          float f = abs(fract(k) - 0.5);
          float streak = step(f, 0.08 + rnd * 0.2) * step(0.45, rnd);
          streak *= smoothstep(0.42 + rnd * 0.25, 0.95, rad);
          col = mix(col, vec3(0.07, 0.045, 0.035), streak * clamp(uPunch, 0.0, 1.0) * 0.9);
        }

        // paper: fine grain + faint fibre blotches
        float grain = hash2(vUv * (vec2(1730.0, 970.0) + fract(uTime) * 3.0)) - 0.5;
        float fibre = hash2(floor(vUv * vec2(260.0, 150.0))) - 0.5;
        col += (grain * uGrain + fibre * uGrain * 0.35) * (1.0 - l * 0.5);

        // impact frame
        col = mix(col, vec3(1.0, 0.98, 0.9), uFlash);

        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
