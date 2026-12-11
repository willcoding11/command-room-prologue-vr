// film5vr.js : the VR fork of js/film5.js (the director), trimmed to what plays before the battle.
// Same shot functions (js/shots5.js, untouched), same world (js/world5.js), same models and materials.
// Dropped for VR (never on screen before 'battle' + 1.8 s): the baked wrecks (models/wrecks, a large download), the
// moon close-up set, the peeling moon, the transforming moon, the shields, the death halves, the searchlight beam, the
// cockpit. Kept exactly as the film builds them: the ark / Shard material guards, the FX bundle, the ship pools, the
// four moons beside the giant (moon shader, fewer segments: they are ~1 degree across in VR).
import * as THREE from 'three';
import { makeBody } from './bodies.js';
import { FX, ShipPool, makeHangar } from './battle.js';
import { SHOTS5 } from './shots5.js';
import { SUN, V, GIANT, POST, sky, camS, resetLantern, restFleet, restArks } from './film.js';

const GD = GIANT.clone(), T1 = new THREE.Vector3().crossVectors(GD, V(0, 1, 0)).normalize(), UP = V(0, 1, 0);

export function buildExtras(F) {
  const L = F.sets.lantern.group;
  F.moonArks = [0, 1, 2, 3].map(() => { const b = makeBody('moon', 1, SUN, { seg: 64, amb: 0.01 }); b.visible = false; L.add(b); return b; });
  F.glowsAll = [F.glowL, F.glowE];
  // the ark hull guard + wake glow (film5.js buildExtras, verbatim defaults)
  { const m = F.S.ark && F.S.ark.mat;
    if (m) {
      m.metalness = 0.35; m.normalScale.setScalar(0.35);
      m.userData.uWake = { value: 0 }; m.userData.uWakeCol = { value: new THREE.Color(0.2, 0.045, 0.012) };
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uWake = m.userData.uWake; sh.uniforms.uWakeCol = m.userData.uWakeCol;
        sh.fragmentShader = 'uniform float uWake; uniform vec3 uWakeCol;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\n  { float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.rgb += uWakeCol * uWake * (0.03 + 1.4 * fr * fr * fr * fr); }\n  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);\n  { float mx = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b); if (mx > 0.9) gl_FragColor.rgb *= 0.9 / mx; }');
      };
      m.needsUpdate = true;
    } }
  { const m = F.S.arksfighter && F.S.arksfighter.mat;
    if (m) {
      m.emissiveIntensity = 14;
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);\n  { float mx = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b); if (mx > 0.9) gl_FragColor.rgb *= 0.9 / mx; }'); };
      m.needsUpdate = true;
    } }
  // FX capacity: the film's defaults are sized for the battle; before it a few thousand sprites is plenty
  F.fx = new FX(L, F.S, { nFire: 6000, nSmoke: 600, nBolts: 3000, nChunks: 8, nStones: 8 });
  F.wreckPool = null;
  F.pools = {
    carrier: new ShipPool(L, F.S, 'carrier', 8), cruiser: new ShipPool(L, F.S, 'cruiser', 16), fighter: new ShipPool(L, F.S, 'fighter', 130),
    shard: new ShipPool(L, F.S, 'arksfighter', 180), ark: new ShipPool(L, F.S, 'ark', 8),
  };
  // one hangar: world5 reads F.hangars[0] for its slot maths (s05 v7 draws the bay5 bay, not these)
  F.hangars = [makeHangar(F.S, { noLamp: true })]; F.hangars[0].G.visible = false; L.add(F.hangars[0].G);
  F.shields = null;
}

export function beginFrame(F, t) {
  F.fx.reset(t);
  F.sets.lantern.bg?.traverse((o) => { if (o.userData?.u?.uT) o.userData.u.uT.value = t; });
  if (F.sets.lantern.bg && !F.sets.lantern.bg.quaternion.equals(new THREE.Quaternion())) {
    F.sets.lantern.bg.quaternion.identity(); F.sets.lantern.bg.traverse((o) => { if (o.userData?.u?.uCenter && o !== F.sets.lantern.bg) o.userData.u.uCenter.value.copy(o.position); });
  }
  for (const p of Object.values(F.pools)) p.reset();
  F.hangars.forEach((h) => (h.G.visible = false));
  if (F.bay) F.bay.G.visible = false; if (F.cutCarrier) F.cutCarrier.visible = false;
  if (F.S.ark?.mat?.userData?.uWake) F.S.ark.mat.userData.uWake.value = 0;
  if (F.S.ark?.mat?.userData?.col0) F.S.ark.mat.color.copy(F.S.ark.mat.userData.col0);
}
export function endFrame(F) { for (const p of Object.values(F.pools)) p.commit(); }

function moonArk(F, i, pos, R, seam, tilt = 0, o = {}) {
  const b = F.moonArks[i]; b.visible = true; b.position.copy(pos); b.scale.setScalar(R); b.userData.u.uR.value = R; b.userData.u.uCenter.value.copy(pos); b.userData.u.uExp.value = o.exp ?? 0.8;
  if (o.rot) b.rotation.copy(o.rot);
}
// the four moons beside the giant (film5.js fourMoons; seam / drive glows are never lit before the battle)
function fourMoons(F, D, R, seam, eng = 0, spread = 1, t = 0, approach = 0) {
  const c = GD.clone().multiplyScalar(D), sc = D / 24000 * spread;
  [[-5200, 900], [-3700, -800], [4100, 600], [6100, -500]].forEach(([x, y], i) => {
    const p = c.clone().addScaledVector(T1, x * sc).addScaledVector(UP, y * sc);
    if (approach) p.multiplyScalar(1 - approach * (0.25 + 0.1 * i));
    const r = R * (0.85 + 0.1 * i);
    moonArk(F, i, p, r, seam, i * 0.35, { t, rot: new THREE.Euler(0.3 * i, t * 0.02 * (1 + i * 0.3) + i, 0.2) });
  });
}
const bare = (F) => { restFleet(F, { hide: () => true }); restArks(F, 0, { hide: () => true }); };
const H5 = { bare, fourMoons, moonArk };

export function direct(shot, lt, F, TL, T) {
  const D = shot.dur, M = shot.marks || {};
  const at = (id) => { const l = TL.lines.find((x) => x.id === id); return l ? l.start - shot.start : 1e9; };
  const st = { set: shot.set, post: POST(), ov: {}, sky: null, wash: 0 };
  resetLantern(F);
  F.moonArks.forEach((m) => (m.visible = false));
  F.bgMoons.forEach((m) => (m.visible = false));
  F.TL = TL;
  const fn = SHOTS5[shot.id];
  Object.assign(st, fn ? fn(lt, D, F, M, at, T, H5) : {});
  if (!st.sky) st.sky = sky(st.set);
  return st;
}
export { SHOTS5, camS };
