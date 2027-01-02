import { HOLD, DECOYS } from '../src/sim/ports.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { planFlight, planCruise, flightAt, sinkAt, hitsLand } from '../src/sim/flight.js';
import { PODS, podAt } from '../src/sim/pods.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { whole } from '../src/sim/shipwreck.js';
import { Game } from '../src/sim/game.js';
import { MAPS } from '../src/sim/maps.js';
import { Room } from '../src/sim/room.js';
import { Interpolator } from '../src/net/interp.js';
import { Filler } from '../src/net/slim.js';
import { WORLD, ROUND, sweepsOf, SUB, crushDepthOf, TORPEDO, needleTime, SYSTEMS, PRACTICE, MISSILE, ANTI, SCAN, LISTEN, ARRAY, THROTTLES, TOMAHAWK, LOADS, MINE, bearingTo, wrapAngle, DECOY, DAMAGE_CONTROL } from '../src/sim/constants.js';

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
      assert.ok(b.dcCd > 0 || SYSTEMS.some((k) => b.sys[k] > 0));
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

test('each decoy pod leaves through a tube of its own side, also at full speed in a turn, and clears the hull', () => {
  const { g, b } = duel(); Object.assign(b, { thr: 4, y: -120, orderY: -120 }); run(g, 10, () => { b.rudCmd = 1; }); g.action('b', { a: 'decoy' }); const d = g.decoys[0], used = new Set(); assert.equal(b.ports.size, DECOYS.length);
  run(g, 4, () => { for (let k = 0; k < PODS; k++) {
    const p = podAt(d, k, d.age, flat, {}), dx = p.x - b.x, dz = p.z - b.z, x = dx * Math.cos(b.hdg) + dz * Math.sin(b.hdg), z = -(dx * Math.sin(b.hdg) - dz * Math.cos(b.hdg)), off = Math.hypot(x, p.y - b.y);
    if (p.t > 0.05 && p.t < 0.12) { const [mx, , mz] = DECOYS[k % DECOYS.length]; assert.equal(Math.sign(x), Math.sign(mx)); assert.ok(Math.abs(z - mz) < 1.5, `${k} ${z} ${mz}`); used.add(k % DECOYS.length); }
    if (p.t > 0.4 && Math.abs(z) < 55) assert.ok(off > 6, `${k} ${off}`);
  } }); assert.equal(used.size, DECOYS.length);
});

test('decoy pods leave from the stern, stay in the water and never jump', () => {
  const { g, b } = duel();
  g.action('b', { a: 'decoy' });
  const d = g.decoys[0];
  for (let k = 0; k < PODS; k++) {
    let last = podAt(d, k, 0, g.terrain);
    assert.ok(Math.hypot(last.x - d.x, last.z - d.z) < 5);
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

test('damage control starts by itself, stops flooding and restores systems, then has to recharge', () => {
  const { g, b } = duel();
  g.strike(b, 37, 'a', 'torpedo', 1); assert.ok(b.flood > 0);
  run(g, 2); assert.ok(b.dcT > 1.9); g.strike(b, 5, 'a', 'torpedo', 1); assert.equal(b.dcT, DAMAGE_CONTROL.duration); // hit again meanwhile, they start over
  run(g, 4.2);
  assert.equal(b.flood, 0);
  assert.ok(SYSTEMS.every((k) => b.sys[k] === 0));
  g.strike(b, 5, 'a', 'torpedo', 1); run(g, 1);
  assert.equal(b.dcT, 0); b.hull = 100; b.flood = 1; b.dcCd = 0.5; run(g, 5); assert.equal(b.flood, 0);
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

test('twelve missiles, one from each hatch, two seconds apart', () => {
  for (const practice of [false, true]) {
    const g = new Game({ players: practice ? [{ id: 'a', hyper: 0 }] : [{ id: 'a', hyper: 0 }, { id: 'b' }], terrain: flat, random: seeded(), practice }), a = g.subs.get('a'), from = new Set(), when = [];
    Object.assign(a, { x: 0, z: 0, hdg: 0, y: -10, orderY: -10, v: 0, thr: 1 }); g.time = 0;
    for (let t = 0; t < 30 * 30; t++) {
      a.hull = 100; const n = a.missiles; g.action('a', { a: 'missile', x: 1500, z: 1500, depth: 60 });
      if (a.missiles < n) { const m = g.missiles.at(-1); from.add(`${(m.x - a.x).toFixed(1)} ${(m.z - a.z).toFixed(1)}`); when.push(g.time); }
      g.tick(1 / 30);
    }
    assert.equal(from.size, 12); assert.equal(when.length, 12); assert.ok(when[1] - when[0] < 2.5 && when[1] - when[0] >= 2);
    run(g, MISSILE.restock, () => { a.hull = 100; });
    assert.equal(a.missiles, practice ? 12 : 0);
  }
});

test('torpedoes never run out, and each tube takes its time to reload', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded() }), a = g.subs.get('a');
  g.time = 0; let fired = 0;
  const fire = () => { for (let i = 0; i < 6; i++) { const n = g.torpedoes.length; g.action('a', { a: 'torpedo', hdg: 1 }); fired += g.torpedoes.length - n; } };
  fire(); assert.equal(fired, TORPEDO.tubes);
  run(g, TORPEDO.reload - 1); fire(); assert.equal(fired, TORPEDO.tubes, 'still reloading');
  for (let i = 0; i < 9; i++) { run(g, TORPEDO.reload + 1); a.hull = 100; g.subs.get('b').hull = 1000; fire(); }
  assert.equal(fired, TORPEDO.tubes * 10);
});

test('missiles fly one smooth arc, higher the further they go', () => {
  let before = 0;
  for (const d of [400, 1000, 2000, 3600]) {
    const f = planFlight(0, 0, d, 0);
    let last = flightAt(f, 0), top = 0, turns = 0, up = true;
    for (let t = 1 / 30; t < f.T; t += 1 / 30) {
      const p = flightAt(f, t);
      assert.ok(p.s >= last.s && p.s - last.s < 14);
      if (p.y > last.y !== up) { turns++; up = !up; }
      top = Math.max(top, p.y); last = p;
    }
    assert.equal(turns, 1, `${d} m: rises once and falls once`);
    assert.ok(top > before && last.y < 12, `${d} m: ${top} ${last.y}`);
    before = top;
    assert.equal(hitsLand(flat, f, 0, 0, d, 0), null);
  }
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
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { ...flat, heightAt: (x, z) => (Math.abs(z + 1700) < 150 ? 140 : -400) }, random: seeded() });
  g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -20, orderY: -20, hdg: 0, v: 0, thr: 1 }); Object.assign(b, { x: 0, z: -2000, y: -60, orderY: -60, hdg: 0, v: 0, thr: 1 });
  g.action('a', { a: 'missile', x: 0, z: -2000, depth: 60 });
  run(g, 20);
  const boom = g.takeEvents().map((q) => q.ev).filter((e) => e.e === 'boom');
  assert.equal(boom.length, 1);
  assert.equal(boom[0].k, 'land');
  assert.ok(boom[0].z < -1550 && boom[0].z > -1850 && boom[0].y > 0, JSON.stringify(boom[0]));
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

test('what a ping leaves on an enemy lasts 5 minutes if both lie still, and less the more either moves', () => {
  const lasts = (mine, theirs) => {
    const { g, a, b } = duel({ distance: 600 });
    for (const [s, v] of [[a, mine], [b, theirs]]) { s.thr = 1; s.v = 0; g.moveSub = () => {}; s.v = v * SUB.vmax; }
    a.pingCd = 0;
    g.action('a', { a: 'ping' });
    run(g, 1);
    assert.equal(g.snapshotFor('a').pr[0][0], 'b');
    assert.equal(g.snapshotFor('b').pr.length, 0);
    let t = 1;
    while (a.prints.size && t < 400) { g.wearPrints(1); t++; }
    return t;
  };
  const still = lasts(0, 0), they = lasts(0, 1), me = lasts(1, 0), both = lasts(1, 1), slow = lasts(0, 0.3);
  assert.ok(Math.abs(still - 300) < 4, `${still}`);
  assert.ok(Math.abs(they - 30) < 4 && Math.abs(me - 30) < 4, `${they} ${me}`);
  assert.ok(both < they && slow > they && slow < still);
});

test('periscope depth earns a rough satellite report every minute, and diving starts the wait again', () => {
  const { g, a, b } = duel({ distance: 2400 });
  b.y = b.orderY = -200;
  a.y = a.orderY = -16;
  run(g, 59);
  assert.equal(g.snapshotFor('a').c.length, 0);
  run(g, 2);
  const [c] = g.snapshotFor('a').c;
  assert.equal(c.sat, 1);
  assert.notEqual(c.k, 'b');
  assert.notEqual(c.y, b.y);
  assert.ok(Math.hypot(c.x - b.x, c.z - b.z) <= c.err);
  run(g, 25);
  assert.equal(g.snapshotFor('a').c.length, 0, 'fades, and no second report yet');
  run(g, 35);
  assert.equal(g.snapshotFor('a').c.length, 1, 'the second, a minute after the first');
  run(g, 30); a.y = a.orderY = -40; run(g, 1); a.y = a.orderY = -16;
  run(g, 58);
  assert.equal(g.snapshotFor('a').c.length, 0);
  run(g, 3);
  assert.equal(g.snapshotFor('a').c.length, 1, 'a whole minute after coming back up');
});

test('a satellite report covers the whole map, whatever its size', () => {
  try {
    for (const map of ['small', 'medium', 'large']) {
      Object.assign(WORLD, MAPS[map].world);
      const { g, a, b } = duel(), rim = WORLD.battleRadius * 0.95;
      Object.assign(a, { x: -rim, z: 0, y: -16, orderY: -16 }); Object.assign(b, { x: rim, z: 0, y: -200, orderY: -200 });
      run(g, 61);
      assert.ok(g.contact('a', 'b').sat, map);
    }
  } finally { Object.assign(WORLD, MAPS.medium.world); }
});

