import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { outline, castsFor, LAYER } from '../src/view/sunshade.js';

test('the outline of an aircraft holds its solid parts and leaves out the glass', () => {
  const box = () => new THREE.BoxGeometry().toNonIndexed(), g = outline([[box(), new THREE.MeshBasicMaterial()], [box(), new THREE.MeshBasicMaterial({ transparent: true })]]);
  assert.equal(g.attributes.position.count, 36); const o = new THREE.Group(), m = castsFor(o, g); assert.equal(m.layers.mask, 1 << LAYER); assert.equal(o.userData.caster, m);
});
