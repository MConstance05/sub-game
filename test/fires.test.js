// Fires on ships: the soot they leave grows while they burn and is the same for every player, and holes get torn plating of their own
import test from 'node:test';
import assert from 'node:assert/strict';
import { newParts, light, tendShip, partsSeen } from '../src/sim/shipparts.js';
import { tornPlate } from '../src/view/tornplate.js';
import { Game } from '../src/sim/game.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { FLEET } from '../src/sim/rules.js';
import { carriers } from '../src/sim/carrier.js';

const terrain = buildTerrain(), rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const ship = () => ({ war: true, ...newParts(), hull: 100, leaks: [0, 0, 0, 0, 0, 0], holds: [0, 0, 0, 0, 0, 0], y: 0, tend: 0 });
const burn = (q, seconds, lost = false) => { const g = { time: 0, random: () => 0.99 }; q.lost = lost; for (let t = 0; t < seconds; t += 0.5) { g.time += 0.5; q.struck = g.time; tendShip(g, q, 0.5); } };

test('a fire blackens more the longer it burns, up to a limit', () => {
  const q = ship(); light(q, 0, 14, 10, 1); assert.equal(partsSeen(q).fs[0][5], 0);
  burn(q, 10, true); const early = partsSeen(q).fs[0][5]; burn(q, 30, true); const later = partsSeen(q).fs[0][5]; burn(q, 60, true);
  assert.ok(early > 0.1 && early < 0.5, `after 10 s: ${early}`); assert.ok(later > early); assert.equal(partsSeen(q).fs[0][5], 1);
});
test('the soot stays when the fire is out', () => {
  const q = ship(); light(q, 0, 14, 10, 0.6); burn(q, 400); const f = partsSeen(q).fs[0]; assert.equal(q.fires.length, 0); assert.equal(f[3], 0); assert.ok(f[5] > 0);
});
test('the torn plating round a hole is the same for everybody and stays close to the hole', () => {
  const make = () => tornPlate([10, -3, 5], 5, 0, { wide: () => 10 }), a = make().attributes.position.array, b = make().attributes.position.array; assert.deepEqual(a, b); assert.ok(a.length > 900);
  for (let i = 0; i < a.length; i += 3) { assert.ok(Number.isFinite(a[i] + a[i + 1] + a[i + 2])); assert.ok(Math.hypot(a[i] - 10, a[i + 1] + 3, a[i + 2] - 5) < 11); }
});
test('two players see the same fires and soot, and a fire that burns on costs little to send', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: rng(3), traffic: true, cargo: 1, fleet: { ...FLEET.usual, count: 1 } }), [q] = carriers(g); assert.ok(q);
  for (const [i, s] of [...g.subs.values()].entries()) Object.assign(s, { x: q.x + 500 + i * 60, z: q.z, y: -5 }); light(q, 0, 19, 34, 1);
  const ends = ['a', 'b'].map((id) => ({ id, slim: new Slimmer(), fill: new Filler(), sent: 0, seen: null })); let packs = 0;
  for (let i = 0; i < 30 * 12; i++) { q.struck = g.time; g.tick(1 / 30); g.events = []; if (i % 3) continue; packs++; for (const e of ends) { const m = e.slim.pack(g.snapshotFor(e.id)); if (m.tr?.find((o) => o.i === q.id)?.fs) e.sent++; e.seen = e.fill.fill(JSON.parse(JSON.stringify(m))).tr.find((o) => o.i === q.id); } }
  assert.deepEqual(ends[0].seen.fs, ends[1].seen.fs); assert.deepEqual(ends[0].seen.fs, partsSeen(q).fs); assert.ok(ends[0].seen.fs[0][5] > 0.1); assert.ok(ends[0].sent < packs / 4, `${ends[0].sent} of ${packs}`);
});
