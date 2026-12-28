import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { WORLD } from '../src/sim/constants.js';
import { MAPS, USUAL, cleanMap } from '../src/sim/maps.js';
import { LAYOUTS } from '../src/sim/layouts.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { moveOrbital, sheetsAt, lightRange } from '../src/sim/orbital.js';
import { BOTS } from '../src/sim/rules.js';

const terrain = buildTerrain();
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const conn = () => ({ open: true, got: [], send(m) { this.got.push(m); }, close() { this.open = false; }, last(t) { return this.got.filter((m) => m.t === t).at(-1); } });

test('the usual map stays exactly as it is', () => {
  terrain.use(USUAL);
  const { half, cells, battleRadius, hardRadius, spawnRadius, edge, whales, minutes } = WORLD;
  assert.deepEqual([half, cells, battleRadius, hardRadius, spawnRadius, edge, whales, minutes], [3600, 360, 2600, 2750, 1900, 3150, 4, 10]);
  assert.equal(createHash('sha1').update(new Uint8Array(terrain.data.buffer)).digest('hex'), '5185d89ad59ba63ed0a255cbb4b510f40826aa89');
});

test('another map changes the same terrain object and the sizes with it, and back again', () => {
  const { heightAt } = terrain, h = heightAt(500, 700);
  assert.equal(terrain.use('large'), true); assert.equal(WORLD.battleRadius, 4000); assert.equal(heightAt, terrain.heightAt); assert.notEqual(heightAt(500, 700), h);
  assert.equal(terrain.n, WORLD.cells + 1); assert.equal(terrain.size, 20);
  assert.equal(terrain.use('large'), false, 'nothing to do');
  assert.equal(terrain.use(USUAL), true); assert.equal(WORLD.battleRadius, 2600); assert.equal(heightAt(500, 700), h);
  for (const m of ['huge', '__proto__', 'toString', null, 7, {}]) assert.equal(cleanMap(m), USUAL);
});

test('every map divides into the blocks the sea floor is drawn in, and nothing ends beyond it', () => {
  for (const { world: w } of Object.values(MAPS)) {
    assert.equal(w.cells % 45, 0); assert.equal((w.half * 2) / w.cells, 20);
    assert.ok(w.spawnRadius < w.battleRadius && w.battleRadius < w.hardRadius && w.hardRadius < w.edge && w.edge < w.half - 50);
    for (const k of Object.keys(MAPS.small.world)) assert.ok(Number.isFinite(w[k]) && Number.isFinite(WORLD[k]), k);
    assert.deepEqual(Object.keys(MAPS.large.world).sort(), Object.keys(MAPS.small.world).sort());
  }
});

