// What a nuclear blast on the surface does to ships, aircraft and boats near the surface: the blast itself, and the shockwave that runs on beyond it
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { ICBM, JET } from '../src/sim/constants.js';
import { FLEET } from '../src/sim/rules.js';
import { shipHarm, shockHarm, hullGap, moveShocks } from '../src/sim/surfaceblast.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sea = { heightAt: () => -400, lineBlocked: () => false }, S = ICBM.shock;
const game = () => new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(5), traffic: true, cargo: 1, fleet: { ...FLEET.usual, count: 1, escorts: 1 } });
const pick = { cargo: (o) => !o.war, destroyer: (o) => o.war && o.cls !== 'carrier', carrier: (o) => o.cls === 'carrier' };
function hit(kind, x, z) {
  const g = game(), q = g.traffic.find((o) => o.kind === 'ship' && pick[kind](o)); g.traffic = [q]; Object.assign(q, { x: 0, z: 0, hdg: 0, v: 0 });
  for (const s of g.subs.values()) Object.assign(s, { x: 3000, z: 3000, y: -300 });
  g.nuclear({ x, y: 0, z, owner: 'a' }, -400); const first = q.hull; for (let i = 0; i < 90; i++) moveShocks(g, 1 / 30); return { q, first, after: q.hull, g };
}

test('a ship loses less the further off it is, without a step at the edge of the blast', () => {
  for (const carrier of [false, true]) { let was = 100; for (let d = 0; d <= 900; d += 5) { const h = shipHarm(d, carrier); assert.ok(h <= was + 1e-9 && h >= 0, `${d}`); was = h; } assert.equal(was, 0); }
  assert.ok(shipHarm(ICBM.radius) - shipHarm(ICBM.radius + 1) < 10); assert.equal(shipHarm(S.reach), 0);
});
test('every ship goes down within 300 m of its side, is badly hurt at 390 m, and only scratched by the shockwave', () => {
  for (const kind of ['cargo', 'destroyer', 'carrier']) {
    const at = (d) => { const T = hit(kind, 5000, 0).q, wide = 5000 - hullGap(T, { x: 5000, z: 0 }); return hit(kind, d + wide, 0); };
    assert.ok(at(290).q.lost, kind); const near = at(390); assert.ok(!near.q.lost && near.first < 80 && near.first > 30, `${kind} ${near.first}`);
    const far = at(500); assert.equal(far.first, 100); assert.ok(far.after < 95 && far.after > 70, `${kind} ${far.after}`); assert.equal(at(810).after, 100);
  }
});
test('the distance counts from the nearest part of the ship, not from its middle', () => {
  const { q } = hit('carrier', 5000, 0); assert.ok(hullGap(q, { x: 0, z: -400 }) < 260); assert.equal(hullGap(q, { x: 0, z: 0 }), 0);
  assert.ok(hit('carrier', 0, -400).q.lost);
});
test('the shockwave takes its time, and passes each ship once', () => {
  const { q, g } = hit('destroyer', 5000, 0); g.shocks.length = 0; q.hull = 100; g.nuclear({ x: 600, y: 0, z: 0, owner: 'a' }, -400);
  const hulls = new Set(); let when = 0; for (let i = 1; i <= 90; i++) { moveShocks(g, 1 / 30); hulls.add(q.hull); if (!when && q.hull < 100) when = i / 30; }
  assert.equal(hulls.size, 2); assert.ok(Math.abs(when - (hullGap(q, { x: 600, z: 0 }) - S.from) / S.speed) < 0.1, `${when}`); assert.equal(g.shocks.length, 0);
});
test('it does a little to a boat at the surface and nothing to one that is deep', () => {
  assert.ok(shockHarm(410, 0) > 8 && shockHarm(410, 0) < 13); assert.equal(shockHarm(410, S.deep), 0); assert.equal(shockHarm(S.reach, 0), 0); assert.equal(shockHarm(300, 0), 0);
  const g = game(), [a, b] = [...g.subs.values()]; g.traffic = []; Object.assign(a, { x: 3000, z: 0 }); for (const [y, least, most] of [[-4, 88, 99], [-60, 100, 100]]) { Object.assign(b, { x: 450, z: 0, y, hull: 100 }); g.nuclear({ x: 0, y: 0, z: 0, owner: 'a' }, -400); for (let i = 0; i < 90; i++) moveShocks(g, 1 / 30); assert.ok(b.hull >= least && b.hull <= most, `${y}: ${b.hull}`); }
});
test('aircraft beyond the blast are hurt, not brought down', () => {
  const g = game(); g.traffic = []; for (const s of g.subs.values()) Object.assign(s, { x: 3000, z: 3000 }); g.aircraft.length = 0;
  const heli = (id, x) => ({ id, kind: 'heli', owner: 'b', x, y: 60, z: 0, hdg: 0, v: 0, state: 'hold' }), near = heli(901, 200), mid = heli(902, 500), far = heli(903, 900); g.aircraft.push(near, mid, far);
  g.nuclear({ x: 0, y: 0, z: 0, owner: 'a' }, -400); for (let i = 0; i < 90; i++) moveShocks(g, 1 / 30);
  assert.equal(near.state, 'fall'); assert.equal(mid.state, 'hold'); assert.ok(mid.hp < 90 && mid.hp > 20, `${mid.hp}`); assert.ok((far.hp ?? 100) === 100);
});
test('you cannot fire one so close that it hurts you, and jets on your side keep clear', () => { assert.ok(ICBM.minRange > ICBM.radius + 60); assert.ok(JET.nuke.safe > S.reach); });
