// flight.js : dependency-free flight kinematics for squadrons (emerge r5 / battle r3, 2026-12-09, critic round 1).
// Pure functions on plain [x, y, z] arrays so the same code runs in the film and in node (tools/flight_check.mjs).
//
// Two ways to make a leader track (both give one sample table, 240 Hz):
//   kinTrack: SHAPE separated from TIMING. A C2 cubic B-spline (the shape, re-parametrised by arc length) and one
//             accel - cruise - decel speed curve (quintic blends: continuous acceleration, zero at both ends). Heading
//             = the curve tangent, so the nose always points along the motion.
//   simTrack: a flight-sim leader. Pure pursuit of a smoothed route with a turn-rate cap (omMax), the commanded turn
//             rate low-passed (tauOm: continuous lateral acceleration), speed from a quintic-blended schedule.
// Bank for both: atan(v * omega / g) toward the turn (g ~ 3.5 u/s^2 in film units), capped, then a critically damped
// roll with a roll-rate cap. Wingmen fly the leader's own track a slot depth behind (by arc length: trail-following,
// they turn where the leader turned) with the slot's up / right offset in the leader's banked frame at that point.
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
export const s5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
const UPV = [0, 1, 0];
// rotate v about unit axis k by angle a (Rodrigues)
export const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), kv = cross(k, v), kd = dot(k, v) * (1 - c); return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd]; };
// level frame of a heading: right = fwd x up (three.js: forward x up = right), up0 = right x fwd
export const levelFrame = (f) => { let r = cross(f, UPV); if (len(r) < 1e-6) r = [0, 0, 1]; r = norm(r); return { r, u: cross(r, f) }; };

// ---- shape: clamped uniform cubic B-spline (C2), sampled densely, arc-length table
export function bspline(C, N = 4000, deg = 3) {
  let ev, ev1, ev2;
  if (deg === 3) {
    const P = [C[0], C[0], ...C, C[C.length - 1], C[C.length - 1]], ns = P.length - 3;
    const seg = (u) => { const x = Math.min(ns - 1e-9, Math.max(0, u * ns)), i = Math.floor(x); return [i, x - i]; };
    const comb = (i, w) => [0, 1, 2].map((k) => P[i][k] * w[0] + P[i + 1][k] * w[1] + P[i + 2][k] * w[2] + P[i + 3][k] * w[3]);
    ev = (u) => { const [i, t] = seg(u), t2 = t * t, t3 = t2 * t; return comb(i, [(1 - t) ** 3 / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]); };
    // analytic derivatives in u (critic r2: polyline finite differences put noise into the heading and the bank, which a
    // wingman's lateral offset turns into jerk spikes)
    ev1 = (u) => { const [i, t] = seg(u); return mul(comb(i, [-((1 - t) ** 2) / 2, (3 * t * t - 4 * t) / 2, (-3 * t * t + 2 * t + 1) / 2, t * t / 2]), ns); };
    ev2 = (u) => { const [i, t] = seg(u); return mul(comb(i, [1 - t, 3 * t - 2, -3 * t + 1, t]), ns * ns); };
  } else {
    // a uniform B-spline of any degree (de Boor), ends clamped by repeating the end points: deg 5 is C4, so the
    // curvature's rate of change is continuous too (a wingman offset sideways feels the leader's d(kappa)/ds as an
    // acceleration: with a cubic it steps at every knot)
    const d = deg, Q = [...Array(d - 1).fill(C[0]), ...C, ...Array(d - 1).fill(C[C.length - 1])], m = Q.length - 1;
    ev = (u) => { const x = Math.min(m + 1 - 1e-9, Math.max(d, d + u * (m + 1 - d))), k = Math.min(m, Math.floor(x));
      const D = []; for (let j = 0; j <= d; j++) D.push(Q[j + k - d].slice());
      for (let r = 1; r <= d; r++) for (let j = d; j >= r; j--) { const al = (x - (j + k - d)) / (d + 1 - r); D[j] = lerp3(D[j - 1], D[j], al); }
      return D[d]; };
    const h1 = 2e-5, h2 = 4e-4;
    ev1 = (u) => mul(sub(ev(Math.min(1, u + h1)), ev(Math.max(0, u - h1))), 1 / (Math.min(1, u + h1) - Math.max(0, u - h1)));
    ev2 = (u) => { const a = Math.max(h2, Math.min(1 - h2, u)); return mul(add(sub(ev(a + h2), mul(ev(a), 2)), ev(a - h2)), 1 / (h2 * h2)); };
  }
  const pts = [], S = [0];
  for (let i = 0; i <= N; i++) { pts.push(ev(i / N)); if (i) S.push(S[i - 1] + len(sub(pts[i], pts[i - 1]))); }
  const L = S[N];
  const uOf = (s) => { let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return (lo + (s - S[lo]) / Math.max(1e-12, S[hi] - S[lo])) / N; };
  const f0 = norm(sub(C[1], C[0])), f1 = norm(sub(C[C.length - 1], C[C.length - 2]));   // (the clamped ends have zero du-speed)
  const at = (s) => {
    if (s <= 0) return madd(pts[0], f0, s);
    if (s >= L) return madd(pts[N], f1, s - L);
    return ev(uOf(s));
  };
  const tan = (s) => { if (s <= 0) return f0; if (s >= L) return f1; const d = ev1(uOf(s)); return len(d) < 1e-6 ? (s < L / 2 ? f0 : f1) : norm(d); };
  const curv = (s) => { if (s <= 0 || s >= L) return [0, 0, 0]; const u = uOf(s), d1 = ev1(u), d2 = ev2(u), l2 = dot(d1, d1); if (l2 < 1e-4) return [0, 0, 0]; const T = mul(d1, 1 / Math.sqrt(l2));
    return mul(sub(d2, mul(T, dot(d2, T))), 1 / l2); };   // d2p/ds2 (normal * kappa)
  return { L, at, tan, curv };
}

