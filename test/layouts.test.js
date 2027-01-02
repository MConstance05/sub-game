import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/sim/constants.js';
import { MAPS, USUAL } from '../src/sim/maps.js';
import { LAYOUTS, RANDOM, cleanLayout, pickLayout } from '../src/sim/layouts.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { waveField } from '../src/sim/waves.js';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { BOTS } from '../src/sim/rules.js';

const terrain = buildTerrain();
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const conn = () => ({ open: true, got: [], send(m) { this.got.push(m); }, close() { this.open = false; }, last(t) { return this.got.filter((m) => m.t === t).at(-1); } });
const NEW = Object.keys(LAYOUTS).filter((k) => k !== 'classic');

// How much of the sea that is at least this deep hangs together, and how much of the battle area it is
function reach(deep) {
  const S = 25, M = Math.floor(WORLD.battleRadius / S), n = 2 * M + 1, open = new Uint8Array(n * n); let all = 0, sea = 0, most = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(i - M, j - M) <= M) { all++; if (terrain.heightAt((i - M) * S, (j - M) * S) <= -deep) { open[j * n + i] = 1; sea++; } }
  for (let q = 0; q < n * n; q++) if (open[q]) {
    const todo = [q]; let k = 0; open[q] = 0;
    while (todo.length) { const p = todo.pop(), x = p % n; k++; for (const [d, ok] of [[1, x < n - 1], [-1, x > 0], [n, true], [-n, true]]) if (ok && open[p + d]) { open[p + d] = 0; todo.push(p + d); } }
    most = Math.max(most, k);
  }
  return { joined: most / sea, share: sea / all };
}

test('a layout is one of the list or random, and random never repeats itself', () => {
  for (const k of Object.keys(LAYOUTS)) assert.equal(cleanLayout(k), k);
  for (const k of ['huge', '__proto__', 'toString', null, 7, {}, undefined]) assert.equal(cleanLayout(k), RANDOM);
  assert.equal(pickLayout('islands', 'islands'), 'islands');
  for (const last of Object.keys(LAYOUTS)) { const got = new Set(); for (let v = 0; v < 1; v += 0.01) got.add(pickLayout(RANDOM, last, () => v)); assert.ok(!got.has(last) && !got.has('ice'), 'the ice is only ever asked for'); assert.equal(got.size, last === 'ice' ? 4 : 3); }
  for (const l of Object.values(LAYOUTS)) assert.deepEqual(Object.keys(l.land), Object.keys(MAPS));
});

for (const layout of NEW) for (const map of Object.keys(MAPS)) {
  test(`${layout}, ${map}: the sea is one, the trenches meet, and Deep SLBMs find depth in enough places`, () => {
    assert.equal(terrain.use(map, layout), true); assert.equal(terrain.use(map, layout), false); assert.equal(terrain.layout, layout);
    assert.ok(terrain.data.every((h) => h >= -440 && h <= 260));
    assert.ok(reach(90).joined > 0.99, 'at 60 m'); assert.ok(reach(300).joined > 0.95, 'in the trenches'); assert.ok(reach(200).share > 0.4, 'deep enough');
    const f = waveField(terrain, 0, WORLD.battleRadius * 0.9); f.step(); assert.ok(f.done && f.data.every(Number.isFinite), 'waves get round the islands');
  });
  test(`${layout}, ${map}: everybody begins apart in deep open water, and a while of play keeps them inside`, () => {
    terrain.use(map, layout);
    for (let k = 1; k < 25; k++) {
      const g = new Game({ players: Array.from({ length: 2 + (k % 3) }, (_, i) => ({ id: `p${i}` })), terrain, random: seeded(k * 991) }), s = [...g.subs.values()];
      for (const a of s) { assert.ok(Math.hypot(a.x, a.z) < WORLD.battleRadius && terrain.heightAt(a.x, a.z) < -150); for (const b of s) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > WORLD.spawnRadius * 0.65, `${Math.hypot(a.x - b.x, a.z - b.z)}`); }
    }
    const targets = BOTS.map(([name, color, distance], i) => ({ id: `e${i}`, name, color, distance }));
    const g = new Game({ players: [{ id: 'a' }], terrain, random: seeded(77), practice: true, targets, ffa: true, traffic: true, war: 2, orbital: true, cargo: 4 });
    for (const a of g.subs.values()) for (const b of g.subs.values()) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 200);
    assert.equal(g.traffic.filter((q) => q.war).length, 2); assert.equal(g.traffic.filter((q) => q.kind === 'whale').length, WORLD.whales);
    for (let i = 0; i < 30 * 40; i++) g.tick(1 / 30);
    for (const s of g.subs.values()) assert.ok(Math.hypot(s.x, s.z) <= WORLD.hardRadius + 1 && Number.isFinite(s.y));
  });
}

