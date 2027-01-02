// The destroyer: a modern guided-missile destroyer, 156 m long, from the model file. The paint, the fittings and the small details
// take damage through the same shader as the cargo ships. The gun, the guns that guard it, the radar, tubes, screws, rudders and
// missile hatches move by themselves. Bow at -z, the waterline at y = 0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from './carriermodel.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';
import { shipMaterial, damageUniforms, breakable } from './shipdamage.js';
import { SINKS } from './halves.js';
import { createHeli } from './aircraft.js';
import { createLamps } from './lamps.js';
import { createLauncher, LAUNCHERS } from './guards.js';
import { ruin } from './mountwreck.js';
import { skinOf, holeSheet, createHoles } from './shipholes.js';
import { loadCiws, ciwsParts, partsOf, turnBarrels, TILT } from './ciws.js';
import { within } from './small.js';
import { WARSHIP } from '../sim/constants.js';
import { packAll } from './squeeze.js';
import file from '../assets/destroyer.glb?url';
import { missing } from '../faults.js';

const BOW = -76.5, DZ = 3, NZ = 52, LOW = -6.3, DY = 1.55, NY = 25; // where the width of the hull and the houses on it is measured
const MOVING = /^(gun_1|ciws_|director_|radar_|torpedo_tubes_|propeller_|rudder_)/;
const TORN = { 17: 'ciws_1', 18: 'ciws_2', 19: 'director_1', 20: 'director_2', 21: 'director_3', 22: 'launcher_1', 23: 'launcher_2', 24: 'torpedo_tubes_1', 25: 'torpedo_tubes_2' }; // pieces that are parts which move. The rest are marked in the model
const PARTS = WARSHIP.parts.map((p) => p[0]), MADE_OF = { gun_1: 'gun', ciws_1: 'ciws1', ciws_2: 'ciws2', radar_1: 'radar1', director_1: 'dir1', director_2: 'dir2', director_3: 'dir3', torpedo_tubes_1: 'tubes1', torpedo_tubes_2: 'tubes2', launcher_1: 'mortars1', launcher_2: 'mortars2' };
const MOUNTS = { ciws_1: ['ciws', 'ciws', 0], ciws_2: ['ciws', 'ciws', 1], gun_1: ['gun', 'turret', 0], radar_1: ['scanner', 'bar', 0], director_1: ['director', 'dish', 0], director_2: ['director', 'dish', 1], director_3: ['director', 'dish', 2], launcher_1: ['mortar', 'box', 0], launcher_2: ['mortar', 'box', 1], torpedo_tubes_1: ['tubes', 'tubes', 0], torpedo_tubes_2: ['tubes', 'tubes', 1] }; // what is wrecked where it stands: the shape, how it breaks, which way (mountwreck.js)
let kit = null;
export const warshipReady = () => !!kit;

