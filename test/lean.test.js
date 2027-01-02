// Shapes stored small (src/view/lean.js) have to be the same shapes: the same triangles, and colours and directions right to what nobody can see
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cutOut, slim, welded } from '../src/view/lean.js';

const painted = (g, c) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c[i % 3]), 3)); return g; };
const pipes = () => mergeGeometries([[1, 0.2], [2, 0.013]].map(([r, v]) => painted(new THREE.CylinderGeometry(r, r, 4, 12, 3).toNonIndexed(), [v, 0.5, 1])));
const corner = (g, t) => { const i = g.index ? g.index.getX(t) : t; return ['position', 'normal', 'color'].flatMap((k) => { const a = g.attributes[k]; return [a.getX(i), a.getY(i), a.getZ(i)]; }); };

test('welding keeps every triangle exactly, with far fewer corners', () => {
  const was = pipes(), now = welded(was); assert.equal(now.index.count, was.attributes.position.count); assert.ok(now.attributes.position.count < was.attributes.position.count / 2);
  for (let t = 0; t < now.index.count; t++) assert.deepEqual(corner(now, t), corner(was, t)); assert.equal(welded(now), now);
});

test('slim keeps colours and directions, and leaves alone what does not fit', () => {
  const was = pipes(), now = slim(was.clone()); assert.ok(now.attributes.color.data.array instanceof Uint16Array && now.attributes.normal.data.array instanceof Int16Array); assert.equal(now.attributes.color.itemSize, 3, 'four would ask for another shader program');
  for (let t = 0; t < was.attributes.position.count; t++) { const a = corner(was, t), b = corner(now, t); a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < (k < 3 ? 1e-9 : k < 6 ? 2e-5 : 1e-5))); }
  const bright = slim(painted(new THREE.BoxGeometry(), [3, 1, 1])); assert.equal(bright.attributes.color.getX(0), 3);
});

test('a piece cut out of a slim shape has its triangles', () => {
  const g = new THREE.BoxGeometry(); painted(g, [0.1, 0.2, 0.3]); g.setAttribute('_piece', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i < 8 ? 3 : 1)), 1)); const c = cutOut(slim(g), 3);
  assert.equal(c.index.count, 12); assert.equal(c.attributes.position.count, 8); assert.ok(Math.abs(c.attributes.color.getY(0) - 0.2) < 2e-5); assert.equal(cutOut(g, 9), null); assert.equal(c.attributes._piece.getX(0), 3);
});
