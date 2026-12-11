// Prologue v3 "The Lantern": the sets and the director. Everything is a pure function of time (seeded randomness
// only), so the live page and the frame-by-frame render match exactly.
// Three render layers (main.js): bg (sky, planets, Earth; camera at the origin = infinity), fg (the set: ships in
// 100 m units, or a room in metres), near (the cockpit, metres). Depth is cleared between layers.
// Visual modes (beat sheet): the Jacopist map (overlay3.js), real-scale space, the Command Room hologram.
import * as THREE from 'three';
import { loadShips, shipFleet, shipMesh } from './ships.js';
import { makeBody } from './bodies.js';
import { makeEnv } from './models.js';
import { Glows } from './fx.js';
import { makeCockpit } from './interiors.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp, clamp01 = (x) => Math.max(0, Math.min(1, x));
const ss = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const ease = (u) => u * u * (3 - 2 * u);
const easeO = (u) => 1 - Math.pow(1 - clamp01(u), 3);
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const on = (lt, a, b) => ss(a, a + 0.35, lt) * (1 - ss(b - 0.35, b, lt));
const lerpV = (a, b, u) => a.clone().lerp(b, u);

// world directions (lantern set): toward the star (ahead-left, a little up) and toward the gas giant (ahead-right)
export const SUN = V(0.3, 0.28, -0.91).normalize();
const GIANT = V(0.86, -0.08, 0.5).normalize();
const SUN_E = V(0.2, 0.3, 0.93).normalize();      // earth orbit set
const FLARE = [0.62, 0.8, 1.25];                    // the blue-white drive colour (arrival, escape, the arks' launch)
const ENG = [0.5, 0.7, 1.1];
const ORANGE = [1.6, 0.75, 0.25];

// ---------------------------------------------------------------- build
export async function buildFilm(renderer, size) {
  renderer.localClippingEnabled = true;
  const S = await loadShips(renderer);
  const bg = new THREE.Scene(), fg = new THREE.Scene(), near = new THREE.Scene();
  bg.background = new THREE.Color(0);
  const sets = {};
  // ======== lantern: the fleet, the arks, the great arks
  const L = new THREE.Group(); fg.add(L);
  const sun = new THREE.DirectionalLight(0xfff0e0, 4.2); L.add(sun, sun.target);
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
  const bounce = new THREE.DirectionalLight(0xffd8a0, 0.22); bounce.position.copy(GIANT).multiplyScalar(100); L.add(bounce);
  const envL = makeEnv(renderer, SUN, { sunI: 0.15, sky: [0.03, 0.03, 0.035], ground: [0.01, 0.009, 0.008] });
  for (const r of Object.values(S)) r.mat.envMapIntensity = 0.3;
  const r = rnd(4242);
  const ships = [];        // { role, p, q, len, sq, i }
  const add = (role, p, len, extra = {}) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.03, (r() - 0.5) * 0.05, (r() - 0.5) * 0.03)); ships.push({ role, p, q, len, ...extra }); return ships.length - 1; };
  const LEN = (role) => S[role].lengthM / 100;
  const ARDENT = add('carrier', V(0, 0, 0), LEN('carrier'));
  const MERIDIAN = add('carrier', V(46, 16, -78), LEN('carrier'));
  for (let i = 0; i < 10; i++) { let p; do p = V(-260 + r() * 380, (r() - 0.5) * 120, (r() - 0.5) * 1040); while (p.length() < 90 || p.distanceTo(ships[MERIDIAN].p) < 70); add('carrier', p, LEN('carrier')); }
  for (let i = 0; i < 60; i++) { let p; do p = V(-350 + r() * 600, (r() - 0.5) * 220, (r() - 0.5) * 1600); while (ships.some((s) => s.p.distanceTo(p) < 30)); add('cruiser', p, LEN('cruiser')); }
  const ESC = [ships.findIndex((s, i) => s.role === 'cruiser' && i > 20), ships.findIndex((s, i) => s.role === 'cruiser' && i > 40)];
  ships[ESC[0]].p.set(-40, -22, 60); ships[ESC[1]].p.set(-30, 30, -45);
  // 21 squadrons of 8 fighters; squadron 0 = Magpie, near Ardent's bow. index 2 = Pree (Magpie Three), 3 = Callum (Magpie Four)
  const sqC = [V(62, -5, 26)];
  for (let s = 1; s < 21; s++) sqC.push(V(60 + r() * 190, (r() - 0.5) * 100, (r() - 0.5) * 1200));
  const fl = LEN('fighter');
  const FIGHTERS = [];
  sqC.forEach((c, s) => { for (let k = 0; k < 8; k++) { const side = k % 2 ? 1 : -1, n = Math.ceil(k / 2); FIGHTERS.push(add('fighter', c.clone().add(V(-n * 0.9, (k % 3) * 0.12 - 0.12, side * n * 0.75)), fl, { sq: s })); } });
  const PREE = FIGHTERS[2], CALLUM = FIGHTERS[3];
  const ARKS = [];
  for (let i = 0; i < 31; i++) {
    const p = V(2700 + r() * 900, (r() - 0.5) * 900, (r() - 0.5) * 3000);
    ARKS.push({ p, q: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, Math.PI + (r() - 0.5) * 0.4, (r() - 0.5) * 0.5)), len: LEN('ark'), ph: r() });
  }
  ARKS.sort((a, b) => a.p.z - b.p.z);
  // instanced meshes (lit + dark copies for the sweep)
  const meshes = {};
  const darkMat = (m) => { const d = m.clone(); d.emissiveIntensity = 0; d.color = new THREE.Color(0.45, 0.45, 0.48); d.envMapIntensity = 0.12; return d; };
  for (const role of ['carrier', 'cruiser', 'fighter']) {
    const n = ships.filter((s) => s.role === role).length;
    const items = Array.from({ length: n }, () => ({ p: V(0, 0, 0), q: new THREE.Quaternion(), s: 1 }));
    const lit = shipFleet(S, role, items), dark = shipFleet(S, role, items, darkMat(S[role].mat));
    L.add(lit, dark); meshes[role] = { lit, dark };
  }
  const arkMat = S.ark.mat;
  const arkMesh = shipFleet(S, 'ark', ARKS.map(() => ({ p: V(0, 0, 0), q: new THREE.Quaternion(), s: 1 })));
  L.add(arkMesh);
  // ark breakup: two clipped halves of one ark
  const halves = [1, -1].map((s) => { const m = shipMesh(S, 'ark', LEN('ark'), arkMat.clone()); m.material.clippingPlanes = [new THREE.Plane()]; m.material.clipShadows = true; m.visible = false; L.add(m); return m; });
  // the arks' small craft (Shards)
  const shardN = 160;
  const shardMesh = shipFleet(S, 'arksfighter', Array.from({ length: shardN }, () => ({ p: V(0, 0, 0), q: new THREE.Quaternion(), s: 1 })));
  L.add(shardMesh);
  // the four great arks ("moons") in the fg (moonreal, sweep, escape)
  const bigMat = S.bigark.mat;
  const bigs = [0, 1, 2, 3].map(() => { const m = shipMesh(S, 'bigark', 4100, bigMat); m.visible = false; m.castShadow = false; L.add(m); return m; });
  const glowL = new Glows(16000); L.add(glowL.points);
  sets.lantern = { group: L, env: envL };
  // bg: the gas giant + its four "moons" (great arks at moon size) + the Lantern star (sky sun)
  const LB = new THREE.Group(); bg.add(LB);
  const GD = 4e5, GR = GD * Math.tan(THREE.MathUtils.degToRad(6.5));
  const giant = makeBody('saturn', GR, SUN, { seg: 200, amb: 0.003 });
  giant.position.copy(GIANT).multiplyScalar(GD); giant.rotation.set(0.3, 0.4, 0.12);
  giant.userData.u.uExp.value = 0.5;
  LB.add(giant);
  const bgSun = new THREE.DirectionalLight(0xfff0e0, 3.2); bgSun.position.copy(SUN).multiplyScalar(1e6); LB.add(bgSun);
  const bgMoons = [[1.7, 0.35, -0.6], [2.2, -0.18, 0.5], [2.75, 0.22, 1.4], [3.3, -0.3, -1.3]].map(([d, y, a], i) => {
    const m = shipMesh(S, 'bigark', GR * 0.045, bigMat); m.castShadow = false;
    const t1 = new THREE.Vector3().crossVectors(GIANT, V(0, 1, 0)).normalize();
    m.position.copy(giant.position).addScaledVector(t1, Math.cos(a) * d * GR).add(V(0, y * GR, 0)).addScaledVector(GIANT, -Math.sin(a) * d * GR * 0.3);
    m.rotation.set(i, i * 2, 0.3); LB.add(m); return m;
  });
  sets.lantern.bg = LB;
  // near: the cockpit
  const cockpit = makeCockpit(); near.add(cockpit);
  const nearSun = new THREE.DirectionalLight(0xfff0e0, 0.9); nearSun.position.copy(SUN).multiplyScalar(10); near.add(nearSun);
  near.add(new THREE.HemisphereLight(0x101820, 0x000000, 0.15));
  // ======== earth orbit
  const E = new THREE.Group(); fg.add(E);
  const glowE = new Glows(200); E.add(glowE.points);
  sets.earth = { group: E, env: null };
  const EB = new THREE.Group(); bg.add(EB);
  const earth = makeBody('earth', 1, SUN_E, { seg: 256, atmo: { r: 1.022, col: [0.35, 0.6, 1.0], pow: 3.2, i: 0.8, fwd: 0.25, inner: 0.2 } });
  EB.add(earth);
  sets.earth.bg = EB;
  for (const k of ['map', 'none']) sets[k] = { group: null, env: null };
  for (const o of [L, E]) o.visible = false;
  return {
    S, bg, fg, near, sets, ships, meshes, ARKS, arkMesh, arkMat, halves, shardMesh, shardN, bigs, bigMat, glowL, glowE, cockpit, giant, bgMoons, earth,
    sun, ARDENT, MERIDIAN, ESC, PREE, CALLUM, FIGHTERS, size, envL, renderer,
  };
}

