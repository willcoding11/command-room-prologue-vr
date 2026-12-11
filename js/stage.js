// stage.js : where the viewer is in each scene of the VR cutscene (see ../DESIGN.md).
// The film's shot functions (js/shots5.js) still run every frame (they pose the world); the film's CAMERA is not used
// for the view. v2 (Quest feedback, 2026-12-10):
//   - ONE scale for the whole piece: S world units per metre (S_VR = 36: a 32-unit flagship is 0.89 m long).
//   - The viewer never turns: one physical "forward" for the whole piece (the head's yaw when it starts). Each scene
//     puts its subject straight ahead, a little below eye level, inside a comfortable cone (+-20 deg across, -13..+9
//     deg up/down; the brief's limit is +-25 / +-15) from its first frame to its last.
//   - The camera never rotates inside a scene. It may glide: one straight line at constant speed (<= 0.3 m/s).
//   - Hard cuts (no fades): comfortable because the heading never changes.
//   - The moons scene is cut (a ripple edit: picture and sound jump from the end of 'talk' to 'contacts'; the sound
//     crossfades over 0.6 s across the join), so r02 lands 10 s earlier in VR time than in the film.
// The framing is computed, not hand-placed: autoFrame() samples the film's own posed ships (the director's instanced
// pools) across each scene and solves for the closest straight-line glide that keeps them all in the cone.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const Q = (k, d) => { const v = new URLSearchParams(location.search).get(k); return v === null ? d : +v; };
const hor = (v) => { const h = v.clone().setY(0); return h.lengthSq() > 1e-9 ? h.normalize() : V(0, 0, -1); };
export const S_VR = Q('vr_s', 36);
export const END_CUT = 1.75;   // seconds into 'battle' (its guns open at 1.8)
export const XF = 0.3;         // sound crossfade half-length at the ripple join (s)
export const CONE = { az: Q('vr_az', 20), up: Q('vr_up', 9), down: Q('vr_dn', 13), zMin: Q('vr_zmin', 0.55), vMax: Q('vr_vmax', 0.3) };   // degrees, metres, m/s
const d2r = Math.PI / 180;

// subj: which of the director's ship pools make the scene's subject ('near' keeps only instances within r units of
// an anchor; ardentHull: Ardent's nose and tail from the world, for the bay shot, which draws Ardent as a clipped
// mesh outside the pools); look: the scene's straight-ahead direction ('film' = the film camera's, horizontal, at the scene's
// start; 'f04' = the fleet's heading; 'side' = broadside to Ardent, on the film camera's side); track: what the glide
// follows ('ardent', 'subject' (the subject's centre) or none).
export function makeStages(TL) {
  const sh = (id) => TL.shots.find((s) => s.id === id);
  const st = (id) => sh(id).start;
  const B = st('battle');
  const HI = { carrier: 'hi', ark: 'hi', other: 'lo' };
  const list = [
    { id: 'warp', title: 's01 warp', from: 0, to: st('passby'), subj: { carrier: {} }, look: 'film', track: 'ardent' },
    { id: 'passby', title: 's02 passby', from: st('passby'), to: st('arrivals'), subj: { carrier: {} }, look: 'side', track: 'ardent' },
    { id: 'arrivals', title: 's04 arrivals', from: st('arrivals'), to: st('deploy'), subj: { carrier: {} }, look: 'film', track: 'ardent' },
    { id: 'bay', title: 's05 deploy: Ardent launches', from: st('deploy'), to: st('deploy') + 7.5, subj: { ardentHull: true, fighter: { near: 'ardent', r: 40 } }, look: 'side', track: 'ardent' },
    { id: 'fleet', title: 's05 deploy: the fleet forms up', from: st('deploy') + 7.5, to: st('talk'), subj: { carrier: {}, fighter: {} }, look: 'f04', track: 'subject' },
    { id: 'talk', title: 's06 "All ships accounted for."', from: st('talk'), to: st('moons'), subj: { carrier: {}, fighter: {} }, look: 'f04', track: 'subject' },
    // (s07 moons: cut from the VR version)
    { id: 'contacts', title: 's08 "Seven ships inbound."', from: st('contacts'), to: st('emerge'), subj: Q('vr_c8car', 0) ? { carrier: {}, ark: {} } : { ark: {} }, look: 'f04', track: null },
    { id: 'emerge', title: 's08e emerge: the hero ark launches', from: st('emerge'), to: st('emerge') + 6.4, subj: { ark: { near: 'hero', r: 20 }, shard: { near: 'hero', r: 45 } }, look: 'film', yaw: -120, track: null },   // -120: the sunlit hood side, the squads streaming out across
    { id: 'line', title: 's08e emerge: the squads form', from: st('emerge') + 6.4, to: st('standoff'), subj: { ark: {}, shard: {} }, look: 'film', track: null },
    { id: 'standoff', title: 's11 standoff + "All ships. Weapons free."', from: st('standoff'), to: B + END_CUT, subj: { carrier: {}, ark: {} }, look: 'f04', track: null },
  ];
  list.forEach((s, i) => { s.i = i; s.S = S_VR; s.lod = HI; });
  // the ripple edit: film time <-> VR time
  const cut0 = st('moons'), cut1 = st('contacts');
  const edl = [{ f0: 0, f1: cut0, v0: 0 }, { f0: cut1, f1: Infinity, v0: cut0 }];
  const vr = (T) => (T < cut0 ? T : T >= cut1 ? T - (cut1 - cut0) : cut0);
  const film = (t) => (t < cut0 ? t : t + (cut1 - cut0));
  const end = B + END_CUT;
  return { list, end, endV: vr(end), battle: B, edl, vr, film, cut: [cut0, cut1], at: (t) => list.find((s) => t < s.to) || list[list.length - 1] };
}