test('a hull on the surface or a raised mast can be spotted nearby but not from far away', () => {
  for (const [distance, depth, seen] of [[1000, 6, true], [1200, 6, false], [550, 16, true], [550, 40, false], [700, 16, false]]) {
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

test('a damaged hull is crushed at less depth, slowly enough to climb out of it, and captains keep above that', () => {
  assert.equal(crushDepthOf(100), SUB.crushDepth); assert.ok(crushDepthOf(50) < 260 && crushDepthOf(25) < crushDepthOf(50)); assert.equal(crushDepthOf(5), SUB.weak.depth);
  const deep = { ...flat, heightAt: () => -440 }, { g, a, b } = duel({ terrain: deep }); a.y = a.orderY = b.y = b.orderY = -290; b.hull = 40; run(g, 20); assert.equal(a.hull, 100); assert.ok(b.hull < 40 && b.alive, `${b.hull}`);
  assert.equal(g.snapshotFor('b').me.cr, Math.round(crushDepthOf(b.hull)));
  const up = duel({ terrain: deep }); up.b.y = -290; up.b.hull = 40; up.b.orderY = -290; up.b.thr = 3; for (let i = 0; i < 30 * 30; i++) { up.b.orderY = Math.min(-150, up.b.y + 40); up.g.tick(1 / 30); } assert.ok(up.b.alive && up.b.hull > 25, `${up.b.hull}`);
});

test('sweeps come at 6, 7 and 8 minutes, then every half minute until the round ends at 10', () => {
  const { g } = duel({ distance: 2400 }), at = []; g.touches = () => false; g.moveSub = () => {};
  for (g.time = 358; !g.over;) { g.tick(1 / 30); for (const e of g.takeEvents()) if (e.ev.e === 'sweep') at.push(Math.round(g.time)); }
  assert.deepEqual(at, [360, 420, 480, 510, 540, 570]); assert.equal(Math.round(g.time), 600);
});

test('sweeps keep to the end of a shorter or longer round, and one without a limit goes on without them', () => {
  assert.deepEqual(sweepsOf(300), [180, 210, 240, 270]); assert.deepEqual(sweepsOf(1200), [960, 1020, 1080, 1110, 1140, 1170]); assert.deepEqual(sweepsOf(Infinity), []);
  const over = (limit, time) => { const { g } = duel({ distance: 2400 }); g.limit = limit; g.sweeps = sweepsOf(limit); g.nextSweep = g.sweeps[0] ?? Infinity; g.touches = () => false; g.moveSub = () => {}; g.time = time; run(g, 1); return g.over?.reason ?? null; };
  assert.equal(over(300, 299.5), 'time'); assert.equal(over(1200, 700), null); assert.equal(over(Infinity, 90000), null);
});

test('a round always ends, by sweep and then by time', () => {
  const { g } = duel({ distance: 2400 });
  g.time = 359;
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
    const acts = ['torpedo', 'missile', 'decoy', 'ping', 'blow'];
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

test('practice targets move, stay off the rocks, leave a quiet player alone and come back', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const g = new Game({ players: [{ id: 'a' }], terrain: real, random: seeded(seed * 77), practice: true });
    g.time = 0;
    g.input('a', { thr: 1 });
    const start = new Map([...g.subs].map(([id, s]) => [id, { x: s.x, z: s.z }]));
    for (const t of PRACTICE.targets) { const s = g.subs.get(t.id); assert.ok(!g.touches(s.x, s.y, s.z, s.hdg, 0), t.id); }
    run(g, 150);
    for (const t of PRACTICE.targets) {
      const s = g.subs.get(t.id), from = start.get(t.id);
      assert.ok(s.hull > 95, `${t.id} ran aground with seed ${seed}`); // about once in 120 runs one of them scrapes a slope while it turns away from a shore
      if (s.captain !== 'ghost') assert.ok(Math.hypot(s.x - from.x, s.z - from.z) > 100, t.id);
    }
    // They have to be found like any other quiet boat
    const a = g.subs.get('a'), t = g.subs.get('enemy-1'), shown = () => g.snapshotFor('a').c.find((c) => c.k === 'enemy-1');
    assert.ok(Math.hypot(a.x - t.x, a.z - t.z) < 700 || !shown(), `seen without a ping with seed ${seed}`);
  }
  const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(), practice: true });
  g.time = 0;
  const a = g.subs.get('a');
  g.action('a', { a: 'torpedo', hdg: 0 });
  g.strike(g.subs.get('enemy-1'), 200, 'a', 'torpedo', 1);
  g.scuttle('a');
  run(g, PRACTICE.respawn + 1);
  assert.ok(g.subs.get('enemy-1').alive && g.subs.get('a').alive);
  assert.equal(g.over, null);
});

test('practice enemies stay quiet until they hear you, then shoot at you and not each other', () => {
  const fight = (setup, seconds) => {
    const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(5), practice: true, captains: ['hunter', 'hunter', 'trapper'] });
    g.time = 0; const shots = [], at = []; setup(g);
    const fire = g.fireTorpedo.bind(g); g.fireTorpedo = (s, m) => { shots.push(s.id); at.push(g.time); fire(s, m); };
    const strike = g.strike.bind(g), hits = []; g.strike = (s, d, by, ...r) => { hits.push([by, s.id]); strike(s, d, by, ...r); };
    return { g, shots, at, hits, go: (every) => { for (let t = 0; t < seconds * 30; t++) { every?.(g); g.tick(1 / 30); } } };
  };
  const calm = fight((g) => g.input('a', { thr: 1 }), 90);
  calm.go(); assert.equal(calm.shots.length, 0, 'they cannot hear a stopped boat 900 m away');
  const loud = fight(() => {}, 120);
  loud.go((g) => { g.subs.get('a').exposed = 1; });
  assert.ok(loud.shots.length >= 3, `${loud.shots.length} shots`);
  assert.ok(loud.at[0] >= PRACTICE.peace, 'a quiet start');
  for (let i = 1; i < loud.at.length; i++) assert.ok(loud.at[i] - loud.at[i - 1] >= PRACTICE.between - 0.1, 'never two at once');
  assert.ok(loud.hits.every(([, to]) => to === 'a'), JSON.stringify(loud.hits));

  const { g } = fight(() => {}, 0), s = g.subs.get('enemy-2'), a = g.subs.get('a');
  Object.assign(a, { x: 0, z: 0, hdg: 0 }); Object.assign(s, { x: 0, z: -600, y: a.y });
  g.action('a', { a: 'torpedo', hdg: 0, depth: -a.y, lock: s.id });
  let dropped = false; for (let i = 0; i < 30 * 12 && !dropped; i++) { g.tick(1 / 30); dropped = g.decoys.some((d) => d.owner === s.id); }
  assert.ok(dropped, 'it drops a decoy when hunted');
});

test('an emergency blow throws the boat out of the sea, and it settles; a slow rise does not', () => {
  for (const [blow, low, high] of [[true, 3, 12], [false, -2.5, -2.3]]) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded() }), a = g.subs.get('a');
    g.time = 0; a.y = a.orderY = -110; if (blow) g.action('a', { a: 'blow' }); else g.input('a', { dive: 1 });
    let top = -999, nose = 0; for (let i = 0; i < 30 * 45; i++) { g.tick(1 / 30); if (a.y > top) top = a.y; nose = Math.max(nose, a.pitch); }
    assert.ok(top >= low && top <= high, `highest ${top}`);
    assert.ok(Math.abs(a.y + 2.4) < 0.5 && Math.abs(a.pitch) < 0.06 && a.hull === 100, `settled at ${a.y}, ${a.pitch}`);
    if (blow) assert.ok(nose > 0.38, `nose up ${nose}`);
  }
});

test('after an emergency blow the hull tips over with weight: no jolts, for a player who joins as well, and the crew can dive again', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded() }), a = g.subs.get('a'), I = new Interpolator(); g.time = 0; Object.assign(a, { y: -70, orderY: -70, v: 8, thr: 3 }); g.action('a', { a: 'blow' });
  const seen = []; let next = 0, was = 0, jolt = 0, up = null, down = null; for (let i = 0; i < 30 * 26; i++) {
    const before = a.pitch; g.tick(1 / 30); const turn = (a.pitch - before) * 30; if (a.leap) { jolt = Math.max(jolt, Math.abs(turn - was)); if (up === null && a.pitch < 0.4) up = g.time; if (down === null && a.pitch < 0.02) down = g.time; } was = turn;
    if (g.time >= next) { next += 1 / 20; I.push(JSON.parse(JSON.stringify(g.snapshotFor('a'))), g.time); } for (let k = 0; k < 4; k++) seen.push(I.sample(g.time + k / 120).me.p);
  }
  assert.ok(jolt < 0.03, `it turns ${jolt} rad/s faster within a thirtieth of a second`); assert.ok(down - up > 2, `it tips over in ${down - up} s`);
  let step = 0; for (let i = 122; i < seen.length; i++) step = Math.max(step, Math.abs(seen[i] - 2 * seen[i - 1] + seen[i - 2]) * 120); assert.ok(step < 0.035, `drawn, its turning jumps by ${step} rad/s`);
  assert.equal(a.leap, 0); assert.equal(g.snapshotFor('a').me.tip, undefined);
  for (let i = 0; i < 600 && !(a.leap < 0); i++) { if (!i) { a.y = a.orderY = -70; a.blowCd = 0; g.action('a', { a: 'blow' }); } g.tick(1 / 30); } g.input('a', { dive: -1 }); for (let i = 0; i < 300; i++) g.tick(1 / 30); assert.ok(!a.leap && a.y < -20, `ordered down it is at ${a.y}`);
});

test('an emergency dive sinks fast to 150 m, or stops above the floor and above what a damaged hull stands, and can be called off', () => {
  const dive = (floor, more = {}, sec = 45, between) => {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: { ...flat, heightAt: () => floor }, random: seeded() }), a = g.subs.get('a');
    g.time = 0; Object.assign(a, { x: 0, z: 0, y: -10, orderY: -10, v: 0, thr: 1 }, more); g.subs.get('b').x = 3000; g.action('a', { a: 'plunge' }); let t = null, low = 0;
    for (let i = 0; i < 30 * sec; i++) { between?.(g, a, i); g.tick(1 / 30); low = Math.min(low, a.y); if (t === null && a.y < -145) t = i / 30; } return { g, a, t, low };
  };
  for (const thr of [1, 5]) { const { a, t, low } = dive(-400, { thr }); assert.ok(t < 20, `took ${t} s`); assert.ok(Math.abs(a.y + 150) < 2 && low > -153, `ended at ${a.y}, lowest ${low}`); assert.ok(!a.plunging && a.hull === 100); }
  { const { a, low } = dive(-110); assert.ok(Math.abs(a.y + 84) < 2 && low > -87 && a.hull === 100, `over a floor at 110 m it ended at ${a.y}`); }
  { const { a, low } = dive(-400, { hull: 10 }, 60); assert.ok(low > -149 && a.hull === 10, `a weak hull went to ${low}, ${a.hull} left`); }
  assert.equal(dive(-40).a.plunging, false); // no room for it
  { const { a } = dive(-400, {}, 20, (g, a, i) => { if (i === 150) g.action('a', { a: 'plunge' }); }); assert.ok(a.y > -90 && a.y < -30 && Math.abs(a.vy) < 0.3, `called off, it settled at ${a.y}`); }
  { const { a } = dive(-400, {}, 30, (g, a, i) => { if (i === 150) g.action('a', { a: 'blow' }); }); assert.ok(a.y > -15, `blowing the tanks brings it up, ${a.y}`); }
});

