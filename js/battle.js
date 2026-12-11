// battle.js : the v5 battle and animation toolkit. Everything is a pure function of time (seeded randomness only),
// so the live page and the frame-by-frame render agree. Rebuilt every frame: fx.reset() ... add effects ... fx.commit().
//
//   FX       render systems: fire/glow/ring/spark sprites (additive), smoke (alpha), laser bolts and light streaks
//            (screen-aligned quads with a hot core), debris chunks (instanced, hull-textured, tumbling).
//   explode  fireball + flash + shockwave + sparks + debris + lingering smoke and embers, by age.
//   shieldHit, sparksAt, boltBurst (fire / hit bookkeeping), flight paths (Flight), squadron helpers,
//   flagshipDeath (chain explosions, the break in half, the burning wreck), shardDeath, warpIn / warpOut,
//   hangar (doors, the lit bay, fighters launching and forming up), starStreaks (riding along in warp).
// Preview single effects: index.html?lab=<name>&t=<s>  (js/lab.js), stills: tools/fxlab.sh <name> "t1,t2".
import * as THREE from 'three';
import { NOISE, TAIL } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ease = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
export const easeO = (u) => 1 - Math.pow(1 - clamp01(u), 3);
export const easeI = (u) => Math.pow(clamp01(u), 3);
export const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hv = (i) => V(hash(i) - 0.5, hash(i + 0.31) - 0.5, hash(i + 0.67) - 0.5);
export const randDir = (i) => { const u = hash(i) * 2 - 1, a = hash(i + 0.5) * Math.PI * 2, r = Math.sqrt(1 - u * u); return V(r * Math.cos(a), u, r * Math.sin(a)); };

// ------------------------------------------------------------------------------------------------ sprites
// kind: 0 soft glow, 1 shockwave ring, 2 fire (noisy, heat ramp), 3 smoke (alpha), 4 hard spark
class Sprites {
  constructor(n, alpha) {
    this.n = n; this.count = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const IA = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aPos = IA(3); this.aCol = IA(4); this.aPar = IA(4);           // par: size (world), min px, kind, seed
    this.aHeat = IA(2);                                                 // heat 0..1, rotation
    g.setAttribute('aPos', this.aPos); g.setAttribute('aCol', this.aCol); g.setAttribute('aPar', this.aPar); g.setAttribute('aHeat', this.aHeat);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uProj: { value: 1000 }, uPx: { value: 1 }, uTime: { value: 0 }, uSun: { value: V(0.3, 0.28, -0.91).normalize() }, uEdgeFade: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) } },
      vertexShader: /* glsl */ `
        attribute vec3 aPos; attribute vec4 aCol; attribute vec4 aPar; attribute vec2 aHeat;
        uniform float uProj, uPx, uEdgeFade; uniform vec2 uRes;
        varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vHeat, vFade; varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
          float d = max(0.001, -mv.z);
          float px = aPar.x * uProj / d;
          float s = max(px, aPar.y * uPx);
          float wsz = s * d / uProj;                    // world size actually used
          float r = aHeat.y, c = cos(r), sn = sin(r);
          vec2 q = vec2(c * position.x - sn * position.y, sn * position.x + c * position.y);
          mv.xy += q * wsz;
          gl_Position = projectionMatrix * mv;
          vUv = position.xy; vCol = aCol; vKind = aPar.z; vSeed = aPar.w; vHeat = aHeat.x;
          if (uEdgeFade > 0.0) {   // r8b: fade as the sprite's CENTRE nears the frame edge (its bloom vanished at once when the
            vec4 c0 = projectionMatrix * (modelViewMatrix * vec4(aPos, 1.0));   // hot core left the frame: an edge pop)
            vec2 nd = c0.xy / max(1e-4, c0.w); float dpx = min((1.0 - abs(nd.x)) * uRes.x, (1.0 - abs(nd.y)) * uRes.y) * 0.5;
            vCol *= smoothstep(0.0, uEdgeFade, dpx);
          }
          vFade = min(1.0, px / max(0.001, s) * 1.2 + 0.25);   // sub-pixel sprites dim instead of flicker
          vFade = (aPar.z > 2.5 && aPar.z < 3.5) ? 1.0 : vFade;
          vView = mv.xyz;
          if (-mv.z < 0.02) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv; varying vec4 vCol; varying float vKind, vSeed, vHeat, vFade; varying vec3 vView;
        ${NOISE}
        vec3 fireRamp(float h) {
          vec3 c = mix(vec3(0.02, 0.01, 0.01), vec3(0.45, 0.07, 0.01), smoothstep(0.05, 0.35, h));
          c = mix(c, vec3(1.5, 0.45, 0.08), smoothstep(0.3, 0.6, h));
          c = mix(c, vec3(2.6, 1.4, 0.45), smoothstep(0.6, 0.85, h));
          c = mix(c, vec3(3.6, 3.0, 2.3), smoothstep(0.88, 1.0, h));
          return c;
        }
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          vec3 col = vCol.rgb; float a = vCol.a;
          if (vKind < 0.5) {                                  // glow
            float g = exp(-r * r * 9.0) + exp(-r * 4.5) * 0.25;
            g *= smoothstep(1.0, 0.8, r);
            gl_FragColor = vec4(col * g * a * vFade, 1.0);
          } else if (vKind < 1.5) {                           // ring
            float w = 0.035;
            float g = exp(-pow((r - 0.9) / w, 2.0)) + 0.12 * exp(-pow((r - 0.84) / 0.1, 2.0));
            float n = 0.75 + 0.25 * snoise(vec3(vUv * 5.0, vSeed));
            gl_FragColor = vec4(col * g * n * a, 1.0);
          } else if (vKind < 2.5) {                           // fire
            vec3 p = vec3(vUv * 1.6, vSeed * 7.0 + uTime * 0.6);
            float n = fbm(p, 4) * 0.5 + 0.5;
            float n2 = snoise(p * 2.7 + 3.0) * 0.5 + 0.5;
            float body = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.7);
            float h = clamp(vHeat * (0.55 + 0.6 * n2) * (1.15 - r * 0.6), 0.0, 1.0);
            vec3 c = fireRamp(h);
            gl_FragColor = vec4(c * body * a * vFade, 1.0);
          } else if (vKind < 3.5) {                           // smoke (alpha blended, premultiplied)
            vec3 p = vec3(vUv * 1.3, vSeed * 5.0 + uTime * 0.05);
            float n = fbm(p, 4) * 0.5 + 0.5;
            float body = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.8);
            float al = body * a * (0.6 + 0.5 * n);
            vec3 c = col * (0.7 + 0.5 * n);
            gl_FragColor = vec4(c * al, al);
          } else {                                            // hard spark
            float g = smoothstep(1.0, 0.0, r);
            gl_FragColor = vec4(col * g * g * a * vFade, 1.0);
          }
          ${TAIL}
        }`,
      transparent: true, depthWrite: false,
      blending: alpha ? THREE.CustomBlending : THREE.AdditiveBlending,
    });
    if (alpha) { this.mat.blendSrc = THREE.OneFactor; this.mat.blendDst = THREE.OneMinusSrcAlphaFactor; }
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = alpha ? 8 : 11;
    this.geo = g;
  }
  reset() { this.count = 0; }
  // size: world units (radius), px: minimum radius in px at 1080p, col [r,g,b], a alpha, kind, seed, heat, rot
  add(p, size, col, a = 1, kind = 0, px = 0, seed = 0, heat = 1, rot = 0) {
    if (this.count >= this.n || a <= 0.001) return;
    const i = this.count++;
    this.aPos.array.set([p.x, p.y, p.z], i * 3);
    this.aCol.array.set([col[0], col[1], col[2], a], i * 4);
    this.aPar.array.set([size, px, kind, seed], i * 4);
    this.aHeat.array.set([heat, rot], i * 2);
  }
  commit() {
    this.geo.instanceCount = this.count;
    for (const a of [this.aPos, this.aCol, this.aPar, this.aHeat]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.count * a.itemSize); }
  }
}