// the scene's straight-ahead direction (horizontal, world)
export function lookDir(s, W, filmCam0, T) {
  const fl = hor(filmCam0.look.clone().sub(filmCam0.pos));
  let f = fl;
  if (s.look === 'f04') f = W.F04.clone().setY(0).normalize();
  if (s.look === 'side') {   // broadside to Ardent (its posed heading), from the side the film camera is on
    const c = W.carrier(0, T, null), ax = hor(c.q ? V(1, 0, 0).applyQuaternion(c.q) : c.dir || W.C[0].dir), n = ax.clone().cross(UP).normalize();
    f = n.dot(fl) >= 0 ? n : n.negate();
  }
  const yo = Q('vr_y_' + s.id, s.yaw || 0) * d2r;   // a per-scene turn of the straight-ahead (degrees, + = to the left)
  return yo ? f.clone().applyAxisAngle(UP, yo) : f;
}

// autoFrame: samples = [{ T, pts: [Vector3...] }] (world units), f = straight-ahead (horizontal, unit), v = glide
// velocity (world units / s). Returns the eye at the scene's start, e0, so that every point at every sample is inside
// the cone, as close as possible: for a fixed depth the sideways and vertical limits are separate intervals, so a
// bisection on the depth finds the closest fit, and the eye is centred in what is left.
export function autoFrame(samples, f, v, from, S) {
  const r = f.clone().cross(UP).normalize();
  const tA = Math.tan(CONE.az * d2r), tU = Math.tan(CONE.up * d2r), tD = Math.tan(CONE.down * d2r), zMin = CONE.zMin * S;
  const A = [];   // points in the moving frame: a = p - v (T - from), as (r, u, f) components
  for (const s of samples) for (const p of s.pts) { const a = p.clone().addScaledVector(v, -(s.T - from)); A.push([a.dot(r), a.y, a.dot(f)]); }
  if (!A.length) return null;
  const fMax = Math.min(...A.map((a) => a[2])) - zMin;
  const test = (ef) => {
    let rl = -Infinity, rh = Infinity, ul = -Infinity, uh = Infinity;
    for (const [ar, au, af] of A) {
      const Z = af - ef;
      rl = Math.max(rl, ar - tA * Z); rh = Math.min(rh, ar + tA * Z);
      ul = Math.max(ul, au - tU * Z); uh = Math.min(uh, au + tD * Z);
    }
    return rl <= rh && ul <= uh ? { er: (rl + rh) / 2, eu: (ul + uh) / 2 } : null;
  };
  let ef = fMax, ok = test(fMax);
  if (!ok) {
    let lo = 0, hi = 1;
    while (!test(fMax - hi) && hi < 1e6) hi *= 2;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (test(fMax - m)) hi = m; else lo = m; }
    ef = fMax - hi; ok = test(ef);
  }
  const e0 = r.clone().multiplyScalar(ok.er).add(UP.clone().multiplyScalar(ok.eu)).addScaledVector(f, ef);
  return { e0, f: f.clone(), v: v.clone(), from };
}

// the stage's eye and straight-ahead at film time T (s.frame comes from autoFrame, made once at load)
export function placeStage(s, T) {
  const fr = s.frame;
  return { eye: fr.e0.clone().addScaledVector(fr.v, Math.max(0, Math.min(T, s.to) - s.from)), front: fr.f };
}

// where a point is in the viewer's cone (degrees): az (+ right), el (+ up), and its distance in metres
export function coneOf(p, eye, f, S) {
  const r = f.clone().cross(UP).normalize(), d = p.clone().sub(eye), z = d.dot(f);
  return { az: Math.atan2(d.dot(r), z) / d2r, el: Math.atan2(d.y, Math.hypot(z, d.dot(r))) / d2r, m: d.length() / S, z };
}
