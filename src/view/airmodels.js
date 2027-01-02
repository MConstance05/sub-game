// The radar plane, the helicopter, the torpedo it carries, the radio buoy, and a destroyer's noisemaker and towed decoy, from their model files.
// Noses point at -z.
// Every node keeps the way it stands in the file, and turns from there.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { throughWater } from './seabed.js';
import { threeColours } from './colours.js';
import { packAll } from './squeeze.js';
import awacs from '../assets/awacs.glb?url';
import helicopter from '../assets/helicopter.glb?url';
import torpedo from '../assets/torpedo.glb?url';
import buoy from '../assets/buoy.glb?url';
import noisemaker from '../assets/noisemaker.glb?url';
import decoy from '../assets/decoy.glb?url';

const models = {}, mats = new Map();
function paint(m) { // the files share their paints, so the game does too
  const key = m.map ? m.uuid : [m.name, !!m.vertexColors, m.color.getHex(), m.roughness, m.metalness].join();
  if (!mats.has(key)) { if (m.map) m.map.anisotropy = 8; mats.set(key, throughWater(new THREE.MeshStandardMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive, side: THREE.DoubleSide }))); }
  return mats.get(key);
}
// Fetched while the loading screen is up
// renderer: the paint of the radar plane is packed on that card (squeeze.js), a quarter of the memory
export async function loadAirModels(renderer = null) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(Object.entries({ awacs, helicopter, torpedo, buoy, noisemaker, decoy }).map(async ([name, file]) => {
    if (models[name]) return;
    const { scene } = await loader.loadAsync(file); scene.traverse((o) => { if (o.isMesh) { threeColours(o.geometry); o.material = paint(o.material); } });
    if (name === 'awacs') { const m = [...mats.values()].find((q) => q.map?.name === 'awacs-paint'); [m.map] = packAll(renderer, [m.map], 'color'); }
    models[name] = scene.children.length === 1 ? scene.children[0] : scene;
  }));
}
// One of them, with its parts by name. `turn` turns a part about its own axis, counted from how it stands in the file
export function airModel(name) {
  const g = new THREE.Group(), part = {}, q = new THREE.Quaternion(); g.rotation.order = 'YXZ'; if (!models[name]) return null;
  const o = models[name].clone(); g.add(o); o.traverse((c) => { if (c !== o && c.name) { part[c.name] = c; c.userData = { base: c.quaternion.clone() }; } });
  return { g, part, turn: (n, axis, a) => part[n].quaternion.copy(part[n].userData.base).multiply(q.setFromAxisAngle(axis, a)) };
}
export const airPaint = (name) => { let map = null; models[name]?.traverse((o) => { if (o.isMesh) map ??= o.material.map; }); return map; }; // the picture on one of them, for a lighter copy of it
