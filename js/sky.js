// The sky: a starfield with a Milky Way band (procedural), the Sun as a glare billboard, and the ARKS - one
// "star that moves wrong" for the opening and the 26-point cluster the Farsight scope resolves. The whole group
// follows the camera, so it sits at infinity.
import * as THREE from 'three';
import { NOISE, TAIL } from './noise.js';

export const SKY_R = 4500;
// Galactic frame (arbitrary but fixed): the ARKS come from roughly the direction of Sagittarius, i.e. near the
// galactic centre, but well off the bright band (an 'empty patch of sky').
export const GAL_N = new THREE.Vector3(0.28, 0.93, -0.22).normalize();
export const GAL_C = new THREE.Vector3(-0.55, 0.0, -0.83).projectOnPlane(GAL_N).normalize();
export const ARK_DIR = GAL_C.clone().addScaledVector(GAL_N, -0.34).add(new THREE.Vector3().crossVectors(GAL_N, GAL_C).multiplyScalar(0.24)).normalize();

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r()); }

const STAR_COL = [[0.66, 0.77, 1.0], [0.82, 0.88, 1.0], [1.0, 0.98, 0.95], [1.0, 0.92, 0.78], [1.0, 0.8, 0.6], [1.0, 0.7, 0.5]];

function starMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 }, uPx: { value: 1 }, uKind: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute vec3 aCol;
      uniform float uFade, uPx;
      varying vec3 vCol;
      void main() {
        vCol = aCol * uFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPx;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d2 = dot(q, q) * 4.0;
        float a = exp(-d2 * 5.0);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vCol * a, 1.0);
        ${TAIL}
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
}

