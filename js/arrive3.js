// arrive3.js : shot 1 (s01) arrival motion and camera as plain math (no three.js), so node tools can plot them.
// Motion along one fixed axis `dir` through the rest point `stop` (s = signed distance of the hull centre from it):
//   a < 0  the line of light at constant speed vS
//   a >= 0 braking to a cruise: v = Vc + (vS - Vc) e^(-K a)  (velocity continuous at the drop-out); the ship keeps going
export const WARP3 = { v0: 25, K: 10, kT: 0.5, pre: 0.6, fade: 0.2, vc: 0.28 };   // speeds in ship lengths / s

export function pathV3(a, len) {
  const { v0, K, vc } = WARP3, vS = v0 * len, Vc = vc * len, X0 = (vS - Vc) / K;
  if (a < 0) return { s: -X0 + vS * a, v: vS, vS, Vc };
  const e = Math.exp(-K * a);
  return { s: -X0 * e + Vc * a, v: Vc + (vS - Vc) * e, vS, Vc };
}

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sst = (e0, e1, x) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };

// s01 camera. Locked off on the opening view until the hull centre crosses the centre of the frame, then the look point
// follows a target on the ship with a critically damped spring (starts at rest: a gentle ease-in, no overshoot, no kinks).
// Position never moves. Integrated at 240 Hz from the crossing, so it is a pure function of lt.
export const CAM01 = { off: [40, 8, 70], yaw: -44, pitch: -6, fov: 46, w: 2.6, lead: 0.15 };   // yaw/pitch of the opening view (deg; yaw 0 = -z)
let cache = null;
export function camS01(lt, snap, D, A, dir, len) {
  const pos = add(A, CAM01.off), yr = CAM01.yaw * Math.PI / 180, pr = CAM01.pitch * Math.PI / 180;
  const look0 = add(pos, [Math.sin(yr) * Math.cos(pr), Math.sin(pr), -Math.cos(yr) * Math.cos(pr)], 100);
  const fwd = norm(sub(look0, pos)), right = norm(cross(fwd, [0, 1, 0]));
  const ctr = (t) => add(A, dir, pathV3(t - snap, len).s);
  const key = [snap, D, ...A, ...dir, len].join(',');
  if (!cache || cache.key !== key) {
    let tH = 1e9;
    for (let t = snap - WARP3.pre; t < D + 1; t += 1 / 960) if (dot(sub(ctr(t), pos), right) > 0) { tH = t; break; }   // the hull's centre crosses the middle of the frame
    cache = { key, tH };
  }
  const tH = cache.tH;
  if (lt <= tH) return { pos, look: look0, fov: CAM01.fov, tH };
  // target: the hull centre, easing to a small lead ahead of it; initial look point = the static look ray at the
  // centre's depth, so the spring starts exactly at rest on the locked-off view
  const tgt = (t) => add(ctr(t), dir, len * CAM01.lead * sst(tH, tH + 2.0, t));
  const d0 = dot(sub(ctr(tH), pos), fwd);
  // two critically damped springs in series (target -> y -> x): the pan's acceleration also starts from zero, so the
  // follow eases in without a kick; no overshoot
  let y = add(pos, fwd, d0), vy = [0, 0, 0], x = y.slice(), v = [0, 0, 0];
  const w = CAM01.w, dt = 1 / 240;
  for (let t = tH; t < lt - 1e-9; t += dt) {
    const h = Math.min(dt, lt - t), g = tgt(t + h);
    vy = add(vy, add(sub(g, y).map((q) => q * w * w), vy, -2 * w), h); y = add(y, vy, h);
    v = add(v, add(sub(y, x).map((q) => q * w * w), v, -2 * w), h); x = add(x, v, h);
  }
  return { pos, look: x, fov: CAM01.fov, tH };
}
