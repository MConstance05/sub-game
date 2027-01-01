import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { refined, refinedNear, letGo } from '../src/view/refine.js';

const fine = refined(new THREE.BoxGeometry(8, 8, 80, 1, 1, 10), () => 2);
// Triangle by triangle, as it is meant
const slowly = (marks) => {
  const { old, first } = fine.userData, p = fine.attributes.position.array, out = [];
  for (let t = 0; t < old.length / 3; t++) {
    const gap = (e, v) => { const l = [0, 1, 2].map((k) => p[old[t * 3 + k] * 3 + e]); return Math.max(0, Math.min(...l) - v, v - Math.max(...l)); };
    if (first[t + 1] - first[t] > 3 && marks.some(([x, y, z, r]) => gap(0, x) ** 2 + gap(1, y) ** 2 + gap(2, z) ** 2 < r * r)) out.push(...fine.index.array.slice(first[t], first[t + 1])); else out.push(...old.slice(t * 3, t * 3 + 3));
  }
  return out;
};
test('the plating is fine near the marks and coarse elsewhere', () => {
  for (const marks of [[], [[4, 0, -30, 5]], [[4, 0, -30, 5], [0, 4, 10, 9, 1], [-4, 0, 38, 3]]]) { const g = refinedNear(fine, marks); assert.deepEqual([...g.index.array], slowly(marks)); letGo(g); }
  const few = refinedNear(fine, [[4, 0, -30, 5]]); assert.ok(few.index.count < fine.index.count && few.index.count > fine.userData.old.length); letGo(few);
});
test('boats with the same damage share one skin, which goes with the last of them', () => {
  const marks = [[4, 0, 0, 6]], a = refinedNear(fine, marks), b = refinedNear(fine, marks.map((m) => [...m])); let gone = 0; a.addEventListener('dispose', () => gone++);
  assert.equal(a, b); letGo(a); assert.equal(gone, 0); assert.ok(b.attributes.position); letGo(b); assert.equal(gone, 1); assert.ok(fine.attributes.position, 'the corners stay');
  const c = refinedNear(fine, marks); assert.notEqual(c, a); letGo(c);
});
