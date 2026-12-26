import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { ORBITAL, WORLD } from '../src/sim/constants.js';
import { Interpolator } from '../src/net/interp.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { cleanRules, describe, START } from '../src/sim/rules.js';
import { SCANS, passTime, sheetsAt, fallAt, lands, orbitalDamage, blastReach } from '../src/sim/orbital.js';

const DT = 1 / 30, terrain = buildTerrain(7);
const seeded = (n) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
const game = (more = {}) => new Game({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], terrain, random: seeded(5), orbital: true, ...more });
const put = (s, x, z, y) => { Object.assign(s, { x, z, y, orderY: y, v: 0, thr: 1, vy: 0 }); };
const run = (g, seconds, each) => { for (let i = 0; i < seconds / DT; i++) { each?.(); g.tick(DT); } };

test('it is an option of a match of your own, and off unless it is chosen', () => {
  assert.equal(START.orbital, false); assert.equal(cleanRules({}).orbital, false); assert.equal(cleanRules({ orbital: 'yes' }).orbital, false); assert.equal(cleanRules({ orbital: true }).orbital, true);
  assert.ok(describe({ ...START, orbital: true }).some((l) => l.includes('Orbital ship'))); assert.ok(!describe(START).some((l) => l.includes('Orbital')));
  const g = new Game({ players: [{ id: 'a', name: 'A' }], terrain }); assert.equal(g.orbital, null); assert.equal(g.snapshotFor('a').ob, undefined);
});
test('it searches in different shapes, and covers most of the map in a round', () => {
  const g = game(), all = new Set(), kinds = new Set(); let was = null, passes = 0, far = 0; g.time = 0;
  run(g, 590, () => { for (const id of ['a', 'b']) { const s = g.subs.get(id); s.y = s.orderY = -200; s.hull = 100; } g.over = null; const p = g.orbital.pass; if (p && p !== was) { passes++; assert.notEqual(p.k, was?.k); was = p; kinds.add(p.k); } if (p) for (const [a, b, c, d] of sheetsAt(p, g.time)) far = Math.max(far, Math.hypot((a + c) / 2 - g.orbital.x, (b + d) / 2 - g.orbital.z)); for (const c of g.orbital.seen) all.add(c); });
  let sea = 0, done = 0; for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) if (Math.hypot(x, z) * 200 < WORLD.battleRadius) { sea++; if (all.has(`${x},${z}`)) done++; }
  assert.ok(far < 900, `sheets ${Math.round(far)} m from below the ship`); assert.equal(kinds.size, SCANS.length); assert.ok(passes > 18, `${passes} passes`); assert.ok(done / sea > 0.6, `covered ${Math.round((100 * done) / sea)}%`); console.log(`# ${passes} passes, ${Math.round((100 * done) / sea)}% covered, sheets up to ${Math.round(far)} m from below it`);
});
test('every shape has sheets for as long as it lasts and none after', () => {
  for (const k of SCANS) { const p = { k, x: 0, z: 0, a: 1, at: 10, n: 1 }; for (let t = 0; t <= passTime(k); t += 0.5) assert.ok(sheetsAt(p, 10 + t).length); assert.equal(sheetsAt(p, 9.9).length, 0); assert.equal(sheetsAt(p, 10.1 + passTime(k)).length, 0); }
});
function scanned(depth) { // boat `a` in the way of a wall, `b` far off and deep
  const g = game(); g.time = 1; const a = g.subs.get('a'), b = g.subs.get('b'); put(a, 0, 0, -depth); put(b, 2000, 0, -260);
  g.orbital.pass = { k: 'wall', x: 0, z: 0, a: 0, at: 1, n: 1 }; const seen = [], emit = g.emit.bind(g); g.emit = (ev, to) => { if (ev.e === 'orbitLock' || ev.k === 'orbital') seen.push([ev, to]); emit(ev, to); };
  return { g, a, b, seen, hold: () => { put(a, 0, 0, -depth); put(b, 2000, 0, -260); } };
}
test('a boat down to 50 m is found, everyone is told, and the missile comes down where it was', () => {
  const { g, a, b, seen, hold } = scanned(45); run(g, 12, hold); assert.ok(g.orbital.shot); assert.equal(g.orbital.pass, null, 'its light is out');
  const locks = seen.filter(([e]) => e.e === 'orbitLock'); assert.equal(locks.length, 2); assert.equal(locks.filter(([e]) => e.you).length, 1); assert.deepEqual(locks.find(([e]) => e.you)[1], ['a']);
  const shot = g.orbital.shot, snap = g.snapshotFor('b').ob; assert.deepEqual(snap.m, shot); assert.ok(fallAt(shot, shot.at).y > 2900); assert.ok(Math.abs(fallAt(shot, lands(shot)).x - shot.x) < 1); assert.equal(fallAt(shot, lands(shot)).y, 0);
  run(g, 16, hold); assert.ok(seen.some(([e]) => e.e === 'boom')); assert.equal(a.alive, false); assert.equal(b.alive, true); assert.equal(b.hull, 100);
});
test('a boat below 50 m is not found', () => { const { g, seen, hold } = scanned(56); run(g, 14, hold); assert.equal(seen.length, 0); assert.equal(g.orbital.shot, null); });
test('the blast: far wider than the others, slight at the edge of the map from the middle, and never below 150 m', () => {
  assert.ok(orbitalDamage(0, 0) > 100); assert.ok(orbitalDamage(ORBITAL.core, 0) >= 100); assert.ok(orbitalDamage(1000, 0) > 30 && orbitalDamage(1000, 0) < 80);
  const edge = orbitalDamage(WORLD.battleRadius, 3); assert.ok(edge > 1 && edge < 8, `${edge}`); assert.equal(orbitalDamage(WORLD.battleRadius + 300, 0), 0);
  assert.ok(orbitalDamage(0, 140) > 1); assert.equal(orbitalDamage(0, 150), 0); assert.equal(orbitalDamage(100, 150), 0); assert.ok(blastReach(700) < 55); assert.equal(orbitalDamage(700, 55), 0); assert.ok(orbitalDamage(700, 20) > 20);
  for (let d = 0, was = 1e9; d < 2800; d += 50) { const k = orbitalDamage(d, 0); assert.ok(k <= was); was = k; }
});
test('it goes on searching afterwards, and a warship on the surface can be its target too', () => {
  const g = game({ traffic: true, war: true, targets: [] }); g.time = 1; const q = g.traffic.find((t) => t.war); assert.ok(q);
  for (const s of g.boats()) put(s, 2300, 0, -250); g.orbital.pass = { k: 'strip', x: q.x, z: q.z, a: 0, at: 1, n: 1 };
  run(g, 60, () => { for (const s of g.boats()) { put(s, 2300, 0, -250); s.hull = 100; } }); assert.ok(q.down || q.lost, 'sunk'); assert.ok(g.orbital.n > 0 && (g.orbital.pass || g.orbital.next > 0));
});
test('the pass and the shot reach the others as they are, also between two snapshots', () => {
  const g = game(), I = new Interpolator(), slim = new Slimmer(), fill = new Filler(); g.time = 1; g.orbital.pass = { k: 'wall', x: 0, z: 0, a: 0, at: 1, n: 1 };
  for (const s of g.boats()) put(s, 2300, 0, -250); for (let i = 0; i < 20; i++) { g.tick(DT); g.tick(DT); I.push(fill.fill(JSON.parse(JSON.stringify(slim.pack(g.snapshotFor('a'))))), g.time); }
  const s = I.sample(g.time); assert.deepEqual(s.ob.pass, g.orbital.pass); assert.ok(sheetsAt(s.ob.pass, s.now).length); assert.ok(Number.isFinite(s.ob.x + s.ob.z + s.ob.h)); assert.equal(s.ob.m, null);
});
test('two snapshots from the same moment do not spoil the picture', () => {
  const g = game(), I = new Interpolator(); g.time = 1; I.push(g.snapshotFor('a'), 1); I.push(g.snapshotFor('a'), 1.05); const s = I.sample(1.11); assert.ok(Number.isFinite(s.me.x + s.me.y + s.ob.x));
});