// ---- speed: piecewise quintic blends between keys [[t, v], ...] (constant before the first / after the last)
export function speedOf(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    // r8 (critic r4 #3): a key with a 3rd element 'early' starts a ONE-ramp segment R(u) = 1 - (1-u)^3 (1+3u): R' = 12u(1-u)^2,
    // the push builds from zero (finite jerk), peaks a third in and fades onto the next key (no zero-accel plateau inside)
    for (let i = 0; i < keys.length - 1; i++) { const [t0, v0, sh] = keys[i], [t1, v1] = keys[i + 1]; if (t <= t1) { const u = (t - t0) / (t1 - t0); return v0 + (v1 - v0) * (sh === 'early' ? 1 - (1 - u) ** 3 * (1 + 3 * u) : sh === 'snap' ? 1 - (1 - u) ** 5 * (1 + 5 * u) : sh === 'snap4' ? 1 - (1 - u) ** 4 * (1 + 4 * u) : s5(u)); } }   // r9 (critic r5 #4): 'snap' R' = 30u(1-u)^4, peak accel at u 0.2 (a drive lights near-full at once)
    return keys[keys.length - 1][1];
  };
}

// ---- bank / roll: from the lateral acceleration (toward the turn), critically damped, roll-rate capped
function bankPass(tab, o) {
  const g = o.g ?? 3.5, cap = o.bankCap ?? 0.6, wn = 2 / (o.tauBank ?? 0.3), rcap = o.rollCap ?? 3.2, dt = tab.dt;
  // r7 (critic r3: the roll trailed the turn by ~tau): the damped filter is fed the lateral acceleration tau AHEAD
  // (the table is complete before this pass), so the roll arrives with the turn: roll in, then the nose comes round
  const lead = Math.round((o.bankLead ?? (o.tauBank ?? 0.3)) / dt);
  let b = 0, bv = 0;
  for (let k = 0; k < tab.n; k++) {
    const kk = Math.min(tab.n - 1, k + lead), f = tab.f[kk], { r } = levelFrame(f), aL = tab.aLat[kk];
    const bT = cap * Math.tanh(Math.atan2(dot(aL, r), g) / cap);   // soft cap (a hard clamp kinks the roll: wingmen feel it as a jolt)
    if (k === 0) { b = o.bank0 ?? bT * 0; bv = 0; }
    const acc = (bT - b) * wn * wn - 2 * wn * bv; bv += acc * dt; bv = rcap * Math.tanh(bv / rcap); b += bv * dt;
    tab.bank[k] = b;
  }
}
// along-track acceleration dv/dt (r7: the thrusters follow it, critic r3 #5)
function accPass(tab) { const n = tab.n, a = new Float64Array(n); for (let k = 0; k < n; k++) a[k] = (tab.v[Math.min(n - 1, k + 1)] - tab.v[Math.max(0, k - 1)]) / ((Math.min(n - 1, k + 1) - Math.max(0, k - 1)) * tab.dt || 1); tab.a = a; }
function newTab(t0, t1, dt) { const n = Math.max(2, Math.ceil((t1 - t0) / dt) + 1); return { t0, dt, n, p: new Array(n), f: new Array(n), v: new Float64Array(n), s: new Float64Array(n), aLat: new Array(n), bank: new Float64Array(n) }; }