test('a room runs a match, keeps a seat for a dropped player and refuses a fifth', () => {
  const conn = () => ({ open: true, busy: false, got: [], send(m) { this.got.push(m); }, close() { this.open = false; } });
  const room = new Room('TEST', () => {});
  const cs = [conn(), conn(), conn(), conn(), conn()];
  for (const c of cs.slice(0, 4)) assert.equal(room.add(c, 'P'), null);
  assert.equal(room.add(cs[4], 'P'), null); assert.equal(cs[4].player.watch, true, 'the fifth can only watch'); room.remove(cs[4].player);
  for (const c of cs.slice(0, 4)) room.handle(c.player, { t: 'ready', on: true, rev: room.rev });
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

test('the SeaScan leaves the bow, follows the cursor at its set height, and can be shot', () => {
  const { g, a } = duel({ distance: 2300 });
  g.action('a', { a: 'scan' });
  g.action('a', { a: 'scan' });
  assert.equal(g.drones.length, 1);
  run(g, 0.5);
  let d = g.drones[0];
  assert.ok(g.hullPoint(a, d.x, d.y, d.z).d < SUB.radius); // still in its tube
  run(g, 4);
  assert.ok(g.hullPoint(a, d.x, d.y, d.z).d > SUB.radius + 1);
  const want = wrapAngle(d.hdg + 2);
  g.input('a', { scan: want });
  let low = Infinity;
  for (let t = 0; t < 40; t += 0.5) { run(g, 0.5); if (d.dead) break; low = Math.min(low, d.y - g.terrain.heightAt(d.x, d.z)); if (Math.abs(t - 6) < 0.3) assert.ok(Math.abs(wrapAngle(d.hdg - want)) < 0.6 || Math.hypot(d.x, d.z) > 2000); }
  assert.ok(low > 5, `${low}`);
  assert.equal(g.snapshotFor('a').sd.length, 1);
  assert.equal(g.snapshotFor('b').sd.length, 0);
  g.boom({ x: d.x + 10, y: d.y, z: d.z }, 'torpedo');
  run(g, 0.1);
  assert.equal(g.drones.length, 0);
  g.action('a', { a: 'scan' });
  assert.equal(g.drones.length, 0); // the next one is still being loaded
});

test('a SeaScan flown blindly for its whole battery never goes through the ground', () => {
  for (let k = 0; k < 12; k++) {
    const { g } = duel({ distance: 2300 });
    g.action('a', { a: 'scan' }); run(g, 3);
    const d = g.drones[0], heights = [];
    for (let t = 0; t < 145 && !d.dead; t += 0.25) { if (Math.round(t * 4) % 40 === 0) g.input('a', { scan: k * 1.7 + t }); g.moveDrone(d, 1 / 30); for (let i = 0; i < 6; i++) g.moveDrone(d, 1 / 30); heights.push(d.y - g.terrain.heightAt(d.x, d.z)); assert.ok(d.y < -1 && heights.at(-1) > 0.5, `${d.x} ${d.y} ${d.z}`); }
    heights.sort((x, y) => x - y);
    assert.ok(Math.abs(heights[heights.length >> 1] - 28) < 14, `${heights[heights.length >> 1]}`);
  }
});

// One mine of a's in open water, and b's submarine held `off` metres from it at speed `v`
function mined(off, v) {
  const { g, a, b } = duel({ distance: 2300 });
  g.action('a', { a: 'mine' }); run(g, 5.2);
  const m = g.mines[0];
  const hold = (d = off) => { let k = 0; do { const q = b.hold ?? k; Object.assign(b, { x: m.x + Math.sin(q) * d, y: m.y, z: m.z - Math.cos(q) * d, hdg: q + Math.PI / 2, pitch: 0, v, orderY: m.y }); k += 0.2; b.hold ??= g.terrain.lineBlocked(m.x, m.y, m.z, b.x, b.y, b.z) ? undefined : q; } while (b.hold === undefined && k < 6.3); };
  const wait = (s, d) => { const evs = []; for (let i = 0; i < s * 30; i++) { hold(d); g.tick(1 / 30); evs.push(...g.takeEvents()); } return evs; };
  g.takeEvents();
  return { g, a, b, m, wait };
}

test('a boat carries four mines and they stay where they were let go', () => {
  const { g, a } = duel({ distance: 2300 });
  for (let i = 0; i < 6; i++) { g.action('a', { a: 'mine' }); g.action('a', { a: 'mine' }); run(g, 3.2); }
  assert.equal(g.mines.length, 4); assert.equal(a.mines, 0);
  run(g, 4);
  const at = g.mines.map((m) => [m.x, m.y, m.z]); run(g, 10);
  assert.deepEqual(g.mines.map((m) => [m.x, m.y, m.z]), at);
  assert.equal(g.snapshotFor('a').mn.length, 4); assert.equal(g.snapshotFor('b').mn.length, 0);
});

test('mines hear fast boats from further off, up to a limit', () => {
  const pings = (off, k) => mined(off, SUB.vmax * k).wait(2).filter((e) => e.ev.e === 'minePing').length;
  assert.equal(pings(130, 0), 1); assert.equal(pings(300, 0), 0);
  assert.equal(pings(560, 1), 1); assert.equal(pings(680, 1), 0);
});

test('a mine ping shows its owner the enemy, who learns where the mine is on the second', () => {
  const { g, m, wait } = mined(400, SUB.vmax);
  const seen = () => g.snapshotFor('b').mn;
  let evs = wait(1);
  const ping = evs.find((e) => e.ev.e === 'minePing');
  assert.deepEqual([...ping.to], ['a']); assert.equal(ping.ev.el[0].k, 'b');
  assert.equal(g.contact('a', 'b').level, 2); assert.equal(g.subs.get('a').prints.size, 1);
  assert.equal(seen().length, 1); assert.equal(seen()[0].l, 1);
  const off = Math.hypot(seen()[0].x - m.x, seen()[0].z - m.z); assert.ok(off > 0 && off < 130);
  const told = evs.find((e) => e.ev.e === 'minePinged').ev; assert.ok(Math.hypot(told.x - m.x, told.z - m.z) > 0.5 || off < 1); // the first does not give it away
  evs = wait(10);
  assert.equal(evs.filter((e) => e.ev.e === 'minePing').length, 1);
  assert.equal(seen().length, 1); assert.equal(seen()[0].l, 2); assert.ok(Math.abs(seen()[0].x - m.x) < 0.1);
});

test('a mine goes off beside an enemy, never beside its owner', () => {
  const { g, a, b, m, wait } = mined(200, 5);
  Object.assign(a, { x: m.x, y: m.y + 8, z: m.z, v: 0, thr: 1 }); run(g, 1);
  assert.equal(g.mines.length, 1);
  Object.assign(a, { x: m.x + 900 });
  const evs = wait(1, 30);
  assert.equal(g.mines.length, 0);
  assert.ok(b.hull < 70 && b.hull > 55, `${b.hull}`); assert.equal(a.hull, 100);
  assert.equal(evs.find((e) => e.ev.e === 'hit').ev.k, 'mine');
});

test('a mine goes off 70 m from an enemy hull, not further out, and not through rock', () => {
  const left = (off, rock) => { const { g, b, m, wait } = mined(off, 0); if (rock) g.terrain = { ...g.terrain, lineBlocked: () => true }; wait(1); return g.mines.length; };
  const clear = mined(200, 0); clear.wait(0.2, 90); const gap = 90 - clear.g.hullPoint(clear.b, clear.m.x, clear.m.y, clear.m.z).d; // from the middle of the boat to its side
  assert.equal(left(MINE.fuse + gap + 4), 1); assert.equal(left(MINE.fuse + gap - 4), 0); assert.equal(left(50, true), 1);
});

test('decoys can fool a Tomahawk, but only once it is in the water', () => {
  const shot = (decoy, y = -40) => {
    const { g, a, b } = duel({ distance: 1800, terrain: { heightAt: () => -400, lineBlocked: () => false } }); g.random = () => 0; g.time = 5;
    Object.assign(a, { y: -50, orderY: -50, load: 1 }); Object.assign(b, { y, orderY: y, v: 0, thr: 1 });
    g.action('a', { a: 'torpedo', x: b.x, z: b.z, depth: -y, lock: 'b' }); const m = g.missiles[0]; let when = null;
    for (let i = 0; i < 45 * 30 && !m.dead; i++) {
      if (decoy && !g.decoys.length && m.phase === 1 && m.flight.T - m.t < 4) { g.action('b', { a: 'decoy' }); Object.assign(g.decoys[0], { x: b.x + 110, z: b.z, v: 0 }); }
      g.tick(1 / 30); if (when === null && g.takeEvents().some((e) => e.ev.e === 'fooled' && [...e.to].includes('b'))) when = m.phase;
    }
    return { hull: b.hull, when };
  };
  const plain = shot(false), fooled = shot(true);
  assert.equal(plain.when, null); assert.ok(plain.hull < 60, `${plain.hull}`);
  assert.equal(fooled.when, 2); assert.ok(fooled.hull > plain.hull + 20, `${fooled.hull}`);
});

test('a torpedo locked on a known mine clears it', () => {
  for (const off of [0, 0.7]) {
    const { g, a, b, m, wait } = mined(420, SUB.vmax);
    a.x += 1200; // its owner is out of the way
    wait(11);
    Object.assign(b, { v: 0, thr: 1, hdg: b.hold + Math.PI + off, orderY: b.y });
    g.action('b', { a: 'torpedo', hdg: b.hold + Math.PI, depth: -m.y, lock: `m${m.id}` });
    run(g, 16);
    assert.equal(g.mines.length, 0, `${off}`); assert.equal(b.hull, 100);
  }
});
test('creeping along the sea floor hides you, and rock hides you until you are very close', () => {
  const ground = { heightAt: () => -200, lineBlocked: () => false };
  const at = (y, v, distance, terrain = ground) => {
    const { g, a, b } = duel({ terrain, distance }); // a listens, b hides
    Object.assign(a, { x: 0, z: 0, y: -100, v: 0, hdg: 0, orderY: -100 }); Object.assign(b, { x: 0, z: -distance, y, v, pitch: 0, hdg: 0, orderY: y, noise: 0.3 });
    return { g, a, b };
  };
  const near = at(-178, 4, 1000), high = at(-150, 4, 1000), fast = at(-178, SUB.vmax * 0.5, 1000);
  assert.equal(near.g.floorCover(near.b), 1); assert.equal(high.g.floorCover(high.b), 0); assert.equal(fast.g.floorCover(fast.b), 0);
  const heard = (q) => q.g.passiveRange(q.a, q.b);
  assert.ok(heard(near) < heard(high) * 0.6 && heard(fast) === heard(high));
  const pinged = (q) => { q.a.pingCd = 0; q.g.delayed = []; q.g.ping(q.a); return q.g.delayed.some((e) => e.viewer === 'a'); };
  assert.ok(pinged(at(-150, 0, 1800)) && !pinged(at(-178, 0, 1800)) && pinged(at(-178, 0, 1100)));
  // Rock in between: found inside 100 m only, where open water gives 260
  const rock = { heightAt: () => -400, lineBlocked: () => true };
  const level = (d, terrain) => { const q = at(-100, 0, d, terrain); q.b.noise = 0; q.g.updateContacts(); return q.g.contact('a', 'b').level; };
  assert.equal(level(240, { ...rock, lineBlocked: () => false }), 2); assert.notEqual(level(240, rock), 2); assert.equal(level(90, rock), 2);
  // The symbol never hints at an enemy that has not been detected
  const q = at(-100, 0, 2000, rock); q.b.noise = 0; q.g.updateContacts();
  assert.equal(q.g.snapshotFor('a').me.cv, 0);
  q.g.contact('a', 'b').heard = { x: 0, y: -100, z: -2000, at: q.g.time }; q.g.updateContacts();
  assert.equal(q.g.snapshotFor('a').me.cv, 1);
  const low = at(-178, 0, 2000); low.g.updateContacts(); assert.equal(low.g.snapshotFor('b').me.cv, 6);
});
test('each practice captain fights in its own way, and all of them stay off the rocks', () => {
  const play = (captain, seed, thr, seconds = 240) => {
    const g = new Game({ players: [{ id: 'a' }], terrain: real, random: seeded(seed), practice: true, captains: Array(3).fill(captain) }); g.time = 0;
    const n = { fireTorpedo: 0, fireMissile: 0, fireIcbm: 0, dropMine: 0 }, strike = g.strike.bind(g); let low = 0, count = 0;
    for (const k of Object.keys(n)) { const f = g[k].bind(g); g[k] = (s, m) => { n[k]++; if (k === 'fireMissile' || (k === 'fireIcbm' && !m.off)) assert.ok(-s.y <= SUB.missileDepth, 'they rise to launch, as you do'); f(s, m); }; }
    g.strike = (s, d, by, cause, ...r) => { if (s.id !== 'a') assert.fail(`${captain} ${s.id} hurt by ${by}, ${cause}`); strike(s, d, by, cause, ...r); };
    run(g, seconds, (i) => {
      const a = g.subs.get('a'), ahead = [120, 250].some((f) => real.heightAt(a.x + Math.sin(a.hdg) * f, a.z - Math.cos(a.hdg) * f) > a.y - 30 || Math.hypot(a.x + Math.sin(a.hdg) * f, a.z - Math.cos(a.hdg) * f) > 2500);
      if (i % 30 === 0) { g.input('a', { thr, rud: ahead ? 1 : 0 }); for (const s of g.subs.values()) if (s.target && g.time > 60) { count++; low += g.floorCover(s) >= 0.5; } }
    });
    assert.ok(Math.max(...[...g.subs.values()].map((s) => [...g.mines].filter((m) => m.owner === s.id).length)) <= 4, 'four mines each, as you have');
    return { ...n, low: low / count };
  };
  const sum = (captain) => [1, 2, 3].map((k) => play(captain, k * 91, 4)).reduce((a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]])));
  const [hunter, ghost, gunner, trapper] = ['hunter', 'ghost', 'gunner', 'trapper'].map(sum);
  assert.ok(hunter.fireTorpedo > gunner.fireTorpedo, JSON.stringify([hunter, gunner]));
  assert.ok(gunner.fireMissile > hunter.fireMissile && gunner.fireMissile + gunner.fireIcbm >= 4, JSON.stringify([hunter, gunner]));
  assert.ok(trapper.dropMine > hunter.dropMine, JSON.stringify([hunter, trapper]));
  assert.ok(ghost.low / 3 > 0.5 && hunter.low / 3 < 0.2, JSON.stringify([hunter, ghost]));
  // Three different ones each time, picked at random
  const crews = new Set(); for (let k = 1; k < 30; k++) { const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(k), practice: true }), c = [...g.subs.values()].filter((s) => s.target).map((s) => s.captain); assert.equal(new Set(c).size, 3); crews.add(c.join()); }
  assert.ok(crews.size > 6);
});
test('in a free for all, practice enemies hunt and sink each other as well as the player', () => {
  let among = 0, player = 0; const kills = new Set();
  for (let k = 1; k <= 6; k++) {
    const g = new Game({ players: [{ id: 'a' }], terrain: real, random: seeded(k * 53), practice: true, ffa: true }); g.time = 0;
    const strike = g.strike.bind(g); g.strike = (s, d, by, ...r) => { if (by && by !== s.id && by !== 'a') { if (s.id === 'a') player++; else among++; } strike(s, d, by, ...r); };
    const emit = g.emit.bind(g); g.emit = (e, to) => { if (e.e === 'sunk') kills.add(`${e.by} ${e.id} ${e.k}`); emit(e, to); };
    run(g, 400, (i) => { const a = g.subs.get('a'); if (i % 30 === 0) g.input('a', { thr: 4, rud: [120, 250].some((f) => real.heightAt(a.x + Math.sin(a.hdg) * f, a.z - Math.cos(a.hdg) * f) > a.y - 30 || Math.hypot(a.x + Math.sin(a.hdg) * f, a.z - Math.cos(a.hdg) * f) > 2500) ? 1 : 0 }); });
  }
  assert.ok(among >= 5 && player >= 2 && kills.size >= 2, `${among} ${player} ${kills.size}`);
});

// A missile from b on its way to a, `left` seconds from arriving
function underFire({ depth = 40, distance = 2400, left = 5.2, terrain = flat, seed = 1, lock = 'a' } = {}) {
  const s = duel({ distance, terrain, random: seeded(seed) }), { g, a, b } = s;
  a.y = a.orderY = -depth; b.y = b.orderY = -20;
  g.action('b', { a: 'missile', x: a.x, z: a.z, depth, lock });
  const m = g.missiles[0];
  while (!(m.phase === 1 && m.flight.T - m.t <= left)) g.tick(DT);
  return { ...s, m };
}

