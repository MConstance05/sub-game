// What people bring and lay down aboard, and how those lie who know nothing of it
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rigFrom } from '../src/view/crewrig.js';
import { createBody } from '../src/view/crewmotion.js';
import { createFigure } from '../src/dev/aboard/crew/figure.js';
import { createGear, handleAt } from '../src/dev/aboard/crew/gear.js';

const b = fs.readFileSync(new URL('../src/assets/people/crewman.glb', import.meta.url)), gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), { rig } = await rigFrom(gltf);
const person = (o = {}) => { const body = createBody(rig, { name: 'idle' }), f = createFigure(body, {}); f.play('idle', { over: 0 }); return { body, f, x: 0, y: 0, z: 0, h: 0, size: 1, there: true, bag: true, zone: 'a', ...o }; };
const take = (p, o) => { p.f.hands.l = o.l ?? null; p.f.hands.r = o.r ?? null; p.f.lean = o.lean ?? 0; if (o.act) p.f.play(o.act, { over: 0.5 }); };

test('a case is put down, opened and taken up again by the hand that carries it, at any frame rate', () => {
  for (const fps of [20, 60]) for (const carry of ['kit', 'bag']) {
    const p = person({ carry }), gear = createGear({ ways: { fits: () => true }, take, seen: () => true }), one = () => { gear.step(p, 1 / fps); p.f.step(1 / fps); p.f.advance(1 / fps); p.body.pose(true); }, far = () => { const h = p.f.ofBone('hand_r'), g = handleAt(p.bag, carry, p.bag[4]); return Math.hypot(h.x - g[0], h.y - g[1], h.z - g[2]); };
    for (let i = 0; i < fps / 2; i++) one(); p.bag = gear.lay(p); assert.equal(p.bag, true, 'not on the deck before anybody has knelt down'); let n = 0; while (p.bag === true && n++ < fps * 4) one();
    assert.ok(Array.isArray(p.bag) && p.f.low, 'put down on the knees'); assert.ok(far() < 0.14, `the hand is at the handle (${far().toFixed(2)})`); assert.ok(p.bag[4] < 0.2, 'still shut'); while (p.sets && n++ < fps * 6) { one(); if (p.sets) assert.ok(far() < 0.14, `and goes with the lid (${far().toFixed(2)})`); } assert.equal(p.bag[4], 1);
    while (gear.pack(p) && n++ < fps * 12) one(); assert.equal(p.bag, true, 'taken up again'); assert.ok(p.f.ofBone('hand_r').y < 0.6, 'from the deck');
  }
});
test('nobody has to look on, and somebody called away takes it along', () => {
  const unseen = createGear({ ways: { fits: () => true }, take, seen: () => false }), p = person({ carry: 'kit' }); assert.equal(unseen.lay(p)[4], 1);
  const gear = createGear({ ways: { fits: () => true }, take, seen: () => true }), q = person({ carry: 'kit' }); gear.lay(q); gear.step(q, 0.1); q.there = false; assert.equal(gear.step(q, 0.1), false); assert.equal(q.bag, true); assert.equal(q.sets, null);
});
test('whoever lies there without knowing it holds up neither leg nor arm', () => {
  for (const [kind, a, g] of [['back', Math.PI, 1], ['back', Math.PI, -1], ['front', 0, 1], ['side', Math.PI / 2, 1], ['side', -Math.PI / 2, -1]]) {
    const { f, body } = person(); for (let i = 0; i < 180; i++) { if (i === 20) f.down.fall([0, 0, 0.44], a, { kind, g }); f.step(1 / 60); f.advance(1 / 60); body.pose(true); }
    for (const n of ['calf_l', 'calf_r']) { const y = f.ofBone(n).y; assert.ok(y > 0 && y < 0.14, `${kind}: ${n} ${y.toFixed(2)} m over the deck`); } for (const n of ['lowerarm_l', 'lowerarm_r']) assert.ok(f.ofBone(n).y < 0.27, `${kind}: ${n}`);
  }
});
test('whoever reels back and falls never has a shoe in the deck', () => {
  for (const warm of [100, 107, 115, 122, 130]) { const { f, body } = person(); f.play('walk', { over: 0.2 }); let z = 0, v = -1.15; for (let i = 0; i < warm + 100; i++) { const t = (i - warm) / 60; if (i === warm) f.play('idle', { over: 0.5 }); if (t >= 0) { v = t < 0.5 ? 1.5 * (1 - t / 0.5) : 0; f.quick = t < 0.5; f.stoop = t < 0.5 ? 0.8 : 0; if (t >= 0.5 && !f.down.on && !f.stepping) f.down.fall([0, 0, z + 0.44], Math.PI, { kind: 'back', g: 1 }); } z += v / 60; Object.assign(f, { x: 0, z, vx: 0, vz: v }); body.speed(t < 0 ? f.paces(1.15, 0, -1.15, 1 / 60) : 1); f.step(1 / 60); f.advance(1 / 60); body.pose(true); if (t >= 0 && t < 1.3) for (const n of ['ball_l', 'ball_r']) assert.ok(f.ofBone(n).y > 0.03, `${n} ${f.ofBone(n).y.toFixed(3)} at ${t.toFixed(2)} s`); } assert.ok(f.down.on); }
});
test('a load bends the trunk to the other side, hard work bends the knees, and both end when nobody asks for them', () => {
  const { f, body } = person(), go = (o) => { for (let i = 0; i < 120; i++) { Object.assign(f, o); f.step(1 / 60); f.advance(1 / 60); body.pose(true); } return [f.ofBone('neck_01').x - f.ofBone('pelvis').x, f.ofBone('pelvis').y]; }; f.play('idle', { over: 0 });
  const [x0, y0] = go({}), [xr] = go({ load: { side: 1, kg: 22 } }), [xl] = go({ load: { side: -1, kg: 22 } }), [, y1] = go({ effort: 1 }), [x2, y2] = go({}); assert.ok(xr < x0 - 0.02 && xl > x0 + 0.02, `${x0} ${xr} ${xl}`); assert.ok(y1 < y0 - 0.03, `${y0} ${y1}`); assert.ok(Math.abs(x2 - x0) < 0.02 && Math.abs(y2 - y0) < 0.015, `${x2} ${y2}`);
});
test('whoever wades has both hands beside them, wherever their place of work is, and closer where there is no room', () => {
  for (const tight of [false, true]) { const { f, body } = person(); f.home = { x: 1.5, y: 0, z: 9, h: 2 }; f.play('walk', { over: 0.2 }); let z = 0; for (let i = 0; i < 240; i++) { z -= 0.57 / 60; Object.assign(f, { z, vx: 0, vz: -0.57, water: 0.5, tight }); body.speed(f.paces(0.57, 0, -0.57, 1 / 60)); f.step(1 / 60); f.advance(1 / 60); body.pose(true); if (i > 180) for (const [n, g] of [['hand_l', -1], ['hand_r', 1]]) { const h = f.ofBone(n), x = (h.x - f.x) * g; assert.ok(x > 0.12 && x < (tight ? 0.31 : 0.42) && h.z < z && h.y > 0.75, `${n} ${x.toFixed(2)} ${(h.z - z).toFixed(2)} ${h.y.toFixed(2)}`); } } }
});
