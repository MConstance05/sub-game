// Machines that were hit, as the rooms show them (src/dev/damage/ruin.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js';
import next from '../src/dev/boats/next.js';
import { boundsOf } from '../src/boats/shape.js';
import { burns, hurtIn, ventOf, zoneOf } from '../src/dev/damage/ruin.js';
import { partOf } from '../src/dev/damage/read.js';
test('a room shows its own machines, the worst first, and not what has only stood in water', () => {
  const me = { dm: { p: { 'cruise.3': 3, 'cruise.5': 1, 'cruise.4': 2, 'turbine.port': 3 }, wo: ['cruise.4'] } }, zone = zoneOf(partOf('cruise.3')), l = hurtIn(me, zone); assert.deepEqual(l.map((q) => q.id), ['cruise.3', 'cruise.5']); assert.ok(l[0].much > l[1].much); assert.deepEqual(hurtIn(null, zone), []); assert.deepEqual(hurtIn({ dm: {} }, zone), []);
});
test('smoke and sparks come out of the machine itself, and only what carried current burns', () => {
  let n = 0; for (const p of next.parts) { const b = boundsOf(p), v = ventOf(b, () => false); n++; for (let i = 0; i < 3; i++) assert.ok(v.from[i] > b[i] - 0.06 && v.from[i] < b[i + 3] + 0.06, p.id); } assert.ok(n > 50);
  assert.ok(burns('desk.sonar') && burns('generator.main')); assert.ok(!burns('cruise.3') && !burns('bunk.1'));
});