// ------------------------------------------------------------------------------------------------ bolts / streaks
// a segment A->B drawn as a screen-aligned quad: width = max(px, world-projected), bright core + soft glow,
// tapered toward the tail (A) so it reads as a moving bolt
class Bolts {
  constructor(n) {
    this.n = n; this.count = 0;
    const g = new THREE.InstancedBufferGeometry();
    // x: 0 (tail) .. 1 (head), y: -1..1 across; extra end caps for the round head
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const IA = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aA = IA(3); this.aB = IA(3); this.aCol = IA(4); this.aW = IA(3);   // w: world width, px width, taper
    for (const [k, a] of [['aA', this.aA], ['aB', this.aB], ['aCol', this.aCol], ['aW', this.aW]]) g.setAttribute(k, a);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uRes: { value: new THREE.Vector2(1280, 720) }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aA, aB; attribute vec4 aCol; attribute vec3 aW;
        uniform vec2 uRes; uniform float uPx;
        varying vec2 vQ; varying vec4 vCol; varying float vTaper, vLenPx;
        void main() {
          vec4 a = modelViewMatrix * vec4(aA, 1.0), b = modelViewMatrix * vec4(aB, 1.0);
          float zn = -0.03;
          if (a.z > zn && b.z > zn) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          if (a.z > zn) a = mix(b, a, (b.z - zn) / (b.z - a.z));
          if (b.z > zn) b = mix(a, b, (a.z - zn) / (a.z - b.z));
          vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
          vec2 sa = ca.xy / ca.w * uRes * 0.5, sb = cb.xy / cb.w * uRes * 0.5;
          vec2 d = sb - sa; float L = length(d); vec2 dir = L > 0.001 ? d / L : vec2(1.0, 0.0);
          vec2 nrm = vec2(-dir.y, dir.x);
          float ua = position.x;
          vec4 c = mix(ca, cb, ua);
          float depth = mix(-a.z, -b.z, ua);
          float wpx = max(aW.y * uPx, aW.x * projectionMatrix[1][1] * uRes.y * 0.5 / max(0.001, depth));
          // extend both ends by the half-width so the bolt has round caps
          vec2 s = mix(sa, sb, ua) + dir * (ua * 2.0 - 1.0) * wpx + nrm * position.y * wpx;
          gl_Position = vec4(s / (uRes * 0.5) * c.w, c.z, c.w);
          vQ = vec2(ua, position.y); vCol = aCol; vTaper = aW.z; vLenPx = L;
          vCol.rgb *= min(1.0, aW.x * projectionMatrix[1][1] * uRes.y * 0.5 / max(0.001, depth) / max(0.3, aW.y * uPx) + 0.35);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vCol; varying float vTaper, vLenPx;
        void main() {
          float y = abs(vQ.y);
          float along = mix(1.0, vQ.x, vTaper);                 // tail fades toward A
          float core = exp(-y * y * 30.0), glow = exp(-y * 3.2) * 0.35;
          float k = (core * 1.6 + glow) * along * smoothstep(1.0, 0.85, y);
          gl_FragColor = vec4(vCol.rgb * k * vCol.a, 1.0);
          ${TAIL}
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
    this.geo = g;
  }
  reset() { this.count = 0; }
  add(a, b, col, alpha = 1, world = 0.02, px = 1.5, taper = 0.85) {
    if (this.count >= this.n || alpha <= 0.001) return;
    const i = this.count++;
    this.aA.array.set([a.x, a.y, a.z], i * 3); this.aB.array.set([b.x, b.y, b.z], i * 3);
    this.aCol.array.set([col[0], col[1], col[2], alpha], i * 4); this.aW.array.set([world, px, taper], i * 3);
  }
  commit() {
    this.geo.instanceCount = this.count;
    for (const a of [this.aA, this.aB, this.aCol, this.aW]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.count * a.itemSize); }
  }
}

// ------------------------------------------------------------------------------------------------ chunks (debris)
function chunkGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = 0.45 + 0.9 * hash(seed + i * 1.37); p.setXYZ(i, p.getX(i) * s * 1.6, p.getY(i) * s * 0.35, p.getZ(i) * s); }
  g.computeVertexNormals();
  return g;
}
class Chunks {
  constructor(n, mat) {
    this.n = n; this.count = 0;
    this.mesh = new THREE.InstancedMesh(chunkGeo(3), mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = V(1, 1, 1);
  }
  reset() { this.count = 0; }
  add(p, size, rx, ry, rz) {
    if (this.count >= this.n) return;
    this._e.set(rx, ry, rz); this._q.setFromEuler(this._e); this._s.setScalar(size);
    this._m.compose(p, this._q, this._s); this.mesh.setMatrixAt(this.count++, this._m);
  }
  commit() { this.mesh.count = this.count; this.mesh.instanceMatrix.needsUpdate = true; }
}

// ------------------------------------------------------------------------------------------------ the FX bundle
export class FX {
  constructor(parent, S, o = {}) {
    this.fire = new Sprites(o.nFire || 9000, false);
    this.smoke = new Sprites(o.nSmoke || 4000, true);
    this.bolts = new Bolts(o.nBolts || 6000);
    const hullMat = S.carrier.mat.clone(); hullMat.emissiveIntensity = 0.4;
    const stoneMat = S.ark.mat.clone(); stoneMat.emissiveIntensity = 0;   // 2026-12-08: no ark eye glow anywhere
    this.chunks = new Chunks(o.nChunks || 900, hullMat);
    this.stones = new Chunks(o.nStones || 600, stoneMat);
    for (const m of [this.smoke.mesh, this.fire.mesh, this.bolts.mesh, this.chunks.mesh, this.stones.mesh]) parent.add(m);
    this.t = 0;
  }
  reset(t = 0) { this.t = t; this.edgeFade = 0; for (const s of [this.fire, this.smoke, this.bolts, this.chunks, this.stones]) s.reset(); }
  commit(camera, size) {
    const proj = size.h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const s of [this.fire, this.smoke]) { s.mat.uniforms.uProj.value = proj; s.mat.uniforms.uPx.value = size.h / 1080; s.mat.uniforms.uTime.value = this.t; s.mat.uniforms.uEdgeFade.value = (this.edgeFade || 0) * size.h / 720; s.mat.uniforms.uRes.value.set(size.w, size.h); s.commit(); }
    this.bolts.mat.uniforms.uRes.value.set(size.w, size.h); this.bolts.mat.uniforms.uPx.value = size.h / 1080; this.bolts.commit();
    this.chunks.commit(); this.stones.commit();
  }
  get counts() { return { fire: this.fire.count, smoke: this.smoke.count, bolts: this.bolts.count, chunks: this.chunks.count }; }
}

