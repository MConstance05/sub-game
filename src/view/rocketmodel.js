// The rocket that carries a torpedo from the destroyer
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { collector, HALF } from './fittings.js';

let rocketKit;
const turned = (line) => new THREE.LatheGeometry(line.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), z)), 32).rotateX(Math.PI / 2);
export function rocketParts() {
  if (rocketKit) return rocketKit;
  const m = (o) => throughWater(new THREE.MeshStandardMaterial(o)), r = 0.27, nose = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * 1.5; nose.push([-1.1 - 0.64 * Math.sin(a), r * Math.cos(a) ** 0.8]); }
  const { add, done } = collector(), fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.05, 0.22], [0.62, 0.22], [0.36, 0.63], [0.05, 0.63]].map(([a, b]) => new THREE.Vector2(-a, b))), { depth: 0.03, bevelEnabled: false });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * HALF; const f = fin.clone().translate(1.7, 0, -0.015).rotateY(-HALF).rotateZ(a); add(f, 'zinc'); }
  rocketKit = {
    body: turned([[1.7, 0], [1.7, 0.2], [1.68, 0.232], [1.36, 0.232], [1.3, r], [-0.3, r], [-0.32, 0.258], [-0.35, 0.258], [-0.37, r], [-1.1, r]]), nose: turned([...nose, [-1.76, 0.065], [-1.8, 0.04], [-1.81, 0]]),
    yellow: turned([[-0.66, r - 0.01], [-0.66, r + 0.006], [-0.78, r + 0.006], [-0.78, r - 0.01]]), red: turned([[-0.52, r - 0.01], [-0.52, r + 0.006], [-0.56, r + 0.006], [-0.56, r - 0.01]]), end: turned([[1.66, 0], [1.66, 0.13], [1.8, 0.2], [1.8, 0.21], [1.62, 0.21]]), fins: done(),
    paint: m({ color: 0x8b9186, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }), tip: m({ color: 0x6d7568, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }), gold: m({ color: 0xc99a24, roughness: 0.6, side: THREE.DoubleSide }), blood: m({ color: 0x96301f, roughness: 0.6, side: THREE.DoubleSide }), dark: m({ color: 0x17191a, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }), steel: m({ color: 0x8f9693, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }),
  };
  return rocketKit;
}
export function rocketBody(finned) {
  const k = rocketParts(), g = new THREE.Group();
  for (const [a, b] of [['body', 'paint'], ['nose', 'tip'], ['yellow', 'gold'], ['red', 'blood'], ['end', 'dark'], ...(finned ? [['fins', 'steel']] : [])]) g.add(new THREE.Mesh(k[a], k[b]));
  return g;
}
export function createRocket(flame) {
  const g = new THREE.Group(); g.add(rocketBody(true), flame); for (const o of flame.children) o.renderOrder = 3; // drawn over the smoke it stands in
  flame.position.z = 1.85; g.rotation.order = 'YXZ'; let size = 1;
  g.userData.animate = (dt, stage) => {
    size = Math.min(1.7, size + dt * 0.9); g.scale.setScalar(size); flame.visible = stage === 0;
    const j = 0.8 + Math.random() * 0.4; flame.scale.set(0.5 * j, 0.5 * j, 0.5 * j); flame.userData.halo.scale.setScalar(5 * j);
  };
  return g;
}