// kinTrack: o = { t0, curve (bspline), T (flight time), ta, td, pre(t) -> { p, f } for t < t0 (optional, e.g. a rack drop),
//   tPre (start of the table), tEnd (end of the table; the craft holds at the curve's end), g, bankCap, tauBank, rollCap }
export function kinTrack(o) {
  const dt = o.dt ?? 1 / 240, C = o.curve, L = C.L, T = o.T, ta = o.ta, td = o.td, tPre = o.tPre ?? o.t0, tEnd = o.tEnd ?? o.t0 + T;
  let Vc = L / (T - (ta + td) / 2);
  let vAt = (x) => (x <= 0 || x >= T ? 0 : x < ta ? Vc * s5(x / ta) : x > T - td ? Vc * (1 - s5((x - (T - td)) / td)) : Vc);
  // o.vKeys(Vc) -> speed keys [[x, v]...] with the cruise speed as a parameter (critic r2: a slow line-up phase): the
  // distance is linear in Vc, so solve for the Vc that ends exactly on L
  if (o.vKeys) {
    const dist = (vc) => { const f = speedOf(o.vKeys(vc)), n = 2000; let s = 0; for (let i = 0; i < n; i++) { const a = T * i / n, b = T * (i + 1) / n; s += (f(a) + 4 * f((a + b) / 2) + f(b)) * (b - a) / 6; } return s; };
    const d0 = dist(0), d1 = dist(1); Vc = (L - d0) / (d1 - d0);
    const f = speedOf(o.vKeys(Vc)); vAt = (x) => (x <= 0 || x >= T ? 0 : f(x));
  }
  const tab = newTab(tPre, tEnd, dt);
  // distance along the curve: integrate v (Simpson per step) and scale so it ends exactly on L
  const n = tab.n, sArr = new Float64Array(n);
  let s = 0;
  for (let k = 0; k < n; k++) {
    const t = tPre + k * dt, x = t - o.t0;
    if (k) { const xa = x - dt; s += (vAt(xa) + 4 * vAt(xa + dt / 2) + vAt(x)) * dt / 6; }
    sArr[k] = x <= 0 ? 0 : s;
  }
  for (let k = 0; k < n; k++) {
    const t = tPre + k * dt, x = t - o.t0;
    if (x < 0 && o.pre) { const P = o.pre(t); tab.p[k] = P.p; tab.f[k] = P.f; tab.v[k] = 0; tab.s[k] = 0; tab.aLat[k] = [0, 0, 0]; continue; }
    const sk = Math.min(L, sArr[k]), v = vAt(x);
    tab.p[k] = C.at(sk); tab.f[k] = C.tan(sk); tab.v[k] = v; tab.s[k] = sk; tab.aLat[k] = mul(C.curv(sk), v * v);
  }
  tab.Vc = Vc; tab.L = L; accPass(tab); bankPass(tab, o); return tab;
}

