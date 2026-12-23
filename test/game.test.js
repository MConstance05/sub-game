import test from 'node:test';
import assert from 'node:assert/strict';
import { planFlight, flightAt, sinkAt, hitsLand } from '../src/sim/flight.js';
import { PODS, podAt } from '../src/sim/pods.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { ROUND, SUB, TORPEDO, SYSTEMS, PRACTICE, bearingTo } from '../src/sim/constants.js';

const real = buildTerrain();
const flat = { heightAt: () => -400, lineBlocked: () => false };
const seeded = (s = 1) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const DT = 1 / 30;
const run = (g, seconds, each) => { for (let i = 0; i < seconds * 30; i++) { each?.(i); g.tick(DT); } };

function duel({ terrain = flat, distance = 1000, random = seeded() } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random });
  g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -60, hdg: 0, v: 0, thr: 1 });
  Object.assign(b, { x: 0, z: -distance, y: -60, hdg: Math.PI / 2, v: 0, thr: 1 });
  return { g, a, b };
}

test('every spawn angle is in open water', () => {
  for (let i = 0; i < 60; i++) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], terrain: real, random: () => i / 60 });
    for (const s of g.subs.values()) assert.ok(!g.touches(s.x, s.y, s.z, s.hdg, 0), `angle ${i}`);
  }
});

test('nothing moves or fires during the countdown', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded() });
  const x = g.subs.get('a').x;
  g.action('a', { a: 'torpedo', hdg: 0 });
  run(g, ROUND.countdown - 1);
  assert.equal(g.subs.get('a').x, x);
  assert.equal(g.torpedoes.length, 0);
});

test('a sub reaches flank speed, changes depth and stops at the surface', () => {
  const { g, a } = duel();
  g.input('a', { thr: 5, dive: -1 });
  run(g, 8);
  g.input('a', { dive: 0 });
  run(g, 30);
  assert.ok(Math.abs(a.v - SUB.vmax) < 0.1);
  assert.ok(a.y < -110);
  g.input('a', { dive: 1 });
  run(g, 60);
  assert.ok(Math.abs(a.y + SUB.surfaceDepth) < 0.6, `y ${a.y}`);
});

test('a torpedo hits a sub it was aimed at, and two or three hits sink it', () => {
  const { g, a, b } = duel({ distance: 900 });
  let shots = 0;
  for (; b.alive && shots < 6; shots++) {
    a.tubes[0] = 0;
    g.action('a', { a: 'torpedo', hdg: bearingTo(a.x, a.z, b.x, b.z), depth: 60 });
    run(g, 25);
    if (shots === 0) {
      assert.ok(b.hull < 100 - TORPEDO.damage + 5);
      assert.ok(SYSTEMS.some((k) => b.sys[k] > 0));
    }
  }
  assert.ok(!b.alive);
  assert.ok(shots >= 2 && shots <= 3, `${shots} hits`);
  assert.deepEqual(g.over, { winner: 'a', reason: 'last' });
});

test('decoys pull most torpedoes away', () => {
  let fooled = 0;
  for (let i = 0; i < 40; i++) {
    const { g, a, b } = duel({ distance: 900, random: seeded(i * 7919 + 3) });
    b.thr = 5; b.v = 20;
    g.action('a', { a: 'torpedo', hdg: 0.2, depth: 60 });
    run(g, 32, (n) => { if (n === 300) g.action('b', { a: 'decoy' }); });
    if (b.hull === 100) fooled++;
  }
  assert.ok(fooled > 18 && fooled < 40, `${fooled}/40`);
});

test('decoy pods leave from the stern, stay in the water and never jump', () => {
  const { g, b } = duel();
  g.action('b', { a: 'decoy' });
  const d = g.decoys[0];
  for (let k = 0; k < PODS; k++) {
    let last = podAt(d, k, 0, g.terrain);
    assert.ok(Math.hypot(last.x - d.x, last.z - d.z) < 1);
    for (let t = 0.05; t < 22; t += 0.05) {
      const p = podAt(d, k, t, g.terrain);
      assert.ok(p.y <= -3 && p.y >= g.terrain.heightAt(p.x, p.z));
      assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 3.5);
      last = p;
    }
    const behind = -(Math.sin(b.hdg) * (last.x - d.x) - Math.cos(b.hdg) * (last.z - d.z));
    assert.ok(behind > -90, `pod ${k} ends ${behind} behind`);
  }
});

