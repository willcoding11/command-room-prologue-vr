// Glow sprites, rebuilt every frame: drive flares, engine glints, beams (a dense row of sprites), hits, bursts,
// seams of light on the ark hulls, hologram dots. One additive Points object per set.
//   g.reset(); g.add(p, [r,g,b], px, world, kind); ...; g.commit()
//   px    = minimum size in pixels (at 1080p)       world = size in scene units (perspective-scaled), 0 = none
//   kind  = 0 round glow, 1 round glow + horizontal anamorphic streak (drive flares), 2 hard dot (hologram)
import * as THREE from 'three';
import { TAIL } from './noise.js';

export class Glows {
  constructor(n = 12000) {
    this.n = n; this.count = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.sz = new Float32Array(n * 2); this.kind = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    const A = (a, k) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', A(this.pos, 3)); g.setAttribute('aCol', A(this.col, 3)); g.setAttribute('aSz', A(this.sz, 2)); g.setAttribute('aKind', A(this.kind, 1));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 }, uProj: { value: 1000 }, uEdge: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute vec2 aSz; attribute float aKind;
        uniform float uPx, uProj, uEdge;
        varying vec3 vCol; varying float vKind; varying float vSq;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float px = max(aSz.x * uPx, aSz.y * uProj / max(0.001, -mv.z));
          // sub-pixel sprites keep their energy: shrink to 2 px and dim instead of flickering
          float s = max(px, 2.0);
          vCol = aCol * min(1.0, (px * px) / 4.0 + 0.15);
          vKind = aKind; vSq = 1.0;
          if (uEdge > 0.5) {   // fade out as the sprite's extent reaches the edge, so it is gone before its centre is culled
            vec2 ndc = gl_Position.xy / max(1e-4, gl_Position.w); float Hp = uPx * 1080.0, asp = projectionMatrix[1][1] / projectionMatrix[0][0];
            vec2 hs = vec2(min(s, 900.0) / (Hp * asp), min(s, 900.0) / Hp);
            float ex = max((abs(ndc.x) - (1.0 - hs.x)) / hs.x, (abs(ndc.y) - (1.0 - hs.y)) / hs.y);
            vCol *= 1.0 - smoothstep(0.0, 1.0, ex);
          }
          gl_PointSize = min(s, 900.0);
          if (-mv.z < 0.0) gl_PointSize = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vKind; varying float vSq;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q) * 4.0;
          float a;
          if (vKind > 1.5) a = smoothstep(1.0, 0.6, r2) * 0.9 + exp(-r2 * 3.0) * 0.4;
          else {
            a = exp(-r2 * 16.0) * 1.0 + exp(-sqrt(r2) * 5.0) * 0.22;
            if (vKind > 0.5) a += exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 2.6) * 0.9;
            a *= smoothstep(1.0, 0.7, max(abs(q.x), abs(q.y)) * 2.0);
          }
          if (a < 0.002) discard;
          gl_FragColor = vec4(vCol * a, 1.0);
          ${TAIL}
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.geo = g;
  }
  reset() { this.count = 0; }
  add(p, c, px = 2, world = 0, kind = 0) {
    if (this.count >= this.n) return;
    const i = this.count++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
    this.sz[i * 2] = px; this.sz[i * 2 + 1] = world; this.kind[i] = kind;
  }
  // a beam: sprites every `step` units from a to b (only the part between u0..u1 of the way)
  line(a, b, c, px, world, step, u0 = 0, u1 = 1) {
    const d = a.distanceTo(b), n = Math.max(2, Math.ceil(d * (u1 - u0) / step));
    const v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) { v.lerpVectors(a, b, u0 + (u1 - u0) * i / n); this.add(v, c, px, world, 0); }
  }
  commit(camera, H, edge = 0) {
    this.mat.uniforms.uEdge.value = edge;
    this.geo.setDrawRange(0, this.count);
    for (const k of ['position', 'aCol', 'aSz', 'aKind']) { const at = this.geo.getAttribute(k); at.needsUpdate = true; at.clearUpdateRanges?.(); }
    this.mat.uniforms.uPx.value = H / 1080;
    this.mat.uniforms.uProj.value = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }
}
