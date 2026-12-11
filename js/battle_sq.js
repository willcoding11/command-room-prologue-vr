// battle_sq.js : the battle's squadrons as pure data (battle r4, 2026-12-09, critic round 2: "there is no fight").
// Pure functions on [x, y, z] arrays (js/flight.js), so the film and node (tools/battle_sim.mjs, the flight gate) build
// exactly the same tracks, bolts, deaths and torpedoes.
//
// The fight, in battle-local time (arena coords f = toward their line, r = away from the camera side, u = up):
//   pass 1 (merge 9.4): O1 (ours, finger-four) vs T1 (their wedge) head-on in the near lane, crossing LATERALLY
//     (O1 at r +1.4 / u +0.6, T1 at r -1.4: the wingtips overlap): the formations pass through each other's plane. O2 flies high cover 3.8 u
//     above O1. In the far lane T2 climbs out toward our fleet unengaged. O1's bolts, aimed with lead at T1#3, kill it.
//   the reaction: T1's survivors break hard, climbing, toward the camera side and reverse (a 180) to get onto O1's six.
//   pass 2 (~12.6): O2 sees it and turns into them (a mirror 180: the scissors), meeting T1 head-on: both fire; T1#1
//     and our O2#3 die. O2 then extends home-ward; T1's two survivors scatter upward.
//   the ark run: O1 jinks (an S, r +-2.5) on the run-in, changes finger-four -> echelon right while lining up on ark 2's
//     spine, strafes down it (bolts on the hull profile), releases two torpedoes (they leave with the launchers' velocity:
//     Hermite paths from v0) and climbs away in a turn toward the camera side. Impact at b1, the spine snaps at b2.
// Every leader is a flight sim (flight.js simTrack: turn-rate / roll caps); wingmen fly the leader's own track a slot
// behind (formMember), with 0.02-0.03 u of station-keeping drift (0.3-0.45 Hz); our finger-four is 0.85 u.
import { add, sub, mul, dot, cross, len, norm, madd, lerp3, s5, simTrack, formMember, at as fat } from './flight.js';

export const FINGER4 = [[0, 0, 0], [-1.0, -0.05, -1.0], [-1.0, 0.05, 1.0], [-2.0, 0.1, 2.0]];   // [back, up, right] x spacing
export const ECHELON = [[0, 0, 0], [-1.0, 0, 1.0], [-2.0, 0.05, 2.0], [-3.0, 0.1, 3.0]];
const hsh = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const herm = (p0, p1, m0, m1, u) => { const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2;
  return [0, 1, 2].map((i) => p0[i] * h0 + m0[i] * h1 + p1[i] * h2 + m1[i] * h3); };
export { herm };

