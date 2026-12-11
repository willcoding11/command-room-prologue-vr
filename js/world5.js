// world5.js : the v5 world as a pure function of film time T. Fleet of 12 flagships (warp arrivals, belly deployment,
// docked cruisers released), 31 arks (rise, approach, the lone ark), the battle (dogfight groups, deaths), the defeat.
// Shots (film5.js SHOTS5) ask for poses and call draw() with the camera position so far effects can be culled.
import * as THREE from 'three';
import { vacuumBlast, wreckFX, wreckShooters } from './vfx.js';
import { barrage } from './shield.js';
import { fighterLocal } from './bay5.js';
import { pathV3 } from './arrive3.js';
import { bspline, kinTrack, at as fat, lerp3, s5, formMember } from './flight.js';
const Q0 = (k, d) => (typeof location !== 'undefined' && new URLSearchParams(location.search).get(k)) || d;   // preview-only URL overrides
import {
  explode, shieldHit, hullHit, bolts, burstTimes, poseOf, weave, warpIn, warpOut, launchPose, formationSlot,
  flagshipDeath, shardDeath, fighterDeath, engineGlow, hash, ease, easeO, clamp01,
} from './battle.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const FS = 2.2;                         // fighters and Shards are drawn 2.2x real size so they read on screen
const X = V(1, 0, 0), UP = V(0, 1, 0);
const NOP = { add() {} }, NOFX = { fire: NOP, smoke: NOP, bolts: NOP, chunks: NOP, stones: NOP };
const qYaw = (a) => new THREE.Quaternion().setFromAxisAngle(UP, a);

