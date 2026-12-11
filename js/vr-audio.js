// vr-audio.js : the film's sound, scheduled sample-accurately with Web Audio. The cue maths is main.js's (bedList /
// cueTime / syncAudio): beds { at | shot+offset, untilAt | until, seek, vol, fadeIn, fadeOut, loop, duck }, one-shot
// sfx { at[], atLine[], len, vol }, voice lines at their timeline starts, beds ducked to 0.4 while a voice speaks.
// The picture clock IS this audio clock (now()), so picture and sound cannot drift apart.
// VR changes: everything except the voices is cut at `endAt` (the cut to black before the guns) with a short fade;
// one-shot effects go through a stereo panner that leans toward where the action is (the look-here sound cue).
export class AudioEngine {
  constructor(TL, cues, endAt) {
    this.TL = TL; this.cues = cues; this.endAt = endAt;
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
  voiceSpans() { return this.TL.lines.filter((l) => l.voice && l.shot).map((l) => [l.start - 0.1, l.start + l.len + 0.1]); }
  // schedule everything from film time `from` (seconds), starting `lead` s from now
  start(from = 0, lead = 0.1) {
    this.stopAll();
    const ctx = this.ctx, T0 = ctx.currentTime + lead; this.t0 = T0; this.from = from; this.state = 'playing';
    const at = (t) => T0 + (t - from);
    // the duck: 1 -> 0.4 around each voice (main.js eases at 0.08 per frame = a ~0.2 s time constant)
    const dg = this.duck.gain; dg.cancelScheduledValues(0); dg.setValueAtTime(1, ctx.currentTime);
    for (const [a, b] of this.voiceSpans()) { if (b < from) continue; dg.setTargetAtTime(0.4, Math.max(ctx.currentTime, at(a)), 0.2); dg.setTargetAtTime(1, Math.max(ctx.currentTime, at(b)), 0.2); }
    for (const c of this.list()) {
      if (c.t1 <= from) continue;
      const buf = this.buffers.get(c.file); if (!buf) continue;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = !!c.loop;
      const g = ctx.createGain(); src.connect(g);
      g.connect(c.voice ? this.master : c.oneShot ? this.pan : c.duck ? this.duck : this.master);
      // envelope (main.js: env = min(1, (t - t0) / fadeIn, (t1 - t) / fadeOut)) as linear ramps
      const vol = c.vol ?? 1, fi = c.fadeIn ?? 0.5, fo = c.fadeOut ?? 0.5, env = (t) => Math.max(0, Math.min(1, fi > 0 ? (t - c.t0) / fi : 1, fo > 0 ? (c.t1 - t) / fo : 1));
      const s = Math.max(from, c.t0);
      g.gain.setValueAtTime(vol * env(s), at(s));
      if (fi > 0 && c.t0 + fi > s) g.gain.linearRampToValueAtTime(vol * env(c.t0 + fi), at(c.t0 + fi));
      if (fo > 0 && c.t1 - fo > s) g.gain.setValueAtTime(vol * env(c.t1 - fo), at(c.t1 - fo));
      g.gain.linearRampToValueAtTime(0, at(c.t1));
      const off = (c.seek || 0) + (s - c.t0);
      const offW = c.loop ? off % buf.duration : off;
      if (!c.loop && offW >= buf.duration) continue;
      src.start(at(s), offW); src.stop(at(c.t1) + 0.02);
      this.live.push(src);
    }
  }
  stopAll() { for (const s of this.live) { try { s.stop(); } catch (e) { /* */ } } this.live = []; this.state = 'stopped'; }
  now() { return this.state === 'stopped' ? this.from : this.from + (this.ctx.currentTime - this.t0); }
  async pause() { if (this.state === 'playing') { this.state = 'paused'; await this.ctx.suspend(); } }
  async resume() { if (this.state === 'paused') { await this.ctx.resume(); this.state = 'playing'; } }
  setPan(x) { if (this.pan.pan) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, x)), this.ctx.currentTime, 0.15); }
}
