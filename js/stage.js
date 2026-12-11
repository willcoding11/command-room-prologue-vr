// stage.js : where the viewer is in each scene of the VR cutscene (see ../DESIGN.md).
// The film's shot functions (js/shots5.js) still run every frame (they pose the world); the film's CAMERA is not used
// for the view.
// v3 (2026-12-10, after the user watched v2: "no movement", "I liked the top-down feel more", "I'm inside a ship"):
//   - ONE scale for the whole piece: S_VR = 36 world units per metre (a 32-unit flagship is 0.89 m long).
//   - A command table: you stand still above the action and look slightly DOWN onto the ships, 2-5 m away (closer in
//     the close-ups). The camera never rotates and does not ride with the ships; the ships move through the space
//     (Ardent comes at you out of the warp, passes across, the flagships arrive with momentum, fighters drop away,
//     the arks advance toward you).
//   - One heading for the whole piece (the head's yaw at the start). Every scene STARTS with its subject in front
//     (+-25 deg across, never above eye level); moving action stays inside a +-45 deg forward arc.
//   - Hard cuts. The moons scene is cut (a ripple edit; the sound crossfades over 0.6 s across the join).
// Each place is written relative to the film's own world (Ardent's rest point, the fleet heading F04, the arks'
// hold), so it follows the film if a shot's layout moves; the box test checks the framing, that the viewer is never
// inside or within 0.5 m of a hull, and that no ship is behind the giant's surface.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const Q = (k, d) => { const v = new URLSearchParams(location.search).get(k); return v === null ? d : +v; };
const hor = (v) => { const h = v.clone().setY(0); return h.lengthSq() > 1e-9 ? h.normalize() : V(0, 0, -1); };
const d2r = Math.PI / 180;
export const S_VR = Q('vr_s', 36);
export const END_CUT = 1.75;   // seconds into 'battle' (its guns open at 1.8)
export const XF = 0.3;         // sound crossfade half-length at the ripple join (s)
export const LIMITS = { startAz: 25, arcAz: 45, elUp: 5, elDown: -60, clip: 0.5 };   // degrees / metres (tests)

// core: the scene's subject for the framing checks (pool names, 'ardentHull' = Ardent from the world, near = keep
// only instances within r units of an anchor)
export function makeStages(TL) {
  const sh = (id) => TL.shots.find((s) => s.id === id);
  const st = (id) => sh(id).start;
  const B = st('battle');
  const LOD = { carrier: 'hi', ark: 'hi', other: 'lo' };
  const list = [
    { id: 'warp', title: 's01 warp: Ardent comes out of the warp and at you', from: 0, to: st('passby'), core: { ardentHull: true } },
    { id: 'passby', title: 's02 passby: Ardent passes across in front of you', from: st('passby'), to: st('arrivals'), core: { ardentHull: true } },
    { id: 'arrivals', title: 's04 arrivals: the flagships warp in and slow into formation', from: st('arrivals'), to: st('deploy'), core: { ardentHull: true } },
    { id: 'bay', title: 's05 deploy: Ardent launches', from: st('deploy'), to: st('deploy') + 7.5, core: { ardentHull: true, fighter: { near: 'ardent', r: 40 } } },
    { id: 'fleet', title: 's05 deploy: the fleet forms up', from: st('deploy') + 7.5, to: st('talk'), core: { ardentHull: true, fighter: { near: 'ardent', r: 60 } } },
    { id: 'talk', title: 's06 "All ships accounted for."', from: st('talk'), to: st('moons'), core: { ardentHull: true, fighter: { near: 'ardent', r: 60 } } },
    // (s07 moons: cut from the VR version)
    { id: 'contacts', title: 's08 "Seven ships inbound."', from: st('contacts'), to: st('emerge'), core: { ark: {} } },
    { id: 'emerge', title: 's08e emerge: the hero ark launches', from: st('emerge'), to: st('emerge') + 6.4, core: { ark: { near: 'hero', r: 20 } } },
    { id: 'line', title: 's08e emerge: the squads form', from: st('emerge') + 6.4, to: st('standoff'), core: { ark: {} } },
    { id: 'standoff', title: 's11 standoff + "All ships. Weapons free."', from: st('standoff'), to: B + END_CUT, core: { ardentHull: true, ark: {} } },
  ];
  list.forEach((s, i) => { s.i = i; s.S = S_VR; s.lod = LOD; });
  // the ripple edit: film time <-> VR time
  const cut0 = st('moons'), cut1 = st('contacts');
  const edl = [{ f0: 0, f1: cut0, v0: 0 }, { f0: cut1, f1: Infinity, v0: cut0 }];
  const vr = (T) => (T < cut0 ? T : T >= cut1 ? T - (cut1 - cut0) : cut0);
  const film = (t) => (t < cut0 ? t : t + (cut1 - cut0));
  const end = B + END_CUT;
  return { list, end, endV: vr(end), battle: B, edl, vr, film, cut: [cut0, cut1], at: (t) => list.find((s) => t < s.to) || list[list.length - 1] };
}

