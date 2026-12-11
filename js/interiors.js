// Small human-scale sets (metres), built from simple shapes and kept dark so the people read as silhouettes:
//   cockpit  Callum's seat in the Beetle: helmet, headrest, canopy bows, a dark panel with one threat light
//            (rendered as a third "near" layer so it never fights the 100 m-unit space scene for depth)
//   booth    a cramped comms booth, Earth in a small window, Callum from behind with the handset
//   room     the inquiry: a plain room with one window, a table, Callum across it, the officer's back in front
//   watch    a dark room, Callum from behind, a wall screen showing the bulletin (a live canvas texture)
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, r = 0.7, m = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, metalness: m, ...extra });
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }

// a seated / standing person as a soft silhouette: head, neck, shoulders, torso (+ optional arms forward)
export function person(mat, { arms = false, phone = false } = {}) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 32, 24), mat); head.scale.set(0.92, 1.12, 1.0); head.position.y = 0.6; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.108, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), mat); hair.scale.set(0.95, 1.1, 1.04); hair.position.set(-0.01, 0.615, 0); g.add(hair);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 16), mat); neck.position.y = 0.47; g.add(neck);
  const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 8, 24), mat); sh.rotation.x = Math.PI / 2; sh.scale.set(1, 1, 0.75); sh.position.y = 0.36; g.add(sh);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.5, 24), mat); torso.scale.set(0.62, 1, 1); torso.position.y = 0.1; g.add(torso);
  if (arms) for (const s of [-1, 1]) {
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 6, 12), mat); up.position.set(0.05, 0.2, s * 0.2); up.rotation.z = 0.5; g.add(up);
    const fo = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.26, 6, 12), mat); fo.position.set(0.24, 0.04, s * 0.15); fo.rotation.z = Math.PI / 2; fo.rotation.x = s * 0.25; g.add(fo);
  }
  if (phone) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.28, 6, 12), mat); arm.position.set(0.02, 0.42, 0.16); arm.rotation.x = -0.5; arm.rotation.z = 0.3; g.add(arm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.04), mat); hand.position.set(0.03, 0.6, 0.12); g.add(hand);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------------------------------------------------------------- cockpit (local frame: nose +X, up +Y). Over the right shoulder:
// the helmet low-left, one canopy bow, a dark panel with three dim screens and the single red threat light.
export function makeCockpit() {
  const g = new THREE.Group();
  const dark = std([0.018, 0.019, 0.021], 0.6, 0.3), suit = std([0.03, 0.032, 0.03], 0.85, 0.0), helm = std([0.07, 0.072, 0.075], 0.7, 0.2);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 48, 32), helm); head.scale.set(1.1, 1.0, 0.95); g.add(head);
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 8, 48, Math.PI), dark); ridge.rotation.x = Math.PI / 2; ridge.rotation.z = Math.PI / 2; g.add(ridge);
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.36, 8, 24), suit); shoulders.rotation.x = Math.PI / 2; shoulders.position.set(-0.04, -0.3, 0); g.add(shoulders);
  g.add(box(0.07, 0.5, 0.36, dark, -0.21, -0.18, 0));
  // one canopy bow ahead, and the sills
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.022, 10, 64, Math.PI), dark); bow.position.set(0.85, -0.2, 0); bow.rotation.y = Math.PI / 2; g.add(bow);
  for (const sd of [-1, 1]) g.add(box(1.6, 0.045, 0.05, dark, 0.35, -0.22, sd * 0.62));
  // panel (a low dark slab ahead), screens, threat light
  const panel = box(0.5, 0.22, 1.1, dark, 0.95, -0.44, 0); g.add(panel);
  const screens = [];
  for (const z of [-0.28, 0.0, 0.28]) {
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.11), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    sc.position.set(0.7, -0.33, z); sc.rotation.y = -Math.PI / 2; sc.rotateX(-0.5); g.add(sc); screens.push(sc);
  }
  const threat = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  threat.position.set(0.7, -0.27, 0.12); g.add(threat);
  const threatLight = new THREE.PointLight(0xff2010, 0, 1.6, 2); threatLight.position.set(0.55, -0.15, 0.1); g.add(threatLight);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData = {
    eye: V(-0.62, 0.3, -0.24),
    // threat: 0 off, 1 steady, 2 flashing (LAUNCH)
    update(t, threatMode) {
      const on = threatMode === 0 ? 0.05 : threatMode === 1 ? 1 : (Math.floor(t * 5.4) % 2 ? 1 : 0.2);
      threat.material.color.setRGB(2.5 * on + 0.05, 0.15 * on, 0.06 * on);
      threatLight.intensity = 0.7 * on;
      screens.forEach((sc, i) => sc.material.color.setRGB(0.016, 0.034 + 0.006 * i, 0.032));
    },
  };
  return g;
}

