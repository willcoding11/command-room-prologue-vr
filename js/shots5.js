// shots5.js : the v5 shots (PLAN-v5.md). Each shot: (lt, D, F, M, at, T, H) -> state. H = helpers from film5.js.
import * as THREE from 'three';
import { buildWorld, drawWorld, FS } from './world5.js';
import { warpIn, poseOf, Flight, bolts, explode, hullHit, shieldHit, flagshipDeath, engineGlow, starStreaks, hash, ease, easeO, clamp01 } from './battle.js';
import { SUN, sky, POST, camS, lerpV, GIANT } from './film.js';
import { wreckFX, vacuumBlast } from './vfx.js';
import { camS01 } from './arrive3.js';
import { makeBay, updateBay, bayPlanes, fighterLocal, BAY, SEQ, TS } from './bay5.js';
import * as FL from './flight.js';
import * as BSQ from './battle_sq.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const on = (lt, a, b) => ss(a, a + 0.35, lt) * (1 - ss(b - 0.35, b, lt));
const X = V(1, 0, 0), UP = V(0, 1, 0);
const GD = GIANT.clone();
const STAMP = (date, line, a = 1) => ({ date, size: 30, legend: line ? [[line, null]] : [], a });
// sub-shots: SUB = [[t0, name], ...] -> [name, local time in sub, sub length]
function sub(lt, D, SUB) { let i = 0; for (let j = 0; j < SUB.length; j++) if (lt >= SUB[j][0]) i = j; const t0 = SUB[i][0], t1 = i + 1 < SUB.length ? SUB[i + 1][0] : D; return [SUB[i][1], lt - t0, t1 - t0]; }
const mvc = (u, a, b) => { const e = ease(clamp01(u)) * 0.4 + clamp01(u) * 0.6; return camS(lerpV(a[0], b[0], e), lerpV(a[1], b[1], e), lerp(a[2], b[2], e), a[3] ?? 0.05, a[4] ?? 200000); };
const Q = (k, d) => (typeof location !== 'undefined' && new URLSearchParams(location.search).get(k)) || d;   // preview-only URL overrides
const shake = (c, k, t) => ({ ...c, pos: c.pos.clone().add(V(Math.sin(t * 37) * k, Math.sin(t * 29 + 1) * k, Math.sin(t * 23 + 2) * k)) });

let W = null;
const world = (F) => { if (!W) { W = buildWorld(F, F.TL); W.H0 = F.hangars[0]; F.W = W; } return W; };
const posC = (k, T) => { const s = W.carrier(k, T, null); return s.p || W.C[k].p; };
const fPose = (i, T) => W.fighterPose(W.fighters[i], T) || W.formPose(W.fighters[i], T) || { p: W.C[0].p.clone(), q: new THREE.Quaternion(), fwd: X.clone() };
const LANTERN = (o = {}) => ({ set: 'lantern', sky: sky('lantern', o.sky || {}), post: POST(o.post || {}) });

// the lone ark's red targeting laser: pulsing, playing over Meridian bow to stern
function redLaser(F, T, t0, k = 1) {
  const a = W.arkPose(W.LONE, T), M = posC(W.MERIDIAN, T), Lc = W.Lc;
  const nose = a.p.clone().addScaledVector(X.clone().applyQuaternion(a.q), W.al * 0.5);
  const sweep = 0.5 + 0.5 * Math.sin((T - t0) * 0.9 - 1.57);
  const tgt = M.clone().add(V(Lc * (0.45 - 0.95 * sweep), Lc * 0.03 + Math.sin(T * 3.1) * 0.3, Math.sin(T * 2.3) * 0.6));
  const pulse = (0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(T * 9.5), 2)) * k;
  F.fx.bolts.add(nose, tgt, [9 * pulse, 0.5 * pulse, 0.3 * pulse], 1, 0.12, 2.2, 0);
  F.fx.bolts.add(nose, tgt, [2 * pulse, 0.1 * pulse, 0.05 * pulse], 0.6, 0.6, 3, 0);
  F.fx.fire.add(nose, 1.6, [5 * pulse, 0.5 * pulse, 0.3 * pulse], 1, 0, 4, 3);
  F.fx.fire.add(tgt, 1.2 + 0.6 * pulse, [6 * pulse, 0.6 * pulse, 0.3 * pulse], 1, 0, 3, 4);
  return { nose, tgt, pulse };
}
// loneark v3 (2026-12-08, user): the lone ark's thin red beam held on the FRONT CENTRE of Meridian's bow (no crawl).
// It pulses at 1.25 Hz, in phase with sound/laser_hum.wav (both at their maximum at the 'beam' mark). k fades it in.
const BEAM_HZ = 1.25;
function beamPulse(T) { const x = 0.5 + 0.5 * Math.cos(2 * Math.PI * BEAM_HZ * (T - W.mk('loneark', 'beam'))); return 0.45 + 0.55 * Math.pow(x, 1.5); }
function bowBeam(F, T, a, Mp, Mq, k) {
  const Lc = W.Lc, nose = a.p.clone().addScaledVector(X.clone().applyQuaternion(a.q), W.al * 0.48);
  const spot = V(+Q('s10bx', 0.45) * Lc, +Q('s10by', 0.0) * Lc, 0).applyQuaternion(Mq).add(Mp);
  const pk = k * beamPulse(T), sh = 0.92 + 0.08 * Math.sin(T * 23.0) * Math.sin(T * 7.1);
  F.fx.bolts.add(nose, spot, [2.6 * pk * sh, 0.13 * pk, 0.08 * pk], 1, +Q('s10bw', 0.025), 1.8, 0);
  F.fx.fire.add(spot, Lc * 0.014, [6 * pk, 0.5 * pk, 0.25 * pk], 1, 0, 3, 4);
  F.fx.fire.add(spot, Lc * 0.05, [1.2 * pk, 0.08 * pk, 0.04 * pk], 0.6, 0, 0, 5);
  F.fx.fire.add(nose, W.al * 0.02, [3 * pk, 0.3 * pk, 0.15 * pk], 1, 0, 3, 6);
}
// shot v5 (2026-12-08, user: real flight, never rotating in place): Callum's flight is SIMULATED, a pure function of film
// time (integrated once, cached). State: position, nose direction d, speed v, angular velocity Om, roll phi. The velocity
// is always along the nose (coordinated flight), so every heading change happens while moving forward along a curve.
//  - thrust: from rest at 'snap', v = vmax (1 - e^(-x/tauV)) (a burst, not the s05 heavy ramp)
//  - steering: the desired turn rate points the nose at the current target (K * error), limited by the curvature the
//    speed allows (|Om| <= min(v * kMax, aLat / v, omMax): no turning at all at rest), and Om follows it through a
//    critically damped 2nd-order response (no snapping)
//  - roll: the bank that carries the turn (atan of the lateral acceleration over gE), itself critically damped, so the
//    roll leads into and out of each turn
//  - targets: jink out (away from the hull, 32 deg) -> the lone ark's nose (from 'snap'+0.42) -> through the burst ->
//    bank away to the right of the chase camera (from 'fire'+hold)
function calPath(T0, tSnap, tFire, anose) {
  const key = T0 + ':' + tSnap + ':' + tFire;
  if (W.calPathCache && W.calPathCache.key === key) return W.calPathCache.fn;
  const fl = W.fl, P = fPose(W.CALLUM, T0 - 0.05), f0 = P.fwd.clone().setY(0).normalize();
  const A = posC(0, T0); let side = f0.clone().cross(UP).normalize();
  if (P.p.clone().sub(A).dot(side) < 0) side.negate();
  const dirA = anose.clone().sub(P.p).normalize(), lA = UP.clone().cross(dirA).normalize();
  const jinkA = +Q('s11jinkA', 32) * Math.PI / 180, jinkT = +Q('s11jinkT', 0.6);
  const jinkD = f0.clone().multiplyScalar(Math.cos(jinkA)).addScaledVector(side, Math.sin(jinkA)).add(V(0, 0.08, 0)).normalize();
  const away = lA.clone().negate().multiplyScalar(Math.cos(0.3)).add(V(0, Math.sin(0.3), 0)).normalize();
  const tHold = +Q('s11hold', 0.42);
  const vc = +Q('s11vc', 9.5), tA = +Q('s11tA', 1.0), aClimb = +Q('s11climb', 1.4); let v = 0;
  const kMax = 1 / (+Q('s11rmin', 1.6) * fl), aLat = +Q('s11alat', 26), omMax = +Q('s11ommax', 2.6);
  const K = +Q('s11K', 7), wn = +Q('s11wn', 9), wr = +Q('s11wr', 11), gE = +Q('s11gE', 9);
  const dt = 1 / 480, NT = Math.round(10 / dt);
  const pos = P.p.clone(), d = P.fwd.clone().normalize(), Om = V(0, 0, 0), OmV = V(0, 0, 0);
  let phi = 0, phiV = 0;
  const tab = [];
  const frame = (dd, ph) => { const upP = UP.clone().addScaledVector(dd, -UP.dot(dd)).normalize(), sd = dd.clone().cross(upP).normalize();
    return upP.multiplyScalar(Math.cos(ph)).addScaledVector(sd, Math.sin(ph)).normalize(); };
  for (let k = 0; k <= NT; k++) {
    const x = k * dt, t = tSnap + x;
    // v4 (user: real thrust): jerk-limited. A smootherstep S-curve to cruise over tA (zero acceleration at both ends,
    // continuous jerk), plus a gentle climb that eases in through the attack run and the exit (no velocity step anywhere)
    const u = Math.min(1, x / tA), aS = x < tA ? vc * 30 * u * u * (1 - u) * (1 - u) / tA : 0;
    const aC = aClimb * ss(0.55 * tA, 1.3 * tA, x) * (1 - ss(4.5, 6.0, x));
    const aT = aS + aC;
    tab.push({ p: pos.clone(), d: d.clone(), up: frame(d, phi), v, a: aT });
    // target direction
    let tgt;
    if (x < jinkT) tgt = jinkD;
    else if (t < tFire + tHold) tgt = anose.clone().sub(pos).normalize();
    else tgt = away;
    const c = Math.min(1, Math.max(-1, d.dot(tgt))), err = Math.acos(c);
    const ax = d.clone().cross(tgt); const al = ax.length();
    const OmD = al > 1e-9 ? ax.multiplyScalar(1 / al) : V(0, 0, 0);
    const lim = Math.min(v * kMax, aLat / Math.max(v, 1e-6), omMax);
    OmD.multiplyScalar(Math.min(K * err, lim));
    // critically damped angular velocity
    const acc = OmD.clone().sub(Om).multiplyScalar(wn * wn).addScaledVector(OmV, -2 * wn);
    OmV.addScaledVector(acc, dt); Om.addScaledVector(OmV, dt);
    const OmP = Om.clone().addScaledVector(d, -Om.dot(d));
    if (OmP.length() > lim) OmP.setLength(lim);
    // lateral acceleration -> the bank that carries it (critically damped roll)
    const aL = OmP.clone().cross(d).multiplyScalar(v);
    const upP = UP.clone().addScaledVector(d, -UP.dot(d)).normalize(), sd = d.clone().cross(upP).normalize();
    const phD = Math.max(-1.35, Math.min(1.35, Math.atan2(aL.dot(sd), gE)));
    const phA = (phD - phi) * wr * wr - 2 * wr * phiV; phiV += phA * dt; phi += phiV * dt;
    // integrate: rotate the nose, move along it
    const w = OmP.length();
    if (w > 1e-9) d.applyAxisAngle(OmP.clone().multiplyScalar(1 / w), w * dt).normalize();
    pos.addScaledVector(d, v * dt);
    v += aT * dt;
  }
  const at = (t) => { const f = Math.min(NT - 1e-6, Math.max(0, (t - tSnap) / dt)), k = Math.floor(f), u = f - k; return [tab[k], tab[k + 1], u]; };
  const fn = (t) => { const [a, b, u] = at(t); return a.p.clone().lerp(b.p, u); };
  fn.pose = (t) => {
    const [a, b, u] = at(t), p = a.p.clone().lerp(b.p, u), fwd = a.d.clone().lerp(b.d, u).normalize(), up0 = a.up.clone().lerp(b.up, u).normalize();
    const z = fwd.clone().cross(up0).normalize(), y = z.clone().cross(fwd).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, y, z));
    return { p, fwd, q, up: y, speed: a.v + (b.v - a.v) * u, acc: a.a + (b.a - a.a) * u };
  };
  fn.f0 = f0; fn.side = side; fn.dirA = dirA; fn.B0 = P.p.clone();
  W.calPathCache = { key, fn };
  return fn;
}
// battle v2 (2026-12-09, user: play like VR Battle Room): a deterministic dogfight, integrated once and cached. The
// choreography follows the game's bots (vr-battle-room js/main.js updateEnemies): lead pursuit, fire when lined up and in
// range (short bursts), BREAK OFF to one side when too close (never ram), boom-and-zoom runs that EXTEND away and come
// back, separation from wingmates, a soft arena. The flight is ours: velocity along the nose, turn rate limited by
// speed and critically damped, roll critically damped into the turn, speed changes jerk-limited (critically damped).
// Sides: 0 = our fighters (Beetles), 1 = the arks' small craft (the Shards). Strikers (ours) make runs on given arks.
// ======================================================================= battle r2: organized squadron combat
// (2026-12-09, user: the melee was an unreadable hairball). Squads of four fly one shared, smooth, timed path (C1
// Hermite through timed waypoints: continuous speed and heading), banked by their lateral acceleration; the members
// hold fixed slots in the leader's banked frame (ours: finger-four; theirs: a shallow wedge), so they turn as one.
// Short straight bolts in scripted fire windows; scripted losses. Coordinates of a script: [t (battle-local s),
// [f, r, u]] relative to the arena origin (f along the fleet heading toward their line, r = R4, u = up).
function timedPath(K) {
  const n = K.length, T = K.map((k) => k[0]), P = K.map((k) => k[1]);
  const M = P.map((p, i) => (i === 0 ? P[1].clone().sub(P[0]).multiplyScalar(1 / (T[1] - T[0])) : i === n - 1 ? P[i].clone().sub(P[i - 1]).multiplyScalar(1 / (T[i] - T[i - 1]))
    : P[i + 1].clone().sub(P[i - 1]).multiplyScalar(1 / (T[i + 1] - T[i - 1]))));
  return (t) => {
    if (t <= T[0]) return { p: P[0].clone().addScaledVector(M[0], t - T[0]), v: M[0].clone() };
    if (t >= T[n - 1]) return { p: P[n - 1].clone().addScaledVector(M[n - 1], t - T[n - 1]), v: M[n - 1].clone() };
    let i = 0; while (T[i + 1] < t) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u, m0 = M[i].clone().multiplyScalar(h), m1 = M[i + 1].clone().multiplyScalar(h);
    const p = P[i].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(m0, u3 - 2 * u2 + u).addScaledVector(P[i + 1], -2 * u3 + 3 * u2).addScaledVector(m1, u3 - u2);
    const v = P[i].clone().multiplyScalar(6 * u2 - 6 * u).addScaledVector(m0, 3 * u2 - 4 * u + 1).addScaledVector(P[i + 1], -6 * u2 + 6 * u).addScaledVector(m1, 3 * u2 - 2 * u).multiplyScalar(1 / h);
    return { p, v };
  };
}
// the squad leader's banked frame at battle-local t
function squadFrame(path, t, fwd0) {
  const a = path(t), b = path(t - 0.05), c = path(t + 0.05), sp = a.v.length();
  const fwd = sp > 0.5 ? a.v.clone().multiplyScalar(1 / sp) : fwd0.clone();
  const up0 = UP.clone().addScaledVector(fwd, -UP.dot(fwd)).normalize(), lat = fwd.clone().cross(up0).normalize();
  const acc = c.v.clone().sub(b.v).multiplyScalar(10);
  const bank = Math.max(-1.1, Math.min(1.1, Math.atan2(acc.dot(lat), 9.8 + acc.dot(up0))));
  const up = up0.clone().multiplyScalar(Math.cos(bank)).addScaledVector(lat, -Math.sin(bank)).normalize(), latB = fwd.clone().cross(up).normalize();
  return { p: a.p, v: a.v, fwd, up, lat: latB, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, latB.clone())) };
}
const FINGER4 = [[0, 0, 0], [-1.0, -0.05, -1.0], [-1.0, 0.05, 1.0], [-2.0, 0.1, 2.0]];   // [back, up, right] x spacing
const WEDGE4 = [[0, 0, 0], [-0.9, 0, -1.1], [-0.9, 0, 1.1], [-1.8, 0, 0]];
function memberPose(Fr, slot, sp) {
  const p = Fr.p.clone().addScaledVector(Fr.fwd, slot[0] * sp).addScaledVector(Fr.up, slot[1] * sp).addScaledVector(Fr.lat, slot[2] * sp);
  return { p, q: Fr.q, fwd: Fr.fwd };
}

