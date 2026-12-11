// v2 models: deliberately simple, solid, readable shapes with good lighting (no greebles, no lattice spam).
//   Farsight: one big gold mirror of 7 hexagons, three struts to a small secondary, a plain white bus, a layered
//             silver sunshield and one red warning light.
//   Titan Station: a spine, one habitat ring with a warm window band, two solar wings, a dish. Two nav lights.
import * as THREE from 'three';

// ---------------------------------------------------------------- environment map (so metals reflect something)
export function makeEnv(renderer, sunDir, opt = {}) {
  const s = new THREE.Scene();
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sunDir.clone().normalize() }, uSky: { value: new THREE.Color(...(opt.sky || [0.02, 0.022, 0.03])) }, uGround: { value: new THREE.Color(...(opt.ground || [0.006, 0.006, 0.008])) }, uS: { value: opt.sunI ?? 60 } },
    vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uSun, uSky, uGround; uniform float uS; varying vec3 vD;
      void main() { vec3 d = normalize(vD); float s = pow(max(0.0, dot(d, uSun)), 900.0) * uS + pow(max(0.0, dot(d, uSun)), 12.0) * 0.4;
        vec3 c = mix(uGround, uSky, smoothstep(-0.4, 0.6, d.y)) + vec3(1.0, 0.95, 0.85) * s; gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.BackSide,
  }));
  s.add(m);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0, 0.1, 100).texture;
  pm.dispose();
  return tex;
}

const std = (c, r, m, extra = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, metalness: m, ...extra });
export const glow = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * k, c[1] * k, c[2] * k), toneMapped: true });
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
function rod(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 10), mat);
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

// ---------------------------------------------------------------- Farsight array (faces +z; ~30 units across)
export function makeFarsight() {
  const g = new THREE.Group();
  const gold = std([1.0, 0.74, 0.3], 0.3, 0.85, { envMapIntensity: 1.2, emissive: new THREE.Color(0.11, 0.07, 0.02) });
  const dark = std([0.09, 0.09, 0.1], 0.6, 0.4);
  const white = std([0.82, 0.83, 0.85], 0.55, 0.15);
  const silver = std([0.5, 0.48, 0.56], 0.55, 0.35, { side: THREE.DoubleSide, envMapIntensity: 0.4 });
  // primary: 7 hexagons (centre + ring), each slightly tilted toward the focus
  const hexGeo = new THREE.CylinderGeometry(3.3, 3.3, 0.35, 6, 1); hexGeo.rotateX(Math.PI / 2); hexGeo.rotateZ(Math.PI / 6);
  const backGeo = new THREE.CylinderGeometry(3.45, 3.45, 0.5, 6, 1); backGeo.rotateX(Math.PI / 2); backGeo.rotateZ(Math.PI / 6);
  const cells = [[0, 0]];
  for (let i = 0; i < 6; i++) cells.push([Math.cos(i * Math.PI / 3) * 6.15, Math.sin(i * Math.PI / 3) * 6.15]);
  for (const [x, y] of cells) {
    const tilt = new THREE.Euler(y * 0.018, -x * 0.018, 0);
    const z = -0.03 * (x * x + y * y) / 6;
    const seg = new THREE.Mesh(hexGeo, gold); seg.position.set(x, y, z); seg.rotation.copy(tilt); g.add(seg);
    const back = new THREE.Mesh(backGeo, dark); back.position.set(x, y, z - 0.42); back.rotation.copy(tilt); g.add(back);
  }
  // secondary mirror on three struts
  const tip = new THREE.Vector3(0, 0, 11);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + Math.PI / 2; g.add(rod(new THREE.Vector3(Math.cos(a) * 8.2, Math.sin(a) * 8.2, -0.4), tip, 0.14, dark)); }
  const sec = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 6), gold); sec.rotation.x = Math.PI / 2; sec.position.copy(tip); g.add(sec);
  // bus behind the mirror
  const bus = box(7, 5, 4, white); bus.position.set(0, 0, -4.2); g.add(bus);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3, 20), dark); tower.rotation.x = Math.PI / 2; tower.position.set(0, 0, -1.8); g.add(tower);
  // sunshield: 4 spaced silver layers, a long flat diamond under/behind the telescope
  const sh = new THREE.Shape(); sh.moveTo(0, 15); sh.lineTo(9, 3); sh.lineTo(9, -3); sh.lineTo(0, -15); sh.lineTo(-9, -3); sh.lineTo(-9, 3); sh.closePath();
  const shGeo = new THREE.ShapeGeometry(sh);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(shGeo, silver); s.rotation.x = Math.PI / 2; s.rotation.z = Math.PI / 2; s.position.set(0, -9.5 - i * 0.7, -4 + i * 0.2);
    s.scale.setScalar(1.25 - i * 0.04); g.add(s);
  }
  g.add(rod(new THREE.Vector3(0, -2.5, -4.2), new THREE.Vector3(0, -9.5, -4.2), 0.35, dark));
  // a small dish pointing home
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 10, 0, Math.PI * 2, 0, 0.85), white); dish.material = white.clone(); dish.material.side = THREE.DoubleSide;
  dish.position.set(4.6, -1.5, -6.6); dish.rotation.x = -2.2; g.add(dish);
  // red warning light on a short mast
  g.add(rod(new THREE.Vector3(-2.6, 2.5, -4.2), new THREE.Vector3(-2.6, 6.2, -4.2), 0.12, dark));
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 8), glow([1, 0.05, 0.02], 1)); red.position.set(-2.6, 6.5, -4.2); g.add(red);
  const redL = new THREE.PointLight(0xff2010, 0, 30, 1.6); redL.position.set(-2.6, 7.2, -3.4); g.add(redL);
  g.userData = {
    update(t, alarm) {
      const k = alarm ? Math.pow(Math.max(0, Math.sin(t * Math.PI * 1.1)), 2) : 0.06;
      const e = 0.3 + k * 7;
      red.material.color.setRGB(1 * e, 0.05 * e, 0.02 * e);
      redL.intensity = k * 60;
    },
  };
  return g;
}