// ---------------------------------------------------------------- comms booth (window toward +X)
export function makeBooth() {
  const g = new THREE.Group();
  const wall = std([0.16, 0.17, 0.18], 0.85, 0.2), panel = std([0.08, 0.085, 0.09], 0.5, 0.5), skin = std([0.05, 0.045, 0.045], 0.75, 0.0);
  // far wall with a window hole (0.8 x 0.5), centred at y=1.45
  const X = 1.3, wy = 1.45, ww = 0.8, wh = 0.5;
  g.add(box(0.08, wy - wh / 2, 2.2, wall, X, (wy - wh / 2) / 2, 0));
  g.add(box(0.08, 2.4 - (wy + wh / 2), 2.2, wall, X, (2.4 + wy + wh / 2) / 2, 0));
  g.add(box(0.08, wh, (2.2 - ww) / 2, wall, X, wy, -(ww / 2 + (2.2 - ww) / 4)));
  g.add(box(0.08, wh, (2.2 - ww) / 2, wall, X, wy, (ww / 2 + (2.2 - ww) / 4)));
  // window frame
  const frame = std([0.05, 0.05, 0.055], 0.4, 0.6);
  g.add(box(0.12, 0.05, ww + 0.1, frame, X - 0.02, wy - wh / 2, 0), box(0.12, 0.05, ww + 0.1, frame, X - 0.02, wy + wh / 2, 0), box(0.12, wh, 0.05, frame, X - 0.02, wy, -ww / 2), box(0.12, wh, 0.05, frame, X - 0.02, wy, ww / 2));
  // side walls, ceiling, floor
  g.add(box(2.6, 2.4, 0.08, wall, 0, 1.2, -1.1), box(2.6, 2.4, 0.08, wall, 0, 1.2, 1.1), box(2.6, 0.08, 2.2, wall, 0, 2.4, 0), box(2.6, 0.08, 2.2, panel, 0, 0, 0));
  // console under the window with a small call screen
  g.add(box(0.5, 0.08, 1.4, panel, X - 0.3, 1.0, 0));
  g.add(box(0.06, 0.3, 1.4, panel, X - 0.06, 1.12, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.55, 0.65) }));
  scr.position.set(X - 0.1, 1.17, 0.35); scr.rotation.y = -Math.PI / 2; g.add(scr);
  // Callum from behind, seated, the handset at his right ear
  const cal = person(skin, { phone: true }); cal.position.set(0.25, 0.85, 0.08); cal.rotation.y = 0; g.add(cal);
  // lights: cool earthlight through the window, a warm dim practical overhead, the screen's glow
  const earth = new THREE.DirectionalLight(0xa8c8ff, 2.2); earth.position.set(6, 2.2, -0.6); earth.target.position.set(0, 1, 0); g.add(earth, earth.target);
  earth.castShadow = true; earth.shadow.mapSize.set(2048, 2048); Object.assign(earth.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 }); earth.shadow.bias = -0.0005;
  const top = new THREE.PointLight(0xffb070, 0.35, 4, 2); top.position.set(-0.3, 2.2, 0.4); g.add(top);
  const glow = new THREE.PointLight(0x60c0ff, 0.5, 2.2, 2); glow.position.set(X - 0.3, 1.25, 0.3); g.add(glow);
  g.add(new THREE.HemisphereLight(0x223344, 0x050505, 0.25));
  g.userData = {
    window: V(X, wy, 0),
    update(t, ring) { const f = ring ? (Math.floor(t * 2.5) % 2 ? 1.6 : 0.6) : 1; scr.material.color.setRGB(0.25 * f, 0.55 * f, 0.65 * f); glow.intensity = 0.5 * f; },
  };
  return g;
}