test('damage control stops flooding and restores systems, then has to recharge', () => {
  const { g, b } = duel();
  g.strike(b, 37, 'a', 'torpedo', 1);
  g.action('b', { a: 'repair' });
  run(g, 5);
  assert.equal(b.flood, 0);
  assert.ok(SYSTEMS.every((k) => b.sys[k] === 0));
  g.strike(b, 5, 'a', 'torpedo', 1);
  g.action('b', { a: 'repair' });
  assert.equal(b.dcT, 0);
});

test('missiles only launch near the surface, expose the shooter and land on the target', () => {
  const { g, a, b } = duel({ distance: 1500 });
  g.action('a', { a: 'missile', x: b.x, z: b.z, depth: 60 });
  assert.equal(g.missiles.length, 0);
  a.y = a.orderY = -20;
  g.action('a', { a: 'missile', x: b.x, z: b.z, depth: 60 });
  assert.equal(g.missiles.length, 1);
  run(g, 1);
  assert.equal(g.snapshotFor('b').c[0].l, 2);
  run(g, 14);
  assert.ok(b.hull < 70, `hull ${b.hull}`);
});

test('missiles climb, skim the sea and dive at the end', () => {
  const f = planFlight(0, 0, 3000, 0);
  let top = 0, low = Infinity, last = flightAt(f, 0);
  for (let t = 1 / 30; t < f.T; t += 1 / 30) {
    const p = flightAt(f, t);
    assert.ok(p.s >= last.s && p.s - last.s < 14);
    if (t < f.burnout) top = Math.max(top, p.y); else if (p.s < f.popAt) low = Math.min(low, p.y);
    last = p;
  }
  assert.ok(top > 100 && low < 25 && last.y < 25);
  assert.equal(hitsLand(flat, f, 0, 0, 3000, 0), null);
});

test('missiles enter the water along their dive and curve down onto the target', () => {
  for (const d of [400, 900, 2000, 3600]) for (const depth of [2, 20, 60, 150, 400]) {
    const f = planFlight(0, 0, d, 0, depth), a = flightAt(f, f.T - 0.02), b = flightAt(f, f.T), name = `${d} m, ${depth} m deep`;
    assert.ok(Math.abs(Math.atan2(b.y - a.y, b.s - a.s) - sinkAt(f, 0).pitch) < 0.06, `${name}: the angle jumps at the surface`);
    let last = sinkAt(f, 0);
    assert.ok(Math.abs(last.s - b.s) < 0.01 && Math.abs(b.y) < 0.01, name);
    for (let t = 0; t < f.sinkTime; t += 1 / 30) { const p = sinkAt(f, t); assert.ok((depth < 20 || Math.abs(p.pitch - last.pitch) < 0.2) && p.y <= last.y, name); last = p; }
    last = sinkAt(f, f.sinkTime);
    assert.ok(Math.abs(last.s - d) < 0.01 && Math.abs(last.y + depth) < 0.01, name);
  }
});

test('missiles explode where they meet land instead of passing over it', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { ...flat, heightAt: (x, z) => (Math.abs(z + 900) < 200 ? 60 : -400) }, random: seeded() });
  g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -20, orderY: -20, hdg: 0, v: 0, thr: 1 }); Object.assign(b, { x: 0, z: -2000, y: -60, orderY: -60, hdg: 0, v: 0, thr: 1 });
  g.action('a', { a: 'missile', x: 0, z: -2000, depth: 60 });
  run(g, 20);
  const boom = g.takeEvents().map((q) => q.ev).filter((e) => e.e === 'boom');
  assert.equal(boom.length, 1);
  assert.equal(boom[0].k, 'land');
  assert.ok(boom[0].z < -650 && boom[0].z > -760 && boom[0].y > 0, JSON.stringify(boom[0]));
  assert.equal(b.hull, 100);
});