// simTrack: o = { t0, t1, p0, f0, route: [[x,y,z]...] (the start is prepended), speed: [[t, v]...], omMax, kSteer, tauOm,
//   look(v) -> lookahead distance, g, bankCap, tauBank, rollCap }
export function simTrack(o) {
  const dt = o.dt ?? 1 / 240, tab = newTab(o.t0, o.t1, dt), vOf = speedOf(o.speed);
  const ref = bspline([o.p0, ...o.route]);
  const omMax = o.omMax ?? 1.2, kS = o.kSteer ?? 2.2, tau = o.tauOm ?? 0.3, look = o.look || ((v) => Math.max(3, v * 0.9));
  let p = o.p0.slice(), f = norm(o.f0), om = [0, 0, 0], sRef = 0, s = 0;
  for (let k = 0; k < tab.n; k++) {
    const t = o.t0 + k * dt, v = vOf(t);
    // progress on the reference: local search forward
    let best = sRef, bd = Infinity; for (let j = 0; j <= 40; j++) { const sj = sRef + j * 0.05; const d = len(sub(ref.at(sj), p)); if (d < bd) { bd = d; best = sj; } }
    sRef = best;
    const tgt = ref.at(sRef + look(v)), d = norm(sub(tgt, p));
    const c = Math.max(-1, Math.min(1, dot(f, d))), err = Math.acos(c);
    let ax = cross(f, d); const al = len(ax);
    const lim = Math.min(omMax, v * s5(s / (o.rampS ?? 5)) / (o.rMin ?? 6.0));   // no turning in place: radius >= rMin, eased in over the first rampS u
    const omD = al > 1e-9 ? mul(ax, Math.min(kS * err, lim) / al) : [0, 0, 0];
    om = add(om, mul(sub(omD, om), dt / tau));
    om = sub(om, mul(f, dot(om, f)));                            // no yaw about the nose
    const w = len(om); if (w > omMax) om = mul(om, omMax / w);
    tab.p[k] = p.slice(); tab.f[k] = f.slice(); tab.v[k] = v; tab.s[k] = s; tab.aLat[k] = mul(cross(om, f), v);
    if (w > 1e-9) f = norm(rot(f, mul(om, 1 / len(om)), len(om) * dt));
    p = madd(p, f, v * dt); s += v * dt;
  }
  accPass(tab); bankPass(tab, o); return tab;
}

// followTrack: a wingman joining up (a flight sim too): it steers for a point ahead of its moving slot and flies the
// leader's speed plus a capped catch-up term, acceleration rate-limited and smoothed; turn-rate capped like a leader.
// o = { t0, t1, p0, f0, slot(t) -> { p, f, v } (the slot's point, heading, speed), omMax, kSteer, tauOm, aMax, vMax }
export function followTrack(o) {
  const dt = o.dt ?? 1 / 240, tab = newTab(o.t0, o.t1, dt), omMax = o.omMax ?? 1.3, kS = o.kSteer ?? 2.4, tau = o.tauOm ?? 0.3, aMax = o.aMax ?? 6, vMax = o.vMax ?? 12;
  let p = o.p0.slice(), f = norm(o.f0), om = [0, 0, 0], v = o.v0 ?? 0, aF = 0, s = 0;
  for (let k = 0; k < tab.n; k++) {
    const t = o.t0 + k * dt, S = o.slot(t), e = sub(S.p, p), along = dot(e, S.f);
    const aim = madd(S.p, S.f, Math.max(2.5, v * 0.8)), d = norm(sub(aim, p));
    const vCmd = Math.max(0, Math.min(vMax, S.v + Math.max(-2.5, Math.min(o.catchUp ?? 3.5, (o.kAlong ?? 1.2) * along))));
    const aC = Math.max(-aMax, Math.min(aMax, (vCmd - v) * 2.0)); aF += (aC - aF) * dt / 0.3;
    const c = Math.max(-1, Math.min(1, dot(f, d))), err = Math.acos(c), ax = cross(f, d), al = len(ax);
    const lim = Math.min(omMax, v * s5(s / (o.rampS ?? 5)) / (o.rMin ?? 6.0));
    const omD = al > 1e-9 ? mul(ax, Math.min(kS * err, lim) / al) : [0, 0, 0];
    om = add(om, mul(sub(omD, om), dt / tau)); om = sub(om, mul(f, dot(om, f)));
    const w = len(om); if (w > omMax) om = mul(om, omMax / w);
    tab.p[k] = p.slice(); tab.f[k] = f.slice(); tab.v[k] = v; tab.s[k] = s; tab.aLat[k] = mul(cross(om, f), v);
    if (len(om) > 1e-9) f = norm(rot(f, norm(om), len(om) * dt));
    p = madd(p, f, v * dt); s += v * dt; v = Math.max(0, v + aF * dt);
  }
  accPass(tab); bankPass(tab, o); return tab;
}

