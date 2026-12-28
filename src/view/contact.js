// The dark patch on the deck close under an aircraft or a vehicle, where the light of the sky does not get either. The shadow of the sun is another matter (sunshade.js)
import * as THREE from 'three';

const soft = (map) => new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
// The outline of some shapes from above, blurred, on a square of `size` metres
export function patchOf(geos, size, y = 0) {
  const n = 128, c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = c.height = b.width = b.height = n; const x = c.getContext('2d'), z = b.getContext('2d'), k = n / size; x.beginPath();
  for (const g of geos) { const P = g.attributes.position, I = g.index, at = (i) => (I ? I.getX(i) : i); for (let i = 0; i < (I ? I.count : P.count); i += 3) { for (let e = 0; e < 3; e++) { const v = at(i + e); x[e ? 'lineTo' : 'moveTo'](n / 2 + P.getX(v) * k, n / 2 + P.getZ(v) * k); } } }
  x.fill('nonzero'); x.lineWidth = 0.6; x.stroke(); z.filter = 'blur(4px)'; z.globalAlpha = 0.36; z.drawImage(c, 0, 0); z.filter = 'blur(1.6px)'; z.globalAlpha = 0.4; z.drawImage(c, 0, 0);
  return { geo: new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(0, y, 0), mat: soft(new THREE.CanvasTexture(b)) };
}
// The same for a vehicle: one soft rectangle for all, laid under each as large as it is
let box = null;
export function patchUnder(o) {
  if (!box) { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.filter = 'blur(5px)'; x.globalAlpha = 0.72; x.fillRect(11, 11, 42, 42); box = { mat: soft(new THREE.CanvasTexture(c)), geo: new THREE.PlaneGeometry(64 / 42, 64 / 42).rotateX(-Math.PI / 2) }; }
  const b = new THREE.Box3(), one = new THREE.Box3(), back = new THREE.Matrix4(); o.updateMatrixWorld(true); back.copy(o.matrixWorld).invert(); o.traverse((m) => { if (!m.isMesh) return; const P = m.geometry.attributes.position, v = new THREE.Vector3(), t = back.clone().multiply(m.matrixWorld); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(t); if (v.y < 2.2) one.expandByPoint(v); } b.union(one); }); // what hangs high over the deck throws none
  const m = new THREE.Mesh(box.geo, box.mat); m.position.set((b.min.x + b.max.x) / 2, 0.05, (b.min.z + b.max.z) / 2); m.scale.set(b.max.x - b.min.x, 1, b.max.z - b.min.z); m.renderOrder = 0.5; m.userData.patch = true; return m;
}