// ------------------------------------------------------------------------------------------------ explosions
// p: centre, age: seconds since detonation, s: size (world radius of the fireball at its biggest), seed
// o: { vel (Vector3 drift), debris (count), stone (use the black stone chunks), smoke (0..1), col: 'fire' | 'blue' }
export function explode(fx, p, age, s, seed, o = {}) {
  if (age < 0) return;
  const vel = o.vel || V(0, 0, 0), P = (dt) => p.clone().addScaledVector(vel, dt);
  const T = o.life || 1;                                // time scale (bigger blasts are slower)
  const a = age / T;
  // 1. the flash
  if (a < 0.3) { const f = Math.exp(-a * 18); const fk = o.flash ?? 1; fx.fire.add(P(age), s * (0.7 + 1.2 * a) * (0.5 + 0.5 * fk), [7, 6.5, 5.5].map((x) => x * fk), f, 0, 5, seed); }
  // 2. the fireball: a cluster of fire sprites pushed outward, cooling
  const nb = o.balls ?? 14;
  for (let i = 0; i < nb; i++) {
    const d = randDir(seed * 31 + i), sp = 0.25 + 0.75 * hash(seed + i * 3.3);
    const grow = 0.18 + 0.82 * easeO(a / (0.55 + 0.4 * hash(seed + i)));
    const off = d.clone().multiplyScalar(s * sp * (0.15 + 0.9 * grow));
    const heat = Math.max(0, 0.88 - a * (0.5 + 0.5 * hash(seed + i * 7)));
    const rad = s * (0.3 + 0.55 * hash(seed + i * 5)) * (0.4 + 0.9 * grow);
    const fade = 1 - ease((a - 0.9) / 1.3);
    fx.fire.add(P(age).add(off), rad, [1, 1, 1], fade, 2, 2, seed + i, heat, hash(seed + i * 9) * 6);
  }
  // 3. the shockwave: a thin ring racing out, and a second, fainter one
  if (o.ring !== false && a < 1.1) {
    const r1 = s * (0.5 + 4.5 * (o.ringK ?? 1) * easeO(a / 1.1)), al = Math.pow(Math.max(0, 1 - a / 1.1), 2);
    const ra = o.ringA ?? 0.55; fx.fire.add(P(age), r1, [1.6, 1.4, 1.2], al * 0.4 * ra, 1, 0, seed);
    if (a > 0.08) fx.fire.add(P(age), r1 * 0.62, [1.8, 0.9, 0.35], al * 0.18 * ra, 1, 0, seed + 3);
  }
  // 4. sparks: fast streaks, decelerating
  const ns = o.sparks ?? 28;
  for (let i = 0; i < ns; i++) {
    const d = randDir(seed * 17 + i * 3), v = s * (5 + 9 * hash(seed + i * 11)), life = 0.5 + 0.9 * hash(seed + i * 13);
    if (a > life) continue;
    const k = 1 - Math.exp(-a * 3.2), k2 = 1 - Math.exp(-Math.max(0, a - 0.05) * 3.2);
    const head = P(age).addScaledVector(d, v * k / 3.2), tail = P(age).addScaledVector(d, v * k2 / 3.2);
    const f = 1 - a / life;
    fx.bolts.add(tail, head, [5, 3.2, 1.4], f, s * 0.025, 1.2, 0.9);
  }
  // 5. debris chunks: tumbling, hot glow on them fading
  const nd = o.debris ?? 10, CH = o.stone ? fx.stones : fx.chunks;
  for (let i = 0; i < nd; i++) {
    const d = randDir(seed * 7 + i * 5), v = s * (0.7 + 2.6 * hash(seed + i * 19));
    const q = P(age).addScaledVector(d, v * Math.min(age, 0.4 + age * 0.35) * 1.6 / T);
    const sz = s * (0.05 + 0.18 * Math.pow(hash(seed + i * 23), 2)) * (o.chunk || 1);
    const sp = (hash(seed + i * 29) - 0.5) * 6;
    CH.add(q, sz, age * sp + i, age * sp * 0.7 + i * 2, age * sp * 0.4);
    const hot = Math.exp(-a * (1.5 + hash(seed + i))) ;
    if (hot > 0.02) fx.fire.add(q, sz * 1.6, o.stone ? [3, 1.3, 0.3] : [3, 1.6, 0.6], hot * 0.8, 0, 1.5, seed + i);
    // smoke trail behind the bigger chunks
    if (sz > s * 0.09 && a > 0.1) for (let k = 1; k <= 4; k++) {
      const tk = Math.max(0, age - k * 0.12 * T); const qk = P(tk).addScaledVector(d, v * Math.min(tk, 0.4 + tk * 0.35) * 1.6 / T);
      fx.smoke.add(qk, sz * (1.5 + k * 0.8 + a), [0.16, 0.15, 0.14], 0.35 * (1 - k / 5) * Math.exp(-a * 0.5), 3, 0, seed + i * 3 + k);
    }
  }
  // 6. lingering smoke: a few big puffs, lit warm early, slowly expanding and thinning
  const sm = o.smoke ?? 1;
  if (sm > 0 && a > 0.12) for (let i = 0; i < 14; i++) {
    const d = randDir(seed * 13 + i * 7), r0 = s * (0.25 + 0.5 * hash(seed + i * 37));
    const grow = 1 - Math.exp(-(a - 0.12) * 0.9);
    const q = P(age).addScaledVector(d, s * (0.3 + 1.1 * grow) * (0.5 + hash(seed + i)));
    const al = sm * 0.42 * (0.6 + 0.4 * hash(seed + i * 3)) * ease((a - 0.12) / 0.4) * Math.exp(-(a - 0.5) * 0.3);
    const warm = Math.exp(-a * 1.6);
    const g0 = 0.08 + 0.08 * hash(seed + i * 9), c = [g0 + 0.7 * warm, g0 * 0.95 + 0.28 * warm, g0 * 0.9 + 0.08 * warm];
    fx.smoke.add(q, r0 * (1 + 1.8 * grow), c, Math.min(0.6, al), 3, 0, seed + i * 5, 1, hash(seed + i) * 6);
  }
  // 7. embers drifting in the smoke
  for (let i = 0; i < (o.embers ?? 16); i++) {
    const life = 2 + 3 * hash(seed + i * 41); if (a > life) continue;
    const d = randDir(seed * 3 + i * 11), q = P(age).addScaledVector(d, s * (0.4 + 2.2 * (1 - Math.exp(-a * 0.8))) * (0.4 + hash(seed + i * 43)));
    const fl = 0.6 + 0.4 * Math.sin(age * (9 + 7 * hash(i)) + i);
    fx.fire.add(q, s * 0.03, [4, 1.6, 0.4], fl * (1 - a / life), 4, 1.3, seed + i);
  }
}