function meleeSim(T0, o) {
  if (W.MELEE) return W.MELEE;
  const fl = W.fl, al = W.al, dt = 1 / 120, tS = o.tS, tE = o.tE, NT = Math.round((tE - tS) / dt);
  const C = o.C, F4 = o.F4, R4 = o.R4, RAD = o.rad;
  const A = [];
  const rnd = (k) => hash(k * 1.731 + 0.37);
  const spawn = (side, n, role, k) => {
    const sgn = side ? 1 : -1, jit = V(rnd(k) - 0.5, (rnd(k + 9) - 0.5) * 0.6, rnd(k + 17) - 0.5).multiplyScalar(o.jit);
    let p = C.clone().addScaledVector(F4, sgn * (o.sp + rnd(k + 3) * o.sp * 0.4)).add(jit);
    let d = F4.clone().multiplyScalar(-sgn).add(V(rnd(k + 5) - 0.5, (rnd(k + 7) - 0.5) * 0.3, rnd(k + 11) - 0.5).multiplyScalar(0.5)).normalize();
    // restructure: their fighters start from their blocks in front of the arks (continuity with emerge / morse / loneark)
    const sp1 = side && o.spawn1 ? o.spawn1[k - 500] : null; if (sp1) { p = sp1.p.clone(); d = sp1.fwd.clone(); }
    const v = side ? 9.5 : 10;
    A.push({ id: A.length, side, role, p, d, v, vV: 0, Om: V(0, 0, 0), OmV: V(0, 0, 0), phi: 0, phiV: 0, hp: side ? 2 : 3, alive: true, tDie: Infinity,
      tgt: -1, tgtT: 0, breakT: 0, extT: 0, cd: rnd(k + 13) * 0.4, burst: 0, bside: rnd(k + 19) < 0.5 ? 1 : -1, run: 0,
      vc: (side ? 9.5 : 10) * (0.92 + 0.16 * rnd(k + 23)), seed: k });
  };
  for (let i = 0; i < o.nOurs; i++) spawn(0, 0, i < o.nStrike ? 'striker' : 'dog', 100 + i);
  for (let i = 0; i < o.nTheirs; i++) spawn(1, 0, 'dog', 500 + i);
  A.filter((a) => a.role === 'striker').forEach((a, n) => { a.arkSeq = o.strikes[n % o.strikes.length]; });
  const N = A.length;
  const P = new Float32Array(N * (NT + 1) * 10);   // per step: p(3) d(3) up(3) v
  const shots = [], hits = [], deaths = [], arkHits = [];
  const pend = [];
  const frame = (dd, ph) => { const upP = UP.clone().addScaledVector(dd, -UP.dot(dd)).normalize(), sd = dd.clone().cross(upP).normalize();
    return upP.multiplyScalar(Math.cos(ph)).addScaledVector(sd, Math.sin(ph)).normalize(); };
  const BV = 70, kMax = 1 / (1.3 * fl), aLat = 34, omMax = 2.8, K = 7, wn = 9, wr = 11, gE = 9, wv = 3.2;
  const tmp = V(0, 0, 0);
  for (let k = 0; k <= NT; k++) {
    const t = tS + k * dt;
    // apply hits whose bolts arrive now
    for (let h = pend.length - 1; h >= 0; h--) {
      const e = pend[h]; if (e.tHit > t) continue; pend.splice(h, 1);
      const b = A[e.to]; if (!b.alive) continue;
      b.hp--; hits.push({ t: e.tHit, a: e.to });
      if (b.hp <= 0) { b.alive = false; b.tDie = e.tHit; deaths.push({ t: e.tHit, a: b.id, p: b.p.clone(), d: b.d.clone(), v: b.v, side: b.side }); }
    }
    for (const a of A) {
      const off = (a.id * (NT + 1) + k) * 10;
      P[off] = a.p.x; P[off + 1] = a.p.y; P[off + 2] = a.p.z; P[off + 3] = a.d.x; P[off + 4] = a.d.y; P[off + 5] = a.d.z;
      const up = frame(a.d, a.phi); P[off + 6] = up.x; P[off + 7] = up.y; P[off + 8] = up.z; P[off + 9] = a.v;
      if (!a.alive) { a.p.addScaledVector(a.d, a.v * dt); continue; }
      // --- choose a target (every ~0.9 s): the nearest live enemy, preferring those ahead
      let T = a.tgt >= 0 ? A[a.tgt] : null, Tp = null;
      if (a.role === 'striker') {
        const ai = a.arkSeq[a.run % a.arkSeq.length]; Tp = o.arkP[ai].clone().add(V(0, al * 0.05, 0));
      } else {
        a.tgtT -= dt;
        if (!T || !T.alive || a.tgtT <= 0) {
          let best = -1, bs = 1e9;
          for (const b of A) { if (!b.alive || b.side === a.side) continue;
            tmp.subVectors(b.p, a.p); const dd = tmp.length(), ang = a.d.dot(tmp.multiplyScalar(1 / Math.max(dd, 1e-6)));
            const sc = dd * (1.6 - ang) * (0.8 + 0.4 * rnd(a.seed + b.id + Math.floor(t)));
            if (sc < bs) { bs = sc; best = b.id; } }
          a.tgt = best; a.tgtT = 0.8 + rnd(a.seed + k) * 0.6; T = best >= 0 ? A[best] : null;
        }
        if (T) Tp = T.p.clone().addScaledVector(T.d, T.v * Math.min(1.2, a.p.distanceTo(T.p) / BV));   // lead
      }
      // --- desired direction (the game's modes)
      const des = a.d.clone();
      const sd = a.d.clone().cross(UP).normalize();
      let vt = a.vc;
      if (a.breakT > 0) { a.breakT -= dt; des.addScaledVector(sd, a.bside * 1.5).add(V(0, 0.25 * a.bside, 0)); vt *= 1.25; }
      else if (a.extT > 0) { a.extT -= dt; if (Tp) des.copy(a.p.clone().sub(Tp).normalize()).addScaledVector(sd, a.bside * 0.6).add(V(0, 0.35, 0)); vt *= 1.3; if (a.extT <= 0) a.run++; }
      else if (Tp) {
        des.copy(Tp).sub(a.p); const dist = des.length(); des.multiplyScalar(1 / Math.max(dist, 1e-6));
        if (a.role === 'striker') { if (dist < al * 0.85) { a.extT = 1.7; a.bside = -a.bside; } }
        else if (dist < 3.2 * fl) { a.breakT = 0.9; a.bside = rnd(a.seed + k) < 0.5 ? 1 : -1; }   // break off, never ram
      }
      // separation from wingmates
      for (const b of A) { if (b === a || !b.alive || b.side !== a.side) continue;
        tmp.subVectors(a.p, b.p); const dd = tmp.length(); if (dd < 6 * fl && dd > 1e-4) des.addScaledVector(tmp.normalize(), (6 * fl - dd) / (6 * fl) * 1.6); }
      // the arena (soft) and the arks' hulls (keep clear)
      tmp.subVectors(a.p, C); const rc = tmp.length(); if (rc > RAD) des.addScaledVector(tmp.normalize(), -(rc - RAD) / RAD * 6);
      for (const ap of o.arkP) { tmp.subVectors(a.p, ap); const dd = tmp.length(); if (dd < al * 0.75) des.addScaledVector(tmp.normalize(), (al * 0.75 - dd) / (al * 0.75) * 4); }
      des.normalize();
      // --- fire: lined up and in range, short bursts (3 bolts 0.07 s apart, then a pause)
      a.cd -= dt;
      if (Tp && a.cd <= 0 && a.breakT <= 0 && a.extT <= 0) {
        tmp.subVectors(Tp, a.p); const dist = tmp.length();
        const rng = a.role === 'striker' ? al * 3.2 : o.rng, cone = a.role === 'striker' ? 0.12 : o.cone;
        if (dist < rng && a.d.dot(tmp.multiplyScalar(1 / dist)) > Math.cos(cone)) {
          const muz = a.p.clone().addScaledVector(a.d, fl * 0.5), fly = Math.max(0.05, dist / BV);
          if (a.role === 'striker') {
            const hp = Tp.clone().add(V(rnd(k + a.id) - 0.5, (rnd(k + a.id * 3) - 0.5) * 0.5, rnd(k + a.id * 7) - 0.5).multiplyScalar(al * 0.25));
            hp.addScaledVector(a.p.clone().sub(hp).normalize(), al * 0.12);
            shots.push({ t, a: a.id, from: muz, to: hp, fly, side: a.side }); arkHits.push({ t: t + fly, p: hp });
          } else {
            const T2 = A[a.tgt], hitP = T2.p.clone().addScaledVector(T2.d, T2.v * fly);
            const hit = rnd(a.seed * 7 + k) < (a.side ? o.pHitTheirs : o.pHitOurs);
            const to = hit ? hitP : hitP.clone().add(V(rnd(k * 3 + a.id) - 0.5, rnd(k * 5 + a.id) - 0.5, rnd(k * 7 + a.id) - 0.5).multiplyScalar(5 * fl));
            shots.push({ t, a: a.id, from: muz, to, fly, side: a.side });
            if (hit) pend.push({ tHit: t + fly, to: T2.id });
          }
          a.burst++; a.cd = a.burst % 3 ? 0.07 : 0.45 + rnd(a.seed + k) * 0.3;
        } else a.cd = 0.05;
      }
      // --- fly: turn (speed-limited, critically damped), roll, speed (critically damped), move along the nose
      const c = Math.min(1, Math.max(-1, a.d.dot(des))), err = Math.acos(c), ax = a.d.clone().cross(des), axl = ax.length();
      const lim = Math.min(a.v * kMax, aLat / Math.max(a.v, 1e-6), omMax);
      const OmD = axl > 1e-9 ? ax.multiplyScalar(Math.min(K * err, lim) / axl) : V(0, 0, 0);
      const acc = OmD.sub(a.Om).multiplyScalar(wn * wn).addScaledVector(a.OmV, -2 * wn);
      a.OmV.addScaledVector(acc, dt); a.Om.addScaledVector(a.OmV, dt);
      const OmP = a.Om.clone().addScaledVector(a.d, -a.Om.dot(a.d)); if (OmP.length() > lim) OmP.setLength(lim);
      const aL = OmP.clone().cross(a.d).multiplyScalar(a.v);
      const upP = UP.clone().addScaledVector(a.d, -UP.dot(a.d)).normalize(), sdd = a.d.clone().cross(upP).normalize();
      const phD = Math.max(-1.4, Math.min(1.4, Math.atan2(aL.dot(sdd), gE)));
      a.phiV += ((phD - a.phi) * wr * wr - 2 * wr * a.phiV) * dt; a.phi += a.phiV * dt;
      const w = OmP.length(); if (w > 1e-9) a.d.applyAxisAngle(OmP.multiplyScalar(1 / w), w * dt).normalize();
      a.vV += ((vt - a.v) * wv * wv - 2 * wv * a.vV) * dt; a.v += a.vV * dt;
      a.p.addScaledVector(a.d, a.v * dt);
    }
  }
  const pose = (i, t) => {
    const f = Math.min(NT - 1e-6, Math.max(0, (t - tS) / dt)), k = Math.floor(f), u = f - k, o0 = (i * (NT + 1) + k) * 10, o1 = o0 + 10;
    const g = (j) => P[o0 + j] + (P[o1 + j] - P[o0 + j]) * u;
    const p = V(g(0), g(1), g(2)), fwd = V(g(3), g(4), g(5)).normalize(), up0 = V(g(6), g(7), g(8)).normalize();
    const z = fwd.clone().cross(up0).normalize(), y = z.clone().cross(fwd).normalize();
    return { p, fwd, up: y, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, y, z)), speed: g(9) };
  };
  W.MELEE = { A, N, tS, tE, pose, shots, hits, deaths, arkHits };
  return W.MELEE;
}
// battle v1 (2026-12-08, user): a general fighter flight, the same physics as Callum's in s11-v4, integrated once and
// cached: velocity along the nose, turn rate limited by speed (no turning in place) and critically damped, roll
// critically damped into each turn, jerk-limited thrust (smootherstep S-curve from v0 to v0+vc over tA, then a gentle
// climb). steer(x, t, pos, d) -> target direction. o.fire: { range, err, burst, gap, cool, tgt(pos) -> {i, p} } records
// gun bursts as events { tf, i, hp, fly }.
const FLY = new Map();
function flySim(key, P0, d0, tGo, dur, steer, o = {}) {
  if (FLY.has(key)) return FLY.get(key);
  const dt = 1 / 120, NT = Math.round(dur / dt), fl = W.fl;
  const v0 = o.v0 ?? 0, vc = o.vc ?? 12, tA = o.tA ?? 1.0, aClimb = o.climb ?? 2.0;
  const kMax = 1 / ((o.rmin ?? 1.6) * fl), aLat = o.alat ?? 30, omMax = o.ommax ?? 2.4, K = o.K ?? 6, wn = o.wn ?? 8, wr = o.wr ?? 10, gE = o.gE ?? 9;
  const pos = P0.clone(), d = d0.clone().normalize(), Om = V(0, 0, 0), OmV = V(0, 0, 0);
  let v = v0, phi = 0, phiV = 0, nextFire = 0;
  const tab = [], ev = [];
  const frame = (dd, ph) => { const upP = UP.clone().addScaledVector(dd, -UP.dot(dd)).normalize(), sd = dd.clone().cross(upP).normalize();
    return upP.multiplyScalar(Math.cos(ph)).addScaledVector(sd, Math.sin(ph)).normalize(); };
  for (let k = 0; k <= NT; k++) {
    const x = k * dt, t = tGo + x;
    const u = Math.min(1, x / tA), aS = x < tA ? vc * 30 * u * u * (1 - u) * (1 - u) / tA : 0;
    const aT = aS + aClimb * ss(0.55 * tA, 1.3 * tA, x);
    tab.push({ p: pos.clone(), d: d.clone(), up: frame(d, phi), v, a: aT });
    const tgt = steer(x, t, pos, d);
    if (o.fire && t >= nextFire) {
      const T2 = o.fire.tgt(pos);
      if (T2) { const to = T2.p.clone().sub(pos), dist = to.length();
        if (dist < o.fire.range && Math.acos(Math.min(1, d.dot(to.normalize()))) < o.fire.err) {
          for (let b = 0; b < o.fire.burst; b++) {
            const n = ev.length, hp = T2.p.clone().add(V(hash(n * 3.1 + k) - 0.5, (hash(n * 5.3 + k) - 0.5) * 0.6, hash(n * 7.7 + k) - 0.5).multiplyScalar(W.al * 0.22));
            hp.addScaledVector(pos.clone().sub(hp).normalize(), W.al * 0.1);
            ev.push({ tf: t + b * o.fire.gap, i: T2.i, hp, fly: Math.max(0.08, dist / 160) });
          }
          nextFire = t + o.fire.cool;
        } }
    }
    const c = Math.min(1, Math.max(-1, d.dot(tgt))), err = Math.acos(c);
    const ax = d.clone().cross(tgt), al = ax.length();
    const OmD = al > 1e-9 ? ax.multiplyScalar(1 / al) : V(0, 0, 0);
    const lim = Math.min(v * kMax, aLat / Math.max(v, 1e-6), omMax);
    OmD.multiplyScalar(Math.min(K * err, lim));
    const acc = OmD.clone().sub(Om).multiplyScalar(wn * wn).addScaledVector(OmV, -2 * wn);
    OmV.addScaledVector(acc, dt); Om.addScaledVector(OmV, dt);
    const OmP = Om.clone().addScaledVector(d, -Om.dot(d));
    if (OmP.length() > lim) OmP.setLength(lim);
    const aL = OmP.clone().cross(d).multiplyScalar(v);
    const upP = UP.clone().addScaledVector(d, -UP.dot(d)).normalize(), sd = d.clone().cross(upP).normalize();
    const phD = Math.max(-1.35, Math.min(1.35, Math.atan2(aL.dot(sd), gE)));
    const phA = (phD - phi) * wr * wr - 2 * wr * phiV; phiV += phA * dt; phi += phiV * dt;
    const w = OmP.length();
    if (w > 1e-9) d.applyAxisAngle(OmP.clone().multiplyScalar(1 / w), w * dt).normalize();
    pos.addScaledVector(d, v * dt);
    v += aT * dt;
  }
  const at = (t) => { const f = Math.min(NT - 1e-6, Math.max(0, (t - tGo) / dt)), k = Math.floor(f), u = f - k; return [tab[k], tab[k + 1], u]; };
  const r = {
    tGo, ev,
    pose(t) {
      const [a, b, u] = at(t), p = a.p.clone().lerp(b.p, u), fwd = a.d.clone().lerp(b.d, u).normalize(), up0 = a.up.clone().lerp(b.up, u).normalize();
      const z = fwd.clone().cross(up0).normalize(), y = z.clone().cross(fwd).normalize();
      return { p, fwd, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, y, z)), up: y, speed: a.v + (b.v - a.v) * u, acc: a.a + (b.a - a.a) * u };
    },
  };
  FLY.set(key, r);
  return r;
}
// battle v1: a gun bolt (fighter or flagship) from its muzzle to the hit point, and the small punchy blast where it lands
function gunBolt(F, T, e, muz, col, w, px, len, hk) {
  const age = T - e.tf; if (age < -0.01) return;
  if (age < e.fly) {
    const u = clamp01(age / e.fly), L = muz.distanceTo(e.hp), back = Math.min(1, len / Math.max(1e-3, L));
    F.fx.bolts.add(muz.clone().lerp(e.hp, Math.max(0, u - back)), muz.clone().lerp(e.hp, u), col, 1, w, px, 0.9);
  } else if (hk && age < e.fly + 0.5) vacuumBlast(F.fx, e.hp, age - e.fly, W.al * hk, 13 + Math.floor(e.tf * 97) % 89, { lobes: 2, sparks: 24, frags: 3, soot: 0.3, flash: 1.0, life: 0.42 });
}
// shot v4 (2026-12-08, user: the ark BURSTS apart all at once, not the baked front-to-back break): every one of the
// baked wreck's pieces leaves at once, straight out from the centre (a violent first kick easing to a constant drift in
// vacuum), tumbling; small pieces faster. The hull's heat comes from a few burst events written into the instance's
// event uniforms (the originals are put back for any other use). FX: one big blast + secondary pops + hot embers.
function burstAll(F, w, age, A0) {
  const Wk = w.W, N = Wk.N, d = w.data, U = w.U, Ld = Wk.designLen;
  if (!w._ev0) w._ev0 = { ev: U.uEv.value.map((v) => v.clone()), et: U.uEvT.value.map((v) => v.clone()), n: U.uNEv.value };
  if (!w._burst) {
    let ms = 0; Wk.chunks.forEach((c) => { ms += c.size; }); ms /= N;
    const kick = +Q('s11kick', 0.13);
    w._burst = Wk.chunks.map((c, i) => {
      const cv = V(c.c[0], c.c[1], c.c[2]), dir = cv.clone().add(V(hash(i * 1.3) - 0.5, hash(i * 2.1) - 0.5, hash(i * 3.7) - 0.5).multiplyScalar(Ld * 0.25)).normalize();
      dir.y *= 0.8;
      const sz = Math.max(0.3, c.size / ms), sp = Ld * kick * (0.45 + 0.8 * hash(i * 5.3)) / Math.sqrt(sz);
      const ax = V(hash(i * 7.1) - 0.5, hash(i * 8.3) - 0.5, hash(i * 9.7) - 0.5).normalize(), om = (0.3 + 1.1 * hash(i * 4.4)) / Math.sqrt(sz);
      return { c: cv, dir, sp, ax, om, small: c.size < ms * 0.6 };
    });
    w._bev = [[0, 0, 0, Ld * 0.75]].concat(Array.from({ length: 7 }, (_, k) => { const c = Wk.chunks[Math.floor(hash(k * 11.3) * N)].c; return [c[0], c[1], c[2], Ld * 0.3]; }));
  }
  const B = w._burst;
  // positions: a first kick that eases (0.22 s) into a constant drift
  const sAt = (t) => t + 0.5 * (1 - Math.exp(-t / 0.22));
  const s = sAt(Math.max(0, age)), q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const b = B[i], p = b.c.clone().addScaledVector(b.dir, b.sp * s);
    q.setFromAxisAngle(b.ax, b.om * Math.max(0, age));
    if (q.w < 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; }   // torn flag (w >= 0): every piece is torn loose
    d.set([p.x, p.y, p.z, age >= 0 ? 0 : -1], i * 8); d.set([q.x, q.y, q.z, q.w], i * 8 + 4);
  }
  w.tex.needsUpdate = true; U.uAge.value = age;
  w._bev.forEach((e, k) => { U.uEv.value[k].set(e[0], e[1], e[2], e[3] * (W.burstCore ?? 1)); U.uEvT.value[k].set(k * 0.02, k ? 1.4 : 2.2); });
  U.uNEv.value = w._bev.length;
  w._burstOn = true;
  // FX
  if (!+Q('s12bfx', 1)) return;
  const sc = w.mesh.scale.x, wp = (v) => w.mesh.localToWorld(v.clone());
  vacuumBlast(F.fx, A0.p.clone(), age, W.al * (W.burstS ?? +Q('s11bs', 0.16)), 911, { lobes: 6, sparks: Math.round(140 * (W.burstSp ?? 1)), frags: 30, soot: 0.9, flash: W.burstFlash ?? 1.0, life: 1.4, hotK: W.burstHot ?? 1 });
  w._bev.slice(1).forEach((e, k) => { const a2 = age - 0.03 * (k + 1); if (a2 >= 0 && a2 < 1.5) vacuumBlast(F.fx, wp(V(e[0], e[1], e[2]).multiplyScalar(1 + 0.4 * sAt(a2) / Math.max(1, Ld))), a2, W.al * 0.14 * (W.burstS ?? 0.16) / 0.16, 300 + k * 17, { lobes: 2, sparks: Math.round(40 * (W.burstSp ?? 1)), frags: 6, soot: 0.6, flash: 0.8 * Math.min(1, W.burstFlash ?? 1), life: 0.8, hotK: W.burstHot ?? 1 }); });
  // hot embers on the small pieces for a few seconds
  if (age < 4) for (let i = 0; i < N; i += 3) {
    const b = B[i]; if (!b.small) continue;
    const heat = Math.exp(-age / 0.9) * (0.5 + 0.5 * hash(i * 6.6)), p = wp(b.c.clone().addScaledVector(b.dir, b.sp * s));
    const pOld = wp(b.c.clone().addScaledVector(b.dir, b.sp * sAt(Math.max(0, age - 0.12))));
    F.fx.bolts.add(pOld, p, [3.4, 1.2, 0.3], heat, W.al * 0.004, 0.8, 1);
  }
}
// battle r3 (2026-12-09, critic round 1: three arks popped in 4.7 s, pink debris). ONE ark dies, staged: age = time since
// the torpedo impacts, tS = the spine snap (since the impacts). Impacts -> the pieces at the breach tear in place, glow
// and vent fire for ~2 s -> the spine snaps: the fore and aft halves part as two rigid bodies (0.25-0.35 u/s, a slow
// pitch apart), the breach ring's pieces drift out and tumble (0.3-1 u/s). The hull is charred grey; heat only at the
// break, cooling.
function stagedArk(F, w, age, tS, A0, hitW) {
  const Wk = w.W, N = Wk.N, d = w.data, U = w.U, Ld = Wk.designLen, sc = w.mesh.scale.x;
  if (!w._st) {
    const inv = w.mesh.matrixWorld.clone().invert(), hl = hitW.map((p) => p.clone().applyMatrix4(inv)), xb = (hl[0].x + hl[1].x) / 2;
    let ms = 0; Wk.chunks.forEach((c) => { ms += c.size; }); ms /= N;
    const ring = Ld * +Q('s12ring', 0.035);   // r9 (critic r5 #2): a tighter break (two halves, not a plate cloud)
    w._st = { xb, hl, P: Wk.chunks.map((c, i) => {
      const cv = V(c.c[0], c.c[1], c.c[2]), dx = cv.x - xb, inR = Math.abs(dx) < ring, sz = Math.max(0.3, c.size / ms);
      const dir = V(0, cv.y, cv.z).normalize().add(V((hash(i * 1.3) - 0.5) * 0.6, (hash(i * 2.1) - 0.5) * 0.4, (hash(i * 3.7) - 0.5) * 0.6)).normalize();
      const near = Math.min(...hl.map((h) => h.distanceTo(cv)));
      return { c: cv, part: inR ? 0 : dx > 0 ? 1 : -1, dir, sz, sp: (0.3 + 0.7 * hash(i * 5.3)) / Math.sqrt(sz) / sc * (inR ? 0.45 : 1), ax: V(hash(i * 7.1) - 0.5, hash(i * 8.3) - 0.5, hash(i * 9.7) - 0.5).normalize(),
        om: (0.15 + 0.5 * hash(i * 4.4)) / Math.sqrt(sz), torn0: near < Ld * 0.05 };
    }) };
  }
  // r4 (critic r2: the model swapped at the impact): at age 0 the wreck wears exactly the intact ark's material (the
  // per-shot grade drawWorld just set), then chars toward grey over 1.5 s
  // r8 (critic r4 #2): the char clock starts at the SNAP (the wreck first shows at the snap since r5; with the clock on
  // the impact it was fully charred - bands gone - on its first frame)
  { const hm = w.mesh.material[0], am = F.S.ark.mat, kc = ss(tS, tS + 1.5, age), g = +Q('s12dg', 0.3);
    hm.color.copy(am.color).lerp(new THREE.Color(g, g * 1.02, g * 1.08), kc);
    if (hm.emissive && am.emissive) hm.emissive.copy(am.emissive);
    if ('emissiveIntensity' in hm && 'emissiveIntensity' in am) hm.emissiveIntensity = am.emissiveIntensity * (1 - kc);
    hm.roughness = Math.max(am.roughness ?? 0.5, 0.7); hm.metalness = Math.min(am.metalness ?? 0.5, 0.4); }   // r9 (critic r5 #2): no light-saber glint
  const S = w._st, piv = V(S.xb, 0, 0), q = new THREE.Quaternion(), a = age - tS, ak = a >= 0 ? a + 0.35 * (1 - Math.exp(-a / 0.3)) : 0;
  const halves = [1, -1].map((part) => {
    const th = part > 0 ? -0.2 * ak : 0.2 * ak, tr = V((part > 0 ? 1.0 : -1.0) * ak / sc, -0.06 * ak / sc, 0);   // r9: 2 u/s apart, 0.2 rad/s each   // r5: 1.2 u/s apart, 0.12 rad/s pitch each (the broken back is seen)
    return { R: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), th), tr };
  });
  for (let i = 0; i < N; i++) {
    const b = S.P[i]; let p, tw = -1;
    if (b.part === 0 && (b.torn0 || a >= 0)) {
      const tt = b.torn0 ? age : a, kk = tt + 0.3 * (1 - Math.exp(-tt / 0.25)), sp = b.torn0 && a < 0 ? b.sp * 0.5 : b.sp;
      p = b.c.clone().addScaledVector(b.dir, sp * kk); q.setFromAxisAngle(b.ax, b.om * tt * (b.torn0 && a < 0 ? 0.1 : 1));
      if (q.w < 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; }
      tw = b.torn0 ? 0 : tS;
    } else if (b.part !== 0 && a >= 0) {
      const h = halves[b.part > 0 ? 0 : 1]; p = b.c.clone().sub(piv).applyQuaternion(h.R).add(piv).add(h.tr); q.copy(h.R);
      if (q.w > 0) { q.x = -q.x; q.y = -q.y; q.z = -q.z; q.w = -q.w; }   // intact flag (w < 0): rendered as unbroken hull
    } else { p = b.c; q.set(0, 0, 0, -1); }
    // r5 (critic r3 #2): until the snap the INTACT ark is drawn; the wreck shows only the pieces the impacts tore out
    // (after 0.06 s, inside the flash); everything else appears at the snap, inside its flash
    if (a < 1 / 30 && !(b.part === 0 && b.torn0 && age > 0.06)) p = V(0, -1e5, 0);
    if (b.part === 0 && b.sz < 0.6 && a > 1.2) p = V(0, -1e5, 0);   // r9: the small ring plates fold into the soot   // r8: the intact ark holds one frame into the flash
    d.set([p.x, p.y, p.z, tw], i * 8); d.set([q.x, q.y, q.z, q.w], i * 8 + 4);
  }
  w.tex.needsUpdate = true; U.uAge.value = age;
  const ev = [[S.hl[0], Ld * 0.07, 0, 1.0], [S.hl[1], Ld * 0.07, 0.05, 1.0], [V(S.xb, Ld * 0.04, 0), Ld * 0.1, tS, 0.8], [V(S.xb, -Ld * 0.04, 0), Ld * 0.08, tS + 0.05, 0.8]];
  ev.forEach(([p, r, t, k], j) => { U.uEv.value[j].set(p.x, p.y, p.z, r); U.uEvT.value[j].set(t, k); });
  U.uNEv.value = ev.length;
  // FX
  const wp = (v) => w.mesh.localToWorld(v.clone());
  hitW.forEach((hp, k) => { const a2 = age - k * 0.05; if (a2 >= 0 && a2 < 1.2) vacuumBlast(F.fx, hp, a2, W.al * 0.05, 520 + k, { lobes: 3, sparks: 40, frags: 6, soot: 0.6, flash: 0.6, life: 0.9, hotK: 0.6 }); });
  // venting: fire streaming out of the two breaches, strongest just after the impacts, fading after the snap
  const vk = ss(0, 0.25, age) * (a < 0 ? 1 : Math.exp(-a / 0.9));
  // r4 (critic r2: the vent visibly looped): every puff is born once (n * 45 ms + jitter), lives 0.6-1.1 s and is never
  // reborn; later puffs are weaker. White-orange, cooling to a smoky amber (no red)
  // r5 (critic r3: two static headlights): small puffs STREAMING out of each breach along its outward normal (3 u/s,
  // 1.5 u/s lateral spread), each living 0.35-0.6 s
  if (vk > 0.02) hitW.forEach((hp, k) => { const nrm = hp.clone().sub(A0.p).projectOnPlane(X.clone().applyQuaternion(A0.q)).normalize();
    for (let n = 0; n < 70; n++) {
    const tb = n * 0.03 + 0.02 * hash(n * 1.9 + k) + k * 0.03, life = 0.35 + 0.25 * hash(n * 4.3 + k), tau = (age - tb) / life;
    if (tau < 0 || tau >= 1) continue;
    const lat = V(hash(n * 3.1 + k) - 0.5, hash(n * 5.9 + k) - 0.5, hash(n * 7.7 + k) - 0.5).multiplyScalar(1.5 * 2 * (age - tb));
    const p = hp.clone().addScaledVector(nrm, 0.15 + 3 * (age - tb)).add(lat), fade = (1 - tau) * vk * Math.exp(-tb / 1.6);
    F.fx.fire.add(p, (0.15 + 0.45 * tau) * +Q('s12vs', 1), [3.2 * fade, (1.6 - 0.5 * tau) * fade, (0.55 - 0.25 * tau) * fade], 1, 0, 1.1, 600 + n + k * 80);
  } });
  if (a >= 0) {
    const pw = wp(piv);
    if (a < 2.0) vacuumBlast(F.fx, pw, a, W.al * +Q('s12snap', 0.08), 911, { lobes: 5, sparks: 90, frags: 5, soot: 0.8, flash: 0.45 + 0.75 * Math.exp(-a / 0.05), life: 0.8, hotK: 0.5 });   // r9: 5 frags, to 2 s (the orange comets)   // r5: to 4 s; r8: a real flash at the snap (1.2 for ~2 frames)
    if (a < 3.5) for (let i = 0; i < N; i += 2) { const b = S.P[i]; if (b.part !== 0) continue;
      const heat = Math.exp(-a / 1.0) * (0.4 + 0.6 * hash(i * 6.6)), p = wp(b.c.clone().addScaledVector(b.dir, b.sp * (a + 0.3)));
      F.fx.fire.add(p, 0.12, [3.4 * heat, 1.5 * heat, 0.45 * heat], 1, 0, 1.0, 700 + i); }
  }
}
// the arks' glowing apertures + seams, and their heavy lances in the defeat
// 2026-12-08 (user): the arks' glowing nose tips are removed everywhere (they also z-fought the hull: blinking)
function arkLights(F, T, k) {
  return;
  W.ARK.forEach((a, i) => {
    if (i === W.LONE && T > W.st('shot')) return;
    const ap = W.arkPose(i, T), nose = ap.p.clone().addScaledVector(X.clone().applyQuaternion(ap.q), W.al * 0.48);
    F.fx.fire.add(nose, W.al * 0.06 * (0.6 + k), [3 * k, 1.3 * k, 0.35 * k], 1, 0, 2, i);
  });
}

// morse v1: the keying of a code ('.', '-', ' ' = letter gap) as tools/morse_synth.py keys it: dot 1 unit on, 1 off;
// dash 3 on, 1 off; a letter gap adds 2. Returns letters [{ ch, syms: [{ s, t0, d, tail }] }]; tail = how long a tone rings on
function morseKeys(code, text, unit, tail) {
  const letters = [{ ch: text[0], syms: [] }]; let t = 0, li = 0;
  for (const c of code) {
    if (c === '.') { letters[li].syms.push({ s: '.', t0: t, d: unit, tail }); t += unit * 2; }
    else if (c === '-') { letters[li].syms.push({ s: '-', t0: t, d: unit * 3, tail }); t += unit * 4; }
    else if (c === ' ') { t += unit * 2; li++; letters.push({ ch: text[li], syms: [] }); }
  }
  return letters;
}
// morse v3: THEIR hesitant HI, explicit key-down times (s) as tools/morse_hesitant.py keys it: edit both together
const THEIRS_HES = [[0.00, 'H'], [0.85, 'H'], [1.35, 'H'], [2.55, 'H'], [4.30, 'I'], [5.05, 'I']];
function morseKeysT(ev, text, unit, tail) {
  const letters = [];
  for (const [t0, ch] of ev) { let L = letters[letters.length - 1]; if (!L || L.ch !== ch) letters.push(L = { ch, syms: [] }); L.syms.push({ s: '.', t0, d: unit, tail }); }
  return letters;
}
// key-down level 0..1 at time e after the keying starts (attack/release as the synth's envelopes)
function morseOn(letters, e, att, rel) {
  let k = 0;
  for (const L of letters) for (const s of L.syms) {
    const a = e - s.t0, d = s.d + (s.tail || 0);
    if (a < 0 || a > d + rel) continue;
    k = Math.max(k, Math.min(1, a / Math.max(1e-3, att), a < d ? 1 : 1 - (a - d) / rel));
  }
  return k;
}

