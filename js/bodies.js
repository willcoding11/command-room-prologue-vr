// Lit, procedurally textured planets and moons (no downloaded textures): Pluto (with its pale "heart" and blue
// haze), Charon, Earth (continents, oceans with sun glint, clouds, city lights on the night side, blue limb),
// the Moon (maria and craters), Mars, Saturn (bands, rings with the planet's shadow, ring shadow on the planet)
// and Titan (thick orange haze). Every body takes a shared world-space "direction to the Sun" vector.
import * as THREE from 'three';
import { NOISE, TAIL } from './noise.js';

export const KIND = { pluto: 1, charon: 2, earth: 3, moon: 4, mars: 5, saturn: 6, titan: 7 };

const SURF_FRAG = /* glsl */ `
uniform vec3 uSun; uniform mat3 uRot; uniform float uT, uAmb, uBump, uExp;
uniform vec3 uCenter; uniform float uR; uniform vec3 uRingN; uniform float uRingIn, uRingOut;
varying vec3 vObj; varying vec3 vW;
${NOISE}
float ringDensity(float r) {
  if (r < 1.24 || r > 2.27) return 0.0;
  float d = r < 1.53 ? 0.18 : r < 1.95 ? 0.9 : r < 2.03 ? 0.06 : 0.62;
  if (r > 2.205 && r < 2.215) d = 0.05;
  d *= 0.8 + 0.2 * snoise(vec3(r * 90.0, 0.0, 0.0)) + 0.1 * snoise(vec3(r * 400.0, 1.0, 0.0));
  return clamp(d, 0.0, 1.0);
}
// Height (for the bump) and albedo, per kind. p = point on the unit sphere (object space).
float height(vec3 p) {
#if KIND == 1
  return craters(p * 6.0) * 0.5 + fbm(p * 10.0, 4) * 0.25;
#elif KIND == 2
  return craters(p * 5.0) * 0.8 + craters(p * 13.0) * 0.3 + fbm(p * 9.0, 3) * 0.2;
#elif KIND == 3
  return fbm(p * 1.6, 6) > 0.04 ? ridged(p * 5.0, 5) * 0.4 : 0.0;
#elif KIND == 4
  return craters(p * 4.0) * 0.9 + craters(p * 11.0) * 0.4 + craters(p * 29.0) * 0.18 + fbm(p * 40.0, 2) * 0.05;
#elif KIND == 5
  return craters(p * 5.0) * 0.5 + ridged(p * 3.0, 5) * 0.4;
#else
  return 0.0;
#endif
}
vec3 albedo(vec3 p, out float spec, out vec3 emis, float night) {
  spec = 0.0; emis = vec3(0.0);
#if KIND == 1
  vec3 H = normalize(vec3(0.3, 0.15, 0.94));
  float hd = dot(p, H);
  float heart = smoothstep(0.8, 0.88, hd + 0.06 * fbm(p * 4.0, 3));
  float cth = smoothstep(0.05, -0.12, abs(p.y + 0.12) - 0.22 + 0.18 * fbm(p * 2.5, 4)) * (1.0 - heart);
  vec3 a = mix(vec3(0.6, 0.53, 0.45), vec3(0.3, 0.18, 0.12), cth);
  a = mix(a, vec3(0.95, 0.93, 0.9), heart);
  return a * (0.82 + 0.18 * fbm(p * 18.0, 3));
#elif KIND == 2
  float pole = smoothstep(0.7, 0.9, p.y + 0.08 * fbm(p * 5.0, 3));
  return mix(vec3(0.5, 0.49, 0.48), vec3(0.32, 0.2, 0.15), pole) * (0.85 + 0.15 * fbm(p * 14.0, 3));
#elif KIND == 3
  float c = fbm(p * 1.6, 6) + 0.08 * fbm(p * 7.0, 3);
  float land = smoothstep(0.03, 0.06, c);
  float lat = abs(p.y);
  float ice = smoothstep(0.8, 0.87, lat + 0.05 * fbm(p * 5.0, 3));
  float m = fbm(p * 3.0 + 5.0, 4);
  float dryBelt = smoothstep(0.12, 0.22, lat) * smoothstep(0.45, 0.32, lat);
  vec3 green = vec3(0.07, 0.14, 0.05), dry = vec3(0.3, 0.25, 0.15), desert = vec3(0.62, 0.48, 0.3);
  vec3 lc = mix(green, dry, smoothstep(-0.1, 0.25, -m));
  lc = mix(lc, desert, dryBelt * smoothstep(0.0, 0.2, -m + 0.1));
  lc *= 0.85 + 0.3 * ridged(p * 6.0, 3) * 0.6;
  vec3 oc = mix(vec3(0.008, 0.03, 0.09), vec3(0.02, 0.1, 0.2), smoothstep(-0.25, 0.03, c));
  vec3 a = mix(oc, lc, land);
  a = mix(a, vec3(0.9, 0.92, 0.95), ice);
  spec = (1.0 - land) * (1.0 - ice);
  float city = land * (1.0 - ice) * smoothstep(0.55, 0.85, fbm(p * 48.0, 3) + 0.45 * fbm(p * 7.0, 3) + 0.25);
  emis = vec3(1.0, 0.68, 0.32) * city * night * 0.9;
  return a;
#elif KIND == 4
  float maria = smoothstep(0.05, 0.3, fbm(p * 1.4 + 2.0, 5));
  vec3 a = mix(vec3(0.6, 0.59, 0.57), vec3(0.27, 0.27, 0.28), maria);
  return a * (0.85 + 0.15 * fbm(p * 20.0, 3));
#elif KIND == 5
  float dark = smoothstep(0.0, 0.3, fbm(p * 2.0 + 4.0, 5));
  vec3 a = mix(vec3(0.66, 0.34, 0.17), vec3(0.3, 0.16, 0.1), dark);
  float cap = smoothstep(0.86, 0.9, p.y + 0.04 * fbm(p * 8.0, 3));
  return mix(a, vec3(0.92, 0.9, 0.88), cap) * (0.85 + 0.15 * fbm(p * 16.0, 3));
#elif KIND == 6
  // gas giant (Cassini / Juno reference): zonal belts and zones, jets that shear the cloud deck at different speeds
  // per latitude (differential rotation over uT), turbulent eddies and festoons at the belt edges, streaks stretched
  // along longitude, storm ovals, fine cloud texture for close range; muted Saturn palette, bluish-grey poles.
  float lat = asin(clamp(p.y, -1.0, 1.0));
  float jet = sin(lat * 14.0) * 0.6 + sin(lat * 31.0 + 0.7) * 0.25;
  float sh = jet * uT * 0.0008;
  vec3 pr = vec3(p.x * cos(sh) - p.z * sin(sh), p.y, p.x * sin(sh) + p.z * cos(sh));
  float lon = atan(pr.z, pr.x);
  vec3 st = vec3(pr.x * 2.2, pr.y * 9.0, pr.z * 2.2);                  // streaky: low frequency along longitude
  float wv = fbm(st + vec3(3.1, 0.0, 1.7), 5) * 0.03 + fbm(st * 3.3 + 7.0, 4) * 0.012;
  float w = lat + wv;
  float b = 0.5 + 0.28 * sin(w * 21.0 + 1.3) + 0.16 * sin(w * 47.0 + 0.4) + 0.08 * sin(w * 113.0);
  float edge = abs(cos(w * 21.0 + 1.3));                                 // turbulence lives at belt / zone edges
  float ed = fbm(vec3(pr.x * 7.0, pr.y * 26.0, pr.z * 7.0) + vec3(0.0, b * 2.0, 0.0), 5);
  b += (ed * 0.22 + fbm(pr * 40.0, 3) * 0.05) * (0.4 + 0.6 * edge);
  vec3 zone = vec3(0.86, 0.79, 0.64), belt = vec3(0.6, 0.46, 0.31), dk = vec3(0.42, 0.32, 0.22);
  vec3 a = mix(belt, zone, smoothstep(0.25, 0.75, b));
  a = mix(a, dk, smoothstep(0.62, 0.95, ed * (1.0 - b)) * 0.6);
  // storms: one large pale-orange oval with a dark collar, a string of small white ovals
  vec2 so = vec2((lon - 1.1) * cos(lat) * 1.1, (lat + 0.36) * 2.4);
  float sr = length(so);
  float swirl = fbm(vec3(so * 9.0, 2.0) + vec3(sin(sr * 18.0 - uT * 0.02), cos(sr * 18.0), 0.0) * 0.4, 4);
  a = mix(a, vec3(0.8, 0.55, 0.35) * (0.9 + 0.2 * swirl), smoothstep(0.13, 0.09, sr));
  a = mix(a, dk * 0.9, smoothstep(0.03, 0.0, abs(sr - 0.14)) * 0.5);
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    vec2 wo = vec2((lon - (-2.0 + fk * 0.9)) * cos(lat) * 1.6, (lat - 0.62) * 4.0);
    a = mix(a, vec3(0.92, 0.9, 0.84), smoothstep(0.07, 0.03, length(wo)) * 0.8);
  }
  a = mix(a, vec3(0.52, 0.57, 0.62), smoothstep(0.95, 1.3, abs(lat)));
  return a * (0.92 + 0.08 * fbm(pr * 140.0, 2));
#elif KIND == 7
  float b = 0.5 + 0.5 * sin(p.y * 6.0 + fbm(p * 2.0, 3));
  return mix(vec3(0.85, 0.55, 0.22), vec3(0.75, 0.45, 0.16), b * 0.4);
#else
  return vec3(0.5);
#endif
}
void main() {
  vec3 p = normalize(vObj);
  vec3 t1 = normalize(cross(p, abs(p.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(p, t1);
  float e = 0.0025;
  vec3 nObj = p;
  if (uBump > 0.0) {
    float h0 = height(p), h1 = height(normalize(p + t1 * e)), h2 = height(normalize(p + t2 * e));
    nObj = normalize(p - uBump * ((h1 - h0) * t1 + (h2 - h0) * t2) / e * 0.01);
  }
  vec3 N = normalize(uRot * nObj), Ng = normalize(uRot * p);
  vec3 L = normalize(uSun);
  vec3 V = normalize(cameraPosition - vW);
  float ndl = dot(N, L), ndlg = dot(Ng, L);
#if KIND == 7
  float lam = smoothstep(-0.25, 0.7, ndlg);
#else
  float lam = max(0.0, ndl) * smoothstep(-0.08, 0.12, ndlg);
#endif
  float night = smoothstep(0.08, -0.12, ndlg);
  float spec; vec3 emis;
  vec3 a = albedo(p, spec, emis, night);
  float sh = 1.0;
#if KIND == 6
  // shadow of the rings on the planet
  float dn = dot(L, uRingN);
  if (abs(dn) > 1e-3) {
    float tt = -dot(vW - uCenter, uRingN) / dn;
    if (tt > 0.0) { float rr = length(vW + L * tt - uCenter) / uR; sh = 1.0 - 0.85 * ringDensity(rr); }
  }
#endif
  vec3 H = normalize(L + V);
  float sp = spec * pow(max(dot(N, H), 0.0), 70.0) * 1.6 * smoothstep(0.0, 0.1, ndlg);
#if KIND == 6
  // deep atmosphere: Minnaert limb darkening, a soft scattering terminator and a thin bright haze at the lit limb
  float mu = max(dot(Ng, V), 0.0);
  lam = pow(max(ndlg, 0.0), 0.85) * pow(max(mu, 0.02), -0.15) * smoothstep(-0.06, 0.18, ndlg) + 0.03 * smoothstep(-0.25, 0.05, ndlg) * smoothstep(0.08, -0.1, ndlg);
  vec3 haze = vec3(0.55, 0.6, 0.72) * pow(1.0 - mu, 5.0) * smoothstep(-0.15, 0.35, ndlg) * 0.5;
  vec3 c = a * lam * sh * 2.2 + haze * sh + a * uAmb;
#else
  vec3 c = a * lam * sh * 2.2 + vec3(1.0, 0.95, 0.85) * sp * sh + a * uAmb + emis;
#endif
  gl_FragColor = vec4(c * uExp, 1.0);
  ${TAIL}
}`;