// a laser hitting a shield: a bright flash on a bubble around the target, and a few sparks
export function shieldHit(fx, p, dir, age, r, seed) {
  if (age < 0 || age > 0.6) return;
  const a = age / 0.6, f = Math.pow(1 - a, 2);
  const q = p.clone().addScaledVector(dir, -r);
  fx.fire.add(q, r * (0.8 + 0.8 * a), [0.6, 1.1, 2.4], f * 0.5, 0, 0, seed + 1);  // soft blue bloom of the shield
  fx.fire.add(q, r * 0.35, [2.0, 2.8, 4.5], f, 0, 2, seed);
  for (let i = 0; i < 6; i++) {
    const d = randDir(seed * 5 + i).addScaledVector(dir, -1.2).normalize(), v = r * (2 + 3 * hash(seed + i));
    fx.bolts.add(q.clone().addScaledVector(d, v * Math.max(0, age - 0.05)), q.clone().addScaledVector(d, v * age), [3, 3.5, 5], f, r * 0.02, 1, 0.9);
  }
}
// a hit on bare hull: small burst, sparks, a puff
export function hullHit(fx, p, age, s, seed) {
  if (age < 0 || age > 2.5) return;
  explode(fx, p, age, s, seed, { ring: false, debris: 3, sparks: 10, balls: 5, smoke: 0.5, embers: 6, life: 0.6 });
}

// ------------------------------------------------------------------------------------------------ guns
// a burst of laser bolts from a moving shooter to a target, all pure functions of time.
// shooter(t) -> { p, fwd }, target(t) -> Vector3. shots: [{ t (fire time), hit: bool, seed }]
// speed: units/s, len: bolt length, col, w: world width
export function bolts(fx, t, shots, shooter, target, o = {}) {
  const speed = o.speed || 60, len = o.len || 1.2, col = o.col || [6, 1.2, 0.5], w = o.w || 0.03;
  for (const s of shots) {
    const age = t - s.t; if (age < 0) continue;
    const src = shooter(s.t); const muzzle = src.p.clone().addScaledVector(src.fwd, o.muzzle || 0);
    // aim at where the target will be (two refinements)
    let tp = target(s.t), tt = s.t;
    for (let k = 0; k < 2; k++) { tt = s.t + muzzle.distanceTo(tp) / speed; tp = target(tt); }
    let aim = tp.clone();
    if (!s.hit) aim.add(hv(s.seed * 3).multiplyScalar(o.miss || 2));
    const d = aim.clone().sub(muzzle); const dist = d.length(); d.normalize();
    const flight = dist / speed;
    if (age < flight || (!s.hit && age < flight * 2.5)) {
      const head = muzzle.clone().addScaledVector(d, speed * age), tail = muzzle.clone().addScaledVector(d, Math.max(0, speed * age - len));
      fx.bolts.add(tail, head, col, 1, w, 1.6, 0.9);
      if (age < 0.06) fx.fire.add(muzzle, w * 6, col, 1 - age / 0.06, 0, 2.5, s.seed);
    } else if (s.hit) {
      const ha = age - flight;
      if (o.onHit) o.onHit(aim, d, ha, s);
      else if (ha < 0.4) { const f = 1 - ha / 0.4; fx.fire.add(aim, w * 10, [col[0] * 0.8, col[1] * 1.2 + 1, col[2] + 0.6], f, 0, 3, s.seed); }
    }
  }
}
// regular bursts: every `period` s, `n` shots `gap` apart, from t0 to t1; hit chance p
export function burstTimes(seed, t0, t1, period = 1.4, n = 3, gap = 0.09, p = 0.5) {
  const out = [];
  for (let k = 0, tb = t0 + hash(seed) * period; tb < t1; k++, tb += period * (0.7 + 0.6 * hash(seed + k * 3))) {
    const hit = hash(seed + k * 7) < p;
    for (let j = 0; j < n; j++) out.push({ t: tb + j * gap, hit, seed: seed * 100 + k * 10 + j });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ flight
// A flight path from timed waypoints (Catmull-Rom through them), with heading and bank from the curve.
export class Flight {
  constructor(pts) { this.pts = pts.map(([t, p]) => ({ t, p: p.clone() })); }
  pos(t) {
    const P = this.pts, n = P.length;
    if (t <= P[0].t) { const v = P[1].p.clone().sub(P[0].p).divideScalar(P[1].t - P[0].t); return P[0].p.clone().addScaledVector(v, t - P[0].t); }
    if (t >= P[n - 1].t) { const v = P[n - 1].p.clone().sub(P[n - 2].p).divideScalar(P[n - 1].t - P[n - 2].t); return P[n - 1].p.clone().addScaledVector(v, t - P[n - 1].t); }
    let i = 0; while (i < n - 2 && t > P[i + 1].t) i++;
    const p0 = P[Math.max(0, i - 1)].p, p1 = P[i].p, p2 = P[i + 1].p, p3 = P[Math.min(n - 1, i + 2)].p;
    const u = (t - P[i].t) / (P[i + 1].t - P[i].t), u2 = u * u, u3 = u2 * u;
    return V(0, 0, 0).addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u).addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1).addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u).addScaledVector(p3, 0.5 * u3 - 0.5 * u2);
  }
}
// pose from any path function: position, forward, quaternion with bank into the turn (ship nose = +X)
const _up = V(0, 1, 0);
export function poseOf(path, t, bankK = 0.06, dt = 0.04) {
  const p = path(t), pa = path(t - dt), pb = path(t + dt);
  const v = pb.clone().sub(pa).divideScalar(2 * dt), acc = pb.clone().add(pa).addScaledVector(p, -2).divideScalar(dt * dt);
  const fwd = v.lengthSq() > 1e-8 ? v.clone().normalize() : V(1, 0, 0);
  const side = fwd.clone().cross(_up).normalize();
  const lat = acc.dot(side);
  const bank = Math.max(-1.3, Math.min(1.3, -lat * bankK));
  const up = _up.clone().applyAxisAngle(fwd, bank);
  const z = fwd.clone().cross(up).normalize(), y = z.clone().cross(fwd).normalize();
  const m = new THREE.Matrix4().makeBasis(fwd, y, z);
  return { p, fwd, q: new THREE.Quaternion().setFromRotationMatrix(m), speed: v.length(), up: y };
}
// a dogfight leader path: weaving loops around a centre, deterministic per seed
export function weave(C, R, seed, speed = 1) {
  const a = hash(seed) * 6.28, b = hash(seed + 1) * 6.28, w1 = (0.35 + 0.25 * hash(seed + 2)) * speed, w2 = (0.6 + 0.4 * hash(seed + 3)) * speed;
  const ax = hv(seed + 4).normalize(), ay = hv(seed + 5).cross(ax).normalize(), az = ax.clone().cross(ay);
  return (t) => C.clone().addScaledVector(ax, Math.cos(w1 * t + a) * R).addScaledVector(az, Math.sin(w1 * t + a) * R * 0.8).addScaledVector(ay, Math.sin(w2 * t + b) * R * 0.35);
}
// pursuit: the chaser flies the target's path `lag` seconds behind, offset (so it cuts inside the turns)
export const chase = (path, lag, off) => (t) => path(t - lag).add(off);

