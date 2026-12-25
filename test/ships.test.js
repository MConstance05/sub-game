import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { TRAFFIC } from '../src/sim/constants.js';
import { hitShip, shipAt, inShip } from '../src/sim/shipwreck.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function sea(d = 900) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded(11), traffic: true }); g.time = 0;
  const q = g.traffic.find((o) => o.kind === 'ship'), a = g.subs.get('a'); g.traffic = [q]; Object.assign(q, { x: 0, z: 0, hdg: 0, left: 4000 });
  Object.assign(a, { x: d, y: -20, z: 0, hdg: -Math.PI / 2, orderY: -20, v: 0, thr: 0 }); Object.assign(g.subs.get('b'), { x: -2500, z: 2000 });
  return { g, q, a };
}
const run = (g, s, f) => { for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); f?.(); } };
const events = (g) => g.takeEvents().map((e) => e.ev);

test('a torpedo fired at a cargo ship finds it and floods it on that side', () => {
  const { g, q, a } = sea(); q.known.add('a'); q.v = TRAFFIC.ship.speed;
  g.action('a', { a: 'torpedo', hdg: -Math.PI / 2, depth: 20, lock: `f${q.id}` });
  let seen = []; run(g, 60, () => seen.push(...events(g)));
  assert.ok(seen.some((e) => e.e === 'shipHit' && e.own === 'a')); assert.equal(q.hits.length, 1); assert.equal(q.hull, 66);
  assert.ok(q.hits[0][0] > 0, 'hit from the east while it heads north: the starboard side'); assert.ok(q.roll > 0.02, `${q.roll}`); assert.ok(q.y < -0.5 && !q.lost);
  run(g, 200); assert.ok(!q.lost, 'one torpedo does not sink it');
  a.x = 900; const s = g.snapshotFor('a').tr[0]; assert.equal(s.hl, 66); assert.equal(s.ht.length, 1);
});
test('two torpedoes near the same place break its back, and it goes to the bottom', () => {
  const { g, q } = sea(); for (const z of [5, -12]) hitShip(g, q, { x: 14, y: -6, z }, 'torpedo', 'a');
  assert.ok(q.cut !== null && q.lost); let seen = []; run(g, 240, () => seen.push(...events(g)));
  assert.ok(q.down, `${q.y}`); assert.ok(q.y < -280 && q.y > -300); assert.ok(seen.some((e) => e.e === 'shipSunk' && e.own === 'a'));
});
test('hit forward it goes down by the bow, hit aft by the stern', () => {
  for (const k of [-1, 1]) { const { g, q } = sea(); for (const z of [80, 50, 82]) hitShip(g, q, { x: 14, y: -6, z: z * k }, 'torpedo', 'a'); let low = 0; run(g, 80, () => { low = k < 0 ? Math.min(low, q.pitch) : Math.max(low, q.pitch); }); assert.ok(Math.abs(low) > 0.2 && Math.abs(low) < 1, `${k} ${low}`); }
});
test('a missile lands on the deck, burns, and does not go through', () => {
  const { g, q, a } = sea(1200); q.known.add('a'); q.v = 0; a.y = a.orderY = -10;
  g.action('a', { a: 'missile', x: 0, z: 0, depth: 6, lock: `f${q.id}` }); run(g, 30); assert.equal(q.hits.length, 1); assert.equal(q.hits[0][4], 1); assert.ok(q.fire > 0.2);
});
test('where the ship is solid', () => {
  const { g, q } = sea(); assert.ok(shipAt(g, { x: 5, y: 10, z: 0 })); assert.ok(!shipAt(g, { x: 5, y: 40, z: 0 })); assert.ok(!shipAt(g, { x: 5, y: -14, z: 0 })); assert.ok(!shipAt(g, { x: 20, y: 0, z: 0 }));
  assert.equal(inShip(q, { x: 3, y: 0, z: 40 }).z, 40);
});
