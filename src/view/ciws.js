// The close-in gun, one model for every ship that carries it, in a small file of its own: `ciws`, with `_gun`, which tilts, `_barrels`, which spin, `_muzzle`, and `_near` parts
// too small to see from afar. createCiws() makes one, once loadCiws() is done
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from './carriermodel.js';
import { throughWater } from './seabed.js';
import { within } from './small.js';
import { DECKGUN } from '../sim/ports.js';
import file from '../assets/ciws.glb?url';

let gun = null, plain = null, coming = null;
async function fetchGun() { const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file); scene.traverse((o) => { if (o.isMesh) unpack(o.geometry); }); gun = scene.getObjectByName('ciws'); }
export const loadCiws = () => (coming ??= fetchGun().catch(fetchGun)); // once more if the line dropped
// The bare gun, its barrels along +x
export const ciwsParts = () => gun?.clone() ?? null;

export const TILT = { low: -0.2, high: 1.3, axle: 1.75, rest: 0.07 }, FINE = 380; // how far it tilts (radians), how high its axle is, how far up its barrels point at rest, and from how near its rivets and rounds are drawn
const FAST = 38, v = new THREE.Vector3();
export const partsOf = (o) => { const own = {}; o.traverse((m) => { const k = /_(gun|barrels|muzzle)$/.exec(m.name)?.[1]; if (k) own[k] = m; if (/_near$/.test(m.name)) (own.near ??= []).push(m); }); return own; };

// Barrels that run up while it fires and run down after. S: what is remembered of one gun; S.hot is set to a moment's time by whoever makes it fire
export function turnBarrels(o, S, dt, far) {
  const p = (S.own ??= partsOf(o)); if (p.near) { const on = within(S, far, FINE); for (const m of p.near) m.visible = on; } if (!p.barrels) return;
  S.hot = Math.max(0, (S.hot ?? 0) - dt); S.rate = (S.rate ?? 0) + ((S.hot > 0 ? FAST : 0) - (S.rate ?? 0)) * Math.min(1, dt * (S.hot > 0 ? 12 : 1.6)); if (S.rate > 0.05) p.barrels.rotation.x += S.rate * dt;
}

// One gun by itself. Stands on y = 0, 3.7 m tall, 2.5 m across its foot, and looks along -z at rest. `material`: for ships that show damage, their own; it has to use vertex colours
export function createCiws(material) {
  const from = gun; if (!from) return null;
  const g = new THREE.Group(), turn = from.clone(), S = { a: 0, up: 0, want: 0, tilt: 0 }; turn.position.set(0, 0, 0); turn.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI / 2); g.add(turn);
  const mat = material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); turn.traverse((m) => { if (m.isMesh) m.material = mat; }); const own = partsOf(turn);
  // Look at a place in the world. Returns where its shots leave the barrels
  g.userData.aim = (to) => { g.updateWorldMatrix(true, true); const l = g.worldToLocal(v.copy(to)); S.want = Math.atan2(-l.x, -l.z); S.tilt = THREE.MathUtils.clamp(Math.atan2(l.y - TILT.axle, Math.hypot(l.x, l.z)) - TILT.rest, TILT.low, TILT.high); return own.muzzle.getWorldPosition(new THREE.Vector3()); };
  g.userData.rest = () => { S.want = S.tilt = 0; };
  g.userData.fire = () => { S.hot = 0.2; }; // every frame that it fires
  g.userData.update = (dt, far = 0) => {
    const d = Math.atan2(Math.sin(S.want - S.a), Math.cos(S.want - S.a)); S.a += Math.sign(d) * Math.min(Math.abs(d), dt * 5); turn.rotation.y = Math.PI / 2 + S.a; const k = dt * 2.5; S.up += THREE.MathUtils.clamp(S.tilt - S.up, -k, k); own.gun.rotation.z = S.up; turnBarrels(turn, S, dt, far);
  };
  return g;
}

// The one that rises out of a submarine's deck, a little smaller to go under the doors. The boat says where it looks: `point`
export function createDeckGun() {
  const g = createCiws((plain ??= throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })))), turn = g.children[0], own = partsOf(turn), S = {}; g.scale.setScalar(DECKGUN.size);
  g.userData = {
    point(yaw, el) { turn.rotation.y = Math.PI / 2 - yaw; own.gun.rotation.z = el - TILT.rest; }, fire() { S.hot = 0.2; }, work: (dt, far) => turnBarrels(turn, S, dt, far),
    mouth(n, p, way) { own.muzzle.updateWorldMatrix(true, false); own.muzzle.getWorldPosition(p); way.set(Math.cos(TILT.rest), Math.sin(TILT.rest), 0).transformDirection(own.gun.matrixWorld); return true; },
  };
  return g;
}