// ------------------------------------------------------------------------------------------------ ships drawn into instanced meshes
// a pool of instanced ships of one role; add(p, q, len) each frame
export class ShipPool {
  constructor(parent, S, role, n, mat) {
    this.S = S; this.role = role;
    this.mesh = new THREE.InstancedMesh(S[role].geo, mat || S[role].mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    parent.add(this.mesh); this.n = n; this.count = 0; this._m = new THREE.Matrix4(); this._s = V(1, 1, 1);
  }
  reset() { this.count = 0; }
  add(p, q, len, stretch = 1) {
    if (this.count >= this.n) return;
    const k = len / this.S[this.role].len; this._s.set(k * stretch, k, k);
    this._m.compose(p, q, this._s); this.mesh.setMatrixAt(this.count++, this._m);
  }
  commit() { this.mesh.count = this.count; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = this.count > 0; }
}
// engine glow behind a ship (nose +X): small fighters get one bright point and a short streak
// s05 v3: the plume is the soft layered style approved for the flagship drives (s02-s04): a few single quads from the
// nozzle, short ones narrow and hot, long ones wide and dim, each fading to its tip, plus a faint widening flare; it
// replaces the old single hard needle streak (len * 0.7 * k, 0.035 wide, the same alpha all the way)
export function engineGlow(fx, pose, len, k = 1, col = [0.6, 0.85, 1.6], o = {}) {
  const bk = pose.fwd.clone().negate(), g = o.gain ?? 1;
  const p = pose.p.clone().addScaledVector(bk, len * 0.52);
  const m = Math.max(col[0], col[1], col[2]), warm = col[0] > col[2] * 3, hot = warm ? [1.35, 0.78, 0.36] : col.map((x) => 0.55 * x / m + 0.75);   // a whiter core of the same hue (restructure: enemy (orange) drives keep an orange core, so they never read white)
  fx.fire.add(p, len * 0.07 * k, col.map((x) => x * 0.9 * k * g), 1, 0, 1.0 * (o.px ?? 1), 0);         // nozzle glow
  // r8 (critic r4 #2): with o.core the hot point is a running light (level o.core / 0.4, gain o.coreK) drawn whatever the
  // plume does; without it the old rule (only above k 0.3)
  if (o.core !== undefined ? o.core > 0 : k > 0.3) { const ck = o.core !== undefined ? (o.core / 0.4) * (o.coreK ?? 1) : 1; fx.fire.add(p, len * 0.03, hot.map((x) => x * 1.6 * g * ck * (o.coreGain ?? 1)), 1, 0, (o.corePx ?? 1.6) * (o.px ?? 1), 0); }   // r8: o.coreGain / o.corePx (the emerge's running light as a readable dot)   // always at least a visible point in wides
  if (k > 0.3) {   // r8b: the plume fades in over k 0.3-0.8 (it switched off at k 0.6 with 60% alpha: a one-frame pop)
    const e = Math.min(k, 2.2), PL = len * 0.6 * e, u = Math.min(1, (k - 0.3) / 0.5), a = Math.min(1, e) * u * u * (3 - 2 * u);
    for (const [l, wd, c, al] of [[0.18, 0.06, hot.map((x) => x * 1.3), 0.6], [0.45, 0.12, col.map((x) => x * 0.6), 0.36], [0.85, 0.2, col.map((x) => x * 0.3), 0.22]])
      fx.bolts.add(p.clone().addScaledVector(bk, PL * l), p, c, al * a, len * wd, 0.8, 1.0);
    for (const [f, sz, al] of [[0.3, 0.14, 0.24], [0.6, 0.2, 0.12]]) fx.fire.add(p.clone().addScaledVector(bk, PL * f), len * sz, col.map((x) => x * 0.35), al * a, 0, 0, 0);
  }
}
// ------------------------------------------------------------------------------------------------ warp
// warpIn: a line of light streaks in from deep space along `dir` and snaps into the ship at `stop` at time t0,
// then the ship brakes hard (overshoot ~2 lengths). Returns { visible, p, stretch, glow } for the ship mesh.
// warpIn v3 (shot 1): NO hull stretch. The ship keeps its true proportions throughout. What streaks is light: a line of
// light is the ship's motion trail, its length proportional to speed (len*0.4 + 0.3 s * v), so as the ship brakes
// (constant speed in, then v = v0 exp(-K a): one smooth deceleration along one fixed axis) the line shortens and
// resolves into the hull, which fades in at full size. A soft anamorphic bloom along the axis (wide faint bolt + a gentle
// head glow, both tied to speed, no ring, no flash) and local stars that are dragged into streaks and settle to points.
import { WARP3, pathV3 } from './arrive3.js';   // v5: v2's punch, then braking to a cruise (the ship never stops)
export { WARP3 };
function warpInV3(fx, t, t0, stop, dir, len, seed, o = {}) {
  const { v0, K, kT, pre } = WARP3, a = t - t0, col = o.col || [0.75, 0.88, 1.6];
  if (a < -pre) return { visible: false };
  const P = pathV3(a, len), post = a >= 0, v = P.v;
  const vr = post ? (P.v - P.Vc) / (P.vS - P.Vc) : 1;               // the warp part of the speed (0 at cruise): drives all the light
  const off = -P.s;                                                  // distance still to the rest point (negative once past it)
  const c = stop.clone().addScaledVector(dir, P.s);
  const nose = c.clone().addScaledVector(dir, len * 0.5), tailOf = (L) => c.clone().addScaledVector(dir, -(len * 0.5 + L));
  const ramp = ss01(-pre, -pre + 0.3, a), Ltr = len * 0.04 + kT * (v - (post ? P.Vc : 0)), br = (0.22 + 0.78 * Math.pow(vr, 0.6)) * ramp * ss01(0.015, 0.15, vr);   // fades out completely once the ship is nearly at rest
  // the line of light (motion trail) with a hot core
  // before the drop-out the line IS the ship (hull hidden) and runs to the nose; from the drop-out on it ends at the stern
  // and is depth-tested like any light, so it never draws over the hull
  const head = post ? c.clone().addScaledVector(dir, -len * 0.5) : nose;
  fx.bolts.add(tailOf(Ltr), head, col.map((x) => x * 2.4), br, len * 0.026 * (0.6 + 0.8 * vr), 3.0, 0.96);
  fx.bolts.add(tailOf(Ltr * 0.45), head, [3, 3.4, 4.4], br * vr, len * 0.008, 1.2, 0.9);
  // (no sprite chain down the trail: it read as beads; the bolt's own halo + the post bloom carry the glow)
  // soft head glow, small, tied to speed (it only decays, there is no flash)
  if (!post) fx.fire.add(nose, len * (0.04 + 0.06 * vr), [1.2, 1.6, 2.6], 0.3 * ramp, 0, 3, seed);
  // local stars: dragged into lines along the axis while the ship's bubble passes, settling to points as it slows
  const R = len * 5;
  for (let i = 0; i < 110; i++) {
    const ang = hash(seed + i * 2.3) * 6.283, r = len * (2.5 + 5 * Math.sqrt(hash(seed + i * 3.7)));   // kept clear of the trail (near-axis stars read as beads on it)
    const u = (hash(seed + i * 5.1) - 0.5) * len * 70;                 // along the axis, relative to the rest point
    const sp = stop.clone().addScaledVector(dir, u).add(perp(dir, ang, r));
    const du = u + off, win = du > 0 ? len * 1.5 : len * (4 + 10 * vr);   // only stars the ship has reached or passed (none ahead of it)
    const infl = Math.exp(-((r / R) ** 2)) * Math.exp(-((du / win) ** 2));
    const sl = Ltr * (0.15 + 0.9 * hash(seed + i)) * infl * ramp;
    if (infl * ramp < 0.02) continue;
    const tw = 0.7 + 0.3 * hash(seed + i * 11), al = Math.min(1, infl * 2 * ramp) * Math.min(1, vr * 3);
    fx.bolts.add(sp.clone().addScaledVector(dir, -sl), sp, [0.8 * tw, 0.9 * tw, 1.5 * tw], al, 0.01, 1.2, 0.95);
  }
  const opacity = ss01(0.0, WARP3.fade, a);
  return { visible: opacity > 0.01, p: c, stretch: 1, glow: 0, opacity, trail: Ltr };   // glow 0: cruise drive glow only, no blob at the stern
}
const ss01 = (e0, e1, x) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
const perp = (dir, ang, r) => { const sd = dir.clone().cross(V(0, 1, 0)).normalize(), up = sd.clone().cross(dir).normalize(); return sd.multiplyScalar(Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r); };

export function warpIn(fx, t, t0, stop, dir, len, seed, o = {}) {
  if (o.v3) return warpInV3(fx, t, t0, stop, dir, len, seed, o);
  const a = t - t0, col = o.col || [0.7, 0.85, 1.6], streakLen = o.streak || len * 14;
  if (a < -0.6) return { visible: false };
  if (a < 0) {
    // the head of the line races in (enormous speed), a long tail behind it; ahead of it, nothing
    const u = (a + 0.6) / 0.6, head = stop.clone().addScaledVector(dir, -(1 - u) * len * 40 - len * 2.5);
    const tail = head.clone().addScaledVector(dir, -streakLen * (0.4 + 0.6 * u));
    fx.bolts.add(tail, head, col.map((x) => x * 2.5), Math.min(1, u * 3), len * 0.025, 2.5, 0.95);
    fx.fire.add(head, len * 0.12, [4, 4.6, 6], Math.min(1, u * 3), 0, 5, seed);
    return { visible: false };
  }
  // after the snap: decelerating overshoot, stretch collapsing, the streak behind fading from the tail forward
  const brake = 1 - Math.exp(-a * 3.2), over = len * 2.5;
  const p = stop.clone().addScaledVector(dir, -over * (1 - brake));
  const stretch = 1 + 26 * Math.exp(-a * 14);
  const lf = Math.exp(-a * 2.4);
  if (lf > 0.01) {
    const tail = p.clone().addScaledVector(dir, -streakLen * (0.3 + 0.7 * lf));
    fx.bolts.add(tail, p.clone().addScaledVector(dir, -len * 0.5), col.map((x) => x * 2.2 * lf), lf, len * 0.03 * (0.5 + lf), 2, 0.98);
  }
  const fl = Math.exp(-a * 7);
  if (fl > 0.01) { fx.fire.add(p, len * (0.25 + 0.4 * (1 - fl)), [3.5, 4, 5.5], fl, 0, 6, seed); fx.fire.add(p, len * (0.2 + 0.6 * (1 - fl)), [1.2, 1.6, 2.4], fl * 0.35, 1, 0, seed); }
  return { visible: true, p, stretch, glow: Math.exp(-a * 1.2) };
}
// warpOut: slow stretch (charge, 0..tc), then blast-off: exponential acceleration along dir. Returns ship state.
export function warpOut(fx, t, t0, start, dir, len, seed, o = {}) {
  const a = t - t0, tc = o.charge || 1.2, col = o.col || [0.7, 0.85, 1.6];
  if (a < 0) return { visible: true, p: start.clone(), stretch: 1, dist: 0 };
  if (a < tc) {
    const u = a / tc;
    const stretch = 1 + 0.35 * easeI(u);
    fx.fire.add(start.clone().addScaledVector(dir, -len * 0.5 * (1 + 0.35 * easeI(u))), len * (0.05 + 0.1 * u), col.map((x) => x * (1.5 + 2.5 * u)), 1, 0, 4, seed);
    return { visible: true, p: start.clone().addScaledVector(dir, len * 0.15 * easeI(u)), stretch, dist: 0, charge: u };
  }
  const b = a - tc, dist = len * (0.15 + 3 * b + 400 * b * b * b);
  const p = start.clone().addScaledVector(dir, dist);
  const stretch = 1.35 + Math.min(60, b * b * 400);
  const fl = Math.exp(-b * 6);
  fx.fire.add(start.clone().addScaledVector(dir, len * 0.3), len * (0.35 + 1.2 * (1 - fl)), [4, 4.6, 6], fl, 0, 6, seed);
  fx.fire.add(start.clone().addScaledVector(dir, len * 0.3), len * (0.4 + 3 * (1 - fl)), [1.2, 1.6, 2.4], fl * 0.6, 1, 0, seed);
  const tf = Math.exp(-b * 1.5);
  fx.bolts.add(start.clone().addScaledVector(dir, len * 0.4), p.clone().addScaledVector(dir, -len * 0.5), col.map((x) => x * 2.2 * tf), tf, len * 0.018, 2, 0.6);
  return { visible: b < 0.5, p, stretch, dist };
}
// lines of light rushing past a camera that rides along at speed: stars as streaks in a tube around the camera path
export function starStreaks(fx, camPos, dir, speed, t, seed = 1, n = 260, R = 60, Lz = 600) {
  const side = dir.clone().cross(_up).normalize(), up = side.clone().cross(dir).normalize();
  const sl = Math.min(Lz * 0.6, speed * 0.05);
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i) * 6.283, r = R * (0.15 + 0.85 * Math.sqrt(hash(seed + i * 3)));
    const z0 = hash(seed + i * 7) * Lz;
    const z = ((z0 - speed * t) % Lz + Lz) % Lz - Lz * 0.3;     // wraps around: ahead -> behind
    const p = camPos.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).addScaledVector(dir, z);
    const tw = 0.6 + 0.4 * hash(seed + i * 11);
    fx.bolts.add(p.clone().addScaledVector(dir, sl), p, [0.8 * tw, 0.9 * tw, 1.5 * tw], 1, 0.04, 1.4, 0.9);
  }
}