export function buildWorld(F, TL) {
  const S = F.S, LEN = (r) => S[r].lengthM / 100;
  const Lc = LEN('carrier'), Lr = LEN('cruiser'), fl = LEN('fighter') * FS, sl = LEN('arksfighter') * FS, al = LEN('ark');
  const shot = (id) => TL.shots.find((s) => s.id === id);
  const st = (id) => shot(id).start;
  const mk = (id, m) => shot(id).start + (shot(id).marks[m] ?? 0);
  const W = { Lc, Lr, fl, sl, al, st, mk };

  // ---------------- the 12 flagships: a loose wall facing +X (toward the arks / the giant)
  const rows = [34, 0, -34], cols = [-126, -42, 42, 126];
  const grid = [];
  rows.forEach((y, r) => cols.forEach((z, c) => grid.push(V((r === 1 ? 16 : 0) + (hash(r * 7 + c) - 0.5) * 36, y + (hash(r * 3 + c * 5) - 0.5) * 8, z))));
  const order = [6, 5, 2, 9, 4, 7, 1, 10, 3, 8, 0, 11];          // Ardent = 6 (middle row, right centre), Meridian = 5
  const A0 = grid[6].clone();
  const NAMES = ['Ardent', 'Meridian', 'Halcyon', 'Bastille', 'Kestrel', 'Orison', 'Tamsin', 'Varuna', 'Ione', 'Sabre', 'Corvid', 'Lumen'];
  // restructure (2026-12-09, user): five flagships (Ardent, Meridian, Halcyon, Bastille, Kestrel), ~24 fighters each
  W.NC = 5;
  W.C = order.slice(0, W.NC).map((g, k) => ({ k, name: NAMES[k], p: grid[g].clone().sub(A0), dir: V(1, 0, (hash(k * 5) - 0.5) * 0.12).normalize() }));
  W.C.forEach((c) => { c.q = new THREE.Quaternion().setFromUnitVectors(X, c.dir); });   // nose along the arrival line
  W.ARDENT = 0; W.MERIDIAN = 1; W.HALCYON = 2;
  // arrival times (the snap): Ardent alone first, then a ragged volley
  // s04 v2: an accelerating volley, 0.6 s .. 5.75 s into 'arrivals' (gaps 1.1 s -> 0.25 s); v1: [0, 1.0, 2.3, ... 6.5]
  const arr = [0, 0.9, 2.3, 3.4, 4.3];   // restructure: five ships (was twelve, 0.6 .. 6.0)
  W.C.forEach((c, k) => { c.tA = k === 0 ? mk('warp1', 'snap') : st('arrivals') + arr[k]; });
  // deployment: doors at tD, fighters from tD + 1.8, one every 0.13 s
  // s05 v3 (9.5 s 'deploy'): Ardent's doors at +0.5 s, the rest of the fleet's between +0.6 and +2.2 s (so every
  // flagship is launching in the wide from 6.0 s); was +0.4 / +2.0..+5.2 s
  // s05 v4 (10.5 s): c.tD = start of the bay sequence (js/bay5.js SEQ: strobes, bolts, doors 1.85-3.35, cradles lower
  // from 3.0, waves of four released every 0.4 s from 3.9). Ardent at the cut; the rest 1.4-3.2 s later, so every
  // flagship is launching in the wide (6.2-9.7). v3: Ardent +0.5, others +0.6..+2.2
  // s05 v5 (13.0 s): the others 0.3-1.0 s after Ardent, so every block has settled (TPL_END 4.2 s) before the cut
  W.C.forEach((c, k) => { c.tD = st('deploy') + (k === 0 ? 0 : 0.2 + hash(k * 13) * 0.3); });   // s05 v6: 14.0 s, 1.2x slower bay (all settled by ~13.6)
  W.NF = 24;   // restructure: 24 fighters per flagship (bay rows 0-5 of 10)
  // carrier deaths in the defeat: [carrier, time, half-pair, seed]
  const b0 = st('beaten');
  // v5.3 shields: the first two deaths are timed so their shield failure plays on screen (beaten: 'first' 0-5.4, 'halcyon' 5.4-10.6)
  W.deaths = [[4, b0 + 4.0, 0, 3], [2, b0 + 9.4, 1, 5], [3, b0 + 12.6, 2, 8]].map(([k, t, pair, seed]) => ({ k, t, pair, seed }));
  W.deathOf = (k) => W.deaths.find((d) => d.k === k);

  // ---------------- the arks: 31 spindles. far (rising out of the giant's glare) -> hold (a wall facing us)
  const GD = V(0.86, -0.08, 0.5).normalize();
  W.ARK = [];
  W.NA = 7;   // restructure: seven arks (was 31), each launching 25 fighters
  for (let i = 0; i < W.NA; i++) {
    const hold = V(430 + hash(i * 3.1) * 420, (hash(i * 5.7) - 0.5) * 260, -40 + (i - 15) * 30 + (hash(i * 7.3) - 0.5) * 20);
    const far = hold.clone().addScaledVector(GD, 2600 + hash(i) * 900).add(V(0, -900 - hash(i * 2) * 500, 0));
    W.ARK.push({ i, hold, far, q: qYaw(Math.PI + (hash(i * 9) - 0.5) * 0.25).multiply(new THREE.Quaternion().setFromAxisAngle(X, (hash(i * 4) - 0.5) * 0.6)), ph: hash(i * 2.2) });
  }
  // morse v2 (2026-12-08, user): the arks come in, slow down and stop in front of the fleet, at the fleet's height, in an
  // organized lineup facing us: two staggered rows (16 + 15) across the fleet's heading (s04/s05 F04), ARK_D ahead of
  // Ardent. 'far' (where they rise from, contacts) is unchanged; only the destination moved (was a ragged wall).
  {
    const F4 = V(0.86, 0, 0.5).normalize(), R4 = F4.clone().cross(V(0, 1, 0)).normalize(), A0 = W.C[0].p;
    const SP = 78, DH = 650, RS = 70;
    W.ARK_FACE = new THREE.Quaternion().setFromUnitVectors(X, F4.clone().negate());
    W.F4A = F4.clone(); W.ARK_FAR = 9000; W.ARK_T0 = 6;   // contacts r2: the straight approach starts 9000-11500 ahead, 6 s before contacts
    W.ARK.forEach((a, i) => {
      // restructure: three in front (the lone ark is the middle one), four behind in the gaps
      // emerge r3 (2026-12-09, user: tidy, deliberate): one straight line abreast, evenly spaced, all level (was 3 + 4 rows)
      const off = (i - (W.NA - 1) / 2) * +(W.Q ? W.Q('arkSP', 70) : 70);
      a.hold = A0.clone().addScaledVector(F4, DH).addScaledVector(R4, off).setY(A0.y);
    });
  }
  W.LONE = shot('loneark') ? 1 : -1;   // 2026-12-09 (user): why-we-fight removed -> no lone ark (-1) while 'loneark' is out of the timeline. restructure: the front row's middle of three   // morse v2: the front row's middle (was 15 with a hand-set hold)

  // ---------------- the battle: dogfight groups between the fleet and the arks
  const tB = st('battle'); W.tBattle = tB;
  W.tB = tB;
  W.groups = [];
  for (let g = 0; g < 44; g++) {
    const near = W.C[g % W.NC];
    const c = near.p.clone().add(V(20 + hash(g * 3) * 120, (hash(g * 5) - 0.5) * 50, (hash(g * 7) - 0.5) * 90));
    W.groups.push({ c, R: 7 + hash(g * 11) * 14, seed: 100 + g * 17, speed: 0.75 + hash(g * 13) * 0.5 });
  }
  // Magpie's own fight, right off Ardent's bow (hero group 0)
  W.groups[0] = { c: W.C[0].p.clone().add(V(36, 4, 10)), R: 9, seed: 7, speed: 0.9 };
  // every fighter / shard gets a group, a role in it and a death time
  W.fighters = [];
  W.C.forEach((c, k) => { for (let i = 0; i < W.NF; i++) {
    const id = k * W.NF + i, g = k === 0 && i < 8 ? 0 : 1 + Math.floor(hash(id * 1.37) * 43);
    let die = Infinity;
    const h = hash(id * 3.71);
    if (h < 0.08) die = tB + 2 + hash(id) * 15;                                   // lost in the battle
    else if (h < 0.62) die = b0 + 0.5 + hash(id * 1.9) * 20;                      // cut down in the defeat
    W.fighters.push({ id, k, i, g, lag: 0.25 + hash(id * 5.1) * 1.6, off: V(hash(id) - 0.5, hash(id + 0.4) - 0.5, hash(id + 0.8) - 0.5).multiplyScalar(2.2), die });
  } });
  W.CALLUM = 3; W.PREE = 2;
  W.fighters[W.PREE].die = b0 + 16.3; W.fighters[W.CALLUM].die = Infinity;
  for (let i = 0; i < 8; i++) if (i !== W.PREE) W.fighters[i].die = i === 5 ? b0 + 9.5 : Infinity;
  W.shards = [];
  W.NS = 24;   // 2026-12-09 (user): six squads of four per ark (was 25)
  for (let j = 0; j < W.NA * W.NS; j++) {
    const a = Math.floor(j / W.NS), g = j < 6 ? 0 : 1 + Math.floor(hash(j * 2.93) * 43);
    let die = Infinity; const h = hash(j * 4.1);
    if (h < 0.3) die = tB + 1.5 + hash(j * 1.7) * 16; else if (h < 0.4) die = b0 + hash(j) * 20;
    if (j < 6) die = j === 1 ? tB + 6.5 : j === 3 ? tB + 9.8 : die;
    W.shards.push({ j, a, g, lag: hash(j * 6.3) * 1.4, off: V(hash(j + 3) - 0.5, hash(j + 3.4) - 0.5, hash(j + 3.8) - 0.5).multiplyScalar(2.6), die, tl: tB - 0.6 + hash(j * 8.1) * 2.6 });
  }

  // ======================================================================= poses
  // flagship k: { visible, p, q, stretch, warp }
  W.carrier = (k, T, fx) => {
    fx = fx || NOFX;
    const c = W.C[k];
    let p = c.p.clone(), q = c.q.clone(), stretch = 1, vis = true, glow = 0, opacity = 1;
    // s01 v5 / s02 v2 / s03: Ardent does not stop; it cruises on through shot 1, the passby (shot 2) and 'heading'
    // (shot 3), whose cameras ride relative to the ship. At the cut to 'arrivals' (shot 4, a new wide set-up) it is back
    // at its rest point c.p, as shots 4+ expect (the fleet layout is built around it).
    // s05 v3: through 'deploy' the fleet holds exactly where 'arrivals' left it (s04's formation and heading at the
    // giant, at rest), so the high wide matches s04's end; from 'talk' on (a new set-up) everyone is on c.p / c.q
    // contacts v1 (2026-12-08, user): the s05/talk formation holds through contacts, morse and debate (no snap after talk);
    // from 'loneark' on (Meridian's lone-ark path and the battle are built on c.p) everyone is on c.p / c.q as before
    if (T >= st('deploy') && T < st('moonsmove') && !(W.deathOf(k) && T >= W.deathOf(k).t - 4)) {   // loneark v2: held through loneark + shot too
      if (!W.P05) W.P05 = [];
      if (!W.P05[k]) { const e = W.carrier(k, st('deploy') - 1e-4, null); W.P05[k] = { p: k === 0 ? c.p.clone() : e.p.clone(), q: W.Q04.clone() }; }
      return { visible: true, p: W.P05[k].p.clone(), q: W.P05[k].q.clone(), stretch: 1, glow: 0, opacity: 1 };
    }
    if (k > 0 && T < st('deploy')) {
      // s04 v3: every flagship arrives with the approved shot-1 warp (light-trail line, no flash, no rings) into its slot
      // of a shot-only formation around Ardent (W.S04, all parallel to Ardent's heading), dropping into cruise alongside
      // it (they brake with it). At the cut to 'deploy' (a new set-up) they are on their usual rest points c.p again.
      const f = W.F04, a = T - c.tA, Vc = 0.28 * Lc, slot = W.slot04(k, T);
      const w = warpIn(fx, T, c.tA, slot.addScaledVector(f, -Vc * a), f, Lc, 20 + k, { v3: true });
      if (!w.visible) return { visible: false };
      p = w.p; q = W.Q04.clone(); stretch = w.stretch; glow = w.glow; opacity = w.opacity ?? 1;
    } else if (T < c.tA + 3 || (k === 0 && T < st('arrivals'))) {
      const w = warpIn(fx, T, c.tA, c.p, c.dir, Lc, 20 + k, { v3: k === 0 });
      if (!w.visible) return { visible: false };
      p = w.p; stretch = w.stretch; glow = w.glow; opacity = w.opacity ?? 1;
    } else if (k === 0 && T < st('deploy')) { p = W.ardent04(T); q = W.Q04.clone(); }
    // the escape: Ardent turns for home along a banked arc (nose always along the motion) and jumps
    if (k === 0 && T > st('escape') + 1.0) {
      const e = W.escapeAt(T);
      p = e.p; q = e.q;
      W.home = { p: p.clone(), q: q.clone(), dir: X.clone().applyQuaternion(q) };
      if (T > mk('warp', 'charge') - 0.01) {
        const H = W.homeAt();
        const o = warpOut(fx, T, mk('warp', 'charge'), H.p, H.dir, Lc, 77, { charge: mk('warp', 'jump') - mk('warp', 'charge') });
        if (!o.visible) return { visible: false, dist: o.dist };
        return { visible: true, p: o.p, q: H.q, stretch: o.stretch, glow: 1, dist: o.dist, charge: o.charge };
      }
    }
    const d = W.deathOf(k);
    if (d && T >= d.t + 3.2) return { visible: false, dead: true, p, q };
    return { visible: vis, p, q, stretch, glow, opacity };
  };
  // s04: 'arrivals' opens on a new set-up, so Ardent is re-based there (unseen): it enters the shot still cruising
  // (0.28 len/s) and brakes evenly to a halt exactly on its rest point c.p by the cut to 'deploy' (zero speed there)
  // s04 v3: in this shot only the fleet heads straight at the gas giant (its horizontal bearing, film.js GIANT
  // (0.86, -0.08, 0.5)), ~30 deg off the shared fleet heading; at the cut to 'deploy' everyone is back on c.p / c.q
  W.F04 = V(0.86, 0, 0.5).normalize();
  W.Q04 = new THREE.Quaternion().setFromUnitVectors(X, W.F04);
  W.ardent04 = (T) => {
    const c = W.C[0], D4 = st('deploy') - st('arrivals'), u = clamp01((T - st('arrivals')) / D4), Vc = 0.28 * Lc;
    return c.p.clone().addScaledVector(W.F04, -Vc * D4 / 2 * (1 - u) * (1 - u));
  };
  // s04 v3: the shot-only formation, [forward, up, right] from Ardent in its heading frame, by arrival order (k = 1..11):
  // pairs on both flanks, from beside Ardent back to near the camera (laid out so all twelve stay in the long-lens frame)
  // v4: a symmetric V seen from high above (mirrored pairs, arrival order alternating sides, the last one in the middle behind)
  W.S04 = [null, [-10, 0, -44], [-10, 0, 44], [-30, 3, 96], [-30, 3, -96], [-24, 2, -90], [-24, 2, 90], [-62, 12, 60],
    [-62, 12, -60], [-50, 3, -160], [-50, 3, 160], [-74, 18, 0]];
  W.slot04 = (k, T) => {
    const f = W.F04, r = f.clone().cross(V(0, 1, 0)).normalize(), [x, y, z] = W.S04[k];
    return W.ardent04(T).addScaledVector(f, x).add(V(0, y, 0)).addScaledVector(r, z);
  };
  // s04 v2 (unused since v3): the warp target that makes a shot-1 arrival (pathV3: drop-out into a 0.28 len/s cruise) end at rest on c.p
  // at st('deploy'): uniform braking from cruise starting 0.8 s after the drop-out
  W.brakedStop = (k, T) => {
    const c = W.C[k], Te = st('deploy'), Vc = 0.28 * Lc, Tb = Math.min(c.tA + 0.8, Te - 0.5);
    const g = (t) => (t < Tb ? 0 : t < Te ? (t - Tb) ** 2 / (2 * (Te - Tb)) : (Te - Tb) / 2);
    return c.p.clone().addScaledVector(c.dir, -Vc * g(T) - pathV3(Te - c.tA, Lc).s + Vc * g(Te));
  };
  // the escape arc: heading turns 2.6 rad (ease), speed ramps up; position = integral of speed * heading (so the ship
  // only ever moves where its nose points), bank into the turn; it keeps flying the final heading until the jump
  const ESC = (() => {
    const t0 = st('escape') + 1.0, t1 = mk('warp', 'charge'), n = 400, pts = [];
    let p = W.C[0].p.clone();
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n, u = clamp01((t - t0) / 8.5);
      const yaw = ease(u) * 2.6, sp = 0.6 + 3.2 * ss(0, 0.6, u);
      const fwd = X.clone().applyQuaternion(W.C[0].q).applyAxisAngle(UP, yaw);
      const turn = 2.6 * 6 * u * (1 - u) / 8.5;                 // yaw rate -> bank
      pts.push({ t, p: p.clone(), fwd, bank: -Math.min(0.6, turn * 1.2) });
      p.addScaledVector(fwd, sp * (t1 - t0) / n);
    }
    return { t0, t1, pts };
  })();
  W.escapeAt = (T) => {
    const { t0, t1, pts } = ESC, f = clamp01((T - t0) / (t1 - t0)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i;
    const a = pts[i], b = pts[i + 1], fwd = a.fwd.clone().lerp(b.fwd, u).normalize(), bank = a.bank + (b.bank - a.bank) * u;
    const up = UP.clone().applyAxisAngle(fwd, bank), z = fwd.clone().cross(up).normalize(), y = z.clone().cross(fwd);
    return { p: a.p.clone().lerp(b.p, u), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, y, z)) };
  };
  W.homeAt = () => { const e = W.escapeAt(ESC.t1); const q = new THREE.Quaternion().setFromUnitVectors(X, X.clone().applyQuaternion(e.q).setY(0).normalize()); return { p: e.p, q, dir: X.clone().applyQuaternion(q) }; };
  W.cmat = (k, T) => { const c = W.carrier(k, T, null); return new THREE.Matrix4().compose(c.p || W.C[k].p, c.q || W.C[k].q, V(1, 1, 1)); };

  // fighter pose (world) for fighter f at T; null if not launched / dead
  const slot = (i) => formationSlot(i);
  // s05 v3: a launched fighter banks into its turn as it peels off (roll about its nose toward the turn; nose-first
  // heading unchanged), level again once it settles in its slot
  W.formPose = (f, T, H) => {
    const r = formPose0(f, T, H); if (!r || r.a < 0.9 || r.a > 0.9 + 3.6) return r;
    const dt = 0.05, pa = formPose0(f, T - dt, H), pb = formPose0(f, T + dt, H); if (!pa || !pb) return r;
    const acc = pb.p.clone().add(pa.p).addScaledVector(r.p, -2).divideScalar(dt * dt), side = V(0, 0, 1).applyQuaternion(r.q);
    const bank = Math.max(-1.0, Math.min(1.0, acc.dot(side) * 0.18)) * ss(0.9, 1.3, r.a);
    r.q = r.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, bank)); return r;
  };
  const formPose0 = (f, T, H) => {
    // s05 v3: launched in waves of four (one per bay lane, 0.45 s apart) 2.0 s after the doors start; was one every 0.13 s
    const c = W.C[f.k], tl = c.tD + 2.0 + Math.floor(f.i / 4) * 0.45 + (f.i % 4) * 0.05 + hash(f.id) * 0.04;
    // the launch rides on the flagship's pose: s04's formation through 'deploy', its usual mark from 'talk' on
    // s05 v6 (user: nothing pops in): through 'deploy' every fighter exists from the start, parked on its bay deck
    const inD = T >= st('deploy') && T < st('moonsmove');   // battle v1: held through the new battle too (its fighters fly by hand)   // loneark v2: held through loneark + shot too   // contacts v1: held through contacts, morse, debate   // talk v2 (2026-12-08): the fleet and the fighter blocks hold s05's end through 'talk'
    if (!inD && T < tl) return null;
    const cp = inD ? W.carrier(f.k, T, null) : c;
    // s05 v4: in 'deploy' every fighter hangs in its bay's rack, is lowered on its cradle and launched in synchronized
    // waves (js/bay5.js fighterLocal, ship frame), drawn from the start of the shot (inside the closed bay)
    if (inD) {
      const L = fighterLocal(f.i, T - c.tD), q = cp.q || c.q, p0 = cp.p || c.p;
      return { p: L.p.clone().applyQuaternion(q).add(p0), q: q.clone().multiply(L.q), fwd: L.fwd.clone().applyQuaternion(q), thr: L.thr, a: -1, local: L };
    }
    const M = new THREE.Matrix4().compose(cp.p || c.p, cp.q || c.q, V(1, 1, 1));
    return launchPose(f.i, T, tl, M, Lc, H || W.H0, inD ? W.slot05 : slot, { dropT: 0.9, flyT: 3.5 });
  };
  // s05 v3: through 'deploy' the squadrons form up in four neat blocks of ten (2 rows x 5) out beside the hull at deck
  // height, two forward and two aft, so they read from s05's high wide (formationSlot's wings sit under the hull)
  W.slot05 = (i) => {
    const b = Math.floor(i / 10) % 4, j = i % 10, side = b % 2 ? 1 : -1, fore = b < 2 ? 0.1 : -0.16;
    return V(fore - Math.floor(j / 5) * 0.034, 0.03 + (b < 2 ? 0 : 0.015), side * (0.2 + (j % 5) * 0.026));
  };
  W.H0 = null;            // set by film5 (a hangar geometry descriptor for slot maths)
  W.groupPath = (g) => weave(W.groups[g].c, W.groups[g].R, W.groups[g].seed, W.groups[g].speed);
  W.fighterPos = (f, T) => {
    const fp = W.formPose(f, Math.min(T, tB + 0.5));
    if (!fp) return null;
    if (T < tB) return fp.p;
    const gp = W.groupPath(f.g)(T - f.lag).add(f.off);
    const u = ease(clamp01((T - tB - f.lag * 0.4) / 3.2));
    return fp.p.clone().lerp(gp, u);
  };
  W.fighterPose = (f, T) => {
    if (T >= f.die) return null;
    if (T < tB) return W.formPose(f, T);
    // nose-first: orientation from the velocity of the (blended) path, banked into the turn
    const p0 = W.fighterPos(f, T); if (!p0) return null;
    const ps = poseOf((t) => W.fighterPos(f, t) || p0, T);
    if (ps.speed < 0.05) { const fp = W.formPose(f, T); return { p: p0, q: fp.q, fwd: fp.fwd, thr: 0.9 }; }
    return { p: ps.p, q: ps.q, fwd: ps.fwd, thr: 1 + 0.5 * ease(clamp01((T - tB) / 3)), up: ps.up };
  };
  // the arks
  W.arkPose = (i, T) => {
    const a = W.ARK[i];
    // contacts r2 (2026-12-09, user: they moved like fighters): huge ships. Each comes STRAIGHT at the fleet along the
    // fleet's heading from far off (ARK_FAR .. +2500, level, already facing us: no attitude change at all) and decelerates
    // over the whole approach: s = 1 - (1-u)^3 (hardest braking at the start, easing to rest with zero deceleration at the
    // stop, so they creep the last stretch like something massive). The approach runs from contacts - ARK_T0 s to a
    // stop staggered over the last 1.2 s before emerge's 'stop'.
    const t0 = st('contacts') - W.ARK_T0, t1 = mk('emerge', 'stop') - 1.2 * hash(i * 3.7);
    const uu = clamp01((T - t0) / (t1 - t0)), sA = 1 - Math.pow(1 - uu, 3);
    const Dfar = W.ARK_FAR + hash(i * 1.37) * 2500;
    let p = a.hold.clone().addScaledVector(W.F4A, Dfar * (1 - sA));
    let q = W.ARK_FACE.clone();
    if (i === W.LONE) {
      // loneark v2 (2026-12-08, user): the lone ark leaves the lineup and drifts slowly, level, toward the fleet, turning
      // its nose onto Meridian; it comes to rest halfway (eased), and holds there until the shot breaks it
      const t0 = st('loneark') + 0.6, t1 = st('loneark') + 11.0;
      const M = W.carrier(W.MERIDIAN, T, null).p || W.C[W.MERIDIAN].p;
      const tgt = W.loneTgt || (W.loneTgt = a.hold.clone().lerp(M, 0.72).setY(a.hold.y));
      if (T > t0) {
        const v = ease(clamp01((T - t0) / (t1 - t0)));
        p = a.hold.clone().lerp(tgt, v);
        const qM = new THREE.Quaternion().setFromUnitVectors(X, M.clone().sub(p).normalize());
        q = q.clone().slerp(qM, ss(0.0, 0.8, v));
      }
    }
    return { p, q };
  };
  // shards: launched from their ark at tl, then into their group
  // restructure (2026-12-09, user): the arks' own fighters stream out of the seams along their hulls ('emerge', after
  // the arks have stopped) and form a block in front of each ark's nose (5 x 5, a wall facing us), where they hold
  // (through morse, loneark, shot) until the battle's melee takes over (shots5 meleeSim spawns them from these slots).
  // Path: a cubic Hermite from a point just inside the hull (out along the local normal) to the slot (arriving along
  // the ark's forward axis), nose along the path tangent, banking gently into the curve.
  // emerge r6 (2026-12-09, critic round 2: the squads never flew AS squads (four separate curves, a w1/w2 scissor),
  // the rack drop was a 4 u/s sideways slide then a dead stop, the blocks were sheared ladders; ark b-v8 crescent hoods).
  // Each ark launches six squads of four from under its two crescent hoods (ark/b-v8). A squad waits as a column in the
  // channel under the hood (0.7 u apart along the hull). RACK RELEASE: the column drops out together, rigidly, along the
  // hood's outward-down direction (2.6 s, peak ~1.1 u/s), ending not in a stop but in a 0.35 u/s drift that dies away
  // through ignition (0.3 s). FLIGHT: ONE leader track per squad (js/flight.js kinTrack: a C2 curve + one speed curve):
  // a slow line-up (<= 1.4 u/s for ~3 s) while the three wingmen slide from the column into the wedge ON the leader's
  // track (flight.js formMember: the slot changes, the nose follows each ship's own velocity), then the formed squad
  // accelerates, flies a gentle S to its column of the block and eases to rest on a straight aligned final leg. Bank
  // from the turn rate. THE BLOCK (s05's grammar): flat, two rows (near hood's squads in front at XS, far hood's 3.4 u
  // behind), three columns 3.6 u apart (each column taken by the same q from both hoods, near first, so no squad ever
  // flies through a parked one). Cadence: te = q * 1.4 + (far hood + 0.7) + ark * 0.35, the near hood first.
  {
    const kA = al / S.ark.len, TW = 0.035, D2R = Math.PI / 180;
    W.EM_G = 3.5;   // r7: the film's 'gravity' for coordinated banks in the emerge (critic r3 #4: ~33 deg at a_lat 1.7)
    const RP = [[-8.6, 1.75], [-7.0, 1.9], [-2.5, 3.0], [1.0, 2.8], [7.0, 1.5], [15.0, 0.03]];
    const Rx = (x) => { if (x <= RP[0][0]) return RP[0][1]; for (let i = 0; i < RP.length - 1; i++) { const [x0, r0] = RP[i], [x1, r1] = RP[i + 1]; if (x <= x1) return r0 + (r1 - r0) * (x - x0) / (x1 - x0); } return 0.03; };
    // ark b-v8's hood (designs/ark/b-v8.py): x0, x1, opening angle thOpen(x) (rises toward the tip), stand-off fIn(x)
    const X0 = -4.3, X1 = -0.2;
    const env = (x) => { const a = clamp01((x - X0) / 0.7), b = clamp01((X1 - x) / 1.4); return a * a * (3 - 2 * a) * Math.sqrt(b * b * (3 - 2 * b)); };
    const thOpenAt = (x) => { const u = clamp01((x - X0) / (X1 - X0)); return 14 + 8 * u * u; };
    const fInAt = (x) => 0.985 + 0.135 * env(x);
    const LIP = { x0: X0, x1: X1, thOpen: 14, thTop: 84, fIn: 1.12, env, thOpenAt, fInAt };
    // design (x, y, z up) at angle th (deg) and radius factor f -> ark-local three coords (x, z, -y)
    const hullPt = (x, thd, f) => { const th = thd * D2R + x * TW, r = Rx(x); return V(x * kA, Math.sin(th) * r * f * 1.25 * kA, -Math.cos(th) * r * f * kA); };
    const sideTh = (sd, th) => (sd > 0 ? th : 180 - th);
    W.LIP = { ...LIP, hullPt, sideTh };
    W.ARK_RMAX = 3.0 * 1.25 * kA;
    // r7 (critic r3): release earlier (ships moving as the close opens), the hero = the centre ark (close AND wide)
    W.tEm = () => st('emerge') + +(Q0('s0etem', -1.5));
    W.HERO = +Q0('s0eca', 3);
    // r8 (critic r4 #1b): squads 5 u apart (gap 3 u = 3x the dot spacing inside a squad), the inboard column 3 u off the axis
    const XS = al * 0.5 + 11, TDROP = 2.8, TIGN = 0.3, VD = 0.25, TAU = 0.5, ROWD = 1.0, COLW = +Q0('s0colw', 3.0), COLS = +Q0('s0cols', 5.0), RIP = 0.15;
    // two speed profiles: ark 0 (seen close: a long slow line-up) and the rest (seen in the wide: shorter)
    const PROF = [
      // r7 (critic r3 #2): ONE monotone speed build (the hardest push right after ignition, no plateau-then-kick), a slow
      // join (vertical offset 0.75, over 3.8 s: wingman pitch ~10 deg, not 23); the wide profile: CAD 1.4, T 6 (2.5 s held)
      // (the close profile flies only the hero's NEAR hood: those squads 2.2 s apart; its far hood flies the wide profile)
      // r8 (critic r4 #3/#4): ONE 'early' ramp to cruise (no coast inside the build) and a 3.4 s stop (peak decel ~2.5
      // u/s^2, under the nose retros) instead of 1.8-2.2 s at up to -6.6
      { T: 7.5, CAD: +Q0('s0ecad', 2.2), keys: (Vc, T) => [[0, 0, 'snap4'], [4.0, Vc], [T - 3.4, Vc], [T, 0]], J: [0.6, 4.0], RD: 4.0, XR: 3, VZ: 0.75 },   // r9: a sharper attack ('snap4': peak accel 1.0 s after ignition; 'snap' over-rolled the wingmen)
      { T: 6.8, CAD: 1.4, keys: (Vc, T) => [[0, 0, 'snap'], [3.2, Vc], [T - 3.4, Vc], [T, 0]], J: [0.6, 4.0], RD: 3.0, R0: 1.4, XR: 3, VZ: 0.99, FLAT: 1 }];
    W.SQ_SP = 0.9; W.EM_T = { TDROP, TIGN, TFLY: PROF[0].T, PROF };
    // their wedge (the block / the battle): [depth behind the leader, up, right (squad frame; mirrored per hood)], 0.9 u
    // spacing, the tail raised. In the close they line up first in the VERTICAL plane (w1 above, w2 below: clear of the
    // hull, and a readable V from the broadside camera), then the whole formation rolls a quarter turn into the flat wedge
    // as it accelerates (a formation change on the leader's track, both wingmen rotating the same way: no crossing).
    W.WEDGE = [[0, 0, 0], [0.81, 0, 0.99], [0.81, 0, -0.99], [1.62, 0.25, 0]];
    const VWEDGE = [[0, 0, 0], [0.81, 0.99, 0], [0.81, -0.99, 0], [1.62, 0.25, 0]];
    const A3 = (v) => [v.x, v.y, v.z];
    // the drop: q(t) along D, a quintic from rest to (dist, VD, -VD/TAU) at TDROP, then the drift decaying with TAU
    // (returned relative to its asymptote, so the flight curve starts where the drift ends)
    const dropQ = (dist) => { const m = VD * TDROP / dist, n = -VD / TAU * TDROP * TDROP / dist, C = (n - 6 * m + 12) / 2, B = m - 3 - 2 * C, A = 1 - B - C;
      const qInf = dist + VD * TAU;
      return (t) => (t <= 0 ? 0 : t < TDROP ? dist * ((A + (B + C * (t / TDROP)) * (t / TDROP)) * (t / TDROP) ** 3) : dist + VD * TAU * (1 - Math.exp(-(t - TDROP) / TAU))) - qInf; };
    const t0F = TDROP + TIGN;
    W.EMT = [[], []];   // [profile][g] -> { tab (the leader's kinTrack, ark-local, t = time since the squad's release), D, qf, ... }
    for (let pi = 0; pi < 2; pi++) for (let g = 0; g < 6; g++) {
      const PR = PROF[pi], sd = g % 2 ? -1 : 1, q = Math.floor(g / 2), oz = -sd;
      const xw = (w) => -1.0 - 0.95 * w;
      const stow = (w) => hullPt(xw(w), sideTh(sd, 24), 1.03);
      const s0 = stow(0), e0 = q % 2 ? hullPt(xw(0), sideTh(sd, 8), 1.45) : hullPt(xw(0), sideTh(sd, 0), 1.26), D = e0.clone().sub(s0), dist = D.length(); D.normalize();
      const qf = dropQ(dist), P0 = s0.clone().addScaledVector(D, dist + VD * TAU);
      // the block: one column per hood (its own side, 2.4 u off the axis), three rows 3.2 u apart, the first squad to the
      // front row (later ones stop short of earlier ones: nobody flies through a parked squad, no squad crosses the ark)
      // r7 (critic r3 #1c): the block ABREAST, flanking the nose like s05: each hood's three squads side by side outward
      // (q0 inboard at 2.4, q1 5.4, q2 8.4) with a slight echelon back; no path crosses a parked squad
      const xE = XS - q * ROWD, zF = oz * (COLW + COLS * q), xA = Math.max(+Q0('s0xa', 18), xE - +Q0('s0xa2', 2));
      const P = A3(P0), lp = (a, b, u) => a + (b - a) * u;
      // the shape as smooth functions of x on evenly spaced control points (uniform B-spline knots, so the curvature has
      // no kinks): level out of the drop height over x + 2..7, the lateral move to the column between x = 8 and xA (the
      // hull has narrowed), then straight and aligned into the slot
      // r7: the lateral move spans the whole run from just past the hood (outward columns never meet the hull; the inboard
      // q0 column still waits until x = 8, where the hull has narrowed), the descent out of the drop height spans x + 1..14
      const NC = 10, C = [], XL = q === 0 ? 8 : P[0] + +Q0('s0xl', 0.5);
      for (let i = 0; i <= NC; i++) { const x = P[0] + (xE - P[0]) * i / NC;
        // r9 (critic r5 #3): the close profile swings 0.6 u toward the lens and back (sin^2 over 10 u of run): a ~30 deg
        // coordinated bank in frame (the user's 'they bank into turns' is otherwise never visible)
        const bz = pi === 0 ? oz * +Q0('s0ebz', 0) * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - P[0] - +Q0('s0ebs', 1.5)) / +Q0('s0ebl', 10)))) ** 2 : 0;
        C.push([x, P[1] * (1 - s5((x - P[0] - 1) / 13)), P[2] + (zF - P[2]) * s5((x - XL) / (xA - XL)) + bz]); }
      const T = PR.T;
      const tab = kinTrack({ t0: t0F, tPre: t0F, tEnd: t0F + T, curve: bspline(C, 4000, 5), T, ta: 1, td: 2.4,
        vKeys: (Vc) => PR.keys(Vc, T), g: W.EM_G, bankCap: 50 * D2R, tauBank: 0.3, rollCap: 2.0 });
      // per-wingman: the stowed column (depth 0.9 w on the leader's line) + its small static offset to the real channel
      // (the offset in the leader's frame at the start: forward x, up y, right z), so the nose follows its fade too
      const slot0 = [0, 1, 2, 3].map((w) => { const d = stow(w).sub(s0); return [-d.x, d.y, d.z]; });
      const dl = [0, 1, 2, 3].map(() => [0, 0, 0]);
      // the commanded formation at flight time x: the vertical wedge, rolled toward the flat wedge over PR.R
      // the roll starts as the leader passes x = 5 (the hull has narrowed: the inboard wingman clears it)
      let xr = T; for (let k = 0; k < tab.n; k++) if (tab.p[k][0] >= (PR.XR ?? 5)) { xr = k * tab.dt; break; }
      xr = Math.max(xr, PR.R0 ?? 0);   // (the wide profile: not while it is still accelerating hard)
      const roll = (x) => oz * (Math.PI / 2) * s5((x - xr) / PR.RD);
      // the vertical V (offset PR.VZ) rolls into the flat wedge (0.99 / 0.25), its radius growing with the same blend
      // (the wide profile, never seen close: straight into the flat wedge, no formation roll on top of the join)
      const cmd = PR.FLAT ? (w) => [W.WEDGE[w][0], W.WEDGE[w][1], -oz * W.WEDGE[w][2]] : (w, x) => { const [d, u, r] = VWEDGE[w], ph = roll(x), kz = w === 1 || w === 2 ? PR.VZ / 0.99 + (1 - PR.VZ / 0.99) * Math.abs(ph) / (Math.PI / 2) : 1;
        return [d, kz * (u * Math.cos(ph) - r * Math.sin(ph)), kz * (u * Math.sin(ph) + r * Math.cos(ph))]; };
      W.EMT[pi].push({ tab, D: A3(D), qf, slot0, dl, cmd, sd, q, J: PR.J, T, VZ: PR.VZ });
    }
    // a member of squad g (profile pi) at squad time t (ark-local arrays): { p, f, up, v }. The join from the column:
    // the off-axis (up / right) part leads, the depth part follows (no wingman passes another), s5 blends.
    W.emMember = (g, w, t, pi = 0) => {
      const E = W.EMT[pi][g], J0 = E.J[0], J1 = E.J[1], Jm = J0 + (J1 - J0) * 0.3;
      const bl = (tt) => s5((tt - t0F - J0) / (J1 - J0)), bd = (tt) => s5((tt - t0F - Jm) / (J1 - Jm));
      const slotAt = (tt) => { const c = E.cmd(w, tt - t0F), a0 = bl(tt), a1 = bd(tt); return [E.slot0[w][0] + (c[0] - E.slot0[w][0]) * a1, c[1] * a0, c[2] * a0]; };
      const off = (tt) => { const qq = E.qf(tt), b = 1 - bd(tt); return [E.D[0] * qq + E.dl[w][0] * b, E.D[1] * qq + E.dl[w][1] * b, E.D[2] * qq + E.dl[w][2] * b]; };
      return formMember(E.tab, t, slotAt, { off, g: W.EM_G, bankCap: 50 * D2R, vNose: [0.6, 1.2], bankWin: pi === 1 ? 0.35 : w > 0 ? +Q0('s0ebw', 0.45) : 0.2 });   // r9 (critic r5 #8e)
    };
    // r7 (critic r3 #5): the thrusters follow the squad's along-track ACCELERATION, not its speed: dark through the drop,
    // a hard flash at ignition, bright while accelerating, dim at cruise, dark when braking, low when parked
    // r8 (critic r4 #2/#3): the PLUME only (the running light is W.emCore, drawn separately and never dark in flight):
    // the ignition flash lights at td and OVERLAPS the push (it fades over 0.6 s into a push that is already building:
    // no dark frames after ignition); dark-ish while braking (the nose retros show the braking, W.emRetro); out when parked
    W.emThr = (g, t, pi = 0, K = null) => {
      const E = W.EMT[pi][g], { TDROP: td, TIGN: ti } = W.EM_T, tDone = td + ti + E.T;
      if (t >= tDone) return 0.03 + 0.09 * (1 - ss(tDone, tDone + 0.6, t));   // r9 (critic r5 #1): fades out at park (no one-frame step)
      if (t < td) return 0.03;
      const L = fat(E.tab, t), a = K ? K.aT : (L.a ?? 0);
      const fl = t < td + ti ? 0.06 + 0.9 * ss(td, td + 0.08, t) : 0.96 * (1 - ss(td + ti + 0.25, td + ti + 1.1, t));   // r9: the flash holds until the push has built
      const push = a < 0 ? Math.max(0.03, 0.2 + 0.06 * a) : 0.2 + 0.9 * clamp01(a / 2.4);   // r9: continuous at a = 0 (was a 40% step into braking)
      return Math.max(fl, push);
    };
    // the running light (core): off in the bay, on from the drop (0.4 flying, 0.45 parked)
    // r9 (critic r5 #1): continuous, and DIMMER at rest (0.40 flying -> 0.30 idling over 1.8 s): a stopped ship idles down
    W.emCore = (g, t, pi = 0) => { const E = W.EMT[pi][g], { TDROP: td, TIGN: ti } = W.EM_T, tD = td + ti + E.T; return t < 0.4 ? 0 : 0.4 - 0.1 * ss(tD - 0.3, tD + 1.5, t); };
    // the retros: two forward sprites at the nose while it brakes harder than 0.5 u/s^2
    W.emRetro = (g, t, pi = 0, K = null) => { const E = W.EMT[pi][g], { TDROP: td, TIGN: ti } = W.EM_T; if (t < td + ti || t >= td + ti + E.T) return 0;
      const a = K ? K.aT : (fat(E.tab, t).a ?? 0); return a < -0.5 ? (0.25 + 0.5 * Math.min(1, -a / 4)) * ss(0.5, 0.9, -a) : 0; };
    // r7: the flight dump of every squad (both profiles; ark-local, 120 Hz) for tools/flight_check.mjs, with what the
    // independent checks need: thr per sample, ignition, park time, the slot's depth and radial window (NOT the
    // commanded point: critic r3 #7 found that comparison circular)
    W.emDump = (teOf) => { const out = [], E = W.EM_T, t0F = E.TDROP + E.TIGN;
      [0, 1].forEach((pi) => W.EMT[pi].forEach((G, g) => { if (pi === 0 && g % 2 === 0) return; const t1 = 18.5;   // r8: through the whole scene (the wide's coverage check)
        for (let w = 0; w < 4; w++) { const S2 = [], thr = [], core = [];
          for (let t = 0; t <= t1; t += 1 / 120) { const k = W.emMember(g, w, t, pi); S2.push([+t.toFixed(4), ...k.p, ...k.f, ...k.up]); thr.push(+W.emThr(g, t, pi, k).toFixed(4)); core.push(W.emCore(g, t, pi)); }
          out.push({ name: (pi ? 'f' : 'g') + g + '#' + w, group: (pi ? 'f' : 'g') + g, scene: pi, t0: teOf(pi, g), slipFrom: t0F, slotFrom: t0F + G.J[1], ign: t0F, parkAt: t0F + G.T,
            slotDepth: [0, 0.81, 0.81, 1.62][w], slotR: w === 3 ? [0.2, 0.3] : [G.VZ - 0.02, 1.01], wantThr: 1, plume: thr, core, S: S2 }); } }));
      return out; };
    // the commanded slot point (for the formation gate)
    W.emSlot = (g, w, t, pi = 0) => { const E = W.EMT[pi][g]; return formMember(E.tab, t, (tt) => E.cmd(w, tt - t0F)).p; };
    W.EM_HULL = { RP: RP.map(([x, r]) => [x * kA, r * kA]), ys: 1.25 };
    W.shardEm = W.shards.map((sh) => {
      const j = sh.j % W.NS, a = sh.a, g = Math.floor(j / 4), w = j % 4;
      const sd = g % 2 ? -1 : 1, q = Math.floor(g / 2);                     // squads alternate hoods; three per hood
      const pi = a === W.HERO && sd < 0 ? 0 : 1, CAD = W.EM_T.PROF[pi].CAD, te = q * CAD + (sd < 0 ? 0 : CAD / 2) + a * RIP;
      return { a, g, w, sd, q, te, pi };
    });
  }
  // a Shard of the emerge (ark-local track -> world) at film time T: null before its squad's release
  W.shardHold = (s, T) => {
    const E = W.shardEm[s.j]; if (!E) return null;
    const t = T - W.tEm() - E.te; if (t < 0) return null;
    const K = W.emMember(E.g, E.w, t, E.pi), { TDROP, TIGN } = W.EM_T, tDone = TDROP + TIGN + W.EM_T.PROF[E.pi].T, done = t >= tDone;
    const A = W.ARK[s.a], qA = W.ARK_FACE;
    const pL = V(K.p[0], K.p[1], K.p[2]);
    if (done) pL.y += Math.sin((t - tDone) * 0.9 + E.g * 1.3 + s.a) * 0.04 * ss(0, 1.5, t - tDone);   // the row breathes together
    const pW = pL.applyQuaternion(qA).add(A.hold), fW = V(...K.f).applyQuaternion(qA), uW = V(...K.up).applyQuaternion(qA), zW = fW.clone().cross(uW).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fW, uW, zW));
    const thr = W.emThr(E.g, t, E.pi, K), core = W.emCore(E.g, t, E.pi), retro = W.emRetro(E.g, t, E.pi, K);
    return { p: pW, fwd: fW, q, up: uW, thr, core, retro, parked: done, emerging: !done, age: t, sd: E.sd, a: s.a, g: E.g };
  };
  W.shardPose = (s, T) => {
    if (T < W.tB + 4.4) return W.shardHold(s, T);
    if (T < s.tl || T >= s.die) return null;
    if (s.a === W.LONE) return null;
    const A = W.arkPose(s.a, s.tl);
    const side = V(0, 0, s.j % 2 ? 1 : -1);
    const launch = (t) => { const a = t - s.tl; return A.p.clone().addScaledVector(side, 3 + a * 6).add(V(-a * a * 9, (hash(s.j) - 0.5) * a * 3, 0)); };
    const path = W.groupPath(s.g);
    const gp = (t) => path(t - s.lag).add(s.off);
    const u = ease(clamp01((T - s.tl - 1.5) / 5));
    const P = (t) => launch(t).lerp(gp(t), ease(clamp01((t - s.tl - 1.5) / 5)));
    const ps = poseOf(P, T);
    return { p: ps.p, q: ps.q, fwd: ps.fwd };
  };
  return W;
}