test('anti-missile missiles hit about 80% of the time, and less when fired late', () => {
  const rate = (left) => {
    let hits = 0, shots = 0;
    for (let i = 0; i < 150; i++) {
      const { g, a, m } = underFire({ left, seed: i * 977 + 3 });
      g.action('a', { a: 'anti' });
      if (!g.antis.length) continue;
      shots++; run(g, left); if (m.dead && a.hull === 100) hits++;
    }
    assert.ok(shots > 140, `${shots} shots with ${left} s left`);
    return hits / shots;
  };
  const early = rate(5.2), late = rate(3.3);
  assert.ok(early > 0.7 && early < 0.9, `early ${early}`);
  assert.ok(late < early - 0.12, `late ${late}`);
});

test('a missile that is shot down is drawn up to where the flash is', () => {
  let n = 0; for (let seed = 0; seed < 12; seed++) {
    const { g, a } = underFire({ seed: seed * 977 + 3 }), eye = new Interpolator(), at = (s, t) => s.push(structuredClone(g.snapshotFor('b')), t); let last = null, flash = null; g.takeEvents(); g.action('a', { a: 'anti' });
    for (let i = 0; i < 240 && !(flash && g.time > flash.due + 0.3); i++) {
      g.tick(DT); if (i % 3 !== 1) at(eye, g.time); flash ??= g.takeEvents().map((e) => e.ev).find((e) => e.e === 'boom' && e.k === 'intercept') ?? null;
      const s = eye.sample(g.time); if (s?.ml.length) last = { now: s.now, m: s.ml[0] };
    }
    if (!flash) continue; n++; assert.ok(last.now < flash.due && flash.due - last.now < 0.04, `${last.now} ${flash.due}`); assert.ok(Math.hypot(last.m.x - flash.x, last.m.y - flash.y, last.m.z - flash.z) < 12);
  }
  assert.ok(n > 5, `${n} shot down`);
});

test('anti-missile missiles: six, 60 m or shallower, three seconds apart, and none for your own missiles', () => {
  let { g, a } = underFire({ depth: 70 });
  g.action('a', { a: 'anti' }); assert.equal(g.antis.length, 0);
  ({ g, a } = underFire({ depth: 58 }));
  g.action('a', { a: 'anti' }); assert.equal(g.antis.length, 1); assert.equal(a.antis, ANTI.count - 1);
  run(g, 1); g.action('a', { a: 'anti' }); assert.equal(a.antis, ANTI.count - 1);
  run(g, 2.1); assert.equal(a.antiCd, 0);
  const own = underFire({});
  own.g.action('b', { a: 'anti' }); assert.equal(own.b.antis, ANTI.count);
  assert.ok(own.g.takeEvents().some(({ ev }) => ev.e === 'antiNo'));
});

test('an anti-missile launch shows you briefly, and only to enemies fairly near', () => {
  for (const [distance, shown] of [[1500, true], [2500, false]]) {
    const { g, a } = underFire({ distance, left: 4 });
    Object.assign(a, { v: 0, thr: 1 }); g.contacts.get('b').clear();
    a.alert = 0; g.action('a', { a: 'anti' }); assert.equal(g.antis.length, 1);
    a.transient = 0; run(g, 0.5);
    assert.equal(g.contact('b', 'a').level === 2, shown, `at ${distance} m`);
    run(g, ANTI.exposed + 3.5); assert.notEqual(g.contact('b', 'a').level, 2);
  }
});

test('auto fire shoots only when it is switched on, at missiles locked onto you', () => {
  const on = underFire(); on.g.input('a', { auto: true }); run(on.g, 1.5);
  assert.equal(on.a.antis, ANTI.count - 1);
  const off = underFire(); run(off.g, 1.5); assert.equal(off.a.antis, ANTI.count);
  const other = underFire({ lock: 'enemy' }); other.g.input('a', { auto: true }); run(other.g, 1.5); assert.equal(other.a.antis, ANTI.count); // it lands near you, but was not aimed at you
  other.g.action('a', { a: 'anti' }); assert.equal(other.a.antis, ANTI.count - 1);
  const passing = underFire(); passing.a.x = 700; passing.g.input('a', { auto: true }); run(passing.g, 1.5);
  assert.equal(passing.a.antis, ANTI.count);
  passing.g.action('a', { a: 'anti' }); assert.equal(passing.a.antis, ANTI.count - 1); // but you may help somebody else
});

test('you are warned of a missile that is coming for you, with the time left', () => {
  const { g } = underFire({ left: 5 });
  assert.ok(Math.abs(g.snapshotFor('a').ml[0].in - 5.8) < 0.4);
  assert.equal(g.snapshotFor('b').ml[0].in, undefined);
});

test('practice enemies shoot down missiles, and get no more than you do', () => {
  let used = 0;
  for (let seed = 1; seed < 7; seed++) {
    const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(seed), practice: true, captains: ['gunner', 'hunter', 'trapper'] });
    g.time = 0; const a = g.subs.get('a'), e = g.subs.get('enemy-1');
    Object.assign(e, { y: -50, orderY: -50 });
    a.y = a.orderY = -20; const lead = Math.hypot(e.x - a.x, e.z - a.z) / 200 + 1;
    g.action('a', { a: 'missile', x: e.x + Math.sin(e.hdg) * e.v * lead, z: e.z - Math.cos(e.hdg) * e.v * lead, depth: 50, lock: 'enemy-1' });
    run(g, 9); used += ANTI.count - e.antis;
  }
  assert.ok(used >= 3, `${used}`);
});

// b's submarine held still at `off` metres from a's drone, which is left on watch over a flat floor
function scouted(off, { depth, creep = false } = {}) {
  const { g, a, b } = duel({ distance: 2300 });
  g.action('a', { a: 'scan' }); run(g, 5);
  const d = g.drones[0]; Object.assign(d, { x: 800, z: 0, y: -372 });
  run(g, 4); g.takeEvents(); g.contacts.get('a').clear();
  Object.assign(b, { x: d.x + off, z: d.z, y: depth ?? d.y, orderY: depth ?? d.y, v: 0, thr: 1, hull: 1e6, hdg: 0 });
  if (creep) g.floorCover = (s) => (s === b ? 1 : 0);
  return { g, a, b, d };
}

test('the SeaScan finds submarines from 250 m, and ones hiding on the sea floor only close up', () => {
  const found = (off, o) => { const { g, d } = scouted(off, { depth: -340, ...o }); g.droneLooks(d); return g.takeEvents().some(({ ev }) => ev.e === 'scanSaw'); };
  assert.ok(found(240)); assert.ok(!found(270));
  assert.ok(!found(200, { creep: true })); assert.ok(found(110, { creep: true }));
});

test('left alone the SeaScan stops, and its battery lasts twice as long', () => {
  const { g } = duel({ distance: 2300 });
  g.action('a', { a: 'scan' }); run(g, SCAN.launch);
  const d = g.drones[0]; run(g, 5); const at = d.x, left = d.left;
  run(g, 20); assert.ok(d.v === 0 && d.x === at); assert.ok(Math.abs(left - d.left - 10) < 0.2);
  g.input('a', { scan: 0 }); run(g, 10); assert.ok(d.v > 30); assert.ok(Math.abs(left - d.left - 20) < 0.3);
  g.input('a', { thr: 1 }); run(g, 6); assert.equal(d.v, 0);
  run(g, d.left * 2 + 1); assert.equal(g.drones.length, 0); assert.ok(g.subs.get('a').scanCd > 58);
});

test('sent to a place on the map, the SeaScan goes there by itself and keeps watch', () => {
  for (const [x, z] of [[900, -700], [-1500, 600], [300, 1400]]) {
    const { g } = duel({ distance: 2300, terrain: real }); g.touches = () => false;
    g.action('a', { a: 'scan', x, z }); run(g, 90);
    const d = g.drones[0]; assert.ok(Math.hypot(d.x - x, d.z - z) < 90, `${d.x} ${d.z}`); assert.equal(d.goal, null); assert.ok(d.v < 1);
  }
});

test('the SeaScan leaves mines alone, however close it passes', () => {
  for (const how of ['steered', 'sent', 'left alone', 'noisy']) {
    const { g, a, b } = duel({ distance: 700 });
    g.action('b', { a: 'mine' }); run(g, 7); g.action('a', { a: 'scan' }); run(g, 4);
    const d = g.drones[0], m = g.mines[0]; b.x = 1500; a.x = -1500;
    Object.assign(d, how === 'left alone' ? { x: m.x + 3, y: m.y, z: m.z } : { x: m.x - 230, y: m.y, z: m.z, hdg: Math.PI / 2, cmd: Math.PI / 2 }); g.droneLooks(d); assert.equal(m.known.get('a'), 2);
    if (how === 'sent') g.action('a', { a: 'scanGo', x: m.x, z: m.z }); if (how === 'noisy') g.action('a', { a: 'lure' });
    let near = Infinity;
    for (let i = 0; i < 20 * 30; i++) { if (how === 'steered') g.input('a', { scan: Math.PI / 2, ram: true }); d.y = m.y; g.tick(1 / 30); if (how === 'noisy') d.x += 0.4; near = Math.min(near, Math.hypot(d.x - m.x, d.y - m.y, d.z - m.z)); }
    assert.ok(near < 45, `${how} ${near}`); assert.equal(g.mines.length, 1, how); assert.equal(g.drones.length, 1, how);
  }
});

test('enemies see the SeaScan only close up or when their ping finds it', () => {
  const at = (off) => { const s = scouted(off); return s.g.snapshotFor('b').sd.length; };
  assert.equal(at(240), 1); assert.equal(at(300), 0);
  const { g } = scouted(1200, { depth: -340 }); g.action('b', { a: 'ping' }); run(g, 3); assert.equal(g.snapshotFor('b').sd.length, 1);
  run(g, 8); assert.equal(g.snapshotFor('b').sd.length, 0);
  const far = scouted(1700, { depth: -340 }); far.g.action('b', { a: 'ping' }); run(far.g, 3); assert.equal(far.g.snapshotFor('b').sd.length, 0);
});

test('the fake submarine noise passes for an unknown contact, and stops the scanning', () => {
  const { g, a, d } = scouted(900); a.x = -2500;
  run(g, 1); assert.equal(g.snapshotFor('b').c.length, 0);
  g.action('a', { a: 'lure' }); run(g, 9);
  const [c] = g.snapshotFor('b').c; assert.equal(c.l, 1); assert.deepEqual(Object.keys(c).sort(), ['b', 'k', 'l', 'n', 'ox', 'oz', 'w', 'x', 'y', 'z']);
  const b = g.subs.get('b'); assert.ok(Math.abs(wrapAngle(c.b - Math.atan2(d.x - b.x, -(d.z - b.z)))) < LISTEN.rough + 0.1);
  g.input('a', { scan: 0, dthr: 5 }); run(g, 12); assert.ok(Math.abs(d.v - SCAN.lure.speed) < 0.1);
  Object.assign(g.subs.get('b'), { x: d.x + 200, z: d.z, y: d.y, orderY: d.y }); g.contact('a', 'b').until = -1; g.takeEvents(); run(g, 0.5);
  assert.equal(g.snapshotFor('b').c.length, 0); assert.ok(!g.takeEvents().some(({ ev }) => ev.e === 'scanSaw')); // up close it is seen for what it is
});

test('with the fake noise on, the SeaScan sails like a slow submarine', () => {
  const { g, d } = scouted(1200, { depth: -340 });
  assert.ok(SCAN.lure.speed < SUB.vmax * 0.35);
  g.action('a', { a: 'lure' }); const h = d.hdg, y = d.y;
  const steer = (o, t) => { for (let i = 0; i < t; i++) { g.input('a', { scan: 2, ...o }); run(g, 1); } };
  steer({ dthr: 5 }, 15); assert.ok(Math.abs(d.hdg - h) < 0.01, 'the cursor no longer steers it'); assert.ok(Math.abs(d.v - SCAN.lure.speed) < 0.1);
  steer({ drud: 1 }, 5); assert.ok(d.hdg - h > 0.4 && d.hdg - h < 1);
  steer({ ddive: 1 }, 12); steer({}, 30); assert.ok(d.y > y + 100, `${d.y}`); // risen, and it stays there
  const up = d.y; steer({}, 5); assert.ok(Math.abs(d.y - up) < 3);
  const bat = d.left, x = d.x, z = d.z, on = d.hdg; g.input('a', {}); run(g, 10);
  assert.ok(Math.hypot(d.x - x, d.z - z) > 50 && Math.abs(d.hdg - on) < 0.3); assert.ok(bat - d.left > 9.5); // left alone it sails on
  steer({ ddive: -1 }, 60); assert.ok(d.y > -395); // never into the sea floor
  d.left = 150; g.action('a', { a: 'scanGo', x: d.x + 250, z: d.z }); const goal = { x: d.x + 250, z: d.z }; run(g, 60);
  assert.ok(!d.goal && Math.hypot(d.x - goal.x, d.z - goal.z) < 230, `circles where it was sent ${[d.x, d.z, goal.x, goal.z, !!d.goal, d.v, d.thr]}`);
  g.action('a', { a: 'lure' }); run(g, 20); assert.ok(d.v < 0.1 && Math.abs(d.y + 400 - SCAN.height) < 2); // quiet again: back to keeping watch
});

