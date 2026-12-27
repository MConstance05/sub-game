// What the fighter jet carries: its missiles and bombs in flight. Noses at -z, true size, drawn a little over life size so they can be seen.
// A model file src/assets/jet-<kind>.glb is used when there is one, and a plain shape made here when there is not.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { throughWater } from './seabed.js';
import { createJet } from './plumes.js';
import { airModel } from './airmodels.js';

const FILES = import.meta.glob('../assets/jet-*.glb', { eager: true, query: '?url', import: 'default' }), models = {};
export const ARM = { // len, r: metres; flame: the motor; out: how far its nozzle stands out behind; size: how much over life size
  radar: { len: 3.66, r: 0.09, size: 1.7, paint: 0xc9cdcb, nose: 0xe4e0d2, fins: [[0.1, 0.42, 0.3], [1.55, 0.36, 0.3]], flame: { wide: 0.085, long: 3.4, shocks: 0.8, bright: 1.15, mouth: 0.09 } },
  heat: { len: 3.02, r: 0.064, size: 1.8, paint: 0xb9bfbd, nose: 0x20262a, fins: [[-1.2, 0.16, 0.16], [1.25, 0.3, 0.24]], flame: { wide: 0.066, long: 2.6, shocks: 0.8, bright: 1.1, mouth: 0.065 } },
  ship: { len: 4, r: 0.22, size: 1.5, paint: 0x8f979b, nose: 0x6d7478, fins: [[0.1, 1.1, 0.5], [1.7, 0.4, 0.34]], flame: { wide: 0.125, long: 5, sheath: 1.2, shocks: 0.9, bright: 0.9, mouth: 0.15 }, out: 0.05 },
  bomb: { len: 3.85, r: 0.23, size: 1.4, paint: 0x5d6650, nose: 0x4a5142, fins: [[1.55, 0.36, 0.55]], flame: null },
  sdb: { len: 1.8, r: 0.095, size: 1.7, paint: 0x9aa1a1, nose: 0x70787a, fins: [[-0.05, 0.75, 0.12], [0.75, 0.16, 0.16]], flame: null },
  nuke: { len: 3.6, r: 0.17, size: 1.6, paint: 0xb7bab6, nose: 0x7b2b20, fins: [[1.45, 0.45, 0.42]], flame: null },
};
const geos = {}; let skin = null;
export async function loadJetArms() {
  await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
    const kind = path.match(/jet-(\w+)\.glb$/)[1]; if (!ARM[kind]) return; const { scene } = await new GLTFLoader().loadAsync(url);
    const shared = new Map(); scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (!shared.has(m)) shared.set(m, throughWater(new THREE.MeshStandardMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, roughness: m.roughness, metalness: m.metalness, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap }))); o.material = shared.get(m); });
    models[kind] = scene;
  }));
}
// The plain shape: a turned body with four fins at each station, coloured by vertex
function plain(kind) {
  const K = ARM[kind], z0 = -K.len / 2, z1 = K.len / 2, pos = [], col = [], c = new THREE.Color(), put = (g, tint) => { const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position; c.set(tint); for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); col.push(c.r, c.g, c.b); } };
  const long = K.r * (kind === 'bomb' || kind === 'nuke' ? 3.6 : 5), line = []; for (let i = 0; i <= 10; i++) { const t = i / 10; line.push(new THREE.Vector2(K.r * Math.sqrt(1 - (1 - t) ** 2), z0 + long * t)); }
  put(new THREE.LatheGeometry(line, 20).rotateX(Math.PI / 2), K.nose);
  put(new THREE.LatheGeometry([[K.r, z0 + long], [K.r, z1 - K.r * 3], [K.r * 0.8, z1], [0, z1]].map((q) => new THREE.Vector2(...q)), 20).rotateX(Math.PI / 2), K.paint);
  for (const [z, chord, span] of K.fins) for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(span, 0.018, chord).translate(K.r + span / 2 - 0.02, 0, z).rotateZ(Math.PI / 4 + (i * Math.PI) / 2), 0x6f7779);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// One at its true size, to hang in a bay
export function hangJetArm(kind) {
  if (models[kind]) return models[kind].clone(); skin ??= throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide })); return new THREE.Mesh((geos[kind] ??= plain(kind)), skin);
}
export function createJetArm(kind) {
  const K = ARM[kind], g = new THREE.Group(); g.rotation.order = 'YXZ'; g.scale.setScalar(K.size);
  g.add(hangJetArm(kind));
  if (K.flame) { const f = createJet('jet-' + kind, K.flame); f.position.z = K.len / 2 + (K.out ?? 0); f.visible = false; g.add(f); g.userData.flame = f; }
  if (kind === 'nuke') { const p = airModel('torpedo')?.part.parachute; if (p) { p.removeFromParent(); const holder = new THREE.Group(); holder.add(p); p.visible = true; p.scale.set(1, 1, 1); holder.position.z = K.len / 2 - 0.1 - new THREE.Box3().setFromObject(holder).min.z * 1.5; holder.scale.setScalar(1.5); holder.visible = false; g.add(holder); g.userData.chute = holder; } }
  return g;
}
export const jetArmsWarm = () => Object.keys(ARM).map(createJetArm);