const SURF_VERT = /* glsl */ `
varying vec3 vObj; varying vec3 vW;
void main() {
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

function syncRot(mesh, u) { mesh.onBeforeRender = () => { u.uRot.value.setFromMatrix4(mesh.matrixWorld).multiplyScalar(1 / mesh.matrixWorld.getMaxScaleOnAxis()); }; }

export function makeAtmo(R, sun, opt) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun }, uCol: { value: new THREE.Color(...opt.col) }, uPow: { value: opt.pow ?? 3 }, uI: { value: opt.i ?? 1 }, uFwd: { value: opt.fwd ?? 0 }, uIn: { value: opt.inner ?? 0.2 } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vW; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uCol; uniform float uPow, uI, uFwd, uIn;
      varying vec3 vN; varying vec3 vW;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun);
        float nv = max(0.0, dot(N, V));
        float rim = pow(1.0 - nv, uPow);
        // fade the very edge of the shell itself so it has no hard outline
        float edge = smoothstep(0.0, 0.12, nv);
        float lit = smoothstep(-0.3, 0.45, dot(N, L));
        float fwd = pow(max(0.0, dot(L, -V)), 5.0) * smoothstep(-0.45, 0.05, dot(N, L));
        float I = (rim * (lit + uFwd * fwd) + uIn * lit * (1.0 - nv) * 0.3) * edge;
        gl_FragColor = vec4(uCol * I * uI, 1.0);
        ${TAIL}
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  m.renderOrder = 2;
  return m;
}

// makeBody('earth', 100, sunVec, { seg, clouds, atmo, rings, amb })
export function makeBody(kind, R, sun, opt = {}) {
  const g = new THREE.Group();
  const u = {
    uSun: { value: sun }, uRot: { value: new THREE.Matrix3() }, uT: { value: 0 }, uAmb: { value: opt.amb ?? 0.004 },
    uBump: { value: opt.bump ?? ({ pluto: 1.2, charon: 1.4, earth: 0.4, moon: 2.0, mars: 1.0 }[kind] || 0) }, uExp: { value: 1 },
    uCenter: { value: new THREE.Vector3() }, uR: { value: R }, uRingN: { value: new THREE.Vector3(0, 1, 0) }, uRingIn: { value: 1.24 }, uRingOut: { value: 2.27 },
  };
  const seg = opt.seg || 160;
  const surf = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: SURF_VERT, fragmentShader: SURF_FRAG, defines: { KIND: KIND[kind] },
  }));
  surf.scale.setScalar(R);
  syncRot(surf, u);
  g.add(surf);
  g.userData = { u, surf, R };
  if (kind === 'earth') {
    const cu = { uSun: { value: sun }, uRot: u.uRot, uT: u.uT };
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.008, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({
      uniforms: cu,
      vertexShader: SURF_VERT,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; uniform mat3 uRot; uniform float uT;
        varying vec3 vObj; varying vec3 vW;
        ${NOISE}
        void main() {
          vec3 p = normalize(vObj);
          vec3 q = p * 2.6 + vec3(uT * 0.004, 0.0, 0.0);
          float c = fbm(q + 0.6 * vec3(fbm(q * 1.7, 3), fbm(q * 1.7 + 4.0, 3), 0.0), 6);
          float band = 0.6 + 0.4 * cos(p.y * 7.0);
          float a = smoothstep(0.05, 0.5, c * band + 0.08);
          vec3 N = normalize(uRot * p);
          float l = smoothstep(-0.1, 0.35, dot(N, normalize(uSun)));
          gl_FragColor = vec4(vec3(0.95) * l * 1.8, a * 0.92);
          ${TAIL}
        }`,
      transparent: true, depthWrite: false,
    }));
    clouds.scale.setScalar(R);
    clouds.renderOrder = 1;
    clouds.onBeforeRender = () => {};
    g.add(clouds);
    g.userData.clouds = clouds;
  }
  if (opt.atmo) g.add(makeAtmo(R * (opt.atmo.r || 1.03), sun, opt.atmo));
  if (opt.rings) {
    const rg = new THREE.RingGeometry(R * 1.2, R * 2.3, 512, 2);
    const ru = { uSun: { value: sun }, uR: { value: R }, uC: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() } };
    const rings = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: ru,
      vertexShader: /* glsl */ `varying vec3 vL; varying vec3 vW; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uC, uN; uniform float uR;
        varying vec3 vL; varying vec3 vW;
        ${NOISE}
        float ringDensity(float r) {
          if (r < 1.24 || r > 2.27) return 0.0;
          float d = r < 1.53 ? 0.18 : r < 1.95 ? 0.9 : r < 2.03 ? 0.06 : 0.62;
          if (r > 2.205 && r < 2.215) d = 0.05;
          d *= 0.8 + 0.2 * snoise(vec3(r * 90.0, 0.0, 0.0)) + 0.1 * snoise(vec3(r * 400.0, 1.0, 0.0));
          return clamp(d, 0.0, 1.0);
        }
        void main() {
          float r = length(vL.xy) / uR;
          float d = ringDensity(r);
          float edge = smoothstep(1.24, 1.27, r) * smoothstep(2.27, 2.25, r);
          d *= edge;
          if (d < 0.005) discard;
          vec3 L = normalize(uSun);
          // planet shadow: does the ray towards the Sun hit the planet?
          vec3 oc = vW - uC; float b = dot(oc, L), c = dot(oc, oc) - uR * uR;
          float sh = (b < 0.0 && b * b - c > 0.0) ? 0.04 : 1.0;
          float lit = 0.35 + 0.65 * abs(dot(L, uN));
          vec3 col = mix(vec3(0.7, 0.6, 0.46), vec3(0.92, 0.87, 0.77), smoothstep(1.5, 2.2, r)) * (0.8 + 0.2 * snoise(vec3(r * 220.0, 3.0, 0.0)));
          gl_FragColor = vec4(col * lit * sh * 1.7, d * 0.95);
          ${TAIL}
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    rings.rotation.x = -Math.PI / 2;            // ring plane = the group's XZ plane (equator)
    rings.renderOrder = 3;
    rings.onBeforeRender = () => {
      rings.getWorldPosition(ru.uC.value);
      ru.uN.value.set(0, 0, 1).applyQuaternion(rings.getWorldQuaternion(new THREE.Quaternion())).normalize();
      u.uCenter.value.copy(ru.uC.value); u.uRingN.value.copy(ru.uN.value);
    };
    g.add(rings);
    g.userData.rings = rings;
  }
  return g;
}