// Half the width of the ship at every place along it and every height, from the skin of the model itself
function measure(geo) {
  const P = geo.attributes.position, I = geo.index, w = new Float32Array(NZ * NY), v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let t = 0; t < I.count; t += 3) {
    const [a, b, c] = v; v.forEach((p, k) => p.fromBufferAttribute(P, I.getX(t + k)));
    const d = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z); if (Math.abs(d) < 1e-7) continue;
    const span = (k, from, size, n) => [Math.max(0, Math.ceil((Math.min(a[k], b[k], c[k]) - from) / size)), Math.min(n - 1, Math.floor((Math.max(a[k], b[k], c[k]) - from) / size))];
    const [z0, z1] = span('z', BOW, DZ, NZ), [y0, y1] = span('y', LOW, DY, NY);
    for (let i = z0; i <= z1; i++) for (let j = y0; j <= y1; j++) {
      const z = BOW + i * DZ, y = LOW + j * DY, m = ((y - a.y) * (c.z - a.z) - (c.y - a.y) * (z - a.z)) / d, n = ((b.y - a.y) * (z - a.z) - (y - a.y) * (b.z - a.z)) / d;
      if (m >= -1e-5 && n >= -1e-5 && m + n <= 1.00001) w[i * NY + j] = Math.max(w[i * NY + j], Math.abs(a.x + m * (b.x - a.x) + n * (c.x - a.x)));
    }
  }
  return (i, j) => (i < 0 || j < 0 || i >= NZ || j >= NY ? 0 : w[i * NY + j]);
}
// The highest skin above every half metre of the ship, seen from over it
function roof(geo) {
  const P = geo.attributes.position, I = geo.index, M = 0.5, NA = 316, NX = 46, X0 = -11.25, top = new Float32Array(NA * NX).fill(-99), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (let t = 0; t < I.count; t += 3) {
    a.fromBufferAttribute(P, I.getX(t)); b.fromBufferAttribute(P, I.getX(t + 1)); c.fromBufferAttribute(P, I.getX(t + 2));
    const d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(d) < 1e-7) continue;
    for (let i = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - BOW) / M)); i < NA && BOW + i * M <= Math.max(a.z, b.z, c.z); i++) for (let j = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - X0) / M)); j < NX && X0 + j * M <= Math.max(a.x, b.x, c.x); j++) {
      const z = BOW + i * M, x = X0 + j * M, m = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, n = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / d;
      if (m >= -1e-5 && n >= -1e-5 && m + n <= 1.00001) top[i * NX + j] = Math.max(top[i * NX + j], a.y + m * (b.y - a.y) + n * (c.y - a.y));
    }
  }
  return (x, z) => { const i = Math.floor((z - BOW) / M), j = Math.floor((x - X0) / M); return i < 0 || j < 0 || i > NA - 2 || j > NX - 2 ? -99 : Math.min(top[i * NX + j], top[i * NX + j + 1], top[(i + 1) * NX + j], top[(i + 1) * NX + j + 1]); };
}
const between = (w) => (z, y) => { // the same, anywhere
  const a = Math.min(NZ - 1.001, Math.max(0, (z - BOW) / DZ)), b = Math.min(NY - 1.001, Math.max(0, (y - LOW) / DY)), i = Math.floor(a), j = Math.floor(b), f = a - i, h = b - j;
  return (w(i, j) * (1 - f) + w(i + 1, j) * f) * (1 - h) + (w(i, j + 1) * (1 - f) + w(i + 1, j + 1) * f) * h;
};
// What a hole lays open: a deck every three metres, a bulkhead every nine, passages down the middle and machinery low down
function rooms(w, over) {
  const pos = [], col = [], c = new THREE.Color(), IN = 0.94;
  const under = (p, q, t) => p[1] + (q[1] - p[1]) * t < over((p[0] + (q[0] - p[0]) * t) * 0.9, p[2] + (q[2] - p[2]) * t); // is there skin over this place? What has none would stand out on a roof or beside the bridge
  const quad = (a, b, d, e, hex) => { for (let t = 0.03; t < 1; t += 0.047) if (!under(a, e, t) || !under(b, d, t) || !under(a, d, t) || !under(b, e, t)) return; pos.push(...a, ...b, ...d, ...b, ...e, ...d); c.set(hex); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b); };
  for (let i = 0; i < NZ - 1; i++) {
    const z = BOW + i * DZ, Z = z + DZ;
    for (let j = 1; j < NY - 1; j += 2) {
      const y = LOW + j * DY, a = Math.min(w(i, j), w(i, j + 1) || 0) * IN, b = Math.min(w(i + 1, j), w(i + 1, j + 1) || 0) * IN; if (a < 0.6 || b < 0.6) continue;
      quad([-a, y, z], [a, y, z], [-b, y, Z], [b, y, Z], y < 7 ? 0x6b6f6c : 0x7d827f);
      const room = Math.min(...[0, 1, 2].flatMap((k) => [w(i, j + k), w(i + 1, j + k)])) * IN; // or a wall stands out through the skin
      for (const s of [-1.1, 1.1, -5, 5]) if (Math.abs(s) * 1.2 < room) quad([s, y, z], [s, y + 2 * DY, z], [s, y, Z], [s, y + 2 * DY, Z], 0x9a9f98); // walls of the passages
    }
    if (i % 3 === 0) for (let j = 0; j < NY - 1; j++) { const a = w(i, j) * IN, b = w(i, j + 1) * IN; if (a > 0.4 && b > 0.4) quad([-a, LOW + j * DY, z], [a, LOW + j * DY, z], [-b, LOW + (j + 1) * DY, z], [b, LOW + (j + 1) * DY, z], 0x8d918b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const parts = [g]; for (const x of [-1, 1]) for (const [z, r, l] of [[2, 1.5, 7], [13, 1.8, 5], [24, 1.5, 7], [33, 1.8, 5]]) { // turbines and gearboxes
    const m = new THREE.CylinderGeometry(r, r, l, 14).toNonIndexed(); m.rotateX(Math.PI / 2); m.translate(x * 3.6, -2.2, z); m.deleteAttribute('uv'); c.set(0x4d5a50); m.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: m.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); parts.push(m);
  }
  return mergeGeometries(parts);
}

// The triangles of one piece, with everything they carry
function cutOut(geo, id) {
  const I = geo.index, A = geo.attributes._piece, from = []; for (let t = 0; t < I.count; t += 3) if (Math.round(A.getX(I.getX(t))) === id) from.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); if (!from.length) return null;
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(geo.attributes)) { const out = new Float32Array(from.length * a.itemSize); from.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) out[k * a.itemSize + c] = a.getComponent(i, c); }); g.setAttribute(n, new THREE.BufferAttribute(out, a.itemSize)); }
  return g;
}
// Paint that has been at sea: cloudy patches, streaks that ran down, a little rust. One small picture, laid on from three sides, so guns, radars and boats need none of their own
let grime = null;
function worn(mat) {
  if (!grime) {
    const N = 256, d = new Uint8Array(N * N * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const field = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, rnd); return (x, y) => { const u = (x / N) * nx, v = (y / N) * ny, i = Math.floor(u), j = Math.floor(v), s = (t) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), at = (p, q) => g[((q + ny) % ny) * nx + ((p + nx) % nx)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
    const cloud = [[4, 4, 0.5], [11, 11, 0.3], [37, 37, 0.2]].map(([x, y, w]) => [field(x, y), w]), run = [[46, 3, 0.6], [97, 5, 0.4]].map(([x, y, w]) => [field(x, y), w]), spot = [[9, 9, 0.45], [31, 31, 0.35], [83, 83, 0.2]].map(([x, y, w]) => [field(x, y), w]), sum = (l, x, y) => l.reduce((s, [f, w]) => s + f(x, y) * w, 0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d[o] = sum(cloud, x, y) * 255; d[o + 1] = sum(run, x, y) * 255; d[o + 2] = sum(spot, x, y) * 255; d[o + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; grime = { value: t };
  }
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before(s, r); s.uniforms.uGrime = grime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position; vFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vFace; uniform sampler2D uGrime;').replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec3 w = pow(abs(normalize(vFace)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 p = vOwn * 0.31;
        vec3 q = texture2D(uGrime, p.zy).rgb * w.x + texture2D(uGrime, p.xz).rgb * w.y + texture2D(uGrime, p.xy).rgb * w.z, f = texture2D(uGrime, p.zy * 3.7).rgb * w.x + texture2D(uGrime, p.xz * 3.7).rgb * w.y + texture2D(uGrime, p.xy * 3.7).rgb * w.z;
        float side = 1.0 - w.y, run = smoothstep(0.5, 0.78, q.g) * side, rust = smoothstep(0.60, 0.74, q.b * 0.72 + f.b * 0.28);
        diffuseColor.rgb *= 0.80 + 0.30 * q.r + 0.16 * (f.r - 0.5) - 0.20 * run;
        float grey = 1.0 - smoothstep(0.02, 0.10, max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) - min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b)); // not on red wheels or orange buoys
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.060, 0.032), rust * 0.55 * grey); }`);
  };
  mat.customProgramCacheKey = () => key + '-worn'; return mat;
}
// Fetched while the loading screen is up
// renderer: its paint is packed on that card (squeeze.js), a quarter of the memory
export async function loadWarship(renderer = null) {
  if (kit) return;
  const [{ scene }] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file), loadCiws().catch(missing('Close-in guns'))]); scene.traverse((o) => { if (o.isMesh) unpack(o.geometry); }); scene.updateMatrixWorld(true);
  const found = {}, fixed = {}, movers = [], hatches = []; let map = null, hatch = null;
  scene.traverse((o) => {
    if (/_hatch_/.test(o.name)) { hatches.push(o.matrixWorld.clone()); hatch ??= o.geometry; return; }
    let top = o; while (top && !MOVING.test(top.name)) top = top.parent;
    if (top || !o.isMesh) { if (top === o && o.name !== 'gun_1_barrel') movers.push(o); return; }
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld), name = o.material.name; // everything that stands still goes into the ship's own space
    (found[name === 'body' ? 'body' : name.startsWith('glass') ? 'glass' : /^details/.test(o.name) || /^details/.test(o.parent?.name) ? 'details' : /^fine/.test(o.name) || /^fine/.test(o.parent?.name) ? 'fine' : /^stumps/.test(o.name) || /^stumps/.test(o.parent?.name) ? 'stumps' : 'fittings'] ??= []).push(geo);
    if (name === 'body') map = o.material.map;
  });
  for (const [k, l] of Object.entries(found)) fixed[k] = l.length > 1 ? mergeGeometries(l.map((x) => { for (const a of Object.keys(x.attributes)) if (!['position', 'normal', '_piece'].includes(a)) x.deleteAttribute(a); return x; })) : l[0];
  map.anisotropy = 8; [map] = packAll(renderer, [map], 'color');
  const plain = worn(throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))), bronze = throughWater(new THREE.MeshStandardMaterial({ color: 0x9c7f50, roughness: 0.35, metalness: 0.9 }));
  const dress = (o) => { o.traverse((m) => { if (m.isMesh) m.material = /propeller/.test(o.name) ? bronze : plain; }); return o; };
  const w = measure(fixed.body), pieces = {}; for (let id = 1; id <= 16; id++) pieces[id] = { body: cutOut(fixed.body, id), steel: ['fittings', 'details', 'fine'].map((n) => cutOut(fixed[n], id)).filter(Boolean) };
  for (const { attributes: { _piece: A } } of Object.values(fixed)) for (let i = 0; A && i < A.count; i++) if (Math.round(A.getX(i)) === 17) A.setX(i, 1); // the flag lines: gone with the mast, but nothing that falls
  const tone = (color) => { const m = worn(throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))); m.color.set(color); return m; };
  kit = { ...fixed, map, plain, many: tone(0xffffff) /* for the hatches, which are drawn all at once: that needs another program */, pieces, skin: skinOf(fixed.body), sheet: holeSheet(), sooty: tone(0x8f8983), black: tone(0x544c47), hatch, hatches, movers: movers.map(dress), inner: rooms(w, roof(fixed.body)), wide: between(w), };
}

export function createWarship() {
  const k = kit, g = new THREE.Group(), u = g.userData, hits = damageUniforms(shared.uTime), made = [], holes = createHoles(k.skin);
  const half = (cut) => {
    const own = { ...hits, uCut: { value: cut } }, o = new THREE.Group(), both = { side: THREE.DoubleSide };
    const mats = {
      hull: shipMaterial({ map: k.map, roughness: 0.6, ...both }, 'hull', own), steel: worn(shipMaterial({ vertexColors: true, roughness: 0.6, ...both }, 'steel', own)),
      glass: shipMaterial({ color: 0x1c2529, roughness: 0.08, ...both }, 'steel', own), inner: shipMaterial({ vertexColors: true, roughness: 0.85, ...both }, 'inner', own),
      stump: shipMaterial({ vertexColors: true, roughness: 0.6, ...both }, 'steel', { ...own, uStump: { value: 1 } }), hole: shipMaterial({ map: k.sheet, vertexColors: true, roughness: 0.7, ...both, transparent: true, forceSinglePass: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'steel', own),
    };
    const inner = new THREE.Mesh(k.inner, mats.inner), details = new THREE.Mesh(k.details, mats.steel), fine = new THREE.Mesh(k.fine, mats.steel), stumps = new THREE.Mesh(k.stumps, mats.stump), marks = new THREE.Mesh(holes.geo, mats.hole); inner.visible = stumps.visible = marks.visible = false;
    o.add(new THREE.Mesh(k.body, mats.hull), new THREE.Mesh(k.fittings, mats.steel), new THREE.Mesh(k.glass, mats.glass), details, fine, inner, stumps, marks); o.userData = { own, inner, details, fine, stumps, marks }; made.push(...Object.values(mats)); return o;
  };
  // Moving parts keep the way they stand in the model, and turn from there
  const part = {}, lids = new THREE.InstancedMesh(k.hatch, k.many, k.hatches.length), open = new Map(), m4 = new THREE.Matrix4(), turn = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ON = new THREE.Vector3(1, 0, 0);
  const lidAt = k.hatches.map((m) => new THREE.Vector3().setFromMatrixPosition(m)), lost = new Set(); let halves = null, tail = null;
  const guns = {}; for (const o of k.movers) { const guard = /^ciws/.test(o.name) && ciwsParts(), c = guard || o.clone(); if (guard) { c.name = o.name; c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.traverse((m) => { if (m.isMesh) m.material = k.plain; }); guns[o.name] = { ...partsOf(c), S: { up: 0 } }; } c.userData = { base: o.quaternion.clone(), a: 0 }; part[o.name] = c; g.add(c); }
  const hawk = (part.hawk = createHeli()); hawk.position.set(0, WARSHIP.hawk.pad[1], WARSHIP.hawk.pad[0]); g.add(hawk); // its helicopter, while it stands on deck
  const edge = [-1, 1].flatMap((s) => [-9.5, -4.75, 0, 4.75, 9.5].map((z) => [[s * 8.3, -1.7, z], 0x38ff7a, 0.9])), lit = (part.pad_lamps = createLamps([...edge, ...[-3.7, 0, 3.7].map((x) => [[x, -1.7, 10.6], 0xfff0d0, 0.8])])); lit.position.copy(hawk.position); g.add(lit); // the lamps round the pad
  const launchers = LAUNCHERS.map((p, i) => { const o = (part[`launcher_${i + 1}`] = createLauncher()); o.position.set(...p); o.userData.a = Math.PI + (i ? -0.12 : 0.12); o.userData.up = 0.12; o.userData.point(o.userData.a, 0.12); g.add(o); return o; }); // rockets against torpedoes
  const barrel = part.gun_1.getObjectByName('gun_1_barrel'), set = (name, axis, a) => { const o = part[name]; o.quaternion.copy(o.userData.base).multiply(q4.setFromAxisAngle(axis, a)); };
  k.hatches.forEach((m, i) => lids.setMatrixAt(i, m)); lids.frustumCulled = false; g.add(lids);
  const lay = (i, a) => { m4.copy(k.hatches[i]); if (lost.has(i)) m4.scale(new THREE.Vector3(1e-4, 1e-4, 1e-4)); else m4.multiply(turn.makeRotationZ(a)); lids.setMatrixAt(i, m4); lids.instanceMatrix.needsUpdate = true; };
  breakable(g, hits, {
    half, wide: k.wide, sinks: SINKS.destroyer, skin: k.skin,
    // Whatever stood where the hole is now has gone
    holed(list) {
      const gone = (p) => list.some((h) => { const dx = (p.x - h.x) * 0.6, dy = p.y - h.y, dz = (p.z - h.z) * 0.85; return Math.hypot(dx, dy, dz) < h.w * 0.62; });
      if (gone(part.gun_1.position)) { part.gun_1.visible = false; part.gun_1.userData.gone = true; } if (gone(lit.position)) lit.userData.gone = true;
      lidAt.forEach((p, i) => { if (!lost.has(i) && gone(p)) { lost.add(i); lay(i, 0); } });
    },
    moved(aft, cut) { // each part goes with the end it stands on
      const fore = u.fore; for (const o of Object.values(part)) (o.position.z > cut ? aft : fore).add(o);
      tail = lids.clone(); tail.instanceMatrix = lids.instanceMatrix.clone(); halves = true; const none = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);
      lidAt.forEach((p, i) => (p.z > cut ? lids : tail).setMatrixAt(i, none)); lids.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true; fore.add(lids); aft.add(tail);
    },
  });
  u.skin = u.steel = k.skin; u.closed = 99; u.wideAt = u.wide0 = k.wide;
  // What has been torn off, and how each part looks now. Hands every piece that has just gone to `fell`, but not those that were gone when the ship came into sight
  let torn = null, state = '';
  u.wreck = (q, fell, burst) => {
    holes.show(q); const now = q.tn ?? 0, first = torn === null, fresh = first ? 0 : now & ~torn; torn = now;
    if (fresh || state === '') for (let id = 1; id <= 25; id++) if (((now >> id) & 1) && !MOUNTS[TORN[id]]) {
      const o = part[TORN[id]], was = o && !o.userData.gone; if (id <= 16) hits.uGone.value[id] = 1; else if (o) { o.visible = false; o.userData.gone = true; } if (id === 1) { part.radar_1.visible = false; part.radar_1.userData.gone = true; }
      if (!((fresh >> id) & 1)) continue;
      if (o) { if (!was) continue; const c = o.clone(); c.visible = true; c.traverse((m) => { if (m.isMesh) m.material = k.black; }); fell(id, c, o.position.clone()); continue; }
      const { body, steel } = k.pieces[id], g2 = new THREE.Group(), box = new THREE.Box3(), mine = damageUniforms(shared.uTime), mats = body ? [shipMaterial({ map: k.map, roughness: 0.6, side: THREE.DoubleSide }, 'hull', mine)] : []; const s = shipMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }, 'steel', mine); mats.push(s); made.push(...mats);
      if (body) g2.add(new THREE.Mesh(body, mats[0])); for (const x of steel) g2.add(new THREE.Mesh(x, s)); if (id === 1) { const r = part.radar_1.clone(); r.visible = true; g2.add(r); } if (!g2.children.length) continue;
      box.setFromObject(g2); const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length(); mine.uLit.value = 1; mine.uFires.value[0].set(mid.x, box.min.y, mid.z, size * 0.62); fell(id, g2, mid); // scorched where it broke
    }
    const pt = q.pt ?? 'whole'; if (pt !== state) { state = pt; for (const [name, p] of Object.entries(MADE_OF)) { const h = q.pt ? +q.pt[PARTS.indexOf(p)] : 9, m = h === 0 ? k.black : h < 5 ? k.sooty : k.plain; part[name].userData.dead = h === 0; if (!/launcher/.test(name) && !part[name].userData.ruin) part[name].traverse((x) => { if (x.isMesh) x.material = m; });
      const o2 = part[name]; if (h === 0 && !o2.userData.gone && !o2.userData.ruin) { const W = ruin(o2, ...MOUNTS[name]); if (!first && burst) burst(W, W.blast.clone().applyQuaternion(o2.quaternion).add(o2.position), o2.quaternion.clone(), o2.position.clone()); } } }
  };
  let gun = 0, lift = 0.05, kick = 0, aim = -0.07; const RISE = 0.102; // how far the barrel already points up in the model
  // `q`: what the host says. `far`: how far the camera is
  u.animate = (dt, q = {}, far = 0) => {
    const spin = dt * (q.v ?? 0) * 1.1, turned = (part.propeller_port.userData.a += spin);
    set('propeller_port', ON, turned); set('propeller_starboard', ON, -turned); for (const s of ['rudder_port', 'rudder_starboard']) set(s, UP, (q.ru ?? 0) * 0.6);
    if (!q.lo) set('radar_1', UP, (part.radar_1.userData.a += dt * 2.6));
    gun += (-(q.gy ?? 0) - gun) * Math.min(1, dt * 12); set('gun_1', UP, gun); lift += ((part.gun_1.userData.dead ? -0.17 : q.gy ? aim : 0.05) - lift) * Math.min(1, dt * 2); barrel.rotation.z = lift; kick = Math.max(0, kick - dt * 2.5); barrel.position.x = 1.5 - 0.7 * kick;
    for (const [i, t] of open) { const n = t + dt; if (n > 7) { open.delete(i); lay(i, 0); } else { open.set(i, n); if (!halves) lay(i, 1.7 * Math.min(1, n / 0.35, (7 - n) / 1.2)); } }
    for (const [s, name] of [[-1, 'torpedo_tubes_1'], [1, 'torpedo_tubes_2']]) { const o = part[name].userData; if (o.t > 0) { o.t -= dt; o.a += ((o.t > 2 ? 1 : 0) - o.a) * Math.min(1, dt * 1.6); set(name, UP, -s * o.a * 1.2); } }
    for (const n of ['ciws_1', 'ciws_2']) { const o = part[n].userData; if (o.want !== undefined) { o.a += Math.atan2(Math.sin(o.want - o.a), Math.cos(o.want - o.a)) * Math.min(1, dt * 14); set(n, UP, o.a); }
      const G = guns[n]; if (G) { turnBarrels(part[n], G.S, dt, far); const l = dt * 4; G.gun.rotation.z += Math.max(-l, Math.min(l, (o.dead ? TILT.low : o.up ?? 0) - G.gun.rotation.z)); } } // a dead one hangs its barrels
    hawk.visible = !!q.hd && far < 2000; if (hawk.visible) hawk.userData.animate(0, 0, 0, false, Math.floor((q.hd - 1) / 3), (q.hd - 1) % 3, far, 0); // with the weapons that are on it so far
    lit.visible = !q.lo && !lit.userData.gone;
    const near = within(u, far, 900); for (const o of [u.fore, tail?.parent]) if (o) { o.userData.details.visible = near; o.userData.fine.visible = within(o.userData, far, 260); o.userData.stumps.visible = !!q.tn; o.userData.marks.visible = near && !!(q.bh || q.ht); } lids.visible = near; if (tail) tail.visible = near;
  };
  u.launch = (n) => open.set(n % 72, 0); // the hatch swings open and shuts again
  u.fire = () => { kick = 1; };
  // Where the barrel of the deck gun ends, raised to `up` radians for this shot, or null when the gun is gone
  u.muzzle = (out, up) => { if (!part.gun_1.visible) return null; barrel.rotation.z = lift = aim = up - RISE; barrel.updateWorldMatrix(true, false); return barrel.localToWorld(out.set(7.15, 0.725, 0)); };
  u.tubes = (side) => { part[side > 0 ? 'torpedo_tubes_2' : 'torpedo_tubes_1'].userData.t = 6; };
  const v = new THREE.Vector3();
  // Turns one of the two close-in guns towards something, and says where its muzzle is
  u.guard = (p, n) => {
    g.updateMatrixWorld(); const to = g.worldToLocal(v.copy(p)).clone(), name = n ? 'ciws_2' : 'ciws_1', o = part[name]; if (!o.visible) return null;
    const base = 2 * Math.atan2(o.userData.base.y, o.userData.base.w), a = Math.atan2(-(to.z - o.position.z), to.x - o.position.x); o.userData.want = a - base; // its barrels point along +x when it isn't turned
    if (guns[name]) { o.userData.up = Math.max(TILT.low, Math.min(TILT.high, Math.atan2(to.y - o.position.y - TILT.axle, Math.hypot(to.x - o.position.x, to.z - o.position.z)) - TILT.rest)); return guns[name].muzzle.getWorldPosition(new THREE.Vector3()); }
    return o.localToWorld(new THREE.Vector3(2.36, 1.85, 0));
  };
  u.firing = (n) => { const G = guns[n ? 'ciws_2' : 'ciws_1']; if (G) G.S.hot = 0.2; };
  // Turns a rocket launcher to a bearing from the bow, and says where one of its ten tubes ends
  u.rockets = (n, a, up, k) => { const o = launchers[n % 2], d = o.userData; if (!o.visible) return null; d.a += Math.atan2(Math.sin(a - d.a), Math.cos(a - d.a)) * k; d.up += (up - d.up) * k; d.point(d.a, d.up); return (tube, out) => { o.updateWorldMatrix(true, true); return d.muzzle(tube, out); }; };
  u.dispose = () => { holes.dispose(); for (const m of made) m.dispose(); u.unbend(); lids.dispose(); tail?.dispose(); };
  return g;
}
