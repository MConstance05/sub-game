import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTracers, GUNS } from '../src/view/tracers.js';
import { shared } from '../src/view/water.js';

const make = () => { const seen = [], effects = { emit: (...a) => seen.push(a), flash() {} }, t = createTracers(new THREE.Scene(), effects), a = t.mesh.geometry.attributes; shared.uTime.value = 10; return { t, seen, a, used: () => Array.from({ length: a.aFrom.count }, (_, i) => i).filter((i) => a.aFrom.getW(i) > 0) }; };
// Where the graphics card will draw round `i` after `s` seconds
const at = (a, i, s) => ['X', 'Y', 'Z'].map((k) => a.aFrom['get' + k](i) + a.aWay['get' + k](i) * s - (k === 'Y' ? 4.9 * s * s : 0));
const near = (p, q, by) => p.forEach((v, k) => assert.ok(Math.abs(v - q[k]) < by, `${p} is not ${q}`));
const camera = { position: new THREE.Vector3() };

test('a shell comes down where and when the host says', () => {
  const { t, a } = make(); t.shell({ x: 5, y: 11, z: -60 }, { x: 300, z: -1500 }, 2.6); near(at(a, 0, 2.6), [300, 0, -1500], 0.05); assert.ok(Math.abs(a.aWay.getW(0) - 2.6) < 1e-5); assert.ok(at(a, 0, 1.3)[1] > 11, 'in an arc');
});
test('rounds pass their target, however far it is, and never go on below the sea', () => {
  for (const gun of Object.keys(GUNS)) for (const far of [120, 600, 1100]) {
    const { t, a, used } = make(); for (let i = 0; i < 40; i++) t.round(gun, { x: 0, y: 20, z: 0 }, { x: far, y: 14, z: 0 }, { spread: 0 });
    for (const i of used()) { const T = Math.hypot(far, 6) / GUNS[gun].speed; near(at(a, i, T), [far, 14, 0], 0.1); assert.ok(at(a, i, a.aWay.getW(i))[1] > -0.1); }
  }
});
test('a gun fires as many rounds, evenly spaced, at 25 frames a second as at 240', () => {
  const count = (fps) => { const { t, a, used } = make(), hold = {}; for (let i = 0; i < fps; i++) { shared.uTime.value += 1 / fps; t.fire('ciws', { x: 0, y: 20, z: 0 }, { x: 900, y: 20, z: 0 }, { dt: 1 / fps, hold }); } const born = used().filter((i) => a.aLook.getY(i) > 0).map((i) => a.aFrom.getW(i)).sort((x, y) => x - y); for (let i = 1; i < born.length; i++) assert.ok(Math.abs(born[i] - born[i - 1] - 1 / GUNS.ciws.rate) < 2e-3); return born.length; };
  for (const fps of [25, 60, 240]) assert.ok(Math.abs(count(fps) - GUNS.ciws.rate) <= 1);
});
test('nothing is drawn once the last round has burnt out, or after a new round of the match begins', () => {
  const { t } = make(); t.fire('door', { x: 0, y: 30, z: 0 }, { x: 100, y: 30, z: 0 }, { dt: 0.1, hold: {} }); t.update(0.016, camera); assert.ok(t.mesh.visible);
  for (let i = 0; i < 2; i++) { shared.uTime.value += 5; t.update(0.016, camera); } assert.ok(!t.mesh.visible); // the second time for rounds that skipped off the sea
  t.shell({ x: 0, y: 9, z: 0 }, { x: 900, z: 0 }, 2); t.update(0.016, camera); assert.ok(t.mesh.visible); t.clear(); t.update(0.016, camera); assert.ok(!t.mesh.visible);
});