// ---- lookups (cubic Hermite between 240 Hz samples, using the sampled headings as tangents: C1, so finite-difference
// accelerations carry no interpolation noise; frames re-orthonormalised)
const herm = (p0, p1, m0, m1, u) => { const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2;
  return [0, 1, 2].map((i) => p0[i] * h0 + m0[i] * h1 + p1[i] * h2 + m1[i] * h3); };
function frameOf(f, bank) { const { r, u } = levelFrame(f); const up = norm(add(mul(u, Math.cos(bank)), mul(r, Math.sin(bank)))); return { f, up, r: norm(cross(f, up)) }; }
// Catmull-Rom between samples k and k+1 (C1: the frames turn smoothly, so offsets in the leader's frame carry no
// acceleration steps at the sample rate; critic r2 found 300 u/s^3 jerk spikes on wingmen from linear frame lerps)
const crI = (A, k, u, n) => { const a = A[Math.max(0, k - 1)], b = A[k], c = A[Math.min(n - 1, k + 1)], d = A[Math.min(n - 1, k + 2)];
  const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  if (typeof b === 'number') return b * h00 + (c - a) / 2 * h10 + c * h01 + (d - b) / 2 * h11;
  return [0, 1, 2].map((i) => b[i] * h00 + (c[i] - a[i]) / 2 * h10 + c[i] * h01 + (d[i] - b[i]) / 2 * h11); };
export function at(tab, t) {
  const x = Math.min(tab.n - 1 - 1e-9, Math.max(0, (t - tab.t0) / tab.dt)), k = Math.floor(x), u = x - k;
  const f = norm(crI(tab.f, k, u, tab.n)), b = crI(tab.bank, k, u, tab.n);
  let p = herm(tab.p[k], tab.p[k + 1], mul(tab.f[k], tab.v[k] * tab.dt), mul(tab.f[k + 1], tab.v[k + 1] * tab.dt), u);
  if (t > tab.t0 + (tab.n - 1) * tab.dt) p = madd(tab.p[tab.n - 1], tab.f[tab.n - 1], tab.v[tab.n - 1] * (t - tab.t0 - (tab.n - 1) * tab.dt));
  if (t < tab.t0) p = madd(tab.p[0], tab.f[0], tab.v[0] * (t - tab.t0));
  return { p, ...frameOf(f, b), v: tab.v[k] + (tab.v[k + 1] - tab.v[k]) * u, s: tab.s[k] + (tab.s[k + 1] - tab.s[k]) * u, bank: b, a: tab.a ? tab.a[k] + (tab.a[k + 1] - tab.a[k]) * u : 0 };
}
// pose at arc length s along the track (before the start: straight back along the first heading)
export function atS(tab, s) {
  const S = tab.s, n = tab.n;
  if (s <= S[0]) { const F = frameOf(tab.f[0], tab.bank[0]); return { p: madd(tab.p[0], tab.f[0], s - S[0]), ...F, bank: tab.bank[0] }; }
  if (s >= S[n - 1]) { const F = frameOf(tab.f[n - 1], tab.bank[n - 1]); return { p: madd(tab.p[n - 1], tab.f[n - 1], s - S[n - 1]), ...F, bank: tab.bank[n - 1] }; }
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
  const ds = Math.max(1e-12, S[hi] - S[lo]), u = (s - S[lo]) / ds, f = norm(crI(tab.f, lo, u, n)), b = crI(tab.bank, lo, u, n);
  return { p: herm(tab.p[lo], tab.p[hi], mul(tab.f[lo], ds), mul(tab.f[hi], ds), u), ...frameOf(f, b), bank: b };
}
// a wingman: slot = [depth behind (>= 0), up, right]; it flies the leader's track |depth| behind by arc length
// The nose comes from the wingman's OWN velocity (critic: no sliding off the nose when the formation rolls), the roll
// from the leader's banked frame at that point.
function member0(tab, t, slot) {
  const L = at(tab, t), P = slot[0] > 1e-6 || Math.abs(slot[1]) + Math.abs(slot[2]) > 1e-6 ? atS(tab, L.s - slot[0]) : L;
  return { p: add(add(P.p, mul(P.up, slot[1])), mul(P.r, slot[2])), f: P.f, up: P.up, v: L.v };
}
export function member(tab, t, slot) {
  const M = member0(tab, t, slot);
  if (!(Math.abs(slot[1]) + Math.abs(slot[2]) > 1e-6)) return { ...M, r: norm(cross(M.f, M.up)) };
  const h = 1 / 90, a = member0(tab, t - h, slot).p, b = member0(tab, t + h, slot).p, vel = mul(sub(b, a), 1 / (2 * h)), sp = len(vel);
  const k = s5((sp - 0.15) / 0.6), f = norm(add(mul(M.f, 1 - k), mul(sp > 1e-6 ? mul(vel, 1 / sp) : M.f, k)));
  const up = norm(sub(M.up, mul(f, dot(M.up, f))));
  return { p: M.p, f, up, r: norm(cross(f, up)), v: sp };
}

