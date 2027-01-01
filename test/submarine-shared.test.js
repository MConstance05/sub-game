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
  for (const z of ZONES.filter((q) => q.id !== 'sail')) assert.ok(openingsOf(next, z.id).some((o) => o.kind !== 'port'), `${z.id} has a way in`);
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

test('E means what the eye rests on: at the door beside the ladder it is the door, and nothing is reached through a wall', async () => {
  const { createMover } = await import('../src/dev/walk/mover.js'), { placeAt } = await import('../src/dev/aboard/zones.js');
  const m = createMover(next, { at: [-0.5, 2.9, -8.35], yaw: 0, zone: placeAt }), face = (x, y, z) => { const e = [m.at[0], m.at[1] + m.height * 0.936, m.at[2]], d = [x - e[0], y - e[1], z - e[2]]; m.yaw = Math.atan2(d[0], -d[2]); m.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); return m.near(); };
  const door = next.doors.find((d) => d.id === 'command-silos.upper'), lad = next.ladders.find((l) => l.id === 'command');
  for (const h of [0.5, 1, 1.5, 1.9]) assert.equal(face(door.at[0], 2.9 + h, door.at[2])?.kind, 'door', `door, looked at ${h} m up`);
  const down = face(lad.at[0], 2.9, lad.at[1]); assert.equal(down.kind, 'ladder'); assert.match(down.name, /climb down: cabins/); assert.deepEqual(m.beside(down), [], 'the door is behind'); m.at = [-1.2, 2.9, -6.7]; m.yaw = -0.1; m.pitch = 0; assert.equal(m.near(), null); assert.deepEqual(m.beside().map((o) => o.kind).sort(), ['door', 'ladder'], 'between the two both are named');
  m.at = [next.ladders[3].at[0] + 0.8, 2.9, -7.05]; assert.equal(face(lad.at[0], 2.9, lad.at[1]), null, 'not through the bulkhead'); m.at = [-0.5, 2.9, -8.35]; face(0, 6, -20); assert.equal(m.near(), null, 'looking at nothing does nothing');
  m.more = () => [{ id: 'k', kind: 'key', at: [-0.5, 4.5, -9], r: 0.1, name: 'turn the key', off: 'no order' }]; const k = face(-0.5, 4.5, -9); assert.equal(k.id, 'k'); assert.equal(m.use().off, 'no order'); assert.equal(m.climb, null);
});
test('every ladder, door and seat can be used from where somebody stands who wants to', async () => {
  const { createMover } = await import('../src/dev/walk/mover.js'), m = createMover(next, {}), face = (q) => { const e = [m.at[0], m.at[1] + m.height * 0.936, m.at[2]], d = q.map((v, i) => v - e[i]); m.yaw = Math.atan2(d[0], -d[2]); m.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); return m.near(); };
  for (const h of [1.66, 1.79, 1.92]) { m.height = h;
    for (const l of next.ladders) for (const [i, y] of l.joins.entries()) for (const [to, at] of [[l.joins[i - 1], y + 2], [l.joins[i + 1], y]]) if (to !== undefined) { m.at = [l.at[0] + l.off[0], y, l.at[1] + l.off[1]]; const o = face([l.at[0], at, l.at[1]]); assert.equal(o?.to, to, `${l.id} from ${y} to ${to}, ${h} m`); }
    for (const d of next.doors.filter((q) => q.kind === 'hatch')) for (const s of [-1, 1]) for (const want of [0, 1]) { const q = m.doors.get(d.id); q.want = q.open = want; m.at = [0, d.at[1], d.at[2] + s * 0.9]; assert.equal(face([d.at[0], d.at[1] + 1.1, d.at[2]])?.door?.id, d.id, `${d.id} ${s} ${want}`); q.want = q.open = 0; }
  }
});
