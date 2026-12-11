// vr-ui.js : the few things the cutscene draws on top of the film: the fade (a black shell round the head), the
// subtitles (an upright card below the line of sight that follows the head's yaw lazily, never locked to it), the look-here
// cue (a soft pulsing glow at the edge of view on the side the story is, only after you have looked away for a while)
// and the pause / replay cards. Sizes are in metres; the groups live under the rig (which carries the world scale).
import * as THREE from 'three';

function card(w, h, pxW = 1024) {
  const pxH = Math.round(pxW * h / w), c = document.createElement('canvas'); c.width = pxW; c.height = pxH;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.renderOrder = 10001; m.frustumCulled = false;
  return { m, c, g: c.getContext('2d'), tex, key: '' };
}
const FONT = '"Helvetica Neue", "Segoe UI", Arial, sans-serif';

export class VRUI {
  constructor(rig, camera) {
    this.rig = rig; this.camera = camera;
    // the fade: a small black sphere round the eyes, drawn last over everything
    this.fadeMat = new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, opacity: 1, toneMapped: false });
    this.fade = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), this.fadeMat); this.fade.renderOrder = 10000; this.fade.frustumCulled = false;
    camera.add(this.fade);
    // lazy-follow group: at the head, turning after it slowly (yaw only)
    this.hud = new THREE.Group(); rig.add(this.hud); this.hudYaw = null;
    // upright, facing you straight on (no pitch), 1.6 m out and 0.42 m below the eye line (~15 deg down)
    this.sub = card(1.1, 0.2); this.sub.m.position.set(0, -0.42, -1.6); this.hud.add(this.sub.m);
    this.msg = card(1.0, 0.36); this.msg.m.position.set(0, 0, -1.5); this.hud.add(this.msg.m);
    // the look-here glow (head-locked but at the edge of view, soft)
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gg = gc.getContext('2d');
    const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,240,220,1)'); rg.addColorStop(0.25, 'rgba(255,220,180,0.55)'); rg.addColorStop(1, 'rgba(255,200,150,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
    this.cueMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false });
    this.cue = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), this.cueMat); this.cue.renderOrder = 10002; this.cue.frustumCulled = false;
    camera.add(this.cue);
    this.cueA = 0; this.offFor = 0;
    this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._e = new THREE.Euler(0, 0, 0, 'YXZ');
  }
  setFade(a) { this.fadeMat.opacity = a; this.fade.visible = a > 0.001; }
  text(cd, key, draw) {
    if (cd.key === key) return; cd.key = key;
    cd.g.clearRect(0, 0, cd.c.width, cd.c.height); if (key) draw(cd.g, cd.c.width, cd.c.height); cd.tex.needsUpdate = true;
  }
  // head pose in rig space (metres): camera.position / quaternion are the XR pose after the first render
  follow(dt) {
    this._e.setFromQuaternion(this.camera.quaternion, 'YXZ');
    const yaw = this._e.y;
    if (this.hudYaw === null) this.hudYaw = yaw;
    let d = yaw - this.hudYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.35) this.hudYaw += d * Math.min(1, dt * 2.0);   // only re-centre once you have turned away
    this.hud.position.copy(this.camera.position); this.hud.rotation.set(0, this.hudYaw, 0);
  }
  subtitle(s) {
    const key = s ? `${s.label}|${s.text}` : '';
    this.text(this.sub, key, (g, W, H) => {
      g.fillStyle = 'rgba(0,0,0,0.45)'; const r = 26; g.beginPath(); g.roundRect(W * 0.08, 8, W * 0.84, H - 16, r); g.fill();
      g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = `500 26px ${FONT}`; g.fillText(s.label, W / 2, 58);
      g.fillStyle = '#fff'; g.font = `300 54px ${FONT}`; g.fillText(s.text, W / 2, 128);
    });
    this.sub.m.material.opacity = s ? s.a : 0;
  }
  message(lines, a = 1) {
    const key = lines ? lines.join('|') : '';
    this.text(this.msg, key, (g, W, H) => {
      g.textAlign = 'center';
      lines.forEach((l, i) => { g.fillStyle = i ? 'rgba(255,255,255,0.6)' : '#fff'; g.font = i ? `300 34px ${FONT}` : `200 60px ${FONT}`; g.fillText(l, W / 2, 110 + i * 70); });
    });
    this.msg.m.material.opacity = lines ? a : 0;
  }
  // focusDirRig: unit vector (rig space) toward the story. Returns the signed horizontal angle (rad) for the sound pan.
  lookCue(focusDirRig, dt, enabled) {
    const inv = this._q.copy(this.camera.quaternion).invert();
    const d = this._v.copy(focusDirRig).applyQuaternion(inv);   // head space: -z ahead
    const ang = Math.acos(Math.max(-1, Math.min(1, -d.z)));
    this.offFor = ang > 0.70 ? this.offFor + dt : ang < 0.45 ? 0 : this.offFor;   // ~40 deg out for 1.2 s -> show
    const want = enabled && this.offFor > 1.2 ? 1 : 0;
    this.cueA += (want - this.cueA) * Math.min(1, dt * (want ? 1.2 : 3));
    const sx = d.x, sy = d.y, l = Math.hypot(sx, sy) || 1;
    const R = 0.55;   // at 1.2 m, ~25 degrees off centre, on the side the action is
    this.cue.position.set(sx / l * R, sy / l * R * 0.8, -1.2);
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 1000 * 3.2);
    this.cueMat.opacity = this.cueA * pulse * 0.85; this.cue.visible = this.cueMat.opacity > 0.01;
    return Math.atan2(d.x, -d.z);
  }
}
