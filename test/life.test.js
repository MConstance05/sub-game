import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import next from '../src/dev/boats/next.js';
import { bodyOf, reach } from '../src/dev/boats/fit.js';
import { LIFE, DUTY as PARTIES, POSTS, ACTS, routes } from '../src/dev/aboard/life.js';
const DUTY = [...PARTIES, ...POSTS];
import { createMover } from '../src/dev/walk/mover.js';
import { ZONES } from '../src/dev/aboard/zones.js';

const solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), boat = { ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] };
test('everybody aboard has something to do that exists, in a room that exists', () => {
  for (const p of [...LIFE, ...DUTY]) { assert.ok(p.round || ACTS[p.does], `${p.id} ${p.does}`); assert.ok(ZONES.some((z) => z.id === p.zone), p.zone); }
  assert.equal(new Set([...LIFE, ...DUTY].map((p) => p.id)).size, LIFE.length + DUTY.length);
});
test('in an emergency the damage parties have a free place to stand and a way to it', () => {
  const free = reach(boat, bodyOf(1.79, 0.22)), mover = createMover(boat, { height: 1.79, at: [0, 2.9, -13.6] }), ways = routes(next, ZONES); void free;
  for (const p of DUTY) { const [x, y, z] = [p.stand[0], p.y, p.stand[1]], why = mover.stops(x, y, z); assert.ok(!why, `${p.zone} ${p.job} ${JSON.stringify(why)}`); const exits = ways.exits(p.zone, y); assert.ok(exits.some((q) => ways.find([x, z], q, y, (...a) => mover.stops(...a))), `${p.zone} ${p.job}: no way out of ${JSON.stringify(exits)}`); }
});
