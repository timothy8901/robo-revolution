// ============ comic ink lines: normal/id/depth prepass + edge-detect composite ============
// The look relies on two line weights, like hand-inked comics:
//   - THICK outer silhouettes wherever the per-object ink id changes (robot vs floor vs sky)
//   - THIN interior lines at creases (normal changes) and depth steps inside one object
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const idMaterial = new THREE.ShaderMaterial({
  uniforms: { uId: { value: 0 } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    #include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      vN = normalize(transformedNormal);
    }`,
  fragmentShader: /* glsl */`
    uniform float uId;
    varying vec3 vN;
    void main() {
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
      gl_FragColor = vec4(n * 0.5 + 0.5, uId / 255.0);
    }`,
});
// per-object id (set on the mesh, or inherited from setInkId on a group)
idMaterial.onBeforeRender = function (renderer, scene, camera, geometry, object) {
  const id = object.userData.inkId ?? (40 + (object.id % 200));
  if (this.uniforms.uId.value !== id) { this.uniforms.uId.value = id; this.uniformsNeedUpdate = true; }
};

export class InkPrepass extends Pass {
  constructor(scene, camera, w, h) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.clear = false;
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.FloatType;
    this.target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, depthTexture,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this._c = new THREE.Color();
    this._hidden = [];
  }

  setSize(w, h) { this.target.setSize(w, h); }

  render(renderer) {
    const scene = this.scene, cam = this.camera;
    const oldOverride = scene.overrideMaterial, oldBg = scene.background, oldMask = cam.layers.mask;
    const oldAuto = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(this._c);
    const oldAlpha = renderer.getClearAlpha();

    scene.overrideMaterial = idMaterial;
    scene.background = null;
    cam.layers.set(0);
    // sprites, particles and lines never belong in the ink buffer
    const hidden = this._hidden;
    hidden.length = 0;
    scene.traverseVisible((o) => {
      if ((o.isSprite || o.isPoints || o.isLine) && o.layers.test(cam.layers)) { o.visible = false; hidden.push(o); }
    });
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x8080ff, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    for (const o of hidden) o.visible = true;

    scene.overrideMaterial = oldOverride;
    scene.background = oldBg;
    cam.layers.mask = oldMask;
    renderer.shadowMap.autoUpdate = oldAuto;
    renderer.setClearColor(this._c, oldAlpha);
  }

  dispose() { this.target.dispose(); }
}

export function makeInkPass(prepass, camera) {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tNormal: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uThick: { value: 1.0 },
      uInk: { value: new THREE.Color(0x120b08) },
      uFarInk: { value: new THREE.Color(0x8a6a58) },
      uStrength: { value: 1.0 },
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      #include <packing>
      uniform sampler2D tDiffuse, tNormal, tDepth;
      uniform vec2 uTexel;
      uniform float uNear, uFar, uThick, uStrength;
      uniform vec3 uInk, uFarInk;
      varying vec2 vUv;

      float viewDepth(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }

      void main() {
        vec4 col = texture2D(tDiffuse, vUv);
        vec4 nC = texture2D(tNormal, vUv);
        float dC = viewDepth(vUv);
        vec3 NC = normalize(nC.xyz * 2.0 - 1.0);
        bool sky = dC > uFar * 0.97;

        // lines are a little heavier up close, like a brush pressing harder
        float closeness = 1.0 - smoothstep(3.0, 45.0, dC);
        float r = uThick * mix(0.8, 1.3, closeness);
        float grazing = 1.0 - clamp(abs(NC.z), 0.0, 1.0);

        float eN = 0.0, eD = 0.0, eI = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398;
          vec2 dir = vec2(cos(a), sin(a)) * uTexel;
          vec2 uv1 = vUv + dir * r;
          vec4 n1 = texture2D(tNormal, uv1);
          float d1 = viewDepth(uv1);
          eN = max(eN, 1.0 - dot(NC, normalize(n1.xyz * 2.0 - 1.0)));
          eD = max(eD, abs(d1 - dC) / max(min(d1, dC), 0.1));
          vec2 uv2 = vUv + dir * r * 2.1;
          float id2 = texture2D(tNormal, uv2).a;
          eI += step(0.6 / 255.0, abs(id2 - nC.a));
        }
        float edgeI = clamp(eI * 0.45, 0.0, 1.0);                      // thick silhouettes
        float edgeN = smoothstep(0.28, 0.55, eN) * 0.9;                // creases
        float edgeD = smoothstep(0.05 + grazing * 0.3, 0.12 + grazing * 0.5, eD); // depth steps
        float edge = max(edgeI, max(edgeN, edgeD));
        if (sky) edge = edgeI;                                         // sky pixels only get the silhouette

        // atmospheric perspective: far lines turn warm-brown and lighter
        float far = smoothstep(25.0, 170.0, min(dC, uFar));
        vec3 ink = mix(uInk, uFarInk, far * 0.85);
        edge *= mix(1.0, 0.6, far) * uStrength;
        col.rgb = mix(col.rgb, ink, clamp(edge, 0.0, 1.0));
        gl_FragColor = col;
      }`,
  });
  pass.material.uniforms.tNormal.value = prepass.target.texture;
  pass.material.uniforms.tDepth.value = prepass.target.depthTexture;
  return pass;
}
