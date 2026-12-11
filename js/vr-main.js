// vr-main.js : COMMAND ROOM prologue, everything before the battle, as a WebXR cutscene for Meta Quest (3 / 3S).
// The film's director (js/shots5.js via film5vr.js), world (js/world5.js), timeline (js/timeline.js), models, voices,
// music and sound beds run unchanged; what changes is where YOU are: each scene puts you at a fixed point (or a slow
// straight glide) at a scale that suits it, and every cut is a dip through black (see ../DESIGN.md, js/stage.js).
//   index.html              landing page: ENTER VR (Quest browser) or WATCH ON SCREEN (drag to look)
//   ?t=60                   start at film time 60 s          ?scene=emerge   start at a scene
//   ?hold=72.5              freeze the clock there (tests)   ?autoplay=1     start without a click (tests; no audio gesture)
//   ?stats=1                draw-call / triangle readout per scene (window.__vr.stats())
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSky } from './sky.js';
import { buildFilm, SUN } from './film.js';
import { direct, buildExtras, beginFrame, endFrame } from './film5vr.js';
import { buildTimeline } from './timeline.js';
import { makeStages, placeStage, FADE_OUT, FADE_IN } from './stage.js';
import { AudioEngine } from './vr-audio.js';
import { VRUI } from './vr-ui.js';
import { makeBay, BAY } from './bay5.js';
import { bakeShards, installShardBake, bakeKey } from './bake.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const status = (m) => { const e = $('status'); if (e) e.textContent = m; };
const log = (m) => { console.log('[vr] ' + m); };
window.addEventListener('error', (e) => status(`Error: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => status(`Error: ${e.reason && (e.reason.message || e.reason)}`));

// ---------------------------------------------------------------- renderer (no post-processing in XR: no composer,
// no bloom, no SSAA; tone mapping in the material pass; 4x MSAA on the XR layer; fixed foveation)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = false;
renderer.autoClear = false;
renderer.info.autoReset = false;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(Q.has('fov') ? +Q.get('fov') : 0.6);
$('view').appendChild(renderer.domElement);

const size = { w: 1832, h: 1920 };   // per-eye pixels (updated from the XR viewport); the film's px sizes scale by h/1080
status('Loading ships...');
const F = await buildFilm(renderer, size);
// far LOD for the wide tabletop scenes (same model, simplified by tools/lod.mjs)
{ const cfg = await (await fetch('data/models.json')).json(), L = new GLTFLoader();
  await Promise.all(Object.entries(cfg.roles).map(async ([role, r]) => {
    if (!F.S[role]) return; F.S[role].geoHi = F.S[role].geo;
    try { const g = await L.loadAsync(`${r.dir}/model_lo.glb`); g.scene.traverse((o) => { if (o.isMesh && !F.S[role].geoLo) F.S[role].geoLo = o.geometry; }); } catch (e) { F.S[role].geoLo = F.S[role].geo; }
  })); }
const filmCam = new THREE.PerspectiveCamera(90, 1, 0.05, 2e6);
F.camera = filmCam;
buildExtras(F);
// the bay (s05): built here, before shots5's deploy would (it only builds one when F.bay is missing), with the door
// plates cut from a crop of the hull's belly instead of four whole carriers (the clipping only ever shows that slab)
{ const g = F.S.carrier.geoHi, ks = 32 / F.S.carrier.len, B = BAY, pos = g.attributes.position, idx = g.index.array, keep = [];
  const inBox = (i) => { const x = pos.getX(i) * ks, y = pos.getY(i) * ks, z = pos.getZ(i) * ks; return x > B.X0 - 0.3 && x < B.X1 + 0.3 && y > B.YB - 0.8 && y < B.YB + 0.3 && Math.abs(z) < B.HW + 0.3; };
  for (let t = 0; t < idx.length; t += 3) if (inBox(idx[t]) || inBox(idx[t + 1]) || inBox(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  const slab = g.clone(); slab.setIndex(keep); slab.computeBoundingSphere();
  const parent = F.fx.fire.mesh.parent;
  F.bay = makeBay(F.S, slab, F.pools.carrier.mesh.material); parent.add(F.bay.G);
  const m = new THREE.Mesh(g, F.pools.carrier.mesh.material.clone()); m.material.clipIntersection = true; m.frustumCulled = false; parent.add(m); F.cutCarrier = m;
  log(`bay slab ${keep.length / 3} of ${idx.length / 3} hull triangles`); }
const sky = createSky(); F.bg.add(sky.group);
// the gas giant: the film's 200-segment sphere -> 96 (it is 13 degrees across; the silhouette stays round)
F.giant.traverse((o) => { if (o.isMesh && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.widthSegments > 96) { const p = o.geometry.parameters; o.geometry.dispose(); o.geometry = new THREE.SphereGeometry(p.radius, 96, 58); } });
F.glowL.n = Math.min(F.glowL.n, 4000);   // glow sprite cap
// world-size sprites under a scaled viewer: the film's sprite / bolt shaders mix world sizes with view-space depth;
// in VR view space is metres (the rig carries the scale S), so world sizes are divided by uWS = S
for (const m of [F.fx.fire.mat, F.fx.smoke.mat]) {
  m.uniforms.uWS = { value: 1 };
  m.vertexShader = m.vertexShader.replace('uniform float uProj, uPx, uEdgeFade;', 'uniform float uProj, uPx, uEdgeFade, uWS;').replace('float px = aPar.x * uProj / d;', 'float px = aPar.x * uProj / (d * uWS);');
  m.needsUpdate = true;
}
{ const m = F.fx.bolts.mat; m.uniforms.uWS = { value: 1 };
  m.vertexShader = m.vertexShader.replace('uniform vec2 uRes; uniform float uPx;', 'uniform vec2 uRes; uniform float uPx; uniform float uWS;').replaceAll('aW.x * projectionMatrix', '(aW.x / uWS) * projectionMatrix');
  m.needsUpdate = true; }
if (!/uWS/.test(F.fx.fire.mat.vertexShader) || !/aW\.x \/ uWS/.test(F.fx.bolts.mat.vertexShader)) throw new Error('sprite shader patch did not apply');

// ---------------------------------------------------------------- the viewer: rig (world scale S, yaw only) + cameras
const rig = new THREE.Group(); F.fg.add(rig);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 2e6); rig.add(camera);
const bgRig = new THREE.Group(); F.bg.add(bgRig);
const bgCam = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 2e6); bgRig.add(bgCam);
const ui = new VRUI(rig, camera);
const seat = new THREE.Vector3(0, 1.2, 0);           // head position in the reference space at the start (metres)
let seatWait = 0, yawAt = null;                      // yawAt: viewer's head yaw (rig space) used to aim each scene
let deskYaw = 0, deskPitch = 0;

// ---------------------------------------------------------------- timeline, stages, audio
status('Loading timeline...');
const data = await (await fetch('data/lines.json')).json();
const manifest = await (await fetch('audio/lines.json')).json();
const TL = buildTimeline(data.lines, manifest);
const cues = await (await fetch('data/cues.json')).json();
const STG = makeStages(TL);
const audio = new AudioEngine(TL, cues, STG.end);
status('Loading sound...');
await audio.load((k, f) => status(`Loading sound ${Math.round(k * 100)}%`));
const shotAt = (t) => { for (const s of TL.shots) if (t < s.start + s.dur) return s; return TL.shots[TL.shots.length - 1]; };
const standoffShot = TL.shots.find((s) => s.id === 'standoff');
// subtitles (main.js subtitleAt): the newest line wins; only lines that play before the end
const LINES = TL.lines.filter((l) => l.voice && l.shot && l.start < STG.end);   // placed in the timeline (unplaced lines keep stale starts from data/lines.json)
function subtitleAt(t) {
  let best = null;
  for (const l of LINES) {
    if (t < l.start - 0.15 || t > l.start + l.len + 0.3) continue;
    const a = Math.min(THREE.MathUtils.clamp((t - l.start + 0.15) / 0.2, 0, 1), THREE.MathUtils.clamp((l.start + l.len + 0.3 - t) / 0.25, 0, 1));
    if (!best || l.start > best.start) best = { label: l.label, text: l.text, a, start: l.start };
  }
  return best;
}
window.__timeline = TL;
log(`timeline ${TL.total.toFixed(2)} s; VR cut at ${STG.end.toFixed(2)} s; ${STG.list.length} scenes; ${audio.files().length} sound files`);

// ---------------------------------------------------------------- one frame at film time t
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
let curStage = null, lastStageInfo = null;
const stats = {};
function setLOD(lod) {
  for (const [pool, role] of [['carrier', 'carrier'], ['cruiser', 'cruiser'], ['fighter', 'fighter'], ['ark', 'ark'], ['shard', 'arksfighter']]) {
    const l = typeof lod === 'string' ? lod : lod[pool] || lod.other || 'lo';   // a stage may set one LOD or one per pool
    const S = F.S[role], g = l === 'lo' ? S.geoLo : S.geoHi; if (g && F.pools[pool].mesh.geometry !== g) F.pools[pool].mesh.geometry = g;
  }
}
function headYaw() { _e.setFromQuaternion(camera.quaternion, 'YXZ'); return _e.y; }
function fadeAt(t) {
  if (t >= STG.end) return 1;
  const s = STG.at(t), last = s.i === STG.list.length - 1;
  const fo = last ? 0.12 : FADE_OUT;
  const aOut = THREE.MathUtils.clamp((t - (s.to - fo)) / fo, 0, 1);
  const aIn = 1 - THREE.MathUtils.clamp((t - s.from) / FADE_IN, 0, 1);
  return Math.max(aOut, aIn);
}
function frame(t, dt) {
  const T = Math.min(t, STG.end - 1e-3);
  const stage = STG.at(T);
  if (stage !== curStage) {   // a new scene (we are in the black): pick its LOD, aim it where the viewer is looking
    curStage = stage; setLOD(stage.lod); yawAt = headYaw();
  }
  let shot = shotAt(T), lt = T - shot.start;
  const ext = shot.id === 'battle';   // 'battle' 0 .. 1.75 s: the standoff view held (its camera clamped), the world runs on
  if (ext) { shot = standoffShot; lt = shot.dur - 1e-3; }
  const c0 = performance.now();
  beginFrame(F, T);
  const st = direct(shot, lt, F, TL, T);
  if (ext) {   // their line lights up (the film's battle 'wake': hull glow, amber-white) before the guns
    const B = TL.shots.find((s) => s.id === 'battle'), wk = THREE.MathUtils.smoothstep(T - B.start, B.marks.wake, B.marks.wake + 0.45);
    F.S.ark.mat.userData.uWake.value = wk * 3.0; F.S.ark.mat.userData.uWakeCol.value.setRGB(0.2, 0.144, 0.09);
  }
  endFrame(F);
  const cpu = performance.now() - c0;
  // sets (main.js)
  for (const [name, s] of Object.entries(F.sets)) { if (s.group) s.group.visible = name === st.set; if (s.bg) s.bg.visible = false; }
  const S0 = F.sets[st.set]; if (S0.bg) S0.bg.visible = true;
  F.fg.environment = S0.env || null;
  F.sun.castShadow = false;
  F.sun.position.copy(st.sunLight || SUN).multiplyScalar(100); F.sun.target.position.set(0, 0, 0); F.sun.target.updateMatrixWorld();
  if (F.sun.userData.i0 === undefined) F.sun.userData.i0 = F.sun.intensity; F.sun.intensity = F.sun.userData.i0 * (st.sunK ?? 1);
  // the viewer
  const P = placeStage(stage, T, F, F.W, TL), S = stage.S;
  const yaw = Math.atan2(-P.front.x, -P.front.z) - (yawAt || 0);   // rig yaw that puts the scene's front where the head looks
  rig.quaternion.setFromAxisAngle(_v.set(0, 1, 0), yaw); rig.scale.setScalar(S);
  rig.position.copy(P.eye).sub(_v.copy(seat).multiplyScalar(S).applyQuaternion(rig.quaternion));
  rig.updateMatrixWorld(true);
  bgRig.quaternion.copy(rig.quaternion); bgRig.position.copy(seat).applyQuaternion(rig.quaternion).negate(); bgRig.updateMatrixWorld(true);
  // per-eye projection for the pixel-sized sprites
  const xc = renderer.xr.isPresenting ? renderer.xr.getCamera() : null;
  if (xc && xc.cameras.length) { const vp = xc.cameras[0].viewport; if (vp.w > 0) { size.w = vp.z; size.h = vp.w; } }
  else { size.w = renderer.domElement.width; size.h = renderer.domElement.height; }
  const P5 = xc && xc.cameras.length ? xc.cameras[0].projectionMatrix.elements[5] : camera.projectionMatrix.elements[5];
  const fovDeg = THREE.MathUtils.radToDeg(2 * Math.atan(1 / P5));
  filmCam.fov = fovDeg;
  F.fx.commit(filmCam, size);
  for (const m of [F.fx.fire.mat, F.fx.smoke.mat, F.fx.bolts.mat]) m.uniforms.uWS.value = S;
  const proj = size.h / 2 * P5;
  for (const g of F.glowsAll) { g.mat.uniforms.uProj.value = proj / S; g.mat.uniforms.uPx.value = size.h / 1080; }
  // the sky (camera at the origin = infinity); the sun's glare card faces you, level with the horizon
  const sk = st.sky;
  sky.update(bgCam, { ...sk, t: T, px: size.h / 1080, leadOff: new THREE.Vector2() });
  if (sk.col) sky.sun.material.uniforms.uCol.value.setRGB(...sk.col);
  sky.sun.up.set(0, 1, 0); bgCam.getWorldPosition(_v); sky.sun.lookAt(_v);
  // overlays: fade, subtitles, look-here cue (+ the sound leaning toward it)
  ui.setFade(fadeAt(t));
  ui.subtitle(subtitleAt(t));
  let fdir;
  if (stage.focus === 'ardent') { const c = F.W.carrier(0, T, null); fdir = c.visible && c.p ? c.p.clone().sub(P.eye) : st.cam.look.clone().sub(st.cam.pos); }
  else if (stage.focus === 'pt') fdir = (P.pt || st.cam.look).clone().sub(P.eye);
  else fdir = st.cam.look.clone().sub(st.cam.pos);
  fdir.normalize().applyQuaternion(_q.copy(rig.quaternion).invert());
  const az = ui.lookCue(fdir, dt, t < STG.end - 0.2 && fadeAt(t) < 0.5);
  audio.setPan(Math.sin(az) * 0.6);
  ui.follow(dt);
  // render: sky layer, clear depth, the set
  renderer.info.reset();
  renderer.clear();
  renderer.render(F.bg, bgCam);
  renderer.clearDepth();
  renderer.render(F.fg, camera);
  const inf = renderer.info.render, k = stage.id;
  const s = stats[k] || (stats[k] = { n: 0, calls: 0, tris: 0, maxCalls: 0, maxTris: 0, cpu: 0, maxCpu: 0, glows: 0, sprites: 0 });
  s.n++; s.calls += inf.calls; s.tris += inf.triangles; s.maxCalls = Math.max(s.maxCalls, inf.calls); s.maxTris = Math.max(s.maxTris, inf.triangles);
  s.cpu += cpu; s.maxCpu = Math.max(s.maxCpu, cpu); s.glows = Math.max(s.glows, F.glowL.count); s.sprites = Math.max(s.sprites, F.fx.fire.count + F.fx.smoke.count + F.fx.bolts.count);
  lastStageInfo = { stage: k, shot: shot.id, T, eye: P.eye.toArray().map((x) => +x.toFixed(1)), S, calls: inf.calls, tris: inf.triangles, cpu: +cpu.toFixed(2), programs: renderer.info.programs?.length };
}

// ---------------------------------------------------------------- playback state
let mode = 'idle';           // idle | preroll | playing | paused | ended
let prerollT = 0, hold = Q.has('hold') ? +Q.get('hold') : null, last = performance.now(), endT = 0;
const startAt = Q.has('scene') ? (STG.list.find((s) => s.id === Q.get('scene')) || STG.list[0]).from : +(Q.get('t') || 0);
function play(from = startAt) { mode = 'preroll'; prerollT = 0; audio.stopAll(); audio.from = from; curStage = null; }
function begin() { audio.ctx.resume(); audio.start(audio.from, 0.15); mode = 'playing'; }
async function togglePause() {
  if (mode === 'playing') { await audio.pause(); mode = 'paused'; }
  else if (mode === 'paused') { await audio.resume(); mode = 'playing'; }
  else if (mode === 'ended') play(0);
}
function restart() { play(0); }
const filmTime = () => (hold !== null ? hold : mode === 'idle' || mode === 'preroll' ? audio.from : Math.max(0, audio.now()));

// ---------------------------------------------------------------- input: controller A/X pause-resume, B/Y restart;
// at the end, A/X, trigger or a pinch replays. No input needed: it just plays.
const prevBtn = new Map();
function pollInput() {
  const sess = renderer.xr.getSession(); if (!sess) return;
  for (const src of sess.inputSources) {
    const gp = src.gamepad; if (!gp || src.hand) continue;
    const key = src.handedness, prev = prevBtn.get(key) || [], now = gp.buttons.map((b) => b.pressed);
    const edge = (i) => now[i] && !prev[i];
    if (edge(4)) togglePause();          // A (right) / X (left)
    if (edge(5)) restart();              // B (right) / Y (left)
    prevBtn.set(key, now);
  }
}
for (let i = 0; i < 2; i++) renderer.xr.getController(i).addEventListener('select', () => { if (mode === 'ended') play(0); });
addEventListener('keydown', (e) => {
  if (e.code === 'Space') { togglePause(); e.preventDefault(); }
  if (e.code === 'KeyR') restart();
});

// ---------------------------------------------------------------- session / screen preview
let onScreen = false;
async function enterVR() {
  audio.ctx.resume();   // inside the click: unlocks sound in the Quest browser
  if (!navigator.xr) return;
  const sess = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  sess.addEventListener('end', () => { audio.pause(); mode = mode === 'ended' ? 'ended' : 'paused'; document.body.classList.remove('in-vr'); $('vrbtn').textContent = 'ENTER VR'; });
  await renderer.xr.setSession(sess);
  document.body.classList.add('in-vr'); $('vrbtn').textContent = 'EXIT VR';
  seatWait = 10;
  if (mode === 'idle' || mode === 'ended') play(); else if (mode === 'paused') togglePause();
}
function watchOnScreen() {
  audio.ctx.resume(); onScreen = true; document.body.classList.add('on-screen');
  camera.position.copy(seat); renderer.setSize(innerWidth, innerHeight);
  play();
}
{ const b = $('vrbtn'), n = $('xrnote');
  const no = (m) => { b.disabled = true; n.textContent = m; };
  if (!navigator.xr) no(window.isSecureContext === false ? 'VR needs a secure (https) page.' : 'No WebXR here: open this page in the Meta Quest browser. You can still watch it on screen.');
  else navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) { b.disabled = false; n.textContent = ''; } else no('No VR headset found: open this page in the Meta Quest browser. You can still watch it on screen.'); }).catch(() => no('VR is not allowed on this page.'));
  b.addEventListener('click', () => { const s = renderer.xr.getSession(); if (s) s.end(); else enterVR().catch((e) => { n.textContent = 'Could not start VR: ' + (e.message || e); }); });
  $('screenbtn').addEventListener('click', watchOnScreen);
}
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight); camera.aspect = bgCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); bgCam.updateProjectionMatrix(); });
// drag to look (screen preview)
{ let drag = null; const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, deskYaw, deskPitch]; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => { if (!drag) return; deskYaw = drag[2] + (e.clientX - drag[0]) * 0.005; deskPitch = THREE.MathUtils.clamp(drag[3] + (e.clientY - drag[1]) * 0.005, -1.4, 1.4); }); }

// ---------------------------------------------------------------- the loop
renderer.setAnimationLoop((time, xrFrame) => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!renderer.xr.isPresenting) {   // screen preview / tests: the head is the seat, turned by dragging
    camera.position.copy(seat); camera.quaternion.setFromEuler(_e.set(deskPitch, deskYaw, 0, 'YXZ'));
    bgCam.position.copy(camera.position); bgCam.quaternion.copy(camera.quaternion);
  } else {
    pollInput();
    if (seatWait > 0 && --seatWait === 0 && camera.position.y > 0.2) { seat.copy(camera.position); log(`seat ${seat.toArray().map((x) => x.toFixed(2))}`); }
  }
  if (mode === 'preroll') { prerollT += dt; if (prerollT > (renderer.xr.isPresenting ? 1.5 : 0.3) && seatWait === 0) begin(); }
  let t = filmTime();
  if (mode === 'playing' && hold === null && t >= STG.end + 2.2) { mode = 'ended'; endT = now; }
  frame(t, dt);
  // cards
  if (mode === 'paused') ui.message(['PAUSED', 'A / X  resume   ·   B / Y  restart'], 1);
  else if (mode === 'ended') ui.message(['', 'A / X, trigger or pinch: watch again'], Math.min(1, (now - endT) / 800));
  else ui.message(null);
  if (mode === 'idle' && !Q.has('autoplay')) ui.setFade(0);
});
if (Q.get('autoplay') === '1') { play(); }

// ---------------------------------------------------------------- test hooks (ForemanBox: tools/test-vr.mjs)
window.__vr = {
  stages: STG.list.map((s) => ({ id: s.id, title: s.title, from: +s.from.toFixed(3), to: +s.to.toFixed(3), S: s.S, lod: s.lod })),
  end: STG.end, hold: (t) => { hold = t; }, release: () => { hold = null; },
  state: () => ({ mode, t: filmTime(), stage: STG.at(Math.min(filmTime(), STG.end - 1e-3)).id, info: lastStageInfo, audio: audio.state, ctx: audio.ctx.state }),
  stats: () => Object.fromEntries(Object.entries(stats).map(([k, s]) => [k, { frames: s.n, avgCalls: +(s.calls / s.n).toFixed(1), maxCalls: s.maxCalls, avgTris: Math.round(s.tris / s.n), maxTris: s.maxTris, avgCpuMs: +(s.cpu / s.n).toFixed(2), maxCpuMs: +s.maxCpu.toFixed(2), maxGlows: s.glows, maxSprites: s.sprites }])),
  resetStats: () => { for (const k in stats) delete stats[k]; },
  cues: () => audio.list().map((c) => ({ file: c.file, t0: +c.t0.toFixed(3), t1: +c.t1.toFixed(3), vol: c.vol, voice: !!c.voice, oneShot: !!c.oneShot, duck: !!c.duck })),
  lines: () => LINES.map((l) => ({ id: l.id, start: l.start, len: l.len, text: l.text })),
  play, togglePause, restart, renderer, F,
  bake: () => { const W = F.W, orig = W.shardHold.orig || W.shardHold, cur = W.shardHold; W.shardHold = orig; const B = bakeShards(W, STG.end); W.shardHold = cur;
    const u8 = new Uint8Array(B.data.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { meta: { key: B.key, hz: B.hz, nf: B.nf, meta: B.meta }, b64: btoa(bin) }; },
};
// warm-up: one frame of every scene so the shader programs are compiled before playback
status('Preparing scenes...');
for (const s of STG.list) frame(Math.min(s.to - 0.05, s.from + 0.5), 0.016);
curStage = null; for (const k in stats) delete stats[k];
// VR-only world overrides (the film's 2D renders are untouched):
//  - our fighters hold their pre-battle pose through the battle's first 1.75 s (in the film the battle shot flies
//    them by hand; world5's melee blend would start drifting them out of their blocks before the cut)
{ const W = F.W, fp = W.fighterPose; W.fighterPose = (f, T) => fp(f, Math.min(T, W.tB - 1e-3)); }
//  - the Shards' emerge tracks from the offline bake (bake.js), if it matches this timeline
{ const W = F.W;
  try {
    const meta = await (await fetch('data/shards.json')).json();
    if (meta.key !== bakeKey(W, STG.end)) throw new Error('stale bake (timeline changed)');
    const buf = await (await fetch('data/shards.bin')).arrayBuffer();
    installShardBake(W, { ...meta, data: new Float32Array(buf) }); log(`shard bake: ${meta.meta.length} craft, ${(buf.byteLength / 1e6).toFixed(1)} MB`);
  } catch (e) { log('shard bake not used: ' + (e.message || e)); } }
status('');
document.body.classList.add('ready');
log('ready');