test('a torpedo fired by hand goes up or down to the point under the cursor, and on along that line', () => {
  for (const [x, y, z] of [[300, -260, -900], [-200, -20, -700], [500, -330, 300], [0, -200, -400]]) {
    const { g, a } = duel({ distance: 3000 }); Object.assign(a, { x: 0, z: 0, y: -100, orderY: -100, hdg: 0, thr: 1, v: 0 }); g.subs.get('b').x = 2400;
    g.action('a', { a: 'torpedo', hdg: bearingTo(0, 0, x, z), depth: 100, x, y, z }); const [t] = g.torpedoes;
    let near = 1e9; run(g, 40, () => { if (!t.dead) near = Math.min(near, Math.hypot(t.x - x, t.y - y, t.z - z)); });
    assert.ok(near < 6, `${[x, y, z]}: ${near}`);
    if (y < -150) assert.ok(t.dead && t.y < y, 'it keeps going down until it meets the floor'); else assert.ok(t.y > -12);
  }
});

test('the fake noise draws practice enemies to it', () => {
  let nearer = 0;
  for (let seed = 1; seed < 6; seed++) {
    const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(seed), practice: true, captains: ['hunter', 'ghost', 'ghost'] });
    g.time = 0; const a = g.subs.get('a'), e = g.subs.get('enemy-1');
    g.action('a', { a: 'scan' }); run(g, 6); const d = g.drones[0];
    Object.assign(a, { x: -2400, z: 0, v: 0, thr: 1, y: -200, orderY: -200 }); Object.assign(d, { x: 900, z: 0, y: -100 }); Object.assign(e, { x: 900, z: 800, y: -100, orderY: -100 });
    g.action('a', { a: 'lure' }); let low = 1e9; run(g, 80, () => { low = Math.min(low, Math.hypot(e.x - d.x, e.z - d.z)); });
    if (low < 450) nearer++;
  }
  assert.ok(nearer >= 4, `${nearer}`);
});

test('a missile fired at a spot homes in on a boat near it that is on the surface or has its mast up, and on none deeper', () => {
  const fire = (y, off, more = {}) => {
    const { g, a, b } = duel({ distance: 1500 }); a.y = a.orderY = -20; g.touches = () => false; let locks = 0, still = 0; const emit = g.emit.bind(g); g.emit = (e, to) => { if (e.e === 'seekerLock') locks++; emit(e, to); };
    g.action('a', { a: 'missile', x: b.x + off, z: b.z, depth: 15, ...more }); const m = g.missiles[0];
    for (let i = 0; i < 30 * 14; i++) { Object.assign(b, { y, orderY: y, v: 5 }); const { x, z, phase } = m; g.tick(1 / 30); if (phase === 1 && m.phase === 1 && m.t > 1 && Math.hypot(m.x - x, m.z - z) < 1) still++; } assert.equal(still, 0); return [locks, b.hull < 100];
  };
  assert.deepEqual(fire(-6, 400), [1, true]); assert.deepEqual(fire(-16, 180), [1, true]); assert.deepEqual(fire(-45, 300), [0, false]); assert.deepEqual(fire(-6, 1300), [0, false]);
  assert.equal(fire(-6, 400, { lock: 'b' })[0], 0); assert.equal(fire(-6, 400, { lock: 'b', seek: true })[0], 1);
});
test('two direct missile hits sink an undamaged submarine, and one does not', () => {
  for (let seed = 1; seed < 9; seed++) {
    const { g, a, b } = duel({ distance: 1500, random: seeded(seed) }); a.y = a.orderY = -20; b.thr = 1; b.v = 0;
    const fire = () => { a.missileCd = 0; g.action('a', { a: 'missile', x: b.x, z: b.z, depth: -b.y, lock: 'b' }); };
    fire(); run(g, 12); assert.ok(b.alive && b.hull < 55, `${b.hull}`);
    b.flood = 0; b.hull = Math.min(50, b.hull); fire(); run(g, 12); assert.ok(!b.alive, `${b.hull}`);
  }
});

// A torpedo homes on b, who reacts through `act(b, seconds left, torpedo, game)`. Counts the hits and events.
function attacked(n, act, { thr = 4, terrain = flat, stop } = {}) {
  let hits = 0; const seen = {};
  for (let i = 1; i <= n; i++) {
    const random = seeded(i * 7919), { g, a, b } = duel({ distance: 900, random, terrain }), v = [0, 0, 8, 15, 23, 30][thr];
    Object.assign(b, { y: -150, orderY: -150, hdg: i * 1.7, thr, v }); Object.assign(a, { y: -150, orderY: -150, thr: 1, v: 0, hdg: bearingTo(a.x, a.z, b.x, b.z) });
    g.reveal('a', 'b', 5); g.action('a', { a: 'torpedo', hdg: a.hdg, depth: 150, lock: 'b' }); g.takeEvents();
    run(g, 66, () => {
      const [t] = g.torpedoes; if (!t || stop?.(g)) return;
      const d = Math.hypot(t.x - b.x, t.y - b.y, t.z - b.z);
      act(b, t.target === 'b' ? d / Math.max(20, t.v - b.v * Math.cos(t.hdg - b.hdg)) : Infinity, t, g, d);
      for (const { ev } of g.takeEvents()) { const k = ev.e === 'ignored' ? ev.why : ev.e; seen[k] = (seen[k] ?? 0) + 1; }
    });
    if (b.hull < 100) hits++;
  }
  return { hits, seen };
}

test('a torpedo hits a submarine that does not react, and a hard turn with a change of depth at the right moment shakes it off', () => {
  for (const thr of [2, 5]) assert.equal(attacked(12, () => {}, { thr }).hits, 12);
  const dodge = (from) => (b, left) => { if (left < from) { b.rudCmd = 1; b.dive = -1; } else if (left > from + 4) { b.rudCmd = 0; b.dive = 0; } };
  const good = attacked(40, dodge(3.5)); assert.ok(good.hits < 28, `${good.hits}`); assert.ok(good.seen.shook >= 18, `${good.seen.shook}`);
  assert.ok(attacked(20, dodge(1)).hits >= 18); // too late
});

test('a decoy used early and quietly nearly always works, a late and loud one rarely, and the reason is given', () => {
  const drop = (at, quiet) => (b, left, t, g, d) => { if (t.target !== 'b') return; if (quiet && d < at + 120) b.thr = 2; if (d < at) { if (quiet) b.rudCmd = 1; if (!b.dropped) { b.dropped = true; g.action('b', { a: 'decoy' }); } } };
  const good = attacked(40, drop(350, true)), bad = attacked(40, drop(120, false), { thr: 5 });
  assert.ok(good.seen.fooled >= 30, `${good.seen.fooled}`); assert.ok((bad.seen.fooled ?? 0) <= 14, `${bad.seen.fooled}`);
  assert.ok(bad.seen.late > 3); assert.ok((good.seen.late ?? 0) + (good.seen.loud ?? 0) < 4);
});

test('rock in between makes a torpedo lose its target', () => {
  let wall = false; const terrain = { heightAt: () => -400, lineBlocked: () => wall };
  const { seen } = attacked(4, (b, left) => { if (left < 6) wall = true; }, { terrain }); wall = false;
  assert.ok(seen.shook >= 1);
});

test('a SeaScan never drives into an island, and is not let go with land in front of the tube', () => {
  const T = buildTerrain(), random = seeded(5);
  let refused = 0;
  for (let k = 0; k < 40; k++) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: T, random }), a = g.subs.get('a');
    g.time = 0;
    for (;;) { const x = (random() - 0.5) * 3000, z = (random() - 0.5) * 3000; if (T.heightAt(x, z) < -60 && Math.hypot(x, z) < 1800) { Object.assign(a, { x, z, y: -30, orderY: -30, hdg: random() * 6.28, thr: 1 }); break; } }
    let cmd = random() * 6.28;
    g.action('a', { a: 'scan' });
    if (!g.drones.length) { refused++; assert.ok(g.takeEvents().some((e) => e.ev.e === 'scanNo')); continue; }
    for (let i = 0; i < 30 * 40 && g.drones.length; i++) {
      if (i % 60 === 0) cmd += random() * 2 - 1;
      if (i === 200 && k % 3 === 0) g.action('a', { a: 'lure' });
      g.input('a', { scan: cmd, dthr: 4 }); g.tick(1 / 30);
      for (const d of g.drones) if (d.age > 3) assert.ok(d.y > T.heightAt(d.x, d.z), `${k}: ${d.y} in ${T.heightAt(d.x, d.z)}`);
    }
  }
  assert.ok(refused < 12, `${refused} refused`);
});

test('nobody knows where a boat is that comes back in practice', () => {
  const g = new Game({ players: [{ id: 'a' }], terrain: flat, random: seeded(3), practice: true }), e = g.subs.get('enemy-1');
  g.time = 0;
  g.reveal('enemy-1', 'a', 60); g.reveal('a', 'enemy-1', 60);
  g.delayed.push({ at: 1e9, viewer: 'enemy-1', target: 'a', hold: 9 });
  g.hurt(g.subs.get('a'), 1000, null, 'torpedo');
  for (let i = 0; i < 30 * 60 && !g.subs.get('a').alive; i++) { e.x = 5000; g.respawnSunk(1 / 30); }
  assert.ok(g.subs.get('a').alive);
  assert.equal(g.contacts.get('enemy-1').has('a'), false);
  assert.equal(g.contacts.get('a').size, 0);
  assert.equal(g.delayed.length, 0);
});

// Everything a match can go through, with players leaving, coming back and doing anything at any time
test('a long match with players dropping out, returning and leaving keeps every screen right', () => {
  const random = seeded(77), conn = () => ({ open: true, busy: false, filler: new Filler(), state: null, n: 0, got: {}, send(m) { m = JSON.parse(JSON.stringify(m)); this.got[m.t] = m; if (m.t === 's') this.state = this.filler.fill(m); }, close() { this.open = false; } });
  let small = 0, whole = 0, rounds = 0;
  for (let game = 0; game < 6; game++) {
    const room = new Room('TEST', () => {}), people = [];
    for (let i = 0; i < 2 + (game % 3); i++) { const c = conn(); assert.equal(room.add(c, `P${i}`), null); people.push({ c, p: c.player }); }
    room.wins = 2;
    for (const q of people) room.handle(q.p, { t: 'ready', on: true, rev: room.rev });
    room.handle(people[0].p, { t: 'start' });
    clearInterval(room.timer); room.timer = 1; // stepped by hand
    for (let i = 0; i < 30 * 700 && room.phase === 'playing'; i++) {
      if (room.game.time > 30 && random() < 0.0008) { const s = [...room.game.subs.values()].filter((q) => q.alive); if (s.length > 1) room.game.hurt(s[Math.floor(random() * s.length)], 1000, s[0].id, 'torpedo'); }
      for (const q of people) {
        if (q.left) continue;
        const r = random();
        if (q.c && r < 0.0006 && q !== people[0]) { room.disconnected(q.p, q.c); clearTimeout(q.p.dropTimer); q.c = null; } else if (!q.c && r < 0.004) { q.c = conn(); assert.equal(room.add(q.c, 'P', q.p.token), null); assert.ok(q.c.got.round); } else if (!q.c && r > 0.9995) { room.remove(q.p); q.left = true; } else if (q.c && r < 0.03) room.handle(q.p, { t: 'act', a: ['torpedo', 'missile', 'anti', 'decoy', 'ping', 'scan', 'lure', 'mine', 'repair', 'blow'][Math.floor(random() * 10)], hdg: random() * 6, depth: 60, x: random() * 2000 - 1000, z: random() * 2000 - 1000 });
        else if (q.c && r < 0.05) room.handle(q.p, { t: 'in', thr: Math.floor(random() * 6), rud: random() * 2 - 1, dive: Math.floor(random() * 3) - 1, scan: random() < 0.5 ? random() * 6 : undefined, auto: true });
        if (!room.game) break;
      }
      if (!room.game) break;
      const before = room.round; room.step(1 / 30); if (room.round !== before) rounds++;
      if (!room.game || i % 2) continue;
      room.sendSnapshots();
      if (i % 30 === 0) for (const q of people) if (q.c) {
        const want = JSON.parse(JSON.stringify(room.game.snapshotFor(q.p.id)));
        assert.deepEqual(q.c.state, want);
        whole += JSON.stringify(want).length; small += JSON.stringify(q.c.got.s).length;
      }
    }
    room.stop(); for (const p of room.players) clearTimeout(p.dropTimer);
  }
  assert.ok(rounds >= 6, `${rounds} rounds`);
  assert.ok(small < whole * 0.6, `${small} of ${whole}`);
});

