// A small service cart to kneel at, so that the movement `work` has something under its spanner. Only for the viewer and the developers' test on the carrier. Its place fits tools/people/moves.mjs (NUT, EDGE)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const NUT = [0.117, 0.52, -0.036];
export function workpiece() {
  const g = new THREE.Group(), [x, y, z] = NUT, face = z - 0.105, mat = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), paint = mat(0xc99a1c, 0.55), dark = mat(0x17181a, 0.8), steel = mat(0x8d9094, 0.38, 0.85), trim = mat(0x9b7712, 0.6);
  const put = (geo, m, px, py, pz, turn) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); if (turn) o.rotation.set(...turn); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, W = 0.66, H = 0.50, D = 0.46, mx = x + 0.175, top = 0.622;
  put(new RoundedBoxGeometry(W, H, D, 4, 0.018), paint, mx, top - H / 2, face - D / 2 - 0.004); put(new RoundedBoxGeometry(W + 0.012, 0.03, D + 0.012, 3, 0.012), trim, mx, top - 0.012, face - D / 2 - 0.004);
  put(new RoundedBoxGeometry(0.30, 0.30, 0.010, 3, 0.004), trim, x + 0.055, y - 0.075, face); // a cover, held by bolts; one of them is being turned
  const bolt = (bx, by, r = 0.0105) => { put(new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.003, 24), steel, bx, by, face + 0.0065, [Math.PI / 2, 0, 0]); put(new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.012, 6), steel, bx, by, face + 0.013, [Math.PI / 2, 0, 0]); }; for (const [bx, by] of [[x + 0.18, y + 0.05], [x + 0.18, y - 0.2], [x - 0.07, y - 0.2], [x - 0.07, y + 0.05]]) bolt(bx, by, 0.007);
  put(new THREE.CylinderGeometry(0.034, 0.040, 0.012, 28), steel, x, y, face + 0.010, [Math.PI / 2, 0, 0]); put(new THREE.CylinderGeometry(0.021, 0.025, 0.080, 28), dark, x, y, face + 0.055, [Math.PI / 2, 0, 0]); put(new THREE.CylinderGeometry(0.010, 0.010, 0.040, 20), steel, x, y, z + 0.004, [Math.PI / 2, 0, 0]); // a hub that stands out, with room for a hand behind the spanner
  put(new THREE.CylinderGeometry(0.0118, 0.0118, 0.016, 6), steel, x, y, z + 0.022, [Math.PI / 2, 0, 0]);
  put(new RoundedBoxGeometry(0.16, 0.022, 0.012, 3, 0.005), dark, mx + 0.18, top - 0.10, face + 0.022); for (const q of [-1, 1]) put(new THREE.CylinderGeometry(0.006, 0.006, 0.026, 12), steel, mx + 0.18 + q * 0.065, top - 0.10, face + 0.010, [Math.PI / 2, 0, 0]);
  for (const [wx, wz] of [[-1, -0.09], [1, -0.09], [-1, -0.38], [1, -0.38]]) { const px = mx + wx * (W / 2 - 0.09), pz = face + wz; put(new THREE.TorusGeometry(0.042, 0.018, 12, 28), dark, px, 0.060, pz, [0, Math.PI / 2, 0]); put(new THREE.CylinderGeometry(0.030, 0.030, 0.022, 20), steel, px, 0.060, pz, [0, 0, Math.PI / 2]); put(new RoundedBoxGeometry(0.052, 0.075, 0.03, 2, 0.006), steel, px, 0.105, pz); }
  g.name = 'workpiece'; g.userData.dispose = () => { g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const m of [paint, dark, steel, trim]) m.dispose(); }; return g;
}
