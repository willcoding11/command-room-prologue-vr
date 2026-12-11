// bake.js : the Shards' emerge tracks, sampled once (js/world5.js W.shardHold is a pure function of film time but
// costs ~30 us per craft per call; 168 craft = ~5 ms per frame on a desktop, too much for a Quest at 72 fps).
// Each Shard is sampled on its own clock from its release (t = 0) at HZ to the VR cut; playback interpolates
// position (Catmull-Rom), attitude (slerp) and the drive levels (linear). The exact parts (release, parked, age,
// squad ids) are still computed from W. The table is baked offline by tools/test-vr.mjs (phase 'bake', in the box,
// with this same code) into data/shards.bin + data/shards.json, keyed by the timeline so a stale bake is ignored.
import * as THREE from 'three';

export const HZ = 30;
const NF = 10;   // p3 q4 thr core retro
export function bakeKey(W, T1) { return [W.tEm().toFixed(4), T1.toFixed(4), W.shardEm.map((e) => e.te.toFixed(4)).join(','), HZ, W.shards.length].join('|'); }

export function bakeShards(W, T1) {
  const meta = [], chunks = []; let n = 0;
  for (const s of W.shards) {
    const E = W.shardEm[s.j], t0 = W.tEm() + E.te, cnt = Math.max(0, Math.ceil((T1 + 0.5 - t0) * HZ) + 2);
    meta.push([n, cnt]);
    const a = new Float32Array(cnt * NF);
    for (let k = 0; k < cnt; k++) {
      const h = W.shardHold(s, t0 + k / HZ + 1e-6);
      if (!h) continue;
      a.set([h.p.x, h.p.y, h.p.z, h.q.x, h.q.y, h.q.z, h.q.w, h.thr ?? 0, h.core ?? 0, h.retro ?? 0], k * NF);
    }
    chunks.push(a); n += cnt;
  }
  const data = new Float32Array(n * NF); let o = 0; for (const c of chunks) { data.set(c, o); o += c.length; }
  return { key: bakeKey(W, T1), hz: HZ, nf: NF, meta, data };
}

// replace W.shardHold with the table inside its range (outside it, and for anything missing, the original runs)
export function installShardBake(W, B) {
  const orig = W.shardHold, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const g = (i, f) => B.data[i * NF + f];
  W.shardHold = (s, T) => {
    const E = W.shardEm[s.j]; if (!E) return null;
    const t = T - W.tEm() - E.te; if (t < 0) return null;
    const [base, cnt] = B.meta[s.j] || [0, 0], x = t * HZ, k = Math.floor(x);
    if (k + 2 >= cnt) return orig(s, T);
    const u = x - k, i1 = base + k, i2 = i1 + 1, i0 = k > 0 ? i1 - 1 : i1, i3 = i2 + 1;
    const cr = (f) => { const p0 = g(i0, f), p1 = g(i1, f), p2 = g(i2, f), p3 = g(i3, f); return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u); };
    const lin = (f) => g(i1, f) + (g(i2, f) - g(i1, f)) * u;
    const p = new THREE.Vector3(cr(0), cr(1), cr(2));
    qa.set(g(i1, 3), g(i1, 4), g(i1, 5), g(i1, 6)); qb.set(g(i2, 3), g(i2, 4), g(i2, 5), g(i2, 6));
    const q = qa.clone().slerp(qb, u);
    const { TDROP, TIGN } = W.EM_T, tDone = TDROP + TIGN + W.EM_T.PROF[E.pi].T, done = t >= tDone;
    return { p, fwd: X.clone().applyQuaternion(q), q, up: Y.clone().applyQuaternion(q), thr: lin(7), core: lin(8), retro: lin(9), parked: done, emerging: !done, age: t, sd: E.sd, a: s.a, g: E.g };
  };
  W.shardHold.orig = orig;
}
