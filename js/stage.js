// stage.js : where the viewer stands in each scene of the VR cutscene (see ../DESIGN.md).
// The film's shot functions (js/shots5.js) still run every frame (they pose the world); the film's CAMERA is not used
// for the view. Instead each stage gives:
//   eye(T)  the viewer's head position in world units (fixed, or a slow straight glide at constant speed)
//   S       world units per metre (the viewer's scale): S = 2 means a 32-unit flagship is 16 m long in the headset
//   front   the horizontal direction that is put in front of the viewer at the fade-in (yaw only; never during a scene)
//   focus   where the story is ('dir': the film camera's view direction, 'pt': a point), for the look-here cue
//   lod     'hi' or 'lo' ship geometry for the instanced pools
// Every boundary is a fade through black (FADE_OUT before, FADE_IN after); the yaw is re-aimed only inside the black.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), X = V(1, 0, 0);
const Q = (k, d) => { const v = new URLSearchParams(location.search).get(k); return v === null ? d : +v; };
const hor = (v) => { const h = v.clone().setY(0); return h.lengthSq() > 1e-9 ? h.normalize() : V(0, 0, -1); };
export const FADE_OUT = 0.25, FADE_IN = 0.4, END_CUT = 1.75;   // END_CUT: seconds into 'battle' (its guns open at 1.8)

export function makeStages(TL) {
  const sh = (id) => TL.shots.find((s) => s.id === id);
  const st = (id) => sh(id).start;
  const B = st('battle');
  const list = [
    { id: 'warp', title: 's01 warp', from: 0, to: st('passby'), S: Q('vr_s1', 2), lod: 'hi', focus: 'ardent' },
    { id: 'passby', title: 's02 passby', from: st('passby'), to: st('arrivals'), S: Q('vr_s2', 1.5), lod: 'hi', focus: 'dir' },
    { id: 'arrivals', title: 's04 arrivals', from: st('arrivals'), to: st('deploy'), S: Q('vr_s4', 60), lod: 'lo', focus: 'dir' },
    { id: 'bay', title: 's05 deploy: the bay', from: st('deploy'), to: st('deploy') + 7.5, S: Q('vr_s5a', 0.25), lod: { carrier: 'hi', fighter: 'hi', other: 'lo' }, focus: 'dir' },
    { id: 'fleet', title: 's05 deploy: the fleet forms up', from: st('deploy') + 7.5, to: st('talk'), S: Q('vr_s5b', 50), lod: 'lo', focus: 'dir' },
    { id: 'talk', title: 's06 "All ships accounted for."', from: st('talk'), to: st('moons'), S: Q('vr_s6', 40), lod: 'lo', focus: 'dir' },
    { id: 'moons', title: 's07 the moons', from: st('moons'), to: st('contacts'), S: Q('vr_s7', 40), lod: 'lo', focus: 'dir' },
    { id: 'contacts', title: 's08 "Seven ships inbound."', from: st('contacts'), to: st('emerge'), S: Q('vr_s8', 60), lod: 'lo', focus: 'pt' },
    { id: 'emerge', title: 's08e emerge: under the cowl', from: st('emerge'), to: st('emerge') + 6.4, S: Q('vr_s9a', 1.2), lod: { ark: 'hi', shard: 'hi', other: 'lo' }, focus: 'dir' },
    { id: 'line', title: 's08e emerge: the squads form', from: st('emerge') + 6.4, to: st('standoff'), S: Q('vr_s9b', 60), lod: 'lo', focus: 'pt' },
    { id: 'standoff', title: 's11 standoff + "All ships. Weapons free."', from: st('standoff'), to: B + END_CUT, S: Q('vr_s11', 120), lod: 'lo', focus: 'pt' },
  ];
  list.forEach((s, i) => { s.i = i; });
  return { list, end: B + END_CUT, battle: B, at: (t) => list.find((s) => t < s.to) || list[list.length - 1] };
}

