// The close-in gun, one model for every ship that carries it: made in carrier/source/ciws.py and kept in assets/carrier.glb as `ciws1` (with `_gun`, which tilts, `_barrels`, which spin,
// `_muzzle`, and `_near` parts too small to see from afar). The carrier has its own three as parts of the ship; anything else asks createCiws() for one, once loadCarrierFiles() is done
import * as THREE from 'three';
import { carrierFiles } from './carriermodel.js';

export const TILT = { low: -0.2, high: 1.3, axle: 1.75, rest: 0.07 }, FINE = 380; // how far it tilts (radians), how high its axle is, how far up its barrels point at rest, and from how near its rivets and rounds are drawn
const FAST = 38, v = new THREE.Vector3();
const partsOf = (o) => { const own = {}; o.traverse((m) => { const k = /_(gun|barrels|muzzle)$/.exec(m.name)?.[1]; if (k) own[k] = m; if (/_near$/.test(m.name)) (own.near ??= []).push(m); }); return own; };

// Barrels that run up while it fires and run down after. S: what is remembered of one gun; S.hot is set to a moment's time by whoever makes it fire
export function turnBarrels(o, S, dt, far) {
  const p = (S.own ??= partsOf(o)); for (const m of p.near ?? []) m.visible = far < FINE; if (!p.barrels) return;
  S.hot = Math.max(0, (S.hot ?? 0) - dt); S.rate = (S.rate ?? 0) + ((S.hot > 0 ? FAST : 0) - (S.rate ?? 0)) * Math.min(1, dt * (S.hot > 0 ? 12 : 1.6)); if (S.rate > 0.05) p.barrels.rotation.x += S.rate * dt;
}

// One gun by itself. Stands on y = 0, 3.7 m tall, 2.5 m across its foot, and looks along -z at rest. `material`: for ships that show damage, their own; it has to use vertex colours
export function createCiws(material) {
  const from = carrierFiles()?.ship.getObjectByName('ciws1'); if (!from) return null;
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