// ------------------------------------------------------------------------------------------------ hangar (flagship deployment)
// Builds door + bay meshes for a carrier, as children of a group placed on the ship each frame.
// Ship frame: nose +X, up +Y, the belly at y = bb.min.y. Hangar slot along X from x0..x1, width w.
export function makeHangar(S, o = {}) {
  const bb = S.carrier.bb, k = 1 / S.carrier.len;                     // design units -> unit-length ship
  const G = new THREE.Group();
  const x0 = o.x0 ?? -0.12, x1 = o.x1 ?? 0.16, w = o.w ?? 0.045;
  // find the belly surface under the slot: the lowest hull vertex near the keel line within the slot's x range
  let yb = 0; {
    const pos = S.carrier.geo.attributes.position, cx = (bb.min.x + bb.max.x) / 2;
    const ys = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * k, z = pos.getZ(i) * k;
      if (x > x0 && x < x1 && Math.abs(z) < w * 1.2) ys.push(pos.getY(i) * k);
    }
    ys.sort((a, b) => a - b); yb = ys.length ? ys[Math.floor(ys.length * 0.03)] : bb.min.y * k * 0.55;
    console.log('hangar belly', yb, ys.length, bb.min.y * k);
  }
  const L = x1 - x0;
  // the bay: a dark box recessed into the belly, amber light strips on its ceiling, a glow card
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8, metalness: 0.3, emissive: new THREE.Color(1.0, 0.55, 0.2), emissiveIntensity: 0, side: THREE.BackSide });
  const bay = new THREE.Mesh(new THREE.BoxGeometry(L, w * 0.6, w * 2), bayMat); bay.position.set((x0 + x1) / 2, yb + w * 0.3, 0); G.add(bay);
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.7) });
  const strips = [];
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(L * 0.07, w * 0.02, w * 1.7), stripMat); s.position.set(x0 + L * (0.08 + i * 0.105), yb + w * 0.58, 0); G.add(s); strips.push(s); }
  // the doors: two hull-textured plates that slide apart sideways (z)
  const doorMat = S.carrier.mat.clone(); doorMat.emissiveIntensity = 0.0;
  const doors = [1, -1].map((sd) => { const d = new THREE.Mesh(new THREE.BoxGeometry(L * 1.02, w * 0.08, w * 1.04), doorMat); d.position.set((x0 + x1) / 2, yb - w * 0.02, sd * w * 0.5); d.castShadow = true; G.add(d); return d; });
  const lamp = o.noLamp ? null : new THREE.PointLight(0xffa860, 0, 0, 2); if (lamp) { lamp.position.set((x0 + x1) / 2, yb - w * 0.6, 0); G.add(lamp); }
  const H = { G, bay, bayMat, strips, stripMat, doors, x0, x1, w, yb, lamp };
  // open: 0..1 doors; light: 0..1 bay lights
  H.set = (open, light) => {
    doors.forEach((d, i) => { const sd = i ? -1 : 1; d.position.z = sd * w * (0.5 + 1.02 * ease(open)); });
    // tint (s05 v3): [r, g, b] for the strips / lamp / bay glow; default the old amber
    const tc = H.tint || [3, 1.7, 0.7];
    bayMat.emissiveIntensity = 0.25 * light * (H.bayK ?? 1); if (lamp) lamp.intensity = (H.lampK ?? o.lamp ?? 9) * light;
    stripMat.color.setRGB(tc[0] * light + 0.05, tc[1] * light + 0.03, tc[2] * light + 0.02);
    if (H.tint) { bayMat.emissive.setRGB(tc[0] / 3, tc[1] / 3, tc[2] / 3); if (lamp) lamp.color.setRGB(tc[0] / 3, tc[1] / 3, tc[2] / 3); }
    else { bayMat.emissive.setRGB(1.0, 0.55, 0.2); if (lamp) lamp.color.setHex(0xffa860); }
  };
  return H;
}
// the launch: fighter i of n leaves the bay at tLaunch[i], drops, lights up, then flies to its formation slot.
// shipM: Matrix4 of the carrier (unit = carrier length), slot(i) -> local position (ship frame, unit = carrier len)
// returns { p, q, thr } per fighter, in world space
export function launchPose(i, t, tl, shipM, shipLen, H, slot, o = {}) {
  const a = t - tl;
  const lane = (i % 4) - 1.5, row = Math.floor(i / 4);
  const start = V(H.x0 + (H.x1 - H.x0) * (0.25 + 0.5 * hash(i * 1.7)), H.yb + H.w * 0.2, lane * H.w * 0.35);
  const drop = start.clone().add(V(0.004 * (hash(i) - 0.5), -H.w * 1.6, 0));
  const end = slot(i);
  const toW = (v) => v.clone().multiplyScalar(shipLen).applyMatrix4(shipM);
  const dropT = o.dropT || 0.9, flyT = o.flyT || 5.5;
  let local, thr;
  if (a < 0) { local = start; thr = 0; }
  else if (a < dropT) { const u = ease(a / dropT); local = start.clone().lerp(drop, u); thr = 0.5 * u; }
  else {
    const u = clamp01((a - dropT) / flyT), e = ease(u);
    // cubic bezier: out of the drop point downward, swing out, arrive at the slot from behind
    const c1 = drop.clone().add(V(0.02, -0.05, 0)), c2 = end.clone().add(V(-0.12, -0.02 * Math.sign(end.y || 1), 0));
    const b = (s) => { const m = 1 - s; return drop.clone().multiplyScalar(m * m * m).addScaledVector(c1, 3 * m * m * s).addScaledVector(c2, 3 * m * s * s).addScaledVector(end, s * s * s); };
    local = b(e); thr = 1.4 * (1 - u) + 0.85;
  }
  const pw = toW(local);
  // heading: along the motion (sample ahead), settling to the ship's heading
  const ahead = (dt) => launchLocal(i, t + dt, tl, start, drop, end, dropT, flyT);
  const la = toW(ahead(0.08)), lb = toW(ahead(-0.08));
  const shipFwd = V(1, 0, 0).transformDirection(shipM);
  let fwd = la.sub(lb); fwd = fwd.lengthSq() > 1e-10 ? fwd.normalize() : shipFwd.clone();
  // nose-first rule: the heading is ALWAYS the direction of motion (pitching down out of the bay, then curving
  // forward); only a fighter at rest (in the bay / settled in its slot) keeps the ship's heading
  const up = V(0, 1, 0).transformDirection(shipM);
  const z = fwd.clone().cross(up).normalize(), y = z.clone().cross(fwd).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, y, z));
  return { p: pw, q, fwd, thr, a };
}
function launchLocal(i, t, tl, start, drop, end, dropT, flyT) {
  const a = t - tl;
  if (a < 0) return start.clone();
  if (a < dropT) return start.clone().lerp(drop, ease(a / dropT));
  const u = clamp01((a - dropT) / flyT), e = ease(u);
  const c1 = drop.clone().add(V(0.02, -0.05, 0)), c2 = end.clone().add(V(-0.12, -0.02 * Math.sign(end.y || 1), 0));
  const m = 1 - e;
  return drop.clone().multiplyScalar(m * m * m).addScaledVector(c1, 3 * m * m * e).addScaledVector(c2, 3 * m * e * e).addScaledVector(end, e * e * e);
}
// formation slots around a flagship (ship frame, unit = carrier length): layered chevron wings above, beside, below
export function formationSlot(i, n = 48) {
  const sq = Math.floor(i / 8), k = i % 8;
  const layers = [[0.0, -0.13, 0.0], [0.02, -0.06, 0.2], [0.02, -0.06, -0.2], [-0.1, -0.22, 0.0], [0.16, -0.11, 0.12], [0.16, -0.11, -0.12], [-0.22, -0.12, 0.15], [-0.22, -0.12, -0.15]];
  const c = layers[sq % layers.length];
  const side = k % 2 ? 1 : -1, nn = Math.ceil(k / 2);
  return V(0.75 * c[0] + 0.1 - nn * 0.01, 0.75 * c[1] + (k % 3 - 1) * 0.002, 0.75 * c[2] + side * nn * 0.009);
}