// ---- nuclear missiles --------------------------------------------------------
const strike = (g, x, z) => g.action('a', { a: 'icbm', x, z });
function nukeGame(spots) {
  const g = new Game({ players: Object.keys(spots).map((id) => ({ id, name: id, color: '#fff' })), terrain: { heightAt: () => -400, lineBlocked: () => false }, random: () => 0.5 });
  g.time = 0;
  for (const [id, [x, z, depth]] of Object.entries(spots)) Object.assign(g.subs.get(id), { x, z, y: -depth, orderY: -depth, v: 0, thr: 1 });
  return g;
}
const events = (g, seconds) => { const out = []; for (let i = 0; i < seconds * 30; i++) { g.tick(1 / 30); for (const q of g.takeEvents()) out.push({ at: g.time, ...q.ev, to: q.to }); } return out; };

test('a nuclear missile: 40 seconds to get ready, 20 of flight, one a round, from 30 m, and it goes off on the surface', () => {
  const g = nukeGame({ a: [0, 0, 40], b: [0, -2000, 20] }), a = g.subs.get('a');
  strike(g, 0, -1900); assert.equal(a.bay, null, 'too deep');
  Object.assign(a, { y: -28, orderY: -28 }); strike(g, 0, -100); assert.equal(a.bay, null, 'too close to itself');
  strike(g, 0, -1900); const log = events(g, 72), at = (e, k) => log.find((q) => q.e === e && (!k || q.k === k));
  assert.ok(Math.abs(at('icbm').at - 40) < 0.1, 'leaves after 40 s'); assert.ok(Math.abs(at('bay').at - 32) < 0.1, 'the doors open for the last 8 s');
  const boom = at('boom', 'nuclear'); assert.ok(boom.at - at('icbm').at > 20 && boom.at - at('icbm').at < 22.5, `flew ${boom.at - at('icbm').at}`);
  assert.ok(boom.y === 0 && Math.hypot(boom.x, boom.z + 1900) < 5, 'on the surface, where it was aimed');
  assert.ok(log.filter((q) => q.e === 'icbm').flatMap((q) => [...q.to]).sort().join() === 'a,b', 'everyone hears it');
  assert.ok(!g.subs.get('b').alive || g.over);
  strike(g, 0, -1900); assert.equal(a.icbms, 0); assert.equal(a.bay, null);
});

test('the blast sinks near the centre, hurts out to 400 m and spares anyone below 150 m or out of reach of its shockwave', () => {
  const g = nukeGame({ a: [0, 0, 20], near: [0, -1500, 25], rim: [385, -1500, 25], out: [830, -1500, 5], low: [0, -1510, 155], top: [0, -1890, 4] });
  strike(g, 0, -1500); g.subs.get('low').thr = 1; for (let i = 0; i < 30 * 63; i++) { g.tick(1 / 30); if (g.time < 60) for (const [id, x, z, d] of [['near', 0, -1500, 25], ['rim', 385, -1500, 25], ['out', 830, -1500, 5], ['low', 0, -1510, 155], ['top', 0, -1890, 4]]) Object.assign(g.subs.get(id), { x, z, y: -d, orderY: -d, v: 0 }); }
  const hull = (id) => g.subs.get(id).hull;
  assert.equal(g.subs.get('near').alive, false); assert.ok(hull('rim') < 95 && hull('rim') > 50, `${hull('rim')}`); assert.ok(hull('top') < 95 && g.subs.get('top').alive);
  assert.equal(hull('out'), 100); assert.equal(hull('low'), 100);
});

test('satellites warn those with a mast up that bay doors are opening, and diving calls the launch off', () => {
  const g = nukeGame({ a: [0, 0, 25], up: [2000, 0, 10], down: [-2000, 0, 60] });
  strike(g, 0, -1500); assert.equal(events(g, 31).filter((q) => q.e === 'doors').length, 0, 'nothing to see before the doors move'); assert.equal(g.snapshotFor('a').me.bay, undefined);
  const log = events(g, 3).filter((q) => q.e === 'doors');
  assert.equal(log.length, 1); assert.deepEqual([...log[0].to], ['up']);
  Object.assign(g.subs.get('a'), { y: -40, orderY: -40 }); const later = events(g, 10);
  assert.ok(!later.some((q) => q.e === 'icbm')); assert.equal(g.subs.get('a').icbms, 1); assert.equal(g.subs.get('a').bay, null);
});

test('nothing shoots down a nuclear missile, and further out its wave moves boats near the surface with next to no harm', () => {
  const g = nukeGame({ a: [0, 0, 20], b: [600, -1500, 8], c: [-600, -1500, 80] }), b = g.subs.get('b'), c = g.subs.get('c');
  b.auto = true; strike(g, 0, -1500); events(g, 52); g.action('b', { a: 'anti' }); assert.equal(g.antis.length, 0);
  assert.equal(g.snapshotFor('b').ml[0].to, undefined, 'only its owner sees where it will land'); assert.ok(g.snapshotFor('a').ml[0].to);
  let roll = 0; const x = b.x, cx = c.x; for (let i = 0; i < 30 * 30; i++) { g.tick(1 / 30); roll = Math.max(roll, Math.abs(b.roll)); }
  assert.ok(b.x > x + 8, `pushed ${b.x - x}`); assert.ok(roll > 0.05, `rolled ${roll}`); assert.ok(b.hull > 94 && b.hull < 100, `${b.hull}`); assert.equal(c.hull, 100); assert.ok(Math.abs(c.x - cx) < 1);
});

test('the tidal wave hurts boats near the surface only within 300 m of the blast', () => {
  const g = nukeGame({ a: [0, 0, 20], near: [150, -1500, 4], far: [420, -1500, 4], deep: [150, -1480, 90] }), hull = (id) => g.subs.get(id).hull;
  g.tides.push({ x: 0, z: -1500, age: 0, by: 'a', hit: new Set() }); const hits = events(g, 15).filter((q) => q.e === 'hit');
  assert.deepEqual(hits.map((q) => q.k), ['tide']); assert.ok(hull('near') > 70 && hull('near') < 90, `${hull('near')}`);
  assert.equal(hull('far'), 100); assert.equal(hull('deep'), 100);
});

test('a torpedo passes a boat lying on the sea floor with its engine stopped, unless it is homing already or runs into it', () => {
  const shot = ({ thr = 1, y = -180, aside = 60, late = false, lock = 'b' }) => {
    const { g, a, b } = duel({ distance: 900, terrain: { heightAt: () => -200, lineBlocked: () => false } }), log = [], emit = g.emit.bind(g); g.emit = (e, to) => { log.push(e.e); emit(e, to); };
    Object.assign(a, { y: -170, orderY: -170 }); Object.assign(b, { x: aside, y, orderY: y, thr: late ? 2 : thr });
    g.torpedoes.length = 0; g.action('a', { a: 'torpedo', hdg: 0 }); g.torpedoes[0].lock = lock; g.torpedoes[0].cmd = 0;
    run(g, 40, () => { if (late && log.includes('homing')) b.thr = 1; if (!late) Object.assign(b, { x: aside, v: 0, thr }); });
    return { log, hull: b.hull };
  };
  const low = shot({}); assert.equal(low.hull, 100); assert.ok(!low.log.includes('homing')); assert.ok(low.log.includes('blind'), 'the shooter is told why');
  assert.ok(shot({ thr: 2 }).log.includes('homing'), 'engine running');
  assert.ok(shot({ y: -120 }).log.includes('homing'), 'high above the floor');
  assert.ok(shot({ late: true }).hull < 100, 'homing already');
});

test('silent running takes a moment, holds the boat at 1/3, and halves how far it is heard', () => {
  const { g, a, b } = duel({ distance: 1000 });
  b.thr = 2; b.v = SUB.vmax * 0.27; run(g, 5); const loud = g.passiveRange(a, b);
  g.action('b', { a: 'quiet' }); run(g, 2); assert.ok(b.quiet > 0.4 && b.quiet < 0.6);
  run(g, 3); assert.equal(b.quiet, 1);
  assert.ok(Math.abs(g.passiveRange(a, b) / loud - 0.5) < 0.03, `${g.passiveRange(a, b)} ${loud}`);
  g.input('b', { thr: 5 }); run(g, 20); assert.ok(b.v <= SUB.vmax * 0.271, `${b.v}`);
  g.action('b', { a: 'quiet' }); run(g, 30); assert.ok(b.quiet === 0 && b.v > SUB.vmax * 0.8);
});

test('silent running stops reloading and repairs until it has ended', () => {
  const { g, a } = duel({ distance: 2300 });
  g.action('a', { a: 'torpedo', hdg: Math.PI / 2 }); a.sys.engine = 20; a.sys.sonar = 20;
  g.action('a', { a: 'quiet' }); run(g, 0.1); const tubes = [...a.tubes], sys = { ...a.sys };
  run(g, 30); assert.deepEqual(a.tubes, tubes); assert.deepEqual(a.sys, sys);
  assert.equal(a.dcCd, 0); assert.equal(a.dcT, 0);
  g.action('a', { a: 'quiet' }); run(g, 2); assert.equal(a.dcT, 0);
  run(g, 2.5); assert.ok(a.dcT > 0); run(g, 23); assert.ok(a.tubes.every((t) => t === 0) && a.sys.engine === 0);
});

test('a torpedo has to come closer to find a boat that runs silent, and an emergency blow ends it', () => {
  const finds = (quiet) => {
    const { g, b } = duel({ distance: 2300 }); b.quietOn = quiet; b.quiet = quiet ? 1 : 0;
    g.action('a', { a: 'torpedo', hdg: 0 });
    for (let i = 0; i < 4000; i++) { g.tick(DT); const t = g.torpedoes[0]; if (!t) return 0; if (t.target === 'b') return Math.hypot(t.x - b.x, t.y - b.y, t.z - b.z); }
  };
  const near = finds(true), far = finds(false); assert.ok(near > 100 && near < far * 0.75, `${near} ${far}`);
  const { g, a } = duel(); g.action('a', { a: 'quiet' }); run(g, 5); g.action('a', { a: 'blow' }); assert.equal(a.quietOn, false);
});

test('the SeaScan visits every stop of its route in turn, and a plain click replaces it', () => {
  const { g } = duel({ distance: 2300 }), stops = [[300, -200], [300, 200], [-200, 300]];
  g.action('a', { a: 'scan', x: stops[0][0], z: stops[0][1] }); // the next clicks can arrive before the player sees the drone
  for (const [x, z] of stops.slice(1)) g.action('a', { a: 'scan', x, z, add: true });
  const d = g.drones[0], near = []; assert.deepEqual(g.snapshotFor('a').sd[0].way, stops.slice(1));
  for (let i = 0; i < 60 && d.goal; i += DT) { g.tick(DT); stops.forEach(([x, z], k) => { if (!near.includes(k) && Math.hypot(d.x - x, d.z - z) < 45) near.push(k); }); }
  assert.deepEqual(near, [0, 1, 2]); assert.equal(d.goal, null);
  for (let k = 0; k < 20; k++) g.action('a', { a: 'scanGo', x: 100 + k, z: 0, add: true });
  assert.equal(d.route.length, SCAN.stops - 1);
  g.action('a', { a: 'scanGo', x: -400, z: 0 }); assert.equal(d.route.length, 0); assert.equal(d.goal.x, -400);
  g.action('a', { a: 'scanGo', x: -500, z: 0, add: true }); g.input('a', { scan: 0 }); assert.ok(!d.goal && !d.route.length);
});

test('listening gives a direction and never a distance, however loud the enemy is', () => {
  for (const [distance, thr] of [[500, 5], [1200, 5], [1900, 5], [600, 3]]) {
    const { g, a, b } = duel({ distance, random: seeded(distance) }); Object.assign(b, { thr, v: SUB.vmax * [0, 0, 0.27, 0.5, 0.76, 1][thr], hdg: Math.PI / 2 });
    let heard = 0;
    run(g, 6, () => {
      const [c] = g.snapshotFor('a').c; if (!c) return;
      heard++; assert.equal(c.l, 1); assert.equal(c.y, -60);
      assert.ok(Math.abs(Math.hypot(c.x - c.ox, c.z - c.oz) - LISTEN.reach) < 1, 'the point is always as far out');
      assert.ok(Math.abs(wrapAngle(c.b - Math.atan2(b.x - a.x, a.z - b.z))) < c.w + 0.2);
      assert.deepEqual(Object.keys(c).sort(), ['b', 'k', 'l', 'n', 'ox', 'oz', 'w', 'x', 'y', 'z']);
    });
    assert.ok(heard > 30, `${distance}`);
  }
});

