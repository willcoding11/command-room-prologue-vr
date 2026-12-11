// bay5.js : s05 - Ardent's launch bay, built into the hull.
// v5 (user): the interior is a baked ship-design model (designs/hangar_a-v1.py -> models/hangar_a-v1: the carrier's own
// style() materials, plating, greebles, palette, lit gallery windows), placed with the carrier's own transform. The
// door plates ARE the belly: each plate is the carrier mesh clipped to its slab of the belly skin (same panels,
// greebles and wear), so the closed bay disappears into the hull. Sequence: the plates pop (unseal), lift into the
// hull and telescope aft into a slot behind the bay, with faint seam light and guide lights running along the channels
// while they move; settle; latch. The hull around the bay gets a box-shaped hole (clipping planes on Ardent's own mesh).
// Fighters hang in racks on cradles, are lowered row by row, released in waves (cradle recoil, release wobble, tiny
// per-ship offsets), drop on an eased ejector push, light up with a brief flare and fly one identical banked path.
// Ship frame, world units (nose +X, up +Y, starboard +Z; the keel is flat at y = -2.95 for x in [-7.1, 1.0]).
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const hh = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export const BAY = { X0: -5.4, X1: 1.0, HW: 1.05, YB: -2.95, YT: -0.85, rows: 10, lanes: 4, dx: 0.6, dz: 0.42, deckY: -2.95 + 0.34 };   // deckY: rail tops (above the plates' lift)
BAY.L = BAY.X1 - BAY.X0;
// s05 v6 (user: slower, more weightless): every bay/fighter time below is in 'slow' seconds; real time = TS x these
export const TS = 1.2;
// the sequence, slow seconds after c.tD (shared with tools/deploy_sfx.py, which multiplies by TS)
export const SEQ = {
  unseal: [0.6, 0.8], lift: [0.85, 1.25], crack: [1.3, 1.6], open: [1.9, 3.5], latch: 3.6,
  // v6 (user): no hooks or cradles. The fighters sit on the bay deck (a grid of beams with a pair of rails under each
  // slot) from the first frame; row by row (forward row first = nearest the camera) the rails let go, the fighter
  // drifts down out of the bay unpowered, lights its drive only when clear of the hull, then builds speed slowly
  rel0: 3.0, relDt: 0.5,   // v7 (user): a clear beat per row, 0.5 slow s = 0.6 s
};
export const laneZ = (l) => (l - 1.5) * BAY.dz;
export const rowX = (r) => BAY.X1 - 0.45 - r * BAY.dx;
const NP = 4, PW = BAY.L / NP;
const px0 = (i) => BAY.X1 - (i + 1) * PW;               // panel i spans [px0, px0 + PW] when closed (0 = forward)
const stackX0 = BAY.X0 - PW - 0.05;                    // all four end inside the hull behind the bay, [stackX0, stackX0 + PW]
// door offsets (ship frame) at time a since c.tD: { dx, dy } per panel
export function doorState(a) {
  const pop = 0.025 * Math.sin(Math.PI * clamp01((a - SEQ.unseal[0]) / (SEQ.unseal[1] - SEQ.unseal[0])));
  const lift = ss(SEQ.lift[0], SEQ.lift[1], a), crack = ss(SEQ.crack[0], SEQ.crack[1], a);
  const o = clamp01((a - SEQ.open[0]) / (SEQ.open[1] - SEQ.open[0])), e = ease(o);
  const st = a > SEQ.open[1] ? 0.015 * Math.sin((a - SEQ.open[1]) * 24) * Math.exp(-(a - SEQ.open[1]) * 8) : 0;
  return Array.from({ length: NP }, (_, i) => {
    const travel = px0(i) - stackX0;
    return { dx: -(0.25 * crack + (travel - 0.25) * (e + st)), dy: -pop + lift * (0.1 + (NP - 1 - i) * 0.03) };
  });
}
export const doorMoving = (a) => ss(SEQ.unseal[0] - 0.1, SEQ.unseal[0] + 0.2, a) * (1 - ss(SEQ.latch, SEQ.latch + 0.8, a));

