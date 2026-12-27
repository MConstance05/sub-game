import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { LOADS, NUKETORP, SUB, TIDE, TORPEDO, nukeTorpDamage, surfacesAfter, tideAt } from '../src/sim/constants.js';

const DT = 1 / 30, NUKE = LOADS.indexOf('nuketorp'), N = NUKETORP;
const flat = { heightAt: () => -420, lineBlocked: () => false };
const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function duel({ distance = 1000, terrain = flat, random = seeded(), ...more } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random, ...more }), a = g.subs.get('a'), b = g.subs.get('b'); g.time = 0;
  Object.assign(a, { x: 0, z: 0, y: -100, orderY: -100, hdg: 0, v: 0, thr: 1, load: NUKE }); Object.assign(b, { x: 0, z: -distance, y: -100, orderY: -100, hdg: Math.PI / 2, v: 0, thr: 1 });
  const seen = []; return { g, a, b, seen, run(s, each) { for (let i = 0; i < s / DT; i++) { each?.(); g.tick(DT); for (const { ev, to } of g.takeEvents()) seen.push({ ...ev, to }); } }, fire(how = {}) { g.action('a', { a: 'torpedo', hdg: 0, depth: 100, ...how }); return g.torpedoes.at(-1); }, boom: () => seen.find((e) => e.e === 'boom' && e.k === 'deep') };
}