function makeStars(rng, n, pick, opt = {}) {
  // v2: simple and uniform - small, near-white points in a narrow brightness range (a few slightly brighter)
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    pick(v);
    pos.set([v.x * SKY_R * 0.98, v.y * SKY_R * 0.98, v.z * SKY_R * 0.98], i * 3);
    const bright = rng() < 0.012;
    const b = (opt.base ?? 0.42) + 0.5 * Math.pow(rng(), 2.5) + (bright ? 1.1 : 0);
    const tint = rng();
    const c = tint < 0.2 ? [0.86, 0.92, 1.0] : tint > 0.88 ? [1.0, 0.94, 0.86] : [1.0, 1.0, 1.0];
    col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
    size[i] = (opt.size ?? 2.3) + (bright ? 0.9 : 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const p = new THREE.Points(g, starMaterial());
  p.frustumCulled = false;
  return p;
}

export function createSky() {
  const rng = mulberry(20612161);
  const group = new THREE.Group();
  group.renderOrder = -10;
  const GE = new THREE.Vector3().crossVectors(GAL_N, GAL_C);
  // 1) Milky Way band (inside of a big sphere)
  const mw = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 96, 48), new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0.3 }, uN: { value: GAL_N }, uC: { value: GAL_C } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uI; uniform vec3 uN, uC;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float b = dot(d, uN);
        float toC = dot(d, uC);
        // v2: one soft, smooth band, a little brighter and wider toward the galactic centre. No dust lanes, no clumps.
        float w = 0.11 + 0.05 * pow(toC * 0.5 + 0.5, 2.0);
        float band = exp(-pow(b / w, 2.0));
        float along = 0.45 + 0.55 * pow(toC * 0.5 + 0.5, 2.0);
        float soft = 0.88 + 0.12 * fbm(d * 2.2, 2);
        float I = band * along * soft;
        vec3 col = mix(vec3(0.62, 0.68, 0.85), vec3(0.85, 0.82, 0.78), clamp(along - 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col * I * uI, 1.0);
        ${TAIL}
      }`,
    side: THREE.BackSide, depthWrite: false,
  }));
  mw.renderOrder = -10;
  group.add(mw);
  // 2) Stars: uniform + concentrated along the band (more toward the centre)
  const uni = makeStars(rng, 6500, (v) => v.set(gauss(rng), gauss(rng), gauss(rng)).normalize());
  const band = makeStars(rng, 1800, (v) => {     // a light extra density along the band, same look as the rest
    const l = gauss(rng) * 1.3, b = gauss(rng) * 0.1;
    v.copy(GAL_C).multiplyScalar(Math.cos(l)).addScaledVector(GE, Math.sin(l)).normalize().addScaledVector(GAL_N, Math.tan(b)).normalize();
  }, { base: 0.3 });
  uni.renderOrder = band.renderOrder = -9;
  group.add(uni, band);
  // 3) Scope field: many faint stars within ~1.5 degrees of the ARK direction (only seen through the telescope)
  const t1 = new THREE.Vector3().crossVectors(ARK_DIR, new THREE.Vector3(0, 1, 0)).normalize(), t2 = new THREE.Vector3().crossVectors(ARK_DIR, t1);
  const field = makeStars(rng, 1400, (v) => v.copy(ARK_DIR).addScaledVector(t1, gauss(rng) * 0.016).addScaledVector(t2, gauss(rng) * 0.016).normalize());
  field.renderOrder = -9;
  field.material.uniforms.uFade.value = 0;
  group.add(field);
  // 4) The ARKS: index 0 = the lone "star" of the opening; 1..26 = the cluster
  const NA = 27, apos = new Float32Array(NA * 3), aoff = new Float32Array(NA * 2), aph = new Float32Array(NA), alead = new Float32Array(NA);
  alead[0] = 1;
  for (let i = 0; i < NA; i++) {
    apos.set([ARK_DIR.x * SKY_R * 0.97, ARK_DIR.y * SKY_R * 0.97, ARK_DIR.z * SKY_R * 0.97], i * 3);
    const r = i === 0 ? 0 : 0.00015 + 0.0011 * Math.sqrt(rng()), a = rng() * 6.283;
    aoff.set([Math.cos(a) * r * (1.4), Math.sin(a) * r], i * 2);
    aph[i] = rng() * 100;
  }
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.BufferAttribute(apos, 3));
  ag.setAttribute('aOff', new THREE.BufferAttribute(aoff, 2));
  ag.setAttribute('aPh', new THREE.BufferAttribute(aph, 1));
  ag.setAttribute('aLead', new THREE.BufferAttribute(alead, 1));
  const arks = new THREE.Points(ag, new THREE.ShaderMaterial({
    uniforms: { uLead: { value: 0 }, uLeadOff: { value: new THREE.Vector2() }, uCl: { value: 0 }, uClSpread: { value: 1 }, uT: { value: 0 }, uPx: { value: 1 }, uSize: { value: 3 }, uT1: { value: t1 }, uT2: { value: t2 } },
    vertexShader: /* glsl */ `
      attribute vec2 aOff; attribute float aPh; attribute float aLead;
      uniform float uLead, uCl, uClSpread, uT, uPx, uSize; uniform vec2 uLeadOff; uniform vec3 uT1, uT2;
      varying float vB;
      void main() {
        bool lead = aLead > 0.5;
        vec2 o = lead ? uLeadOff : aOff * uClSpread;
        vec3 p = position + (uT1 * o.x + uT2 * o.y) * ${SKY_R.toFixed(1)};
        float fl = 0.75 + 0.25 * sin(uT * (2.0 + fract(aPh) * 3.0) + aPh);
        vB = lead ? uLead : uCl * fl * (0.6 + 0.4 * fract(aPh * 7.13));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uPx * (lead ? 1.0 + 0.45 * min(uLead, 4.0) : 1.25);
      }`,
    fragmentShader: /* glsl */ `
      varying float vB;
      void main() {
        vec2 q = gl_PointCoord - 0.5; float a = exp(-dot(q, q) * 20.0);
        if (vB * a < 0.003) discard;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.86) * vB * a, 1.0);
        ${TAIL}
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  arks.frustumCulled = false;
  arks.renderOrder = -8;
  group.add(arks);
  // 5) The Sun: a camera-facing glare billboard (core + halo + faint rays + an anamorphic streak)
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 }, uCore: { value: 0.02 }, uStreak: { value: 0.4 }, uCol: { value: new THREE.Color(1.0, 0.93, 0.82) } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uI, uCore, uStreak; uniform vec3 uCol;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float core = smoothstep(uCore, uCore * 0.7, r) * 40.0;
        float halo = exp(-r / (uCore * 1.6)) * 6.0 + exp(-r * 9.0) * 0.6 + exp(-r * 3.0) * 0.12;
        float ang = atan(vUv.y, vUv.x);
        float rays = pow(abs(cos(ang * 3.0)), 60.0) * exp(-r * 6.0) * 0.5 + pow(abs(cos(ang * 2.0 + 0.4)), 120.0) * exp(-r * 4.0) * 0.3;
        float streak = exp(-abs(vUv.y) * 160.0) * exp(-abs(vUv.x) * 2.2) * uStreak;
        float e = 1.0 - smoothstep(0.85, 1.0, r);
        vec3 c = uCol * (core + halo + rays) + vec3(0.6, 0.75, 1.0) * streak;
        gl_FragColor = vec4(c * uI * e, 1.0);
        ${TAIL}
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  sun.renderOrder = -7;
  group.add(sun);

  const _q = new THREE.Quaternion();
  return {
    group, sun, arks, field,
    // p: { stars, mw, sunDir (Vector3), sunI, sunSize (angular half-size, radians), sunCore, streak, lead,
    //      leadOff (Vector2, radians), cluster, spread, field, t, px }
    update(camera, p) {
      camera.getWorldPosition(group.position);
      for (const s of [uni, band]) { s.material.uniforms.uFade.value = p.stars; s.material.uniforms.uPx.value = p.px; }
      field.material.uniforms.uFade.value = p.field || 0; field.material.uniforms.uPx.value = p.px * 0.8;
      mw.material.uniforms.uI.value = p.mw;
      const sd = p.sunDir;
      sun.visible = p.sunI > 0;
      sun.position.copy(sd).multiplyScalar(SKY_R * 0.9);
      camera.getWorldQuaternion(_q);
      sun.quaternion.copy(_q);
      const s = Math.tan(p.sunSize) * SKY_R * 0.9 * 2;
      sun.scale.set(s, s, 1);
      sun.material.uniforms.uI.value = p.sunI;
      sun.material.uniforms.uCore.value = p.sunCore;
      sun.material.uniforms.uStreak.value = p.streak;
      const u = arks.material.uniforms;
      u.uLead.value = p.lead || 0; u.uLeadOff.value.copy(p.leadOff || new THREE.Vector2());
      u.uCl.value = p.cluster || 0; u.uClSpread.value = p.spread || 1; u.uT.value = p.t; u.uPx.value = p.px; u.uSize.value = p.arkSize || 3.2;
    },
  };
}