// ---------------------------------------------------------------- the launch template (identical for every ship)
// v6 (user: weightless drop, HEAVY acceleration, gentle banks): unpowered drift down out of the bay with a gentle
// nose-down, ignition only once clear (a soft brief flare, then a steady burn), a slow heavy build of speed with a
// gentle pull-up and one wide, gently banked turn out to the side, a long brake onto station
export const TD = 1.6;     // drive lights, slow s after release (the drift has carried it ~0.7 below the keel)
const TPL = (() => {
  const dt = 1 / 240, n = Math.ceil(7.0 / dt) + 1, d2r = Math.PI / 180;
  const pit = (a) => a < TD ? -8 * ease(a / TD) : a < TD + 1.4 ? -8 + 18 * ease((a - TD) / 1.4) : a < TD + 2.4 ? 10 : 10 * (1 - ease((a - TD - 2.4) / 1.4));
  const yaw = (a) => a < TD + 0.7 || a > TD + 3.7 ? 0 : 48 * Math.sin(Math.PI * (a - TD - 0.7) / 3.0);
  const spd = (a) => a < TD ? 0 : a < TD + 2.2 ? 6.0 * ease((a - TD) / 2.2) : a < TD + 2.5 ? 6.0 : 6.0 * (1 - ease(Math.min(1, (a - TD - 2.5) / 1.3)));
  const sink = (a) => a < TD ? -0.6 * ease(a / 0.6) : -0.6 * (1 - ease(Math.min(1, (a - TD) / 1.2)));   // the drift, fading as the drive takes over
  const out = []; let p = V(0, 0, 0);
  for (let j = 0; j < n; j++) {
    const a = j * dt, th = pit(a) * d2r, ps = yaw(a) * d2r, v = spd(a);
    const f = V(Math.cos(th) * Math.cos(ps), Math.sin(th), Math.cos(th) * Math.sin(ps));
    const dps = (yaw(a + 0.01) - yaw(a - 0.01)) / 0.02 * d2r;
    const bank = Math.max(-0.55, Math.min(0.55, 0.09 * v * dps));
    const u = a - TD;
    const thr = u < 0 ? 0 : u < 0.15 ? 2.2 * u / 0.15 : u < 0.75 ? 2.2 - 0.9 * ease((u - 0.15) / 0.6) : u < 2.5 ? 1.3 + 0.3 * ss(0.75, 2.0, u) : 1.6 - 0.75 * ss(2.5, 3.8, u);
    out.push({ p: p.clone(), f, bank, thr });
    p = p.clone().addScaledVector(f, v * dt).add(V(0, sink(a) * dt, 0));
  }
  return { dt, n, out };
})();
export const TPL_END = TD + 3.8;
export function tplAt(a, side) {
  const { dt, n, out } = TPL, x = Math.max(0, Math.min(n - 1.001, a / dt)), i = Math.floor(x), u = x - i;
  const A = out[i], B = out[i + 1];
  const p = A.p.clone().lerp(B.p, u), f = A.f.clone().lerp(B.f, u).normalize();
  if (side < 0) { p.z = -p.z; f.z = -f.z; }
  return { p, f, bank: (A.bank + (B.bank - A.bank) * u) * side, thr: A.thr + (B.thr - A.thr) * u };
}
const _m = new THREE.Matrix4();
export function quatFwd(f, roll = 0) {
  const up0 = Math.abs(f.y) > 0.98 ? V(-1, 0, 0) : V(0, 1, 0);
  const z = f.clone().cross(up0).normalize(), y = z.clone().cross(f).normalize();
  const up = y.clone().multiplyScalar(Math.cos(roll)).addScaledVector(z, Math.sin(roll)), z2 = f.clone().cross(up).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(f, up, z2));
}
export const FY = 0.035;   // fighter origin above its belly (fighter_i-v3 bounds: 1.583/17 of length, drawn at W.fl = 0.374; e-v4 was 0.033)
export const relAt = (i) => { const r = Math.floor(i / BAY.lanes) % BAY.rows; return SEQ.rel0 + r * SEQ.relDt + (hh(i * 3.7 + 1) - 0.5) * 0.05; };
// fighter i, a = time since its carrier's c.tD -> { p, q, fwd (ship frame), thr, stage, s }
export function fighterLocal(i, a) {
  a /= TS;
  const r = Math.floor(i / BAY.lanes) % BAY.rows, l = i % BAY.lanes;
  const x = rowX(r), z = laneZ(l), tRel = relAt(i), y0 = BAY.deckY + FY;
  if (a < tRel) return { p: V(x, y0, z), q: new THREE.Quaternion(), fwd: V(1, 0, 0), thr: 0, stage: 0, s: a - tRel };
  const side = r % 2 ? 1 : -1, s = a - tRel, T = tplAt(s, side);
  const k = ss(TD + 0.8, TD + 3.8, s), j = Math.floor(r / 2);
  // the release: a tiny settle as the rails let go (a few mm of give, then the drift takes it)
  const give = -0.008 * Math.sin(Math.min(1, s / 0.25) * Math.PI) * (s < 0.25 ? 1 : 0);
  const p = V(x, y0 + give, z).add(T.p).add(V(-j * 0.9 * k, 0, (l - 1.5) * 0.53 * k));
  const wob = Math.exp(-s * 3) * Math.sin(s * 9 + hh(i * 5) * 6) * 0.025;     // a slow, small roll as it floats free
  return { p, q: quatFwd(T.f, T.bank + wob), fwd: T.f.clone(), thr: T.thr, stage: 2, s };
}

