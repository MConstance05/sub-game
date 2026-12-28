import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOTS, PARKED, CATS, LANES, STRIP, EDGE, ISLAND, ELEVATORS, PARTS, SIZE, stripAt, onDeck, wayOver, inCarrier, DECK } from '../src/sim/carrierplan.js';

const HALF = { jet: [6.8, 9.2], heli: [8.3, 8.3], folded: { jet: [4.3, 9.2], heli: [2.7, 8] } }; // half across and along; a helicopter's rotor turns, unless it is only parked there
const box = (o, folded) => { const [w, l] = (folded ? HALF.folded : HALF)[o.kind], s = Math.sin(o.h), c = Math.cos(o.h); return [[-w, -l], [w, -l], [w, l], [-w, l]].map(([x, z]) => [o.x + x * c - z * s, o.z + x * s + z * c]); };
// Two boxes are apart when some side of one of them has all of the other beyond it
const apart = (A, B) => [[A, B], [B, A]].some(([P, Q]) => P.some((p, i) => { const q = P[(i + 1) % 4], n = [q[1] - p[1], p[0] - q[0]], on = P.map((v) => n[0] * v[0] + n[1] * v[1]), off = Q.map((v) => n[0] * v[0] + n[1] * v[1]); return Math.max(...on) <= Math.min(...off) + 0.01 || Math.max(...off) <= Math.min(...on) + 0.01; }));
const strip = { x: (STRIP.from[0] + STRIP.to[0]) / 2, z: (STRIP.from[1] + STRIP.to[1]) / 2 }, stripBox = [[STRIP.from, -1], [STRIP.from, 1], [STRIP.to, 1], [STRIP.to, -1]].map(([[x, z], s]) => [x + (Math.cos(STRIP.hdg) * s * STRIP.wide) / 2, z + (Math.sin(STRIP.hdg) * s * STRIP.wide) / 2]);
const isle = [[ISLAND.x[0], ISLAND.z[0]], [ISLAND.x[1], ISLAND.z[0]], [ISLAND.x[1], ISLAND.z[1]], [ISLAND.x[0], ISLAND.z[1]]];

test('no two aircraft on deck overlap, and none stands in the landing strip or the island', () => {
  const all = [...SPOTS.map((s) => [s.name, box(s)]), ...PARKED.filter((p) => !p.not?.startsWith('j')).map((p, i) => ['parked' + i, box(p, true)])];
  for (const [i, [n, a]] of all.entries()) {
    for (const [m, b] of all.slice(i + 1)) assert.ok(apart(a, b), `${n} and ${m}`);
    assert.ok(apart(a, stripBox), `${n} in the strip`); assert.ok(apart(a, isle), `${n} in the island`);
  }
});
test('every middle is on the deck', () => {
  for (const o of [...SPOTS, ...PARKED]) assert.ok(onDeck(o.x, o.z), JSON.stringify(o));
  for (const [n, [x, z]] of Object.entries(LANES.at)) assert.ok(onDeck(x, z), n);
  for (const c of CATS) for (const [x, z] of [c.from, c.jbd]) assert.ok(onDeck(x, z), c.name);
  for (let s = 2; s < 230; s += 10) assert.ok(onDeck(...stripAt(s)), `strip at ${s}`);
  assert.ok(!onDeck(-30, -100) && !onDeck(30, -100) && !onDeck(-25, 150)); assert.ok(strip.x < 0);
});
test('a jet can use the first catapult while others stand on every spot, and land at the same time', () => {
  const [c] = CATS, run = [0, 0.25, 0.5, 0.75, 1].map((t) => box({ kind: 'jet', x: c.from[0] + (c.to[0] - c.from[0]) * t, z: c.from[1] + (c.to[1] - c.from[1]) * t, h: c.hdg }));
  for (const r of run) { for (const o of [...SPOTS, ...PARKED]) assert.ok(apart(r, box(o, !o.name)), JSON.stringify(o)); assert.ok(apart(r, stripBox)); }
});
test('there is a way from the strip to each spot and on to the bow without using the strip', () => {
  for (const s of SPOTS.filter((o) => o.kind === 'jet')) { const strip = ['j6', 'j7', 'j8'].includes(s.name), at = LANES.spots[s.name]; assert.ok(wayOver(at, 'q1', true)); assert.equal(!!wayOver(at, 'q1', false), !strip); assert.ok(wayOver('off', at)); }
});
test('its shape', () => {
  assert.ok(inCarrier({ x: 0, y: 5, z: 0 }) && inCarrier({ x: -38, y: DECK, z: -50 }) && !inCarrier({ x: -38, y: 5, z: -50 }) && inCarrier({ x: 24, y: 40, z: 90 }) && !inCarrier({ x: -5, y: 30, z: 90 }) && !inCarrier({ x: 0, y: -20, z: 0 }));
  assert.equal(new Set(PARTS.map((p) => p[0])).size, PARTS.length); assert.ok(EDGE.every(([x, z]) => Math.abs(x) <= SIZE.wide / 2 + 1 && Math.abs(z) <= SIZE.length / 2)); assert.equal(ELEVATORS.length, 3);
});