// ---------------------------------------------------------------- inquiry room (window in the -Z wall, camera behind the officer)
export function makeRoom() {
  const g = new THREE.Group();
  const wall = std([0.42, 0.43, 0.44], 0.9, 0.0), floor = std([0.18, 0.18, 0.19], 0.8, 0.0), table = std([0.22, 0.22, 0.23], 0.45, 0.3);
  const dark = std([0.03, 0.03, 0.032], 0.8, 0.0), cal = std([0.07, 0.068, 0.068], 0.8, 0.0);
  const W = 5, D = 4.4, Hh = 2.8;
  g.add(box(W, 0.06, D, floor, 0, 0, 0), box(W, 0.06, D, wall, 0, Hh, 0));
  g.add(box(0.08, Hh, D, wall, -W / 2, Hh / 2, 0), box(0.08, Hh, D, wall, W / 2, Hh / 2, 0));
  // back wall (behind Callum, -X) with one window
  const bx = -2.1, wy = 1.6, ww = 1.6, wh = 0.9;
  g.add(box(0.08, wy - wh / 2, D, wall, bx, (wy - wh / 2) / 2, 0));
  g.add(box(0.08, Hh - (wy + wh / 2), D, wall, bx, (Hh + wy + wh / 2) / 2, 0));
  g.add(box(0.08, wh, (D - ww) / 2 - 0.6, wall, bx, wy, -(ww / 2 + ((D - ww) / 2 - 0.6) / 2) - 0.6));
  g.add(box(0.08, wh, (D - ww) / 2 + 0.6, wall, bx, wy, (ww / 2 + ((D - ww) / 2 + 0.6) / 2) - 0.6));
  // table, chairs
  g.add(box(1.0, 0.05, 1.6, table, 0, 0.74, 0), box(0.06, 0.72, 0.06, dark, 0.4, 0.37, 0.7), box(0.06, 0.72, 0.06, dark, -0.4, 0.37, 0.7), box(0.06, 0.72, 0.06, dark, 0.4, 0.37, -0.7), box(0.06, 0.72, 0.06, dark, -0.4, 0.37, -0.7));
  g.add(box(0.45, 0.05, 0.45, dark, -0.85, 0.46, 0), box(0.05, 0.5, 0.45, dark, -1.07, 0.72, 0));
  // Callum (seated behind the table, facing +X) and the officer (back to camera, +X side)
  const c = person(cal, { arms: true }); c.position.set(-0.82, 0.62, 0); g.add(c);
  const o = person(dark, { arms: true }); o.position.set(0.95, 0.66, -0.25); o.rotation.y = Math.PI; o.scale.setScalar(1.04); g.add(o);
  g.add(box(0.45, 0.05, 0.45, dark, 0.95, 0.46, -0.25));
  const papers = box(0.3, 0.005, 0.22, std([0.75, 0.75, 0.72], 0.9, 0), 0.25, 0.768, -0.3); g.add(papers);
  // light: the window (cool, from behind Callum - he is half silhouette), soft overhead
  const win = new THREE.DirectionalLight(0xbfd4ff, 2.0); win.position.set(-8, 2.6, -0.6); win.target.position.set(0, 0.8, 0); g.add(win, win.target);
  win.castShadow = true; win.shadow.mapSize.set(2048, 2048); Object.assign(win.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 }); win.shadow.bias = -0.0005;
  const over = new THREE.PointLight(0xfff0dd, 0.9, 6, 2); over.position.set(0.2, 2.6, 0); g.add(over);
  g.add(new THREE.HemisphereLight(0x8090a0, 0x202020, 0.35));
  g.userData = { window: V(bx, wy, -0.6) };
  return g;
}

// ---------------------------------------------------------------- watch: a dark room, a wall screen with the bulletin
export function makeWatch(screenCanvas) {
  const g = new THREE.Group();
  const wall = std([0.06, 0.065, 0.07], 0.9, 0.0), skin = std([0.03, 0.03, 0.032], 0.7, 0.0);
  g.add(box(6, 0.06, 6, wall, 0, 0, 0), box(0.08, 3, 6, wall, 2.2, 1.5, 0), box(6, 3, 0.08, wall, 0, 1.5, -2.5), box(6, 3, 0.08, wall, 0, 1.5, 2.5));
  const tex = new THREE.CanvasTexture(screenCanvas); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 2.2, 2.4) }));
  screen.position.set(2.14, 1.55, 0); screen.rotation.y = -Math.PI / 2; g.add(screen);
  g.add(box(0.04, 1.16, 2.0, std([0.01, 0.01, 0.01], 0.4, 0.5), 2.2, 1.55, 0));
  const cal = person(skin); cal.position.set(0.2, 1.0, 0.35); g.add(cal);
  const spill = new THREE.PointLight(0x9fc8ff, 2.4, 6, 1.6); spill.position.set(1.6, 1.6, 0); g.add(spill);
  g.add(new THREE.HemisphereLight(0x101820, 0x000000, 0.2));
  g.userData = { tex, screen };
  return g;
}
