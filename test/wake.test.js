// Wakes (src/view/wake.js): what can be seen is laid out, whatever else is left alone
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWakes, CARGO, DESTROYER } from '../src/view/wake.js';

const eye = (from, to, fov = 58) => { const c = new THREE.PerspectiveCamera(fov, 21 / 9, 1, 20000); c.position.set(...from); c.lookAt(...to); return c; }, dots = (c, h = 1440) => h / (2 * Math.tan((c.fov * Math.PI) / 360));
// A ship that has gone north for a minute, seen from `camera`. Gives its three meshes and how often each was laid
function sail(camera, { v = 15, hull = DESTROYER, seconds = 60, turn = 0, last = 60 } = {}) {
  const scene = new THREE.Scene(), wakes = createWakes(scene), o = { x: 0, y: 0, z: 0 }, dt = 1 / 60; let h = 0, t = 0; const frames = seconds * 60;
  for (let i = 0; i < frames; i++) { t += dt; h += turn * dt; o.x += Math.sin(h) * v * dt; o.z -= Math.cos(h) * v * dt; wakes.follow('a', o, h, v, 1, dt, t, hull); wakes.update(t, camera.position); if (i >= frames - last) wakes.lay(camera, dots(camera), t); }
  return { o, shown: scene.children.filter((m) => m.visible), scene, wakes };
}
const laid = (m) => m.geometry.attributes.position.version;

test('a wake in front of the camera is there, one behind it costs nothing', () => {
  assert.equal(sail(eye([150, 40, -900], [0, 0, -900])).shown.length, 3);
  const away = sail(eye([3000, 40, -900], [6000, 0, -900])); assert.equal(away.shown.length, 0); for (const m of away.scene.children) assert.equal(laid(m), 0);
});
test('nothing that lies in the picture is left out', () => {
  let some = 0; for (const [hull, v, turn] of [[DESTROYER, 15, 0], [DESTROYER, 15, 0.03], [CARGO, 9, 0.01], [{ ...DESTROYER, stem: 165, long: 330 }, 15, 0.01]]) {
    const all = sail(eye([0, 6000, 0], [0, 0, -400], 120), { hull, v, turn }), nets = all.shown.map((m) => m.geometry.attributes.position.array); assert.equal(nets.length, 3);
    for (let n = 0; n < 90; n++) {
      const a = n * 2.4, far = 200 + (n % 9) * 260, from = [all.o.x + Math.cos(a) * far, 25, all.o.z + 400 + Math.sin(a) * far], camera = eye(from, [from[0] + Math.cos(a * 3.1), 25, from[2] + Math.sin(a * 3.1)], n % 2 ? 58 : 14);
      camera.updateMatrixWorld(); const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), p = new THREE.Vector3();
      const inside = nets.map((P) => { for (let i = 0; i < P.length; i += 3) if (f.containsPoint(p.set(P[i], 0, P[i + 2]))) return true; return false; }); for (const m of all.shown) m.visible = false;
      all.wakes.follow('a', all.o, turn * 60, v, 1, 0, 60 + n * 1e-6, hull); all.wakes.update(60 + n * 1e-6, camera.position); all.wakes.lay(camera, dots(camera), 60 + n * 1e-6);
      inside.forEach((yes, i) => { if (yes) { some++; assert.ok(all.shown[i].visible, `net ${i} from place ${n}`); } });
    }
  } assert.ok(some > 100, `${some}`);
});
test('a bow wave far off is laid out less often than one close by, and through a strong lens as often', () => {
  const wave = (camera) => { const s = sail(camera); return laid(s.scene.children.find((m, i) => i % 3 === 2 && m.visible)); }, close = wave(eye([200, 30, -900], [0, 0, -900])), far = wave(eye([3000, 60, -900], [0, 0, -900])), lens = wave(eye([3000, 60, -900], [0, 0, -900], 5));
  assert.equal(close, 60); assert.ok(far < 20 && far > 5, `${far}`); assert.ok(lens > 50, `${lens}`);
});
