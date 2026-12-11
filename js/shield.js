// shield.js : blue force-field shields. The shell is baked once per ship model by tools/shield_blender.py (a voxel-
// remeshed, smoothed, inflated envelope of the hull: conforming, not a sphere). Invisible until hit. A hit shows a hot
// core, a hex-textured ripple running across the shell surface (distances are measured on the shell, so the ripple
// follows its curvature) and a fresnel rim glow near the hit; nearby hull is lit blue by a short-lived point light.
// Failure: hits grow brighter and spread wider (stress), the whole shell flickers into view (show), then noise-driven
// holes and cracks open and it collapses (crack 0..1). All pure functions of time.
import * as THREE from 'three';

const NH = 24;
const VERT = /* glsl */ `
varying vec3 vObj; varying vec3 vW; varying vec3 vN; varying vec3 vNo;
void main() {
  vObj = position; vNo = normal;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
#define NH ${NH}
uniform vec3 uHP[NH]; uniform float uHT[NH]; uniform float uHS[NH];
uniform float uStress, uShow, uCrack, uTime, uCell, uLen;
varying vec3 vObj; varying vec3 vW; varying vec3 vN; varying vec3 vNo;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// distance to the nearest hex-cell edge (0 on the edge, 0.5 in the centre)
float hexEdge(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hc = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
  vec2 q = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw;
  q = abs(q);
  return 0.5 - max(dot(q, s * 0.5), q.x);
}
float hexLines(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
  float e = hexEdge(p.yz * uCell) * w.x + hexEdge(p.xz * uCell) * w.y + hexEdge(p.xy * uCell) * w.z;
  return smoothstep(0.09, 0.0, e);
}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  float hex = hexLines(vObj, normalize(vNo));
  float I = 0.0, J = 0.0;
  for (int i = 0; i < NH; i++) {
    float a = uHT[i]; if (a < 0.0 || a > 1.4) continue;
    float s = uHS[i] * uLen;
    float d = length(vObj - uHP[i]);
    float life = 0.75 + 0.5 * uStress;
    float fade = max(0.0, 1.0 - a / life); fade *= fade;
    float core = exp(-d * d / (0.0016 * s * s)) * exp(-a * 9.0) * 2.2;
    float R = (0.14 + 0.22 * uStress) * s * pow(a, 0.55);
    float w = (0.025 + 0.02 * uStress) * s;
    float ring = exp(-pow((d - R) / w, 2.0)) * fade;
    float area = exp(-d / ((0.05 + 0.12 * uStress) * s)) * fade;
    I += core + ring * (0.25 + 0.8 * hex) + area * (0.18 * hex + 0.6 * fres);
    J += area;
  }
  // the whole shell, flickering while it fails
  float flick = uShow * (0.05 + 0.35 * fres + 0.3 * hex * (0.3 + fres));
  I += flick;
  // collapse: holes eat the shell from noise, their edges burn bright, then everything fades
  if (uCrack > 0.0) {
    float n = vnoise(vObj / uLen * 9.0) * 0.65 + vnoise(vObj / uLen * 23.0) * 0.35;
    float th = uCrack * 1.25 - 0.15;
    if (n < th) discard;
    float edge = smoothstep(0.07, 0.0, n - th);
    I += edge * 1.6 * (1.0 - smoothstep(0.75, 1.0, uCrack)) + hex * 0.6 * (1.0 - uCrack);
    I *= 1.0 - smoothstep(0.8, 1.0, uCrack);
  }
  I *= 0.75 / (1.0 + 0.6 * uStress);
  vec3 col = mix(vec3(0.25, 0.55, 1.6), vec3(0.85, 0.95, 1.6), clamp(I * 0.25, 0.0, 1.0));
  gl_FragColor = vec4(col * I, 1.0);
}`;

