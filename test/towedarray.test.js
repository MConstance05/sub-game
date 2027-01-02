import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createArray } from '../src/view/array.js';

// The middle of the cable at each of its rings, metres behind the tube and above it, while the boat runs at v metres a second and pays it out
function paidOut(v, seconds, dt) {
  const o = createArray(), from = new THREE.Vector3(0, -30, 0), back = new THREE.Vector3(0, 0, 1); let out = 0.001;
  for (let t = 0; t < seconds; t += dt) { from.z -= v * dt; out = Math.min(1, out + dt / 10); o.userData.follow(from, back, Math.ceil(out * 100) / 100 /* as it comes over the net */, v, dt, () => -900); }
  const P = o.geometry.attributes.position.array, sides = 7, at = []; for (let i = 0; i < P.length / 3 / sides; i++) { const m = new THREE.Vector3(); for (let k = 0; k < sides; k++) m.add(new THREE.Vector3().fromArray(P, (i * sides + k) * 3)); at.push(m.divideScalar(sides).sub(from)); }
  return at;
}

test('the towed sonar runs out behind the boat in one clean line, without corners or loops', () => {
  for (const v of [2, 4, 8]) for (const seconds of [0.3, 0.6, 1, 4, 9, 25]) for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const at = paidOut(v, seconds, dt), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 1; i < at.length; i++) {
      assert.ok(at[i].z > at[i - 1].z, `each link lies farther aft than the one before it (${v} m/s, ${seconds} s, link ${i})`);
      if (v >= 4) { const off = a.subVectors(at[i], at[i - 1]).angleTo(new THREE.Vector3(0, 0, 1)); assert.ok(off < 0.25, `no wriggle (${v} m/s, ${seconds} s, link ${i}: ${off.toFixed(2)})`); }
      if (i > 1) { const bend = b.subVectors(at[i], at[i - 1]).angleTo(a.subVectors(at[i - 1], at[i - 2])); assert.ok(bend < 0.2, `no corner (${v} m/s, ${seconds} s, link ${i}: ${bend.toFixed(2)})`); }
    }
  }
});
