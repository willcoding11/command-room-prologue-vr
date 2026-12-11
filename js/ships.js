// Ship models from data/models.json (the single swap point). Each role is a baked folder from tools/bake_ship.py:
// model.glb (geometry + UVs + tangents) and color / normal / orm / emit maps baked from the ship-design workbench's
// Cycles shaders, so the plating, weathering, grime and stone carving match the showcase renders.
// A role can also point at a plain .glb ("glb": "path") - it then renders with its own flat colours.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

function tex(url, srgb, aniso) {
  return new Promise((res) => texLoader.load(url, (t) => {
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    res(t);
  }, undefined, () => res(null)));
}

// returns { role: { geo, mat, len (design units, nose +X), center, info } }
export async function loadShips(renderer, cfgUrl = 'data/models.json') {
  const cfg = await (await fetch(cfgUrl, { cache: 'no-store' })).json();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const out = {};
  await Promise.all(Object.entries(cfg.roles).map(async ([role, r]) => {
    const glbUrl = r.glb || `${r.dir}/model.glb`;
    const g = await loader.loadAsync(glbUrl);
    let mesh = null;
    g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    let mat;
    let info = {};
    if (r.glb) mat = mesh.material;
    else {
      try { info = await (await fetch(`${r.dir}/info.json`)).json(); } catch (e) { /* */ }
      const [map, normalMap, orm, emit] = await Promise.all([
        tex(`${r.dir}/color.png`, true, aniso), tex(`${r.dir}/normal.png`, false, aniso), tex(`${r.dir}/orm.png`, false, aniso), tex(`${r.dir}/emit.png`, true, aniso)]);
      mat = new THREE.MeshStandardMaterial({
        map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1,
        emissiveMap: emit, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: info.emit_scale || 8,
        envMapIntensity: 0.6,
      });
    }
    // optional force-field shell baked by tools/shield_blender.py (same units as model.glb)
    let shield = null;
    if (r.dir && ['carrier', 'cruiser', 'ark'].includes(role)) {
      try { const sg = await loader.loadAsync(`${r.dir}/shield.glb`); sg.scene.traverse((o) => { if (o.isMesh && !shield) shield = o.geometry; }); } catch (e) { /* none */ }
    }
    out[role] = { role, geo, mat, len: bb.max.x - bb.min.x, bb, info, lengthM: r.length_m, shield };
  }));
  return out;
}

// One ship as a Mesh sized so its length is `lengthUnits` (scene units).
export function shipMesh(S, role, lengthUnits, mat = null) {
  const s = S[role];
  const m = new THREE.Mesh(s.geo, mat || s.mat);
  m.scale.setScalar(lengthUnits / s.len);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Many copies (InstancedMesh). items: [{ p: Vector3, q: Quaternion, s: length in units }]
export function shipFleet(S, role, items, mat = null) {
  const s = S[role];
  const im = new THREE.InstancedMesh(s.geo, mat || s.mat, items.length);
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  items.forEach((it, i) => { sc.setScalar(it.s / s.len); m4.compose(it.p, it.q, sc); im.setMatrixAt(i, m4); });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = true; im.receiveShadow = true;
  im.frustumCulled = false;
  return im;
}