// eye(T) and front for a stage; W = the film world (js/world5.js), F = the film state. Computed from the same world
// data the film's cameras use, so the view stays on the action whatever the timeline does.
export function placeStage(s, T, F, W, TL) {
  const sh = (id) => TL.shots.find((x) => x.id === id);
  const posC = (k, t) => { const c = W.carrier(k, t, null); return c.p || W.C[k].p; };
  const f = W.F04, R4 = f.clone().cross(UP).normalize(), d2r = Math.PI / 180;
  const u = THREE.MathUtils.clamp((T - s.from) / (s.to - s.from), 0, 1);
  switch (s.id) {
    case 'warp': {   // the film's locked-off camera position (js/arrive3.js CAM01.off); the streak comes in from the left
      const A = W.C[0].p, eye = A.clone().add(V(40, 8, 70)), yr = -44 * d2r;
      return { eye, front: V(Math.sin(yr), 0, -Math.cos(yr)) };
    }
    case 'passby': {   // the film camera's fixed position beside the ship's line; front between the ship and the giant
      const s0 = sh('passby').start, A0 = posC(0, s0), dir = W.C[0].dir;
      const eye = A0.clone().addScaledVector(dir, -12).add(V(0, -8, 29));
      const aim0 = A0.clone().addScaledVector(dir, -0.07 * W.Lc), aimE = posC(0, s0 + sh('passby').dur - 1e-3);
      return { eye, front: hor(hor(aim0.clone().sub(eye)).add(hor(aimE.clone().sub(eye)).multiplyScalar(1.4))) };
    }
    case 'arrivals': {   // high behind Ardent on its line to the giant, 3/4 of the film's distance; a straight glide
      const off = (lt) => f.clone().multiplyScalar((-330 + 2 * lt) * Q('vr_p4', 0.75)).add(V(0, 161 * Q('vr_p4', 0.75), 0));
      const a = W.ardent04(s.from).add(off(0)), b = W.ardent04(s.to).add(off(s.to - s.from));
      return { eye: a.lerp(b, u), front: f.clone() };
    }
    case 'bay': {   // under Ardent's belly looking up into the bay (the film's s05 v7 camera, held at r = 6.6)
      const A = posC(0, s.from), q = W.Q04, pit = 34 * d2r, yaw = 112 * d2r;
      const dir = V(Math.cos(pit) * Math.cos(yaw), Math.sin(pit), Math.cos(pit) * Math.sin(yaw)).normalize();
      const tgt = V(-1.2, -2.8, 0), loc = (v) => v.clone().applyQuaternion(q).add(A);
      const eye = loc(tgt.clone().addScaledVector(dir, -Q('vr_r5', 6.6)));
      return { eye, front: hor(loc(tgt).sub(eye)) };
    }
    case 'fleet': {   // the high wide behind the fleet (s05 wide), pulled in for the headset's wider view; a slow glide back
      const A = posC(0, s.from), k = Q('vr_p5', 0.76);
      const at = (e) => A.clone().addScaledVector(f, THREE.MathUtils.lerp(-115, -235, e) * k).add(V(0, THREE.MathUtils.lerp(58, 118, e) * k, 0));
      return { eye: at(0).lerp(at(1), u), front: f.clone() };
    }
    case 'talk': {   // low behind the fleet, on the film camera's line of sight toward the giant, 200 u closer
      const A = posC(0, s.from), fh = hor(f), pit = -2.5 * d2r;
      const look = hor(W.F04.clone()).multiplyScalar(Math.cos(pit)).add(V(0, Math.sin(pit), 0));
      const cam = (e) => A.clone().addScaledVector(fh, THREE.MathUtils.lerp(-300, -285, e)).add(V(0, THREE.MathUtils.lerp(30, 29, e), 0));
      const eye = cam(0).lerp(cam(1), u).addScaledVector(look, Q('vr_p6', 200));
      return { eye, front: fh };
    }
    case 'moons': {   // out ahead of the fleet (the film's position); the film pans, here you look
      const A = posC(0, s.from), gh = hor(new THREE.Vector3(0.86, -0.08, 0.5));
      return { eye: A.clone().addScaledVector(gh, 2500).add(V(0, 80, 0)), front: gh };
    }
    case 'contacts': {   // out beside the arks' approach corridor, ahead of our line: they come in from the dark past
      // the giant, huge and slow, and settle into their wall seen three-quarter on (head-on they are slivers)
      const A = posC(0, s.from), hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
      const eye = A.clone().addScaledVector(f, Q('vr_c8f', 260)).addScaledVector(R4, -Q('vr_c8s', 330)).add(V(0, Q('vr_c8u', 40), 0));
      return { eye, front: hor(hc.clone().addScaledVector(f, Q('vr_c8l', 900)).sub(eye)), pt: hc };
    }
    case 'emerge': {   // beside the hero ark's near hood (the film's close), 5 m off at this scale
      const AK = W.ARK[W.HERO], loc = (x, y, z) => V(x, y, z).applyQuaternion(W.ARK_FACE).add(AK.hold);
      const eye = loc(Q('vr_e9x', -0.3), Q('vr_e9y', 1.3), Q('vr_e9z', 11.0)), tgt = loc(1.5, 0.1, 3.5);
      return { eye, front: hor(tgt.sub(eye)) };
    }
    case 'line': {   // behind and above the line of arks (the film's wide), half its distance; a slow glide back
      const AK = W.ARK[W.HERO], hk = AK.hold, mf = X.clone().applyQuaternion(W.ARK_FACE), k = Q('vr_p9', 0.5);
      const cam = (e) => {
        const look = hk.clone().addScaledVector(mf, THREE.MathUtils.lerp(6, 8, e));
        const cp = hk.clone().addScaledVector(mf, -THREE.MathUtils.lerp(65, 180, e)).add(V(0, THREE.MathUtils.lerp(71.5, 160, e), 0)).addScaledVector(R4, THREE.MathUtils.lerp(-65, -80, e));
        return look.clone().add(cp.sub(look).multiplyScalar(k));
      };
      const look0 = hk.clone().addScaledVector(mf, 6);
      return { eye: cam(0).lerp(cam(1), u), front: hor(look0.sub(cam(0))) };
    }
    case 'standoff': {   // side-on to both lines (the film's standoff), 65% of its distance, the same slow creep
      const A = posC(0, s.from), hc = V(0, 0, 0); W.ARK.forEach((a) => hc.add(a.hold)); hc.multiplyScalar(1 / W.ARK.length);
      const mid = A.clone().lerp(hc, 0.42).add(V(0, 30, 0)), k = Q('vr_p11', 0.65);
      const cam = (lt) => A.clone().addScaledVector(f, -520 + 80 * lt / 4).addScaledVector(R4, -520).add(V(0, 70, 0));
      const eye = (lt) => mid.clone().add(cam(lt).sub(mid).multiplyScalar(k));
      return { eye: eye(T - s.from), front: hor(mid.clone().sub(eye(0))), pt: mid };
    }
  }
  return { eye: V(0, 0, 0), front: V(0, 0, -1) };
}