test('a missile that is about to sink its target gives its shooter the kill cam', () => {
  for (const hull of [100, 30]) {
    const { g, a, b } = duel({ distance: 1500 });
    a.y = a.orderY = -20; b.hull = hull; b.v = 0;
    g.action('a', { a: 'missile', x: b.x, z: b.z, depth: 60 });
    let shown = 0, told = 0;
    run(g, 16, () => { if (g.snapshotFor('a').ml.some((m) => m.ks === 'b')) shown++; if (g.snapshotFor('b').ml.some((m) => m.ks)) told++; });
    assert.equal(told, 0);
    assert.equal(shown > 30, hull === 30, `hull ${hull}: ${shown}`);
    assert.equal(b.alive, hull !== 30);
  }
});

test('only the shooter gets the kill cam, and only for a certain kill', () => {
  for (const [hull, decoyed] of [[100, false], [30, false], [30, true]]) {
    const { g, b } = duel({ distance: 900 });
    b.hull = hull; b.v = 0; b.thr = 1;
    g.action('a', { a: 'torpedo', hdg: 0, depth: 60, lock: 'b' });
    let shown = 0, told = 0;
    run(g, 30, (n) => {
      if (decoyed && g.torpedoes[0]) g.torpedoes[0].decoy = { id: 9, x: 400, y: -60, z: -400, h: 0, v: 0, age: 1, life: 9, spent: false };
      if (g.snapshotFor('a').tp.some((t) => t.ks === 'b')) shown++;
      if (g.snapshotFor('b').tp.some((t) => t.ks)) told++;
    });
    assert.equal(told, 0);
    assert.equal(shown > 0, hull === 30 && !decoyed, `hull ${hull} decoyed ${decoyed}: ${shown}`);
    if (hull === 30 && !decoyed) assert.ok(!b.alive);
  }
});

test('hits leave marks where they landed, and depth deaths are reported as crushed', () => {
  const { g, a, b } = duel({ distance: 900 });
  g.action('a', { a: 'torpedo', hdg: 0, depth: 60, lock: 'b' });
  run(g, 25);
  assert.equal(b.scars.length, 1);
  assert.ok(b.scars[0][1] > 0, 'hit from the south lands on the starboard side of a sub heading east');
  a.y = a.orderY = -360; a.hull = 0.5;
  g.takeEvents();
  run(g, 2);
  const sunk = g.takeEvents().map((q) => q.ev).find((e) => e.e === 'sunk');
  assert.equal(sunk?.crushed, 1);
});

test('a torpedo prefers the target its captain locked', () => {
  for (const lock of ['b', 'c']) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], terrain: flat, random: seeded() });
    g.time = 0;
    [['a', 0, 0], ['b', -90, -800], ['c', 90, -780]].forEach(([id, x, z]) => Object.assign(g.subs.get(id), { x, z, y: -60, hdg: 0, v: 0, thr: 1 }));
    g.action('a', { a: 'torpedo', hdg: 0, depth: 60, lock });
    run(g, 25);
    assert.ok(g.subs.get(lock).hull < 100, lock);
    assert.equal(g.subs.get(lock === 'b' ? 'c' : 'b').hull, 100);
  }
});

test('a hidden enemy is never sent to the client', () => {
  const { g, b } = duel({ distance: 2400 });
  b.y = b.orderY = -200;
  run(g, 3);
  const snap = g.snapshotFor('a');
  assert.equal(snap.c.length, 0);
  assert.ok(!JSON.stringify(snap).includes('"b"'));
});

test('speed gives you away, and an unidentified contact carries no name', () => {
  const { g, b } = duel({ distance: 1700 });
  run(g, 1);
  assert.equal(g.snapshotFor('a').c.length, 0);
  b.thr = 5; b.v = SUB.vmax; b.hdg = 0;
  run(g, 1);
  const [c] = g.snapshotFor('a').c;
  assert.equal(c.l, 1);
  assert.notEqual(c.k, 'b');
});

