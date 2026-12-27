import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { planHyper, hyperAt, speedAt, fillHatches, cleanMix } from '../src/sim/hyper.js';
import { hitsLand, placeAt } from '../src/sim/flight.js';
import { cleanLoadout, UNLIMITED } from '../src/sim/rules.js';
import { HYPER, MISSILE, ANTI, THROTTLES, SUB, bearingTo } from '../src/sim/constants.js';

const DT = 1 / 30, flat = { heightAt: () => -400, lineBlocked: () => false };
const seeded = (s = 1) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
function duel({ far = 3000, terrain = flat, seed = 1, hyper = 4, ...more } = {}) {
  const g = new Game({ players: [{ id: 'a', hyper }, { id: 'b', hyper: 0 }], terrain, random: seeded(seed), ...more }), a = g.subs.get('a'), b = g.subs.get('b'); g.time = 1; g.traffic.length = 0;
  Object.assign(a, { x: 0, z: far / 2, y: -15, orderY: -15, hdg: 0, v: 0, thr: 1 }); Object.assign(b, { x: 0, z: -far / 2, y: -45, orderY: -45, hdg: Math.PI / 2, v: 0, thr: 1 });
  return { g, a, b, fire: (x = b.x, z = b.z, more = {}) => g.action('a', { a: 'hyper', x, z, depth: -b.y, lock: 'b', ...more }), run: (s, each) => { for (let i = 0; i < s / DT; i++) { each?.(); g.tick(DT); } } };
}

test('it passes the speed of sound under its booster, never slows down, and comes down steeply on its spot', () => {
  for (const d of [2000, 3500, 5500, 8000]) {
    const f = planHyper(d, 60); let last = hyperAt(f, 0), way = 0, fastest = 0; assert.ok(f.T > 4 && f.T < 11, `${d} m in ${f.T}`); assert.ok(f.speed > 2 * HYPER.sound && f.speed <= HYPER.top);
    for (let t = 0.01; t < f.T; t += 0.01) { const q = hyperAt(f, t), step = Math.hypot(q.s - last.s, q.y - last.y); way += step; assert.ok(q.s >= last.s - 1e-6 && step < f.speed * 0.0105 + 0.2); assert.ok(speedAt(f, t) >= fastest - 1e-9); fastest = speedAt(f, t); last = q; }
    const end = hyperAt(f, f.T); assert.ok(Math.abs(end.s - f.reach) < 0.5 && Math.abs(end.y) < 0.5); assert.ok(Math.abs(way - f.long) < f.speed * 0.02 + 2); assert.ok(f.T < (d / MISSILE.speed) * 0.55);
  }
});
test('it needs 2 km, and flies as far as you like', () => {
  const near = duel({ far: 1950 }); near.fire(); assert.equal(near.g.missiles.length, 0); assert.equal(near.a.hypers, 4);
  const far = duel({ far: 5150 }); far.fire(); assert.equal(far.g.missiles.length, 1); const m = far.g.missiles[0]; assert.ok(Math.abs(m.tz - far.b.z) < 1); far.run(14); assert.ok(far.b.hull < 46, `hull ${far.b.hull}`);
});
test('it never turns: a boat that sits still is hit, one that has turned away is not', () => {
  const still = duel(); still.fire(); const m = still.g.missiles[0], spot = [m.tx, m.tz]; still.run(12); assert.deepEqual([m.tx, m.tz], spot); assert.equal(still.g.missiles.length, 0); assert.ok(still.b.hull < 46 && still.b.alive);
  still.a.missileCd = 0; still.b.flood = 0; still.fire(); still.run(12); assert.equal(still.b.alive, false); // two sink an undamaged boat
  const v = THROTTLES[3].f * SUB.vmax, moving = duel(), { g, b } = moving; Object.assign(b, { v, thr: 3 }); const T = planHyper(3000, 60).T + 1.6;
  moving.fire(b.x + v * T, b.z); moving.run(12); assert.ok(b.hull < 60, `led, ${b.hull}`);
  const away = duel(); Object.assign(away.b, { v, thr: 5 }); away.g.input('b', { thr: 3, rud: 1, dive: -1 }); away.fire(away.b.x + v * T, away.b.z); away.run(12); assert.ok(away.b.hull > 70, `turned, ${away.b.hull}`); assert.ok(g);
});
test('each kind keeps its own hatches for the round, and any mix from none to twelve works', () => {
  const s = (c, h) => fillHatches(c, h).map((q) => q.k ?? '.').join(''); assert.equal(s(8, 4), 'mmmmmmmmhhhh'); assert.equal(s(0, 12), 'h'.repeat(12)); assert.equal(s(2, 1), 'mm.........h'); assert.equal(s(Infinity, 12), 'm' + 'h'.repeat(11));
  assert.deepEqual([cleanMix(-3), cleanMix(99), cleanMix('x'), cleanMix(7)], [0, 12, 4, 7]);
  for (const n of [0, 4, 12]) {
    const { g, a, fire, run } = duel({ hyper: n }); assert.equal(a.hypers, n); assert.equal(a.missiles, 12 - n); assert.equal(g.snapshotFor('a').me.ct, 'm'.repeat(12 - n) + 'h'.repeat(n));
    const from = new Set(); for (let i = 0; i < 14; i++) { a.missileCd = 0; fire(); g.action('a', { a: 'missile', x: 0, z: -1000, depth: 60 }); a.missileCd = 0; g.action('a', { a: 'missile', x: 0, z: -1000, depth: 60 }); }
    for (const m of g.missiles) from.add(m.at.join()); assert.equal(g.missiles.length, 12); assert.equal(from.size, 12); assert.equal(g.missiles.filter((m) => m.hyper).length, n); assert.equal(g.snapshotFor('a').me.ct, 'M'.repeat(12 - n) + 'H'.repeat(n)); run(0.1);
  }
  const off = duel({ off: ['hyper'] }); assert.equal(off.a.hypers, 0); assert.equal(off.a.missiles, 12); off.fire(); assert.equal(off.g.missiles.length, 0);
});
test('a loadout shares the twelve hatches, and one from before there were hypersonics still makes sense', () => {
  const l = (q) => { const { missile, hyper } = cleanLoadout(q); return [missile, hyper]; }; assert.deepEqual(l(), [8, 4]); assert.deepEqual(l({ missile: 12 }), [8, 4]); assert.deepEqual(l({ missile: 5 }), [5, 0]); assert.deepEqual(l({ missile: 9, hyper: 9 }), [9, 3]); assert.deepEqual(l({ missile: 0, hyper: 12 }), [0, 12]); assert.deepEqual(l({ missile: UNLIMITED, hyper: 12 }), [UNLIMITED, 11]);
});
test('a player picks the mix before the match, and cannot change it once it has begun', () => {
  const got = [], r = new Room('TEST', () => {}), c = { open: true, busy: false, send: (m) => got.push(m), close() {} }; r.add(c, 'P'); const p = r.players[0];
  r.handle(p, { t: 'hatches', hyper: 11 }); r.handle(p, { t: 'ready', on: true, rev: r.rev }); r.handle(p, { t: 'start' }); clearInterval(r.timer); const s = r.game.subs.get(p.id); assert.equal(s.hypers, 11); assert.equal(s.missiles, 1);
  r.handle(p, { t: 'hatches', hyper: 2 }); assert.equal(p.hyper, 11);
});
test('it can be shot down, but seldom, and a boat on automatic tries it once', () => {
  let down = 0; const all = 300;
  for (let i = 0; i < all; i++) { const { g, b, fire, run } = duel({ seed: i + 1, far: 2600 }); Object.assign(b, { y: -20, orderY: -20 }); fire(); const n = b.antis, m = g.missiles[0]; m.lock = 'b'; let shots = 0; run(9, () => { const was = b.antis; g.fireAnti(b, true); shots += was - b.antis; }); assert.ok(shots <= 1 && n === ANTI.count); if (b.hull === 100) down++; }
  assert.ok(down / all > 0.04 && down / all < 0.17, `${down} of ${all}`);
});
test('an island in its way stops it, however fast it is', () => {
  const wall = { heightAt: (x, z) => (Math.abs(z + 1380) < 4 ? 160 : -400), lineBlocked: () => false }, f = planHyper(3000, 60); assert.ok(hitsLand(wall, f, 0, 1500, 0, -1500));
  const { g, b, fire, run } = duel({ terrain: wall }); let where = null; const emit = g.emit.bind(g); g.emit = (e, to) => { if (e.e === 'boom') where = e; emit(e, to); }; fire(); run(12); assert.ok(where && Math.abs(where.z + 1380) < 60, JSON.stringify(where)); assert.equal(b.hull, 100);
});
test('the snapshot tells how fast it is, and stays small', () => {
  const { g, fire, run } = duel(); fire(); let best = 0, crossed = 0, last = 0; run(9, () => { const m = g.snapshotFor('b').ml[0]; if (!m) return; assert.equal(m.hy, 1); if (last < 343 && m.v >= 343) crossed++; best = Math.max(best, m.v); last = m.v; assert.ok(JSON.stringify(m).length < 230); }); assert.equal(crossed, 1); assert.ok(best > 800);
});