test('a louder enemy gives a stronger and finer bearing, and your own speed deafens you', () => {
  const at = (v) => { const { g, b } = duel({ distance: 700 }); b.v = SUB.vmax * v; b.thr = v > 0.9 ? 5 : 2; run(g, 0.3); return g.snapshotFor('a').c[0]; };
  const loud = at(1), soft = at(0.27); assert.ok(loud.n > soft.n + 0.2 && loud.w < soft.w, JSON.stringify([loud, soft]));
  const { g, a, b } = duel(); b.noise = 0.5; const range = (v, quiet) => { a.v = v; a.quiet = quiet; return g.passiveRange(a, b); };
  assert.ok(range(SUB.vmax, 0) < range(0, 0) * 0.4); assert.ok(range(0, 1) > range(0, 0) * 1.3);
});

test('a practice captain has to listen for a while before it knows where you are, unless it pings or sees you', () => {
  const { g, a, b } = duel({ distance: 1200 }); Object.assign(b, { v: SUB.vmax, thr: 5, hdg: Math.PI / 2 });
  run(g, 1); const c = g.contact('a', 'b'); assert.equal(c.level, 1); assert.ok(c.solved < 0.2);
  g.action('a', { a: 'ping' }); run(g, 2); assert.equal(c.level, 2); assert.equal(c.solved, 1); assert.ok(a.alive);
});

test('a Tomahawk climbs to the surface in its capsule, comes out there and hits from deep down', () => {
  const { g, a, b } = duel({ distance: 1800 }); Object.assign(a, { y: -110, orderY: -110 });
  g.action('a', { a: 'load' }); assert.equal(LOADS[a.load], 'tomahawk'); assert.ok(a.tubes.every((t) => t === TORPEDO.reload));
  g.action('a', { a: 'torpedo', x: b.x, z: b.z, depth: 60 }); assert.equal(g.missiles.length, 0, 'not loaded yet');
  run(g, TORPEDO.reload + 0.1); g.takeEvents(); g.action('a', { a: 'torpedo', x: b.x, z: b.z, depth: 60, lock: 'b' });
  const [m] = g.missiles; assert.equal(a.tomahawks, 3); assert.equal(g.torpedoes.length, 0);
  let out = 0, high = 0; run(g, 60, () => { if (m.phase === 0) out += DT; else if (m.phase === 1 && m.stage === 3) high = Math.max(high, m.y); });
  assert.ok(out > 5 && out < 14, `${out}`); assert.ok(high < 130, `${high}`); assert.ok(b.hull < 60, `${b.hull}`); assert.equal(a.exposed, 0);
  const evs = g.takeEvents(), told = evs.filter(({ ev }) => ev.e === 'surfaced'); assert.equal(told.length, 2);
  assert.ok(told.every(({ ev, to }) => to.has('a') === (ev.own === 'a')), 'the enemy is not told whose it is');
});

test('changing what the tubes hold can be undone at once, is refused in silent running, and the last Tomahawk brings torpedoes back', () => {
  const { g, a } = duel({ distance: 2300 }), load = () => g.action('a', { a: 'load' }), full = [0, 0, 0, 0];
  load(); run(g, 1); load(); assert.equal(LOADS[a.load], 'needle'); run(g, 1); load(); assert.equal(LOADS[a.load], 'nuketorp'); run(g, 1); load(); assert.equal(a.load, 0); assert.deepEqual(a.tubes, full);
  g.action('a', { a: 'quiet' }); load(); assert.equal(a.load, 0); g.action('a', { a: 'quiet' }); run(g, 5);
  load(); run(g, 23); for (let i = 0; i < 4; i++) g.action('a', { a: 'torpedo', x: 0, z: 1500 });
  assert.equal(g.missiles.length, 4); assert.equal(a.load, 0); load(); assert.equal(LOADS[a.load], 'needle'); load(); run(g, 23); assert.deepEqual(a.tubes, [0, 0, -1, -1]); // two nuclear torpedoes, so only two tubes load
  g.action('a', { a: 'torpedo', hdg: 0 }); assert.equal(g.torpedoes.length, 1);
});

test('a Tomahawk flies low over the sea and climbs over every island on the real map', () => {
  const random = seeded(77); let over = 0;
  for (let n = 0; n < 300; n++) {
    const p = () => { for (;;) { const x = (random() - 0.5) * 4400, z = (random() - 0.5) * 4400; if (real.heightAt(x, z) < -40 && Math.hypot(x, z) < 2300) return [x, z]; } };
    const [x0, z0] = p(), [x1, z1] = p(); if (Math.hypot(x1 - x0, z1 - z0) < TOMAHAWK.minRange) continue;
    // Close to a cliff at either end it cannot always climb in time, as with any missile
    const near = (x, z, dx, dz) => [100, 200, 300, 400].some((s) => real.heightAt(x + dx * s, z + dz * s) > 0), d = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / d, uz = (z1 - z0) / d;
    if (near(x0, z0, ux, uz) || near(x1, z1, -ux, -uz)) continue;
    const f = planCruise(x0, z0, x1, z1, 60, real); let land = 0, last = null;
    for (let t = 0; t <= f.T; t += DT) { const q = flightAt(f, t); if (real.heightAt(x0 + (x1 - x0) * q.s / d, z0 + (z1 - z0) * q.s / d) > 0) land++; if (last) assert.ok(Math.abs(q.y - last.y) < 9 && q.s >= last.s); last = q; }
    assert.equal(hitsLand(real, f, x0, z0, x1, z1), null, `${[x0, z0, x1, z1].map(Math.round)}`); assert.ok(last.y < 6); if (land) over++;
  }
  assert.ok(over > 20, `${over}`);
});

test('anti-missile missiles can shoot down a Tomahawk', () => {
  let down = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { g, a, b } = duel({ distance: 2300, random: seeded(seed * 31) }); a.y = a.orderY = -30; b.load = 1;
    g.action('b', { a: 'torpedo', x: a.x, z: a.z, depth: 30, lock: 'a' }); const [m] = g.missiles; a.auto = true; run(g, 45); if (a.hull === 100) down++;
  }
  assert.ok(down >= 10, `${down}`);
});

test('the towed array hears further and astern, holds you back, and can be cut loose', () => {
  const { g, a, b } = duel(), run = (t) => { for (let i = 0; i < t * 30; i++) g.tick(DT); };
  Object.assign(a, { x: 0, z: 0, y: -90, orderY: -90, hdg: 0, thr: 2 }); Object.assign(b, { x: 0, z: 900, y: -90, orderY: -90, thr: 2 });
  const before = g.passiveRange(a, b);
  a.sys.sonar = 100;
  g.action('a', { a: 'array' }); run(ARRAY.time + 1);
  assert.equal(a.array, 1); assert.ok(g.passiveRange(a, b) > before * 2.5); // b is astern, where the bow sonar is nearly deaf
  a.thr = 5; run(25);
  assert.ok(a.v <= THROTTLES[ARRAY.throttle].f * SUB.vmax * ARRAY.drag + 0.01);
  g.action('a', { a: 'array' }); run(2); assert.ok(a.array > 0 && a.array < 1);
  g.action('a', { a: 'array' }); assert.equal(a.array, 0); assert.ok(a.arrayCd > 0);
  g.action('a', { a: 'array' }); run(1); assert.equal(a.array, 0);
  run(20); assert.ok(a.v > SUB.vmax * 0.8);
});

test('a satellite report misses a submarine running silent below 100 m, and only then', () => {
  for (const [y, silent, found] of [[-120, true, false], [-90, true, true], [-120, false, true]]) {
    const { g, a, b } = duel({ distance: 2400 });
    Object.assign(a, { y: -15, orderY: -15 }); Object.assign(b, { y, orderY: y });
    if (silent) g.action('b', { a: 'quiet' });
    run(g, 62);
    assert.equal(!!g.contact('a', 'b').sat, found, `${y} ${silent}`);
  }
});

test('a torpedo on its wire can be steered, pulled off a decoy and sent to a place, until the wire snaps', () => {
  const { g, a } = duel({ distance: 3000 });
  g.action('a', { a: 'torpedo', hdg: 0, depth: 60 }); run(g, 4);
  const [t] = g.torpedoes; assert.ok(t.wire); assert.ok(g.snapshotFor('a').tp[0].wr > 500); assert.equal(g.snapshotFor('b').tp.find((q) => q.wr), undefined);
  t.decoy = { spent: false, life: 9, age: 2, x: 0, y: -60, z: -900 };
  g.input('a', { fish: t.id, frud: 1, fdive: -1 }); run(g, 2);
  assert.equal(t.decoy, null); assert.ok(t.hdg > 0.5); assert.ok(t.y < -65);
  g.input('a', {}); const h = t.hdg; run(g, 1.5); assert.ok(Math.abs(wrapAngle(t.hdg - h)) < 0.05); // holds its new course
  const to = { x: t.x - 600, z: t.z }; let near = 1e9;
  g.action('a', { a: 'guide', i: t.id, ...to }); run(g, 20, () => { near = Math.min(near, Math.hypot(t.x - to.x, t.z - to.z)); }); assert.ok(near < 15, near);
  g.input('b', { fish: t.id, frud: 1 }); const was = t.hdg; run(g, 0.5); assert.ok(Math.abs(wrapAngle(t.hdg - was)) < 0.1); // nobody else can
  g.input('a', { thr: 5 }); run(g, 14);
  assert.equal(t.wire, false); assert.ok(g.takeEvents().some((e) => e.ev.e === 'wireCut' && e.to.has('a')));
});

test('a wired torpedo follows a target that its shooter keeps in sight', () => {
  const { g, b } = duel({ distance: 1800 });
  Object.assign(b, { thr: 3, v: 8, y: -120, orderY: -120 });
  g.action('a', { a: 'torpedo', hdg: 0, depth: 60, lock: 'b' });
  run(g, 45, () => { g.reveal('a', 'b', 1); });
  assert.ok(b.hull < SUB.hull);
});

test('a silent submarine with its engine stopped is only detected within 80 m', () => {
  for (const [d, silent, level] of [[95, true, 0], [70, true, 2], [200, false, 2]]) {
    const { g, a, b } = duel({ distance: d + 300 });
    Object.assign(a, { x: 0, z: 0, thr: 1, v: 0 }); Object.assign(b, { x: d, z: 0, thr: 1, v: 0, hdg: 0 });
    if (silent) { b.quietOn = true; b.quiet = 1; }
    run(g, 6);
    assert.equal(g.contact('a', 'b').level, level, `${d} ${silent}`);
  }
  const { g, a, b } = duel({ distance: 600 }); g.action('a', { a: 'ping' });
  const e = g.takeEvents().find((q) => q.ev.e === 'ping'); assert.equal(e.ev.sh.length, 1); assert.ok(a && b);
});

test('whales and ships sound like submarines until they are identified, and cannot be mistaken afterwards', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: real, random: seeded(5), traffic: true });
  g.time = 0;
  assert.equal(g.traffic.filter((q) => q.kind === 'ship').length, 2); assert.equal(g.traffic.filter((q) => q.kind === 'whale').length, 4);
  const a = g.subs.get('a'), ship = g.traffic.find((q) => q.kind === 'ship');
  Object.assign(g.subs.get('b'), { x: -a.x, z: -a.z });
  run(g, 1);
  Object.assign(ship, { x: a.x * 0.7, z: a.z * 0.7, hdg: 0 }); a.v = 0; a.thr = 1;
  let c; run(g, 8, () => { c = g.snapshotFor('a').c.find((q) => q.k === ship.heard.get('a').key) ?? c; });
  assert.ok(c); assert.equal(c.id, undefined); assert.equal(c.l, 1); assert.ok(Number.isFinite(c.b)); assert.equal(c.kind, undefined);
  Object.assign(ship, { x: a.x * 0.9, z: a.z * 0.9 }); run(g, 1);
  assert.equal(g.snapshotFor('a').c.find((q) => q.k === ship.heard.get('a').key).id, 'ship');
  assert.ok(!g.snapshotFor('b').c.some((q) => q.id));
  run(g, 400); // they keep clear of the ground, and new ships come
  for (const q of g.traffic) { assert.ok([q.x, q.y, q.z, q.hdg].every(Number.isFinite)); assert.ok(g.terrain.heightAt(q.x, q.z) < q.y - 5 || q.kind === 'ship', `${q.kind} ${q.y} ${g.terrain.heightAt(q.x, q.z)}`); if (q.kind === 'ship') assert.ok(g.terrain.heightAt(q.x, q.z) < -12); }
});