test('an active ping finds the enemy and gives the pinger away', () => {
  const { g } = duel({ distance: 2300 });
  g.action('a', { a: 'ping' });
  run(g, 2);
  assert.equal(g.snapshotFor('b').c[0]?.l, 2);
  run(g, 2);
  assert.equal(g.snapshotFor('a').c[0]?.l, 2);
});

test('periscope depth earns a rough satellite report, then has to recharge', () => {
  const { g, a, b } = duel({ distance: 2400 });
  b.y = b.orderY = -200;
  a.y = a.orderY = -16;
  run(g, 7);
  assert.equal(g.snapshotFor('a').c.length, 0);
  run(g, 2);
  const [c] = g.snapshotFor('a').c;
  assert.equal(c.sat, 1);
  assert.notEqual(c.k, 'b');
  assert.notEqual(c.y, b.y);
  assert.ok(Math.hypot(c.x - b.x, c.z - b.z) <= c.err);
  run(g, 25);
  assert.equal(g.snapshotFor('a').c.length, 0, 'fades, and no second report yet');
});

test('a raised mast can be spotted nearby but not from far away', () => {
  for (const [distance, depth, seen] of [[1100, 16, true], [1100, 40, false], [1500, 16, false]]) {
    const { g, b } = duel({ distance });
    b.y = b.orderY = -depth;
    run(g, 1);
    assert.equal(g.snapshotFor('a').c[0]?.l === 2, seen, `${distance} m away, ${depth} m deep`);
  }
});

test('going too deep crushes the hull', () => {
  const { g, a } = duel({ terrain: { ...flat, heightAt: () => -440 } });
  a.y = a.orderY = -400;
  run(g, 10);
  assert.ok(a.hull < 60);
});

test('a round always ends, by sweep and then by time', () => {
  const { g } = duel({ distance: 2400 });
  g.time = ROUND.sweepStart - 1;
  run(g, 2);
  assert.equal(g.snapshotFor('a').c[0]?.l, 2);
  g.subs.get('b').hull = 50;
  g.time = ROUND.limit;
  run(g, 0.1);
  assert.deepEqual(g.over, { winner: 'a', reason: 'time' });
});

test('random play on the real map never breaks the simulation', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const rnd = seeded(seed * 99);
    const ids = ['a', 'b', 'c', 'd'];
    const g = new Game({ players: ids.map((id) => ({ id })), terrain: real, random: rnd });
    const acts = ['torpedo', 'missile', 'decoy', 'ping', 'repair', 'blow'];
    run(g, ROUND.limit + 10, (n) => {
      if (n % 20) return;
      for (const id of ids) {
        g.input(id, { thr: Math.floor(rnd() * 6), rud: rnd() * 2 - 1, dive: Math.round(rnd() * 2 - 1) });
        g.action(id, { a: acts[Math.floor(rnd() * 6)], hdg: rnd() * 6, x: rnd() * 4000 - 2000, z: rnd() * 4000 - 2000, depth: rnd() * 200 });
      }
      g.takeEvents();
      for (const id of ids) {
        const s = g.subs.get(id);
        for (const k of ['x', 'y', 'z', 'hdg', 'v', 'hull', 'pitch']) assert.ok(Number.isFinite(s[k]), k);
        if (s.alive) assert.ok(real.heightAt(s.x, s.z) < s.y + 1, 'inside the terrain');
        assert.ok(JSON.stringify(g.snapshotFor(id)).length < 12000, 'too big for one data channel message');
      }
    });
    assert.ok(g.over, 'round ended');
  }
});

