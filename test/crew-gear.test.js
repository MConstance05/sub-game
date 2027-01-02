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
