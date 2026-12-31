import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, SPLITS, createWatchbill, createHelmsman, stationOf } from '../src/dev/aboard/stations.js';
import next from '../src/dev/boats/next.js';

test('every station stands at a real post of the boat, and every split covers all of them once', () => {
  const posts = new Set(next.posts.map((p) => p.id)); for (const s of Object.values(STATIONS)) for (const p of s.posts) assert.ok(posts.has(p), p);
  for (const [n, l] of Object.entries(SPLITS)) { assert.equal(l.length, +n); assert.deepEqual(l.flat().sort(), Object.keys(STATIONS).sort()); }
  for (const k of ['Digit1', 'Digit2', 'Digit3', 'Digit5', 'Digit6', 'KeyK', 'KeyF']) assert.ok(!STATIONS.helm.keys.has(k), 'the helm fires nothing');
});
test('alone everything may be ordered from anywhere', () => { const w = createWatchbill().board('a'); for (const o of ['speed', 'torpedo', 'ping', 'route']) assert.equal(w.may('a', o), null); });
test('two people: each orders only from their station, a taken seat is asked for and handed over', () => {
  const w = createWatchbill().board('a').board('b'); assert.equal(w.take('a', 'helm'), 'ok'); assert.equal(w.take('b', 'helm'), 'asked'); assert.equal(w.may('b', 'speed'), 'no station');
  assert.equal(w.take('b', 'torpedoes'), 'ok'); assert.equal(w.may('b', 'torpedo'), null); assert.equal(w.may('a', 'torpedo'), 'other station'); assert.equal(w.may('b', 'rudder'), 'other station');
  w.take('b', 'helm'); assert.ok(w.give('a')); assert.equal(w.seatOf('b'), 'helm'); assert.equal(w.holder('torpedoes'), null); assert.equal(w.seatOf('a'), null);
});
test('two pilots share the helm, one has all of it', () => {
  const w = createWatchbill().board('a').board('b'); w.take('a', 'helm'); assert.equal(w.may('a', 'depth'), null); w.take('b', 'depth'); assert.equal(w.may('a', 'depth'), 'other pilot'); assert.equal(w.may('a', 'rudder'), null); assert.equal(w.may('b', 'depth'), null); assert.equal(w.may('b', 'speed'), 'other pilot');
});
test('the same shot from two people is one shot, two shots from one person are two', () => { const w = createWatchbill().board('a').board('b'); assert.ok(w.once('a', 'torpedo', 7)); assert.ok(!w.once('b', 'torpedo', 7)); assert.ok(w.once('a', 'torpedo', 7)); w.step(3); w.heard('a'); assert.ok(w.once('b', 'torpedo', 7)); });
test('somebody who has gone silent loses the seat, and whoever asked for it gets it', () => { const w = createWatchbill().board('a').board('b'); w.take('a', 'helm'); w.take('b', 'helm'); for (let i = 0; i < 15; i++) { w.step(1); w.heard('b'); } assert.equal(w.holder('helm'), null); assert.equal(w.people.length, 1); assert.equal(w.may('b', 'speed'), null); });
test('the helmsman brings the boat round a route without swinging past it', () => {
  const s = { x: 0, z: 0, h: 0, v: 7 }, route = [{ x: 400, z: -300 }, { x: 300, z: -900 }], h = createHelmsman(); let turn = 0, t = 0, o; do { o = h.steer(s, route, 0.1); turn += (o.rud * 0.05 - turn) * 0.05; s.h += turn * 0.1; s.x += Math.sin(s.h) * 0.7; s.z -= Math.cos(s.h) * 0.7; t += 0.1; } while (!o.done && t < 400); assert.ok(o.done && t < 260, `${t}`);
});
test('stations are found by their posts', () => { assert.equal(stationOf('flank'), 'sonar'); assert.equal(stationOf('galley'), null); });
