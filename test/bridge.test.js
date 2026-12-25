import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { WARSHIP, PRACTICE } from '../src/sim/constants.js';

const sea = { heightAt: () => -400, lineBlocked: () => false };
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function sail({ seed = 4, ground = sea, foe, ...more } = {}) {
  const g = new Game({ players: [{ id: 'a', craft: 'destroyer' }, { id: 'b', craft: foe }], terrain: ground, random: rng(seed), ...more }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), q = a.ship; Object.assign(q, { x: 0, z: 0, hdg: 0, v: 0 }); a.thr = 1; if (!b.ship) Object.assign(b, { x: 0, z: -900, y: -60, orderY: -60, hdg: 0, v: 0, thr: 1 }); else Object.assign(b.ship, { x: 0, z: -900, hdg: 0, v: 0 }), (b.thr = 1);
  return { g, a, b, q, run(s, each) { const all = []; for (let i = 0; i < s * 30; i++) { each?.(); g.tick(1 / 30); all.push(...g.takeEvents().map((e) => ({ ...e.ev, to: e.to }))); } return all; } };
}
const has = (l, e) => l.some((o) => o.e === e);

test('a captain steers the ship, and it stops short of land', () => {
  const { g, a, q, run } = sail(); g.input('a', { thr: 5, rud: 1 }); run(40); assert.ok(q.v > 10, `${q.v}`); assert.ok(Math.abs(q.hdg) > 0.8); assert.ok(Math.hypot(a.x - q.x, a.z - q.z) < 1);
  g.input('a', { thr: 0, rud: 0 }); run(60); assert.ok(q.v < -1);
  const t = sail({ ground: { heightAt: (x, z) => (z < -400 ? 5 : -300), lineBlocked: () => false } }); t.g.input('a', { thr: 5, rud: 0 }); const seen = t.run(90); assert.ok(has(seen, 'bump')); assert.ok(t.q.z > -340); assert.ok(t.q.hull > 60);
  t.g.input('a', { thr: 0 }); const z = t.q.z; t.run(30); assert.ok(t.q.z > z + 15, 'it can back off');
});
test('everyone else sees a ship, never a submarine, and only once they know of it', () => {
  const { g, a, b, run } = sail(); Object.assign(b, { z: -2400, y: -200, orderY: -200 }); run(3); let s = g.snapshotFor('b'); assert.ok(!s.c.some((c) => c.k === 'a')); assert.ok(!s.tr.some((q) => q.cp));
  Object.assign(b, { z: -500, y: -14, orderY: -14 }); const seen = run(3); s = g.snapshotFor('b'); assert.ok(seen.some((e) => e.e === 'known' && e.cp === 'a')); assert.equal(s.tr.find((q) => q.w).cp, 'a'); assert.ok(!s.c.some((c) => c.k === 'a'));
  const me = g.snapshotFor('a').me; assert.equal(me.wd.i, a.ship.id); assert.equal(me.wd.rk, WARSHIP.rocket.count); assert.equal(me.hc, 1);
});
test('torpedoes go over the side close by and on rockets further off, and find what they were sent at', () => {
  let hits = 0;
  for (let k = 0; k < 12; k++) {
    const { g, b, run } = sail({ seed: k + 1 }); b.z = k % 2 ? -1300 : -430; g.reveal('a', 'b', 60); g.action('a', { a: 'torpedo', x: b.x, z: b.z, depth: 60, lock: 'b' });
    const seen = run(60); assert.ok(has(seen, k % 2 ? 'asroc' : 'warTube'), `${k}`); if (seen.some((e) => e.e === 'hit' && e.by === 'a')) hits++;
  }
  assert.ok(hits >= 4, `${hits} of 12`);
  const { g, run } = sail(); for (let i = 0; i < 4; i++) { g.action('a', { a: 'torpedo', x: 0, z: -400 }); run(21); } assert.ok(g.torpedoes.length <= WARSHIP.torpedo.most);
});
test('the gun hits what is on the surface and nothing under it', () => {
  const { g, b, run } = sail(); Object.assign(b, { y: -5, orderY: -5 }); run(1); g.input('a', { gun: { x: 0, z: -900, lock: 'b' } }); const seen = run(30, () => { b.y = b.orderY = -5; }); assert.ok(has(seen, 'gun')); assert.ok(b.hull < 90, `${b.hull}`);
  g.input('a', {}); run(3); assert.ok(!has(run(6), 'gun'), 'it stops when told');
  const d = sail(); d.g.input('a', { gun: { x: 0, z: -900 } }); d.run(30); assert.equal(d.b.hull, 100);
});
test('three torpedoes sink it, whoever fired gets it, and the round is over', () => {
  const { g, a, b, q, run } = sail(); a.auto = false; Object.assign(q, { tows: 0, baits: 0 }); const all = [];
  for (let i = 0; i < 6 && a.alive; i++) { g.traffic[0].known.add('b'); Object.assign(b, { x: 0, z: -600, hdg: Math.PI, y: -30, orderY: -30 }); b.tubes = b.tubes.map(() => 0); g.action('b', { a: 'torpedo', hdg: Math.PI, depth: 10, lock: `f${q.id}` }); all.push(...run(30)); }
  assert.equal(a.alive, false); const s = all.find((e) => e.e === 'sunk'); assert.equal(s.id, 'a'); assert.equal(s.by, 'b'); assert.equal(s.ship, q.id); assert.equal(g.over.winner, 'b');
});
test('two destroyers can fight each other', () => {
  const { g, b, run } = sail({ foe: 'destroyer' }); run(2); const s = g.snapshotFor('a'), t = s.tr.find((q) => q.cp === 'b'); assert.ok(t); g.input('a', { gun: { x: 0, z: -900, lock: `f${t.i}` } }); g.action('a', { a: 'torpedo', x: t.x, z: t.z, lock: `f${t.i}` }); const seen = run(70);
  assert.ok(seen.some((e) => e.e === 'shipHit' && e.i === t.i && e.k === 'gun')); assert.ok(b.hull < 90, `${b.hull}`); assert.ok(!seen.some((e) => e.e === 'shipHit' && e.i !== t.i));
});
test('noisemakers, rockets and the helicopter go when the captain says so', () => {
  const { g, a, b, q, run } = sail(); g.input('a', { auto: false }); q.tows = 0; q.known.add('b'); Object.assign(b, { z: -700, hdg: Math.PI, y: -30, orderY: -30 }); g.action('b', { a: 'torpedo', hdg: Math.PI, depth: 10, lock: `f${q.id}` }); run(8); assert.equal(q.baits, WARSHIP.bait.count); assert.equal(g.snapshotFor('a').tp.find((t) => t.hm)?.o, 0);
  g.action('a', { a: 'decoy' }); assert.equal(q.baits, WARSHIP.bait.count - 1); g.action('a', { a: 'salvo' }); assert.equal(q.salvos, WARSHIP.salvo.count - 1);
  g.action('a', { a: 'heli', x: 600, z: 200 }); run(40); const h = g.snapshotFor('a').ac.find((o) => o.o); assert.ok(h && h.left > 0); assert.ok(h.y > 18); void a;
});
test('practice enemies hunt a destroyer, and a new one comes after it is sunk', () => {
  const terrain = buildTerrain(); let struck = 0, fired = 0;
  for (let k = 0; k < 3; k++) {
    const g = new Game({ players: [{ id: 'a', craft: 'destroyer' }], terrain, random: rng(k + 7), practice: true, traffic: true }); const a = g.subs.get('a'); g.input('a', { thr: 3, auto: true });
    for (let i = 0; i < 30 * 200; i++) { g.tick(1 / 30); for (const { ev } of g.takeEvents()) { if (ev.e === 'shipHit' && ev.i === a.ship?.id) struck++; if ((ev.e === 'launch' || ev.e === 'missile') && ev.own !== 'a') fired++; } }
    if (k) continue; g.scuttle('a'); assert.equal(a.alive, false); for (let i = 0; i < 30 * (PRACTICE.respawn + 1); i++) g.tick(1 / 30); const n = g.subs.get('a'); assert.ok(n.alive && n.ship && !n.ship.lost);
  }
  assert.ok(fired >= 3, `fired ${fired}`); assert.ok(struck >= 1, `struck ${struck}`);
});
test('the gun can also be fired at a cargo ship', () => {
  const g = new Game({ players: [{ id: 'a', craft: 'destroyer' }], terrain: sea, random: rng(3), practice: true, traffic: true }); g.time = 0; const a = g.subs.get('a'), c = g.traffic.find((q) => q.kind === 'ship' && !q.war); assert.ok(c);
  for (const o of [...g.subs.keys()]) if (o !== 'a') g.subs.delete(o); Object.assign(a.ship, { x: c.x + 700, z: c.z, v: 0, hdg: 0 }); c.known.add('a'); a.thr = 1; g.input('a', { gun: { x: c.x, z: c.z, lock: `f${c.id}` } });
  for (let i = 0; i < 30 * 40; i++) g.tick(1 / 30); assert.ok(c.hull < 100, `${c.hull}`);
});
