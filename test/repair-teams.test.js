// The repair teams of the rules and the people who are seen doing the work are two things: the rules move a point, the crew walks by itself. Here: that both are at the hole at the same time
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import next from '../src/dev/boats/next.js';
import { pressureAt } from '../src/boats/shape.js';
import { standBy } from '../src/dev/damage/rules.js';
import { createWays } from '../src/dev/aboard/crew/ways.js';
import { createTeams, HOMES } from '../src/dev/aboard/crew/teams.js';

const solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), ways = createWays({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] });
const roomOf = (z) => next.rooms.find((r) => z >= r.from && z < r.to)?.id;

test('a team is only sent where its two people can stand', () => {
  let n = 0; for (const r of next.rooms) for (let z = r.from + 0.8; z < r.to - 0.5; z += 1.5) for (const a of [0.5, 0.95, 1.25, 1.75, 1.9, 2.3, -0.5, -0.95, -1.25, -1.75, -1.9, -2.3]) { const R = pressureAt(next, z); for (const s of standBy(`t ${z} ${a}`, [Math.sin(a) * R, Math.cos(a) * R, z], r.id).slice(0, 2)) { n++; assert.ok(ways.places(...s, 2, 0.62).length, `${r.id} ${z} ${a}: nobody gets to ${s}`); } }
  assert.ok(n > 300, `${n} places`);
});

test('gear is taken from the side of the locker that is in its own compartment', () => {
  const crews = createTeams(ways); for (const id of HOMES) { const p = next.parts.find((q) => q.id === id), l = crews.locker(id); assert.ok(l?.length, id); for (const q of l) assert.equal(roomOf(q.z), roomOf(p.box[2]), id); }
});

test('a way with a corner exactly in a watertight door still goes through the door', () => {
  const l = ways.find([1.92, 0.35, -37.61], [4.75, 0.35, -43.4]); assert.deepEqual(l.map((q) => q.kind), ['walk', 'door', 'walk']);
});

// Whole matches with the crew: an auxiliary room near the locker, and the torpedo room, which its own people are leaving through the same door
const play = (hit, seconds) => new Promise((done, fail) => execFile(process.execPath, ['tools/boat/crewaudit.mjs', '--scene', 'match', '--brief', '--fps', '30', '--seconds', String(seconds), '--hit', hit], { cwd: new URL('..', import.meta.url) }, (e, out) => (e ? fail(e) : done(out))));
test('the people are at the hole when the repair begins', async () => {
  for (const [hit, out] of await Promise.all([['33.5:1.25:0.35', 30], ['-46.5:0.95:0.35', 62], ['-43:1.75:0.35', 64]].map(async ([h, s]) => [h, await play(h, s)]))) { const m = /hole 1,.*rules there ([\d.]+) s; lead seen there ([\d.]+) s, mate ([\d.]+) s/.exec(out); assert.ok(m, `${hit}: ${out.slice(0, 300)}`); assert.ok(+m[2] < +m[1] + 4 && +m[3] < +m[1] + 4, `${hit}: ${m[0]}`); }
});
