// Machines that were hit, as the rooms show them (src/dev/damage/ruin.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/dev/aboard/sailnext.js';
import next from '../src/dev/boats/next.js';
import { boundsOf } from '../src/boats/shape.js';
import { createRuin, hurtIn, zoneOf } from '../src/dev/damage/ruin.js';
import { partOf } from '../src/dev/damage/read.js';
test('a room shows its own machines, the worst first, and not what has only stood in water', () => {
  const me = { dm: { p: { 'cruise.3': 3, 'cruise.5': 1, 'cruise.4': 2, 'turbine.port': 3 }, wo: ['cruise.4'] } }, zone = zoneOf(partOf('cruise.3')), l = hurtIn(me, zone); assert.deepEqual(l.map((q) => q.id), ['cruise.3', 'cruise.5']); assert.ok(l[0].much > l[1].much); assert.deepEqual(hurtIn(null, zone), []); assert.deepEqual(hurtIn({ dm: {} }, zone), []);
});
test('every machine can be wrecked: the same way each time, near the machine, and nothing falls through the deck', () => {
  let n = 0; for (const p of next.parts) { const b = boundsOf(p), g = createRuin(p.id, b, () => false), a = g.attributes.position.array; n++; assert.ok(a.every(Number.isFinite), p.id); g.computeBoundingBox(); const q = g.boundingBox; assert.ok(q.min.x > b[0] - 1.6 && q.max.x < b[3] + 1.6 && q.min.z > b[2] - 1.6 && q.max.z < b[5] + 1.6, p.id); assert.deepEqual([...createRuin(p.id, b, () => false).attributes.position.array.slice(0, 30)], [...a.slice(0, 30)]); } assert.ok(n > 50);
});
