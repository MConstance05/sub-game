// The description of a submarine (src/boats): that it holds together, and that rules, picture and model agree with it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOATS, USUAL, boatOf } from '../src/boats/index.js';
import inside from '../src/boats/multipurpose-inside.js';
import { radiusAt, roomAt, insideOf, boundsOf, shared, widthAt } from '../src/boats/shape.js';
import * as ports from '../src/sim/ports.js';
import { SUB, systemsAt, SYSTEMS } from '../src/sim/constants.js';
import { placesUnder } from '../src/sim/losses.js';
import { duel, sea } from './helpers.js';

const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a}, ${b}`);

test('the submarine of today has the size and the places it always had', () => { // written down once more on purpose: a change of the description that changes the game must be seen
  assert.equal(SUB.halfLength, 55); assert.equal(SUB.radius, 5.6); assert.equal(USUAL.id, 'multipurpose');
  for (const [z, r] of [[-55, 0], [-47, 5.6 * Math.sqrt(1 - 0.5 ** 2.3)], [-39, 5.6], [0, 5.6], [17, 5.6], [36, 5.6 * (1 - 0.82 * 0.5 ** 1.75)], [55, 5.6 * 0.18]]) close(radiusAt(USUAL.hull, z), r, z);
  assert.deepEqual([ports.CRUISE.length, ports.AIRDEFENCE.length, ports.SILOS.length, ports.COUNTERS.length, ports.TUBES.length, ports.DECOYS.length, ports.MINEPORTS.length], [12, 8, 16, 6, 4, 10, 2]);
  assert.deepEqual(ports.CRUISE[0], [-0.982, 5.51, -35.3]); assert.deepEqual(ports.SILOS[3], [1.5, 5.95, -3.6 + 2.75]); assert.deepEqual(ports.TUBES[1], [5.28, 0.37, -45]); assert.deepEqual(ports.BUOYHATCH, [0, 5.95, -7.75]); assert.equal(ports.DECK, 5.93); assert.equal(ports.LAUNCHER.z, 26.2);
  assert.deepEqual([systemsAt(-23), systemsAt(0), systemsAt(17)], [['sonar', 'tubes'], SYSTEMS, ['engine', 'rudder']]); assert.deepEqual(USUAL.rooms.map((r) => r.from), [-43.5, -36.9, -23.5, -6, 17.6, 28.2]);
});

for (const [id, boat] of Object.entries({ multipurpose: inside })) test(`${id}: names are used once, rooms follow each other, and everything lies in the boat`, () => {
  assert.equal(boat.id, id); const names = [...boat.parts, ...boat.rooms, ...boat.floors, ...boat.doors].map((q) => q.id); for (const list of [boat.parts, boat.rooms, boat.floors, boat.doors, boat.posts]) assert.equal(new Set(list.map((q) => q.id)).size, list.length); assert.ok(names.every((n) => /^[a-z][a-z0-9.-]*$/.test(n)));
  boat.rooms.forEach((r, i) => { assert.ok(r.to > r.from); if (i) assert.equal(r.from, boat.rooms[i - 1].to); }); assert.equal(roomAt(boat, -1000), null); assert.equal(roomAt(boat, boat.rooms[0].from).id, boat.rooms[0].id);
  for (const p of boat.parts) { const [x0, y0, z0, x1, y1, z1] = boundsOf(p); assert.ok(z0 >= -boat.hull.half && z1 <= boat.hull.half, p.id); assert.ok(Math.max(-x0, x1, -y0, y1) < boat.hull.radius + 1, p.id); if (p.for) assert.ok(boat.places[p.for[0]][+p.for.slice(1)], `${p.id} is for ${p.for}, which is not there`); }
  for (const [kind, list] of Object.entries(boat.places)) list.forEach((q, n) => { assert.ok(Math.abs(Math.hypot(q[0], q[1]) - radiusAt(boat.hull, q[2])) < 0.75, `${kind}${n} is not on the hull`); assert.ok(kind === 't' || kind === 'd' || kind === 'm' || boat.parts.some((p) => p.for === kind + n), `${kind}${n} has nothing under it`); });
  for (const d of boat.doors) assert.ok(boat.rooms.some((r) => r.to === d.at[2]) || d.kind !== 'round', d.id); for (const f of boat.floors) assert.ok(widthAt(radiusAt(boat.hull, f.from) - boat.hull.gap, f.y) > 0.5, f.id);
});

test('solids: what is inside, how big they are, and what two of them share', () => {
  const box = { box: [1, 2, 3, 2, 2, 2] }, ball = { ball: [[0, 0, 0], 2] }, tube = { tube: [[0, 0, 0], [0, 4, 0], 1] };
  assert.ok(insideOf(box)([1.9, 2.9, 3.9]) && !insideOf(box)([2.1, 2, 3])); assert.ok(insideOf(tube)([0.7, 0.1, 0.7]) && !insideOf(tube)([0.8, 1, 0.8]) && !insideOf(tube)([0, -0.1, 0])); assert.deepEqual(boundsOf(tube).map((v) => v + 0), [-1, 0, -1, 1, 4, 1]); assert.deepEqual(boundsOf(ball), [-2, -2, -2, 2, 2, 2]);
  close(shared(box, { box: [2, 2, 3, 2, 2, 2] }), 4, 'two boxes'); assert.equal(shared(box, { box: [3.1, 2, 3, 2, 2, 2] }), 0); assert.ok(Math.abs(shared(tube, { box: [0, 2, 0, 4, 4, 4] }) - Math.PI * 4) < 0.15);
});

test('the known faults of the old interior are found by measuring the description', () => { // docs/submarine-model-assessment.md, section 3. A new boat may have none of them
const at = (id) => inside.parts.find((p) => p.id === id), room = (id) => USUAL.rooms.find((r) => r.id === id), deep = USUAL.hull.radius - USUAL.hull.gap;
  for (const n of [0, 1, 2, 3]) assert.ok(boundsOf(at(`tube.${n}`))[5] > room('torpedo').to + 4, 'the torpedo tubes end in the next room'); assert.ok(boundsOf(at('seascan'))[5] > room('cruise').to, 'so does the SeaScan');
  const [x0, y0, , x1] = boundsOf(at('silo.0')); assert.ok(Math.hypot(Math.max(-x0, x1), y0) > deep, 'the feet of the silos stick out of the pressure hull');
});

test('the rules ask the boat that is there, so another kind can have another size', () => {
  const wide = { ...USUAL, id: 'test', hull: { ...USUAL.hull, half: 65, radius: 6.4, nose: { ...USUAL.hull.nose, from: -48, long: 17 } }, probes: { floor: [-62, -31, 0, 31, 62], ram: [-60, -36, -12, 12, 36, 60], ship: [-60, -30, 0, 30, 60], marks: [-50, 44] } };
  BOATS.test = wide; try {
    const floor = { ...sea(), heightAt: () => -26 }, { g, a, b } = duel({ terrain: floor }); a.y = b.y = -20; assert.equal(boatOf(a), USUAL); assert.ok(!g.touches(a.x, a.y, a.z, 0, 0, a)); a.boat = 'test'; assert.ok(g.touches(a.x, a.y, a.z, 0, 0, a), 'a thicker boat touches the floor sooner'); assert.ok(!g.touches(b.x, b.y, b.z, 0, 0, b));
    assert.equal(g.hullPoint(a, a.x, a.y, a.z - 100).d, 35); assert.equal(g.hullPoint(b, b.x, b.y, b.z - 100).d, 45); assert.deepEqual(placesUnder([0, Math.PI, 6], a), []);
  } finally { delete BOATS.test; }
});

test('there is nothing of the picture in the description, and the public files hold only boats that are in the game', () => {
  for (const f of ['shape', 'multipurpose', 'multipurpose-inside', 'index']) assert.doesNotMatch(readFileSync(new URL(`../src/boats/${f}.js`, import.meta.url), 'utf8'), /from 'three|document\.|window\./); assert.deepEqual(Object.keys(BOATS), ['multipurpose']);
});
