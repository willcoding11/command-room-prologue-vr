// vfx.js : physically-motivated destruction effects for vacuum (v5 rebuild).
//
//   Blasts         raymarched volumetric fireballs: instanced proxy cubes, each a sphere-bounded volume of 3D fbm
//                  density, emission from a blackbody temperature ramp (white -> yellow -> orange -> dark red), soot
//                  absorption, front-to-back compositing (premultiplied alpha), depth tested against the ships.
//   vacuumBlast    one explosion in vacuum: a very short flash, a lobed fireball expanding at CONSTANT speed (no air to
//                  slow it, nothing rises or billows), self-similar noise so the structure expands with the gas, the
//                  column density falling as 1/R^2 so it goes transparent fast, temperature dropping in a fraction of a
//                  second (radiative cooling), a dark soot remnant that thins out over ~2 s; sparks and hot fragments
//                  on straight lines at constant velocity, cooling from white to red as they fly.
//   wreckFX        drives the volumetric blasts, venting and hot debris streaks for a baked wreck (wreck.js) from the
//                  bake's own failure events, so every explosion happens exactly where and when the structure fails.
import * as THREE from 'three';
import { NOISE, TAIL } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const randDir = (i) => { const u = hash(i) * 2 - 1, a = hash(i + 0.5) * Math.PI * 2, r = Math.sqrt(1 - u * u); return V(r * Math.cos(a), u, r * Math.sin(a)); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const BBODY = /* glsl */ `
  vec3 bbody(float t) {                 // t: 0 cold .. 1 hottest. roughly 900 K .. 6000 K, HDR
    vec3 c = mix(vec3(0.0), vec3(0.42, 0.03, 0.0), smoothstep(0.0, 0.18, t));
    c = mix(c, vec3(1.4, 0.28, 0.02), smoothstep(0.15, 0.4, t));
    c = mix(c, vec3(3.0, 1.35, 0.25), smoothstep(0.38, 0.65, t));
    c = mix(c, vec3(5.0, 3.6, 1.6), smoothstep(0.62, 0.85, t));
    return mix(c, vec3(8.0, 7.4, 6.6), smoothstep(0.85, 1.0, t));
  }`;

export class Blasts {
  constructor(n = 256) {
    this.n = n; this.count = 0;
    const g = new THREE.InstancedBufferGeometry();
    const box = new THREE.BoxGeometry(2, 2, 2);
    g.index = box.index; g.setAttribute('position', box.attributes.position);
    const IA = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aC = IA(4); this.aP = IA(4); this.aQ = IA(4);
    g.setAttribute('aC', this.aC); g.setAttribute('aP', this.aP); g.setAttribute('aQ', this.aQ);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: V(0.3, 0.28, -0.91).normalize() }, uSunCol: { value: new THREE.Color(1.0, 0.95, 0.88) }, uSteps: { value: 28 } },
      vertexShader: /* glsl */ `
        attribute vec4 aC, aP, aQ;   // C: centre, radius.  P: hot, density, soot, seed.  Q: hollow, lobes, stretch dir xy (unused z)
        varying vec3 vW; varying vec4 vC, vP, vQ;
        void main() {
          vec3 w = aC.xyz + position * aC.w;
          vW = w; vC = aC; vP = aP; vQ = aQ;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; uniform vec3 uSunCol; uniform float uSteps;
        varying vec3 vW; varying vec4 vC, vP, vQ;
        ${NOISE}
        ${BBODY}
        float h12(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec3 ro = cameraPosition, rd = normalize(vW - ro);
          vec3 oc = ro - vC.xyz; float R = vC.w;
          float b = dot(oc, rd), c = dot(oc, oc) - R * R, h = b * b - c;
          if (h <= 0.0) discard;
          h = sqrt(h);
          bool inside = c < 0.0;
          if (inside == gl_FrontFacing) discard;          // draw each volume once: front faces from outside, back from inside
          float t0 = max(0.0, -b - h), t1 = -b + h;
          float hot = vP.x, dens = vP.y, soot = vP.z, seed = vP.w, hollow = vQ.x, lobes = vQ.y;
          int N = int(uSteps);
          float dt = (t1 - t0) / uSteps;
          float tt = t0 + dt * h12(gl_FragCoord.xy + seed);
          vec3 col = vec3(0.0); float T = 1.0;
          vec3 so = vec3(seed * 1.7, seed * 3.1, seed * 0.7);
          for (int i = 0; i < 48; i++) {
            if (i >= N || T < 0.02) break;
            vec3 q = (ro + rd * tt - vC.xyz) / R;        // 0..1 inside the bounding sphere; self-similar as it expands
            float r = length(q);
            vec3 dir = q / max(r, 1e-4);
            float lobe = snoise(dir * 1.6 + so) * 0.5 + snoise(dir * 3.4 + so * 2.0) * 0.25;   // jets / lobes by direction
            float edge = 0.78 + lobes * 0.22 * lobe;
            vec3 wq = q * 2.0 + so;
            wq += 0.35 * vec3(snoise(q * 1.3 + so.yzx), snoise(q * 1.3 + so.zxy + 7.0), snoise(q * 1.3 + so + 13.0));   // domain warp: curdled, not round
            float n = fbm(wq, 5);
            float rr = r / edge;
            float v = (1.0 - rr) * 1.6 + n * 1.1 - 0.05;
            float d = smoothstep(0.0, 0.55, v);
            d *= smoothstep(hollow - 0.3, hollow + 0.15, rr + n * 0.25);   // the centre empties as the gas flies outward
            d *= dens;
            if (d > 0.002) {
              float n2 = snoise(q * 5.0 + so * 4.0);
              float temp = hot * (1.45 - 0.95 * rr + 0.7 * n) * (0.8 + 0.4 * n2);
              float tc = clamp(temp, 0.0, 1.0);
              vec3 emit = bbody(tc) * pow(tc, 1.3) * 2.2 * smoothstep(0.45, 0.66, tc);     // r7b: 0.30-0.55 still left dim orange (rust-brown) puffs. r7 (critic r3, user: no red): cool gas stops emitting, soot takes over
              // soot: absorbs, and scatters a little sun (dark grey-brown), lit side brighter
              float lit = 0.35 + 0.65 * clamp(dot(dir, uSun) * 0.5 + 0.5, 0.0, 1.0);
              vec3 scat = vec3(0.08, 0.08, 0.085) * uSunCol * lit * soot;   // r7: neutral grey soot (was brown)
              float sigma = d * (2.5 + 7.0 * soot);
              float dtn = dt / R;
              float a = 1.0 - exp(-sigma * dtn);
              col += T * (emit * d * 7.0 * dtn + scat * a);
              T *= 1.0 - a;
            }
            tt += dt;
          }
          float A = 1.0 - T;
          gl_FragColor = vec4(col, A);
          ${TAIL}
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
    this.geo = g;
  }
  reset() { this.count = 0; }
  // p centre, R bounding radius (world), hot 0..1 temperature, dens 0..~3, soot 0..1, seed, hollow 0..0.8, lobes 0..1
  add(p, R, hot, dens, soot, seed, hollow = 0, lobes = 1) {
    if (this.count >= this.n || dens < 0.004 || R <= 0) return;
    const i = this.count++;
    this.aC.array.set([p.x, p.y, p.z, R], i * 4);
    this.aP.array.set([hot, dens, soot, seed % 97], i * 4);
    this.aQ.array.set([hollow, lobes, 0, 0], i * 4);
  }
  commit() {
    this.geo.instanceCount = this.count;
    for (const a of [this.aC, this.aP, this.aQ]) { a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.count * a.itemSize); }
  }
}

// attach the volumetric system to an existing FX bundle (battle.js) once
export function withBlasts(fx, parent, n = 256) {
  if (!fx.blasts) {
    fx.blasts = new Blasts(n); parent.add(fx.blasts.mesh);
    const r0 = fx.reset.bind(fx), c0 = fx.commit.bind(fx);
    fx.reset = (t) => { r0(t); fx.blasts.reset(); };
    fx.commit = (cam, size) => { c0(cam, size); fx.blasts.mat.uniforms.uSteps.value = size.h > 600 ? 32 : 26; fx.blasts.commit(); };
  }
  return fx;
}

// ------------------------------------------------------------------------------------------------ one blast in vacuum
// p: centre (Vector3), age: s since detonation, s: size (fireball radius at ~0.35 s), seed.
// o: { vel: drift of the whole event, sparks, frags, soot (0..1), flash (0..1), life (time scale), lobes (sub-balls) }
const ss5 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function vacuumBlast(fx, p, age, s, seed, o = {}) {
  if (age < 0) return;
  const T = o.life ?? 1, a = age / T, vel = o.vel;
  const P = (t) => (vel ? p.clone().addScaledVector(vel, t) : p.clone());
  const c = P(age);
  // 1. the flash: a few frames of white light (an energy release, not a lingering glow)
  const fk = o.flash ?? 1;
  if (a < 0.1 && fk > 0) { const f = Math.exp(-a * 45); fx.fire.add(c, s * (0.45 + 1.5 * a), [4, 3.8, 3.4].map((x) => x * fk), f, 0, 5, seed); fx.fire.add(c, s * 2.0, [0.7, 0.6, 0.5].map((x) => x * fk), f * 0.25, 0, 0, seed + 1); }
  // 2. the fireball: lobes of hot gas flying out at constant speeds; each an expanding self-similar volume
  const nl = o.lobes ?? 4, sootK = o.soot ?? 0.7;
  for (let i = 0; i < nl; i++) {
    const d = i === 0 ? V(0, 0, 0) : randDir(seed * 13 + i * 7);
    const vOut = i === 0 ? 0 : s * (0.35 + 0.5 * hash(seed + i * 3)) / T;      // lobe centre speed
    const vExp = s * (i === 0 ? 2.6 : 1.7 + 0.8 * hash(seed + i * 5)) / T;     // expansion speed of the gas front
    const r0 = s * (i === 0 ? 0.35 : 0.22);
    const R = r0 + vExp * age;
    const m = i === 0 ? 1 : 0.55 + 0.4 * hash(seed + i * 11);
    const cl = c.clone().addScaledVector(d, vOut * age);
    // column density ~ mass / R^2 ; temperature falls fast (adiabatic expansion + radiation)
    const dens = m * Math.pow(r0 / R, 2) * 4.5 * (1 - ss5(2.2 * T, 3.0 * T, age));   // r7: fades out before it is dropped (no pop)
    const hot = Math.exp(-a / (0.36 + 0.12 * hash(seed + i))) * 1.3 * (o.hotK ?? 1);
    const sootNow = clamp01(sootK * (0.25 + 1.2 * (1 - hot)));
    const hollow = Math.min(0.62, a * 0.5);
    fx.blasts.add(cl, R * 1.25, hot, dens * (0.65 + 0.5 * sootK * (1 - hot) + 0.35 * hot), sootNow, seed * 7 + i, hollow, 1);
  }
  // 3. sparks: molten droplets on straight lines, constant velocity; colour cools white -> orange -> red, then gone
  const ns = o.sparks ?? 40;
  for (let i = 0; i < ns; i++) {
    const d = randDir(seed * 17 + i * 3), v = s * (4 + 10 * Math.pow(hash(seed + i * 11), 1.5)) / T, life = (0.6 + 1.4 * hash(seed + i * 13)) * T;
    if (age > life) continue;
    const heat = Math.exp(-age / (life * 0.45));
    const head = c.clone().addScaledVector(d, v * age), tail = c.clone().addScaledVector(d, v * Math.max(0, age - 0.05 * T));
    const col = heat > 0.6 ? [6, 4.6, 2.6] : heat > 0.3 ? [5, 2.4, 0.7] : [2.6, 1.2, 0.35];   // r7: cools to amber, never red
    fx.bolts.add(tail, head, col, Math.min(1, heat * 1.6) * (1 - age / life), s * 0.018, 1.0, 0.95);
  }
  // 4. hot fragments: small tumbling pieces with a glowing trail; they never slow down
  const nf = o.frags ?? 10, CH = o.stone ? fx.stones : fx.chunks;
  for (let i = 0; i < nf; i++) {
    const d = randDir(seed * 7 + i * 5), v = s * (1.2 + 3.5 * hash(seed + i * 19)) / T;
    const q = c.clone().addScaledVector(d, v * age);
    const sz = s * (0.04 + 0.12 * Math.pow(hash(seed + i * 23), 2)) * (o.chunk || 1);
    const sp = (hash(seed + i * 29) - 0.5) * 8;
    CH.add(q, sz, age * sp + i, age * sp * 0.7 + i * 2, age * sp * 0.4);
    const heat = Math.exp(-age / (0.9 * T * (0.6 + hash(seed + i))));
    if (heat > 0.03) {
      fx.fire.add(q, sz * 1.3, [4, 1.7, 0.45], heat * 0.9, 0, 1.2, seed + i);
      fx.bolts.add(c.clone().addScaledVector(d, v * Math.max(0, age - 0.35 * T)), q, [3.2, 1.1, 0.25], heat * 0.7, sz * 0.35, 0.9, 1);
    }
  }
}

// ------------------------------------------------------------------------------------------------ baked wreck driver
// inst: WreckInstance (placed in world), age: s since the start of the bake. o: { k: vfx size multiplier, vent: bool }
// Event kinds from the bake: hit (impact on the skin), crawl (failure spreading: plates tearing loose), internal
// (a compartment / reactor going up inside), snap (the spine breaking: the biggest blast).
const _v = V(0, 0, 0);
export function wreckFX(fx, inst, age, o = {}) {
  const W = inst.W, sc = inst.mesh.scale.x, k = o.k ?? 1;
  inst.mesh.updateMatrixWorld();
  for (let e = 0; e < W.events.length; e++) {
    const ev = W.events[e], a = age - ev.t;
    if (a < 0 || a > 4) continue;
    const p = inst.mesh.localToWorld(_v.set(ev.p[0], ev.p[1], ev.p[2]).clone());
    const seed = 101 + e * 13;
    const R = Math.min(ev.r, W.designLen * 0.5);     // blast radius cap (fighters use a huge impulse radius)
    if (ev.kind === 'hit') vacuumBlast(fx, p, a, R * 0.55 * sc * k, seed, { lobes: 3, sparks: 36, frags: 6, soot: 0.6, flash: 0.7, life: 0.8 });
    else if (ev.kind === 'crawl') vacuumBlast(fx, p, a, R * 0.16 * sc * k, seed, { lobes: e % 3 === 0 ? 1 : 0, sparks: 22, frags: 2, soot: 0.3, flash: 0.35, life: 0.4 });   // tearing plates: sparks and a pop, rarely a fireball
    else if (ev.kind === 'internal') vacuumBlast(fx, p, a, R * 0.42 * sc * k, seed, { lobes: 3, sparks: 60, frags: 12, soot: 0.8, flash: 0.9, life: 0.9 });
    else if (ev.kind === 'snap') vacuumBlast(fx, p, a, R * 0.5 * sc * k, seed, { lobes: 4, sparks: 120, frags: 22, soot: 0.9, flash: 1.3, life: 1.2 });
  }
  // venting and hot streaks on freshly released pieces: atmosphere and burning gas jetting from the torn compartments
  // for a moment, then nothing (no oxygen); fast small pieces leave short incandescent streaks while they are hot.
  const N = W.N, rel = W.rel;
  for (let i = 0; i < N; i++) {
    const r = rel[i]; if (r < 0) continue;
    const a = age - r; if (a < 0 || a > 3) continue;
    const ch = W.chunks[i], size = ch.size * sc;
    const pNow = inst.chunkWorld(i, age), pOld = inst.chunkWorld(i, Math.max(r, age - 0.18));
    const heat = Math.exp(-a / 0.9);
    if (W.torn[i] && ch.interior > 0 && a < 1.4 && hash(i * 3.7) < 0.35) {
      // short vent: a small volume streaming off the piece, moving with it
      const vr = size * (0.25 + 0.9 * a);
      fx.blasts.add(pNow, vr, 0.55 * Math.exp(-a / 0.35), 1.6 * Math.pow(0.25 / (0.25 + a), 2), 0.6, i * 7.3, 0.1, 1);
    }
    const sp = pNow.distanceTo(pOld) / Math.max(1e-3, Math.min(0.18, age - r));
    if (W.torn[i] && heat > 0.05 && ch.size < 1.2 && sp > size * 1.5) fx.bolts.add(pOld, pNow, [3.4, 1.2, 0.3], heat, size * 0.18, 0.8, 1);
  }
}

// ------------------------------------------------------------------------------------------------ who fired it
// Every 'hit' event of a baked wreck is made by a visible enemy: a Shard on an attack run (nose-first, straight in at
// the hull point, then a banked break-away), firing a 3-round burst whose last bolt lands exactly at the event time on
// the event's hull point (bolt travel time from the muzzle, muzzle flash at the shooter). enemyDir: where the enemy
// comes from (world). o: { pool (ShipPool to draw the shooter), len (shooter length), speed (bolt), col }
import { Flight, poseOf, engineGlow } from './battle.js';
const _sh = new Map();
export function wreckShooters(F, inst, age, seed, enemyDir, o = {}) {
  const W = inst.W, fx = F.fx, sp = o.speed ?? 25, col = o.col || [7, 2.4, 0.6];
  inst.mesh.updateMatrixWorld();
  const centre = inst.mesh.getWorldPosition(new THREE.Vector3());
  W.events.forEach((ev, e) => {
    if (ev.kind !== 'hit') return;
    if (age < ev.t - 4 || age > ev.t + 3) return;
    const P = inst.mesh.localToWorld(V(ev.p[0], ev.p[1], ev.p[2]));
    const key = inst.mesh.uuid + e;
    let S = _sh.get(key);
    if (!S || !S.P.equals(P)) {
      const n = P.clone().sub(centre).normalize().addScaledVector(enemyDir, 0.9).normalize();
      const tan = n.clone().cross(V(0, 1, 0)).normalize().multiplyScalar(hash(seed + e) < 0.5 ? 1 : -1);
      const D = 16 + 6 * hash(seed * 3 + e);
      const S0 = P.clone().addScaledVector(n, D);               // where it fires from
      const tf = ev.t - D / sp;                                  // fire time of the last round (bake time)
      const fl = new Flight([[tf - 3, S0.clone().addScaledVector(n, 18)], [tf - 1.2, S0.clone().addScaledVector(n, 7)], [tf, S0], [tf + 0.9, S0.clone().addScaledVector(n, -3).addScaledVector(tan, 5)], [tf + 2.5, S0.clone().addScaledVector(tan, 16).addScaledVector(n, 5)]]);
      S = { P: P.clone(), fl, tf, D };
      _sh.set(key, S);
    }
    const path = (t) => S.fl.pos(t);
    const ps = poseOf(path, age);
    if (o.pool) { o.pool.add(ps.p, ps.q, o.len ?? 0.5); engineGlow(fx, ps, o.len ?? 0.5, 1, [2, 1, 0.3]); }
    for (let r = 0; r < 3; r++) {
      const tr = S.tf - (2 - r) * 0.07, a = age - tr;
      const src = poseOf(path, tr), mz = src.p.clone().addScaledVector(src.fwd, (o.len ?? 0.5) * 0.5);
      const tgt = r === 2 ? P : P.clone().add(V(hash(seed + e + r) - 0.5, hash(seed + e + r + 0.3) - 0.5, hash(seed + e + r + 0.6) - 0.5).multiplyScalar(1.2));
      const d = tgt.clone().sub(mz), L = d.length(); d.normalize();
      const flight = L / sp;
      if (a < 0) continue;
      if (a < 0.05) fx.fire.add(mz, 0.5, col, 1 - a / 0.05, 0, 3, seed + r);            // muzzle flash
      if (a < flight) fx.bolts.add(mz.clone().addScaledVector(d, Math.max(0, sp * a - 1.4)), mz.clone().addScaledVector(d, sp * a), col, 1, 0.07, 2, 0.9);
      else if (r < 2 && a < flight + 0.3) fx.fire.add(tgt, 0.8, [5, 3, 1.2], 1 - (a - flight) / 0.3, 0, 2, seed + r);   // the first rounds spark on the plating
    }
  });
}
