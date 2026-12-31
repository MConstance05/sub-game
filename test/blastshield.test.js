// The blast deflectors of the carrier: the arms that push them up, and the recess under them (src/view/blastshield.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { armAt, cutPits, withoutStruts, shieldParts, createRecess, PIT, SHIELD } from '../src/view/blastshield.js';
import { shine, settleNear, clearNear } from '../src/view/nearlight.js';
import { lampNight } from '../src/view/lamps.js';
import { shared } from '../src/view/water.js';

test('the folding arms hold on to the panel and to their foot all the way up, and never come out of their wells sideways', () => {
  let was = null;
  for (let a = 0; a <= 0.921; a += 0.01) {
    const q = armAt(a), upper = Math.hypot(q.eye[0] - q.knee[0], q.eye[1] - q.knee[1]), end = [q.knee[0] + Math.cos(q.up) * 1.8, q.knee[1] + Math.sin(q.up) * 1.8];
    assert.ok(Math.abs(upper - 1.8) < 0.01, `the upper half is ${upper.toFixed(3)} m long at ${a.toFixed(2)}`); assert.ok(Math.hypot(end[0] - q.eye[0], end[1] - q.eye[1]) < 0.01);
    assert.ok(q.knee[1] > PIT.well && q.knee[0] > PIT.x[0] + 0.2 && q.knee[0] < -0.3, `the knee stays in the recess: ${q.knee}`);
    if (was && a > 0.05) assert.ok(Math.hypot(q.knee[0] - was.knee[0], q.knee[1] - was.knee[1]) < 0.12, 'it moves without a jump'); was = q;
  }
  assert.ok(armAt(0.92).knee[1] > 0.3, 'raised, the arm is nearly straight');
});

test('the deck is open over the recess and whole everywhere else', () => {
  const deck = new THREE.PlaneGeometry(60, 60, 3, 3).rotateX(-Math.PI / 2).translate(10, 19, -30); deck.setAttribute('_piece', new THREE.Float32BufferAttribute(new Float32Array(deck.attributes.position.count).fill(4), 1));
  const at = [[17.85, 19, -37.7, 1.63], [-3.2, 19, -36.7, 1.57]].map(([x, y, z, h]) => new THREE.Matrix4().makeRotationY(h).setPosition(x, y, z)), cut = cutPits(deck, at.map((m) => m.clone().invert()));
  const area = (g) => { let sum = 0; const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()); for (let t = 0; t < g.index.count; t += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(g.attributes.position, g.index.getX(t + k))); sum += b.sub(a).cross(c.sub(a)).length() / 2; } return sum; };
  const hole = (PIT.x[1] - PIT.x[0]) * PIT.z * 2; assert.ok(Math.abs(area(deck) - area(cut) - 2 * hole) < 0.05, `${(area(deck) - area(cut)).toFixed(2)} m² gone, wanted ${(2 * hole).toFixed(2)}`);
  for (let i = 0; i < cut.attributes._piece.count; i++) assert.ok(Math.abs(cut.attributes._piece.getX(i) - 4) < 1e-5);
  const covers = (g, [x, z]) => { for (let t = 0; t < g.index.count; t += 3) { const [A, B, C] = [0, 1, 2].map((k) => { const i = g.index.getX(t + k); return [g.attributes.position.getX(i), g.attributes.position.getZ(i)]; }), s = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]), d = [s(A, B), s(B, C), s(C, A)]; if (d.every((v) => v > 0) || d.every((v) => v < 0)) return true; } return false; };
  for (const m of at) { const p = (x, z) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(m); return [v.x, v.z]; }; for (const q of [p(-2.1, 0.13), p(-4.2, 5.31), p(-0.11, -5.4)]) assert.ok(!covers(cut, q)); for (const q of [p(-4.6, 0.13), p(0.2, 1.03), p(-2.03, 5.7), p(-2.11, -5.72)]) assert.ok(covers(cut, q)); }
});

test('nothing of the recess stands higher than the panel that covers it, and it is only drawn while it can be seen', () => {
  const { recess } = shieldParts(); recess.computeBoundingBox(); assert.ok(recess.boundingBox.max.y < 0.03); assert.ok(recess.boundingBox.min.z > -SHIELD.half - 0.2);
  const g = createRecess(new THREE.MeshBasicMaterial()); g.userData.show(0); assert.equal(g.visible, false); g.userData.show(0.5); assert.equal(g.visible, true); assert.ok(g.children.every((m) => m.visible));
  g.userData.show(0, false); assert.ok(g.visible && g.children[0].visible && !g.children[1].visible, 'with the panel blown away the recess lies open, without its arms');
});

test('the stiff struts of the model file are taken off the panels', () => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -4, 0, 0, -4, 0, 1, -2, -0.2, 0, -2, -2.9, 0, -2, -2.9, 0.1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(18), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(18).fill(0.5), 3)); g.setIndex([0, 1, 2, 3, 4, 5]);
  const n = withoutStruts(g); n.computeBoundingBox(); assert.ok(n.boundingBox.min.y > -0.33);
});

test('a flame in front of a raised deflector lights what is before it, and leaves in the shade what is behind it', () => {
  const panel = new THREE.Object3D(), camera = new THREE.PerspectiveCamera(), was = lampNight.value; panel.position.set(100, 19, 50); panel.rotation.set(0, Math.PI / 2, -0.9, 'YXZ'); panel.updateMatrixWorld(); lampNight.value = 1; clearNear();
  const spot = (x, y, z) => new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(0, Math.PI / 2, 0)).add(panel.position), l = spot(6, 1.6, 0); camera.position.copy(l);
  shine(l.x, l.y, l.z, 0xffffff, 34, 3, panel); shine(l.x, l.y, l.z + 1, 0xffffff, 34, 2, false); shine(l.x, l.y, l.z, 0xffffff, 34, 1, true); settleNear(0.02, camera); lampNight.value = was;
  assert.deepEqual([0, 1, 2].map((i) => shared.uNearCol.value[i].w), [2, 1, 0], 'only the first of them has a wall');
  const n = shared.uWallN.value[0], u = shared.uWallU.value[0], part = (p) => { // the same sum as pastWall in nearshader.js, without its soft edge
    const o = l.clone().sub(p), away = o.dot(new THREE.Vector3(n.x, n.y, n.z)); if (away <= n.w) return 1; const q = o.multiplyScalar(-n.w / away), up = new THREE.Vector3(u.x, u.y, u.z); return Math.abs(q.dot(new THREE.Vector3(n.x, n.y, n.z).cross(up))) > SHIELD.half || q.dot(up) + u.w > SHIELD.long ? 1 : 0; };
  for (const a of [-5, -2.2, 0.4, 5]) assert.equal(part(spot(-2.6, 1.2, a)), 0, 'an arm is in the shade'); assert.equal(part(spot(-2, -0.5, 0)), 0, 'and so is the recess'); assert.equal(part(spot(3, 0, 2)), 1, 'the deck before it is lit');
  assert.equal(part(panel.localToWorld(new THREE.Vector3(-2, SHIELD.face, 1))), 1, 'and the face of the panel'); assert.equal(part(spot(-3, 0, 14)), 1, 'and what stands well to the side'); assert.equal(part(spot(-4, 9, 0)), 1, 'and what is above it');
  clearNear();
});
