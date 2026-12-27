// What the fighter jet carries: its missiles and bombs in flight, with their flames. Noses at -z, drawn a little over life size so they can be seen.
import * as THREE from 'three';
import { createJet } from './plumes.js';
import { jetChute, jetStore } from './jetstores.js';

export const ARM = { // len: metres; flame: the motor; out: how far its nozzle stands out behind; size: how much over life size
  radar: { len: 3.66, size: 1.7, flame: { wide: 0.085, long: 3.4, shocks: 0.8, bright: 1.15, mouth: 0.09 } },
  heat: { len: 3.02, size: 1.8, flame: { wide: 0.066, long: 2.6, shocks: 0.8, bright: 1.1, mouth: 0.065 } },
  ship: { len: 4, size: 1.5, flame: { wide: 0.125, long: 5, sheath: 1.2, shocks: 0.9, bright: 0.9, mouth: 0.15 }, out: 0.05 },
  bomb: { len: 3.8, size: 1.4, flame: null },
  sdb: { len: 1.8, size: 1.7, flame: null },
  nuke: { len: 3.6, size: 1.6, flame: null },
};
// One at its true size, to hang in a bay
export const hangJetArm = jetStore;
export function createJetArm(kind) {
  const K = ARM[kind], g = new THREE.Group(); g.rotation.order = 'YXZ'; g.scale.setScalar(K.size);
  const o = jetStore(kind); g.add(o); g.userData.spread = o.userData.spread;
  if (K.flame) { const f = createJet('jet-' + kind, K.flame); f.position.z = K.len / 2 + (K.out ?? 0); f.visible = false; g.add(f); g.userData.flame = f; }
  if (kind === 'nuke') { const p = jetChute(); p.position.z = K.len / 2 - 0.03; p.visible = false; g.add(p); g.userData.chute = p; }
  return g;
}
export const jetArmsWarm = () => Object.keys(ARM).map(createJetArm);