// ------------------------------------------------------------------------------------------------ flagship death
// chain explosions along the hull, then the break: two clipped halves drift and turn apart, burning.
// halves: [meshA, meshB] (carrier meshes with one clipping plane each). Returns nothing; positions the halves.
export function flagshipDeath(fx, t, t0, shipP, shipQ, len, halves, seed, o = {}) {
  const a = t - t0;
  const fwd = V(1, 0, 0).applyQuaternion(shipQ), up = V(0, 1, 0).applyQuaternion(shipQ), side = V(0, 0, 1).applyQuaternion(shipQ);
  const tb = o.breakAt ?? 3.2;                                   // the big internal blast
  const along = (u) => shipP.clone().addScaledVector(fwd, u * len);
  // 1. hits walking along the hull before the break
  for (let i = 0; i < 9; i++) {
    const ti = i * 0.33 + hash(seed + i) * 0.2, u = -0.4 + 0.75 * hash(seed + i * 3);
    const hp = along(u).addScaledVector(up, len * 0.03 * (hash(seed + i * 5) - 0.2)).addScaledVector(side, len * 0.06 * (hash(seed + i * 7) - 0.5));
    explode(fx, hp, a - ti, len * (0.05 + 0.04 * hash(seed + i)), seed * 10 + i, { debris: 4, ring: i % 3 === 0, balls: 8, life: 0.9 });
  }
  // 2. the break: halves separate around the mid point
  const bu = o.breakU ?? 0.05, bp = along(bu);
  const s = Math.max(0, a - tb), sep = len * (0.02 * s + 0.006 * s * s), turn = 0.05 * s + 0.01 * s * s;
  halves.forEach((h, k) => {
    const sd = k ? -1 : 1;
    h.visible = true;
    const q = shipQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), sd * turn)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), sd * turn * 0.4));
    h.quaternion.copy(q);
    // pivot about the break point
    const off = shipP.clone().sub(bp).applyQuaternion(shipQ.clone().invert()).applyQuaternion(q);
    h.position.copy(bp).add(off).addScaledVector(fwd, sd * sep).addScaledVector(up, -len * 0.004 * s);
    h.scale.setScalar(len / (o.designLen || 1));
    h.updateMatrixWorld();
    const n = V(1, 0, 0).applyQuaternion(q).multiplyScalar(-sd);
    const pp = bp.clone().addScaledVector(fwd, sd * sep);
    h.material.clippingPlanes[0].setFromNormalAndCoplanarPoint(n, pp);
  });
  if (a >= tb) {
    explode(fx, bp, a - tb, len * 0.32, seed * 7 + 99, { debris: 26, sparks: 50, balls: 22, life: 1.8, smoke: 1.4, embers: 40, chunk: 0.5, flash: 0.55 });
    // fire burning along both broken faces, venting smoke, drifting apart
    for (let k = 0; k < 2; k++) {
      const sd = k ? -1 : 1, face = bp.clone().addScaledVector(fwd, sd * sep);
      for (let j = 0; j < 7; j++) {
        const jp = face.clone().addScaledVector(up, len * 0.04 * (hash(seed + j * 3 + k) - 0.5)).addScaledVector(side, len * 0.08 * (hash(seed + j * 5 + k) - 0.5));
        const fl = 0.7 + 0.3 * Math.sin(t * 8 + j * 2.1 + k);
        fx.fire.add(jp, len * (0.025 + 0.02 * hash(j + k)), [1, 1, 1], fl * Math.min(1, s * 2), 2, 2, seed + j + k * 10, 0.75, t * 0.3 + j);
        for (let m = 0; m < 3; m++) fx.smoke.add(jp.clone().addScaledVector(up, len * 0.02 * m).addScaledVector(fwd, -sd * len * 0.01 * m * s), len * (0.03 + 0.02 * m), [0.14, 0.12, 0.11], 0.35 * Math.min(1, s), 3, 0, seed + j * 7 + m + k);
      }
      // secondary blasts along the halves
      for (let j = 0; j < 4; j++) explode(fx, face.clone().addScaledVector(fwd, sd * len * (0.1 + 0.18 * j)), s - 1.1 - j * 0.9, len * 0.08, seed * 3 + j + k * 20, { debris: 5, balls: 9, life: 1 });
    }
  }
  return { broken: a >= tb };
}

// ------------------------------------------------------------------------------------------------ an ARKS fighter (Shard) dying
export function shardDeath(fx, p, age, len, seed, vel) {
  explode(fx, p, age, len * 1.6, seed, { vel, stone: true, debris: 7, sparks: 16, balls: 8, life: 0.7, smoke: 0.5, embers: 10, chunk: 0.8, ringK: 0.35, flash: 0.2, ringA: 0.45 });
  // the amber core light snuffing out
  if (age >= 0 && age < 0.5) fx.fire.add(p.clone().addScaledVector(vel || V(0, 0, 0), age), len * 0.8, [3, 1.3, 0.3], 1 - age / 0.5, 0, 2, seed);
}
export function fighterDeath(fx, p, age, len, seed, vel) {
  explode(fx, p, age, len * 1.8, seed, { vel, debris: 6, sparks: 22, balls: 10, life: 0.8, smoke: 0.7, embers: 12, chunk: 0.9, ringK: 0.35, flash: 0.2, ringA: 0.45 });
}
