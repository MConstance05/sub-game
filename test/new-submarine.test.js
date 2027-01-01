// The new submarine in development: everything in it has one place, one record, something to work it with, and people can get about
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import closer from '../src/dev/boats/closer.js';
import { register, choices, works } from '../src/dev/boats/register.js';
import { bodyOf, overlaps, outside, reach, space } from '../src/dev/boats/fit.js';
import { SUB } from '../src/sim/constants.js';
import { lieAt } from '../src/sim/breach.js';
import { Game } from '../src/sim/game.js';
import { widthAt, radiusAt, boundsOf } from '../src/boats/shape.js';
const list = register(next), ids = new Set(list.map((r) => r.id)), posts = new Set(next.posts.map((p) => p.id));

test('one record for each piece, with names that exist', () => {
  assert.equal(ids.size, list.length); for (const r of list) { for (const n of r.needs) for (const c of choices(n)) assert.ok(ids.has(c), `${r.id} needs ${c}`); for (const c of r.control) assert.ok(posts.has(c), `${r.id} is worked from ${c}`); }
});
test('every weapon place of the game has a tube behind it, inside the hull, that ends at its opening', () => {
  for (const [k, l] of Object.entries(next.places)) l.forEach((at, i) => { const p = next.parts.find((q) => q.for === `${k}${i}`); assert.ok(p, `${k}${i}`); const b = boundsOf(p), far = Math.hypot(...[0, 1, 2].map((a) => Math.max(0, b[a] - at[a], at[a] - b[a + 3]))); assert.ok(far < 1.2, `${k}${i} is ${far.toFixed(2)} m from its opening`); assert.equal(list.find((r) => r.id === p.id).outside.place, `${k}${i}`); });
});
test('nothing lies in anything else, and nothing sticks out', () => {
  assert.deepEqual(overlaps(next).map((o) => `${o.a.id} ${o.b.id}`), []); assert.deepEqual(outside(next).filter((o) => !/^(uav|rams\.bow)/.test(o.part.id)).map((o) => o.part.id), []);
  for (const p of next.parts.filter((q) => /^rams\.bow/.test(q.id))) { const b = boundsOf(p); assert.ok(Math.max(Math.abs(b[0]), Math.abs(b[3])) < widthAt(radiusAt(next.hull, b[2]), b[4])); } // between the two hulls
});
test('people of every height reach every room, every post and the ways beside the table', () => {
  for (const h of [1.66, 1.79, 1.92]) { const who = bodyOf(h), r = reach(next, who), before = reach(closer, who); assert.ok(r.area > before.area * 0.98); for (const p of next.posts) assert.ok(r.near(p.at[0], p.at[1], p.at[2], 0.75), `${p.id} at ${h}`); assert.deepEqual(r.places, before.places); }
  const s = space(next), wide = (z) => { let n = 0; for (let x = 0; x < 2; x += 0.01) if (!s.stops(x, 2.9, z, bodyOf(1.79, 0.02))) n++; return n / 100 + 0.04; }; assert.ok(wide(-17.3) >= 0.86, `${wide(-17.3)}`); // somebody leans over the table and another passes
});
test('what a loss takes with it', () => {
  const now = (...lost) => (id) => (lost.includes(id) ? 'destroyed' : 'whole'); assert.ok(works(list, 'tube.0', now())); assert.ok(works(list, 'drive', now())); assert.ok(works(list, 'shaft', now('gear')), 'the emergency motor turns the shaft'); assert.ok(!works(list, 'drive', now('gear', 'motor'))); assert.ok(works(list, 'silo.3', now('switches'))); assert.ok(!works(list, 'silo.3', now('switches', 'switches.aux'))); assert.ok(!works(list, 'table', now('chillers'))); assert.ok(works(list, 'sonar', now('generator.port', 'generator.star', 'diesel')), 'the battery carries the sonar');
});
// The living quarters are rooms one can go into, for people of every height: [x, floor, z] of a place in each
const LIVED = { office: [-1.25, 2.9, -47.5], laundry: [-1.5, 2.9, -44.7], linen: [-1.5, 2.9, -42], provisions: [1.75, 2.9, -46], spares: [1.75, 2.9, -41], radio: [-1.1, 2.9, -10.7], captain: [1.8, 2.9, -11.5], 'toilet of the watch': [1.85, 2.9, -9.3], lounge: [-1.6, 0.35, -43.2], 'forward bunks': [-3.2, 0.35, -46], 'behind the mess tables': [-3.2, 0.35, -18], galley: [2.5, 0.35, -21], cooks: [3.97, 0.35, -21], scullery: [3, 0.35, -17.35], wardroom: [-3, 0.35, -14.7], 'sick bay': [3, 0.35, -14], 'first cabin': [4.2, 0.35, -11.5], 'second cabin': [4.2, 0.35, -9.9], 'third cabin': [4.2, 0.35, -8.3], washroom: [-3.6, 0.35, -10.4], 'officers toilet': [-3.6, 0.35, -9.45], 'officers shower': [-3.6, 0.35, -8.4], 'port bunks': [-2.7, -2.2, -19], 'starboard bunks': [2.7, -2.2, -12], ...Object.fromEntries([-1, 1].flatMap((s) => [1.14, 1.86].flatMap((x) => [-13.1, -10.6].map((z) => [`stall ${s * x} ${z}`, [s * x, -2.2, z]])))) };
test('people of every height can go into every room of the living quarters', () => { const solids = JSON.parse(fs.readFileSync(new URL('../src/dev/aboard/solids.json', import.meta.url))), boat = { ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }; for (const h of [1.66, 1.79, 1.92]) { const r = reach(boat, bodyOf(h)); assert.deepEqual(Object.entries(LIVED).filter(([, p]) => !r.near(...p, 0.3)).map(([k]) => k), [], `${h} m`); } });
test('a berth for everybody', () => { assert.equal(next.parts.filter((p) => p.id.startsWith('bunk.')).length * 3, 129); });