for (const map of Object.keys(MAPS)) {
  test(`${map}: players begin apart, in deep open water inside the battle area`, () => {
    terrain.use(map);
    for (let k = 1; k < 40; k++) for (const n of [2, 4]) {
      const g = new Game({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}` })), terrain, random: seeded(k * 991) }), s = [...g.subs.values()];
      for (const a of s) { assert.ok(Math.hypot(a.x, a.z) < WORLD.battleRadius); assert.ok(terrain.heightAt(a.x, a.z) < -150); for (const b of s) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > WORLD.spawnRadius * 0.9); }
    }
  });
  test(`${map}: enemies, ships and whales find a place, and a minute of play keeps everyone inside`, () => {
    terrain.use(map);
    for (let k = 1; k < 4; k++) {
      const targets = BOTS.map(([name, color, distance], i) => ({ id: `e${i}`, name, color, distance }));
      const g = new Game({ players: [{ id: 'a' }], terrain, random: seeded(k * 77), practice: true, targets, ffa: k % 2 === 0, traffic: true, war: 2, orbital: true, cargo: 4 });
      for (const s of g.subs.values()) { assert.ok(Math.hypot(s.x, s.z) < WORLD.battleRadius, `${s.id} begins outside`); assert.ok(terrain.heightAt(s.x, s.z) < -150); }
      assert.equal(g.traffic.filter((q) => q.kind === 'whale').length, WORLD.whales); assert.equal(g.traffic.filter((q) => q.war).length, 2); assert.ok(g.traffic.filter((q) => q.kind === 'ship' && !q.war).length >= 3);
      for (let i = 0; i < 30 * 40; i++) g.tick(1 / 30);
      for (const s of g.subs.values()) assert.ok(Math.hypot(s.x, s.z) <= WORLD.hardRadius + 1 && Number.isFinite(s.y));
      for (const q of g.traffic) assert.ok(Math.hypot(q.x, q.z) < WORLD.edge + 100);
    }
  });
  test(`${map}: enemies do not begin on top of each other, and none stays outside the battle area`, () => {
    terrain.use(map);
    for (let k = 1; k < 30; k++) {
      const targets = BOTS.map(([name, color, distance], i) => ({ id: `e${i}`, name, color, distance }));
      const g = new Game({ players: [{ id: 'a' }], terrain, random: seeded(k * 991), practice: true, targets }), s = [...g.subs.values()];
      for (const a of s) for (const b of s) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 200, `${a.id} and ${b.id}`);
    }
    const g = new Game({ players: [{ id: 'a' }], terrain, random: seeded(5), practice: true, targets: [{ id: 'e', name: 'E', color: '#fff', distance: 1100, captain: 'hunter' }] }), e = g.subs.get('e');
    for (let k = 0; k < 16; k++) { // facing out, just past the edge
      const a = (k * Math.PI) / 8, r = WORLD.battleRadius + 20; e.x = Math.sin(a) * r; e.z = -Math.cos(a) * r; e.y = e.orderY = -60; e.hdg = e.course = a; if (terrain.heightAt(e.x, e.z) > -150) continue;
      for (let i = 0; i < 30 * 150 && Math.hypot(e.x, e.z) >= WORLD.battleRadius; i++) g.tick(1 / 30);
      assert.ok(Math.hypot(e.x, e.z) < WORLD.battleRadius, `still outside at ${k}`);
    }
  });
}

test('only the host picks the map, everyone hears of it, and somebody who comes back gets it too', () => {
  const r = new Room('ABCD', () => {}), a = conn(), b = conn(); r.add(a, 'A'); r.add(b, 'B'); const [p, q] = r.players;
  assert.equal(b.last('lobby').map, USUAL);
  r.handle(q, { t: 'map', map: 'large' }); assert.equal(r.map, USUAL, 'a guest cannot');
  r.handle(p, { t: 'map', map: 'large' }); assert.equal(b.last('lobby').map, 'large');
  r.handle(p, { t: 'map', map: 'nonsense' }); assert.equal(r.map, USUAL); r.handle(p, { t: 'map', map: 'large' });
  r.handle(q, { t: 'ready', on: true, rev: r.rev }); r.handle(p, { t: 'start' }); assert.equal(r.phase, 'playing');
  assert.equal(b.last('round').map, 'large'); assert.equal(b.last('round').minutes, 15); assert.equal(r.game.limit, 900); assert.equal(WORLD.battleRadius, 4000);
  r.handle(p, { t: 'map', map: 'small' }); assert.equal(r.map, 'large', 'not during a match');
  const c = conn(); r.disconnected(q, b); r.add(c, 'B', q.token); assert.equal(c.last('round').map, 'large');
  r.stop(); for (const o of r.players) clearTimeout(o.dropTimer);
});

test('a custom match keeps its own length on any map', () => {
  const r = new Room('ABCD', () => {}), a = conn(); r.add(a, 'A'); const [p] = r.players;
  r.handle(p, { t: 'map', map: 'small' }); r.handle(p, { t: 'rules', rules: { bots: ['hunter'], minutes: 12 } }); r.handle(p, { t: 'start' });
  assert.equal(r.game.limit, 720); assert.equal(a.last('round').minutes, 12); assert.equal(a.last('round').map, 'small'); assert.equal(WORLD.battleRadius, 1000); r.stop();
});

test('the orbital ship covers most of every map in a round, and leaves more time between strikes on the smallest', () => {
  assert.deepEqual([MAPS.medium.world.drift, MAPS.medium.world.light, MAPS.medium.world.lull], [1, 1, 1], 'the usual map is as it was');
  for (const map of Object.keys(MAPS)) {
    terrain.use(map); const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: seeded(991), orbital: true }), all = new Set(); let sea = 0, done = 0;
    for (g.time = 0; g.time < WORLD.minutes * 60; g.time += 0.1) {
      for (const s of g.subs.values()) { s.y = -300; s.noise = 0; } moveOrbital(g, 0.1); const o = g.orbital; for (const c of o.seen) all.add(c);
      for (const [a, b, c, d] of sheetsAt(o.pass, g.time)) assert.ok(Math.max(Math.hypot(a - o.x, b - o.z), Math.hypot(c - o.x, d - o.z)) < lightRange());
    }
    for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) if (Math.hypot(x, z) * 200 < WORLD.battleRadius) { sea++; if (all.has(`${x},${z}`)) done++; }
    assert.ok(done / sea > 0.6, `${map}: ${Math.round((100 * done) / sea)}%`);
  }
  assert.ok(MAPS.small.world.lull > 1);
});

for (const map of ['medium', 'large']) for (const layout of Object.keys(LAYOUTS)) test(`${layout}, ${map}: enemies begin far away, and come back far away`, () => {
  terrain.use(map, layout); const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (let k = 1; k < 25; k++) {
    const players = Array.from({ length: 1 + (k % 4) }, (_, i) => ({ id: `p${i}` })), targets = BOTS.slice(0, 1 + (k % 6)).map(([name, color, distance], i) => ({ id: `e${i}`, name, color, distance }));
    const g = new Game({ players, terrain, random: seeded(k * 313), practice: true, targets, traffic: true, war: 1 }), subs = [...g.subs.values()], people = subs.filter((s) => !s.target), bots = subs.filter((s) => s.target);
    for (const p of people) for (const b of bots) assert.ok(gap(p, b) >= WORLD.far, `${b.id} begins ${gap(p, b)} from one of ${people.length}`);
    g.time = 60;
    for (const s of [bots[0], people[0]]) {
      s.alive = false; s.sunkFor = 99; g.respawnSunk(0.03); const now = g.subs.get(s.id); assert.ok(now.alive && g.openWater(now.x, now.z));
      for (const o of g.subs.values()) if (!g.sameSide(o.id, s.id)) assert.ok(gap(o, now) >= WORLD.far * 0.95, `${s.id} comes back ${gap(o, now)} from ${o.id}`);
      for (const q of g.traffic) if (q.kind === 'ship') assert.ok(gap(q, now) > 400);
    }
  }
});
