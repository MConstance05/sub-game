// The proposed submarine (src/dev/boats/proposed.js) and the walk through it: development only. Its numbers are proposals, but whatever they are, it has to fit together
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import boat from '../src/dev/boats/proposed.js';
import closer from '../src/dev/boats/closer.js';
import { dressing } from '../src/dev/boats/dressing.js';
import { boundsOf } from '../src/boats/shape.js';
import { bodyOf, overlaps, outside, reach, space, through } from '../src/dev/boats/fit.js';
import { createMover } from '../src/dev/walk/mover.js';
import { createMotion, ORDERS } from '../src/dev/walk/motion.js';

const DT = 1 / 30, PEOPLE = [1.66, 1.79, 1.92], walkTo = (m, x, z, slope) => { for (let i = 0; i < 600; i++) { const a = x - m.at[0], b = z - m.at[2], d = Math.hypot(a, b); if (d < 0.12) return true; m.yaw = Math.atan2(a, -b); m.step(DT, { ahead: Math.min(1, d / 0.35) }, { slope }); assert.equal(m.stops(...m.at), null, `inside something at ${m.at}`); } return false; }, wait = (m, s) => { for (let i = 0; i < s * 30; i++) m.step(DT); };

const BOTH = [['open layout', boat], ['closer layout', closer]];
for (const [name, boat] of BOTH) test(`${name}: nothing shares its place with something else or sticks out of the pressure hull`, () => {
  assert.ok(boat.parts.length > 150); assert.deepEqual(overlaps(boat).map((o) => `${o.a.id} ${o.b.id}`), []); assert.deepEqual(outside(boat).map((o) => o.part.id), []); assert.ok(through(boat).filter(([, by]) => by.startsWith('bulkhead')).every(([id]) => id.startsWith('array.')), 'only the flank arrays, outside the pressure hull, pass a bulkhead');
});
test('it carries every weapon and device of the submarine in the game', async () => {
  const { default: today } = await import('../src/boats/multipurpose.js'); for (const [k, l] of Object.entries(today.places ?? {})) if (Array.isArray(l)) assert.ok(boat.places[k]?.length >= l.length, `${k}: ${boat.places[k]?.length} against ${l.length}`);
});
for (const [name, boat] of BOTH) for (const h of PEOPLE) test(`${name}: somebody of ${h} m gets to every post, deck and ladder`, () => {
  const r = reach(boat, bodyOf(h)); assert.equal(r.ladders.length, boat.ladders.length); for (const p of boat.posts) assert.ok(r.near(p.at[0], p.at[1], p.at[2], 0.8), p.id); for (const q of boat.rooms) assert.ok(r.places.some((n) => n.startsWith(q.id) || n.startsWith(q.name)), q.id);
});
test('the closer layout changes only what stands in the rooms: hull, bulkheads, decks, watertight doors, ladders and weapons are the same', () => {
  for (const k of ['hull', 'pressure', 'rooms', 'floors', 'ladders', 'places', 'sail', 'fins', 'tanks']) assert.deepEqual(closer[k], boat[k], k); const w = (b, k) => b.parts.filter((p) => p.kind === k), hatch = (b) => b.doors.filter((d) => d.kind === 'hatch'); assert.deepEqual(w(closer, 'weapon'), w(boat, 'weapon')); assert.deepEqual(hatch(closer), hatch(boat)); assert.equal(new Set(closer.parts.map((p) => p.id)).size, closer.parts.length);
});
for (const [name, boat] of BOTH) test(`${name}: pipes and cabinets are only where nobody bumps into them`, () => {
  const l = dressing(boat), who = PEOPLE.map((h) => bodyOf(h)); assert.ok(l.length > 500); assert.ok(l.every((p) => p.fill && p.solid === false)); const near = reach(boat, bodyOf(1.92)).cells.filter((_, i) => i % 7 === 0), boxes = l.map(boundsOf);
  for (const [x, y, z] of near) for (const [i, b] of boxes.entries()) if (x + 0.1 > b[0] && x - 0.1 < b[3] && z + 0.1 > b[2] && z - 0.1 < b[5] && y + who[2].h > b[1] && y + 0.1 < b[4]) assert.fail(`${l[i].id} ${l[i].kind} at ${b.map((v) => v.toFixed(2))} in the way at ${x.toFixed(1)}, ${y}, ${z.toFixed(1)}`);
});
test('a shut door stops people, an open one lets them through, and it never closes on somebody', () => {
  const m = createMover(boat, { at: [0, 2.9, -9.2], yaw: Math.PI }), door = m.doors.get('command-silos.upper'); assert.equal(walkTo(m, 0, -5.5), false); assert.ok(m.at[2] < -7.6); m.yaw = Math.PI; assert.equal(m.use().kind, 'door'); wait(m, 1.5); assert.ok(m.isOpen(door.d)); assert.ok(walkTo(m, 0, -7.6)); assert.equal(m.use({ kind: 'door', door: door.d }), null); door.want = 0; wait(m, 2); assert.equal(door.open, 1); assert.ok(walkTo(m, 0, -5.5)); wait(m, 2); assert.equal(door.open, 0);
});
test('ladders, seats and the command table work, and one gets away from them again', () => {
  const m = createMover(boat, { at: [-0.45, 2.9, -9.1], yaw: -Math.PI / 2 }); m.pitch = -0.6; assert.equal(m.use().kind, 'ladder'); wait(m, 6); assert.equal(m.at[1], 0.35); assert.equal(m.climb, null); assert.equal(m.stops(...m.at), null); m.pitch = 0.6; m.use(); wait(m, 6); assert.equal(m.at[1], 2.9);
  for (const p of boat.posts) { m.at = [...p.at]; m.use({ kind: 'post', post: p }); assert.equal(m.post.id, p.id); m.step(DT, { ahead: 1 }); assert.deepEqual(m.at, p.at); m.use(); assert.equal(m.post, null); assert.equal(m.stops(...m.at), null, p.id); }
});
test('nobody ends up in a wall while the boat turns, dives and shakes', () => {
  const b = createMotion({ y: -80 }), names = Object.keys(ORDERS); for (const h of PEOPLE) { const m = createMover(boat, { height: h, at: [1.2, 2.9, -19] }); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const d of m.doors.values()) d.open = d.want = 1; for (let i = 0; i < 5400; i++) { if (i % 300 === 0) b.give(names[Math.floor(rnd() * names.length)]); if (i % 45 === 0) m.yaw = rnd() * 6.3; b.step(DT); const s = b.show; m.step(DT, { ahead: 1, side: rnd() - 0.5, run: rnd() > 0.5 }, { slope: [Math.tan(s.r), -Math.tan(s.p)] }); if (m.stops(...m.at)) assert.fail(`${h} m inside ${JSON.stringify(m.stops(...m.at))} at ${m.at}`); } assert.ok(m.walked > 60); }
});
test('the place of somebody aboard is as exact at the edge of the largest map as in the middle', () => {
  const go = (x, z) => { const b = createMotion({ x, z, y: -100, h: 1 }), m = createMover(boat, { at: [1.2, 2.9, -19] }); b.give('turn'); for (let i = 0; i < 300; i++) { b.step(DT); m.step(DT, { ahead: 1 }, { slope: [Math.tan(b.show.r), 0] }); } return m.at; }; assert.deepEqual(go(0, 0), go(7800, -7800));
});
test('the parts of three.js stay out of the description, and the public game out of all of it', () => {
  for (const f of ['boats/proposed.js', 'boats/closer.js', 'boats/dressing.js', 'boats/today.js', 'boats/fit.js', 'walk/mover.js', 'walk/motion.js']) assert.ok(!/from 'three/.test(fs.readFileSync('src/dev/' + f, 'utf8')), f); assert.ok(!/walk/.test(fs.readFileSync('vite.config.js', 'utf8')) && !/dev\/walk/.test(fs.readFileSync('index.html', 'utf8')));
  assert.ok(space(boat).roof(0, 2.9, -14) > 2.4);
});