test('a torpedo that runs into a ship goes off, and a submarine under one is pressed down', () => {
  const { g, a } = duel({ distance: 2500 });
  g.traffic = [{ id: 99, kind: 'ship', x: 0, y: 0, z: -500, hdg: Math.PI / 2, v: 0.001, left: 1e6, noise: 0.5, known: new Set(), heard: new Map(), ...whole() }];
  Object.assign(a, { y: -9, orderY: -9 });
  g.action('a', { a: 'torpedo', hdg: 0, depth: 6 }); run(g, 14); assert.equal(g.torpedoes.length, 0); assert.equal(g.traffic.length >= 1, true);
  Object.assign(a, { x: 0, z: -500, y: -12, orderY: -7 }); run(g, 6); assert.ok(a.hull < SUB.hull); assert.ok(a.y < -15);
});

test('a Tomahawk climbs once, stays level and dives once, even over islands', () => {
  const isles = { heightAt: (x) => (x > 900 && x < 1100 ? 120 : x > 1500 && x < 1600 ? 70 : -100) };
  for (const land of [flat, isles]) {
    const f = planCruise(0, 0, 2600, 0, 60, land); let last = null, way = 0, turns = 0;
    for (let t = 0; t <= f.T; t += DT) { const { y } = flightAt(f, t), d = last === null || Math.abs(y - last) < 0.01 ? 0 : Math.sign(y - last); if (d && d !== way) { turns++; way = d; } last = y; }
    assert.equal(turns, 2);
  }
});

test('a Tomahawk fired at a spot locks on to a surfaced boat within 800 m, one at periscope depth within 300 m, and a deeper one only once it is in the sea close by', () => {
  for (const [y, off, hit, far = 2600] of [[-5, 600, true], [-5, 1000, false], [-16, 240, true], [-16, 450, false], [-30, 150, false], [-30, 110, true, 1500], [-30, 320, false, 1500]]) {
    const { g, a, b } = duel({ distance: 2300 }); a.load = 1;
    Object.assign(b, { x: off, z: a.z - 1500, y, orderY: y, v: 0, thr: 1, hdg: 1 });
    g.action('a', { a: 'torpedo', x: 0, z: a.z - far }); let homed = false;
    run(g, 50, () => { homed ||= !!g.missiles[0]?.homing; });
    assert.equal(homed, hit, `${y} ${off}`); assert.equal(b.hull < 60, hit, `${y} ${off} ${b.hull}`);
  }
});

test('a Tomahawk sent at a locked target follows it when it turns away, but not deeper than it can dive', () => {
  for (const [y, hit] of [[-20, true], [-58, true], [-90, false], [-160, false]]) {
    const { g, a, b } = duel({ distance: 1800 }); a.load = 1; Object.assign(b, { y, orderY: y, hdg: 1, v: 8, thr: 4 });
    g.action('a', { a: 'torpedo', x: b.x + 300, z: b.z, depth: -y, lock: 'b' }); const m = g.missiles[0]; let turned = false, low = 0;
    run(g, 50, () => { if (g.time < 12) b.rudCmd = 1; else b.rudCmd = 0; turned ||= !!m.homing; low = Math.min(low, m.y); });
    assert.equal(turned, hit); assert.equal(b.hull < 60, hit, `${y} ${b.hull}`); assert.ok(low > -61, `${low}`);
  }
});

test('nobody learns which kind of nuclear missile is coming, and boats without a mast up only hear it', () => {
  for (const deep of [false, true]) {
    const g = nukeGame({ a: [0, 0, 20], up: [2000, 0, 10], down: [-2000, 0, 60] }); g.action('a', { a: 'icbm', x: 0, z: -1500, deep }); const log = events(g, 41);
    const of = (id, e) => log.filter((q) => q.e === e && q.to?.has(id)); assert.equal(of('up', 'icbm')[0].own, 'a'); assert.ok(!('dp' in of('up', 'icbm')[0]));
    assert.equal(of('down', 'doors').length, 0); assert.deepEqual(Object.keys(of('down', 'icbm')[0]).filter((k) => !['to', 'at'].includes(k)), ['e', 'x', 'y', 'z']);
    events(g, 3); const seen = (id) => g.snapshotFor(id).ml.filter((m) => m.b); assert.equal(seen('up').length, 1); assert.equal(seen('up')[0].dp, undefined); assert.ok(Math.abs(seen('up')[0].left - 16) < 1.5, `${seen('up')[0].left}`); assert.equal(seen('down').length, 0);
    assert.equal(g.contact('up', 'a').level, 2); assert.notEqual(g.contact('down', 'a').level, 2);
  }
});

test('a Tomahawk leaves the tube running ahead, curves up smoothly and lights its booster before it breaks the surface', () => {
  for (const [y, x, z] of [[-110, 0, -1500], [-20, 0, -1500], [-5, 0, 2300], [-60, 1500, 1500]]) {
    const { g, a } = duel({ distance: 1000 }); Object.assign(a, { y, orderY: y, load: 1 });
    g.action('a', { a: 'torpedo', x: a.x + x, z: a.z + z }); const [m] = g.missiles, stages = [0], way = { h: m.hdg, p: m.pitch };
    run(g, 40, () => {
      if (m.dead || m.phase === 2) return;
      if (stages.at(-1) !== m.stage) stages.push(m.stage);
      assert.ok(Math.abs(m.pitch - way.p) < 0.09, `pitch ${way.p} ${m.pitch} at ${m.stage} ${m.t}`); assert.ok(Math.abs(wrapAngle(m.hdg - way.h)) < 0.09, `heading ${m.stage}`); way.h = m.hdg; way.p = m.pitch;
    });
    assert.deepEqual(stages, [0, 5, 2, 6, 3], `${y}`);
  }
});

const leadOn = (a, b) => { let x = b.x, z = b.z; for (let i = 0; i < 6; i++) { const q = needleTime(Math.hypot(x - a.x, z - a.z), wrapAngle(bearingTo(a.x, a.z, x, z) - a.hdg)); x = b.x + Math.sin(b.hdg) * b.v * q; z = b.z - Math.cos(b.hdg) * b.v * q; } return { x, y: b.y, z, hdg: bearingTo(a.x, a.z, x, z) }; };
test('a Needle points itself, lights its rocket and runs dead straight past boats and decoys', () => {
  const { g, a, b } = duel({ distance: 1500 }); a.load = LOADS.indexOf('needle'); Object.assign(b, { v: 0, thr: 1, x: a.x + 60, z: a.z - 700, y: -60, orderY: -60 });
  g.action('a', { a: 'torpedo', hdg: 0.3, x: a.x + 300, y: -110, z: a.z - 970, lock: 'b' }); const [t] = g.torpedoes; assert.ok(!t.wire);
  run(g, HOLD.tube + 0.1); assert.ok(!t.lit && t.v < 25); assert.equal(g.snapshotFor('a').tp[0].nd, 1);
  run(g, 2.5); assert.ok(t.lit && t.v > 100); assert.equal(g.snapshotFor('a').tp[0].nd, 2);
  const h = t.hdg, p = t.pitch; let near = 1e9; assert.ok(p < 0);
  run(g, 7, () => { if (!t.dead) { near = Math.min(near, Math.hypot(t.x - a.x - 300, t.y + 110, t.z - a.z + 970)); assert.ok(Math.abs(wrapAngle(t.hdg - h)) < 1e-6 && Math.abs(t.pitch - p) < 1e-6); } });
  assert.ok(near < 12, `${near}`); assert.equal(b.hull, SUB.hull);
});

test('a Needle hits a boat that keeps going straight, warns it, and misses one that turns away', () => {
  let straight = 0, dodged = 0, told = 0;
  for (let n = 0; n < 60; n++) for (const dodge of [false, true]) {
    const { g, a, b } = duel({ distance: 1200, random: seeded(n * 53 + 7) }); a.load = LOADS.indexOf('needle'); Object.assign(b, { hdg: n, thr: 5, v: SUB.vmax, y: -110, orderY: -110 });
    g.action('a', { a: 'torpedo', depth: 110, lock: 'b', ...leadOn(a, b) }); const [t] = g.torpedoes; let heard = false;
    run(g, 20, () => { heard ||= t.target === 'b'; if (heard && dodge) { g.input('b', { thr: 5, rud: 1 }); b.orderY = -200; } else g.input('b', { thr: 5 }); });
    if (heard) told++; if (b.hull < 100) dodge ? dodged++ : straight++;
  }
  assert.ok(straight > 45, `${straight}`); assert.ok(dodged < 28, `${dodged}`); assert.ok(told > 100, `${told}`);
});

test('the guidance wire runs out after 800 m, and then a decoy can fool the torpedo', () => {
  const { g, a } = duel({ distance: 3000 }); g.action('a', { a: 'torpedo', hdg: 0, depth: 60 }); const [t] = g.torpedoes; let end = 0, ended = 0;
  run(g, 25, () => { if (!t.wire && !end) end = t.run; ended += g.takeEvents().filter((e) => e.ev.e === 'wireCut' && e.ev.end).length; });
  assert.ok(end >= 800 && end < 805, `${end}`); assert.equal(ended, 1); assert.ok(!t.dead);
  g.input('a', { fish: t.id, frud: 1 }); const h = t.hdg; run(g, 1); assert.ok(Math.abs(wrapAngle(t.hdg - h)) < 0.05);
});

test('a whale gives itself away with a sonar pulse now and then, and jumps', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: real, random: seeded(8), traffic: true }); g.time = 0;
  const w = g.traffic.find((q) => q.kind === 'whale'), a = g.subs.get('a'); g.traffic = [w]; Object.assign(a, { x: w.x + 1200, z: w.z });
  w.pulse = 1; run(g, 0.5); assert.ok(!g.snapshotFor('a').tr.some((q) => q.pl)); run(g, 1); assert.equal(g.snapshotFor('a').tr[0].pl, 1); assert.ok(g.takeEvents().some((e) => e.ev.e === 'whalePulse' && e.to.has('a')));
  run(g, 14); assert.ok(!g.snapshotFor('a').tr.some((q) => q.pl));
  let high = -99, spouts = 0; run(g, 500, () => { high = Math.max(high, w.y); spouts += g.takeEvents().filter((e) => e.ev.e === 'spout').length; assert.ok(Number.isFinite(w.x + w.y + w.z)); });
  assert.ok(high > 2 && high < 9, `${high}`); assert.ok(spouts > 4 && spouts < 40, `${spouts}`);
});

test('a whale takes three breaths and dives with its tail up, and while one jumps everyone is told how long it has been in the air', () => {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: real, random: seeded(8), traffic: true }); g.time = 0;
  const w = g.traffic.find((q) => q.kind === 'whale'), a = g.subs.get('a'); g.traffic = [w]; Object.assign(a, { x: w.x + 900, z: w.z }); let steep = 0, air = 0, told = [];
  Object.assign(w, { x: 0, y: -8, z: 0, air: -0.1, run: 0, gap: 3, breaths: 3 }); g.terrain = { ...real, heightAt: () => -200 };
  run(g, 60, () => { steep = Math.min(steep, w.pitch); for (const { ev } of g.takeEvents()) if (ev.e === 'spout') told.push(ev.i); });
  assert.deepEqual(told, [w.id, w.id, w.id]); assert.ok(steep < -0.8, `${steep}`); assert.ok(w.air > 0);
  Object.assign(w, { y: -24, pitch: 0, air: -0.1, run: 1 }); let slaps = 0;
  run(g, 20, () => { Object.assign(a, { x: w.x + 700, z: w.z }); const q = g.snapshotFor('a').tr.find((o) => o.i === w.id); assert.equal(q.lp !== undefined, w.leap !== null); air = Math.max(air, q.lp ?? 0); slaps += g.takeEvents().filter((e) => e.ev.e === 'slap').length; });
  assert.equal(slaps, 1); assert.ok(air > 1.8 && air < 3, `${air}`);
});

test('two decoys are ready at a time, three seconds apart, and 14 seconds after the last one both are again', () => {
  const { g, b } = duel(), at = []; let on = true;
  const go = (s) => run(g, s, () => { const n = g.decoys.at(-1)?.id; if (on) g.action('b', { a: 'decoy' }); if (g.decoys.length && g.decoys.at(-1).id !== n) at.push(g.time); });
  go(36); const gaps = at.slice(1).map((q, i) => Math.round((q - at[i]) * 10) / 10); assert.deepEqual(gaps, [3, 14, 3, 14]);
  on = false; go(15); assert.equal(b.decoyUp, 2); on = true; go(0.1); on = false; assert.equal(b.decoyUp, 1); assert.deepEqual(g.snapshotFor('b').me.dq[0], 1); // only one used: it is back all the same
  go(13.5); assert.equal(b.decoyUp, 1); assert.equal(b.decoyCd, 0); go(0.6); assert.equal(b.decoyUp, 2); assert.equal(b.decoys, Infinity);
});