// ======================================================================= draw everything at T (pools + fx)
// o: { cam (Vector3), near (fx cull radius), hangars: [k...], noFighters, noArks, carriersOnly, battle (bolts) }
export function drawWorld(F, W, T, o = {}) {
  if (F.fillLight) { F.fillLight.intensity = o.fill ? o.fill.i : 0; if (o.fill) F.fillLight.position.copy(o.fill.dir).multiplyScalar(100); }   // s02 v6 fill (off elsewhere)
  if (F.fillLight) { if (!F.fillLight.userData.col0) F.fillLight.userData.col0 = F.fillLight.color.clone(); F.fillLight.color.copy(o.fill && o.fill.col !== undefined ? new THREE.Color(o.fill.col) : F.fillLight.userData.col0); }   // r6: reset when a shot does not ask
  // per-shot material grades (r6, critic round 2), always reset to the bake when a shot does not ask: o.arkCol (scalar
  // or [r, g, b] x the ark's bake colour), o.arkEmi (x its emissive: the hull's glowing segment gaps), o.carrierTint
  { const am = F.S.ark.mat, cm = F.S.carrier?.mat;
    if (!am.userData.col0) am.userData.col0 = am.color.clone();
    if (am.userData.emi0 === undefined) am.userData.emi0 = am.emissiveIntensity;
    const ac = o.arkCol ?? 1; am.color.copy(am.userData.col0); if (Array.isArray(ac)) am.color.multiply(new THREE.Color(...ac)); else am.color.multiplyScalar(ac);
    am.emissiveIntensity = am.userData.emi0 * (o.arkEmi ?? 1);
    if (cm) { if (!cm.userData.col0) cm.userData.col0 = cm.color.clone(); cm.color.copy(cm.userData.col0); if (o.carrierTint) cm.color.multiply(new THREE.Color(...o.carrierTint)); } }
  const fx = F.fx, P = F.pools, cam = o.cam || V(0, 0, 0), R = o.near ?? 140, R2 = R * R;
  if (F.cowlLight) F.cowlLight.intensity = 0;   // emerge r6's bay light (the shot turns it on after drawWorld)
  if (F.fadeCarriers) F.fadeCarriers.forEach((m) => (m.visible = false));   // per-ship fade meshes (see the carrier loop)
  let nFade = 0;
  const close = (p) => p.distanceToSquared(cam) < R2;
  // flagships
  const cpos = [];
  W.C.forEach((c, k) => {
    if (o.hideCarrier && o.hideCarrier(k)) return;
    const s = W.carrier(k, T, fx);
    cpos[k] = s;
    const d = W.deathOf(k);
    // v5.3 force-field shields (shield.js): the dying flagships are worn down by a visible Shard squadron (shield hits,
    // stress, flicker, collapse), then the same fire reaches the hull; other flagships take harassing fire in the battle
    if (!o.noShields && F.shields && F.shieldN < F.shields.length && cam.distanceTo(c.p) < R * 3) {
      const tB = W.tBattle, inBattle = T > tB && T < tB + 18.4;
      if (d && T > d.t - 8.5 && T < d.t) {
        const sh = F.shields[F.shieldN++]; sh.place(c.p, c.q, W.Lc);
        const hits = barrage(F, T, { shield: sh, key: 'd' + k, shipP: c.p, shipQ: c.q, L: W.Lc, hullGeo: F.S.carrier.geo, designLen: F.S.carrier.len,
          t0: d.t - 8, tDown: d.t - 2.0, tStop: d.t - 0.3, seed: d.seed, pool: P.shard, slen: W.sl, shards: 6 });
        const fl = hash(Math.floor(T * 15) + k) > 0.42 ? 1 : 0.12;
        sh.update(T, hits, { stress: ease((T - (d.t - 7.5)) / 4), show: fl * ease((T - (d.t - 3.7)) / 0.4) * (1 - ease((T - (d.t - 2.7)) / 0.4)) * 0.6, crack: clamp01((T - (d.t - 3.0)) / 1.2) });
      } else if (!d && inBattle && s.visible) {
        const sh = F.shields[F.shieldN++]; sh.place(s.p, s.q, W.Lc);
        const hits = barrage(F, T, { shield: sh, key: 'b' + k, shipP: s.p, shipQ: s.q, L: W.Lc, hullGeo: F.S.carrier.geo, designLen: F.S.carrier.len,
          t0: tB + 1 + hash(k * 3) * 3, tDown: 1e9, tStop: tB + 18.4, seed: 40 + k, pool: P.shard, slen: W.sl, shards: 3 });
        sh.update(T, hits, {});
      }
    }
    // v5 deaths: the baked rigid-body break-up (wreck.js), its blasts at the failure events (vfx.js), and an enemy
    // Shard that visibly makes every hull hit (attack run, muzzle flash, bolt travel, impact on the hull point)
    if (d && T >= d.t - 4 && F.wreckPool?.carrier?.[d.pair]) {
      const w = F.wreckPool.carrier[d.pair], age = T - d.t;
      w.mesh.visible = true; w.mesh.position.copy(c.p); w.mesh.quaternion.copy(c.q); w.mesh.scale.setScalar(W.Lc / F.S.carrier.len);
      w.set(age); w.mesh.updateMatrixWorld();
      if (cam.distanceTo(c.p) < R * 3) { wreckFX(fx, w, age); wreckShooters(F, w, age, d.seed, V(1, 0, 0), { pool: P.shard, len: W.sl }); }
      return;
    }
    if (!s.visible) return;
    // v3 arrival: the hull fades in at its true proportions. s04 v4 fix: the fade used to swap the material of the whole
    // instanced carrier pool, so every other flagship blinked (went see-through) whenever one arrived. A fading hull is
    // now drawn as its own mesh with its own material; the pool keeps its opaque material always.
    if (s.opacity < 1) {
      if (!F.fadeCarriers) F.fadeCarriers = [];
      if (!F.fadeCarriers[nFade]) {
        const m = new THREE.Mesh(P.carrier.mesh.geometry, P.carrier.mesh.material.clone());
        m.material.transparent = true; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
        P.carrier.mesh.parent.add(m); F.fadeCarriers[nFade] = m;
      }
      const m = F.fadeCarriers[nFade++], ks = W.Lc / F.S.carrier.len;
      m.visible = true; m.position.copy(s.p); m.quaternion.copy(s.q); m.scale.set(ks * s.stretch, ks, ks); m.material.opacity = s.opacity;
    } else if (o.cutMesh && o.cutMesh.k === k) {
      // s05 v4: Ardent drawn as its own mesh with the bay's box cut out of the hull (js/bay5.js bayPlanes)
      const m = o.cutMesh.mesh, ks = W.Lc / F.S.carrier.len; m.visible = true; m.position.copy(s.p); m.quaternion.copy(s.q); m.scale.setScalar(ks);
    } else P.carrier.add(s.p, s.q, W.Lc, s.stretch);
    if (s.stretch > 1.5) return;
    // drive glow: hard on arrival, a cruise glint after
    const back = X.clone().applyQuaternion(s.q).negate(), side = V(0, 0, 1).applyQuaternion(s.q);
    const eng = o.engineFor ? o.engineFor(k, T) : k === 0 ? o.engine : 0;   // s04 v2: per-ship drive level
    const burn = eng > 1;
    const g = (0.7 + 2.5 * (s.glow || 0)) * (s.opacity ?? 1) * (k === 0 && eng && !burn ? eng : 1);
    // nozzles [side, up, size]: a cruise glint at the nacelles; burning, all six bells (measured off a rear still: the stacked nacelle bells and the two stacked centre bells)
    const NZ = burn ? [[-0.075, 0.022, 1], [0.075, 0.022, 1], [-0.075, -0.019, 1], [0.075, -0.019, 1], [0.002, 0.025, 0.8], [0.002, -0.016, 0.8]] : [[-0.075, 0.04, 1], [0.075, 0.04, 1]];
    for (const [z, yy, nk] of NZ) {
      const ep = s.p.clone().addScaledVector(back, W.Lc * 0.5).addScaledVector(side, z * W.Lc).add(V(0, yy * W.Lc, 0));
      if (!burn) { fx.fire.add(ep, W.Lc * 0.05 * Math.min(g, 1.4), [0.5 * g, 0.7 * g, 1.2 * g].map((x) => Math.min(x, 2.2)), 1, 0, 2, k); continue; }
      // s02 v7/v8: the drives burning (o.engine > 1), drawn the same from every angle (never gated on seeing the back face):
      // a small hot core at the nozzle and a soft plume that flares out, tapers and fades behind it, flickering; only a
      // mild boost when the camera looks up the nozzle
      const e = eng * nk * (s.opacity ?? 1), toCam = cam.clone().sub(ep).normalize(), va = Math.max(0, toCam.dot(back)), vis = (0.75 + 0.35 * va * va) * Math.sqrt(nk);
      const fl = (t) => 0.88 + 0.12 * Math.sin(T * 29 + t * 5 + z * 90 + yy * 137) * Math.sin(T * 17.3 + t * 2.1 + 1.3);
      const ng = o.nozzleGain ?? 1;                                                                     // s04 v3: dimmer when many ships are seen up the nozzles
      fx.fire.add(ep, W.Lc * 0.03, [0.9, 1.1, 1.6].map((x) => x * vis * ng), fl(0), 0, 2, k);           // nozzle glow
      fx.fire.add(ep, W.Lc * 0.011, [1.8, 1.9, 2.1].map((x) => x * vis * ng), fl(0.3), 0, 1.5, k + 7);   // hot core
      // layered single quads (no seams): each fades linearly from the nozzle to its tip; the short layers are narrow and
      // hot, the long ones wide and dim, so together the plume flares out and tapers off
      const PL = W.Lc * 0.06 * e;
      // s03: with the lens right beside a plume (heading rides just above the stern) the wide layers become huge cards
      // clipped hard by the hull; fade them by the camera's distance to the plume axis
      const rel = cam.clone().sub(ep), along = Math.min(PL, Math.max(0, rel.dot(back))), dAx = rel.addScaledVector(back, -along).length();
      const near = Math.min(1, Math.max(0, (dAx - 3) / 9)), nearW = near * near;
      for (const [len, wd, col, al, ph] of [
        [0.18, 0.005, [1.6, 1.7, 2.0], 0.9, 0],        // white-hot core
        [0.4, 0.013, [0.7, 0.9, 1.5], 0.5, 1],
        [0.7, 0.028, [0.35, 0.55, 1.1], 0.33, 2],
        [1.00, 0.05, [0.2, 0.32, 0.75], 0.24, 3],      // wide soft halo
      ]) {
        const tip = ep.clone().addScaledVector(back, PL * len * fl(ph + 0.7));
        fx.bolts.add(tip, ep, col, al * vis * fl(ph) * (ph >= 2 ? nearW : 0.4 + 0.6 * near), W.Lc * wd, 1.2, 1.0);
      }
      // a faint glow that widens down the plume (the flare)
      for (const [f, sz, al] of [[0.25, 0.05, 0.3], [0.5, 0.075, 0.2], [0.75, 0.1, 0.12]])
        fx.fire.add(ep.clone().addScaledVector(back, PL * f), W.Lc * sz, [0.25, 0.4, 0.9], al * vis * fl(f * 9) * nearW, 0, 0, k + 11);
    }
    // docked cruisers under the belly, released when the doors open
    if (!o.noCruisers && T > c.tA + 1.5) for (const sd of [-1, 1]) {
      const cl = (t) => { const u = ease(clamp01((t - c.tD - 0.3) / 7)), f = clamp01((t - c.tD - 0.3) / 7); return V(sd * 0.17 - 0.03 + f * f * 0.5, -0.085 - u * 0.22, sd * u * 0.2).multiplyScalar(W.Lc).applyQuaternion(s.q).add(s.p); };
      const u = ease(clamp01((T - c.tD - 0.3) / 7));
      const pp = cl(T), vv = cl(T + 0.05).sub(cl(T - 0.05));
      // nose-first: a released cruiser turns its nose along its drop-and-depart path (banked arc), never slides
      const cq = vv.lengthSq() > 1e-6 ? poseOf(cl, T).q : s.q;
      P.cruiser.add(pp, cq, W.Lr);
      if (u > 0) fx.fire.add(pp.clone().addScaledVector(back, W.Lr * 0.5), W.Lr * 0.07, [0.6, 0.85, 1.4], 1, 0, 1.5, k + sd);
    }
  });
  // hangars on the carriers the shot asks for
  (o.hangars || []).forEach((k, n) => {
    const H = F.hangars[n], s = cpos[k]; if (!H || !s || !s.visible || s.stretch > 1.2) return;
    const c = W.C[k];
    H.G.visible = true; H.G.position.copy(s.p); H.G.quaternion.copy(s.q); H.G.scale.setScalar(W.Lc);
    const open = ease((T - c.tD) / 1.8) * (1 - ease((T - c.tD - 10) / 2.5));
    H.set(open, ease((T - c.tD + 0.3) / 1.0) * (1 - ease((T - c.tD - 10.5) / 2)));
  });
  const dying = [];
  if (!o.noFighters) {
    for (const f of W.fighters) {
      if (o.only && !o.only(f)) continue;
      const fp = W.fighterPose(f, T);
      if (!fp) {
        if (T >= f.die && T < f.die + 6) { const lp = W.fighterPose(f, f.die - 0.001); if (lp && close(lp.p)) dying.push({ kind: 'beetle', lp, age: T - f.die, id: f.id, d: lp.p.distanceTo(cam), len: W.fl }); }
        continue;
      }
      P.fighter.add(fp.p, fp.q, W.fl);
      engineGlow(fx, { p: fp.p, fwd: fp.fwd }, W.fl, fp.thr, undefined, o.fighterGlow);   // s05 v3: o.fighterGlow { gain, px } for wides
    }
  }
  if (!o.noArks) {
    W.ARK.forEach((a, i) => {
      if (o.hideArk && o.hideArk(i)) return;
      if (T < W.st('contacts') - 2) return;
      const ap = W.arkPose(i, T); P.ark.add(ap.p, ap.q, W.al);
      // emerge r6 (critic round 2: the glow read as a lamp on a wall; ark b-v8 crescent hoods): the light spills from the
      // gap under each hood's rounded lip, following its rising edge (thOpen(x)) and fading where the hood closes onto the
      // hull. Three layers: a rim line of 24 small hot sprites right at the lip's edge (the brightest thing: the corona),
      // 24 softer ones in the gap (0.7), a wide outer haze every other one (0.15). On from the start of 'emerge', with a
      // flare 0.25 s before the ark's first release; o.lipGlow scales all three, o.lipSize their sizes.
      // r7 (critic r3 #6/#10): the pre-release swell is a slow one (sigma^2 0.3) at the start of the shot at the latest (the
      // release is now before the cut); the rim is a thin hot line (0.07, x2.2), the haze two smaller sprites per step
      const tF = W.tEm() + i * 0.35, fl0 = Math.exp(-((T - Math.max(tF - 0.25, W.st('emerge') + 0.25)) ** 2) / 0.3);
      const gk = (o.lipGlow ?? 1) * (0.55 * ss(W.st('emerge') - 0.4, W.st('emerge') + 0.4, T) + 0.45 * ss(tF - 0.5, tF, T) + 0.7 * fl0) * (1 - ss(W.tB + 2, W.tB + 6, T));
      if (gk > 0.01 && W.LIP) for (const sd of [1, -1]) for (let n = 0; n < 24; n++) {
        const L = W.LIP, x = L.x0 + 0.3 + (L.x1 - L.x0 - 0.6) * n / 23, ev = L.env(x); if (ev < 0.15) continue;
        const th = L.thOpenAt(x), fIn = L.fInAt(x), ls = o.lipSize ?? 1;
        const br = gk * ev * (0.85 + 0.15 * Math.sin(T * 1.3 + n * 0.7 + i));
        const pr = L.hullPt(x, L.sideTh(sd, th - 1.2), fIn + 0.01).applyQuaternion(ap.q).add(ap.p);
        fx.fire.add(pr, 0.07 * ls, [1.4 * 2.2 * br, 0.62 * 2.2 * br, 0.2 * 2.2 * br], 1, 0, 1.2, 0);
        const pw = L.hullPt(x, L.sideTh(sd, th + 1), (1 + fIn) / 2).applyQuaternion(ap.q).add(ap.p), b1 = br * 0.7;
        fx.fire.add(pw, 0.22 * ls, [1.3 * b1, 0.55 * b1, 0.16 * b1], 1, 0, 1.2, 0);
        for (const dx of [0, 0.5]) { const x2 = x + dx * (L.x1 - L.x0 - 0.6) / 23, p2 = L.hullPt(x2, L.sideTh(sd, L.thOpenAt(x2) - 6), 1.2).applyQuaternion(ap.q).add(ap.p), b2 = br * 0.09 * (o.lipHaze ?? 1);   // r8: o.lipHaze (the close's haze lit the hood rings)
          fx.fire.add(p2, 0.9 * ls, [1.3 * b2, 0.55 * b2, 0.16 * b2], 1, 0, 1.2, 0); }
      }
    });
    if (T > W.st('emerge') && !o.noShards) {
      for (const s of W.shards) {
        const sp = W.shardPose(s, T);
        if (!sp) { if (T >= s.die && T < s.die + 6) { const lp = W.shardPose(s, s.die - 0.001); if (lp && close(lp.p)) dying.push({ kind: 'shard', lp, age: T - s.die, id: s.j, d: lp.p.distanceTo(cam), len: W.sl }); } continue; }
        if (o.shardOnly && !o.shardOnly(sp)) continue;   // emerge r6: the close draws only its own hood's squads
        P.shard.add(sp.p, sp.q, W.sl * (o.shardScale ?? 1));   // emerge r3: o.shardScale = legibility cheat for wides
        engineGlow(fx, { p: sp.p, fwd: sp.fwd }, W.sl, sp.thr ?? 1, [2, 1, 0.3], sp.core === undefined ? o.shardGlow : { ...o.shardGlow, core: sp.core, coreK: 1 });   // r9: no parked gain (it stepped x1.6 at park)   // restructure: enemy engines always orange
        if (sp.retro > 0.01) { const rt = V(0, 1, 0).cross(sp.fwd).normalize();   // r8: nose retros (the braking has a visible cause)
          for (const sg of [-1, 1]) fx.fire.add(sp.p.clone().addScaledVector(sp.fwd, W.sl * 0.5).addScaledVector(rt, sg * W.sl * 0.12), W.sl * 0.05 * (0.6 + sp.retro), [2 * sp.retro * 1.2, 1 * sp.retro * 1.2, 0.3 * sp.retro * 1.2], 1, 0, 1.2 * (o.shardGlow?.px ?? 1), 0); }
        // restructure: while a Shard streams out of its ark it draws a short fading orange trail, so the swarms read as
        // streams from far off
        // emerge r2 (user): no streak trails; the squads read by their formation
      }
    }
  }
  // small-craft deaths: the nearest few get the baked break-up (thick chunks, hot edges); the rest a vacuum blast
  dying.sort((a, b) => a.d - b.d);
  const used = { beetle: 0, shard: 0 };
  for (const D of dying) {
    const vel = (D.lp.fwd || X).clone().multiplyScalar(D.kind === 'beetle' ? 2.2 : 2.0);
    const pool = F.wreckPool?.[D.kind];
    if (pool && used[D.kind] < pool.length) {
      const w = pool[used[D.kind]++];
      w.mesh.visible = true; w.mesh.position.copy(D.lp.p).addScaledVector(vel, D.age); w.mesh.quaternion.copy(D.lp.q); w.mesh.scale.setScalar(D.len / F.S[D.kind === 'beetle' ? 'fighter' : 'arksfighter'].len);
      w.set(D.age); w.mesh.updateMatrixWorld(); wreckFX(fx, w, D.age);
    } else if (D.age < 3) vacuumBlast(fx, D.lp.p, D.age, D.len * 0.45, D.id * 7 + 1, { vel, lobes: 2, sparks: 18, frags: 5, life: 0.6, flash: 0.6 });
  }
  if (o.battle) battleFire(F, W, T, cam, R, o);
}