test('practice targets move, stay off the rocks, never fire and come back', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const g = new Game({ players: [{ id: 'a' }], terrain: real, random: seeded(seed * 77), practice: true });
    g.time = 0;
    g.input('a', { thr: 1 });
    const start = new Map([...g.subs].map(([id, s]) => [id, { x: s.x, z: s.z }]));
    for (const t of PRACTICE.targets) { const s = g.subs.get(t.id); assert.ok(!g.touches(s.x, s.y, s.z, s.hdg, 0), t.id); }
    run(g, 150);
    assert.equal(g.torpedoes.length + g.missiles.length, 0);
    for (const t of PRACTICE.targets) {
      const s = g.subs.get(t.id), from = start.get(t.id);
      assert.equal(s.hull, 100, `${t.id} ran aground with seed ${seed}`);
      if (t.thr > 1) assert.ok(Math.hypot(s.x - from.x, s.z - from.z) > 100, t.id);
    }
    assert.equal(g.snapshotFor('a').c.find((c) => c.k === 'target-still')?.l, 2, 'the still target is marked');
  }
  const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(), practice: true });
  g.time = 0;
  const a = g.subs.get('a'), before = a.reserve;
  g.action('a', { a: 'torpedo', hdg: 0 });
  assert.equal(a.reserve, before);
  g.strike(g.subs.get('target-still'), 200, 'a', 'torpedo', 1);
  g.scuttle('a');
  run(g, PRACTICE.respawn + 1);
  assert.ok(g.subs.get('target-still').alive && g.subs.get('a').alive);
  assert.equal(g.over, null);
});

test('a room runs a match, keeps a seat for a dropped player and refuses a fifth', () => {
  const conn = () => ({ open: true, busy: false, got: [], send(m) { this.got.push(m); }, close() { this.open = false; } });
  const room = new Room('TEST', () => {});
  const cs = [conn(), conn(), conn(), conn(), conn()];
  for (const c of cs.slice(0, 4)) assert.equal(room.add(c, 'P'), null);
  assert.match(room.add(cs[4], 'P'), /full/);
  room.handle(cs[1].player, { t: 'start' });
  assert.equal(room.phase, 'lobby', 'only the host can start');
  room.handle(cs[0].player, { t: 'start' });
  assert.equal(room.phase, 'playing');
  const { player } = cs[1];
  room.disconnected(player, cs[1]);
  const back = conn();
  assert.equal(room.add(back, 'P', player.token), null);
  assert.equal(back.player, player);
  assert.ok(back.got.some((m) => m.t === 'round'));
  for (const c of [cs[0], back, cs[2], cs[3]]) if (c.player) room.remove(c.player);
  assert.equal(room.timer, null);
});

test('locked torpedoes start homing after 100 m and hit from 250 m in any direction', () => {
  for (const depth of [60, 160]) for (const off of [0, 0.8, 1.6, 2.4, 3.1]) {
    const { g, a, b } = duel({ distance: 900 });
    Object.assign(a, { x: 0, z: 0, y: -depth, orderY: -depth, hdg: 0, v: 4 }); Object.assign(b, { x: Math.sin(off) * 250, z: -Math.cos(off) * 250, y: -60, orderY: -60, hdg: 1, v: 0, thr: 1 });
    g.action('a', { a: 'torpedo', hdg: off, depth: 60, lock: 'b' });
    run(g, 60);
    assert.ok(b.hull < 100, `depth ${depth}, bearing ${off}`);
  }
});

test('where a hit lands decides which systems it breaks', () => {
  for (const [z, can] of [[-35, ['sonar', 'tubes']], [30, ['engine', 'rudder']], [0, ['engine', 'sonar', 'tubes', 'rudder']]]) {
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const { g, b } = duel({ distance: 900 });
      g.random = Math.random;
      b.hull = 1000;
      g.strike(b, 10, 'a', 'torpedo', 1, { x: b.x - Math.sin(b.hdg) * z, y: b.y + 3, z: b.z + Math.cos(b.hdg) * z });
      Object.entries(b.sys).forEach(([k, t]) => { if (t > 0) seen.add(k); });
    }
    assert.deepEqual([...seen].sort(), [...can].sort(), `hit at ${z}`);
  }
});