test('a computer captain turns and dives when one is on its way, after a moment, and only then', () => {
  const run = (wait) => {
    const g = new Game({ players: [{ id: 'a' }], practice: true, terrain: { heightAt: () => -400, lineBlocked: () => false }, random: () => 0.4 }), a = g.subs.get('a'), b = [...g.subs.values()].find((q) => q.target); g.time = 1;
    for (const o of g.subs.values()) if (o !== a && o !== b) o.alive = false;
    Object.assign(a, { x: 0, z: 1600, y: -15, orderY: -15, v: 0, thr: 1 }); Object.assign(b, { x: 0, z: -1600, y: -60, orderY: -60, antis: 0 });
    g.action('a', { a: 'hyper', x: 0, z: -1600, depth: 60 }); assert.ok(g.threat(b, g.missiles[0]) > 4, 'it counts from the launch');
    for (let t = 0; t < wait; t += 1 / 30) g.tick(1 / 30);
    return b;
  };
  assert.ok(run(0.5).duck.wait > 0); const b = run(4); assert.equal(Math.abs(b.rudCmd), 1); assert.ok(b.orderY < b.y - 50);
});
test('it hits hard down to 50 m, half as hard at 80 m, and does nothing from 120 m down', () => {
  const hurt = (y) => { const q = duel(); q.b.y = q.b.orderY = -y; q.b.antis = 0; q.fire(); let left = 100; q.run(12, () => { left = Math.min(left, q.b.hull); q.b.flood = 0; }); return 100 - Math.min(left, q.b.hull); };
  const [a, b, c, d, e] = [30, 50, 80, 105, 130].map(hurt);
  assert.ok(a > 54 && b > 54, `${a} ${b}`); assert.ok(c > 24 && c < 34, `${c}`); assert.ok(d > 5 && d < 15, `${d}`); assert.equal(e, 0);
});
