// What all parts of the new submarine share (docs/submarine-shared.md): names of its openings, what E means, how the boat moves
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import { opening, openings, openingsOf, passages } from '../src/dev/boats/openings.js';
import { ZONES } from '../src/dev/aboard/zones.js';
import { aimed, gaze, others } from '../src/dev/aboard/targets.js';
import { createSway, toBoat, toWorld } from '../src/dev/aboard/sway.js';
import { turned } from '../src/sim/pods.js';

test('every opening has one name and joins two places that exist', () => {
  const l = openings(next), ids = new Set(l.map((o) => o.id)), zones = new Set([...ZONES.map((z) => z.id), 'sea', ...next.trunks.map((t) => `trunk.${t.id}`)]); assert.equal(ids.size, l.length);
  for (const o of l) { assert.ok(zones.has(o.a) && zones.has(o.b) && o.a !== o.b, o.id); assert.ok(o.area > 0.01 && o.at.every(Number.isFinite), o.id); if (o.kind === 'door') assert.notEqual(o.rooms[0], o.rooms[1], o.id); if (o.kind === 'deck' || o.kind === 'way') assert.equal(o.rooms[0], o.rooms[1], o.id); }
  for (const z of ZONES) assert.ok(openingsOf(next, z.id).some((o) => o.kind !== 'port'), `${z.id} has a way in`);
  for (const [k, q] of Object.entries(next.places)) q.forEach((_, n) => { const o = opening(next, `port.${k}${n}`); assert.ok(o.part, o.id); assert.notEqual(o.leaf, undefined); });
  assert.equal(opening(next, 'port.c3').leaf, 'cruise.3'); for (const n of ['sail', 'fore', 'aft', 'loading']) { assert.equal(opening(next, `hatch.${n}.top`).b, 'sea'); assert.equal(opening(next, `hatch.${n}.low`).b, `trunk.${n}`); assert.ok(opening(next, `hatch.${n}.low`).sill < opening(next, `hatch.${n}.top`).sill); } assert.equal(opening(next, 'hatch.loading.top').people, false);
});
test('water passes only through open watertight doors', () => {
  assert.equal(passages(next, () => false).length, 0); assert.equal(passages(next, () => true).length, next.doors.filter((d) => d.kind === 'hatch').length + next.trunks.length * 2);
  const [a, b, sill, area] = passages(next, (id) => id === 'door.cruise-command')[0]; assert.deepEqual([a, b], ['cruise', 'command']); assert.ok(sill > 0.35 && area > 1);
});
test('E means what is looked at, not what is nearest', () => {
  const door = { id: 'door', at: [0, 1.4, -1.2], box: [0.45, 0.9, 0.05] }, ladder = { id: 'ladder', at: [0.9, 1.3, -0.2], r: 0.25 }, far = { id: 'far', at: [0, 1.5, -4], r: 0.3 }, eye = [0, 1.66, 0], all = [ladder, door, far];
  assert.equal(aimed(all, eye, gaze(0, -0.1)).id, 'door'); assert.equal(aimed(all, eye, gaze(1.3, -0.3)).id, 'ladder'); assert.equal(aimed(all, eye, gaze(Math.PI, 0)), null); assert.equal(aimed([far], eye, gaze(0, 0)), null);
  assert.equal(aimed(all, eye, gaze(0, -0.1), { blocked: (t) => t === door }), null); assert.deepEqual(others(all, eye, gaze(0.7, -0.2), door).map((t) => t.id), ['ladder']);
});
test('the boat moves the same for everybody, and as in the rest of the game', () => {
  const b = { x: 100, y: -30, z: 40, h: 1.1, p: 0.3, r: -0.2 }, p = [3, 5, -40], w = toWorld(b, p), o = turned(...p, b.h, b.p, b.r, {}); assert.ok(Math.hypot(w[0] - b.x - o.x, w[1] - b.y - o.y, w[2] - b.z - o.z) < 1e-9); toBoat(b, w).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 1e-9));
  const s = createSway(); for (let i = 0; i < 200; i++) s.step(0.02, { h: 0.03 * i * 0.02, p: 0.2, r: 0.1, v: 15 }); assert.ok(s.down[2] > 0.15 && s.down[1] < -0.9, 'bow up: things slide to the stern'); assert.ok(s.push[0] < -0.3, 'a turn to starboard throws people to port');
  const still = createSway(); for (let i = 0; i < 50; i++) still.step(0.02, { h: 0, v: 5 }); assert.ok(Math.hypot(...still.push) < 1e-6); still.jolt([5, 0, -30], 1); assert.ok(still.shake([0, 0, -30]) > 0.7 && still.shake([0, 0, 50]) < 0.2); for (let i = 0; i < 120; i++) still.step(0.02, { h: 0, v: 5 }); assert.equal(still.jolts.length, 0);
});