test('no needle of rock sticks out of the sea on any map', () => {
  for (const layout of Object.keys(LAYOUTS)) for (const map of Object.keys(MAPS)) {
    terrain.use(map, layout); const { data: h, n } = terrain, seen = new Uint8Array(n * n), round = [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1];
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const q = j * n + i; if (h[q] <= 0) continue;
      assert.ok(h[q] - Math.max(...round.map((d) => h[q + d])) < (h[q] > 40 ? 12 : 6), `${layout} ${map}: a point at ${i}, ${j}`); if (seen[q]) continue;
      const all = [q]; seen[q] = 1; for (let k = 0; k < all.length; k++) for (const d of round) { const o = all[k] + d; if (h[o] > 0 && !seen[o]) { seen[o] = 1; all.push(o); } }
      assert.ok(all.length > 12 || Math.max(...all.map((o) => h[o])) < 8, `${layout} ${map}: a rock of ${all.length} at ${i}, ${j}`); // a low bank off a beach is no needle
    }
  }
});

test('only the host chooses the layout, a random one changes each round, and somebody who comes back gets the same', () => {
  const r = new Room('ABCD', () => {}), a = conn(), b = conn(); r.add(a, 'A'); r.add(b, 'B'); const [p, q] = r.players;
  assert.equal(b.last('lobby').layout, RANDOM);
  r.handle(q, { t: 'layout', layout: 'islands' }); assert.equal(r.layout, RANDOM, 'a guest cannot');
  r.handle(p, { t: 'layout', layout: 'islands' }); assert.equal(b.last('lobby').layout, 'islands'); r.handle(p, { t: 'layout', layout: RANDOM });
  r.handle(q, { t: 'ready', on: true, rev: r.rev }); r.handle(p, { t: 'start' });
  const first = b.last('round').layout; assert.ok(Object.hasOwn(LAYOUTS, first)); assert.equal(b.last('round').map, USUAL);
  r.handle(p, { t: 'layout', layout: 'islands' }); assert.equal(r.layout, RANDOM, 'not during a match');
  const c = conn(); r.disconnected(q, b); r.add(c, 'B', q.token); assert.equal(c.last('round').layout, first);
  r.nextRound(); assert.notEqual(c.last('round').layout, first); assert.equal(c.last('round').layout, a.last('round').layout);
  r.stop(); for (const o of r.players) clearTimeout(o.dropTimer);
});

test('a floor worked out ahead of time is the one the match gets, and takes no time then', () => {
  const ahead = buildTerrain(USUAL), t = buildTerrain(USUAL); ahead.use(USUAL, 'trenches');
  t.keep(USUAL, 'trenches', ahead.floor); assert.ok(t.has(USUAL, 'trenches')); assert.ok(t.use(USUAL, 'trenches')); assert.equal(t.data, ahead.data); assert.equal(t.fine, ahead.fine);
  const own = buildTerrain(USUAL); own.use(USUAL, 'trenches'); assert.deepEqual(own.data, t.data); assert.deepEqual(own.fine, t.fine);
});