export class Shield {
  constructor(S, role, parent, nLights = 3) {
    const geo = S[role].shield;
    this.ok = !!geo; this.S = S; this.role = role;
    const L = S[role].len;
    this.u = {
      uHP: { value: Array.from({ length: NH }, () => new THREE.Vector3()) }, uHT: { value: new Array(NH).fill(-1) }, uHS: { value: new Array(NH).fill(1) },
      uStress: { value: 0 }, uShow: { value: 0 }, uCrack: { value: 0 }, uTime: { value: 0 }, uCell: { value: 28 / L }, uLen: { value: L },
    };
    this.mesh = new THREE.Mesh(geo || new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.renderOrder = 5; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
    if (geo) { this._ray = new THREE.Raycaster(); geo.computeBoundingSphere(); geo.computeBoundingBox(); }
    // blue light spilling onto the hull near the latest hits
    this.lights = Array.from({ length: nLights }, () => { const l = new THREE.PointLight(0x5fa0ff, 0, 1, 2); parent.add(l); return l; });
  }
  // place it exactly like the ship: world position p, quaternion q, world length len
  place(p, q, len) {
    this.mesh.position.copy(p); this.mesh.quaternion.copy(q); this.mesh.scale.setScalar(len / this.S[this.role].len);
    this.mesh.updateMatrixWorld(true); this.len = len;
  }
  // where a bolt from `from` toward `to` meets the shell (world), or null
  intersect(from, to) {
    if (!this.ok) return null;
    const d = to.clone().sub(from), L = d.length(); d.normalize();
    this._ray.set(from, d); this._ray.far = L * 1.5;
    const vis = this.mesh.visible; this.mesh.visible = true;
    this.mesh.material.side = THREE.FrontSide;
    const h = this._ray.intersectObject(this.mesh, false)[0];
    this.mesh.visible = vis;
    return h ? h.point.clone() : null;
  }
  // hits: [{ p: world point on the shell, t: impact time, s: size (1 = normal) }]; state: { stress, show, crack }
  update(t, hits, state = {}) {
    if (!this.ok) return;
    const live = hits.filter((h) => t - h.t >= 0 && t - h.t < 1.4).sort((a, b) => b.t - a.t).slice(0, NH);
    const u = this.u;
    for (let i = 0; i < NH; i++) {
      const h = live[i];
      if (!h) { u.uHT.value[i] = -1; continue; }
      u.uHP.value[i].copy(this.mesh.worldToLocal(h.p.clone())); u.uHT.value[i] = t - h.t; u.uHS.value[i] = h.s ?? 1;
    }
    u.uStress.value = state.stress ?? 0; u.uShow.value = state.show ?? 0; u.uCrack.value = state.crack ?? 0; u.uTime.value = t;
    this.mesh.visible = live.length > 0 || u.uShow.value > 0.01 || (u.uCrack.value > 0 && u.uCrack.value < 1);
    this.lights.forEach((l, i) => {
      const h = live[i];
      if (!h || t - h.t > 0.45) { l.intensity = 0; return; }
      const a = t - h.t, c = this.mesh.getWorldPosition(new THREE.Vector3());
      l.position.copy(h.p).lerp(c, 0.06);
      l.distance = this.len * (0.35 + 0.25 * (state.stress ?? 0));
      l.intensity = (h.s ?? 1) * 4 * this.len * Math.exp(-a * 7) * (1 + 0.8 * (state.stress ?? 0));
    });
  }
  hide() { this.mesh.visible = false; this.lights.forEach((l) => (l.intensity = 0)); }
}

// ------------------------------------------------------------------------------------------------ who is shooting
// A visible barrage on one shielded ship: a squadron of Shards flying repeated attack runs (nose-first Catmull-Rom
// flights: run in, two 3-round bursts, banked break-away) plus an ark standing off and firing heavy lances. Every bolt
// leaves a muzzle (flash), travels at its speed, and stops where it meets the shield shell (raycast at fire time); once
// the shield is down (tDown) the same shots land on the hull. Returns the shield hits for Shield.update.
// o: { shield, shipP, shipQ, L (world length), hullGeo, designLen, t0, tDown, tStop, seed, pool, slen, shards, arkPool, arkP, arkLen }
import { Flight, poseOf, engineGlow, hullHit, hash } from './battle.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _bar = new Map();
export function barrage(F, t, o) {
  const fx = F.fx, sp = o.speed ?? 70, col = [7, 2.4, 0.6], hits = [], seed = o.seed ?? 1;
  // everything is cached in the ship's rigid frame (so it rides along with a moving ship) and drawn in world space
  const Mr = new THREE.Matrix4().compose(o.shipP, o.shipQ, V3(1, 1, 1)), Mi = Mr.clone().invert(), k0 = o.L / o.designLen;
  const W_ = (v) => v.clone().applyMatrix4(Mr);
  const P = o.hullGeo.attributes.position, nV = P.count;
  const hullPt = (k) => V3(P.getX(k), P.getY(k), P.getZ(k)).multiplyScalar(k0);
  const key = o.key ?? o.shield.mesh.uuid;
  let B = _bar.get(key);
  if (!B) { B = { runs: new Map(), lances: new Map() }; _bar.set(key, B); }
  const fwdS = V3(1, 0, 0), upS = V3(0, 1, 0);
  const shot = (cache, id, mz, aimK, tf, speed) => {
    let s = cache.get(id);
    if (!s) {
      // aim: of a few random hull vertices, the one nearest the shooter
      let aim = null, bd = 1e9;
      for (let j = 0; j < 6; j++) { const q = hullPt(Math.floor(hash(aimK * 13 + j * 7.1) * nV)); const d = q.distanceTo(mz); if (d < bd) { bd = d; aim = q; } }
      const siW = tf < o.tDown ? o.shield.intersect(W_(mz), W_(aim)) : null, si = siW ? siW.applyMatrix4(Mi) : null;
      const up = !!si && tf + mz.distanceTo(si) / speed < o.tDown;     // the shell is still there when the bolt arrives
      const imp = up ? si : aim;
      s = { mz: mz.clone(), imp, ti: tf + mz.distanceTo(imp) / speed, up };
      cache.set(id, s);
    }
    return s;
  };
  // the Shard squadron
  for (let k = 0; k < (o.shards ?? 6); k++) {
    for (let r = 0; r < 6; r++) {
      const ts = o.t0 + k * 0.75 + r * 4.6 - 1.5;
      if (ts > o.tStop || t < ts - 0.2 || t > ts + 5) continue;
      const id = k * 100 + r;
      let R = B.runs.get(id);
      if (!R) {
        const h = hash(seed * 31 + id);
        const along = (hash(seed + id * 3) - 0.5) * 0.7 * o.L;
        const C = V3(0, 0, 0).addScaledVector(fwdS, along);
        const az = (k * 0.9 + r * 2.3 + h) % (Math.PI * 2), el = (hash(id * 7 + seed) - 0.3) * 0.9;
        const dir = V3(0, 0, 0).addScaledVector(upS, Math.sin(el)).add(V3(0, 0, 1).multiplyScalar(Math.cos(el) * Math.cos(az))).addScaledVector(fwdS, Math.cos(el) * Math.sin(az) * 0.6).normalize();
        const side = dir.clone().cross(upS).normalize();
        const sc = o.L / 32;
        const fl = new Flight([[ts, C.clone().addScaledVector(dir, 95 * sc).addScaledVector(side, 25 * sc)], [ts + 1.4, C.clone().addScaledVector(dir, 34 * sc).addScaledVector(side, 3 * sc)],
          [ts + 2.2, C.clone().addScaledVector(dir, 19 * sc)], [ts + 3.0, C.clone().addScaledVector(dir, 13 * sc).addScaledVector(side, 13 * sc).addScaledVector(upS, 6 * sc)],
          [ts + 4.4, C.clone().addScaledVector(dir, 40 * sc).addScaledVector(side, 45 * sc).addScaledVector(upS, 18 * sc)]]);
        R = { fl, ts, shots: new Map() }; B.runs.set(id, R);
      }
      const pathL = (tt) => R.fl.pos(tt), path = (tt) => R.fl.pos(tt).applyMatrix4(Mr);
      if (t >= ts && t < ts + 4.8) { const ps = poseOf(path, t); o.pool.add(ps.p, ps.q, o.slen); engineGlow(fx, ps, o.slen, 1, [2, 1, 0.3]); }
      for (let b = 0; b < 2; b++) for (let j = 0; j < 3; j++) {
        const tf = ts + 1.45 + b * 0.5 + j * 0.08; if (tf > o.tStop) continue;
        const src = poseOf(pathL, tf), mz = src.p.clone().addScaledVector(src.fwd, o.slen * 0.55);
        const s = shot(R.shots, b * 10 + j, mz, seed * 7 + id * 10 + b, tf, sp);
        drawBolt(fx, t, tf, s, sp, col, 0.07, 1.6, seed + id + j, o, hits, 1, 1.4, Mr);
      }
    }
  }
  // the ark: heavy lances from its bow every ~1.1 s
  if (o.arkP) {
    const aq = new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), o.shipP.clone().sub(o.arkP).normalize());
    o.arkPool.add(o.arkP, aq, o.arkLen);
    const bow = o.arkP.clone().addScaledVector(V3(1, 0, 0).applyQuaternion(aq), o.arkLen * 0.5);
    for (let n = 0; n < 40; n++) {
      const tf = o.t0 + 0.6 + n * 1.1 + hash(n + seed) * 0.3; if (tf > o.tStop) break;
      if (t < tf) break;
      const s = shot(B.lances, n, bow.clone().applyMatrix4(Mi), seed * 5 + n * 3.3, tf, 150);
      drawBolt(fx, t, tf, s, 150, [8, 3.2, 0.9], 0.3, 4.0, seed + n * 9, o, hits, 1.9, 6, Mr);
    }
  }
  return hits;
}
function drawBolt(fx, t, tf, s0, sp, col, w, flashS, sd, o, hits, size, blen, Mr) {
  const a = t - tf; if (a < 0) return;
  const s = { mz: s0.mz.clone().applyMatrix4(Mr), imp: s0.imp.clone().applyMatrix4(Mr), ti: s0.ti, up: s0.up };
  const d = s.imp.clone().sub(s.mz), L = d.length(); d.normalize();
  const fl = L / sp;
  if (a < 0.06) fx.fire.add(s.mz, w * 8 * flashS / 1.6, col, 1 - a / 0.06, 0, 3, sd);          // muzzle flash
  if (a < fl) fx.bolts.add(s.mz.clone().addScaledVector(d, Math.max(0, sp * a - blen * (size > 1 ? 3 : 1))), s.mz.clone().addScaledVector(d, sp * a), col, 1, w, 2, 0.9);
  if (s.up) hits.push({ p: s.imp, t: s.ti, s: size });
  else if (a >= fl) hullHit(fx, s.imp, a - fl, 0.6 * size * o.L / 32, sd);
}
