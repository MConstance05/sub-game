import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import next from '../src/dev/boats/next.js';
import { ZONES } from '../src/dev/aboard/zones.js';
import { faultsOf, ofLadder, ofDoor, KINDS } from '../src/dev/aboard/crew/points.js';

test('the points people hold and sit on have the right form in every room that has them', () => {
  const dir = new URL('../src/dev/aboard/points/', import.meta.url), known = new Set(); for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) { const zone = ZONES.find((z) => z.id === f.slice(0, -5)), file = JSON.parse(fs.readFileSync(new URL(f, dir))); assert.ok(zone, f); assert.deepEqual(faultsOf(file, zone, known), [], f); for (const p of file.points) known.add(p.id); }
  const mess = ZONES.find((z) => z.id === 'mess'), good = { id: 'mess.rail.0', kind: 'rail', at: [1, 1.3, -20], face: [1, 0, 0], along: [0, 0, 1], size: 0.03, long: 2 }; assert.deepEqual(faultsOf({ points: [good] }, mess), []); for (const bad of [{ kind: 'sofa' }, { at: [1, 9, -20] }, { along: [1, 0, 0] }, { size: 0.3 }, { id: 'rail.0' }]) assert.equal(faultsOf({ points: [{ ...good, ...bad }] }, mess).length, 1, JSON.stringify(bad));
});
test('ladders and doors have their rungs, grips and wheels from the description alone', () => {
  for (const l of next.ladders) { const p = ofLadder(l), rungs = p.filter((q) => q.kind === 'rung'); assert.ok(rungs.length >= 8 * (l.joins.length - 1), l.id); for (const q of p) for (const k of KINDS[q.kind]) assert.ok(q[k] !== undefined, `${q.id} ${k}`); } for (const d of next.doors) assert.equal(ofDoor(d).length, d.kind === 'hatch' ? 2 : 0);
});