// ---------------------------------------------------------------- lantern helpers
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
// place the fleet. o: { offset(i, s) -> Vector3 | null (extra displacement), dark(i, s) -> bool, hide(i) -> bool }
function placeFleet(F, o = {}) {
  const cnt = {};
  for (const role of ['carrier', 'cruiser', 'fighter']) cnt[role] = { lit: 0, dark: 0 };
  F.shipNow = [];
  F.ships.forEach((s, i) => {
    const p = s.p.clone();
    const d = o.offset ? o.offset(i, s) : null; if (d) p.add(d);
    const q = o.rot ? o.rot(i, s) || s.q : s.q;
    F.shipNow[i] = { p, q, hidden: false };
    if (o.hide && o.hide(i, s)) { F.shipNow[i].hidden = true; return; }
    const dk = o.dark ? o.dark(i, s) : false;
    F.shipNow[i].dark = dk;
    const M = F.meshes[s.role][dk ? 'dark' : 'lit'], c = cnt[s.role];
    _s.setScalar(s.len / F.S[s.role].len); _m.compose(p, q, _s);
    M.setMatrixAt(dk ? c.dark++ : c.lit++, _m);
  });
  for (const role of ['carrier', 'cruiser', 'fighter']) {
    const { lit, dark } = F.meshes[role];
    lit.count = cnt[role].lit; dark.count = cnt[role].dark;
    lit.instanceMatrix.needsUpdate = true; dark.instanceMatrix.needsUpdate = true;
    lit.visible = lit.count > 0; dark.visible = dark.count > 0;
  }
}
// engine glows at the sterns. thr(i) -> 0..n (1 = cruise glint, >2 = burning hard)
function engines(F, thr, flare = 0) {
  const g = F.glowL;
  F.ships.forEach((s, i) => {
    const n = F.shipNow[i]; if (!n || n.hidden || n.dark) return;
    const k = thr(i, s); if (k <= 0) return;
    const back = V(-1, 0, 0).applyQuaternion(n.q);
    const big = s.role === 'carrier' ? 1 : s.role === 'cruiser' ? 0.6 : 0.25;
    const base = n.p.clone().addScaledVector(back, s.len * 0.5);
    const c = (flare ? FLARE : ENG).map((x) => x * k);
    if (s.role === 'carrier') {
      const side = V(0, 0, 1).applyQuaternion(n.q);
      for (const z of [-0.075, 0.075]) g.add(base.clone().addScaledVector(side, z * s.len).add(V(0, 0.04 * s.len, 0)), c, 2.2 + flare * 4 * k, s.len * 0.05 * (1 + flare * k), flare ? 1 : 0);
    } else g.add(base, c, (1.6 + flare * 3 * k) * (0.6 + big), s.len * 0.12 * (1 + flare * k), flare ? 1 : 0);
  });
}
// arks: o: { offset(i,a)->Vector3, rot(i,a)->Quaternion, hide(i) }
function placeArks(F, o = {}) {
  F.arkNow = [];
  let n = 0;
  F.ARKS.forEach((a, i) => {
    const p = a.p.clone(); const d = o.offset ? o.offset(i, a) : null; if (d) p.add(d);
    const q = o.rot ? o.rot(i, a) || a.q : a.q;
    F.arkNow[i] = { p, q };
    if (o.hide && o.hide(i)) { F.arkNow[i].hidden = true; return; }
    _s.setScalar(a.len / F.S.ark.len); _m.compose(p, q, _s); F.arkMesh.setMatrixAt(n++, _m);
  });
  F.arkMesh.count = n; F.arkMesh.instanceMatrix.needsUpdate = true; F.arkMesh.visible = n > 0;
}
// seams along an ark's flanks (P6), and the full-length light-up
function arkSeams(F, i, k, col = ORANGE) {
  const a = F.arkNow[i]; if (!a || a.hidden || k <= 0) return;
  const bb = F.S.ark.bb, sc = F.ARKS[i].len / F.S.ark.len;
  const fwd = V(1, 0, 0).applyQuaternion(a.q), side = V(0, 0, 1).applyQuaternion(a.q), up = V(0, 1, 0).applyQuaternion(a.q);
  const L = F.ARKS[i].len, w = bb.max.z * sc * 0.92, y0 = (bb.max.y + bb.min.y) * 0.5 * sc;
  for (const sd of [-1, 1]) {
    const n = 26;
    for (let j = 0; j < n; j++) {
      const u = (j / (n - 1) - 0.5) * 0.82;
      const p = a.p.clone().addScaledVector(fwd, u * L).addScaledVector(side, sd * w).addScaledVector(up, y0);
      const fl = 0.7 + 0.3 * Math.sin(j * 1.7 + i);
      F.glowL.add(p, col.map((x) => x * k * fl), 1.2, L * 0.022, 0);
    }
  }
}
function sky(set, o = {}) {
  if (set === 'lantern') return { stars: 1, mw: 0.025, sunDir: SUN, sunI: o.sunI ?? 1.1, sunSize: 0.055, sunCore: 0.045, streak: 0.22, col: [1.0, 0.84, 0.66], ...o };
  if (set === 'earth' || set === 'booth' || set === 'room') return { stars: o.stars ?? 1, mw: 0.02, sunDir: SUN_E, sunI: o.sunI ?? 0, sunSize: 0.05, sunCore: 0.04, streak: 0.3, col: [1.0, 0.96, 0.9], ...o };
  return { stars: 0, mw: 0, sunDir: SUN, sunI: 0, sunSize: 0.05, sunCore: 0.04, streak: 0, col: [1, 1, 1] };
}
const POST = (o = {}) => ({ bloom: [0.55, 0.45, 0.9], grain: 0.03, vig: 0.42, fade: 1, scope: 0, aberr: 0.0012, ...o });
const camS = (pos, look, fov = 30, near = 0.05, far = 80000) => ({ pos, look, fov, near, far });
// a slow move between two framings
const mv = (lt, dur, a, b) => { const u = clamp01(lt / dur); const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65; return camS(lerpV(a[0], b[0], e), lerpV(a[1], b[1], e), lerp(a[2], b[2], e), a[3] ?? 0.05, a[4] ?? 80000); };
const STAMP1 = { date: '14 MARCH 2167', legend: [['THE LANTERN  ·  5.9 LIGHT-YEARS FROM EARTH  ·  SHIP DAY 21', null]] };