// the viewer's place in a scene: a fixed eye (world units) and the straight-ahead direction (horizontal). Knobs for
// tuning on a headset: ?vr_<id>_x / _y / _z add metres (forward / up / right of the scene's straight-ahead),
// ?vr_<id>_yaw turns it (degrees, + = left).
export function placeStage(s, W) {
  if (s.place) return s.place;
  const A0 = W.C[0].p.clone(), F4 = W.F04.clone().setY(0).normalize(), R4 = F4.clone().cross(UP).normalize();
  const fleet = (al, la, y) => A0.clone().addScaledVector(F4, al).addScaledVector(R4, la).add(V(0, y, 0));   // fleet frame (units)
  const look = (C, f, pitch, m) => C.clone().addScaledVector(f, -m * S_VR * Math.cos(pitch * d2r)).add(V(0, m * S_VR * Math.sin(pitch * d2r), 0));
  const rot = (f, deg) => f.clone().applyAxisAngle(UP, deg * d2r);
  const dirA = hor(W.C[0].dir), perpA = UP.clone().cross(dirA).normalize();   // Ardent's arrival line, and its sunlit side
  let eye, f;
  switch (s.id) {
    case 'warp':      // ahead on Ardent's arrival line, looking back down it, 1 m above: the streak comes straight at
      // you out of the dark, snaps into the ship 3 m ahead and below, and the ship keeps coming (to 1.8 m)
      f = dirA.clone().negate(); eye = A0.clone().addScaledVector(dirA, 117).add(V(0, 35, 0)).addScaledVector(perpA, -20); break;
    case 'passby':    // beside the line on the sunlit side, 0.8 m up: Ardent passes across from the right to the left
      f = perpA.clone().negate(); eye = A0.clone().addScaledVector(dirA, 70).add(V(0, 30, 0)).addScaledVector(perpA, 75); break;
    case 'arrivals': {  // the table from the sunlit flank, 22 deg down: the four flagships warp in and slow into the wedge
      f = rot(R4, 20); eye = look(fleet(-15, 0, 0), f, 22, 5.0); break;
    }
    case 'bay':       // just off Ardent's bow, slightly above: its fighters drop out underneath and fly off
      f = F4.clone().negate(); eye = fleet(72, -15, 8); break;
    case 'fleet':     // behind and above Ardent: the fighter blocks forming round it, the wedge, the giant beyond
      f = F4.clone(); eye = fleet(-110, 0, 70); break;
    case 'talk':      // lower behind the fleet: the ships against the giant
      f = F4.clone(); eye = fleet(-150, 0, 45); break;
    case 'contacts':  // out in front of our line, 2 m up: the seven arks come in out of the giant's direction, toward you
      f = F4.clone(); eye = fleet(420, 0, 75); break;
    case 'emerge': {  // 1.8 m from the hero ark, its sunlit side, 25 deg down: squads of four drop out and fly off
      const C = W.ARK[W.HERO].hold.clone(); f = rot(F4, -120); eye = look(C, f, 25, 1.8); break;
    }
    case 'line':      // beyond the end of their line, above, looking down along it: every ark's squads forming
      f = rot(R4, 24); eye = fleet(560, -330, 100); break;
    case 'standoff':  // the command table: behind and above our line, theirs across the gap, the giant beyond
      f = F4.clone(); eye = fleet(-120, 0, 85); break;
    default: f = V(0, 0, -1); eye = A0.clone();
  }
  const yaw = Q(`vr_${s.id}_yaw`, 0); if (yaw) f = rot(f, yaw);
  const r = f.clone().cross(UP).normalize();
  eye.addScaledVector(f, Q(`vr_${s.id}_x`, 0) * S_VR).add(V(0, Q(`vr_${s.id}_y`, 0) * S_VR, 0)).addScaledVector(r, Q(`vr_${s.id}_z`, 0) * S_VR);
  s.place = { eye, front: f };
  return s.place;
}

// where a point is in the viewer's view (degrees): az (+ right), el (+ up), and its distance in metres
export function coneOf(p, eye, f, S) {
  const r = f.clone().cross(UP).normalize(), d = p.clone().sub(eye), z = d.dot(f);
  return { az: Math.atan2(d.dot(r), z) / d2r, el: Math.atan2(d.y, Math.hypot(z, d.dot(r))) / d2r, m: d.length() / S, z };
}