// ---------------------------------------------------------------- meshes
// S: loaded ship roles (needs S.hangar, S.carrier); carrierGeo/carrierMat: the carrier pool's geometry + material
export function makeBay(S, carrierGeo, carrierMat) {
  const G = new THREE.Group(); G.visible = false;
  const B = BAY, ks = 32 / S.carrier.len;
  const hangar = new THREE.Mesh(S.hangar.geo, S.hangar.mat); hangar.scale.setScalar(ks); hangar.frustumCulled = false; G.add(hangar);
  const darkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.16, 0.155, 0.15), roughness: 0.6, metalness: 0.7 });
  const N = B.rows * B.lanes;
  // deck rails: a pair under each slot (between the baked deck beams, designs/hangar_a-v1.py), they part to let go
  const railMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.12, 0.115, 0.11), roughness: 0.6, metalness: 0.6 });   // dark, thin: the fighters read, not a cage
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(B.dx - 0.06, 0.012, 0.014), railMat, N * 2); rails.frustumCulled = false; G.add(rails);
  const pl = [0.3, 0.75].map((f) => { const p = new THREE.PointLight(0xffe2c0, 0, 0, 2); p.position.set(B.X0 + B.L * f, B.YT - 0.45, 0); G.add(p); return p; });
  // door plates: the carrier itself clipped to each plate's slab of belly (planes are set per frame, they ride along)
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const panels = Array.from({ length: NP }, (_, i) => {
    const mat = carrierMat.clone(); mat.clipIntersection = false;
    const m = new THREE.Mesh(carrierGeo, mat); m.scale.setScalar(ks); m.frustumCulled = false; G.add(m);
    const back = new THREE.Mesh(new THREE.BoxGeometry(PW - 0.01, 0.04, B.HW * 2 - 0.01), darkMat); G.add(back);
    const seams = [0.004, PW - 0.004].map((x) => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.007, B.HW * 2 - 0.06), seamMat); s.userData.x = x; G.add(s); return s; });
    return { m, back, seams, i };
  });
  // guide lights along the channel lips (inside the bay, both walls): a chase running aft while the plates travel
  const NG = 28, guideMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const guides = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.008, 0.012), guideMat, NG * 2); guides.frustumCulled = false;
  guides.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NG * 2 * 3), 3); G.add(guides);
  return { G, B, N, rails, pl, panels, seamMat, guides, NG, hangar };
}
// planes keeping a ship-frame box [x0,x1] x [y0,y1] x [-hw,hw], moved by M (world)
function keepBox(M, x0, x1, y0, y1, hw) {
  const mk = (n, d) => new THREE.Plane(n, d).applyMatrix4(M);
  return [mk(V(1, 0, 0), -x0), mk(V(-1, 0, 0), x1), mk(V(0, 0, 1), hw), mk(V(0, 0, -1), hw), mk(V(0, 1, 0), -y0), mk(V(0, -1, 0), y1)];
}
const _p = V(0, 0, 0), _q = new THREE.Quaternion(), _s = V(1, 1, 1), _s0 = V(1e-4, 1e-4, 1e-4), _M = new THREE.Matrix4();
export function updateBay(bay, a, fighters, ship, o = {}) {
  a /= TS;
  const B = BAY, ds = doorState(a), mv = doorMoving(a), ks = 32 / o.carrierLen;
  // plates
  bay.panels.forEach((P, i) => {
    const d = ds[i], off = V(d.dx, d.dy, 0).applyQuaternion(ship.q);
    P.m.position.set(d.dx, d.dy, 0); P.m.visible = true;
    _M.compose(ship.p.clone().add(off), ship.q, _s);
    P.m.material.clippingPlanes = keepBox(_M, px0(i), px0(i) + PW, B.YB - 0.6, B.YB + 0.07, B.HW);
    P.back.position.set(px0(i) + PW / 2 + d.dx, B.YB + 0.035 + d.dy, 0);   // v6: thinner/lower so the lifted plates clear the deck beams
    P.seams.forEach((s) => { s.position.set(px0(i) + s.userData.x + d.dx, B.YB - 0.012 + d.dy, 0); s.visible = mv > 0.02; });
  });
  const sk = (o.seamK ?? 0.32) * mv; bay.seamMat.color.setRGB(0.5 * sk, 0.72 * sk, 1.0 * sk);   // faint cool edge light (r2: was too white)
  // guide chase: a soft pulse train running aft along both channel lips, only while the plates move
  const run = (a - SEQ.unseal[0]) * 2.2;
  for (let j = 0; j < bay.NG; j++) {
    const x = B.X1 - 0.1 - j * (B.L - 0.2) / (bay.NG - 1);
    const ph = ((j / bay.NG) * 3 - run) % 1, pulse = Math.pow(0.5 + 0.5 * Math.cos(ph * 2 * Math.PI), 6);
    const k = mv * (0.08 + 0.65 * pulse);
    for (const [sd, n] of [[-1, j], [1, j + bay.NG]]) {
      _p.set(x, B.YB + 0.135, sd * (B.HW - 0.03)); bay.guides.setMatrixAt(n, new THREE.Matrix4().compose(_p, _q.identity(), _s));
      bay.guides.instanceColor.setXYZ(n, 0.6 * k, 0.8 * k, 1.1 * k);
    }
  }
  bay.guides.instanceMatrix.needsUpdate = true; bay.guides.instanceColor.needsUpdate = true;
  // interior lights come up with the lift
  const lit = ss(SEQ.lift[0], SEQ.crack[1] + 0.4, a);
  bay.pl.forEach((p) => (p.intensity = (o.lampK ?? 4) * lit));
  // deck rails: closed under each parked fighter; at its release they part sideways (eased, a small overshoot)
  for (let i = 0; i < B.rows * B.lanes; i++) {
    const r = Math.floor(i / B.lanes), l = i % B.lanes, x = rowX(r), z = laneZ(l), s = a - relAt(i);
    const op = s <= 0 ? 0 : ss(0, 0.35, s) + 0.08 * Math.sin(Math.min(1, s / 0.6) * Math.PI) * Math.exp(-s * 3);
    const used = !fighters || i < fighters.length;   // restructure: 24 fighters (rows 0-5): the empty aft slots have no rails
    for (const sd of [-1, 1]) {
      _p.set(x, B.deckY - 0.006, z + sd * (0.04 + 0.07 * op));
      bay.rails.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), new THREE.Matrix4().compose(_p, _q.identity(), used ? _s : _s0));
    }
  }
  bay.rails.instanceMatrix.needsUpdate = true;
}
// the hole in the hull: clipping where ALL six planes say "inside the bay box" (clipIntersection)
export function bayPlanes(M) {
  const B = BAY, mk = (n, d) => new THREE.Plane(n, d).applyMatrix4(M);
  return [mk(V(-1, 0, 0), B.X0 - 0.002), mk(V(1, 0, 0), -B.X1 - 0.002), mk(V(0, 0, -1), -B.HW - 0.002), mk(V(0, 0, 1), -B.HW - 0.002),
    mk(V(0, 1, 0), -B.YT), mk(V(0, -1, 0), B.YB - 1.0)];
}