// battle: bolts from our ships to the arks, hits, flashes, and the arks' small craft looping
function battleFx(F, T, k, o = {}) {
  const g = F.glowL;
  const ours = F.FIGHTERS.concat(F.ships.map((s, i) => i).filter((i) => F.ships[i].role !== 'fighter'));
  for (let b = 0; b < (o.bolts ?? 70); b++) {
    const period = 1.6 + hash(b) * 1.4, ph = hash(b + 7) * period;
    const age = ((T + ph) % period), cyc = Math.floor((T + ph) / period);
    const src = ours[Math.floor(hash(b * 13 + cyc) * ours.length)], tgt = Math.floor(hash(b * 31 + cyc * 3) * F.ARKS.length);
    const sn = F.shipNow[src], an = F.arkNow[tgt]; if (!sn || sn.hidden || !an || an.hidden) continue;
    const travel = 0.9;
    const aim = an.p.clone().add(V((hash(b + cyc) - 0.5) * 18, (hash(b * 3 + cyc) - 0.5) * 6, (hash(b * 5 + cyc) - 0.5) * 18));
    if (age < travel) {
      const u = age / travel;
      g.line(sn.p, aim, [1.6 * k, 1.15 * k, 0.65 * k], 2.0, 0.35, sn.p.distanceTo(aim) / 40, Math.max(0, u - 0.06), u);
    } else if (age < travel + 0.45) {
      const f = 1 - (age - travel) / 0.45;
      g.add(aim, [4 * f * k, 3 * f * k, 1.8 * f * k], 9 * f + 2, 16 * f, 0);
    }
  }
  // the arks fire back rarely: a slow pale lance
  for (let b = 0; b < (o.lances ?? 10); b++) {
    const period = 3 + hash(b + 50) * 2, age = (T + hash(b + 51) * period) % period, cyc = Math.floor((T + hash(b + 51) * period) / period);
    const a = F.arkNow[Math.floor(hash(b * 17 + cyc) * F.ARKS.length)]; const sIdx = Math.floor(hash(b * 19 + cyc) * F.ships.length);
    const sn = F.shipNow[sIdx]; if (!a || a.hidden || !sn || sn.hidden) continue;
    if (age < 0.5) g.line(a.p, sn.p, [0.9 * k, 0.6 * k, 0.35 * k], 1.2, 0, a.p.distanceTo(sn.p) / 22, 0, ease(age / 0.5));
    else if (age < 1.0) { const f = 1 - (age - 0.5) / 0.5; g.add(sn.p, [2.5 * f * k, 1.8 * f * k, 1.2 * f * k], 5 * f + 2, sn.p.distanceTo(V(0, 0, 0)) > 0 ? 2.5 : 0, 0); }
  }
}
// the arks' small craft: o: { n, center (ark index), spread, toward (Vector3), u (0..1 progress), loops }
function shards(F, T, o) {
  const n = Math.min(F.shardN, o.n);
  let c = 0;
  for (let i = 0; i < n; i++) {
    const a = F.arkNow[i % F.ARKS.length]; if (!a || a.hidden) continue;
    let p;
    if (o.mode === 'drop') {
      const u = clamp01((o.u - hash(i) * 0.3) / 0.7);
      const side = V(0, 0, (i % 2 ? 1 : -1)).applyQuaternion(a.q);
      p = a.p.clone().addScaledVector(side, 3 + u * 40 * (0.6 + hash(i + 3))).add(V((hash(i + 5) - 0.5) * 20, (hash(i + 6) - 0.5) * 14, 0)).add(V(-u * u * 900 * (0.6 + 0.4 * hash(i + 9)), 0, 0));
    } else {
      const R = 30 + hash(i) * 60, w = 0.25 + hash(i + 1) * 0.35, ph = hash(i + 2) * 6.28;
      p = a.p.clone().add(V(-200 - hash(i + 4) * 700 + Math.sin(T * w + ph) * R, Math.cos(T * w * 1.3 + ph) * R * 0.6, Math.cos(T * w + ph) * R));
    }
    _q.setFromEuler(new THREE.Euler(0, Math.PI + (hash(i + 8) - 0.5) * 0.6, 0));
    _s.setScalar(0.24 / F.S.arksfighter.len); _m.compose(p, _q, _s); F.shardMesh.setMatrixAt(c++, _m);
    F.glowL.add(p, [1.5, 0.8, 0.4], 2.2, 0.6, 0);
  }
  F.shardMesh.count = c; F.shardMesh.instanceMatrix.needsUpdate = true; F.shardMesh.visible = c > 0;
}

