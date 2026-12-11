// vr-audio.js : the film's sound, scheduled sample-accurately with Web Audio. The cue maths is main.js's (bedList /
// cueTime / syncAudio): beds { at | shot+offset, untilAt | until, seek, vol, fadeIn, fadeOut, loop, duck }, one-shot
// sfx { at[], atLine[], len, vol }, voice lines at their timeline starts, beds ducked to 0.4 while a voice speaks.
// The picture clock IS this audio clock (now()), so picture and sound cannot drift apart.
// VR changes: everything except the voices is cut at `endAt` (the cut to black before the guns) with a short fade;
// the moons scene is cut by a ripple edit (this.edl; picture and sound jump together, the sound crossfades across the
// join); one-shot effects go through a stereo panner that leans toward where the action is (the look-here sound cue).
export class AudioEngine {
  constructor(TL, cues, endAt, edl, XF = 0.3) {
    this.TL = TL; this.cues = cues; this.endAt = endAt; this.edl = edl || [{ f0: 0, f1: Infinity, v0: 0 }]; this.XF = XF;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
    const lim = this.ctx.createDynamicsCompressor();   // a soft limiter: vol > 1 beds (mus_a 1.2) never clip
    lim.threshold.value = -3; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
    this.master.connect(lim).connect(this.ctx.destination);
    this.duck = this.ctx.createGain(); this.duck.connect(this.master);     // all ducked beds
    this.pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain();
    this.pan.connect(this.master);
    this.buffers = new Map(); this.live = []; this.t0 = 0; this.from = 0; this.state = 'stopped';
  }
  shotStart(id) { return (this.TL.shots.find((s) => s.id === id) || { start: 0 }).start; }
  shotMark(id, m) { const s = this.TL.shots.find((x) => x.id === id); return s ? s.start + (s.marks[m] ?? 0) : 0; }
  cueTime(a) { return typeof a[1] === 'string' ? this.shotMark(a[0], a[1]) + (a[2] || 0) : this.shotStart(a[0]) + (a[1] || 0); }
  // main.js bedList(), verbatim maths
  list() {
    const TL = this.TL, out = [];
    for (const b of this.cues.beds || []) {
      const t0 = b.at ? this.cueTime(b.at) : this.shotStart(b.shot) + (b.offset || 0);
      const t1 = b.untilAt ? this.cueTime(b.untilAt) : b.until ? this.shotStart(b.until) + (b.untilOffset || 0) : TL.total;
      out.push({ ...b, t0, t1: Math.min(TL.total, t1) });
    }
    for (const s of this.cues.sfx || []) {
      const ats = (s.at || []).map((a) => this.cueTime(a));
      for (const [id, o] of s.atLine || []) { const l = TL.lines.find((x) => x.id === id); if (l) ats.push(l.start + o); }
      for (const t0 of ats) out.push({ file: s.file, vol: s.vol ?? 1, t0, t1: t0 + (s.len || 3), fadeIn: s.fadeIn ?? 0.005, fadeOut: s.fadeOut ?? 0.3, seek: s.seek || 0, duck: !!s.duck, oneShot: true });
    }
    for (const l of TL.lines) if (l.voice && l.shot) out.push({ file: l.voice.file, vol: 1, t0: l.start, t1: l.start + l.len, fadeIn: 0, fadeOut: 0, voice: true, id: l.id });
    // VR: only what starts before the cut; beds and effects end at the cut (fade 0.25 s), voices play out in the black
    return out.filter((c) => c.t0 < this.endAt && (c.vol ?? 1) > 0).map((c) => (c.voice ? c : c.t1 > this.endAt ? { ...c, t1: this.endAt + 0.25, fadeOut: 0.25 } : c));
  }
  files() { return [...new Set(this.list().map((c) => c.file))]; }
  async load(onProgress) {
    const fs = this.files(); let n = 0;
    await Promise.all(fs.map(async (f) => {
      const r = await fetch(f); if (!r.ok) throw new Error(`audio ${f}: ${r.status}`);
      this.buffers.set(f, await this.ctx.decodeAudioData(await r.arrayBuffer()));
      onProgress && onProgress(++n / fs.length, f);
    }));
  }
  // the VR edit (stage.js): film segments [{ f0, f1, v0 }] played back to back; v0 = the segment's start in VR time
  segOf(t) { let k = 0; this.edl.forEach((s, i) => { if (t >= s.f0) k = i; }); return k; }
  vrOf(t) { const s = this.edl[this.segOf(t)]; return s.v0 + (t - s.f0); }
  voiceSpans() { return this.TL.lines.filter((l) => l.voice && l.shot && l.start < this.endAt).map((l) => [this.vrOf(l.start - 0.1), this.vrOf(l.start) + l.len + 0.1]); }
  // what is scheduled, in VR time: [{ file, v0, v1, f0, voice }] (tests)
  schedule() { const o = []; this.pieces((c, s, a, b) => o.push({ file: c.file, voice: !!c.voice, f0: +a.toFixed(3), v0: +(s.v0 + a - s.f0).toFixed(3), v1: +(s.v0 + b - s.f0).toFixed(3) })); return o; }
  // every cue cut into the edit's segments; beds and effects crossfade over +-XF across a join, voices play whole
  pieces(fn) {
    const n = this.edl.length;
    for (const c of this.list()) {
      const idx = c.voice ? [this.segOf(c.t0)] : this.edl.map((_, i) => i);
      for (const i of idx) {
        const s = this.edl[i], xi = !c.voice && i > 0 ? this.XF : 0, xo = !c.voice && i < n - 1 ? this.XF : 0;
        const a = c.voice ? c.t0 : Math.max(c.t0, s.f0 - xi), b = c.voice ? c.t1 : Math.min(c.t1, s.f1 + xo);
        if (b > a) fn(c, s, a, b, xi, xo);
      }
    }
  }
  // schedule everything from VR time `from` (seconds), starting `lead` s from now
  start(from = 0, lead = 0.1) {
    this.stopAll();
    const ctx = this.ctx, T0 = ctx.currentTime + lead; this.t0 = T0; this.from = from; this.state = 'playing';
    const at = (v) => T0 + (v - from);
    // the duck: 1 -> 0.4 around each voice (main.js eases at 0.08 per frame = a ~0.2 s time constant)
    const dg = this.duck.gain; dg.cancelScheduledValues(0); dg.setValueAtTime(1, ctx.currentTime);
    for (const [a, b] of this.voiceSpans()) { if (b < from) continue; dg.setTargetAtTime(0.4, Math.max(ctx.currentTime, at(a)), 0.2); dg.setTargetAtTime(1, Math.max(ctx.currentTime, at(b)), 0.2); }
    // a piecewise-linear gain from VR time vs on: pts = [[vrTime, value]...] sorted
    const sched = (param, pts, vs) => {
      const val = (v) => { if (v <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (v <= pts[k][0]) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; return x1 > x0 ? y0 + (y1 - y0) * (v - x0) / (x1 - x0) : y1; } return pts[pts.length - 1][1]; };
      param.setValueAtTime(val(vs), at(vs));
      for (const [x, y] of pts) if (x > vs) param.linearRampToValueAtTime(y, at(x));
    };
    this.pieces((c, s, a, b, xi, xo) => {
      const vOf = (t) => s.v0 + (t - s.f0), va = vOf(a), vb = vOf(b);
      if (vb <= from) return;
      const buf = this.buffers.get(c.file); if (!buf) return;
      const vs = Math.max(from, va), ts = s.f0 + (vs - s.v0);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = !!c.loop;
      const g = ctx.createGain(), gs = ctx.createGain(); src.connect(g).connect(gs);
      gs.connect(c.voice ? this.master : c.oneShot ? this.pan : c.duck ? this.duck : this.master);
      // the cue's envelope (main.js: env = min(1, (t - t0) / fadeIn, (t1 - t) / fadeOut))
      const vol = c.vol ?? 1, fi = c.fadeIn ?? 0.5, fo = c.fadeOut ?? 0.5;
      const env = (t) => Math.max(0, Math.min(1, fi > 0 ? (t - c.t0) / fi : 1, fo > 0 ? (c.t1 - t) / fo : 1));
      const bp = [...new Set([c.t0, c.t0 + fi, c.t1 - fo, c.t1])].filter((t) => t >= c.t0 && t <= c.t1).sort((x, y) => x - y);
      sched(g.gain, bp.map((t) => [vOf(t), vol * env(t)]), vs);
      // the join crossfade
      const sp = [];
      if (xi) sp.push([vOf(s.f0 - xi), 0], [vOf(s.f0 + xi), 1]);
      if (xo) sp.push([vOf(s.f1 - xo), 1], [vOf(s.f1 + xo), 0]);
      if (sp.length) sched(gs.gain, sp, vs);
      const off = (c.seek || 0) + (ts - c.t0);
      const offW = c.loop ? off % buf.duration : off;
      if (!c.loop && offW >= buf.duration) return;
      src.start(at(vs), offW); src.stop(at(vb) + 0.02);
      this.live.push(src);
    });
  }
  stopAll() { for (const s of this.live) { try { s.stop(); } catch (e) { /* */ } } this.live = []; this.state = 'stopped'; }
  now() { return this.state === 'stopped' ? this.from : this.from + (this.ctx.currentTime - this.t0); }
  async pause() { if (this.state === 'playing') { this.state = 'paused'; await this.ctx.suspend(); } }
  async resume() { if (this.state === 'paused') { await this.ctx.resume(); this.state = 'playing'; } }
  setPan(x) { if (this.pan.pan) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, x)), this.ctx.currentTime, 0.15); }
}