// C = { aw(f, r, u) -> world [x,y,z], F4, R4 (world unit arrays), holdOf(a, g, w, t) -> { p, f } (their parked Shards),
//   WEDGE, AK (the ark that dies), uTop(f) (arena u of ark AK's spine top at arena f), tHit, tSnap, SQO, BV }
export function buildBattle(C) {
  const { aw, F4 } = C, Inf = Infinity, SQO = C.SQO ?? 0.85, BV = C.BV ?? 60, AK = C.AK;
  const UP = [0, 1, 0];
  const capsT = { omMax: 1.2, kSteer: 2.2, tauOm: 0.3, g: 3.5, bankCap: 1.25, tauBank: 0.3, rollCap: 3.0, rMin: 2.5 };
  const capsO = { omMax: 1.2, kSteer: 2.2, tauOm: 0.3, g: 3.5, bankCap: 1.25, tauBank: 0.3, rollCap: 3.2, rMin: 2.5 };
  const drift = (w, t) => (w ? [0, 0.03 * Math.sin(2 * Math.PI * 0.43 * t + w * 1.7), 0.025 * Math.sin(2 * Math.PI * 0.31 * t + w * 2.9)] : [0, 0, 0]);
  const fing = (w) => { const [b, u, r] = FINGER4[w]; return [-b * SQO, u * SQO, r * SQO]; };
  const eche = (w) => { const [b, u, r] = ECHELON[w]; return [-b * SQO, u * SQO, r * SQO]; };
  // theirs: a squad leaves its row of the block in its wedge (the wingmen trail the leader's track)
  const mkT = (id, a, g, tL, route, vc, o = {}) => {
    const L = C.holdOf(a, g, 0, tL), p0 = L.p, f0 = L.f, oz = g % 2 ? 1 : -1;
    const tab = simTrack({ t0: tL, t1: 24, p0, f0, route: route(p0), speed: o.speed || [[tL, 0], [tL + 1.6, vc]], ...capsT, ...(o.caps || {}) });
    const slots = C.WEDGE.map(([d, u, r]) => [d, u, oz * r]);
    return { id, side: 1, a, g, tL, tab, slot: (w, t) => add(slots[w], drift(w, t)), fire: o.fire || [], die: [Inf, Inf, Inf, Inf] };
  };
  // ---- pass 1: O1 vs T1 (near lane), merge at (fM, tM)
  const fM = -14, tM = 9.4, vP = 7;
  const T1h = C.holdOf(AK, 1, 0, 5), T1a = C.toA(T1h.p), uT1 = T1a[2];
  const tL1 = tM - ((T1a[0] - fM) / vP + 0.8);
  const T1 = mkT('T1', AK, 1, tL1, (p0) => [aw(C.toA(p0)[0] - 4, C.toA(p0)[1], uT1), aw(fM + 4, -1.4, uT1), aw(fM, -1.4, uT1), aw(-19.5, -2.1, uT1 + 0.9), aw(-23, -5.5, uT1 + 2.4), aw(-21.5, -10.5, uT1 + 3.8),
    aw(-16, -12.2, uT1 + 4.5), aw(-6, -12.5, uT1 + 5.2), aw(6, -10, uT1 + 7), aw(20, -6, uT1 + 10), aw(40, -2, uT1 + 14)], vP,
    // r8 (critic r4 #4): T1's survivors chase O1 to the ark, easing off after 13.5 so the head-on with O1 coming out of
    // its reversal lands after the snap (in the death shot)
    { speed: [[tL1, 0], [tL1 + 1.6, vP], [+(C.t1s0 ?? 13.5), vP], [+(C.t1s1 ?? 15.5), +(C.t1v ?? 6.0)]] });
  // T1#2 breaks hard, climbing, once its leader is shot off (r8)
  { const sl0 = T1.slot, tBk = +(C.tBreak ?? 19.45); T1.slot = (w, t) => { const x = Math.max(0, t - tBk); const tau = 0.6, u = x / tau, k = u < 1 ? 2 * tau * tau * (u ** 4 / 4 - u ** 5 / 10) : x * x - tau * x + 0.3 * tau * tau; return w === 2 && x > 0 ? add(sl0(w, t), [0.5 * k, 1.2 * k, -0.9 * k]) : sl0(w, t); }; }   // a sustained pull, accel 2 ss(0, 0.6, x) (C2; a pushover inside the scene flipped its bank)
  // ---- T2: the far lane, unengaged, climbing out toward our fleet
  // r5 (critic r3 #1): T2 launches 2 s later, so it is still on the block during the pass (it was a decoy in frame)
  const T2 = mkT('T2', AK, 0, tL1 + 2.0, (p0) => { const a0 = C.toA(p0); return [aw(a0[0] - 4, a0[1] + 0.2, a0[2]), aw(a0[0] - 10, 4.8, a0[2] + 0.5), aw(a0[0] - 17, 8.5, a0[2] + 1.2), aw(-20, 10, a0[2] + 3), aw(-60, 11, a0[2] + 9), aw(-120, 12, a0[2] + 18)]; }, vP);
  // ---- ours (the arena part; the cut from the formed wide is an ellipsis)
  const uO1 = uT1 + +(C.dUO1 ?? 0.15);   // r5: nearly co-altitude with T1 (0.6 read as two layers)
  const uS = C.uTop(28) + 2.3, t0O = 7.6, fO1 = fM - vP * (tM - t0O);
  const uR = (f) => uO1 + 0.6 + (uS - uO1 - 0.6) * Math.min(1, (f + 5) / 22);
  const tE0 = +(C.tEch ?? 13.0);   // finger-four -> echelon right
  const O1 = { id: 'O1', side: 0, die: [Inf, Inf, Inf, Inf], t0: t0O,
    tab: simTrack({ t0: t0O, t1: 24, p0: aw(fO1, 1.4, uO1), f0: F4, ...capsO,
      // r5: the climb to the spine is one straight ramp from the jink (u linear in f), with a softer S: the old crest
      // pushover left ~1 u/s^2 of load, so every lateral wobble flipped the coordinated bank +-45 deg
      route: [aw(fM, 1.4, uO1), aw(-9, 1.9, uO1 + 0.3), aw(-5, 2.3, uR(-5)), aw(0.5, 0.6, uR(0.5)), aw(6, -1.6, uR(6)), aw(11, -0.5, uR(11)), aw(17, 0, uS),
        aw(22, 0, uS), aw(30, 0, uS), aw(34.5, -2, uS + 1.5), aw(36.5, -7, uS + 4), aw(34, -11.5, uS + 6.5), aw(27, -13.5, uS + 8.5), aw(16, -14, uS + 10), aw(0, -13, uS + 12), aw(-40, -10, uS + 14)],
      speed: [[t0O, vP], [9.8, vP], [10.8, 8], [12.4, 8], [13.2, 7], [15.6, 7], [16.6, 8.2]] }),
    slot: (w, t) => add(lerp3(fing(w), eche(w), s5((t - tE0) / +(C.tEchD ?? 3.5))), drift(w, t)) };   // r8: 3.5 s (the crossing wingman banked against its leader)   // r5: 2.4 s (1.6 s whipped the crossing wingman's bank)
  // O2: high cover over O1, then the scissors into T1's reversal
  const uO2 = uO1 + 3.8;
  const O2 = { id: 'O2', side: 0, die: [Inf, Inf, Inf, Inf], t0: t0O,
    tab: simTrack({ t0: t0O, t1: 24, p0: aw(fO1 - 1.5, 0.4, uO2), f0: F4, ...capsO,
      route: [aw(fM - 1.5, 0.4, uO2), aw(-9.5, 0.2, uO2 + 0.2), aw(-6.5, -3.5, uO2 + 0.5), aw(-8.5, -8.5, uO2 + 0.9), aw(-13.5, -10.6, uO2 + 1.2), aw(-20, -10.9, uO2 + 1.4), aw(-28, -11, uO2 + 1.6),
        aw(-35, -9, uO2 + 2.5), aw(-39, -2, uO2 + 4), aw(-33, 5, uO2 + 5.5), aw(-12, 6, uO2 + 6.5), aw(20, 6, uO2 + 7)],
      speed: [[t0O, vP], [12.0, vP], [+(C.o2v ?? 14.4), 8]] }),   // r8: a gentler push out of the scissors (its tail rolled 151 deg/s)
    slot: (w, t) => add(fing(w), drift(w, t)) };
  // their other squads: an orderly wave from the rows behind the front one, climbing toward our fleet
  const wave = [[AK, 2, 11.0], [AK, 3, 11.3], [AK, 4, 11.6], [AK, 5, 11.9], [AK - 1, 0, 11.8], [AK - 1, 1, 12.1], [AK + 1, 0, 12.0], [AK + 1, 1, 12.3]]
    .map(([a, g, tL]) => mkT('W' + a + g, a, g, tL, (p0) => { const a0 = C.toA(p0), sr = Math.sign(a0[1] - (a - AK) * 70 || 1) * 6;   /* outward from its own ark */ return [aw(a0[0] - 10, a0[1], a0[2] + 1), aw(a0[0] - 40, a0[1] + sr, a0[2] + 5), aw(a0[0] - 90, a0[1] + sr * 1.5, a0[2] + 9)]; }, 6.5));   // r5: a banked turn onto the climb
  const S = { O1, O2, T1, T2 }, list = [O1, O2, T1, T2];
  // r5 (critic r3 #5): every ship banks from its OWN acceleration (formMember); their Shards hold the rack heading until
  // 2.5 u/s (no yawing in place at launch)
  const mem = (s, w, t) => formMember(s.tab, t, (tt) => s.slot(w, tt), { vNose: s.side ? [2.5, 2.0] : [0.5, 1.0], g: 3.5, bankCap: 1.45, bankWin: +(C.bankWin ?? 0.5) });
  const launched = (s, t) => (s.side ? t >= s.tL : t >= s.t0);
  // ---- fire: windows [a, b, target squad, target member, kill-after]. Bolts every 0.2 s from each live shooter, aimed
  // with lead at the target member (two iterations); scattered 0.5-1.1 u (misses that whip past) except the first bolt
  // arriving after kill-after: dead on, and the target dies on its arrival (+0.03 s). Deaths follow the bolts.
  O1.fire = [[8.85, 9.5, 'T1', 3, +(C.kT13 ?? 9.33)], [+(C.kO1a ?? 19.0), +(C.kO1b ?? 19.6), 'T1', 0, +(C.kO1 ?? 19.3)]];   // r8: O1 kills T1#0 head-on in the death shot
  // r5 (critic r3 #4): the trade split into two readable beats 0.55 s apart: O2 kills first, T1 answers as it goes past
  // (on O2#2, the far wingman: not 2 u from the lens)
  T1.fire = [[8.95, 9.4, 'O1', 1, Inf], [12.4, 12.95, 'O2', 2, 12.75], [14.2, 15.0, 'O1', 3, Inf]];   // r8: long-range misses whip past O1 on its run
  O2.fire = [[12.0, 12.6, 'T1', 1, 12.2]];
  const bolts = [];
  // resolve in time order (a death can stop a later window's shooter)
  const wins = []; for (const s of list) for (const [a, b, tg, wT, kAt] of s.fire) wins.push({ s, a, b, tg, wT, kAt });
  wins.sort((x, y) => x.a - y.a);
  for (const W of wins) {
    const s = W.s, o = S[W.tg]; let killed = false;
    const shots = [];
    for (let w = 0; w < 4; w++) for (let tf = W.a + w * 0.05; tf <= W.b; tf += 0.2) shots.push([tf, w]);
    shots.sort((x, y) => x[0] - y[0]);
    for (const [tf, w] of shots) {
      if (tf >= s.die[w]) continue;
      const m = mem(s, w, tf), mz = madd(m.p, m.f, (s.side ? 0.53 : 0.82) * 0.55);
      let wT = W.wT; if (tf + 0.3 >= o.die[wT]) wT = [0, 1, 2, 3].find((k) => o.die[k] > tf + 0.3) ?? 0;
      let tA = tf + len(sub(mem(o, wT, tf).p, mz)) / BV; for (let it = 0; it < 2; it++) tA = tf + len(sub(mem(o, wT, tA).p, mz)) / BV;
      const tgt = mem(o, wT, tA).p, aim = !killed && wT === W.wT && tA >= W.kAt;
      const k = hsh(tf * 13.1 + w * 7.7 + (s.side ? 3 : 0)), over = s.side && W.a === 14.2;   // r9 (critic r5 #5): the strafe misses go OVER and past O1 (seen from the strafe lens)
      const sc = aim ? [0, 0, 0] : over ? add(mul(UP, 1.2 + 0.6 * hsh(k)), mul(C.R4, 1.5 * (hsh(k * 3.1) - 0.5))) : mul(norm([hsh(k * 3.1) - 0.5, hsh(k * 5.3) - 0.5, hsh(k * 7.9) - 0.5]), 0.5 + 0.6 * hsh(k * 9.7));
      const hp = add(tgt, sc), dir = norm(sub(hp, mz)), dist = len(sub(hp, mz));
      bolts.push({ t0: tf, p0: mz, dir, dist, side: s.side, tHit: tf + dist / BV, kill: aim });
      if (aim) { killed = true; o.die[wT] = tf + dist / BV + 0.03; }
    }
  }
  // ---- the ark run: strafe bolts on the hull profile (never in mid-air), the two torpedoes
  const ark = [];
  for (let w = 0; w < 4; w++) for (let tf = 13.6 + w * 0.05; tf <= 15.0; tf += 0.2) {
    if (tf >= O1.die[w]) continue;
    const m = mem(O1, w, tf), mz = madd(m.p, m.f, 0.45), a0 = C.toA(m.p), fh = a0[0] + 5 + 2 * hsh(tf * 3 + w), rh = a0[1] + (hsh(tf * 7 + w) - 0.5) * 1.6;
    const hp = aw(fh, rh, C.uTop(fh) - 0.05 - 0.15 * Math.abs(rh)), dist = len(sub(hp, mz));
    ark.push({ t0: tf, p0: mz, dir: norm(sub(hp, mz)), dist, side: 0, tHit: tf + dist / BV, hitP: hp });
  }
  const tHit = C.tHit, tRel = tHit - 1.4;
  const hitP = [aw(27.5, -1.6, C.uTop(27.5) - 0.2), aw(29, -0.6, C.uTop(29) - 0.2)];
  const torps = [1, 2].map((w, k) => { const m = mem(O1, w, tRel), h = 1 / 240, v0 = mul(sub(mem(O1, w, tRel + h).p, mem(O1, w, tRel - h).p), 1 / (2 * h));
    const r0 = madd(m.p, m.up, -0.12), Tt = tHit - tRel, d = sub(hitP[k], r0), dist = len(d);
    return { w, tRel, tHit, r0, v0, hitP: hitP[k], m0: mul(v0, Tt), m1: mul(norm(d), dist * 1.3) }; });
  const torpAt = (T, t) => { const u = (t - T.tRel) / (T.tHit - T.tRel); return herm(T.r0, T.hitP, T.m0, T.m1, Math.max(0, Math.min(1, u))); };
  return { S, list, wave, mem, launched, bolts, ark, torps, torpAt, tM, fM, uT1, uO1, uO2, uS, tE0, BV };
}