test('the new boat answers everything the game asks of a boat', () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), made = (f) => new Set([...read(f).matchAll(/\bu\.(\w+) = /g)].map((m) => m[1]));
  const today = made('view/boat.js'), coming = made('dev/aboard/outer.js'), asked = new Set([...(read('view/stage.js') + read('view/breakup.js')).matchAll(/\b(?:o|stern|bow|boat)\.userData\.(\w+)/g)].map((m) => m[1]));
  assert.deepEqual([...asked].filter((k) => today.has(k) && !coming.has(k)), []); assert.ok(coming.has('hurt'));
});

test('the new boat comes to rest where it floats, after an emergency blow and after a slow rise', () => {
  const today = SUB.surfaceDepth, flat = { heightAt: () => -400, lineBlocked: () => false };
  try {
    SUB.surfaceDepth = 4.7; lieAt(4.7);
    for (const blow of [true, false]) {
      let n = 1; const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: () => (n = (n * 16807) % 2147483647) / 2147483647 }), a = g.subs.get('a'); g.time = 0; a.y = a.orderY = -110; if (blow) g.action('a', { a: 'blow' }); else g.input('a', { dive: 1 });
      let top = -999; for (let i = 0; i < 30 * 60; i++) { g.tick(1 / 30); top = Math.max(top, a.y); } assert.ok(Math.abs(a.y + 4.7) < 0.5 && Math.abs(a.pitch) < 0.06, `settled at ${a.y}, ${a.pitch}`); assert.ok(blow ? top > 0 && top < 12 : top < -4.5, `highest ${top}`);
    }
  } finally { SUB.surfaceDepth = today; lieAt(today); }
});

test('nothing stands in a ladder, in the swing of a watertight door or under the way into the sail', async () => {
  const { ways } = await import('../tools/boat/ways.mjs'); for (const [what, found] of await ways()) assert.deepEqual(found, [], what);
});