// the shooting: only near the camera (cheap), blue bolts from our fighters at shards, amber from shards at fighters
function battleFire(F, W, T, cam, R, o) {
  const fx = F.fx, R2 = R * R;
  const t0 = W.tB + 1.0;
  W.fighters.forEach((f) => {
    if (T < t0 || T >= f.die + 0.1) return;
    const fp = W.fighterPose(f, T); if (!fp || fp.p.distanceToSquared(cam) > R2) return;
    const tg = W.shards.find((s) => s.g === f.g && (s.j + f.id) % 3 === 0) || W.shards.find((s) => s.g === f.g);
    if (!tg) return;
    const shots = burstTimes(f.id * 7 + 3, t0, Math.min(f.die, tg.die, T + 0.2), 1.1, 3, 0.07, 0.5).filter((s) => s.t > T - 1.2 && s.t <= T);
    bolts(fx, T, shots, (tt) => W.fighterPose(f, tt) || { p: fp.p, fwd: fp.fwd }, (tt) => (W.shardPose(tg, tt) || { p: fp.p.clone().addScaledVector(fp.fwd, 20) }).p,
      { speed: 9, len: 0.6, w: 0.03, col: [2, 3.5, 8], muzzle: W.fl * 0.5, miss: 3, onHit: (pt, d, ha, s) => { const sp = W.shardPose(tg, T); if (sp) shieldHit(fx, sp.p, d, ha, 0.09, s.seed); } });
  });
  // every kill is a visible shot: the killer (an enemy in the same fight, alive at that moment) fires a bolt that
  // arrives exactly at the death time at the victim's position
  const killShot = (victimP, die, killerPose, col, seed) => {
    const kp = killerPose(die - 0.6); if (!kp) return;
    const sp = 14, mz = kp.p.clone().addScaledVector(kp.fwd, 0.3), dist = mz.distanceTo(victimP), tf = die - dist / sp;
    const kp2 = killerPose(tf) || kp, m2 = kp2.p.clone().addScaledVector(kp2.fwd, 0.3);
    if (T < tf || T > die) return;
    const dd = victimP.clone().sub(m2).normalize(), L = m2.distanceTo(victimP), head = Math.min(L, (T - tf) * L / (die - tf));
    fx.bolts.add(m2.clone().addScaledVector(dd, Math.max(0, head - 0.8)), m2.clone().addScaledVector(dd, head), col, 1, 0.04, 1.8, 0.9);
    if (T - tf < 0.06) fx.fire.add(m2, 0.25, col, 1 - (T - tf) / 0.06, 0, 2.5, seed);
  };
  W.fighters.forEach((f) => {
    if (!(f.die > T && f.die < T + 1.6)) return;
    const vp = W.fighterPose(f, f.die - 0.001); if (!vp || vp.p.distanceToSquared(cam) > R2) return;
    const k = W.shards.find((s) => s.g === f.g && s.die > f.die && W.shardPose(s, f.die));
    if (k) killShot(vp.p, f.die, (tt) => W.shardPose(k, tt), [7, 2.4, 0.6], f.id);
  });
  W.shards.forEach((s) => {
    if (!(s.die > T && s.die < T + 1.6)) return;
    const vp = W.shardPose(s, s.die - 0.001); if (!vp || vp.p.distanceToSquared(cam) > R2) return;
    const k = W.fighters.find((f) => f.g === s.g && f.die > s.die && W.fighterPose(f, s.die));
    if (k) killShot(vp.p, s.die, (tt) => W.fighterPose(k, tt), [2, 3.5, 8], s.j);
  });
  W.shards.forEach((s) => {
    if (T < t0 || T >= s.die + 0.1) return;
    const sp = W.shardPose(s, T); if (!sp || sp.p.distanceToSquared(cam) > R2) return;
    const tg = W.fighters.find((f) => f.g === s.g && (f.id + s.j) % 2 === 0) || W.fighters.find((f) => f.g === s.g);
    if (!tg) return;
    const shots = burstTimes(s.j * 11 + 5, t0, Math.min(s.die, tg.die, T + 0.2), 1.3, 2, 0.1, 0.4).filter((x) => x.t > T - 1.2 && x.t <= T);
    bolts(fx, T, shots, (tt) => W.shardPose(s, tt) || sp, (tt) => (W.fighterPose(tg, tt) || { p: sp.p.clone().addScaledVector(sp.fwd, 20) }).p,
      { speed: 8, len: 0.5, w: 0.035, col: [7, 2.4, 0.6], muzzle: W.sl * 0.5, miss: 3 });
  });
}