export const SHOTS5 = {
  // 0:00 (s01 v2) open on the stars through warp1's locked-off camera (one continuous shot), a 0.4 s fade-up from black
  black(lt, D, F, M, at, T, H) {
    const st = SHOTS5.warp1(0, 7.6, F, { snap: 1.8 }, at, T, H);   // s01 v6 timing (js/timeline.js)
    st.post = { ...st.post, fade: ss(0, 0.4, lt) };   // the post pass's fade (uFade): 0 = black
    return st;
  },

  // 0:04 empty space; a line of light streaks in and snaps into Ardent, braking hard
  warp1(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const A = W.C[0].p;
    // v5: locked off on the opening view; once the ship's nose crosses the centre of the frame the camera pans after it
    // with a critically damped follow (js/arrive3.js camS01). The position never moves, there is no shake.
    const c = camS01(lt, M.snap, D, [A.x, A.y, A.z], [W.C[0].dir.x, W.C[0].dir.y, W.C[0].dir.z], W.Lc);
    const camP = V(...c.pos), cam = camS(camP, V(...c.look), c.fov, 0.5, 200000);
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, hideCarrier: (k) => k !== 0 });
    return { ...LANTERN({ sky: { sunI: 0.5 } }), cam };
  },
  // 0:08 s02 v9 (6.5 s; v8 was 8 s with CX 40, abeam at the same time fraction): low, on shot 1's side of the line (the ship keeps travelling screen-right), the camera stands off
  // ahead of the ship and far enough out that the whole ship, nose to plume tips, stays in frame the whole shot. It never
  // moves; it turns to keep the ship centred, so the view goes three-quarter front -> side -> rear three-quarter and the
  // stars slide behind it. The aim is the middle of nose..plume tips (a hair aft of the hull centre), a pure function of
  // time, smooth because the ship moves at constant speed.
  passby(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);   // s02 v11: the giant's moons (the reveal)
    const A = posC(0, T), A0 = posC(0, T - lt), dir = W.C[0].dir, L = W.Lc;
    const CX = +Q('s02cx', -12),   // s02 v10 (user): the ship is already mostly past when s02 starts (v9: 32.5)
      CY = +Q('s02cy', -8), CZ = +Q('s02cz', 29), AX = +Q('s02ax', -0.07), AY = +Q('s02ay', 0.5);
    const camP = A0.clone().addScaledVector(dir, CX).add(V(0, CY, CZ));
    const aim = A.clone().addScaledVector(dir, AX * L).add(V(0, AY, 0));
    // s02 v11 (user): the v10 camera move unchanged; the gas giant and its moons are PLACED where that pan ends up
    // looking (this shot only: the bg sky group and the moons are turned so the giant sits a little right of and below
    // the final view direction), so they slide into frame as the pan reaches them
    const aimE = posC(0, T - lt + D - 1e-3).clone().addScaledVector(dir, AX * L).add(V(0, AY, 0)), dE = aimE.sub(camP).normalize();
    const gT = dE.clone().applyAxisAngle(UP, +Q('s02gyaw', -20) * Math.PI / 180).add(V(0, +Q('s02gdy', -0.1), 0)).normalize();
    const gq = new THREE.Quaternion().setFromUnitVectors(GD.clone().normalize(), gT);
    F.sets.lantern.bg.quaternion.copy(gq);
    F.sets.lantern.bg.updateMatrixWorld(true); F.sets.lantern.bg.traverse((o) => { if (o.userData?.u?.uCenter && o !== F.sets.lantern.bg) o.getWorldPosition(o.userData.u.uCenter.value); });
    F.moonArks.forEach((m) => { if (!m.visible) return; m.position.applyQuaternion(gq); m.quaternion.premultiply(gq); m.userData.u.uCenter.value.copy(m.position); });
    if (+Q('s02log', 0)) { const g = []; F.sets.lantern.bg.traverse((o) => { if (o.isMesh) g.push([o.type, o.visible, o.getWorldPosition(V(0,0,0)).normalize().toArray().map((x) => +x.toFixed(3))]); }); fetch('/log', { method: 'POST', body: JSON.stringify({ dE, gT, GD, look: aim.clone().sub(camP).normalize(), g: g.slice(0, 3), m: F.moonArks.map((m) => [m.visible, m.position.clone().normalize().toArray()]) }) }); }
    const cam = camS(camP, aim, lerp(+Q('s02fov', 50), +Q('s02fov1', 38), ss(0, 6.5, lt)), 0.05, 200000);   // v10's zoom (over its 6.5 s), then held
    if (!F.fillLight) { F.fillLight = new THREE.DirectionalLight(0xdce6ff, 0); F.fx.fire.mesh.parent.add(F.fillLight); }
    F.fillLight.color.set(0xdce6ff);
    // neutral-cool fill from low on our side (lights the belly and the flank facing us); the drives burn the whole shot
    const engine = +Q('s02eng', 2.6);
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, hideCarrier: (k) => k !== 0, engine, fill: { i: +Q('s02fill', 1.2), dir: V(0.2, -0.55, 1).normalize() } });
    F.shadow = { target: A.clone(), size: 30 };
    return { ...LANTERN(), cam };
  },
  // s03 v3 (user: the ship must read FAST against the giant and moons): 300 out instead of 560 and the camera now
  // drifts the other way (VS -9), so the ship crosses most of the frame right -> left in the 6 s; background unchanged.
  // 0:17 s03 v2 (6 s): the sunlit side, a long lens. The gas giant's limb cuts into the top-left (only about a quarter
  // of the disc in frame, true size: 13 deg across, it is the lens that makes it huge) with moons beside it; Ardent small
  // in the bottom-right, seen a little from above, all six drives burning. The camera's orientation is fixed and it
  // strafes slowly screen-left; the ship moves the same way a little faster, so it gains on the camera and drifts left.
  // (v1, over the spine, is kept below as headingV1.)
  heading(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const A = posC(0, T), A0 = posC(0, T - lt), dir = W.C[0].dir, d2r = Math.PI / 180;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const FOV = +Q('s03fov', 10), GX = +Q('s03gx', 8), GY = +Q('s03gy', 3.5);        // giant centre: GX deg left, GY deg up of the axis
    const gaz = Math.atan2(GD.x, GD.z), gel = Math.asin(GD.y);
    const az = gaz - GX * d2r, pi = gel - GY * d2r;
    const fwd = V(Math.sin(az) * Math.cos(pi), Math.sin(pi), Math.cos(az) * Math.cos(pi));
    const right = fwd.clone().cross(UP).normalize(), up = right.clone().cross(fwd);
    // the ship starts SX deg right / SY deg below the axis at distance DS; the camera strafes left at VS u/s
    const SX = +Q('s03sx', 8.5), SY = +Q('s03sy', -2.6), DS = +Q('s03d', 300), VS = +Q('s03vs', -9);
    const dS = fwd.clone().addScaledVector(right, Math.tan(SX * d2r)).addScaledVector(up, Math.tan(SY * d2r)).normalize();
    const camP = A0.clone().addScaledVector(dS, -DS).addScaledVector(right, -VS * lt);
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, hideCarrier: (k) => k !== 0, engine: +Q('s03eng', 2.6), near: 900 });
    F.glowL.commit(F.camera, F.size.h);
    F.shadow = { target: A.clone(), size: 22 };
    // the date card is off for now (s03 v2, user): stamp alpha 0; restore with ?s03stamp=1
    return { ...LANTERN(), cam: camS(camP, camP.clone().add(fwd), FOV, 1, 400000), ov: { stamp: STAMP('14 MARCH 2167', 'THE LANTERN  ·  5.9 LIGHT-YEARS FROM EARTH  ·  SHIP DAY 21', +Q('s03stamp', 0) * on(lt, 1.0, D + 3)) } };
  },
  // 0:16 over Ardent's spine: the star, then the camera turns to find the giant and its four small moons
  headingV1(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const A = posC(0, T), u = ease(clamp01((lt - 1.2) / (D - 2)));
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const camP = A.clone().add(V(-21 + 4 * u, 3.4, -1.0));
    const look = camP.clone().add(SUN.clone().lerp(GD, u).setY(0).normalize().multiplyScalar(100)).add(V(0, -16 + 6 * u, 0));
    // s03: still cruising (posC follows the moving ship) with all six drives burning, as at the end of s02-v8
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, hideCarrier: (k) => k !== 0, engine: +Q('s03eng', 2.6) });
    F.glowL.commit(F.camera, F.size.h);
    F.shadow = { target: A.clone(), size: 22 };
    return { ...LANTERN(), cam: camS(camP, look, 52, 0.05, 200000), ov: { stamp: STAMP('14 MARCH 2167', 'THE LANTERN  ·  5.9 LIGHT-YEARS FROM EARTH  ·  SHIP DAY 21', on(lt, 1.0, D + 3)) } };
  },
  // s04 v4 (9 s, the user's sketch; v4: higher and farther, more top-down, giant's centre still on the top edge). v3 was a long lens (fov 13) 500 back / 106 up. High behind Ardent on the Ardent -> giant line: the gas giant
  // huge, centred at the top (its centre on the top edge); Ardent small and dead centre in the lower middle, pointing
  // straight up the frame at it; the other eleven drop in on both flanks (shot-1 warp; streaks from behind the camera,
  // the nearest pass close to it) into a formation parallel to Ardent, one after another, faster and faster. The giant
  // fleet heads straight at the giant in this shot only (js/world5.js W.F04: its true bearing, 30 deg off the shared
  // fleet heading; at the cut to 'deploy' everyone is back on c.p / c.q, so shots 5+ are untouched). Camera rides with
  // Ardent on the Ardent -> giant line, pushing in gently.
  arrivals(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const A = W.ardent04(T), f = W.F04, d2r = Math.PI / 180;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    let camP = A.clone().addScaledVector(f, +Q('s04back', -330) + +Q('s04push', 2) * lt).add(V(0, +Q('s04up', 161), 0));
    const pit = +Q('s04pitch', -19.6) * d2r, fh = V(f.x, 0, f.z).normalize();
    let look = fh.clone().multiplyScalar(Math.cos(pit)).add(V(0, Math.sin(pit), 0));
    // s04 v5 (user: connect s03 -> s04): the camera opens orbited round Ardent to its side, so the ship enters the cut
    // moving screen-left nose-first as at the end of s03 (giant up-left), then swings (critically damped) round
    // behind it into the v4 framing over the first seconds; one continuous move carried through the join
    const T1 = +Q('s04o1', 4.0), uo = clamp01(lt / T1), so = 1 - uo * uo * uo * (uo * (uo * 6 - 15) + 10);
    const psi = +Q('s04o0', 0) * d2r * so, lam = 1;
    if (psi) {   // (2026-12-08, user: s04 back to the v4 framing; the s03->s04 swing is off, ?s04o0=-62 restores it)
      camP = A.clone().add(camP.clone().sub(A).applyAxisAngle(UP, psi));
      // at the cut the lens is on the ship (placed left of centre like s03's last frame), then hands over to the v4 aim
      const onShip = A.clone().sub(camP).normalize().applyAxisAngle(UP, +Q('s04l0', -6) * d2r).add(V(0, +Q('s04ly', 0.05), 0)).normalize();
      look = look.applyAxisAngle(UP, psi).lerp(onShip, ss(0, 1, so)).normalize();
    }
    const cam = camS(camP, camP.clone().addScaledVector(look, 100), lerp(+Q('s04fov', 40), +Q('s04f0', 40), so), 2, 400000);   // v5: opens on a long lens like s03's, widening as it swings round
    const Te = T - lt + D;
    const engineFor = (k, t) => +Q('s04eng', 1) && engineFor0(k, t);   // ?s04eng=0: drives off (measurement)
    const engineFor0 = (k, t) => {
      if (k === 0) return 1.05 + 0.95 * (1 - ss(0, D * 0.85, lt));     // Ardent: still cruising in from shot 3, braking
      const tA = W.C[k].tA; if (t < tA) return 0;
      return 1.05 + 0.75 * (1 - clamp01((t - tA) / Math.max(0.5, Te - tA)));   // drop-out: drives burn, easing as it settles
    };
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, engineFor, near: 900, nozzleGain: +Q('s04ng', 0.5) });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // s04 v2 (9 s): far back behind Ardent and high, a wide view forward and down past it toward the gas giant ahead in the
  // distance. The other eleven flagships drop in around us one after another (accelerating), each with the approved
  // shot-1 warp (js/world5.js: v3 light-trail, no flash, no rings): the streaks come from behind the camera and race past
  // it, the ships land beside and beyond Ardent, burn, and settle (all at rest on their marks by the cut to 'deploy').
  // The camera drifts gently forward and down. (v1 kept as arrivalsV1.)
  arrivalsV2(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const P0 = W.C[0].p, d2r = Math.PI / 180;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const camP = P0.clone().add(V(+Q('s04x', -170) + +Q('s04vx', 3) * lt, +Q('s04y', 62) - lt, +Q('s04z', -100)));
    const yaw = +Q('s04yaw', 15) * d2r, pit = +Q('s04pitch', -18) * d2r;   // yaw toward +z (the giant's side)
    const fwd = V(Math.cos(yaw) * Math.cos(pit), Math.sin(pit), Math.sin(yaw) * Math.cos(pit));
    const cam = camS(camP, camP.clone().addScaledVector(fwd, 100), +Q('s04fov', 55), 0.5, 200000);
    const Te = T - lt + D;
    const engineFor = (k, t) => {
      if (k === 0) return 1.05 + 0.95 * (1 - ss(0, D * 0.85, lt));     // Ardent: still cruising in from shot 3, braking
      const tA = W.C[k].tA; if (t < tA) return 0;
      return 1.05 + 1.15 * (1 - clamp01((t - tA) / Math.max(0.5, Te - tA)));   // drop-out: drives burn, easing as it settles
    };
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, engineFor, near: 600 });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // 0:23 more lines of light; a dozen flagships hang in a wall, Ardent large in the foreground
  arrivalsV1(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const A = posC(0, T), u = lt / D;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const camP = A.clone().add(V(-46 + 10 * u, 9, 30 - 4 * u));
    const cam = camS(camP, V(70, -6, -90).lerp(V(80, -4, -70), u), 44, 0.5, 200000);
    // s04: Ardent arrives here still cruising from shot 3 and brakes to a halt by the cut (js/world5.js); its drives
    // burn down from a moderate burn (seen up the nozzles here, so lower than shot 3's 2.6) to a low burn as it slows
    drawWorld(F, W, T, { cam: camP, only: () => false, noArks: true, engine: 1.05 + 0.95 * (1 - ss(0, D * 0.85, lt)) });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam, ov: { stamp: STAMP('14 MARCH 2167', 'THE LANTERN  ·  5.9 LIGHT-YEARS FROM EARTH  ·  SHIP DAY 21', +Q('s03stamp', 0) * (1 - ss(0.5, 1.5, lt))) } };   // the date card is off with s03's (user, s03 v2)
  },
  // s05 v6 (14.0 s, user): ONE continuous camera move, no cut. The camera looks the same way the whole time (forward
  // and up at Ardent's belly, a little from port) and, from the moment the bay unlocks, pulls straight back along that
  // line, slowly at first, critically damped (log-distance smootherstep), until the whole fleet is in frame with every
  // fighter block settled. Everything in the bay runs 1.2x slower than v5 (js/bay5.js TS). (v5: bak-s05v5pre/shots5.js.v5)
  deploy(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), q = W.Q04, d2r = Math.PI / 180, B = BAY;
    const loc = (v) => v.clone().applyQuaternion(q).add(A);
    if (!F.bay) {
      F.bay = makeBay(F.S, F.pools.carrier.mesh.geometry, F.pools.carrier.mesh.material); F.fx.fire.mesh.parent.add(F.bay.G);
      const m = new THREE.Mesh(F.pools.carrier.mesh.geometry, F.pools.carrier.mesh.material.clone());
      m.material.clipIntersection = true; m.frustumCulled = false; F.fx.fire.mesh.parent.add(m); F.cutCarrier = m;
    }
    const a = T - W.C[0].tD;
    F.bay.hangar.material.emissiveIntensity = +Q('s05emi', 1.8);   // bay light panels + gallery windows (baked at 2.6)
    F.bay.G.visible = true; F.bay.G.position.copy(A); F.bay.G.quaternion.copy(q);
    F.cutCarrier.material.clippingPlanes = bayPlanes(new THREE.Matrix4().compose(A, q, V(1, 1, 1))); F.cutCarrier.visible = false;
    if (+Q('s05log', 0)) { const f0 = W.fighters.find((f) => f.k === 0); const fp = W.fighterPose(f0, T); fetch('/log', { method: 'POST', body: JSON.stringify({ T, n: W.fighters.filter((f) => f.k === 0).length, i: f0 && f0.i, die: f0 && f0.die, fp: fp && fp.p, A }) }); }
    const fl = W.fighters.filter((f) => f.k === 0).map((f) => fighterLocal(f.i, a));
    updateBay(F.bay, a, fl, { p: A, q }, { lampK: +Q('s05bl', 4.5), carrierLen: F.S.carrier.len });
    // v7 (user): the bay camera keeps its look direction and only eases back a little; then a CUT to the high wide
    // behind the fleet (v3/v5's), where every block flies in and settles before the cut to talk
    const tW = +Q('s05c2', 7.5), wide = lt >= tW;
    const pit = +Q('s05cp', 34) * d2r, yaw = +Q('s05cy', 112) * d2r;
    const dir = V(Math.cos(pit) * Math.cos(yaw), Math.sin(pit), Math.cos(pit) * Math.sin(yaw)).normalize();
    let camP, cam, near, fill, w = 0;
    if (!wide) {
      const u = clamp01((a - +Q('s05ct0', 0.7)) / (tW - 0.7)), sm = u * u * u * (u * (u * 6 - 15) + 10);
      const r = lerp(+Q('s05cr0', 5.5), +Q('s05cr1b', 7.2), sm);
      const tgt = V(+Q('s05csx', -1.2), -2.8, 0);
      camP = loc(tgt.clone().addScaledVector(dir, -r)); cam = camS(camP, loc(tgt), +Q('s05cf', 50), 0.03, 400000); near = 40;
      fill = { i: +Q('s05fill1', 1.0), dir: V(0, -1, 0).applyQuaternion(q).addScaledVector(V(1, 0, 0).applyQuaternion(q), -0.4).normalize() };
    } else {
      w = 1;
      const u = (lt - tW) / (D - tW), e = ease(u) * 0.5 + u * 0.5, f = W.F04;
      camP = A.clone().addScaledVector(f, lerp(+Q('s05wb0', -115), +Q('s05wb1', -235), e)).add(V(0, lerp(+Q('s05wu0', 58), +Q('s05wu1', 118), e), 0));
      const wp = +Q('s05wp', -22) * d2r, fh = V(f.x, 0, f.z).normalize();
      const look = fh.clone().multiplyScalar(Math.cos(wp)).add(V(0, Math.sin(wp), 0));
      cam = camS(camP, camP.clone().addScaledVector(look, 100), +Q('s05wf', 44), 1, 400000);
      fill = { i: +Q('s05fill2', 0.9), dir: V(0, 1, 0).addScaledVector(f, -0.4).normalize() };
      near = 600;
    }
    F.bay.G.visible = !wide;
    if (+Q('s05hide', 0) & 1) F.bay.hangar.visible = false; else F.bay.hangar.visible = true;
    if (+Q('s05dbg', 0)) {   // debug camera in Ardent's frame + parts toggles (hide bits: 1 hangar, 2 plates, 4 cut hull; red: tint hangar)
      camP = loc(V(+Q('s05dx', 0), +Q('s05dy', -12), +Q('s05dz', 0))); cam = camS(camP, loc(V(+Q('s05tx', -2), +Q('s05ty', -2.9), +Q('s05tz', 0))), +Q('s05dfov', 50), 0.03, 400000); near = 1;
      const hb = +Q('s05hide', 0); F.bay.hangar.visible = !(hb & 1); F.bay.panels.forEach((P) => { P.m.visible = !(hb & 2) && P.m.visible; });
      if (!F.bay._red && +Q('s05red', 0)) { F.bay._red = 1; F.bay.hangar.material = F.bay.hangar.material.clone(); F.bay.hangar.material.color.setRGB(1, 0.1, 0.1); F.bay.panels.forEach((P) => P.m.material.color.setRGB(0.1, 1, 0.1)); }
      F._hideCut = hb & 4;
    }
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    if (!F.fillLight) { F.fillLight = new THREE.DirectionalLight(0xdce6ff, 0); F.fx.fire.mesh.parent.add(F.fillLight); }
    F.fillLight.color.setHex(0xe8ecf4);
    drawWorld(F, W, T, { cam: camP, noArks: true, noCruisers: true, near, engineFor, nozzleGain: +Q('s05ng', 0.5), fill, cutMesh: { k: 0, mesh: F.cutCarrier },
      fighterGlow: w ? { gain: +Q('s05fg', 3), px: +Q('s05fpx', 2.6) } : undefined });
    // (sprites after drawWorld, which starts the frame's fx lists)
    // the parked fighters' own running lights (tiny, on their wingtips; they read the rows in the bay)
    const nl = wide ? 0 : +Q('s05nav', 1);
    if (nl) fl.forEach((L) => { for (const sd of [-1, 1]) {
      const p = L.p.clone().add(V(-0.06, 0.005, sd * 0.08).applyQuaternion(L.q));
      F.fx.fire.add(loc(p), 0.014, sd < 0 ? [1.0 * nl, 0.25 * nl, 0.2 * nl] : [0.25 * nl, 1.0 * nl, 0.4 * nl], 1, 0, 1.0, 0);
    } });
    // the seal break: two tiny slow puffs at the aft corners as the plates pop (user: barely visible)
    const u0 = TS * SEQ.unseal[0], uD = 0.6;
    if (+Q('s05vent', 1) && a > u0 && a < u0 + uD) for (let j = 0; j < 2; j++) {
      const e = (a - u0) / uD;
      F.fx.smoke.add(loc(V(B.X0 + 0.15, B.YB - 0.04 - 0.15 * e, (j ? 1 : -1) * (B.HW - 0.05))), 0.08 + 0.18 * e, [0.5, 0.5, 0.52], 0.07 * (1 - e), 3, 0, 900 + j);
    }
    if (F._hideCut) { F.cutCarrier.visible = false; F._hideCut = 0; }
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // s05 v3 (9.5 s, user's redesign): the fleet holds s04's formation and heading at the giant (js/world5.js).
  //  close  0-3.0  under Ardent's belly, looking forward along it at the giant: the bay doors slide apart, warm-neutral
  //                light spills out onto the belly
  //  launch 3.0-6.0 beside the drop: fighters fall out in waves of four; one (HERO) drops close past the lens, lights its
  //                drive (soft layered plume, battle.js engineGlow) and peels off nose-first in a banked arc
  //  wide   6.0-9.5 high behind the fleet like s04-v4's end, pulling back: every flagship launching, the swarms forming
  //                up in blocks around their ships; a soft fill from above so hulls and fighters read
  deployV3(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const [name, l2, d2] = sub(lt, D, [[0, 'close'], [+Q('s05c1', 3.0), 'launch'], [+Q('s05c2', 6.0), 'wide']]);
    const A = posC(0, T), q = W.Q04, Lc = W.Lc, Hh = F.hangars[0], d2r = Math.PI / 180;
    const fw = X.clone().applyQuaternion(q), up = UP.clone().applyQuaternion(q), sd = V(0, 0, 1).applyQuaternion(q);
    const loc = (x, y, z) => A.clone().addScaledVector(fw, x).addScaledVector(up, y).addScaledVector(sd, z);   // ship frame, world units
    const bx = (Hh.x0 + Hh.x1) / 2 * Lc, by = Hh.yb * Lc;
    const HERO = +Q('s05hero', 9), hf = W.fighters[HERO];
    if (+Q('s05geo', 0) && !F._geoLogged) { F._geoLogged = 1;
      const S = F.S.carrier, k = 1 / S.len, pos = S.geo.attributes.position, out = { bb: [S.bb.min.toArray(), S.bb.max.toArray()].map((v) => v.map((x) => +(x * k).toFixed(4))), yb: Hh.yb, slices: [] };
      for (let x0 = -0.5; x0 < 0.5; x0 += 0.04) { let ymin = 9, zAtMin = [], ys = []; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) * k; if (x < x0 || x >= x0 + 0.04) continue; const y = pos.getY(i) * k, z = pos.getZ(i) * k; ys.push([y, z]); if (y < ymin) ymin = y; }
        const low = ys.filter(([y]) => y < ymin + 0.01).map(([, z]) => z); const zs = ys.map(([, z]) => z);
        out.slices.push([+x0.toFixed(2), +ymin.toFixed(4), low.length ? +Math.min(...low).toFixed(4) : 0, low.length ? +Math.max(...low).toFixed(4) : 0, zs.length ? +Math.max(...zs).toFixed(4) : 0, ys.length ? +Math.max(...ys.map(([y]) => y)).toFixed(4) : 0]); }
      fetch('/log', { method: 'POST', body: JSON.stringify(out) }); }
    let cam, camP, hang = [0], fill = null, near = 60;
    if (name === 'close') {
      const u = l2 / d2;
      camP = loc(bx + +Q('s05cx', -7) + 1.2 * u, by + +Q('s05cy', -3.2), +Q('s05cz', 2.2));
      cam = camS(camP, loc(bx + 30, by + +Q('s05ct', 9), 0), +Q('s05cf', 62), 0.05, 400000);
      fill = { i: +Q('s05fill1', 0.95), dir: up.clone().multiplyScalar(-1).addScaledVector(fw, -0.5).normalize() };
    } else if (name === 'launch') {
      // the camera waits just below and beside the HERO's drop point; it falls toward and past the lens, lights its
      // drive and peels off; the aim follows it with a 0.25 s lag (averaged path, no whip)
      const tl = hf.k === 0 ? W.C[0].tD + 2.0 + Math.floor(HERO / 4) * 0.45 + (HERO % 4) * 0.05 + hash(hf.id) * 0.04 : T;
      const hpAt = (t) => (W.formPose(hf, t) || { p: loc(bx, by, 0) }).p;
      const pD = hpAt(tl + 0.95);
      camP = pD.clone().addScaledVector(fw, +Q('s05lx', 0.4)).addScaledVector(up, +Q('s05ly', -0.9)).addScaledVector(sd, +Q('s05lz', -0.7));
      camP.addScaledVector(fw, -0.3 * l2 / d2);
      let hp = V(0, 0, 0); for (let j = 0; j < 6; j++) hp.add(hpAt(T - j * 0.05)); hp.multiplyScalar(1 / 6);
      const w = ss(0, 1.2, l2) * (1 - 0.45 * ss(1.9, 3.0, l2)) * +Q('s05la', 0.8),   // eases back toward the bay as the hero leaves
        aim = loc(bx + 6, by - 1, 0).lerp(hp, w);
      cam = camS(camP, aim, +Q('s05lf', 54), 0.02, 400000);
      fill = { i: +Q('s05fill1', 0.5), dir: up.clone().multiplyScalar(-1).addScaledVector(fw, -0.5).normalize() };
      near = 30;
    } else {
      const u = l2 / d2, e = ease(u) * 0.5 + u * 0.5, f = W.F04;
      camP = A.clone().addScaledVector(f, lerp(+Q('s05wb0', -115), +Q('s05wb1', -235), e)).add(V(0, lerp(+Q('s05wu0', 58), +Q('s05wu1', 118), e), 0));
      const pit = +Q('s05wp', -22) * d2r, fh = V(f.x, 0, f.z).normalize();
      const look = fh.clone().multiplyScalar(Math.cos(pit)).add(V(0, Math.sin(pit), 0));
      cam = camS(camP, camP.clone().addScaledVector(look, 100), +Q('s05wf', 44), 1, 400000);
      hang = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      fill = { i: +Q('s05fill2', 0.9), dir: V(0, 1, 0).addScaledVector(f, -0.4).normalize() };
      near = 600;
    }
    // drives held at s04-v4's end level (low burn, all six bells) with s04's dimmer nozzles
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    // bay light: warm-neutral (was amber), gentler lamp
    F.hangars.forEach((h) => { h.tint = [+Q('s05tr', 2.6), +Q('s05tg', 2.2), +Q('s05tb', 1.7)]; h.lampK = +Q('s05lamp', 3.5); h.bayK = +Q('s05bay', 2.5); });
    if (!F.fillLight) { F.fillLight = new THREE.DirectionalLight(0xdce6ff, 0); F.fx.fire.mesh.parent.add(F.fillLight); }
    F.fillLight.color.setHex(0xe8ecf4);
    drawWorld(F, W, T, { cam: camP, hangars: hang, noArks: true, noCruisers: true, near, engineFor, nozzleGain: +Q('s05ng', 0.5), fill,
      fighterGlow: name === 'wide' ? { gain: +Q('s05fg', 3), px: +Q('s05fpx', 2.6) } : undefined });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // s05 v2 (14 s, kept): belly / drop / wide, the fleet on its usual marks
  deployV2(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'belly'], [4.6, 'drop'], [8.6, 'wide']]);
    const A = posC(0, T), Hh = F.hangars[0], Lc = W.Lc;
    const bay = V((Hh.x0 + Hh.x1) / 2 * Lc, Hh.yb * Lc, 0).applyQuaternion(W.C[0].q).add(A);
    let cam, hang = [0];
    if (name === 'belly') cam = mvc(l2 / d2, [bay.clone().add(V(-2.6, -3.4, 2.0)), bay.clone().add(V(1.0, -0.4, 0)), 55, 0.01], [bay.clone().add(V(-2.2, -3.6, 1.6)), bay.clone().add(V(1.2, -0.9, 0)), 53, 0.01]);
    else if (name === 'drop') cam = mvc(l2 / d2, [bay.clone().add(V(-9, -9, 6)), bay.clone().add(V(4, -2.5, -0.5)), 48, 0.02], [bay.clone().add(V(-11, -10.5, 7.5)), bay.clone().add(V(4, -4, -1)), 48, 0.02]);
    else {
      // the wide: in among the fleet, a flagship big in the foreground, others layered behind, swarms forming
      cam = mvc(l2 / d2, [V(-60, -40, 150), V(40, -8, -40), 46, 0.3], [V(-52, -36, 132), V(44, -10, -46), 45, 0.3]);
      hang = [3, 6, 0, 1];
    }
    // s05 v2: drives held at s04-v4's end level (1.05, a low station-keeping burn on all six bells) with s04's dimmer
    // nozzles, so the fleet reads the same as the last frame of 'arrivals'; s05eng=0 gives the old cruise glints
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    drawWorld(F, W, T, { cam: cam.pos, hangars: hang, noArks: true, near: 60, engineFor, nozzleGain: +Q('s05ng', 0.5) });
    return { ...LANTERN({ post: { bloom: [0.75, 0.5, 0.84] } }), cam };
  },
  // 0:46 in among Magpie: Callum and Pree in formation, Ardent behind (the talk)
  // talk v2 (7.0 s, user: serious, no banter): a still, ominous hold. Low behind the assembled fleet (s05's formation and
  // blocks, held through this shot), a long lens down the fleet's heading at the gas giant, which fills the top of the
  // frame; the ships and their fighter blocks small and dark against it. An almost imperceptible push-in. One radio line
  // after a beat ("All ships accounted for."), then silence. (the v1 banter coverage is kept below as talkV1)
  talk(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), f = W.F04, d2r = Math.PI / 180, u = lt / D, e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    const fh = V(f.x, 0, f.z).normalize();
    const camP = A.clone().addScaledVector(fh, lerp(+Q('s06b0', -300), +Q('s06b1', -285), e)).add(V(0, lerp(+Q('s06u0', 30), +Q('s06u1', 29), e), 0))
      .add(fh.clone().cross(UP).normalize().multiplyScalar(+Q('s06x', 0)));
    const pit = +Q('s06p', -2.5) * d2r, yw = +Q('s06y', 0) * d2r;
    const look = GD.clone().setY(0).normalize().applyAxisAngle(UP, yw).multiplyScalar(Math.cos(pit)).add(V(0, Math.sin(pit), 0));
    const cam = camS(camP, camP.clone().addScaledVector(look, 100), +Q('s06f', 20), 1, 400000);
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    drawWorld(F, W, T, { cam: camP, noArks: true, noCruisers: true, near: 300, engineFor, nozzleGain: +Q('s06ng', 0.3),
      fill: { i: +Q('s06fill', 0.5), dir: V(0, 1, 0).addScaledVector(f, -0.4).normalize() }, fighterGlow: { gain: +Q('s06fg', 2), px: +Q('s06fpx', 2) } });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  talkV1(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'cal'], [7.2, 'pree'], [11.3, 'over'], [16.0, 'cal2']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const C = fPose(W.CALLUM, T), P = fPose(W.PREE, T), fl = W.fl;
    let cam;
    if (name === 'cal') cam = mvc(l2 / d2, [C.p.clone().add(V(-1.4, 0.35, 1.1)), C.p.clone().add(V(1.5, 0.05, -0.6)), 40, 0.01], [C.p.clone().add(V(-1.2, 0.3, 0.95)), C.p.clone().add(V(1.5, 0.08, -0.5)), 39, 0.01]);
    else if (name === 'pree') cam = mvc(l2 / d2, [P.p.clone().add(V(1.6, 0.25, 1.3)), P.p.clone().add(V(-1, 0, -0.4)), 40, 0.01], [P.p.clone().add(V(1.4, 0.2, 1.15)), P.p.clone().add(V(-1, 0, -0.4)), 39, 0.01]);
    else if (name === 'over') cam = mvc(l2 / d2, [C.p.clone().add(V(-2.2, 0.7, 0.4)), C.p.clone().add(V(60, -2, -10)), 44, 0.01], [C.p.clone().add(V(-2.0, 0.6, 0.3)), C.p.clone().add(V(60, -1, -14)), 43, 0.01]);
    else cam = mvc(l2 / d2, [C.p.clone().add(V(0.9, 0.2, 1.4)), C.p.clone().add(V(-0.4, 0, 0)), 36, 0.01], [C.p.clone().add(V(0.8, 0.18, 1.2)), C.p.clone().add(V(-0.4, 0, 0)), 34, 0.01]);
    drawWorld(F, W, T, { cam: cam.pos, noArks: true, near: 40 });
    F.glowL.commit(F.camera, F.size.h);
    F.shadow = { target: C.p.clone(), size: 6 };
    return { ...LANTERN(), cam };
  },
  // 1:06 the giant with four small moons; Magpie crossing the foreground
  // moons v1 (2026-12-08, user): no dialogue; a slow, ominous pan over the gas giant and its four moons, long lens,
  // from out ahead of the fleet (no ships in frame), lit moons on the left across the giant to its dark side and the
  // far moons. Knobs: s07a ahead (m), s07u up, s07y0/s07y1 yaw (deg), s07p pitch, s07f0/s07f1 fov
  moons(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), d2r = Math.PI / 180, u = lt / D, e = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
    const gh = GD.clone().setY(0).normalize();
    const camP = A.clone().addScaledVector(gh, +Q('s07a', 2500)).add(V(0, +Q('s07u', 80), 0));
    const yw = lerp(+Q('s07y0', -9), +Q('s07y1', 9), e) * d2r, pit = lerp(+Q('s07p0', -3.0), +Q('s07p1', -3.6), e) * d2r;
    const look = gh.clone().applyAxisAngle(UP, -yw).multiplyScalar(Math.cos(pit)).add(V(0, Math.sin(pit), 0));
    const cam = camS(camP, camP.clone().addScaledVector(look, 100), lerp(+Q('s07f0', 22), +Q('s07f1', 20), e), 1, 400000);
    drawWorld(F, W, T, { cam: camP, noArks: true, noCruisers: true, near: 300 });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  moonsV0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const C = fPose(W.CALLUM, T), u = lt / D;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const camP = C.p.clone().add(V(-3.5 + 1.2 * u, 0.4, 3.2 - 0.6 * u));
    const cam = camS(camP, camP.clone().addScaledVector(GD, 100).add(V(0, 2 - u * 1.5, -4)), 38, 0.02, 200000);
    drawWorld(F, W, T, { cam: camP, noArks: true, near: 30 });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // 1:15 the first close-up of the arks: black spindles rising out of the giant's glare, toward us
  // contacts v1 (2026-12-08, user: ominous, ambiguous): one measured shot from behind the fleet (holding its s05/talk
  // formation) looking down the arks' approach: thirty-one dim spindles rise slowly out of the dark below the giant,
  // hard to read; a slow tilt up as they come. No dialogue but FLEET CONTROL's r02. Knobs: s08b back, s08u up,
  // s08az0/1 azimuth (deg, atan2(z, x)), s08p0/1 pitch, s08f0/1 fov, s08k ark-light gain
  contacts(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), u = lt / D, e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    // contacts r2 (2026-12-09, user: huge ships, straight at us, long smooth deceleration): from behind and above our
    // fleet (on the -R4 side), a long lens straight down the approach line at the lineup's centre; the arks come at us
    // head-on out of the dark (js/world5.js arkPose). The camera barely moves: a slow, slight push and a touch wider.
    const F4 = W.F04, R4 = F4.clone().cross(UP).normalize();
    const hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
    const camP = A.clone().addScaledVector(F4, -+Q('s08b', 420) + +Q('s08push', 25) * e).addScaledVector(R4, -+Q('s08s', 60)).add(V(0, +Q('s08u', 70), 0));
    const aim = hc.clone().add(V(0, +Q('s08ay', 42), 0)).addScaledVector(R4, +Q('s08ar', 0));
    const cam = camS(camP, aim, lerp(+Q('s08f0', 9), +Q('s08f1', 8), e), 1, 400000);
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    drawWorld(F, W, T, { cam: camP, near: 30, engineFor, nozzleGain: 0.3, fighterGlow: { gain: 2, px: 2 }, noArks: !!+Q('s08noark', 0),
      fill: { i: +Q('s08fill', 0.7), dir: camP.clone().sub(aim).normalize().add(V(0, 0.6, 0)).normalize() } });
    arkLights(F, T, +Q('s08k', 0.35));
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  contactsV0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'close'], [5.4, 'wide']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    let cam;
    if (name === 'close') {
      const a = W.arkPose(12, T), fwd = X.clone().applyQuaternion(a.q);
      // from the sun's side (the sun is toward -z), so the black-stone ark reads instead of a silhouette on black
      cam = mvc(l2 / d2, [a.p.clone().addScaledVector(fwd, 30).add(V(6, 7, -26)), a.p.clone().addScaledVector(fwd, -6), 36, 0.5], [a.p.clone().addScaledVector(fwd, 26).add(V(5, 6, -22)), a.p.clone().addScaledVector(fwd, -4), 34, 0.5]);
    } else {
      const A = posC(0, T);
      cam = mvc(l2 / d2, [A.clone().add(V(-30, 12, 22)), A.clone().add(V(500, 40, -60)), 34, 0.5], [A.clone().add(V(-26, 11, 18)), A.clone().add(V(500, 30, -60)), 32, 0.5]);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 20 });
    arkLights(F, T, 0.6);
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // emerge r6 (2026-12-09, critic round 2). CLOSE 0-7: broadside to ark 0's near hood, 8 u off, just above the lip's
  // lower edge: the near squads drop out from under the hood into black space (lit orange by the bay as they pass the
  // spill), line up into their wedge mid-frame and fly off frame-right; the key light from beyond the hull (above,
  // forward) so the near face is in shade and the hood's edge rims; only the near hood's squads drawn. WIDE 7-16 (s05's
  // grammar): centred behind and above the middle of the line, looking along the arks' heading toward our fleet: three
  // hoods glowing in the lower third, every ark's squads streaming out and building flat blocks on the horizon line.
  // Knobs: s0e* / s0w*
  emerge(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const CUT = +Q('s0ecut', 6.4), [name, l2, d2] = sub(lt, D, [[0, 'close'], [CUT, 'wide']]);   // r8: g1's leader exits at 6.1 (+0.3)
    const F4 = W.F04, R4 = F4.clone().cross(UP).normalize(), u2 = l2 / d2, e2 = u2 * u2 * (3 - 2 * u2) * 0.5 + u2 * 0.5;
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const AK0 = W.HERO, AK = W.ARK[AK0],   // r7: the hero is the centre ark (s0eca, default 3), in the close AND the wide
    loc = (x, y, z) => V(x, y, z).applyQuaternion(W.ARK_FACE).add(AK.hold);
    const camAt = (nm, e, uu = e, dd = 1) => {
      if (nm === 'close') {
        // r7: the pan starts past the hood's grey aft edge; the look a little higher (our fleet's points at the top right)
        // r8 (critic r4 #5): further forward still (the grey aft bar stayed in frame 2.0-3.1)
        // r9b (critic r5 grey corner): the look starts further right (0.6) so the hood's aft bar is outside frame from the cut
        const cp = loc(lerp(+Q('s0ecx0', -0.1), +Q('s0ecx1', -0.5), e), +Q('s0ecy', 1.4), +Q('s0ecz', 11.5));
        const lk = loc(lerp(+Q('s0elx0', 0.6), +Q('s0elx1', 2.5), e), +Q('s0ely', 0.1), +Q('s0elz', 3.5));
        return camS(cp, lk, +Q('s0ecf', 32), 0.05, 400000);
      }
      const hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
      const mf = X.clone().applyQuaternion(W.ARK_FACE);   // the arks' heading (-F4)
      // r8b (user 2026-12-09: viewed in 3D on a Quest, small dots are fine): the pull-back kept but from an epic distance
      // (~115 u, 3/4 rear on the near hood, fov 30) out to ~210 u / fov 34; squads separable (gap 2.9x) and V-shaped.
      // r8 (critic r4 #1): a PULL-BACK reveal. It opens 3/4 rear on the hero's near hood (the -R4 side: screen RIGHT from
      // behind, where the close's ships went) at 55 u, ~30 deg down, fov 34 (ark ~250 px, a squad ~40 px), nearly still,
      // then eases back over the last 5 s to 100 u / fov 38, showing the neighbours. (critic's s0wcr +20 is the far-hood
      // side; -20 keeps the 180-degree rule and the near hood)
      // r9 (critic r5 #5): the pull starts earlier (6.5 s) and LANDS 0.8 s before the cut (a still beat on the complete
      // line), ending on five whole arks on a shallower diagonal (the line runs on past the left edge)
      const PB = +Q('s0wpb', 6.5), HO = +Q('s0who', 0.8);
      const pb = (() => { const x = clamp01((uu * dd - Math.max(0, dd - PB - HO)) / PB); return x * x * (3 - 2 * x); })(), cr = (a, b) => a + (b - a) * pb;
      const hk = AK.hold, look = hk.clone().addScaledVector(mf, cr(+Q('s0wlf', 6), +Q('s0wlf1', 8))).add(V(0, cr(+Q('s0wlu', 0), +Q('s0wlu1', 0)), 0));
      const cp = hk.clone().addScaledVector(mf, -cr(+Q('s0wcb', 65), +Q('s0wcb1', 180)) + 1.5 * uu).add(V(0, cr(+Q('s0wcu', 71.5), +Q('s0wcu1', 160)), 0)).addScaledVector(R4, cr(+Q('s0wcr', -65), +Q('s0wcr1', -80)));
      return camS(cp, look, cr(+Q('s0wf0', 30), +Q('s0wf1', 40)), 1, 400000);
    };
    const cam = camAt(name, e2, u2, d2);
    const fillI = name === 'close' ? +Q('s0efill', 0.12) : +Q('s0wfill', 0.6);   // r9 (critic r5 #6): dark hulks, not lit props
    const fillDir = name === 'close' ? cam.pos.clone().sub(cam.look).normalize().add(V(0, -0.3, 0)).normalize() : cam.pos.clone().sub(loc(0, 0, 0)).normalize().add(V(0, 0.6, 0)).normalize();
    const close = name === 'close', e5 = close ? +Q('s05eng', 1.05) : +Q('s0wfe', 0.45);   // r8 (critic r4 #1c): our fleet must not upstage the fighters in the wide
    const engineFor = close ? () => +Q('s0efe', 0.35) : e5 ? () => e5 : undefined;
    // r9 (critic r5 #2): the wide's sprite floor shrinks with distance (120 / dist), so the pull-back reads as distance
    const dK = close ? 1 : Math.min(1, 120 / cam.pos.distanceTo(AK.hold));
    drawWorld(F, W, T, { cam: cam.pos, near: 30, engineFor, nozzleGain: 0.3, fighterGlow: close ? { gain: 0.6, px: 1 } : { gain: 2, px: 2 },
      shardGlow: { gain: close ? +Q('s0eg', 0.9) : +Q('s0wg', 1.4), px: close ? +Q('s0epx', 1.0) : +Q('s0wpx', 1.3) * dK, parkCore: close ? 1 : +Q('s0wpk', 1.0), coreGain: close ? +Q('s0ecg', 2.5) : +Q('s0wcg', 2.0), corePx: close ? +Q('s0ecp', 3.5) : +Q('s0wcp', 1.4) },
      shardScale: close ? 1 : +Q('s0wss', 1.5),
      shardOnly: close ? (sp) => !(sp.a === AK0 && sp.sd > 0) : null,
      lipGlow: +Q('s0elg', close ? 0.6 : 1.0), lipSize: close ? +Q('s0els', 1.0) : +Q('s0wls', 1.2), lipHaze: close ? +Q('s0elh', 0.15) : 1,
      // the arks stay dark (their design notes); in the close the hull's glowing segment gap is dimmed (it read as a slab)
      arkCol: close ? +Q('s0eac', 0.4) : +Q('s0wac', 1.1), arkEmi: close ? +Q('s0eae', 0) : +Q('s0wae', 0.35),   // r8: the wide's stern glow dimmed (it read as a rocket under power)
      fill: { i: fillI, dir: fillDir } });
    // the bay's spill as a real light under ark 0's near hood (the Shards light up orange as they drop through it)
    if (close) {
      // r7 (critic r3 #3): a SpotLight aimed down and outboard from just under the lip (the shadowless point light lit the
      // hood's armour from inside: a terraced lampshade); each near squad's ignition kicks it (the bay flashes)
      // r8 (critic r4 #5): UNDER the shell (f 1.02 < fIn 1.12), a narrow cone (0.35, penumbra 0.3) aimed out and down:
      // it lights the ships dropping through it, not the plate rings above the lip
      const L = W.LIP, kk = +Q('s0epl', 2);
      if (!F.cowlLight) { F.cowlLight = new THREE.SpotLight(new THREE.Color(1, 0.45, 0.12), 0, 7, +Q('s0epa', 0.35), 0.3, 2); F.sets.lantern.group.add(F.cowlLight); F.sets.lantern.group.add(F.cowlLight.target); }
      F.cowlLight.position.copy(L.hullPt(-2.2, L.sideTh(-1, 2), 1.02)).applyQuaternion(W.ARK_FACE).add(AK.hold);
      F.cowlLight.target.position.copy(L.hullPt(-2.2, L.sideTh(-1, -35), 2.4)).applyQuaternion(W.ARK_FACE).add(AK.hold); F.cowlLight.target.updateMatrixWorld();
      let ig = 0; for (const g of [1, 3, 5]) { const ti = W.tEm() + W.shardEm[AK0 * W.NS + g * 4].te + W.EM_T.TDROP, x = T - ti; if (x > 0) ig += Math.exp(-x / 0.25); }
      F.cowlLight.intensity = kk * ss(W.st('emerge') - 0.3, W.st('emerge') + 0.3, T) + 1.5 * ig; F.cowlLight.distance = +Q('s0epd', 7);
    }
    F.glowL.commit(F.camera, F.size.h, 1);   // r8: glow sprites fade by their extent at the frame edge (no box pop)
    F.fx.edgeFade = +Q('s0efd', 60);   // r8b: the engine sprites fade over the last 60 px (720p) before the edge (their bloom popped)
    // close: the key from beyond the hull, above and forward (ark-local -z is +R4, forward is -F4)
    // r7: the close key lower (0.45 -> 0.25: it rimmed every plate edge into crawling dashes); the wide BACKLIT from beyond
    // the arks (rims on the dark hulls instead of flat fill)
    const sunL = close ? R4.clone().multiplyScalar(+Q('s0esr', 0.6)).add(V(0, +Q('s0esu', 0.05), 0)).addScaledVector(F4, +Q('s0esf', -0.5)).normalize()
      : R4.clone().multiplyScalar(+Q('s0wsr', -0.4)).add(V(0, +Q('s0wsu', 0.35), 0)).addScaledVector(F4, +Q('s0wsf', -0.7)).normalize();   // r9: the key from beyond the line (rims)
    // the dump for tools/flight_check.mjs (?dumpFlight=1): every squad member (ark-local, 120 Hz), its formation slot
    // target, and the cameras (10 Hz) with the hero squads for the on-screen size gate
    if (+Q('dumpFlight', 0) && !W._dumpE) {
      // r7: the shared builder (world5 W.emDump: thr, ignition, park, slot depth/radius for the independent checks), the
      // cameras (10 Hz) in the HERO ark's frame, the close's hero squads (its near hood: g1 g3 g5), the wide's V-width
      // squads (all six of the hero's) and the hero ark's anchor points per shot
      W._dumpE = 1; const other = AK0 === 2 ? 1 : 2;
      const out = W.emDump((pi, g) => W.shardEm[(pi ? other : AK0) * W.NS + g * 4].te);
      const cams = [], inv = W.ARK_FACE.clone().invert(), te = (g) => W.shardEm[AK0 * W.NS + g * 4].te, toL = (p) => p.clone().sub(AK.hold).applyQuaternion(inv);
      for (let t = 0; t < D; t += 0.1) { const nm = t < CUT ? 'close' : 'wide', l = nm === 'close' ? t : t - CUT, dd = nm === 'close' ? CUT : D - CUT, u = l / dd, e = u * u * (3 - 2 * u) * 0.5 + u * 0.5, c = camAt(nm, e, u, dd);
        const tl = (W.st('emerge') + t) - W.tEm(), sq = (gs) => gs.filter((g) => tl - te(g) >= 0).map((g) => ({ g: 'g' + g, tq: +(tl - te(g)).toFixed(3) }));
        cams.push({ t: +t.toFixed(2), shot: nm, pos: toL(c.pos).toArray(), look: toL(c.look).toArray(), fov: c.fov, hero: nm === 'close' ? sq([1, 3, 5]) : sq([0, 1, 2, 3, 4, 5]), span: nm === 'wide' ? sq([0, 1, 2, 3, 4, 5]) : [] }); }
      const hood = W.LIP.hullPt(-1.5, W.LIP.sideTh(-1, W.LIP.thOpenAt(-1.5)), W.LIP.fInAt(-1.5)).toArray();
      // r8 (critic r4 #7): the wide's squads as heroes too (dots: 8 px), V span >= 36 px (+ gap and V-shape checks), the
      // STERN anchored 40 px inside the matte, the projected ark >= 135 px; the hood point for the pixel gate
      const stern = [-W.al * 0.5, 0, 0], nose = [W.al * 0.5, 0, 0], hoodPt = W.LIP.hullPt(-2.2, W.LIP.sideTh(-1, 30), 1.1).toArray();
      const mfW = X.clone().applyQuaternion(W.ARK_FACE), arkEnds = W.ARK.map((a) => [toL(a.hold.clone().addScaledVector(mfW, -W.al * 0.5)).toArray(), toL(a.hold.clone().addScaledVector(mfW, W.al * 0.5)).toArray()]);   // r9
      fetch('/dump?name=emerge', { method: 'POST', body: JSON.stringify({ crafts: out, cams, len: W.sl, g: W.EM_G, heroMin: { close: 40, wide: 3 }, spanMin: { wide: 36 }, sepMin: 0.9, hull: W.EM_HULL, hoodPt, arkEnds, wholeArks: { wide: 5 },
        anchor: [{ shot: 'close', pts: [hood] }, { shot: 'wide', pts: [[0, 0, 0], [W.al * 0.5, 0, 0], stern] }], anchorMargin: { wide: [0, 0, 40] }, arkLen: [{ shot: 'wide', a: stern, b: nose, min: 135 }] }) });
    }
    return { ...LANTERN(), cam, ...(sunL ? { sunLight: sunL } : {}) };
  },
  // standoff (2026-12-09, user: why-we-fight removed): a tense beat before the battle. Both formations face each other
  // across the gap, level, seen side-on from the -R4 side (their line left, ours right, as in the battle's wides),
  // nothing moves but the drift of the camera. Knobs: s11s*
  standoff(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), F4 = W.F04, R4 = F4.clone().cross(UP).normalize(), u = lt / D, e = u * u * (3 - 2 * u);
    const hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
    // behind and outboard of our line (the -R4 side), low: our flagships and their blocks in the foreground, their
    // line across the gap, everything level and still; a slow creep forward
    const mid = A.clone().lerp(hc, +Q('s11sm', 0.42)).add(V(0, +Q('s11sy', 30), 0));
    // r4 (critic r2): a creep you can feel (12 -> 80 u), the arks' lip glow halved (they read as lanterns), a cool key from
    // camera-left, our carriers graded toward the light-grey brief (red/green -8%)
    const camP = A.clone().addScaledVector(F4, -+Q('s11sb', 520) + +Q('s11sp', 80) * e).addScaledVector(R4, -+Q('s11sd', 520)).add(V(0, +Q('s11su', 70), 0));
    const cam = camS(camP, mid, lerp(+Q('s11sf0', 30), +Q('s11sf1', 29), e), 1, 400000);
    const e5 = +Q('s05eng', 1.05), engineFor = e5 ? () => e5 : undefined;
    const cl = mid.clone().sub(camP).normalize().cross(UP).normalize().negate();   // camera-left
    drawWorld(F, W, T, { cam: cam.pos, near: 30, engineFor, nozzleGain: 0.3, fighterGlow: { gain: 2, px: 2 }, lipGlow: +Q('s11slg', 0.5),
      carrierTint: [0.92, 0.92, 1], shardGlow: { gain: 1.3, px: 2.2 },
      fill: { i: +Q('s11sfill', 0.9), col: 0xbfd4ff, dir: camP.clone().sub(mid).normalize().addScaledVector(cl, 0.9).add(V(0, 0.6, 0)).normalize() } });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // 1:25 the greeting is heard, not seen: still pictures of a waiting fleet while the tones go out and come back
  // morse v3 (2026-12-08, user): zoomed out, the fleet and the arks' lineup facing each other, level. The arks arrive,
  // slow and stop (mark 'stop'), a held beat, FLEET CONTROL "Contacting." (r03), our HI (sound/morse_ours_hi.wav), a long
  // pause, then THEIR hesitant HI (sound/morse_theirs_hes.wav, uneven gaps). No lights on the ships for the signal: the
  // sound and the decode overlay carry it. Knobs: s09m (mid fwd), s09a/s09b cam [side, fwd, up], s09f0/1, s09g0/1 fovs
  morse(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'wideA'], [M.reply - +Q('s09cut', 1.2), 'wideB']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), u2 = l2 / d2, e2 = u2 * u2 * (3 - 2 * u2) * 0.5 + u2 * 0.5;
    const ours = morseKeys('.... ..', 'HI', 0.085, 0), theirs = morseKeysT(THEIRS_HES, 'HI', 0.2, 0.25);
    const F4 = W.F04, R4 = F4.clone().cross(UP).normalize();
    const mid = A.clone().addScaledVector(F4, +Q('s09m', 360));
    const at3 = (k, d) => { const c = (Q(k, d) + '').split(',').map(Number); return mid.clone().addScaledVector(R4, c[0]).addScaledVector(F4, c[1]).add(V(0, c[2], 0)); };
    let cam;
    if (name === 'wideA') {
      // from the fleet's side, three-quarter: our ships near left, their lineup across the gap, level with us
      const p0 = at3('s09a', '-1300,-500,50'), p1 = p0.clone().lerp(mid, 0.06);
      cam = camS(p0.clone().lerp(p1, e2), mid.clone().add(V(0, +Q('s09ay', -10), 0)), lerp(+Q('s09f0', 28), +Q('s09f1', 26), e2), 1, 400000);
    } else {
      // from beyond their line's end, same side (the other side looks into the sun's haze): both lines level, facing
      const p0 = at3('s09b', '-1100,1300,50'), p1 = p0.clone().lerp(mid, 0.05);
      cam = camS(p0.clone().lerp(p1, e2), mid.clone().add(V(0, +Q('s09by', -10), 0)), lerp(+Q('s09g0', 21), +Q('s09g1', 20), e2), 1, 400000);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 30, fill: { i: +Q('s09fill', 0.7), dir: cam.pos.clone().sub(mid).normalize().add(V(0, 0.6, 0)).normalize() } });
    F.glowL.commit(F.camera, F.size.h);
    const fade = 1 - ss(D - 0.7, D, lt);
    const rows = [{ label: 'ARDENT', letters: ours, el: lt - M.hi }];
    if (lt > M.reply - 0.2) rows.push({ label: 'CONTACTS', letters: theirs, el: lt - M.reply, incoming: true });
    return { ...LANTERN(), cam, ov: { morse: { rows, a: fade * ss(M.hi - 0.6, M.hi - 0.1, lt) } } };
  },
  morseV0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'bridge'], [M.reply - 0.6, 'arks'], [M.de - 0.8, 'pree'], [15.6, 'cal']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), C = fPose(W.CALLUM, T), P = fPose(W.PREE, T);
    let cam;
    if (name === 'bridge') cam = mvc(l2 / d2, [A.clone().add(V(10, 6.5, 6)), A.clone().add(V(60, 2, -20)), 40, 0.05], [A.clone().add(V(11, 6.3, 5)), A.clone().add(V(60, 2, -20)), 38, 0.05]);
    else if (name === 'arks') { const M1 = posC(W.MERIDIAN, T); cam = mvc(l2 / d2, [M1.clone().add(V(-10, 6, 16)), M1.clone().add(V(480, 0, 10)), 30, 0.1], [M1.clone().add(V(-9, 5.6, 14)), M1.clone().add(V(480, 0, 10)), 28, 0.1]); }
    else if (name === 'pree') cam = mvc(l2 / d2, [P.p.clone().add(V(1.3, 0.25, -1.0)), P.p.clone().add(V(-0.2, 0.05, 0)), 34, 0.01], [P.p.clone().add(V(1.15, 0.22, -0.9)), P.p.clone().add(V(-0.2, 0.05, 0)), 32, 0.01]);
    else cam = mvc(l2 / d2, [C.p.clone().add(V(1.3, 0.25, -1.0)), C.p.clone().add(V(-0.2, 0.05, 0)), 34, 0.01], [C.p.clone().add(V(1.1, 0.22, -0.85)), C.p.clone().add(V(-0.2, 0.05, 0)), 31, 0.01]);   // sun side
    drawWorld(F, W, T, { cam: cam.pos, near: 30 });
    arkLights(F, T, name === 'bridge' || name === 'arks' ? 1.4 : 0.5);   // the waiting arks read as a line of amber eyes
    F.glowL.commit(F.camera, F.size.h);
    if (name === 'pree' || name === 'cal') F.shadow = { target: (name === 'pree' ? P : C).p.clone(), size: 4 };
    return { ...LANTERN(), cam };
  },
  // 1:47 faces of the fleet: cockpit glass, the bridge window, the arks holding
  debate(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'pree'], [2.6, 'cal'], [5.0, 'arks']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const C = fPose(W.CALLUM, T), P = fPose(W.PREE, T), A = posC(0, T);
    let cam;
    if (name === 'pree') cam = camS(P.p.clone().add(V(0.9, 0.18, 0.5)), P.p.clone().add(V(-0.1, 0.05, 0)), 30, 0.01, 200000);
    else if (name === 'cal') cam = camS(C.p.clone().add(V(0.8, 0.2, -0.6)), C.p.clone().add(V(-0.1, 0.05, 0)), 30, 0.01, 200000);
    else cam = mvc(l2 / d2, [A.clone().add(V(12, 7.5, -4)), A.clone().add(V(500, 4, -50)), 26, 0.05], [A.clone().add(V(13, 7.3, -4)), A.clone().add(V(500, 4, -50)), 24, 0.05]);
    drawWorld(F, W, T, { cam: cam.pos, near: 20 });
    arkLights(F, T, name === 'arks' ? 1.4 : 0.5);
    F.glowL.commit(F.camera, F.size.h);
    F.shadow = { target: (name === 'pree' ? P.p : name === 'cal' ? C.p : A).clone(), size: name === 'arks' ? 20 : 3 };
    return { ...LANTERN(), cam };
  },
  // loneark v3 (2026-12-08, user): one ark leaves their line and drifts slowly, level, toward the fleet (seen from the
  // fleet's flank), FLEET CONTROL r04. Then behind the ark: a free camera gliding along with it (not attached), our fleet
  // ahead; its beam comes on, a thin pulsing red line held on Meridian's bow (a low pulsing hum under it), r05; then the
  // bow itself with the red spot on it. Knobs: s10*
  loneark(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'drift'], [+Q('s10cut', 5.8), 'follow'], [+Q('s10cut2', 10.6), 'bow']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const A = posC(0, T), F4 = W.F04, R4 = F4.clone().cross(UP).normalize(), Lc = W.Lc, al = W.al, u2 = l2 / d2;
    const a = W.arkPose(W.LONE, T), Mc = W.carrier(W.MERIDIAN, T, null), Mp = Mc.p, Mq = Mc.q;
    const hold = W.ARK[W.LONE].hold, MF = X.clone().applyQuaternion(Mq), MS = MF.clone().cross(UP).normalize();
    let cam;
    if (name === 'drift') {
      const camP = A.clone().addScaledVector(R4, +Q('s10dx', -260)).add(V(0, +Q('s10du', 25), 0)).addScaledVector(F4, +Q('s10df', 150));
      cam = camS(camP, hold.clone().lerp(a.p, 0.5).add(V(0, +Q('s10dy', -6), 0)), lerp(+Q('s10f0', 13), +Q('s10f1', 12), u2), 1, 400000);
    } else if (name === 'follow') {
      // behind the ark, a little above and to one side, gliding with it (its position a beat earlier: a soft lag), easing
      // in a touch closer; looking past its nose at our line
      const dir = Mp.clone().sub(hold).setY(0).normalize(), sd = dir.clone().cross(UP).normalize();
      const pL = W.arkPose(W.LONE, T - +Q('s10lag', 0.35)).p;
      const back = lerp(+Q('s10fb0', 1.6), +Q('s10fb1', 1.3), ease(u2)) * al;
      const camP = pL.clone().addScaledVector(dir, -back).add(V(0, +Q('s10fu', 0.24) * al, 0)).addScaledVector(sd, +Q('s10fs', 0.3) * al);
      const look = a.p.clone().addScaledVector(dir, +Q('s10fl', 3.0) * al).add(V(0, +Q('s10fly', -0.05) * al, 0));
      cam = camS(camP, look, +Q('s10ffov', 36), 1, 400000);
    } else {
      // Meridian's bow, three-quarter front, the beam reaching in from the dark, the red spot on the bow's front centre
      const camP = Mp.clone().addScaledVector(MF, +Q('s10wf', 0.8) * Lc).addScaledVector(MS, +Q('s10ws', -0.55) * Lc).add(V(0, +Q('s10wu', 0.1) * Lc, 0));
      const look = Mp.clone().addScaledVector(MF, +Q('s10wl', 0.5) * Lc).add(V(0, +Q('s10wly', 0.0) * Lc, 0));
      cam = camS(camP, look, lerp(+Q('s10wfov', 34), +Q('s10wfov1', 31), ease(u2)), 1, 400000);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 20, fill: { i: +Q('s10fill', 0.5), dir: V(0, 1, 0).addScaledVector(F4, -0.4).normalize() } });
    const bk = ss(M.beam, M.beam + 0.35, lt);
    if (bk > 0) bowBeam(F, T, a, Mp, Mq, bk);
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // shot v3 (2026-12-08, user): a panicked reflex. Callum snaps out of the block, banks hard onto the lone ark and fires
  // almost at once (snap -> fire 1.85 s across both cuts). peel: a free camera outside the block whip-pans after him.
  // chase: a free camera behind-left of him (not attached) that whip-follows his burst, settles as he fires, a short
  // damped jolt on the shot, then almost still while the ark breaks apart (the baked 187-piece break-up). Knobs: s11*
  shot(lt, D, F, M, at, T, H) {
    world(F); H.bare(F); W.burstFlash = 1.0; W.burstCore = 1; W.burstS = undefined; W.burstHot = 1; W.burstSp = 1;
    const cut = +Q('s11cut', 1.3);
    const [name] = sub(lt, D, [[0, 'peel'], [cut, 'chase']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const T0 = W.st('shot'), tSnap = T0 + M.snap, tF = T0 + M.fire, hitT = T0 + M.hit, fl = W.fl;
    const a = W.arkPose(W.LONE, Math.min(T, hitT - 1e-3));
    const anose = a.p.clone().addScaledVector(X.clone().applyQuaternion(a.q), W.al * 0.48);
    const path = calPath(T0, tSnap, tF, anose);
    const C = path.pose(T), cn = C.p.clone().addScaledVector(C.fwd, fl * 0.5);
    const dA = path.dirA, lA = UP.clone().cross(dA).normalize();   // lA: left of the line of fire
    let cam;
    if (name === 'peel') {
      // outside the block, a little ahead and above: he snaps out toward us and swings away onto the ark; the aim
      // whip-pans after him with a short lag
      const camP = path.B0.clone().addScaledVector(path.side, +Q('s11ps', 6) * fl).addScaledVector(path.f0, +Q('s11pf', 3) * fl).add(V(0, +Q('s11pu', 1.8) * fl, 0));
      const aim = path(T - +Q('s11plag', 0.07)).clone().lerp(path.B0.clone().addScaledVector(path.f0, 3 * fl), +Q('s11pk', 0.06));
      cam = camS(camP, aim, +Q('s11pfov', 38), 0.01, 400000);
    } else {
      // whip-follow: the camera chases a point behind-left of him (world axes of the line of fire, not his frame),
      // lagging, and settles as he fires (softmin time warp: no stop-jerk); then the jolt, then near-still
      const c = 0.16, x = T - tF, tw = tF - c * Math.log(1 + Math.exp(-x / c)) - +Q('s11lag', 0.12);
      const hd = (t) => { const pc = path.pose(t); return pc.fwd.clone().lerp(dA, ss(T0 + cut - 0.2, tF - 0.3, t)).normalize(); };
      const G = (t) => { const d = hd(t), l = UP.clone().cross(d).normalize(); return path(t).clone().addScaledVector(d, -+Q('s11back', 4.5) * fl).addScaledVector(l, +Q('s11left', 0.95) * fl).add(V(0, +Q('s11up', 0.45) * fl, 0)); };
      const camP = G(tw);
      // faint low-frequency drift while he lines up, gone by the break-up
      const dk = +Q('s11drift', 0.12) * fl * (1 - ss(M.fire, M.fire + 0.6, lt));
      camP.add(V(Math.sin(lt * 2.1) * dk, Math.sin(lt * 1.6 + 1) * dk * 0.6, Math.sin(lt * 1.9 + 2) * dk));
      // the jolt: a couple of frames, critically damped
      const j = lt - M.fire, jk = j > 0 ? +Q('s11jolt', 0.35) * fl * (j / 0.035) * Math.exp(1 - j / 0.035) : 0;
      camP.addScaledVector(dA, -jk).add(V(0, jk * 0.35, 0));
      // aim: at first between him and the ark (he leads the frame), settling on the ark as he fires
      const look = anose.clone().lerp(C.p.clone().addScaledVector(hd(Math.min(T, tF)), +Q('s11la', 20) * fl).add(V(0, +Q('s11ly', 0.3) * fl, 0)), (1 - ss(M.fire - 0.3, M.fire + 0.35, lt)) * +Q('s11lk', 1.0));
      cam = camS(camP, look, +Q('s11fov', 24), 0.01, 400000);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 25, hideArk: (i) => i === W.LONE && T >= T0 + M.burst, only: (f) => f.i !== W.CALLUM,
      fill: { i: +Q('s11fill', 0.5), dir: V(0, 1, 0).addScaledVector(W.F04, -0.4).normalize() } });
    // Callum's fighter, flown by hand (nose along its path, banked into the turn); a hot burn the whole time
    F.pools.fighter.add(C.p, C.q, fl);
    // v4: the drive lights a few frames BEFORE he moves (ignition from snap-0.15), then grows with the thrust (acceleration)
    const ign = ss(M.snap - 0.15, M.snap + 0.02, lt), thrK = clamp01(C.acc / (9.5 * 1.875));
    engineGlow(F.fx, { p: C.p, fwd: C.fwd }, fl, 0.5 + 0.35 * ign + 0.55 * thrK + 0.12 * clamp01(C.speed / 10), undefined, { gain: +Q('s11eg', 0.7), px: 1.0 });
    // shot v4: a rapid burst of NB bolts, each lands with a small, fast, punchy blast on the hull; two quick bigger
    // bursts inside; then the whole ark bursts apart at once ('burst')
    const burstT = T0 + M.burst, aq = W.arkPose(W.LONE, Math.min(T, burstT - 1e-3)), AX = X.clone().applyQuaternion(aq.q);
    const ark = (x, y, z) => V(x * W.al, y * W.al, z * W.al).applyQuaternion(aq.q).add(aq.p);
    const NB = 5, GAP = +Q('s11gap', 0.09), FLY = M.hit - M.fire;
    const HITS = [[0.44, 0.02, 0.03], [0.36, -0.04, 0.06], [0.29, 0.05, -0.05], [0.22, -0.03, 0.07], [0.15, 0.06, -0.02]];
    for (let b = 0; b < NB; b++) {
      const tf = M.fire + b * GAP, th = tf + FLY;
      const muz = path.pose(T0 + tf), mz = muz.p.clone().addScaledVector(muz.fwd, fl * 0.5);
      const hp = ark(...HITS[b]); hp.addScaledVector(mz.clone().sub(hp).normalize(), W.al * 0.06);
      if (lt >= tf - 0.01 && lt < th) {
        const u = clamp01((lt - tf) / FLY);
        F.fx.bolts.add(mz.clone().lerp(hp, Math.max(0, u - 0.1)), mz.clone().lerp(hp, u), [2.5, 4, 9], 1, 0.06, 2.4, 0.9);
      }
      if (lt >= tf && lt < tf + 0.12) F.fx.fire.add(mz, fl * 0.3, [1.5, 2, 4], 1 - (lt - tf) / 0.12, 0, 3, 1 + b);
      if (lt >= th && T < burstT + 0.6) vacuumBlast(F.fx, hp, lt - th, W.al * +Q('s11hs', 0.022), 31 + b * 7, { lobes: 2, sparks: 30, frags: 4, soot: 0.35, flash: 1.0, life: 0.45 });
    }
    const QB = [[M.burst - 0.17, [0.08, 0.05, 0.06]], [M.burst - 0.09, [-0.06, -0.06, -0.04]]];
    QB.forEach(([tq, o], q) => { if (lt >= tq && T < burstT + 0.8) { const p = ark(...o); vacuumBlast(F.fx, p, lt - tq, W.al * 0.12, 77 + q * 11, { lobes: 3, sparks: 50, frags: 8, soot: 0.5, flash: 1.1, life: 0.6 }); } });
    // the red beam holds on Meridian's bow until the first hit
    if (T < hitT) { const Mc = W.carrier(W.MERIDIAN, T, null); bowBeam(F, T, a, Mc.p, Mc.q, 1); }
    // the ark bursts apart all at once
    const age = T - burstT;
    if (age >= 0) {
      const A0 = W.arkPose(W.LONE, burstT - 1e-3), w = F.wreckPool.ark[0];
      w.mesh.visible = true; w.mesh.position.copy(A0.p); w.mesh.quaternion.copy(A0.q); w.mesh.scale.setScalar(W.al / F.S.ark.len);
      w.mesh.updateMatrixWorld();
      burstAll(F, w, age, A0);
    }
    if (+Q('s11log', 0)) fetch('/log', { method: 'POST', body: JSON.stringify({ lt, name, p: C.p, acc: C.acc, spd: C.speed, aimErrDeg: Math.acos(Math.min(1, C.fwd.dot(anose.clone().sub(C.p).normalize()))) * 57.3, camD: cam.pos.distanceTo(C.p) / fl }) });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.75, 0.5, 0.82] } }), cam };
  },
  // 1:55 ONE ark leaves the others and glides into the fleet, to the centre; a pulsing red laser plays over Meridian
  loneark_V0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'leave'], [4.4, 'glide'], [8.2, 'laser'], [12.1, 'cal'], [16.0, 'meridian'], [20.2, 'cock']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const a = W.arkPose(W.LONE, T), M1 = posC(W.MERIDIAN, T), C = fPose(W.CALLUM, T);
    const laserOn = ss(7.6, 8.4, lt);
    let cam, cock = false;
    if (name === 'leave') { const A = posC(0, T); cam = mvc(l2 / d2, [A.clone().add(V(-24, 10, 16)), a.p.clone(), 30, 0.5], [A.clone().add(V(-22, 9, 14)), a.p.clone(), 26, 0.5]); }
    else if (name === 'glide') { const K = posC(4, T); cam = mvc(l2 / d2, [K.clone().add(V(10, 6, -14)), a.p.clone(), 44, 0.1], [K.clone().add(V(12, 6.5, -15)), a.p.clone(), 40, 0.1]); }
    else if (name === 'laser') cam = mvc(l2 / d2, [M1.clone().add(V(-18, 9, 22)), M1.clone().add(V(6, 0, 0)), 42, 0.1], [M1.clone().add(V(-14, 8, 18)), M1.clone().add(V(4, 0, 0)), 40, 0.1]);
    else if (name === 'cal') cam = mvc(l2 / d2, [C.p.clone().add(V(-1.6, 0.4, 1.2)), C.p.clone().add(V(2, 0.1, -0.6)), 36, 0.01], [C.p.clone().add(V(-1.4, 0.35, 1.0)), C.p.clone().add(V(2, 0.1, -0.6)), 34, 0.01]);
    else if (name === 'meridian') cam = mvc(l2 / d2, [M1.clone().add(V(30, 3, 26)), M1.clone().add(V(30, 4, 0)), 48, 0.1], [M1.clone().add(V(26, 3, 22)), M1.clone().add(V(32, 4, 0)), 46, 0.1]);
    else { cock = true; cam = camS(C.p.clone(), a.p.clone().add(V(0, -1.5, 0)), 56, 0.01, 200000); }
    drawWorld(F, W, T, { cam: cam.pos, near: 20, hideCarrier: () => false });
    arkLights(F, T, name === 'leave' ? 1.3 : 0.5);
    if (laserOn > 0) redLaser(F, T, W.st('loneark') + 8, laserOn);
    F.glowL.commit(F.camera, F.size.h);
    const out = { ...LANTERN({ post: { bloom: [0.78, 0.5, 0.82] } }), cam };
    if (cock) { F.cockpitOn = true; F.cockpitThreat = 2; out.wash = 0.18 + 0.1 * Math.sin(lt * 9.5); }
    if (name === 'cal') F.shadow = { target: C.p.clone(), size: 4 };
    return out;
  },
  // 2:18 SILENCE. Callum breaks formation and fires into the ark's aperture; chain explosions; it breaks apart
  shot_V0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const a = W.arkPose(W.LONE, T), M1 = posC(W.MERIDIAN, T);
    const nose = a.p.clone().addScaledVector(X.clone().applyQuaternion(a.q), W.al * 0.5);
    const C = fPose(W.CALLUM, T);
    const tb = 1.7;                              // the ark breaks this long after the hit
    const hitT = W.st('shot') + M.hit;
    // Callum's fighter peels out and down toward the aperture
    const cp = C.p.clone().lerp(nose.clone().add(V(-14, 3, 6)), ease(clamp01(lt / 1.2)) * 0.25);
    const dir = nose.clone().sub(cp).normalize();
    if (lt >= M.fire - 0.04 && lt < M.hit) { const u = clamp01((lt - M.fire) / (M.hit - M.fire)); F.fx.bolts.add(cp.clone().lerp(nose, Math.max(0, u - 0.15)), cp.clone().lerp(nose, u), [2.5, 4, 9], 1, 0.08, 2.2, 0.9); F.fx.fire.add(cp, 0.3, [3, 4, 8], 1 - u, 0, 3, 1); }
    // the ark: chain blasts then the break (the ark halves)
    const age = T - hitT;
    if (age < 0) F.pools.ark.add(a.p, a.q, W.al);
    else {
      // the baked break-up of the ark (187 rigid pieces, zero g): Cal's bolt hits the aperture, internal blasts run
      // aft, the spine snaps; blasts at the bake's own failure events
      const A0 = W.arkPose(W.LONE, hitT), w = F.wreckPool.ark[0];
      w.mesh.visible = true; w.mesh.position.copy(A0.p); w.mesh.quaternion.copy(A0.q); w.mesh.scale.setScalar(W.al / F.S.ark.len);
      w.set(age); w.mesh.updateMatrixWorld(); wreckFX(F.fx, w, age);
    }
    // the red laser dies with it
    if (age < 0) redLaser(F, T, W.st('loneark') + 8, 1);
    let cam;
    if (lt < M.fire) { F.cockpitOn = true; F.cockpitThreat = 2; cam = camS(cp.clone(), nose.clone().add(V(0, -1, 0)), 50, 0.01, 200000); }
    else if (lt < M.hit + 0.4) cam = camS(cp.clone().add(V(-0.8, 0.25, 0.5)), nose.clone(), 34, 0.01, 200000);
    else cam = mvc((lt - M.hit) / (D - M.hit), [M1.clone().add(V(14, 5, 34)), a.p.clone().add(V(-6, 0, 0)), 40, 0.2], [M1.clone().add(V(10, 4, 40)), a.p.clone().add(V(-6, 0, 0)), 42, 0.2]);
    drawWorld(F, W, T, { cam: cam.pos, near: 25, hideArk: (i) => i === W.LONE });
    arkLights(F, T, 0.35);
    F.glowL.commit(F.camera, F.size.h);
    const sh = age > 0 && age < 0.6 ? 0.4 * (1 - age / 0.6) : 0;
    return { ...LANTERN({ post: { bloom: [0.8, 0.55, 0.8] } }), cam: sh ? shake(cam, sh, lt) : cam };
  },
  // battle v2 (2026-12-09, user): the opening as v1 (silence and the lone ark's debris, their line wakes, Ardent opens fire,
  // r06), then it MORPHS into a VR Battle Room melee: our fighters and the arks' Shards in fast dogfights in a volume in
  // front of their line (meleeSim: the game's bot choreography, our flight physics), tracers crossing, small hit bursts,
  // fighters bursting, strikers' runs on three arks that burst apart at once. Wides framed like the devlog shorts (the
  // whole melee volume in frame, the arks as the arena's big bodies), two closer chase angles; false confidence at the
  // end. Every camera on the -R4 side; the action centred. Knobs: s12*
  battle(lt, D, F, M, at, T, H) {
    world(F); H.bare(F); W.burstFlash = +Q('s12bf', 0.12);
    // model sheet (2026-12-09, coordinator step 0): one craft on black in the film's light, at true scale.
    // --q.msheet 1 --q.msk 0 our fighter | 1 their ark fighter | 2 both side by side; --q.msv 0 3/4 front | 1 side | 2 3/4 rear
    if (+Q('msheet', 0)) {
      const fl = W.fl, sl = W.sl, kind = +Q('msk', 0), view = +Q('msv', 0);
      const P = W.C[W.MERIDIAN].p.clone().add(V(0, +Q('msy', 2500), 0)), q = new THREE.Quaternion(), fwd = X.clone();
      const Lm = Math.max(fl, sl), items = kind === 2 ? [[0, P.clone().add(V(0, -Lm * 0.3, 0))], [1, P.clone().add(V(0, Lm * 0.3, 0))]] : [[kind, P]];
      const L = kind === 3 ? W.al : kind === 2 ? Lm * 1.25 : (kind ? sl : fl);
      const dirs = [V(0.85, 0.3, -0.5), V(0, 0.06, -1), V(-0.85, 0.3, 0.5)], d = dirs[kind === 2 ? 1 : kind === 3 ? 2 : view].normalize();
      const cam = camS(P.clone().addScaledVector(d, L * +Q('msd', 2.1)), P, +Q('msfov', 30), L * 0.05, 400000);
      drawWorld(F, W, T, { cam: cam.pos, near: 400, noFighters: true, noShards: true, noShields: true, hideArk: () => true, only: () => false,
        fill: { i: +Q('s12fill', 0.45), dir: V(0, 1, 0).addScaledVector(W.F04, -0.4).normalize() } });
      for (const [k, p] of items) {
        if (k === 3) { F.pools.ark.add(p, q, W.al); continue; }
        if (k) { F.pools.shard.add(p, q, sl); engineGlow(F.fx, { p, fwd }, sl, +Q('mst', 1.0), [2, 1, 0.3], { gain: +Q('msg', 0.5), px: 1.0 }); }
        else { F.pools.fighter.add(p, q, fl); engineGlow(F.fx, { p, fwd }, fl, 1.15, undefined, { gain: 0.9, px: 1.0 }); }
      }
      F.glowL.commit(F.camera, F.size.h);
      return { ...LANTERN({ post: { bloom: [0.8, 0.55, 0.82] } }), cam };
    } W.burstCore = +Q('s12core', 0.35); W.burstS = +Q('s12bs', 0.07); W.burstHot = +Q('s12hot', 0.4); W.burstSp = +Q('s12bsp', 1);
    // battle r4 (2026-12-09, critic round 2: no actual fight, the strafe and death were specks, a model swap at the impact,
    // a looping vent, red debris, 7.5 s without fighters after "Weapons free", a welded yet loose formation).
    // Shots (the rhythm accelerates into the merge, holds on the death):
    //   wake 0-1.8 (their line lights up: hull glow x5, the Shard drives rippling on row by row) | guns 1.8-3.6 (from
    //   Ardent, long lens on their line; short heavy slugs) | peel 3.6-6.6 (long lens off the carrier's beam: eight leave
    //   and form two finger-fours) | formed 6.6-7.6 (behind them, heading for the ark line) | pass 7.6-9.8 (O1 vs T1
    //   head-on, crossing laterally; T1#3 dies to O1's bolts; cut on the merge + 0.4) | react 9.8-11.0 (on T1's
    //   survivors breaking hard and reversing) | pass2 11.0-13.2 (over O2's shoulder: the scissors, head-on into T1: T1#1
    //   and our O2#3 die) | strafe 13.2-16.2 (riding with O1 down ark 2's spine: echelon, bolts on the hull, two
    //   torpedoes) | death 16.2-20 (a reverse on O1's exit path: O1 crosses the foreground, ark 2 breaks behind it:
    //   impacts at b1, the spine snaps at b2 = b1 + 1.5). The squadron logic is js/battle_sq.js (shared with node: the
    //   flight gate). Knobs: s12*
    // r5 (critic r3): the peel opens on the first peeler moving (M.peel + 0.6), formed 1.8 s, the pass from 8.4 (the
    // opponent in frame from the start), the death 5.3 s (3.4 s after the snap; battle 21.5 s)
    // r8 (critic r4 #1): pass2 splits: the shoulder 11.0-11.8, then a STATIC side-on two-shot of the trade (pass2b)
    // r9 (critic r5 #1/#5): pass 2 is ONE static arena wide from 11.0 (the 0.4 s shoulder flash is gone); the strafe cuts to
    // the death shot at 15.7, after the torpedo release and before the follow whips
    const SUB = [[0, 'wake'], [1.8, 'guns'], [4.35, 'peel'], [6.6, 'formed'], [8.4, 'pass'], [9.8, 'react'], [+Q('s12p2bt', 11.0), 'pass2b'], [13.2, 'strafe'], [+Q('s12dt', 15.7), 'death']];
    const [name, l2, d2] = sub(lt, D, SUB);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const T0 = W.st('battle'), fl = W.fl, sl = W.sl, al = W.al, Lc = W.Lc, F4 = W.F04, R4 = F4.clone().cross(UP).normalize(), u2 = l2 / d2;
    const AK = 2, tHit = M.b1, tSnap = M.b2;   // the one ark that dies (front centre of the line); torpedo impact, spine snap
    const AP = W.APB || (W.APB = W.ARK.map((a, i) => W.arkPose(i, T0 + 0.5)));
    const A2 = AP[AK];
    const dead = (i) => i === AK && lt >= tSnap + 1 / 30;   // r5: intact until the snap; r8: one frame into the snap flash
    // the wake: a hull-wide ember glow, strong now (critic: x5), fading as the fighting starts
    const wk = ss(M.wake, M.wake + 0.45, lt) * (1 + 0.25 * Math.exp(-Math.max(0, lt - M.wake - 0.45) / 0.5));
    F.S.ark.mat.userData.uWake.value = wk * +Q('s12wake', 3.0) * lerp(1, +Q('s12wk2', 0.04), ss(M.fire, M.fire + 2.0, lt));
    F.S.ark.mat.userData.uWakeCol.value.setRGB(0.2, 0.144, 0.09);   // r5: amber-white, not ember (the arks read as rust)
    // the arena: f = F4 (toward their line), r = R4 (away from the camera side), u = up; origin 28 in front of ark 2
    const Cm = W.ARK[AK].hold.clone().addScaledVector(F4, -28).add(V(0, 4, 0));
    const toW = (f, r, u) => Cm.clone().addScaledVector(F4, f).addScaledVector(R4, r).add(V(0, u, 0));
    const A3 = (v) => [v.x, v.y, v.z], V3 = (a) => V(a[0], a[1], a[2]);
    const qOf = (f, up) => { const x = V3(f), y = V3(up), z = x.clone().cross(y).normalize(); y.copy(z.clone().cross(x)); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
    const RPh = W.EM_HULL.RP, Rxh = (x) => { if (x <= RPh[0][0] || x >= RPh[RPh.length - 1][0]) return 0; for (let i = 0; i < RPh.length - 1; i++) if (x <= RPh[i + 1][0]) return RPh[i][1] + (RPh[i + 1][1] - RPh[i][1]) * (x - RPh[i][0]) / (RPh[i + 1][0] - RPh[i][0]); return 0; };
    const uTop = (f) => -4 + Rxh(28 - f) * 1.25;
    const SQ = W.SQ4 || (W.SQ4 = BSQ.buildBattle({
      aw: (f, r, u) => A3(toW(f, r, u)), toA: (p) => { const d = V3(p).sub(Cm); return [d.dot(F4), d.dot(R4), d.y]; },
      F4: A3(F4), R4: A3(R4), WEDGE: W.WEDGE, AK, uTop, tHit, tSnap, SQO: +Q('s12sqo', 0.85), BV: 60,
      holdOf: (a, g, w, t) => { const h = W.shardHold({ j: a * W.NS + g * 4 + w, a }, T0 + t); return { p: A3(h.p), f: A3(h.fwd) }; } }));
    const memAt = (s, w, t) => { const m = SQ.mem(s, w, t); return { p: V3(m.p), fwd: V3(m.f), up: V3(m.up), q: qOf(m.f, m.up), v: m.v }; };
    const alive = (s, w, t) => SQ.launched(s, t) && t < s.die[w];
    const cen = (s, t) => { const c = V(0, 0, 0); let n = 0; for (let w = 0; w < 4; w++) if (t < s.die[w]) { c.add(memAt(s, w, t).p); n++; } return n ? c.multiplyScalar(1 / n) : memAt(s, 0, t).p; };
    // the peel (before the cut to the arena): Ardent's port fore block leaves as two four-ships, each leader on a flight
    // sim, its wingmen on join-up sims into its finger-four (0.85 u)
    const PEEL = W.PEEL4 || (W.PEEL4 = (() => {
      const peelIds = [0, 1, 2, 3, 8, 9, 10, 11], cp = W.carrier(0, T0 + M.peel, null), SQO = 0.85;
      const capsO = { omMax: 0.8, kSteer: 2.2, tauOm: 0.3, g: 3.5, bankCap: 1.3, tauBank: 0.3, rollCap: 3.2, rMin: 2.5 };   // r5: turn within what the bank can coordinate
      return [0, 1].map((gq) => {
        const ids = peelIds.slice(gq * 4, gq * 4 + 4), fs = ids.map((i) => W.fighters.find((x) => x.k === 0 && x.i === i));
        const tGo = fs.map((f, j) => M.peel + j * 0.06 + gq * 0.25);   // r8 (critic r4 #8): wingmen 0.06 apart; the groups stay 0.25 apart (0.15 collided)
        const P = fs.map((f, j) => W.formPose(f, T0 + tGo[j]));
        const f0 = P[0].fwd.clone().setY(0).normalize(); let side = f0.clone().cross(UP).normalize(); if (P[0].p.clone().sub(cp.p).dot(side) < 0) side.negate();
        const L0 = P[0].p, at2 = (a, b, c) => A3(L0.clone().addScaledVector(f0, a).addScaledVector(side, b).add(V(0, c, 0)));
        const lead = FL.simTrack({ t0: tGo[0], t1: 9.0, p0: A3(L0), f0: A3(P[0].fwd), ...capsO,
          route: [at2(5, 1.2, 0.3), at2(12, 4, 1.2), at2(24, 6, 2.5), at2(45, 7, 4), at2(90, 7, 6)], speed: [[tGo[0], 0], [tGo[0] + 1.6, 6.5]] });   // r9: the critic's 5 u/s hold + catchUp 3 broke the ball limit (30 deg) and still left 2.3 u at 6.6: r8 kept
        const slots = BSQ.FINGER4.map(([b, u, r]) => [-b * SQO, u * SQO, r * SQO]);   // r5: not mirrored (#1 and #2 crossed while joining)
        const mem = [lead];
        for (let w = 1; w < 4; w++) mem.push(FL.followTrack({ t0: tGo[w], t1: 9.0, p0: A3(P[w].p), f0: A3(P[w].fwd), omMax: 0.8, kSteer: 2.6, tauOm: 0.3, aMax: +Q('s12pam', 5), vMax: 10, kAlong: +Q('s12pka', 0.9), catchUp: +Q('s12pcu', 2.0), g: 3.5, bankCap: 1.3, tauBank: 0.3, rollCap: 1.8, rMin: 2.5,
          slot: (t) => { const m = FL.member(lead, t, slots[w]); return { p: m.p, f: m.f, v: m.v }; } }));
        return { fs, tGo, mem, slots };
      });
    })());
    // r9 (critic r5 #3): the join sims settle 0.7-1.1 u off their slots (the follow controller's steady-state error on a
    // curving, accelerating leader), so from 5.2 to 6.5 each wingman's track eases onto its exact finger-four slot (a
    // smooth C1 blend of the two tracks; coordinated bank from the blended track): a real formation by the formed shot
    const peelP = (g, w, t) => { const K = FL.at(g.mem[w], t); const u5 = Math.min(1, Math.max(0, (t - +Q('s12pj0', 99)) / (+Q('s12pj1', 100) - +Q('s12pj0', 99)))), k = u5 * u5 * u5 * (10 - 15 * u5 + 6 * u5 * u5);   // C2 (quintic) blend
      if (k <= 0) return K.p; const S = FL.member(g.mem[0], t, g.slots[w]); return K.p.map((x, i) => x + (S.p[i] - x) * k); };
    // the nose along the blended track's VELOCITY (no sideslip)
    const peelAt = (g, w, t) => { const K = FL.at(g.mem[w], t); if (!g || w === 0) return K; if (t < +Q('s12pj0', 99)) return K;
      const h = 1 / 120, p = peelP(g, w, t), a = peelP(g, w, t - h), b = peelP(g, w, t + h), d = b.map((x, i) => x - a[i]), dl = Math.hypot(...d) || 1;
      return { ...K, p, f: d.map((x) => x / dl), v: dl / (2 * h) }; };
    const bankOf = (m, t, f, g, w) => { const up = FL.coordUp((tt) => (g ? peelAt(g, w, tt) : FL.at(m, tt)).p, t, f, { bankCap: 1.45, bankWin: +Q('s12pbw', 0.6) }), { r, u } = FL.levelFrame(f); return Math.atan2(up[0] * r[0] + up[1] * r[1] + up[2] * r[2], up[0] * u[0] + up[1] * u[1] + up[2] * u[2]); };
    // r5: coordinated from its own acceleration; r8 (critic r4: wingman-vs-leader bank): a wingman settling into its slot
    // flies off the leader's attitude, so its bank eases onto the leader's (at the same along-track point) as it closes
    // within 1.5 u of the slot
    const peelK = (m, t, g, w) => { const K = g ? peelAt(g, w, t) : FL.at(m, t); let bk = bankOf(m, t, K.f, g, w);
      if (g && w > 0) { const L = g.mem[0], dep = -g.slots[w][0], tl = t - dep / Math.max(1, FL.at(L, t).v), KL = FL.at(L, tl), S = FL.member(L, t, g.slots[w]), dS = Math.hypot(K.p[0] - S.p[0], K.p[1] - S.p[1], K.p[2] - S.p[2]);
        const j = ss(1.5, 0.4, dS) * +Q('s12pbl', 0); bk = bk + (bankOf(L, tl, KL.f) - bk) * j; }
      const { r, u } = FL.levelFrame(K.f); return { ...K, up: [0, 1, 2].map((i) => u[i] * Math.cos(bk) + r[i] * Math.sin(bk)) }; };
    const peelPos = (g, w, t) => (t >= g.tGo[w] ? V3(peelAt(g, w, Math.min(t, 8.9)).p) : W.formPose(g.fs[w], T0 + t).p);
    const peelCen = (t) => { const c = V(0, 0, 0); PEEL.forEach((g) => g.mem.forEach((m, w) => c.add(peelPos(g, w, t)))); return c.multiplyScalar(1 / 8); };
    // ---- cameras (all on the -R4 side unless riding with a squad; ours fly screen-right -> left)
    // a critically damped follower (springs on position and aim with the target's velocity fed forward, aim swing capped
    // at 60 deg/s), integrated from the start of its shot
    const follow = (want, t0, t, wn = 3, capDeg = 60) => {
      const dt = 1 / 120; let [p, a] = want(t0), [p1, a1] = want(t0 + dt), pv = p1.clone().sub(p).multiplyScalar(1 / dt), av = a1.clone().sub(a).multiplyScalar(1 / dt), dir = a.clone().sub(p).normalize();
      for (let tt = t0; tt < t - 1e-9; tt += dt) {
        const [pw, aw2] = want(tt + dt), [pw2, aw3] = want(tt + 2 * dt), vw = pw2.clone().sub(pw).multiplyScalar(1 / dt), va = aw3.clone().sub(aw2).multiplyScalar(1 / dt);
        pv.addScaledVector(pw.clone().sub(p).multiplyScalar(wn * wn).add(vw.clone().sub(pv).multiplyScalar(2 * wn)), dt); p.addScaledVector(pv, dt);
        av.addScaledVector(aw2.clone().sub(a).multiplyScalar(wn * wn).add(va.clone().sub(av).multiplyScalar(2 * wn)), dt); a.addScaledVector(av, dt);
        const nd = a.clone().sub(p).normalize(), ang = Math.acos(Math.min(1, dir.dot(nd))), cap = (capDeg * Math.PI / 180) * dt;
        dir = ang > cap ? dir.clone().lerp(nd, cap / ang).normalize() : nd;
      }
      return [p, dir];
    };
    const hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
    const camFor = (nm, t) => {
      const sh = SUB.find((s) => s[1] === nm), t0 = sh[0], i = SUB.indexOf(sh), t1 = i + 1 < SUB.length ? SUB[i + 1][0] : D, u = clamp01((t - t0) / (t1 - t0)), e = ease(u);
      if (nm === 'wake') return { cam: camS(toW(+Q('s12wkf', -95), +Q('s12wkr', -120), +Q('s12wku', 14)).addScaledVector(F4, 3 * e), toW(28, 45, -4), lerp(24, 23, e), 1, 400000) };
      if (nm === 'guns') {
        // from Ardent's bow, a long lens on their line (the arks ~60 px, the giant out of frame), heavy slugs going out
        const c = W.carrier(0, T0 + t, null), L = (x, y, z) => V(x * Lc, y * Lc, z * Lc).applyQuaternion(c.q).add(c.p);
        return { cam: camS(L(0.3 + 0.03 * e, 0.06, -0.2), hc.clone().add(V(0, +Q('s12gly', 0), 0)).addScaledVector(R4, +Q('s12glr', 120)), lerp(+Q('s12gf0', 26), +Q('s12gf1', 24), e), 1, 400000) };   // r8: s12glr 260 -> 120 (critic r3/r4)
      }
      if (nm === 'peel') {
        // off the carrier's beam, a long lens on the eight leaving (right -> left), panning with them
        // r5 (critic r3 #7): 14 u off the eight (they were 13-15 px over the carrier's belly), on them, fov 34
        const c0 = peelCen(5.4), camP = c0.clone().addScaledVector(R4, -+Q('s12pcr', 14)).add(V(0, +Q('s12pcu', 2.5), 0)).addScaledVector(F4, -+Q('s12pcf', 3));
        return { cam: camS(camP, peelCen(t), +Q('s12pf', 34), 0.05, 400000) };
      }
      if (nm === 'formed') {
        // behind the two four-ships, heading for their line far ahead
        // r5: both four-ships in the lower-middle third, the giant off to the right third
        // r8 (critic r4 #3): the aim 14 u to the camera side (the giant off centre, toward the right third) and level
        // (the second four-ship out of the bottom bar)
        const c = peelCen(t), fb = +Q('s12fb', 9), camP = c.clone().addScaledVector(F4, -fb).addScaledVector(R4, -fb / 3).add(V(0, fb * 0.27, 0));
        return { cam: camS(camP, c.clone().addScaledVector(F4, 40).addScaledVector(R4, -+Q('s12far', 14)).add(V(0, -+Q('s12fad', 0.5), 0)), +Q('s12ffov', 50), 0.05, 400000) };   // r8b: fov 50, aim 14 to the camera side kept (the giant off centre; Quest viewing: no size limit)
      }
      if (nm === 'pass') {
        // side-on, trucking with O1 as it comes in, settling at the merge by 9.2 (flight_check: O1/T1 >= 40 px throughout)
        // r5 (critic r3 #1): nearly level with the lanes (0.25 u) so the wedges overlap on screen, shifted +F4 so the kill
        // lands in frame
        // r8 (critic r4 #5): a STATIC side-on wide (devlog-shorts style): both squads in frame from ~8.6, crossing mid-frame,
        // the kill on T1's half
        if (+Q('s12pst', 1)) return { cam: camS(toW(+Q('s12psf', -13.5), +Q('s12psr', -13.0), SQ.uT1 + +Q('s12psu', 1.9)), toW(+Q('s12plf', -14), 0, SQ.uT1 + 1.5), +Q('s12psv', 44), 0.05, 400000), fill: 0.8 };   // r8: 2 u further out, fov 44 (O1 was still entering at 8.5: two-shot rule)
        const Mp = toW(SQ.fM, 0, SQ.uT1 + 0.3), pd = +Q('s12pd', 7.5), o = cen(SQ.S.O1, t), s = ease(clamp01((t - 8.4) / (+Q('s12pts', 9.3) - 8.4))), fo = o.clone().sub(Mp).dot(F4);
        const camP = Mp.clone().addScaledVector(R4, -pd).add(V(0, +Q('s12pcy', 0.25), 0)).addScaledVector(F4, +Q('s12pcf2', 0.5) + fo * (1 - s));
        return { cam: camS(camP, o.clone().lerp(Mp, +Q('s12pk', 0.3)).addScaledVector(F4, 1.2), +Q('s12pfov', 36), 0.05, 400000), fill: 0.8 };
      }
      if (nm === 'react') {
        // close behind T1's survivors as they break, climbing, toward the camera side and reverse
        // r5 (critic r3 #4): from INSIDE T1's turn circle, nearly static (pan capped 25 deg/s): they sweep across banked
        // toward the lens, planform on, through the 180
        // r8: 2 u closer in and 3 u out, the aim led 0.35 (not 0.6) toward T1: under the 40 deg/s cap (it rode the cap 91%)
        const camP = toW(+Q('s12rf', -17), +Q('s12rr', -11), SQ.uT1 + 2.5), fixL = toW(-21, -8, SQ.uT1 + 3.5);
        const [p, dir] = follow((tt) => [camP.clone(), fixL.clone().lerp(cen(SQ.S.T1, tt), +Q('s12rk', 0.35))], t0, t, 3, +Q('s12rcap', 40));   // r8: cap 25 -> 40 (it rode the cap)
        return { cam: camS(p, p.clone().addScaledVector(dir, 10), +Q('s12rfov', 45), 0.05, 400000), fill: 1.1 };   // r9: fill 1.1 (darkest shot)
      }
      if (nm === 'pass2') {
        // over O2's shoulder: the scissors, T1 coming head-on, O2#3 lost
        const [p, dir] = follow((tt) => { const c = cen(SQ.S.O2, Math.min(tt, 12.45)), L = memAt(SQ.S.O2, 0, tt), f = L.fwd;
          return [L.p.clone().addScaledVector(f, -+Q('s12p2b', 5.2)).addScaledVector(f.clone().cross(UP).normalize(), +Q('s12p2s', 2.0)).add(V(0, 0.6, 0)), L.p.clone().addScaledVector(f, 6)]; }, t0, t, +Q('s12p2wn', 5), +Q('s12p2cap', 90));   // r7: our loss 5.4 u from the lens; r8: wn 5, cap 90 (it rode the 60 deg/s cap the whole shot)   // r5: the other shoulder (sun behind)
        return { cam: camS(p, p.clone().addScaledVector(dir, 10), +Q('s12p2f', 44), 0.05, 400000), fill: 0.8 };
      }
      if (nm === 'pass2b') {
        // r8 (critic r4 #1): static, side-on, from the camera side: O2 enters left, T1 right, they close to a crossing at
        // centre; T1#1 dies on T1's half, our O2#2 inside O2's group
        // r8b: a fixed lens ahead and out (f -6, r -16, 6 up) panning slowly (wn 2.5, capped 30 deg/s) to hold BOTH four-ships from
        // the cut through the trade (a static lens had them end-on or one side out of frame; flight_check two-shot rule)
        const camP = toW(+Q('s12qf', -6), +Q('s12qr', -16), SQ.uT1 + +Q('s12qu', 6));
        const [p, dir] = follow((tt) => [camP.clone(), cen(SQ.S.O2, Math.min(tt, 12.8)).clone().lerp(cen(SQ.S.T1, Math.min(tt, 12.2)), +Q('s12qmk', 0.35))], t0, t, 2.5, +Q('s12qcap', 45));
        void p; void dir;
        // r9 (critic r5 #1, test-projected): ONE static wide on pass 1's axis: O2 left, T1 right, both turn in (the scissors)
        // and close to a crossing at centre; T1#1 dies inside T1, O2#2 inside O2; drives side-on
        return { cam: camS(toW(-14, +Q('s12qr2', -28), +Q('s12qu2', 5)), toW(-14, -11.5, 1.0), +Q('s12qv2', 38), 0.05, 400000), fill: 1.1 };
      }
      if (nm === 'strafe') {
        // riding with O1: 1.4 u behind its tail ship, a little to the camera side and above, ark 2's spine streaming under
        const [p, dir] = follow((tt) => { const M3 = memAt(SQ.S.O1, 3, tt), L0 = memAt(SQ.S.O1, 0, tt);
          return [M3.p.clone().addScaledVector(M3.fwd, -+Q('s12sb', 1.6)).addScaledVector(R4, -0.9).add(V(0, +Q('s12sup', 1.4), 0)), L0.p.clone().addScaledVector(L0.fwd, 9).add(V(0, -+Q('s12sly', 2.0), 0))]; }, t0, t, 4);   // r5: ~12 deg down (the spine recedes)
        return { cam: camS(p, p.clone().addScaledVector(dir, 10), +Q('s12sfov', 58), 0.02, 400000), fill: 0.8 };
      }
      // death: the reverse, on O1's exit path ahead of it on the camera side, looking back at ark 2
      // r5 (critic r3 #3): below and inside O1's climbing turn: the four cross the upper-middle third banked toward the lens,
      // the burning ark behind
      // r7 (flight_check: a static lens lost them as they climbed away): trucking with O1 2.5 u to the camera side and 2 u
      // above, looking down past the four onto the burning ark (ark centre in frame throughout)
      const arkP = toW(28, 0, -2), [p, dir] = follow((tt) => { const o = cen(SQ.S.O1, tt); const t1 = cen(SQ.S.T1, Math.min(tt, 19.37)) || o; return [o.clone().addScaledVector(R4, -+Q('s12dr', 2.5)).add(V(0, +Q('s12dd', 1.4), 0)), o.clone().lerp(arkP, +Q('s12dk', 0.2)).addScaledVector(t1.clone().sub(o), +Q('s12dkt', 0.2))]; }, t0, t, 2.5);   // r8 (critic r4 #2): the aim leans 0.2 toward T1 so the head-on pair is in frame before the kill
      return { cam: camS(p, p.clone().addScaledVector(dir, 10), +Q('s12dfov', 50), 0.05, 400000), fill: 0.8 };
    };
    const C0 = camFor(name, lt), cam = C0.cam, fillI = C0.fill ?? +Q('s12fill', 0.45);
    // the wake: a cool rim on their hulls from the giant's side
    const sunL = name === 'wake' ? R4.clone().multiplyScalar(0.7).add(V(0, 0.35, 0)).addScaledVector(F4, 0.6).normalize() : null;
    drawWorld(F, W, T, { cam: cam.pos, near: 400, noFighters: true, noShards: true, noShields: true, hideArk: dead,
      arkCol: [+Q('s12ar', 0.55), +Q('s12ag2', 0.62), +Q('s12ab', 0.78)],
      fill: { i: fillI, dir: V(0, 1, 0).addScaledVector(F4, -0.4).normalize() } });
    // glow: halved when we look up a drive, less when very close
    const rearK = name === 'react' || name === 'pass2' ? 0.25 : 0.5;   // r5: the plumes covered half the hull seen from behind
    const glowK = (p, fwd) => { const d = p.clone().sub(cam.pos), dist = d.length(); return (fwd.dot(d) > 0 ? rearK : 1) * Math.min(1, Math.max(0.35, dist / 12)); };
    const drawCraft = (side, p, q, fwd, thr, gk = 1) => {
      const k = glowK(p, fwd) * gk;
      const gp = (name === 'react' || name === 'pass2' ? 0.8 : +Q('s12gp', 1.4)) * k;
      if (side) { F.pools.shard.add(p, q, sl); engineGlow(F.fx, { p, fwd }, sl, thr, [2, 1, 0.3], { gain: +Q('s12gg', 0.9) * k, px: gp }); }
      else { F.pools.fighter.add(p, q, fl); engineGlow(F.fx, { p, fwd }, fl, thr, undefined, { gain: +Q('s12gg', 0.9) * k, px: gp }); }
    };
    // ---- the fleet's fighters (held formation, their drives dimmed; the peeling eight bright until the arena)
    const peelOf = new Map(); PEEL.forEach((g) => g.fs.forEach((f, w) => peelOf.set(f.id, { g, w })));
    for (const f of W.fighters) {
      const pe = peelOf.get(f.id);
      if (pe) {
        if (lt >= 8.4) continue;   // they are O1 / O2 now (in the arena); r8 (critic r4 #3): not before the formed shot ends
        if (lt >= pe.g.tGo[pe.w]) { const K = peelK(pe.g.mem[pe.w], lt, pe.g, pe.w); drawCraft(0, V3(K.p), qOf(K.f, K.up), V3(K.f), 0.9 + 0.4 * Math.min(1, K.v / 8), 1.3); continue; }
      }
      const fp = W.formPose(f, T); if (!fp) continue;
      F.pools.fighter.add(fp.p, fp.q, fl);
      engineGlow(F.fx, { p: fp.p, fwd: fp.fwd }, fl, pe ? 0.5 + 0.35 * ss(pe.g.tGo[pe.w] - 0.15, pe.g.tGo[pe.w] + 0.02, lt) : fp.thr, undefined, { gain: pe ? 1.0 : +Q('s12pkg', 0.3), px: 1.0 });
    }
    // ---- their parked Shards (the drives ripple on in the wake, row by row along the line) and the squads
    const deaths = [];
    const heroOf = new Map([...SQ.list.filter((s) => s.side), ...SQ.wave].map((s) => [s.a + ':' + s.g, s]));
    for (const sh of W.shards) {
      const E = W.shardEm[sh.j]; if (!E) continue;
      const s = heroOf.get(E.a + ':' + E.g);
      if (s && lt >= s.tL) continue;
      const hp = W.shardHold(sh, T); if (!hp) continue;
      const rip = ss(M.wake + E.q * 0.15 + E.a * 0.05, M.wake + E.q * 0.15 + E.a * 0.05 + 0.3, lt);
      drawCraft(1, hp.p, hp.q, hp.fwd, 0.35 + 0.5 * rip, 0.4 + 0.8 * rip);
    }
    for (const s of [...SQ.list, ...SQ.wave]) {
      if (!SQ.launched(s, lt)) continue;
      for (let w = 0; w < 4; w++) {
        if (lt >= s.die[w]) { if (lt < s.die[w] + 2.5) deaths.push({ s, w }); continue; }
        const m = memAt(s, w, lt); drawCraft(s.side, m.p, m.q, m.fwd, 0.9 + 0.4 * Math.min(1, m.v / 8));
      }
    }
    const used = { beetle: 0, shard: 0 };
    deaths.map((d) => { const m = memAt(d.s, d.w, d.s.die[d.w] - 1e-3); return { ...d, m, dist: m.p.distanceTo(cam.pos) }; }).sort((a, b) => a.dist - b.dist).forEach((d) => {
      const age = lt - d.s.die[d.w], kind = d.s.side ? 'shard' : 'beetle', len = d.s.side ? sl : fl, vel = d.m.fwd.clone().multiplyScalar(d.m.v * 0.5), pool = F.wreckPool[kind];
      if (pool && used[kind] < pool.length) {
        const wr = pool[used[kind]++]; wr.mesh.visible = true; wr.mesh.position.copy(d.m.p).addScaledVector(vel, age); wr.mesh.quaternion.copy(d.m.q);
        wr.mesh.scale.setScalar(len / F.S[d.s.side ? 'arksfighter' : 'fighter'].len); wr.set(age * 1.6); wr.mesh.updateMatrixWorld(); wreckFX(F.fx, wr, age * 1.6, { k: 0.8 });
      } else if (age < 1.5) vacuumBlast(F.fx, d.m.p.clone().addScaledVector(vel, age), age, len * 0.7, 7 + d.w, { vel, lobes: 2, sparks: 22, frags: 5, soot: 0.5, flash: 0.45, life: 0.6 });
    });
    // ---- fighter bolts (precomputed in battle_sq: aimed with lead; the killing bolt dead on): short, a stop under the
    // drives; misses fly on past
    const segD = (a, b, c) => { const ab = b.clone().sub(a), t = clamp01(c.clone().sub(a).dot(ab) / ab.lengthSq()); return a.clone().addScaledVector(ab, t).distanceTo(c); };
    const BV = SQ.BV, BL = fl * +Q('s12bl', 1.4), BW = fl * 0.035, BP = +Q('s12bpx', 1.0);
    // r9 (critic r5 #4): a bolt seen down its axis was all glow (40-70 px blue balls): drop it under 12 px of screen length,
    // scale its bloom by its screen length / 40
    const cz = cam.look.clone().sub(cam.pos).normalize(), cx = cz.clone().cross(UP).normalize(), cy = cx.clone().cross(cz), cth = Math.tan(cam.fov * Math.PI / 360), Hs = F.size.h;
    const scr = (p) => { const d = p.clone().sub(cam.pos), z = d.dot(cz); return z <= 0.05 ? null : [d.dot(cx) / z / cth * Hs / 2, d.dot(cy) / z / cth * Hs / 2]; };
    const sLen = (a2, b2) => { const s0 = scr(a2), s1 = scr(b2); return s0 && s1 ? Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) * 720 / Hs : 0; };
    for (const b of SQ.bolts) {
      const age = lt - b.t0, life = b.dist / BV + (b.kill ? 0 : 0.3); if (age < 0 || age > life) continue;
      // r5 (critic r3 #8): shorter and thinner near the lens (min(1, d / 8)), dropped when the segment passes within 2.5 u
      const kd = Math.min(1, V3(b.p0).addScaledVector(V3(b.dir), BV * age).distanceTo(cam.pos) / 8), head = V3(b.p0).addScaledVector(V3(b.dir), BV * age), tail = V3(b.p0).addScaledVector(V3(b.dir), Math.max(0, BV * age - BL * kd));
      if (segD(tail, head, cam.pos) < 2.5) continue;
      const sl = sLen(tail, head); if (sl < 12) continue;
      F.fx.bolts.add(tail, head, b.side ? [6, 2.2, 0.6] : [2.2, 3.4, 8], 1, BW * kd, BP * Math.min(1, sl / 40), 0.9);
    }
    for (const b of SQ.ark) {
      const age = lt - b.t0, fly = b.dist / BV; if (age < 0 || age > fly + 0.3) continue;
      if (age < fly) { const head = V3(b.p0).addScaledVector(V3(b.dir), BV * age), tail = V3(b.p0).addScaledVector(V3(b.dir), Math.max(0, BV * age - BL)), sl = sLen(tail, head); if (sl >= 12) F.fx.bolts.add(tail, head, [2.2, 3.4, 8], 1, BW, BP * Math.min(1, sl / 40), 0.9); }
      else { const kd = Math.min(1, V3(b.hitP).distanceTo(cam.pos) / 8); vacuumBlast(F.fx, V3(b.hitP), age - fly, al * 0.006 * kd, 13 + Math.floor(b.t0 * 97) % 89, { lobes: 1, sparks: 4, frags: 1, soot: 0.2, flash: 0.15 * kd, life: 0.3 }); }   // r5: no flashbulbs; r8: scaled by distance (40-50 px balls at 3-5 u)
    }
    // ---- O1's two torpedoes: they leave with their launchers' velocity (Hermite from v0), a white-violet strobing core
    // with a short exhaust trail, a small launch puff
    for (const Tp of SQ.torps) {
      if (lt < Tp.tRel || lt >= Tp.tHit) continue;
      const p = V3(SQ.torpAt(Tp, lt)), pb = V3(SQ.torpAt(Tp, Math.max(Tp.tRel, lt - 0.06))), dir = p.clone().sub(pb); const dl = dir.length();
      const tail = dl > 1e-4 ? p.clone().addScaledVector(dir, -0.5 / dl) : pb, st = 0.75 + 0.25 * Math.sin((lt - Tp.tRel) * 2 * Math.PI * 6);
      F.fx.fire.add(p, 0.09, [4 * st, 2.5 * st, 6 * st], 1, 0, 1.1, 400 + Tp.w);
      F.fx.bolts.add(tail, p, [1.6, 1.1, 2.6], 0.8, 0.03, 1.0, 0.95);
      const a0 = lt - Tp.tRel; if (a0 < 0.3) F.fx.fire.add(V3(Tp.r0), 0.15 * (1 + a0 * 3), [1.2 * (1 - a0 / 0.3), 1.1 * (1 - a0 / 0.3), 1.3 * (1 - a0 / 0.3)], 1, 0, 1.0, 420 + Tp.w);
    }
    // ---- the flagships' heavy fire (slugs ~5 u long; culled when their PATH passes near the lens) and their lances
    if (lt > M.fire) for (let k = 0; k < W.NC; k++) {
      const s = W.carrier(k, T, null); if (!s.visible) continue;
      const fw = X.clone().applyQuaternion(s.q);
      for (let n = 0; n < 30; n++) {
        const tf = T0 + M.fire + n * 1.1 + hash(k * 31 + n) * 0.8 + (k % 4) * 0.13; if (tf > T) break;
        const ai = Math.floor(hash(k * 7 + n * 3) * W.NA);
        if (ai === AK && tf > T0 + tHit - 0.2) continue;
        const muz = s.p.clone().addScaledVector(fw, Lc * 0.47), A = AP[ai].p, hp = A.clone().add(V(hash(n * 1.7 + k) - 0.5, (hash(n * 2.3 + k) - 0.5) * 0.5, hash(n * 3.9 + k) - 0.5).multiplyScalar(al * 0.3));
        hp.addScaledVector(muz.clone().sub(hp).normalize(), al * 0.12);
        const e = { tf, hp, fly: muz.distanceTo(hp) / 170 };
        if (T > tf + e.fly + 0.6) continue;
        if (segD(muz, hp, cam.pos) < (name === 'guns' ? 25 : +Q('s12gcull', 60))) continue;   // r5: in guns too (a 220 px beam)
        gunBolt(F, T, e, muz, [1.4, 2.1, 4.5], 0.05, name === 'guns' ? 0.9 : 1.0, +Q('s12gbl', 5), name === 'guns' ? 0.04 : 0.02);
      }
    }
    if (lt > M.fire + 0.8) for (let i = 0; i < W.NA; i++) {
      if (dead(i)) continue;
      const A = AP[i], nose = A.p.clone().addScaledVector(X.clone().applyQuaternion(A.q), al * 0.48);
      for (let n = 0; n < 8; n++) {
        const tf = T0 + M.fire + 0.8 + n * 3.6 + hash(i * 13 + n) * 2.5; if (tf > T) break;
        const kk = Math.floor(hash(i * 5 + n * 11) * W.NC), s = W.carrier(kk, T, null); if (!s.visible) continue;
        const dir = V(hash(i + n * 3) - 0.5, (hash(i * 2 + n) - 0.5) * 0.5, hash(i * 3 + n * 7) - 0.5).normalize().add(F4.clone().multiplyScalar(0.8)).normalize();
        const hp = s.p.clone().addScaledVector(dir, Lc * 0.42), fly = nose.distanceTo(hp) / 130, age = T - tf;
        if (age > fly + 0.7) continue;
        if (age < fly) { const u = age / fly, L = nose.distanceTo(hp), b = Math.min(1, 12 / L), a0 = nose.clone().lerp(hp, Math.max(0, u - b)), a1 = nose.clone().lerp(hp, u); if (segD(a0, a1, cam.pos) > 70) F.fx.bolts.add(a0, a1, [5, 1.6, 0.4], 1, 0.07, 1.6, 0.9); }
        else shieldHit(F.fx, hp, dir.clone().negate(), age - fly, Lc * 0.05, i * 31 + n);
      }
    }
    // ---- ark 2's death, staged (stagedArk): impacts at b1 on the camera-facing flank of its waist -> the breaches vent
    // (non-periodic) -> the spine snaps at b2 -> the halves part (0.8 u/s apart, 0.06 rad/s pitch each)
    const hitW = SQ.torps.map((Tp) => V3(Tp.hitP));
    if (lt >= tHit) {
      const w = F.wreckPool.ark[1];
      w.mesh.visible = true; w.mesh.position.copy(A2.p); w.mesh.quaternion.copy(A2.q); w.mesh.scale.setScalar(al / F.S.ark.len); w.mesh.updateMatrixWorld();
      stagedArk(F, w, lt - tHit, tSnap - tHit, A2, hitW);
    }
    // the dump for tools/flight_check.mjs (?dumpFlight=1): every squad member and every peel sim at 120 Hz, the cameras
    // (10 Hz) with each shot's hero squad for the on-screen size gate
    if (+Q('dumpFlight', 0) && !W._dumped) {
      W._dumped = 1; const out = [], d = 1 / 120;
      const add = (nm, grp, t0, t1, fn, o = {}) => { const S = []; for (let t = t0; t <= t1; t += d) { const k = fn(t); S.push([+t.toFixed(4), ...k.p, ...k.f, ...k.up]); } out.push({ name: nm, group: grp, ...o, S }); };
      for (const s of [...SQ.list, ...SQ.wave]) for (let w = 0; w < 4; w++) add(s.id + '#' + w, s.id, s.side ? s.tL : s.t0, Math.min(D, s.die[w] - 0.01), (t) => SQ.mem(s, w, t), { side: s.side, len: s.side ? sl : fl, ...(s.die[w] < 1e8 ? { die: s.die[w] } : {}) });
      // r8: each wingman's join time (it stays within 0.5 u of its slot from then on): flight_check's bankCoh applies from there
      const tJoin = (g, w) => { let tj = null; for (let t = 8.4; t >= g.tGo[w]; t -= 0.02) { const K = peelAt(g, w, t), S = FL.member(g.mem[0], t, g.slots[w]); if (Math.hypot(K.p[0] - S.p[0], K.p[1] - S.p[1], K.p[2] - S.p[2]) > 0.5) break; tj = t; } return tj ?? 1e9; };
      PEEL.forEach((g, gi) => g.mem.forEach((m, w) => add('peel' + gi + '#' + w, 'peel' + gi, g.tGo[w], 8.4, (t) => peelK(m, t, g, w), { side: 0, len: fl, ...(w > 0 ? { join: +tJoin(g, w).toFixed(2), slotD: [5, 5.5, 6, 6.5, 6.6, 6.8, 7, 7.2, 7.4, 7.6, 7.8, 8, 8.2, 8.4].map((t) => { const K = peelAt(g, w, t), S = FL.member(g.mem[0], t, g.slots[w]); return [t, +Math.hypot(K.p[0] - S.p[0], K.p[1] - S.p[1], K.p[2] - S.p[2]).toFixed(2)]; }) } : {}) })));
      const heroes = { peel: ['peel0', 'peel1'], formed: ['peel0', 'peel1'], pass: ['O1', 'T1'], react: ['T1'], pass2b: ['O2', 'T1'], strafe: ['O1'], death: ['O1', 'T1'] };
      const capOf = { pass2: +Q('s12p2cap', 90), react: +Q('s12rcap', 40) };
      const cams = [];
      for (let t = 0; t < D; t += 0.1) { const nm = sub(t, D, SUB)[0], c = camFor(nm, t).cam;
        let hero = (heroes[nm] || []).flatMap((g) => [0, 1, 2, 3].map((w) => g + '#' + w));
        cams.push({ t: +t.toFixed(2), shot: nm, pos: A3(c.pos), look: A3(c.look), fov: c.fov, hero, cap: capOf[nm] ?? 60 }); }
      // r8 (critic r4 #7): peel / formed guarded (20 px), pass 25 (a static wide with BOTH sides, which the gate now
      // requires), pass2b 30; the snap time for the pixel gate
      fetch('/dump?name=battle', { method: 'POST', body: JSON.stringify({ arena: { Cm: A3(Cm), F4: A3(F4), R4: A3(R4), uT1: SQ.uT1, fM: SQ.fM }, crafts: out, cams, len: fl, g: 3.5, sepMin: 0.6, b2: tSnap,
        heroMin: { peel: 20, formed: 20, pass: +Q('s12pmin', 25), react: 40, pass2: 40, pass2b: 30, strafe: 40, death: 40 } }) });
    }
    F.glowL.commit(F.camera, F.size.h, 1);   // r8: glow sprites fade by their extent at the frame edge
    return { ...LANTERN({ post: { bloom: [0.8, 0.55, 0.82] } }), cam, ...(sunL ? { sunLight: sunL, sunK: +Q('s12rim', 1.5) } : {}) };
  },
  // battle v1 (2026-12-08, user plan): after the lone ark bursts, a beat of silence with only its debris drifting; then
  // their whole line lights up at once (a hull-wide ember glow, no points); FLEET CONTROL r06 "All ships. Weapons free."
  // Both lines open fire (our flagships' heavy bolts, their amber lances breaking on our shields); our fighter blocks
  // peel off (s11-v4 flight physics); strafing runs with rapid small hits; two arks burst apart at once; it ends on false
  // confidence (arks breaking up, our side winning) into moonsmove. Every camera on the -R4 side of the fleet->arks axis
  // (the 180-degree line); the key action in the centre third. The fleet formation is the shot scene's (held). Knobs: s12*
  battle_V1(lt, D, F, M, at, T, H) {
    world(F); H.bare(F); W.burstFlash = +Q('s12bf', 0.15);
    const SUB = [[0, 'wake'], [3.2, 'guns'], [5.6, 'lines'], [8.2, 'peel'], [11.2, 'strafe'], [14.6, 'wide2'], [17.6, 'win']];
    const [name, l2, d2] = sub(lt, D, SUB);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const T0 = W.st('battle'), fl = W.fl, al = W.al, Lc = W.Lc, F4 = W.F04, R4 = F4.clone().cross(UP).normalize(), u2 = l2 / d2;
    const SA = +Q('s12sa', 9), SB = +Q('s12sb', 19), tBA = T0 + M.b1, tBB = T0 + M.b2;
    const AP = W.APB || (W.APB = W.ARK.map((a, i) => W.arkPose(i, T0 + 0.5)));
    const Ap = posC(0, T), Mc = W.carrier(W.MERIDIAN, T, null);
    const tLB = W.mk('shot', 'burst'), LA = W.arkPose(W.LONE, tLB - 1e-3);
    const dead = (i) => i === W.LONE || (i === SA && T >= tBA) || (i === SB && T >= tBB);
    // the wake: all at once, a slight overshoot then a steady ember
    const wk = ss(M.wake, M.wake + 0.45, lt) * (1 + 0.25 * Math.exp(-Math.max(0, lt - M.wake - 0.45) / 0.5));
    F.S.ark.mat.userData.uWake.value = wk * +Q('s12wake', 1.0) * lerp(1, +Q('s12wk2', 0.06), ss(M.peel, M.peel + 2.5, lt));
    // ---- the fighters: four blocks peel off (two of Ardent's, one each of two neighbours), one after another
    // the blocks as they sit (two columns of 4 per side, rows fore -> aft): Ardent's port fore and aft blocks (the camera's
    // side), Ardent's starboard fore block, and a port block of the next ship
    const blocks = [[0, [0, 1, 2, 3, 8, 9, 10, 11]], [0, [16, 17, 18, 19, 24, 25, 26, 27]], [0, [4, 5, 6, 7, 12, 13, 14, 15]], [1, [0, 1, 2, 3, 8, 9, 10, 11]]];
    const peel = W.PEEL || (W.PEEL = (() => {
      const out = new Map();
      blocks.forEach(([k, ids], bi) => {
        for (let j = 0; j < ids.length; j++) {
          const f = W.fighters.find((x) => x.k === k && x.i === ids[j]); if (!f) continue;
          const tGo = T0 + M.peel + bi * 0.55 + (j % 4) * 0.09 + Math.floor(j / 4) * 0.2;
          const P = W.formPose(f, tGo), f0 = P.fwd.clone().setY(0).normalize(), cp = posC(k, tGo);
          let side = f0.clone().cross(UP).normalize(); if (P.p.clone().sub(cp).dot(side) < 0) side.negate();
          const jink = f0.clone().multiplyScalar(Math.cos(0.45)).addScaledVector(side, Math.sin(0.45)).add(V(0, 0.06, 0)).normalize();
          const tgtA = [SA, SB, 14, 4][bi], aim = AP[tgtA].p.clone().add(V((hash(j * 3 + bi) - 0.5) * al, (hash(j * 5 + bi) - 0.5) * al * 0.5, (hash(j * 7 + bi) - 0.5) * al));
          out.set(f.id, flySim('peel' + f.id, P.p, P.fwd, tGo, 14, (x, t, pos) => (x < 0.6 ? jink : aim.clone().sub(pos).normalize()), { vc: 13, tA: 1.0, climb: 5 }));
        }
      });
      return out;
    })());
    // ---- strafing runs: two flights of six already in their attack run when we see them
    const runs = W.RUNS || (W.RUNS = [[SA, M.run1], [SB, M.run2]].map(([ai, tr], g) => Array.from({ length: 6 }, (_, n) => {
      const A = AP[ai].p, start = A.clone().addScaledVector(F4, -(70 + n * 6)).addScaledVector(R4, (n - 2.5) * 5).add(V(0, (n % 2 ? 4 : -2) + n, 0));
      const d0 = A.clone().sub(start).normalize(), away = V(0, 0.75, 0).addScaledVector(F4, 0.55).addScaledVector(R4, (n - 2.5) * 0.12).normalize();
      let passed = false;
      return flySim('run' + g + '_' + n, start, d0, T0 + tr + n * 0.12, 7, (x, t, pos) => {
        if (!passed && pos.distanceTo(A) < al * 0.9) passed = true;
        return passed ? away : A.clone().add(V(0, al * 0.1, 0)).sub(pos).normalize();
      }, { v0: 34, vc: 4, tA: 0.8, climb: 1.5, alat: 60, ommax: 2.0,
        fire: { range: 60, err: 0.12, burst: 3, gap: 0.075, cool: 0.45, tgt: () => ({ i: ai, p: A }) } });
    })));
    // ---- cameras (all on the -R4 side)
    let cam;
    const Mid = Ap.clone().addScaledVector(F4, 325);
    if (name === 'wake') {
      const Mp = Mc.p, camP = Mp.clone().addScaledVector(F4, -1.6 * Lc).addScaledVector(R4, -1.0 * Lc).add(V(0, 0.25 * Lc, 0));
      cam = camS(camP, LA.p.clone().lerp(AP[SA].p, 0.15), lerp(+Q('s12wf0', 26), +Q('s12wf1', 23.5), ease(u2)), 1, 400000);
    } else if (name === 'guns') {
      // close on Ardent's port bow as her guns open up, the bolts streaking away toward their line
      const c = W.carrier(0, T, null), L = (x, y, z) => V(x * Lc, y * Lc, z * Lc).applyQuaternion(c.q).add(c.p);
      cam = camS(L(+Q('s12gx', 0.28) + 0.04 * ease(u2), +Q('s12gy', 0.05), +Q('s12gz', -0.17)), L(0.95, 0.01, 0.04), lerp(44, 41, ease(u2)), 1, 400000);
    } else if (name === 'lines') {
      // a deep diagonal wide: our line in the foreground (right), the bolts crossing to their line glowing in the distance
      const camP = Mid.clone().addScaledVector(R4, -+Q('s12lw', 200)).addScaledVector(F4, -+Q('s12lb', 430)).add(V(0, 55, 0)).addScaledVector(F4, lerp(0, 25, u2));
      cam = camS(camP, Mid.clone().addScaledVector(F4, 40).add(V(0, -25, 0)), +Q('s12lfov', 40), 1, 400000);
    } else if (name === 'peel') {
      // outboard of Ardent's port fore block, a little behind and above it, looking forward and in: the block peels off
      // away from us, banking, toward the line (a slow drift forward)
      const c = W.carrier(0, T, null), L = (x, y, z) => V(x * Lc, y * Lc, z * Lc).applyQuaternion(c.q).add(c.p);
      const camP = L(+Q('s12px', 0.2) + 0.03 * ease(u2), +Q('s12py', -0.035), +Q('s12pz', -0.36));
      cam = camS(camP, L(0.62, -0.06, -0.16), +Q('s12pfov', 46), 0.01, 400000);
    } else if (name === 'strafe') {
      const A = AP[SA].p, camP = A.clone().addScaledVector(F4, -+Q('s12sd', 62)).addScaledVector(R4, -26).add(V(0, 10, 0));
      cam = camS(camP, A.clone().addScaledVector(F4, -6), +Q('s12sfov', 40), 0.05, 400000);
    } else if (name === 'wide2') {
      const A = AP[SB].p, camP = A.clone().addScaledVector(F4, -+Q('s12wd', 210)).addScaledVector(R4, -120).add(V(0, 40, 0));
      cam = camS(camP, A.clone(), lerp(36, 33, ease(u2)), 1, 400000);
    } else {
      const camP = Ap.clone().addScaledVector(F4, 1.0 * Lc).addScaledVector(R4, -0.7 * Lc).add(V(0, 0.22 * Lc, 0));
      cam = camS(camP, AP[SA].p.clone().lerp(AP[SB].p, 0.5), lerp(30, 27, ease(u2)), 1, 400000);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 400, noFighters: true, noShards: true, noShields: true, hideArk: dead,
      fill: { i: +Q('s12fill', 0.45), dir: V(0, 1, 0).addScaledVector(F4, -0.4).normalize() } });
    // ---- every fighter: the formation (held) unless peeling
    for (const f of W.fighters) {
      const sim = peel.get(f.id);
      let fp, thr;
      if (sim && T >= sim.tGo) { fp = sim.pose(T); thr = 0.5 + 0.35 + 0.55 * clamp01(fp.acc / (13 * 1.875)) + 0.12 * clamp01(fp.speed / 12); }
      else { fp = W.formPose(f, T); if (!fp) continue; thr = sim ? 0.5 + 0.35 * ss(sim.tGo - 0.15, sim.tGo + 0.02, T) : fp.thr; }
      F.pools.fighter.add(fp.p, fp.q, fl);
      engineGlow(F.fx, { p: fp.p, fwd: fp.fwd }, fl, thr, undefined, { gain: 0.7, px: 1.0 });
      if (+Q('s12dbg', 0) && f.k === 0 && f.i < 10) F.fx.fire.add(fp.p, 0.5, [8, 0, 8], 1, 0, 6, f.i);
    }
    runs.forEach((g) => g.forEach((sim) => {
      if (T < sim.tGo - 0.01) return;
      const fp = sim.pose(T); F.pools.fighter.add(fp.p, fp.q, fl);
      engineGlow(F.fx, { p: fp.p, fwd: fp.fwd }, fl, 1.2, undefined, { gain: 0.7, px: 1.0 });
      for (const e of sim.ev) {
        if (T < e.tf - 0.01 || T > e.tf + e.fly + 0.5) continue;
        if (dead(e.i) && T > (e.i === SA ? tBA : tBB) + 0.3) continue;
        const m = sim.pose(e.tf); gunBolt(F, T, e, m.p.clone().addScaledVector(m.fwd, fl * 0.5), [2.5, 4, 9], 0.06, 2.0, 3.0, 0.02);
      }
    }));
    // ---- the flagships' heavy fire at the arks
    if (lt > M.fire) for (let k = 0; k < W.NC; k++) {
      const s = W.carrier(k, T, null); if (!s.visible) continue;
      const fw = X.clone().applyQuaternion(s.q);
      for (let n = 0; n < 40; n++) {
        const tf = T0 + M.fire + n * +Q('s12fg', 1.1) + hash(k * 31 + n) * 0.8 + (k % 4) * 0.13; if (tf > T) break;
        let ai = Math.floor(hash(k * 7 + n * 3) * W.NA); if (ai === W.LONE) ai = (ai + 1) % W.NA;
        if (dead(ai) && tf > (ai === SA ? tBA : ai === SB ? tBB : 0) - 0.2) continue;
        const muz = s.p.clone().addScaledVector(fw, Lc * 0.47).add(V(0, (hash(k + n) - 0.5) * 0.04 * Lc, 0));
        const A = AP[ai].p, hp = A.clone().add(V(hash(n * 1.7 + k) - 0.5, (hash(n * 2.3 + k) - 0.5) * 0.5, hash(n * 3.9 + k) - 0.5).multiplyScalar(al * 0.3));
        hp.addScaledVector(muz.clone().sub(hp).normalize(), al * 0.12);
        const e = { tf, hp, fly: muz.distanceTo(hp) / +Q('s12bv', 170) };
        if (T > tf + e.fly + 0.6) continue;
        gunBolt(F, T, e, muz, [2.2, 3.3, 7], 0.08, 1.8, 14, +Q('s12hk', 0.06));
      }
    }
    // ---- their lances, breaking on our shields (harmless: we are winning)
    if (lt > M.fire + 0.8) for (let i = 0; i < W.NA; i++) {
      if (dead(i)) continue;
      const A = AP[i], nose = A.p.clone().addScaledVector(X.clone().applyQuaternion(A.q), al * 0.48);
      for (let n = 0; n < 16; n++) {
        const tf = T0 + M.fire + 0.8 + n * +Q('s12ag', 3.6) + hash(i * 13 + n) * 2.5; if (tf > T) break;
        const kk = Math.floor(hash(i * 5 + n * 11) * W.NC), s = W.carrier(kk, T, null); if (!s.visible) continue;
        const dir = V(hash(i + n * 3) - 0.5, (hash(i * 2 + n) - 0.5) * 0.5, hash(i * 3 + n * 7) - 0.5).normalize().add(F4.clone().multiplyScalar(0.8)).normalize();
        const hp = s.p.clone().addScaledVector(dir, Lc * 0.42);
        const fly = nose.distanceTo(hp) / 130, age = T - tf;
        if (age > fly + 0.7) continue;
        if (age < fly) { const u = age / fly, L = nose.distanceTo(hp), b = Math.min(1, 30 / L), mpL = nose.clone().lerp(hp, Math.max(0, u - b / 2)); if (mpL.distanceTo(cam.pos) > +Q('s12lnear', 40)) F.fx.bolts.add(nose.clone().lerp(hp, Math.max(0, u - b)), nose.clone().lerp(hp, u), [5, 1.6, 0.4], 1, 0.1, 1.6, 0.9); }
        else shieldHit(F.fx, hp, dir.clone().negate(), age - fly, Lc * 0.05, i * 31 + n);
      }
    }
    // ---- two scripted rapid volleys right before each burst (a couple of quick bursts across the hull)
    [[SA, tBA], [SB, tBB]].forEach(([ai, tb]) => {
      const A = AP[ai];
      [[-0.17, [0.1, 0.05, 0.06]], [-0.09, [-0.08, -0.06, -0.04]]].forEach(([dtq, o], q) => {
        const tq = tb + dtq; if (T < tq || T > tb + 0.8) return;
        vacuumBlast(F.fx, V(o[0] * al, o[1] * al, o[2] * al).applyQuaternion(A.q).add(A.p), T - tq, al * 0.12, 77 + q * 11 + ai, { lobes: 3, sparks: 50, frags: 8, soot: 0.5, flash: 1.1, life: 0.6 });
      });
    });
    // ---- the bursts: the lone ark's debris still drifting; SA and SB burst apart all at once
    { const w = F.wreckPool.ark[0]; w.mesh.visible = true; w.mesh.position.copy(LA.p); w.mesh.quaternion.copy(LA.q); w.mesh.scale.setScalar(al / F.S.ark.len); w.mesh.updateMatrixWorld(); burstAll(F, w, T - tLB, LA); }
    [[SA, tBA, 1], [SB, tBB, 2]].forEach(([ai, tb, wi]) => {
      if (T < tb) return;
      const w = F.wreckPool.ark[wi], A = AP[ai];
      w.mesh.visible = true; w.mesh.position.copy(A.p); w.mesh.quaternion.copy(A.q); w.mesh.scale.setScalar(al / F.S.ark.len); w.mesh.updateMatrixWorld();
      burstAll(F, w, T - tb, A);
    });
    if (+Q('s12log', 0) === 2) { const c = W.carrier(0, T, null), qi = c.q.clone().invert(); fetch('/log', { method: 'POST', body: JSON.stringify(W.fighters.filter((f) => f.k < 2).map((f) => { const fp = W.formPose(f, T0 + 1); return [f.k, f.i, ...fp.p.clone().sub(W.carrier(f.k, T, null).p).applyQuaternion(qi).toArray().map((v) => +(v / W.Lc).toFixed(3))]; })) }); }
    if (+Q('s12log', 0) === 1) { const f0 = W.fighters[0], fp = W.formPose(f0, T); fetch('/log', { method: 'POST', body: JSON.stringify({ lt, name, cam: cam.pos, fp: fp && fp.p, A: Ap, npeel: peel.size, g0: [...peel.values()][0].tGo, p0: [...peel.values()][0].pose(T).p }) }); }
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.8, 0.55, 0.82] } }), cam };
  },
  // 2:25 the battle: close, fast, readable. Arks light up, Shards pour out, squadrons tear past the lens
  battle_V0(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'light'], [2.6, 'chase'], [5.6, 'strafe'], [8.4, 'shardsdie'], [10.8, 'wide'], [13.6, 'cal'], [16.2, 'pass']]);
    H.fourMoons(F, 30000, 340, 0, 0, 1, T);
    const C = fPose(W.CALLUM, T), A = posC(0, T);
    let cam;
    if (name === 'light') { const a = W.arkPose(9, T); cam = mvc(l2 / d2, [a.p.clone().add(V(-40, 8, 24)), a.p.clone(), 34, 0.2], [a.p.clone().add(V(-36, 7, 20)), a.p.clone(), 32, 0.2]); }
    else if (name === 'chase') {      // behind a Magpie fighter, the Shard it chases ahead
      const f = W.fighters[5], me = W.fighterPose(f, T) || C;
      const cp = me.p.clone().addScaledVector(me.fwd, -1.3).add(V(0, 0.35, 0));
      cam = camS(cp, me.p.clone().addScaledVector(me.fwd, 4), 52, 0.01, 200000);
    } else if (name === 'strafe') {   // a strafing run along a flagship's flank; fighters scream past the lens
      const K = posC(1, T);
      const cp = K.clone().add(V(lerp(14, -10, l2 / d2), 3.5, 6.5));
      cam = camS(cp, cp.clone().add(V(-8, -1.2, -5)), 54, 0.02, 200000);
      for (let i = 0; i < 6; i++) {         // the strafing flight: six Beetles along the hull, guns hammering ahead
        const tt = l2 - i * 0.22, p = K.clone().add(V(lerp(30, -40, tt / 3.2), 3.0 + (i % 3) * 0.6, 4.6 + (i % 2) * 1.1));
        const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
        F.pools.fighter.add(p, q, W.fl); engineGlow(F.fx, { p, fwd: X.clone().negate() }, W.fl, 1.5);
        if (Math.floor(tt * 8 + i) % 3 === 0) F.fx.bolts.add(p.clone().add(V(-0.4, 0, 0)), p.clone().add(V(-3.4, 0, 0)), [2, 3.5, 8], 1, 0.03, 1.6, 0.9);
      }
    } else if (name === 'shardsdie') {
      const s = W.shards[3], sp = W.shardPose(s, Math.min(T, s.die - 0.01)) || { p: A.clone(), fwd: X };
      cam = camS(sp.p.clone().add(V(-3.2, 1.2, 3.8)), sp.p.clone(), 44, 0.02, 200000);
    } else if (name === 'wide') {
      const K = posC(2, T);
      cam = mvc(l2 / d2, [K.clone().add(V(-30, 14, 34)), K.clone().add(V(90, -4, -30)), 46, 0.2], [K.clone().add(V(-26, 13, 30)), K.clone().add(V(90, -4, -34)), 44, 0.2]);
    } else if (name === 'cal') {
      const cp = C.p.clone().addScaledVector(C.fwd, -1.2).add(V(0, 0.4, 0));
      cam = camS(cp, C.p.clone().addScaledVector(C.fwd, 5), 50, 0.01, 200000);
    } else {
      // a fighter is hit right past the lens
      const tB = W.tB, f = W.fighters.find((x) => x.die > tB + 16.8 && x.die < tB + 17.6 && x.k < 3) || W.fighters[5], lp = W.fighterPose(f, Math.min(T, f.die - 0.02)) || C;
      cam = camS(lp.p.clone().add(V(-2.5, 0.6, 2.6)), lp.p.clone(), 48, 0.01, 200000);
    }
    drawWorld(F, W, T, { cam: cam.pos, near: 90, battle: true });
    arkLights(F, T, 1.2);
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.82, 0.55, 0.8] } }), cam: shake(cam, 0.012, lt) };
  },
  // 2:44 behind the battle the four moons are moving, slowly, wrong
  moonsmove(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const u = lt / D, A = posC(0, T);
    H.fourMoons(F, 30000, 340, 0.15 * ss(3, D, lt), 0, 1, T + lt * 2, 0.1 * ease(u));
    const camP = A.clone().add(V(-40, 14, 24));
    const cam = camS(camP, camP.clone().addScaledVector(GD, 100).add(V(0, 4, 0)), lerp(30, 22, ease(u)), 0.5, 200000);
    drawWorld(F, W, T, { cam: camP, near: 70, battle: true });
    arkLights(F, T, 1.0);
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // 2:51 close on a moon's surface: the seam runs to the horizon, rock slumps, machined hull beneath (v4 set)
  crack(lt, D, F, M, at, T, H) { return H.crack(lt, D, F); },
  // 2:57 the transformation: the crust cracks and slides along its seams into the drum's ring; the hangar doors open and
  // the first Shard waves stream out (tmoon.js, sequence time = 0.3 + 1.15 x shot time)
  transform(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const u = lt / D, k = clamp01(0.06 + lt / (D - 1.2));
    const TM = F.tmoon; TM.G.visible = true;
    const c = GD.clone().multiplyScalar(7000).add(V(0, 700, 0));
    TM.G.position.copy(c);
    // the other three wake too (seams burning; then the bare great arks)
    const R = 330;
    [[-1, 0.12], [1.15, -0.1], [2.1, 0.08]].forEach(([s, y], i) => {
      const p = GD.clone().multiplyScalar(26000).addScaledVector(V(-GD.z, 0, GD.x), s * 3200).add(V(0, y * 3000, 0));
      if (k < 0.75) H.moonArk(F, i + 1, p, R, 0.6 + 1.5 * k, i * 0.3, { t: T });
      else { const b = F.bigs[i]; b.visible = true; b.position.copy(p); b.scale.setScalar(2 * R / F.S.bigark.len); b.rotation.set(0.2, 1.1 + i, 0.1); }
    });
    const A = posC(0, T);
    const camP = A.clone().add(V(-30, 22, 30)).addScaledVector(GD, -20);
    const sec = 0.3 + lt * 1.15, quat = TM.quatFor(camP.clone().sub(c).normalize(), 0.3);
    F.tmQuat = quat; F.tmEnd = 0.3 + D * 1.15; F.tmCam = camP.clone();
    TM.update(sec, F.fx, { quat, camPos: camP });
    TM.bayLight.intensity = 0;
    TM.launch(sec, F, { len: W.sl, camPos: camP });
    const look = c.clone().add(V(0, -300 * u, 0));
    drawWorld(F, W, T, { cam: camP, near: 60, battle: true });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.6, 0.45, 0.9] } }), cam: camS(camP, look, lerp(17, 21, ease(u)), 0.5, 300000) };
  },
  // the launch, close (cheated scale: one bay, Shards drawn large so a few fill the frame), climbing past the open door
  launch(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const TM = F.tmoon; TM.G.visible = true;
    const c = GD.clone().multiplyScalar(7000).add(V(0, 700, 0));
    TM.G.position.copy(c);
    const camF = F.tmCam || posC(0, T).add(V(-30, 22, 30));
    const cd = camF.clone().sub(c).normalize(), quat = F.tmQuat || TM.quatFor(cd, 0.3);
    const sec = (F.tmEnd || 14.1) + lt;
    TM.update(sec, null, { quat });
    const bi = TM.upBay(cd), b = TM.bays[bi], C = TM.world(b.cen), n = TM.dirW(b.n), tv = TM.dirW(b.t), Aw = TM.dirW(V(1, 0, 0));
    const camP = C.clone().addScaledVector(tv, -300).addScaledVector(n, 150 + 8 * lt).addScaledVector(Aw, -170 + 6 * lt);
    const tg = C.clone().addScaledVector(n, 110 + 5 * lt).addScaledVector(Aw, 10 + 22 * lt).addScaledVector(tv, 20);
    TM.update(sec, F.fx, { quat, camPos: camP });
    TM.launchClose(sec, F, { bay: bi, len: W.sl, K: 120, t0: sec - lt - 0.4, light: 7e4 });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.6, 0.45, 0.9] } }), cam: camS(camP, tg, 40, 0.5, 300000) };
  },
  // 3:09 we lose: flagships die one at a time (chain blasts, the break, burning halves); fighters cut down
  beaten(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const [name, l2, d2] = sub(lt, D, [[0, 'first'], [5.4, 'halcyon'], [10.6, 'swarm'], [13.6, 'pree'], [17.4, 'calc'], [19.4, 'wide']]);
    const A = posC(0, T);
    // the great arks loom behind everything now
    [[-0.7, 0.1], [0.5, -0.06], [1.3, 0.12], [-1.6, -0.1]].forEach(([s, y], i) => { const b = F.bigs[i]; b.visible = true; b.position.copy(GD.clone().multiplyScalar(9000).addScaledVector(V(-GD.z, 0, GD.x), s * 2600).add(V(0, y * 2500, 0))); b.scale.setScalar(700 / F.S.bigark.len); b.rotation.set(0.15, 2.6 + i * 0.4, 0.08); });
    let cam;
    const D0 = W.deaths[0], D1 = W.deaths[1];
    if (name === 'first') { const K = W.C[D0.k].p; cam = mvc(l2 / d2, [K.clone().add(V(-46, 16, 70)), K.clone().add(V(0, -2, 0)), 40, 0.3], [K.clone().add(V(-40, 14, 62)), K.clone().add(V(0, -3, 0)), 40, 0.3]); }
    else if (name === 'halcyon') { const K = W.C[D1.k].p; cam = mvc(l2 / d2, [K.clone().add(V(28, 10, 58)), K.clone().add(V(-2, -1, 0)), 42, 0.3], [K.clone().add(V(22, 9, 50)), K.clone().add(V(-2, -2, 0)), 42, 0.3]); }
    else if (name === 'swarm') { const K = posC(W.MERIDIAN, T); cam = mvc(l2 / d2, [K.clone().add(V(30, 4, 18)), K.clone().add(V(70, 0, -10)), 50, 0.05], [K.clone().add(V(34, 4, 16)), K.clone().add(V(70, 0, -10)), 50, 0.05]); }
    else if (name === 'pree') { const f = W.fighters[W.PREE], P = W.fighterPose(f, Math.min(T, f.die - 0.02)) || fPose(W.CALLUM, T); cam = camS(P.p.clone().add(V(-2.2, 0.7, 2.4)), P.p.clone(), 46, 0.01, 200000); }
    else if (name === 'calc') { const C = fPose(W.CALLUM, T); cam = camS(C.p.clone().addScaledVector(C.fwd, 1.0).add(V(0, 0.2, 0.6)), C.p.clone(), 34, 0.01, 200000); }
    else cam = mvc(l2 / d2, [A.clone().add(V(-60, 20, 60)), A.clone().add(V(200, 30, -100)), 40, 0.3], [A.clone().add(V(-66, 22, 66)), A.clone().add(V(200, 40, -100)), 42, 0.3]);
    drawWorld(F, W, T, { cam: cam.pos, near: 110, battle: true });
    arkLights(F, T, 1.4);
    // the arks' heavy lances into our flagships
    W.deaths.forEach((d, n) => {
      const K = W.C[d.k].p;
      for (let j = 0; j < 4; j++) {
        const tj = d.t - 1.8 + j * 0.45, age = T - tj;   // after the shield is down (tDown = d.t - 2) if (age < 0 || age > 0.9) continue;
        const a = W.arkPose((d.k * 3 + j * 7) % W.NA, tj).p, hp = K.clone().add(V((hash(j + n) - 0.5) * 20, (hash(j * 3 + n) - 0.3) * 2, (hash(j * 5 + n) - 0.5) * 3));
        if (age < 0.35) F.fx.bolts.add(a.clone().lerp(hp, Math.max(0, age / 0.35 - 0.3)), a.clone().lerp(hp, age / 0.35), [8, 3, 0.8], 1, 0.35, 3, 0.4);
        else hullHit(F.fx, hp, age - 0.35, 2.2, n * 10 + j);
      }
    });
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN({ post: { bloom: [0.82, 0.55, 0.8] } }), cam: shake(cam, 0.02, lt) };
  },
  // 3:32 Ardent turns for home; Meridian holds the line behind her
  escape(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const s = W.carrier(0, T, null);
    const [name, l2, d2] = sub(lt, D, [[0, 'turn'], [6.2, 'meridian']]);
    let cam;
    if (name === 'turn') cam = mvc(l2 / d2, [s.p.clone().add(V(-14, 12, 56)), s.p.clone(), 44, 0.3], [s.p.clone().add(V(-22, 10, 50)), s.p.clone(), 42, 0.3]);
    else { const M1 = posC(W.MERIDIAN, T); cam = mvc(l2 / d2, [M1.clone().add(V(-30, 6, 26)), M1.clone().add(V(40, 0, 0)), 40, 0.3], [M1.clone().add(V(-28, 6, 22)), M1.clone().add(V(40, 0, 0)), 40, 0.3]); }
    drawWorld(F, W, T, { cam: cam.pos, near: 90, battle: true });
    arkLights(F, T, 1.4);
    F.glowL.commit(F.camera, F.size.h);
    return { ...LANTERN(), cam };
  },
  // 3:43 side-on follow: everything slows and stretches, then the blast-off; we ride alongside in the streaks
  warp(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const Hm = W.homeAt(), s = W.carrier(0, T, F.fx);
    const side = V(0, 1, 0).cross(Hm.dir).normalize();
    const jumped = lt > M.jump;
    const along = jumped ? (s.dist ?? 1e5) : 0;
    const camP = Hm.p.clone().addScaledVector(side, -70).add(V(0, 9, 0)).addScaledVector(Hm.dir, jumped ? along * 0.985 - 8 : lerp(-6, 2, ease(lt / M.jump)));
    const look = camP.clone().addScaledVector(side, 70).addScaledVector(Hm.dir, 2).add(V(0, -9, 0));
    drawWorld(F, W, Math.min(T, W.st('warp') + M.jump - 0.01), { cam: camP, near: 40, hideCarrier: (k) => k === 0 });
    if (s.visible) F.pools.carrier.add(s.p, s.q, W.Lc, s.stretch);
    if (jumped) starStreaks(F.fx, camP, Hm.dir, 300 + (lt - M.jump) * 2600, lt, 5, 320, 80, 900);
    const white = ss(D - 1.4, D - 0.1, lt);
    F.glowL.commit(F.camera, F.size.h);
    // slow-mo: the picture holds its breath (bloom grows) before the jump
    const ch = ss(M.charge, M.jump, lt);
    return { ...LANTERN({ post: { bloom: [0.7 + 0.5 * ch + 1.2 * white, 0.6, 0.85 - 0.6 * white] } }), cam: camS(camP, look, lerp(42, 38, ch), 0.5, 300000), wash: white };
  },
  // 3:52 Earth orbit: Ardent drops out of the line of light; six years have passed at home, a few weeks aboard
  home(lt, D, F, M, at, T, H) {
    world(F); H.bare(F);
    const st = H.earth(lt, D, F);
    // Ardent in the lantern group, drawn over the Earth background with the same camera direction
    const stop = V(0, 0, 0), dir = V(1, -0.05, 0.25).normalize();
    const w = warpIn(F.fx, lt, 1.6, stop, dir, W.Lc, 91);
    const q = new THREE.Quaternion().setFromUnitVectors(X, dir);
    if (w.visible) F.pools.carrier.add(w.p, q, W.Lc, w.stretch);
    const camP = V(-64 + lt * 0.5, 6, -4), look = V(40, -9, -6);
    return { ...st, alsoLantern: true, cam: camS(camP, look, 44, 0.5, 300000), ov: { stamp: STAMP('02 MAY 2173', 'EARTH ORBIT  ·  ARDENT SHIP DAY 61', on(lt, 2.6, D)) } };
  },
  // 4:05 SolNet: the far-side telescope feed of the Lantern; points flare and streak away
  news(lt, D, F, M, at, T, H) {
    const n = 16 * ease(clamp01((lt - 1.2) / (D * 0.45)));
    const z = 1 + 0.2 * ease(clamp01((lt - at('c24') + 1.6) / 2.5));
    const tv = 1 - ss(at('c24') - 0.6, at('c24') - 0.1, lt);
    return {
      set: 'none', cam: camS(V(0, 0, 0), V(1, 0, 0)), post: POST({ grain: 0.06 }),
      ov: {
        scope: { a: ss(0, 0.3, lt), n, max: 16, zoom: z, lines: ['FAR SIDE ARRAY  ·  NIR 2', 'TARGET  THE LANTERN', '09 JUN 2173  04:12 UTC'], rlines: [`NEW SOURCES  ${Math.round(n)}`, lt > at('n04') ? 'RADIAL VELOCITY  0.97 c' : '', lt > at('n02') ? 'DRIVE SIGNATURE  MATCH: EXPEDITION' : ''] },
        news5: { a: tv * ss(0.2, 0.6, lt), headline: lt < at('n04') ? 'NEW LIGHT FROM THE LANTERN' : lt < at('n02') ? 'OBJECTS LEAVING LANTERN AT NEAR LIGHT SPEED' : 'DRIVE SIGNATURE MATCHES EXPEDITION SHIPS', t: lt },
      },
    };
  },
  title(lt, D) {
    const a = ss(0.9, 1.05, lt) * (1 - ss(D - 2.0, D - 0.3, lt));
    return { set: 'none', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { card: { a, text: 'COMMAND ROOM', size: 96, spacing: 26, black: true } } };
  },
};
