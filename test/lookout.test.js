// Looking out of the new submarine: what of the hull's own model is left out of the picture through an opening
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cutAt } from '../src/dev/aboard/deck.js';

const eye = (yaw, pitch) => { const c = new THREE.PerspectiveCamera(68, 16 / 9, 0.12, 12000); c.position.set(3, 9, -4); c.rotation.set(pitch, yaw, 0, 'YXZ'); c.updateMatrixWorld(); return c; }, on = (c, p) => new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(new THREE.Matrix4().copy(c.matrixWorld).invert()).applyMatrix4(c.projectionMatrix);

test('who looks out of an opening sees nothing of what lies before it, and all behind it where it is', () => {
  for (const [yaw, pitch] of [[0, 0], [0.5, 0.1], [-0.7, -0.4], [0.2, 0.9]]) {
    const plain = eye(yaw, pitch), c = eye(yaw, pitch), n = new THREE.Vector3(0.1, 0.05, -1).normalize(), at = new THREE.Vector3(3.1, 9.2, -4.6); assert.equal(cutAt(c, at, n), true);
    for (const [s, t, d] of [[0.3, 0.2, 0.05], [-0.5, 0.4, 3], [0.1, -0.6, 200], [0.6, 0.1, 9000]]) for (const side of [-1, 1]) { // points so far from the plane, on either side of it
      const ray = new THREE.Vector3(s, t, 0.5).unproject(plain).sub(plain.position).normalize(), k = ray.dot(n); if (k < 0.15) continue;
      const far = at.clone().sub(c.position).dot(n) / k, p = ray.multiplyScalar(Math.max(0.01, far + side * Math.min(d, side < 0 ? far * 0.5 : d))).add(c.position), a = on(plain, p), b = on(c, p);
      assert.ok(Math.abs(b.x / b.w - a.x / a.w) < 1e-5 && Math.abs(b.y / b.w - a.y / a.w) < 1e-5); // its place in the picture stays
      if (side > 0) assert.ok(b.z / b.w > -1 && b.z / b.w <= 1); else assert.ok(b.z / b.w < -1);
    }
  }
});
test('the cut gives way to an eye that stands in the opening, and is left out behind it', () => {
  const c = eye(0, 0), n = new THREE.Vector3(0, 0, -1); assert.equal(cutAt(c, new THREE.Vector3(3, 9, -4.01), n), true); assert.equal(on(c, new THREE.Vector3(3, 9, -4.07)).z).toBeGreaterThan(-0.07); expect(cutAt(eye(0, 0), new THREE.Vector3(3, 9, -3.9), n), false);
});