test('it is half as fast as a torpedo, two are aboard, and one hit sinks an undamaged boat', () => {
  const t = duel({ distance: 900 }); assert.equal(t.a.nukes, 2); const q = t.fire({ lock: 'b' }); assert.equal(t.a.nukes, 1);
  let top = 0; t.run(60, () => { if (!q.dead && q.age > 5) top = Math.max(top, q.v); });
  assert.ok(top <= N.speed + 0.01 && top <= TORPEDO.speed / 2, `${top}`); assert.equal(t.b.alive, false); assert.equal(t.a.hull, SUB.hull);
  const e = t.boom(); assert.equal(e.s, N.size); assert.ok(e.n > 0); assert.equal(t.seen.find((q) => q.e === 'sunk').k, 'nuketorp');
  assert.deepEqual(t.g.snapshotFor('a').nb.map((q) => [q.d, q.s]), [[1, N.size]]);
});
test('its blast is far bigger than that of a torpedo and smaller than that of a deep SLBM, and fades out', () => {
  assert.ok(nukeTorpDamage(N.core) > SUB.hull); assert.ok(nukeTorpDamage(200) > TORPEDO.damage && nukeTorpDamage(200) < 80); assert.equal(nukeTorpDamage(N.radius), 0);
  for (let d = 0; d < 400; d += 10) assert.ok(nukeTorpDamage(d) >= nukeTorpDamage(d + 10));
  for (const [far, least, most] of [[80, 0, 0], [180, 1, 60], [340, 100, 100]]) { const u = duel({ distance: far }); u.g.torpedoBlast({ x: 0, y: -100, z: 0, owner: null }); assert.ok(u.b.hull >= least && u.b.hull <= most, `${far}: ${u.b.hull}`); }
  const shade = duel({ distance: 150, terrain: { ...flat, lineBlocked: () => true } }); shade.g.torpedoBlast({ x: 0, y: -100, z: 0, owner: null }); assert.ok(shade.b.hull > 60);
});
test('before it has run far enough its warhead sleeps', () => {
  const t = duel({ distance: 200 }); t.fire({ lock: 'b' }); t.run(20); assert.equal(t.boom(), undefined); assert.ok(t.b.hull > 100 - N.dud - 4 && t.b.hull < 100); assert.ok(t.seen.some((e) => e.e === 'boom' && e.k === 'torpedo'));
});
test('it goes off as it passes a boat it does not hit, and at the end of its run', () => {
  const t = duel({ distance: 900 }); t.b.y = t.b.orderY = -135; const q = t.fire({ depth: 100 }); q.depthY = -100; q.fooledBy.add('x'); t.run(60, () => { q.target = null; q.rest = 9; }); assert.ok(t.boom()); assert.equal(t.b.alive, false);
  const u = duel({ distance: 5000 }); u.fire(); u.run(N.life - 1); assert.equal(u.boom(), undefined); u.run(4); assert.ok(u.boom()); assert.ok(Math.abs(u.boom().z) > 2300);
});
test('it hurts the one who fired it too, but nobody else on that side', () => {
  const t = duel(); t.g.torpedoBlast({ x: 0, y: -100, z: -60, owner: 'a' }); assert.equal(t.a.alive, false);
  const p = new Game({ players: [{ id: 'a' }, { id: 'c' }], terrain: flat, random: seeded(), practice: true }), [a, c] = ['a', 'c'].map((k) => p.subs.get(k)); p.time = 1; Object.assign(a, { x: 0, z: 0, y: -100 }); Object.assign(c, { x: 20, z: 40, y: -100 });
  p.torpedoBlast({ x: 0, y: -100, z: 100, owner: 'a' }); assert.ok(a.hull < 60); assert.equal(c.hull, 100);
});
test('a boat at full speed gets away from it, and one that hardly moves does not', () => {
  const away = duel({ distance: 700 }); away.a.z = 2000; away.b.z = 1300; Object.assign(away.b, { hdg: 0, thr: 5, v: SUB.vmax }); away.fire({ lock: 'b' }); away.run(110, () => away.g.input('b', { thr: 5 })); assert.equal(away.b.hull, 100);
  const slow = duel({ distance: 700 }); Object.assign(slow.b, { hdg: 0, thr: 2, v: 8 }); slow.fire({ lock: 'b' }); slow.run(60, () => slow.g.input('b', { thr: 2 })); assert.equal(slow.b.alive, false);
});
test('it turns and homes less well than a torpedo', () => {
  assert.ok(N.turnRate < TORPEDO.turnRate / 2 && N.homingTurnRate < TORPEDO.homingTurnRate / 2 && N.seekerRange < TORPEDO.seekerRange && N.seekerCone < TORPEDO.seekerCone);
  const t = duel({ distance: 900 }); t.b.x = 420; const q = t.fire(); let locked = false; t.run(50, () => { locked ||= !!q.target; }); assert.equal(locked, false, 'too far to the side'); 
});
test('everyone far around hears it leave and is shown it coming, and a decoy makes it go off there', () => {
  const t = duel({ distance: 2600 }); const q = t.fire(); t.run(1.5); const e = t.seen.find((e) => e.e === 'launch'); assert.equal(e.nk, 1); assert.ok(e.to.has('b')); t.run(1); assert.equal(t.g.snapshotFor('b').tp[0].nk, 1); t.run(20); assert.equal(t.g.snapshotFor('b').tp[0].nk, 2); assert.ok(!q.dead);
  const d = duel({ distance: 1000, random: () => 0.01 }); const w = d.fire({ lock: 'b' }); d.run(27); d.g.action('b', { a: 'decoy' }); d.run(50, () => { d.g.input('b', { thr: 4, rud: 1 }); }); assert.ok(d.seen.some((e) => e.e === 'fooled')); assert.ok(d.boom()); assert.ok(w.dead);
});
test('a blast close to it wrecks it without setting it off', () => {
  const t = duel({ distance: 1500 }), q = t.fire(); t.run(25); assert.ok(q.run > N.enableRun); t.g.boom({ x: q.x + 30, y: q.y, z: q.z }, 'rocket'); assert.ok(q.dead); t.run(1); assert.equal(t.boom(), undefined); assert.ok(t.seen.some((e) => e.e === 'guarded' && e.how === 'blast'));
});
test('its wave sets out when the column breaks out at the surface, and never before', () => {
  assert.equal(tideAt(10, -1, N.wave), 0); assert.ok(Math.abs(surfacesAfter(-100, -420, 0.5) - surfacesAfter(-200, -840) * Math.SQRT1_2) < 1e-9);
  const t = duel({ distance: 5000 }); Object.assign(t.a, { y: -4, orderY: -4, z: 250 }); t.g.torpedoBlast({ x: 0, y: -100, z: 0, owner: null }); const after = surfacesAfter(-100, -420, N.size); t.a.hull = 100; let moved = null; const x = t.a.z;
  t.run(after + 0.5, () => { if (moved === null && Math.abs(t.a.z - x) > 0.05) moved = t.g.time; }); assert.equal(moved, null); t.run(8); assert.ok(t.a.z > x + 2, `${t.a.z}`); assert.ok(TIDE.high * N.wave < 12);
});
test('ships close to it go down, and further off they are damaged', () => {
  const ship = (id, x) => ({ id, kind: 'ship', x, y: 0, z: 0, hdg: 0, v: 0, pitch: 0, roll: 0, hull: 100, leaks: [0, 0, 0, 0, 0, 0], holds: [0, 0, 0, 0, 0, 0], hits: [], lean: 0, fire: 0, cut: null, noise: 0, known: new Map(), shown: new Map() });
  const t = duel({ distance: 3000 }), all = [ship(1, 40), ship(2, 200), ship(3, 400)]; t.g.traffic = all; t.g.torpedoBlast({ x: 0, y: -30, z: 0, owner: 'b' }); assert.equal(all[0].hull, 0); assert.ok(all[1].hull > 20 && all[1].hull < 70, `${all[1].hull}`); assert.equal(all[2].hull, 100);
});
test('where weapons refill it comes back, and a match can go without it or with other numbers', () => {
  const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(), practice: true, targets: [] }), a = g.subs.get('a'); g.time = 1; a.load = NUKE; for (let i = 0; i < 2; i++) { a.tubes.fill(0); g.action('a', { a: 'torpedo', hdg: 0, depth: 60 }); } assert.equal(a.nukes, 0); assert.equal(a.load, 0); for (let i = 0; i < (N.restock + 1) / DT; i++) { a.hull = 100; g.tick(DT); } assert.equal(a.nukes, 2);
  const off = duel({ off: ['nuketorp'] }); assert.equal(off.fire(), undefined); const five = duel({ loadout: { nuketorp: 5, torpedo: 3 } }); assert.equal(five.a.racks[NUKE], 5);
});