// ---------------------------------------------------------------- Titan Station (spine along x; ~36 units long)
export function makeStation() {
  const g = new THREE.Group();
  const hull = std([0.8, 0.8, 0.78], 0.5, 0.3);
  const dark = std([0.16, 0.16, 0.18], 0.6, 0.5);
  const panel = std([0.06, 0.08, 0.17], 0.35, 0.55, { envMapIntensity: 1.4 });
  // window band texture for the ring (u = around the ring, v = around the tube; v 0/1 = outer side)
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 96; i++) { if (i % 12 === 5) continue; x.fillStyle = i % 7 === 3 ? '#6a4a2a' : '#ffbe78'; x.fillRect(i * 1024 / 96 + 2, 0, 5, 3); x.fillRect(i * 1024 / 96 + 2, 61, 5, 3); }
  const winTex = new THREE.CanvasTexture(c); winTex.colorSpace = THREE.SRGBColorSpace;
  const ringMat = std([0.78, 0.78, 0.76], 0.5, 0.3, { emissive: new THREE.Color(1.6, 1.1, 0.7), emissiveMap: winTex });
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 20, 24), hull); spine.rotation.z = Math.PI / 2; g.add(spine);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.85, 20, 120), ringMat); ring.rotation.y = Math.PI / 2; g.add(ring);
  const spokes = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; spokes.add(rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, Math.cos(a) * 5.4, Math.sin(a) * 5.4), 0.32, dark)); }
  g.add(spokes);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 24), hull); hub.rotation.z = Math.PI / 2; g.add(hub);
  // solar wings at the -x end
  for (const sz of [-1, 1]) {
    g.add(rod(new THREE.Vector3(-8.5, 0, 0), new THREE.Vector3(-8.5, 0, sz * 15), 0.16, dark));
    const w = box(3.2, 0.08, 11, panel); w.position.set(-8.5, 0, sz * 9); g.add(w);
  }
  // the dish at the +x end (opens toward +x)
  const dishGeo = new THREE.LatheGeometry(Array.from({ length: 16 }, (_, i) => new THREE.Vector2(i / 15 * 3.2, (i / 15) ** 2 * 1.3)), 48);
  const dish = new THREE.Mesh(dishGeo, std([0.9, 0.9, 0.88], 0.38, 0.25, { side: THREE.DoubleSide })); dish.rotation.z = -Math.PI / 2; dish.position.set(11.2, 0, 0); g.add(dish);
  const feed = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glow([0.5, 0.8, 1], 2)); feed.position.set(13.6, 0, 0); g.add(feed);
  g.add(rod(new THREE.Vector3(12.4, 0, 2.6), new THREE.Vector3(13.6, 0, 0), 0.05, dark), rod(new THREE.Vector3(12.4, 0, -2.6), new THREE.Vector3(13.6, 0, 0), 0.05, dark));
  // two nav lights (slow blink)
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glow([1, 0.1, 0.05], 1)); navR.position.set(0, 6.9, 0); g.add(navR);
  const navG = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glow([0.1, 1, 0.25], 1)); navG.position.set(0, -6.9, 0); g.add(navG);
  // the greeting: one soft ring at a time leaving the dish
  const pulses = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 128), new THREE.MeshBasicMaterial({ color: 0x66bbff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    p.rotation.y = Math.PI / 2; g.add(p); pulses.push(p);
  }
  g.userData = {
    update(t, sending) {
      ring.rotation.x = t * 0.04; spokes.rotation.x = t * 0.04;
      const bl = (o) => (((t + o) % 2.4) < 0.15 ? 14 : 0.5);
      navR.material.color.setRGB(bl(0), 0.1 * bl(0), 0.05 * bl(0)); navG.material.color.setRGB(0.1 * bl(1.2), bl(1.2), 0.25 * bl(1.2));
      pulses.forEach((p, i) => {
        const ph = ((t * 0.28 + i / pulses.length) % 1);
        p.visible = sending > 0;
        p.position.set(14 + ph * 70, 0, 0);
        p.scale.setScalar(3 + ph * 18);
        p.material.opacity = sending * (1 - ph) * Math.min(1, ph * 6) * 0.4;
      });
      const f = 1 + 2 * sending * (0.5 + 0.5 * Math.sin(t * 6));
      feed.material.color.setRGB(0.5 * f, 0.8 * f, 1 * f);
    },
  };
  return g;
}