// a squad member whose slot may change with time (critic r2: squads must fly AS squads; formation changes and join-ups
// are slot changes on the leader's own track, not separate curves). slotAt(t) -> [depth behind (>= 0), up, right]
// (may vary smoothly); the point is the leader's track |depth| behind by arc length, offset in the leader's banked frame
// there. The nose comes from the member's own velocity (so a sidestep into the slot is flown, not slid), blended in
// above 0.15 u/s; o.off(t) adds a displacement that the nose ignores (a rack drop / drift common to the whole squad,
// which is deliberately not along the nose).
export function formMember(tab, t, slotAt, o = {}) {
  // r7: the slot offsets sit in the leader's LEVEL (heading) frame at that point, not its banked frame (a 1 u-out
  // wingman in the banked frame rose and fell ~0.6 u with every leader roll: negative g, critic r3 #5)
  const lvl = o.levelSlots !== false;
  const base = (tt) => { const sl = slotAt(tt), L = at(tab, tt);
    const P = sl[0] > 1e-9 ? atS(tab, L.s - sl[0]) : L, F = lvl ? levelFrame(P.f) : { u: P.up, r: P.r }, rr = lvl ? norm(cross(P.f, F.u)) : P.r;
    return { p: add(add(P.p, mul(F.u, sl[1])), mul(rr, sl[2])), f: P.f, up: P.up }; };
  const M = base(t), h = 1 / 90, a = base(t - h).p, b = base(t + h).p, vel = mul(sub(b, a), 1 / (2 * h)), sp = len(vel);
  const [v0, dv] = o.vNose ?? [0.15, 0.6], k = s5((sp - v0) / dv), f = norm(add(mul(M.f, 1 - k), mul(sp > 1e-6 ? mul(vel, 1 / sp) : M.f, k)));
  // r7 (critic r3 #4/#5: wingmen skidded and pushed over: their roll came from the leader's banked frame while their
  // own slot moves gave them accelerations the leader never banked for): the up vector is the member's OWN specific
  // force (its acceleration perpendicular to the nose + the film's g), smoothed over +-0.2 s (zero phase), fully coordinated at any
  // load (no blend with the leader's frame: that blend snapped the roll as a_perp crossed zero), capped at o.bankCap
  let up = norm(sub(M.up, mul(f, dot(M.up, f)))), aT = 0;
  if (o.ownBank !== false) {
    const G = o.g ?? 3.5, hh = 1 / 30, acc = (tt) => { const A = base(tt - hh).p, B = base(tt).p, C = base(tt + hh).p; return mul(add(sub(A, mul(B, 2)), C), 1 / (hh * hh)); };
    const bw = o.bankWin ?? 0.2; let aM = [0, 0, 0]; for (const [dtt, wt] of [[-bw, 0.1], [-bw / 2, 0.2], [0, 0.4], [bw / 2, 0.2], [bw, 0.1]]) aM = add(aM, mul(acc(t + dtt), wt));
    const aP = sub(aM, mul(f, dot(aM, f))), sf0 = add(aP, [0, G, 0]), sf = norm(sub(sf0, mul(f, dot(sf0, f))));
    const { r: rl, u: ul } = levelFrame(f), cap = o.bankCap ?? 1.3;
    let bk = Math.atan2(dot(sf, rl), dot(sf, ul)); bk = cap * Math.tanh(bk / cap);
    up = norm(add(mul(ul, Math.cos(bk)), mul(rl, Math.sin(bk))));   // continuous through a_perp = 0 (level)
    aT = dot(aM, f);
  }
  const p = o.off ? add(M.p, o.off(t)) : M.p;
  return { p, f, up, r: norm(cross(f, up)), v: sp, aT };
}