function resetLantern(F) {
  F.halves.forEach((h) => (h.visible = false));
  F.shardMesh.visible = false; F.shardMesh.count = 0;
  F.bigs.forEach((b) => (b.visible = false));
  F.arkMat.emissiveIntensity = +(new URLSearchParams(location.search).get('arkEmit') ?? 3);   // restructure (ark/b-v5: no eye pins; only the drive band, nozzles and core gaps glow, under the 0.9 clamp). 2026-12-08 (user): no glowing eye tips on the arks (the emissive eyes blinked at distance); was 8
  F.glowL.reset();
  F.cockpitOn = false;
  F.shadow = null;
  F.bgMoons.forEach((m) => (m.visible = true));
}

// ---------------------------------------------------------------- the director
// returns { set, cam, sky, post, ov, threat }


// the fleet at rest (approach), slowly drifting forward
const restFleet = (F, extra = {}) => placeFleet(F, extra);
const restArks = (F, rise = 1, extra = {}) => placeArks(F, { offset: (i, a) => V(800 * (1 - rise), -350 * (1 - rise), 0), ...extra });
export const SHOTS3 = {
  // ---- Beat 1
  black: () => ({ set: 'none', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: {} }),
  arrive(lt, D, F) {
    const t0 = 1.6;                            // the flare-up
    const e = Math.max(0, lt - t0);
    const travel = (s) => (lt < t0 ? null : 1);
    restFleet(F, {
      offset: (i, s) => (lt < t0 ? V(-5000, 0, 0) : V(-520 * Math.exp(-e / (2.4 + hash(i) * 1.2)), 0, 0)),
      hide: () => lt < t0,
    });
    restArks(F, 0, { hide: () => true });
    F.bgMoons.forEach((m) => (m.visible = true));
    if (lt >= t0) engines(F, (i) => { const k = Math.exp(-e / (1.6 + hash(i + 3) * 1.4)); return 0.9 + 9 * k; }, 1);
    F.glowL.commit(F.camera, F.size.h);
    const ad = SUN.clone().add(V(0.05, -0.2, 0)).normalize();
    const p0 = V(-430, 60, 1350), p1 = V(-418, 58, 1330);
    const cam = mv(lt, D, [p0, p0.clone().addScaledVector(ad, 1000), 36], [p1, p1.clone().addScaledVector(ad, 1000), 35]);
    return { cam, ov: { stamp: { ...STAMP1, a: on(lt, 3.2, D) } }, post: POST({ bloom: [0.75, 0.55, 0.85] }) };
  },
  // ---- Beat 2
  holo1(lt, D, F, M, at, T) {
    return holoState(F, { moonLabels: lt > 1.0, fleetLabel: false, selected: lt > at('f01'), weapons: 'LOCKED', advance: lt / D * 0.3 }, holoCam(lt, D, 205, 218, 32, 58, 34), T);
  },
  fleet(lt, D, F) {
    restFleet(F); restArks(F, 0, { hide: () => true });
    engines(F, () => 1);
    F.glowL.commit(F.camera, F.size.h);
    // alongside Magpie: Callum's fighter near frame left, Ardent behind
    const c = F.ships[F.CALLUM].p;
    F.shadow = { target: c.clone(), size: 4 };
    const cam = mv(lt, D, [c.clone().add(V(1.5, 0.28, -1.3)), c.clone().add(V(-0.8, -0.05, 1.3)), 30, 0.01, 60000], [c.clone().add(V(1.25, 0.32, -1.55)), c.clone().add(V(-1.0, -0.08, 1.0)), 30, 0.01, 60000]);
    return { cam };
  },
  giant(lt, D, F) {
    restFleet(F); restArks(F, 0, { hide: () => true });
    engines(F, () => 1.2);
    F.glowL.commit(F.camera, F.size.h);
    const cam = mv(lt, D, [V(-420, 30, 160), V(800, -40, 420), 34], [V(-400, 26, 140), V(800, -46, 440), 33]);
    return { cam };
  },
  holo2(lt, D, F, M, at, T) {
    const rise = clamp01((lt - 0.4) / (D - 1));
    return holoState(F, { moonLabels: true, arksU: rise * 0.85, arkLabel: lt > at('f03') + 0.8 ? 'A.R.K.' : null, weapons: 'LOCKED', arks: lt > at('f02') + 0.5 ? 31 : null }, holoCam(lt, D, 218, 236, 28, 56, 34), T);
  },
  arks(lt, D, F) {
    restFleet(F); restArks(F, 0.75 + 0.25 * lt / D);
    F.glowL.commit(F.camera, F.size.h);
    const a = F.arkNow[15].p;
    const cam = mv(lt, D, [a.clone().add(V(-78, 20, -92)), a.clone().add(V(34, 0, 14)), 32], [a.clone().add(V(-68, 18, -84)), a.clone().add(V(34, 0, 18)), 31]);
    return { cam, sky: sky('lantern', { sunI: 1.4 }) };
  },
  greet(lt, D, F, M, at, T) {
    return holoState(F, { moonLabels: false, arksU: 0.85, weapons: 'LOCKED', arks: 31, pulses: [lt - 0.15, lt - 1.15, lt - 2.15] }, holoCam(lt, D, 236, 240, 22, 50, 34), T);
  },
  // ---- Beat 3: Ten (one continuous scene with internal hard cuts)
  ten(lt, D, F, M, at, T) {
    const P = (n) => M['P' + n];
    const sub = [[0, 'wide'], [6.3, 'arks'], [11.9, 'holo'], [15.0, 'cock'], [18.0, 'seams'], [21.0, 'drop'], [24.0, 'cock2'], [26.6, 'holo2'], [29.6, 'shot'], [32.5, 'wide2'], [35.2, 'light'], [37.3, 'free']];
    let cur = sub[0]; for (const s of sub) if (lt >= s[0]) cur = s;
    const [c0, name] = cur, lt2 = lt - c0;
    const pulseK = (() => { let k = 0; for (let n = 10; n >= 1; n--) { const tp = n === 1 ? M.P1 : P(n); if (tp != null && lt >= tp) k = Math.max(k, Math.exp(-(lt - tp) * 3)); } return k; })();
    const seamK = ss(P(6), P(6) + 2.5, lt);
    const lit = ss(M.lightup, M.lightup + 0.8, lt);
    const dropU = clamp01((lt - P(5)) / 9);
    if (name === 'holo' || name === 'holo2' || name === 'free') {
      const fr = name === 'free' && lt >= M.free;
      return holoState(F, { arksU: 0.85, weapons: fr ? 'FREE' : 'LOCKED', wFlash: fr ? Math.exp(-(lt - M.free) * 2) : 0, arks: 31, arkFlash: pulseK, swarm: 0 }, holoCam(lt2, 3, name === 'holo2' ? 250 : 244, name === 'holo2' ? 252 : 247, 26, 48, 34), T);
    }
    const inCock = name === 'cock' || name === 'cock2';
    restFleet(F, { hide: (i) => inCock && i === F.CALLUM }); restArks(F, 1);
    F.arkMat.emissiveIntensity = 8 + 30 * lit + 20 * pulseK;
    const wideK = (name === 'wide' || name === 'wide2') ? 0.35 : 0;
    F.arkNow.forEach((a, i) => { arkSeams(F, i, wideK + seamK * 0.5 + lit * 2.2); });
    // in the wides the arks read as a field of dim embers (brighter when they light up), our fleet as cold points
    if (wideK) { F.arkNow.forEach((a, i) => { const k = 0.5 + 0.5 * hash(i) + 2.5 * lit + 1.5 * pulseK; F.glowL.add(a.p, [4 * k, 2 * k, 0.8 * k], 7 + 3 * lit, 0, 0); }); }
    if (lt > P(5)) shards(F, T, { n: 140, mode: 'drop', u: dropU });
    engines(F, () => (wideK ? 3 : 1));
    const cp = F.ships[F.CALLUM].p;
    // the shot: a bright line from Callum's fighter, the lead object bursts into a small white flower
    const lead = cp.clone().add(V(60, 2, -4));
    if (lt >= M.shot - 0.05 && lt < M.shot + 0.35) F.glowL.line(cp.clone().add(V(0.1, 0, 0)), lead, [3, 3.2, 3.6], 2.2, 0.06, 0.4, 0, clamp01((lt - M.shot + 0.05) / 0.12));
    if (lt >= M.shot + 0.12) {
      const e = lt - M.shot - 0.12;
      F.glowL.add(lead, [6 * Math.exp(-e * 2), 6 * Math.exp(-e * 2), 6 * Math.exp(-e * 2)], 10, 4 * Math.exp(-e * 0.8), 0);
      for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, b = hash(i) * 2 - 1; const dir = V(b, Math.cos(a) * Math.sqrt(1 - b * b), Math.sin(a) * Math.sqrt(1 - b * b)); const k = Math.exp(-e * 1.2); F.glowL.add(lead.clone().addScaledVector(dir, easeO(e / 2) * 6 * (0.6 + 0.4 * hash(i + 2))), [2 * k, 2 * k, 2.2 * k], 1.4, 0.3 * k, 0); }
    } else if (lt > P(5)) {
      // the lead object, drifting in
      const u = clamp01((lt - P(5)) / (M.shot - P(5)));
      F.glowL.add(lead.clone().add(V(200 * (1 - u), 0, 0)), [1.2, 0.7, 0.35], 2, 0.3, 0);
    }
    if (name === 'cock' || name === 'cock2') {
      F.cockpitOn = true;
      F.cockpitThreat = lt > M.alarm ? 2 : lt > P(5) - 1 ? 1 : 0;
    }
    F.glowL.commit(F.camera, F.size.h);
    let cam;
    if (name === 'wide' || name === 'wide2') cam = mv(lt2, 3, [V(700, 300, -3000), V(1650, 0, 150), 44, 1, 90000], [V(710, 296, -2970), V(1650, 0, 150), 44, 1, 90000]);
    else if (name === 'arks' || name === 'seams' || name === 'light') { const a = F.arkNow[15].p; cam = mv(lt2, 5, [a.clone().add(V(-74, 17, -82)), a.clone().add(V(32, 0, 16)), 33], [a.clone().add(V(-69, 16, -77)), a.clone().add(V(32, 0, 18)), 33]); }
    else if (name === 'drop') { const a = F.arkNow[15].p; cam = mv(lt2, 3, [a.clone().add(V(-330, 70, -260)), a.clone().add(V(-60, 0, 60)), 38], [a.clone().add(V(-322, 68, -252)), a.clone().add(V(-60, 0, 60)), 38]); }
    else if (name === 'cock' || name === 'cock2') { const a = F.arkNow[15].p; cam = camS(cp.clone(), cp.clone().add(V(10, -1.2 + Math.sin(lt * 0.7) * 0.05, 0.6 + Math.sin(lt * 0.5) * 0.08)), 56, 0.01, 60000); }
    else if (name === 'shot') cam = camS(cp.clone().add(V(-0.75, 0.16, 0.22)), cp.clone().add(V(4, 0.0, -0.3)), 34, 0.01, 60000);
    if (name === 'shot') F.shadow = { target: cp.clone(), size: 2 };
    const silent = (lt >= M.shot + 0.2 && lt < M.lightup);
    return { set: 'lantern', cam, post: POST({ bloom: [0.7, 0.5, 0.85] }) };
  },
  // ---- Beat 4: Weapons Free (wide, slow)
  battle1(lt, D, F, M, at, T) {
    const adv = 0.5;
    restFleet(F); restArks(F, 1, { offset: (i) => V(-1200 * adv, 0, 0) });
    battleFx(F, T, 2.4, { bolts: 160, lances: 16 });
    shards(F, T, { n: 120, mode: 'loop' });
    engines(F, () => 1.4);
    F.glowL.commit(F.camera, F.size.h);
    const cam = mv(lt, D, [V(-150, 170, -1350), V(700, -20, 60), 42, 0.5, 90000], [V(-90, 162, -1300), V(700, -20, 90), 41, 0.5, 90000]);
    return { cam };
  },
  battle2(lt, D, F, M, at, T) {
    const turn = clamp01((lt - at('o02') + 1.0) / 6);
    restFleet(F);
    const rotT = (i, a) => { const q = a.q.clone(); const r = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI * ease(turn) * (0.8 + 0.2 * a.ph)); return r.multiply(q); };
    const killed = 3;
    restArks(F, 1, { offset: (i, a) => V(-600 + 500 * ease(turn) * a.ph, 0, 0), rot: rotT, hide: (i) => i === 15 });
    // ark #15 breaks apart slowly, in the middle of the frame
    const a = F.ARKS[15], p0 = a.p.clone().add(V(-600, 0, 0));
    const br = clamp01((lt - 1.0) / (D - 1.0));
    F.halves.forEach((h, k) => {
      const s = k ? -1 : 1;
      h.visible = true;
      const dir = V(1, 0, 0).applyQuaternion(a.q);
      h.position.copy(p0).addScaledVector(dir, s * br * 8).add(V(0, s * br * 2.5, 0));
      h.quaternion.copy(a.q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), s * br * 0.25));
      h.scale.setScalar(a.len / F.S.ark.len);
      h.updateMatrixWorld();
      const n = dir.clone().multiplyScalar(-s);
      h.material.clippingPlanes[0].setFromNormalAndCoplanarPoint(n, h.position.clone().addScaledVector(dir, -s * 0.5));
      h.castShadow = false;
    });
    F.arkNow[15] = { p: p0, q: a.q, hidden: true };
    for (let i = 0; i < 30; i++) { const f = 0.5 + 0.5 * Math.sin(T * 3 + i); const d = V(hash(i) - 0.5, hash(i + 1) - 0.5, hash(i + 2) - 0.5).normalize(); F.glowL.add(p0.clone().addScaledVector(d, 2 + br * 18 * hash(i + 4)), [1.8 * f, 0.9 * f, 0.4 * f], 1.5, 0.5, 0); }
    F.glowL.add(p0, [3 * (1 - br) + 0.5, 1.6 * (1 - br) + 0.3, 0.6], 6, 6, 0);
    battleFx(F, T, 1 - turn * 0.8, { bolts: 60, lances: 6 });
    shards(F, T, { n: Math.round(100 * (1 - turn)), mode: 'loop' });
    engines(F, () => 1.4);
    F.glowL.commit(F.camera, F.size.h);
    const cam = mv(lt, D, [p0.clone().add(V(-96, 20, -72)), p0.clone().add(V(0, 0, 8)), 32], [p0.clone().add(V(-86, 18, -66)), p0.clone().add(V(0, 0, 10)), 31]);
    return { cam };
  },
  holo3(lt, D, F, M, at, T) {
    return holoState(F, { arksU: 0.85, arksBack: clamp01(lt / D), killArks: 7, fleetN: 226, weapons: 'FREE', arks: 24 }, holoCam(lt, D, 250, 258, 30, 54, 34), T);
  },
  // ---- Beat 5: The Moons
  moonmap(lt, D, F, M) {
    const d = (k) => clamp01((lt - M.drift - k) / 4.5);
    const fl = M.flip;
    const flip = (k) => clamp01((lt - fl - k * 1.15) / 0.3);
    const moons = [
      { ang: 2.6, orb: 140, drift: d(0), flip: flip(0), km: 410, side: 1 },
      { ang: 0.9, orb: 195, drift: d(2.2) * 0.6, flip: flip(1), km: 380, side: 1 },
      { ang: -2.2, orb: 250, drift: d(0.9), flip: flip(2), km: 395, side: -1 },
      { ang: -0.4, orb: 310, drift: d(2.8) * 0.5, flip: flip(3), km: 420, side: 1 },
    ];
    return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { moonmap: { a: 1, moons }, stamp: { date: '14 MARCH 2167', legend: [['SHIP DAY 21  ·  03:12', null]], a: on(lt, 0.2, D) } } };
  },
  moonreal(lt, D, F, M, at, T) {
    restFleet(F, { hide: () => true }); placeArks(F, { hide: () => true });
    F.bgMoons.forEach((m) => (m.visible = false));
    const b = F.bigs[0];
    b.visible = true;
    b.position.set(0, 0, 0);
    b.quaternion.setFromEuler(new THREE.Euler(0.25, 0.6 + lt * 0.012, 0.15 + lt * 0.004));
    b.scale.setScalar(4100 / F.S.bigark.len);
    b.updateMatrixWorld();
    // a seam the length of a country opens along its side
    const sk = ss(2.0, 6.5, lt);
    const fwd = V(1, 0, 0).applyQuaternion(b.quaternion), up = V(0, 1, 0).applyQuaternion(b.quaternion), side = V(0, 0, 1).applyQuaternion(b.quaternion);
    const bb = F.S.bigark.bb, sc = 4100 / F.S.bigark.len;
    for (let j = 0; j < 260; j++) { const u = j / 259 - 0.5; const open = clamp01(sk * 1.6 - Math.abs(u) * 1.8); if (open <= 0) continue; const p = b.position.clone().addScaledVector(fwd, u * 4100 * 0.8).addScaledVector(side, bb.max.z * sc * 0.97).addScaledVector(up, 40 * Math.sin(u * 9)); F.glowL.add(p, [1.4 * open, 0.62 * open, 0.2 * open], 1.4, 26 * open, 0); }
    F.glowL.commit(F.camera, F.size.h);
    const cam = mv(lt, D, [V(-3000, 1100, -9800), V(-400, 0, 0), 30, 50, 200000], [V(-3100, 1080, -9700), V(-300, 0, 0), 29, 50, 200000]);
    return { cam, sky: sky('lantern', { sunI: 1.2 }), post: POST({ bloom: [0.65, 0.5, 0.88] }) };
  },
  holo4(lt, D, F, M, at, T) {
    return holoState(F, { arksU: 0.85, arksBack: 1, killArks: 7, fleetN: 226, weapons: 'FREE', moonsDrift: 1, moonFlip: 4, moonLabels: true, swarm: 0.4 + 0.6 * lt / D, arks: 'UNKNOWN' }, holoCam(lt, D, 262, 268, 30, 60, 36), T);
  },
  // ---- Beat 6: Break
  sweep(lt, D, F, M, at, T) {
    const u = clamp01(lt / (D - 1));
    const xs = 2400 - 3000 * u;            // the band moves through the fleet toward -x
    const survivors = new Set([F.ARDENT, F.ESC[0], F.ESC[1], F.CALLUM]);
    restFleet(F, { dark: (i, s) => !survivors.has(i) && s.p.x + (hash(i) - 0.5) * 120 > xs });
    placeArks(F, { hide: () => true });
    F.bgMoons.forEach((m) => (m.visible = false));
    [[5200, 400, -600], [6200, -700, 2200], [7600, 1100, 4200], [8400, -500, -2600]].forEach(([x, y, z], i) => {
      const b = F.bigs[i]; b.visible = true; b.position.set(x - 700 * u, y, z); b.quaternion.setFromEuler(new THREE.Euler(0.2 * i, Math.PI + 0.4 * i, 0.1)); b.scale.setScalar(4100 / F.S.bigark.len);
    });
    // the band: a faint shimmering sheet of orange dust where it passes
    for (let j = 0; j < 900; j++) { const z = (hash(j) - 0.5) * 2600, y = (hash(j + 1) - 0.5) * 500; const x = xs + (hash(j + 2) - 0.5) * 30; const f = 0.25 + 0.25 * Math.sin(T * 4 + j); F.glowL.add(V(x, y, z), [0.5 * f, 0.22 * f, 0.08 * f], 1.4, 1.5, 0); }
    engines(F, (i) => 1.6);
    battleFx(F, T, 0.6, { bolts: 30, lances: 0 });
    F.glowL.commit(F.camera, F.size.h);
    const cam = mv(lt, D, [V(-1100, 300, -1700), V(1300, 40, 300), 42, 0.5, 200000], [V(-1080, 290, -1660), V(1300, 40, 340), 42, 0.5, 200000]);
    return { cam, ov: { holo: { a: 1, fleet: Math.max(31, Math.round(226 - (226 - 31) * u)), fleetDrop: 0.6 } } };
  },
  holo5(lt, D, F, M, at, T) {
    const dark = lt > at('c09') + 1.2;
    return holoState(F, { fleetN: 240, sweep: 0.86 + 0.1 * lt / D, weapons: 'FREE', moonsDrift: 1, moonFlip: 4, swarm: 1, magpieLabel: true, magpieDark: dark, arksU: -1 }, holoCam(lt, D, 270, 276, 34, 44, 34, V(-8, -1, 2)), T);
  },
  retreat(lt, D, F, M, at, T) {
    const survivors = new Set([F.ARDENT, F.ESC[0], F.ESC[1], F.CALLUM]);
    const cp0 = F.ships[F.CALLUM].p;
    const toward = clamp01(lt / D);
    restFleet(F, {
      dark: (i) => !survivors.has(i),
      offset: (i) => (i === F.CALLUM ? V(-40 * toward - 20, 2 - 2 * toward, -10 * toward) : null),
    });
    placeArks(F, { hide: () => true });
    F.bgMoons.forEach((m) => (m.visible = false));
    [[4600, 500, -1400], [5600, -600, 1600]].forEach(([x, y, z], i) => { const b = F.bigs[i]; b.visible = true; b.position.set(x, y, z); b.quaternion.setFromEuler(new THREE.Euler(0.2 * i, Math.PI + 0.4 * i, 0.1)); b.scale.setScalar(4100 / F.S.bigark.len); });
    engines(F, (i) => (survivors.has(i) ? 1.5 : 0));
    F.glowL.commit(F.camera, F.size.h);
    const c = F.shipNow[F.CALLUM].p;
    F.shadow = { target: c.clone(), size: 3 };
    const cam = camS(c.clone().add(V(0.62, 0.2, -0.5)), c.clone().add(V(-4, -0.25, 0.9)), 34, 0.01, 200000);
    return { cam };
  },
  // ---- Beat 7: Meridian is holding
  escape(lt, D, F, M, at, T) {
    const go = clamp01((lt - 0.6) / D);
    const esc = new Set([F.ARDENT, F.ESC[0], F.ESC[1]]);
    restFleet(F, {
      hide: (i) => !(esc.has(i) || i === F.MERIDIAN),
      offset: (i) => (esc.has(i) ? V(-go * go * 260, 0, 0) : null),
      rot: (i, s) => (i === F.MERIDIAN ? new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.PI / 2 * ease(clamp01(lt / 6))) : null),
    });
    placeArks(F, { hide: () => true });
    F.bgMoons.forEach((m) => (m.visible = false));
    [[9000, 900, -1500], [11000, -1200, 2600], [13500, 1800, 5200]].forEach(([x, y, z], i) => { const b = F.bigs[i]; b.visible = true; b.position.set(x - lt * 6, y, z); b.quaternion.setFromEuler(new THREE.Euler(0.2 * i, Math.PI + 0.4 * i, 0.1)); b.scale.setScalar(4100 / F.S.bigark.len); });
    const cut = lt > M.static;
    engines(F, (i) => (esc.has(i) ? 1.5 + 5 * go : i === F.MERIDIAN && !cut ? 1 : 0), 1);
    // Meridian's guns: a few last bolts toward the great arks until the static
    if (!cut) for (let b = 0; b < 8; b++) { const age = (lt + b * 0.37) % 1.3; const m = F.shipNow[F.MERIDIAN].p; const tg = F.bigs[b % 3].position.clone().add(V(-1600, (hash(b) - 0.5) * 300, (hash(b + 1) - 0.5) * 300)); if (age < 0.6) F.glowL.line(m, tg, [1.0, 0.7, 0.4], 1.2, 0, 30, Math.max(0, age / 0.6 - 0.1), age / 0.6); }
    if (cut) { const e = lt - M.static; F.glowL.add(F.shipNow[F.MERIDIAN].p, [4 * Math.exp(-e * 1.5), 3.2 * Math.exp(-e * 1.5), 2.6 * Math.exp(-e * 1.5)], 14, 30 * Math.exp(-e * 0.5), 0); }
    F.glowL.commit(F.camera, F.size.h);
    const a = F.shipNow[F.ARDENT].p;
    const cam = mv(lt, D, [V(-170, 34, -230), V(120, 10, -20), 36, 0.5, 200000], [V(-230 - go * go * 200, 32, -236), V(120, 10, -20), 36, 0.5, 200000]);
    return { cam };
  },
  wrecks(lt, D) { return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { wrecks: { a: 1, u: clamp01(lt / D) } } }; },
  // ---- Beat 8: two clocks
  clocks(lt, D) {
    const u = clamp01((lt - 0.8) / (D - 2.4));
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { clocks: { a: 1, u: e, shipDay: 21 + Math.floor(19 * u), end: ss(D - 2.2, D - 1.2, lt) } } };
  },
  // ---- Beat 9: Earth orbit
  earth(lt, D, F) {
    const R = 6371 / 100;   // Earth radius in bg units (100 km)
    F.earth.scale.setScalar(R); F.earth.userData.u.uR.value = R;
    F.earth.position.set(175, -66 + lt * 0.2, -16);
    F.earth.rotation.set(0.25, 2.4 + lt * 0.004, 0.1);
    F.earth.userData.u.uExp.value = 0.5;
    // three tiny blue points braking into orbit
    const g = F.glowE; g.reset();
    for (let i = 0; i < 3; i++) {
      const u = easeO(clamp01((lt - 0.8 - i * 0.3) / 9));
      const p = V(70, 15 + i * 1.3 - u * 4, -16 + i * 2.2 + u * 12);
      const k = 4 * (1 - u) + 1.2;
      g.add(p, FLARE.map((x) => x * k), 6 + 10 * (1 - u), 0, 1);
    }
    g.commit(F.camera, F.size.h);
    const cam = camS(V(0, 0, 0), V(1, -0.04, 0), 40, 0.1, 5000);
    return { set: 'earth', cam, post: POST({ bloom: [0.35, 0.4, 0.95] }), sky: sky('earth', { sunI: 0 }), ov: { stamp: { date: '02 MAY 2173', legend: [['EARTH ORBIT', null]], a: on(lt, 0.5, D) } } };
  },
  // ---- Beat 10: Isla
  booth(lt, D, F, M, at) {
    const R = 6371 / 100;
    F.earth.scale.setScalar(R); F.earth.userData.u.uR.value = R;
    F.earth.position.set(150, -92, 112);
    F.earth.rotation.set(0.2, 4.1 + lt * 0.003, 0.05);
    F.earth.userData.u.uExp.value = 0.55;
    F.glowE.reset(); F.glowE.commit(F.camera, F.size.h);
    const conn = lt >= at('i01') - 0.05;
    const cam = mv(lt, D, [V(0, 0, 0), V(150, -30, 104), 36, 0.1, 5000], [V(0, 0, 0), V(150, -33, 106), 35, 0.1, 5000]);
    return { set: 'earth', cam, post: POST({ bloom: [0.4, 0.4, 0.95] }), sky: sky('earth', { sunI: 0 }), ov: { call: { a: on(lt, 0.4, D), state: conn ? 'CONNECTED' : 'CALLING', secs: Math.max(0, lt - at('i01')) } } };
  },
  // ---- Beat 11: the inquiry. No room, no people: the exhibit they are arguing over, a slow push in
  inquiry(lt, D, F, M, at) {
    const u = clamp01((lt - 1.2) / (D - 6));
    const hi = ss(at('q03') + 2.6, at('q03') + 3.4, lt);
    return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { record: { a: 1, u, zoom: 1 + 0.1 * ease(clamp01(lt / D)), hi }, stamp: { date: '19 MAY 2173', legend: [['BOARD OF INQUIRY', null]], a: on(lt, 0.4, 5.5) } } };
  },
  // ---- Beat 12
  newlight(lt, D, F, M, at, T) {
    const n = newLightState(lt, D, at);
    return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { newlight: n, stamp: { date: '09 JUNE 2173', legend: [], a: on(lt, 0.3, D) } } };
  },
  ours(lt, D, F, M, at, T) {
    // the same bulletin, pushed in on the telescope inset: the flares are our own drive light
    const n = { ...newLightState(30, 17.7, () => 0), a: 1, zoom: 1.7 + 0.12 * lt / D, zx: 0.74, zy: 0.28 };
    return { set: 'map', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { newlight: n } };
  },
  title(lt, D) {
    const a = ss(1.1, 1.25, lt) * (1 - ss(D - 2.2, D - 0.2, lt));
    return { set: 'none', cam: camS(V(0, 0, 0), V(1, 0, 0)), ov: { card: { a, text: 'COMMAND ROOM', size: 96, spacing: 26, black: true } } };
  },
};
function newLightState(lt, D, at) {
  return { a: 1, scope: ss(1.0, 1.6, lt), flares: clamp01((lt - 3.0) / 7.5), bloom: clamp01((lt - 8.5) / 3), line: clamp01((lt - 10.5) / 6), labelA: ss(13, 14, lt) };
}
// place the window Earth in the bg so that it is seen through the window from the camera
function placeWindowEarth(F, camPos, win, angR = 1, below = 0.6) {
  const dir = win.clone().sub(camPos).normalize();
  const D = 4000, R = D * 0.22 * angR;
  const right = new THREE.Vector3().crossVectors(dir, V(0, 1, 0)).normalize();
  F.earthW.scale.setScalar(R); F.earthW.userData.u.uR.value = R;
  F.earthW.position.copy(dir).multiplyScalar(D).addScaledVector(V(0, 1, 0), -R * below - D * 0.02).addScaledVector(right, -D * 0.04);
  F.earthW.rotation.set(0.3, 1.2, 0.1);
}

export { V, lerp, clamp01, ss, ease, easeO, rnd, hash, on, lerpV, GIANT, SUN_E, FLARE, ENG, ORANGE, placeFleet, engines, placeArks, arkSeams, sky, POST, camS, mv, battleFx, shards, resetLantern, restFleet, restArks };