// ---- checks on a pose stream: [{ t, p, f, up }] at a fixed step (the film samples them; tools/flight_check.mjs reads)
export function checkStream(S, o = {}) {
  // r7: jerk from accelerations over +-2 samples (33 ms at 120 Hz), like the rest of the kinematics: a raw single-sample
  // second difference turned 1e-4 u position kinks (far below a pixel) into 130 u/s^3
  const H = o.H ?? 2;
  const d = (S[S.length - 1].t - S[0].t) / (S.length - 1), r = { turn: 0, roll: 0, slip: 0, jerk: 0, aMax: 0, vMax: 0, tTurn: 0, tRoll: 0, tSlip: 0, tJerk: 0 };
  const vel = [], acc = [];
  for (let i = 1; i < S.length - 1; i++) vel[i] = mul(sub(S[i + 1].p, S[i - 1].p), 1 / (2 * d));
  for (let i = H; i < S.length - H; i++) acc[i] = mul(add(sub(S[i + H].p, mul(S[i].p, 2)), S[i - H].p), 1 / (H * H * d * d));
  for (let i = 1; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1], fa = norm(a.f), fb = norm(b.f), ua = norm(a.up), ub = norm(b.up), ra = cross(fa, ua), rb = cross(fb, ub);
    const om = mul(add(add(cross(fa, fb), cross(ua, ub)), cross(ra, rb)), 1 / (2 * d));
    const roll = Math.abs(dot(om, fa)), turn = len(sub(om, mul(fa, dot(om, fa))));
    if (turn > r.turn) { r.turn = turn; r.tTurn = a.t; }
    if (roll > r.roll) { r.roll = roll; r.tRoll = a.t; }
    const sp = len(vel[i]); if (sp > r.vMax) r.vMax = sp;
    if (sp > (o.slipMinV ?? 1.0)) { const sl = Math.acos(Math.max(-1, Math.min(1, dot(vel[i], fa) / sp))); if (sl > r.slip) { r.slip = sl; r.tSlip = a.t; } }
    const am = acc[i] ? len(acc[i]) : 0; if (am > r.aMax) r.aMax = am;
    if (acc[i] && acc[i - H]) { const j = len(sub(acc[i], acc[i - H])) / (H * d); if (j > r.jerk) { r.jerk = j; r.tJerk = a.t; } }
  }
  const D = 180 / Math.PI;
  return { turnDeg: r.turn * D, rollDeg: r.roll * D, slipDeg: r.slip * D, jerk: r.jerk, aMax: r.aMax, vMax: r.vMax, tTurn: r.tTurn, tRoll: r.tRoll, tSlip: r.tSlip, tJerk: r.tJerk };
}

// r7: the coordinated up vector of any track from its OWN acceleration (pAt(t) -> [x,y,z]; f = its nose at t): the
// specific force (a_perp + g) smoothed +-win, as formMember does; for flight sims drawn directly (the peel)
export function coordUp(pAt, t, f, o = {}) {
  const G = o.g ?? 3.5, hh = 1 / 30, bw = o.bankWin ?? 0.2, acc = (tt) => mul(add(sub(pAt(tt - hh), mul(pAt(tt), 2)), pAt(tt + hh)), 1 / (hh * hh));
  let aM = [0, 0, 0]; for (const [dtt, wt] of [[-bw, 0.1], [-bw / 2, 0.2], [0, 0.4], [bw / 2, 0.2], [bw, 0.1]]) aM = add(aM, mul(acc(t + dtt), wt));
  const aP = sub(aM, mul(f, dot(aM, f))), sf0 = add(aP, [0, G, 0]), sf = norm(sub(sf0, mul(f, dot(sf0, f))));
  const { r: rl, u: ul } = levelFrame(f), cap = o.bankCap ?? 1.3;
  let bk = Math.atan2(dot(sf, rl), dot(sf, ul)); bk = cap * Math.tanh(bk / cap);
  return norm(add(mul(ul, Math.cos(bk)), mul(rl, Math.sin(bk))));
}
