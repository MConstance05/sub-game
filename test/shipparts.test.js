import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { WARSHIP } from '../src/sim/constants.js';
import { addWarship, padHit, ciwsOf, cellsOf } from '../src/sim/warship.js';
import { hitShip, waveHit, shipSeen } from '../src/sim/shipwreck.js';
import { works, partNo, riddle, partsSeen } from '../src/sim/shipparts.js';
import { Slimmer, Filler } from '../src/net/slim.js';

const sea = { heightAt: () => -400, lineBlocked: () => false };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function meet(seed = 3) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(seed), traffic: false, war: true }); g.traffic = []; g.time = 0;
  const q = addWarship(g); Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 }); let n = 0; for (const s of g.subs.values()) Object.assign(s, { x: 2300, z: 2300 - 400 * n++, y: -200, orderY: -200, thr: 1, v: 0, quietOn: true, quiet: 1 });
  return { g, q, run(s) { for (let i = 0; i < s * 30; i++) { q.x = q.z = 0; g.tick(1 / 30); g.takeEvents(); } } };
}
const set = (q, name, h) => { q.parts[partNo(name)] = h; };

test('a hit hurts what is near it and nothing else', () => {
  const { g, q } = meet(), hit = () => hitShip(g, q, { x: 0, y: 24, z: -26 }, 'missile', 'a'); hit();
  assert.ok(works(q, 'ciws1') > 0 && works(q, 'ciws1') < 0.5, 'one hit alone only hurts it'); assert.ok(works(q, 'bridge') < 0.75); hit(); assert.equal(works(q, 'ciws1'), 0, 'a second one finishes it'); for (const k of ['ciws2', 'gun', 'stern', 'engines', 'funnel2']) assert.equal(works(q, k), 1, k);
  assert.ok(q.torn & (1 << 17), 'the forward close-in gun has gone'); assert.ok(!(q.torn & (1 << 18))); assert.equal(ciwsOf(q, 0), 0); assert.equal(ciwsOf(q, 1), 1); assert.ok(q.fires.length === 1);
});
test('a part works worse the more it is hurt', () => {
  const { q } = meet(); let last = 2; for (const h of [1, 0.8, 0.6, 0.4, 0.2, 0]) { set(q, 'gun', h); const w = works(q, 'gun'); assert.ok(w < last, `${h}: ${w}`); last = w; } assert.equal(last, 0);
  assert.equal(cellsOf(q).rate, 1); set(q, 'cells', 0.4); const slow = cellsOf(q); assert.ok(slow.rate < 0.8 && slow.z < 0); set(q, 'cells', 0); assert.ok(cellsOf(q).z > 0, 'fires from the after ones'); set(q, 'cells2', 0); assert.equal(cellsOf(q), null);
});
test('the crew puts fires out and mends parts, but not a wrecked one, and not while it is under fire', () => {
  const { g, q, run } = meet(); set(q, 'gun', 0.3); set(q, 'radar', 0); hitShip(g, q, { x: 0, y: 14, z: 40 }, 'hellfire', 'a'); const was = q.parts[partNo('funnel2')]; assert.ok(q.fires.length);
  run(WARSHIP.mend.after - 3); assert.ok(works(q, 'gun') === works({ parts: q.parts.map((h, i) => (i === partNo('gun') ? 0.3 : h)) }, 'gun'), 'not yet');
  run(260); assert.equal(q.fires.length, 0); assert.equal(q.parts[partNo('gun')], 1); assert.ok(q.parts[partNo('funnel2')] >= was); assert.equal(works(q, 'radar'), 0); assert.ok(q.hits.length, 'the hole stays');
});
test('its helicopter can use the pad again once it is patched', () => {
  const { q, run } = meet(); q.struck = 0; set(q, 'pad', 0.4); assert.ok(padHit(q)); run(80); assert.ok(!padHit(q));
});
test('cannon rounds leave holes where they go in, wear down what is behind, and never more than the list holds', () => {
  const { g, q } = meet(); for (let i = 0; i < 70; i++) riddle(g, q, { x: 9, y: 17.5, z: 41 + (i % 5) * 0.4 }, { x: -1, y: 0, z: 0 });
  assert.ok(q.holes.length <= 40); assert.ok(works(q, 'ciws2') < 0.5); assert.equal(works(q, 'ciws1'), 1); assert.deepEqual(q.holes[0].slice(0, 2), [9, 17.5]);
});
test('the towed decoy is cut loose when the stern goes', () => {
  const { g, q, run } = meet(); run(5); assert.ok(g.baits.some((b) => b.tow)); set(q, 'stern', 0); run(1); assert.ok(!g.baits.some((b) => b.tow));
});
test('somebody who joins late gets the same damage as everyone else', () => {
  const { g, q, run } = meet(), early = new Slimmer(), a = new Filler(), see = () => ({ t: 1, now: g.time, tr: [{ i: q.id, k: 1, ...shipSeen(q) }] }); let had = a.fill(JSON.parse(JSON.stringify(early.pack(see()))));
  for (const [p, k] of [[{ x: 4, y: 20, z: -24 }, 'missile'], [{ x: 0, y: 17, z: 41 }, 'bomb']]) { hitShip(g, q, p, k, 'a'); riddle(g, q, p, { x: 0.6, y: -0.2, z: 0.77 }); run(7); had = a.fill(JSON.parse(JSON.stringify(early.pack(see())))); }
  const late = new Filler().fill(JSON.parse(JSON.stringify(new Slimmer().pack(see())))); const { pt, tn, fs, bh } = late.tr[0]; assert.ok(pt && tn && fs && bh); for (const k of ['pt', 'tn', 'fs', 'bh', 'ht']) assert.deepEqual(had.tr[0][k], late.tr[0][k], k);
  assert.equal(pt.length, WARSHIP.parts.length); assert.deepEqual(partsSeen(meet().q), {}, 'a whole ship sends none of it');
});
test('a nuclear torpedo, or the wave of a blast, hurts parts all over the ship, and one alone wrecks none that was sound', () => {
  const { g, q, run } = meet(); waveHit(g, q, 50, 'a', 'nuketorp'); assert.ok(q.parts.every((h) => h < 0.9 && h > 0), q.parts.join(' ')); assert.equal(q.torn, 0); const low = Math.min(...q.parts);
  run(WARSHIP.mend.after + 60); assert.ok(Math.min(...q.parts) > low, 'the crew mends them'); waveHit(g, q, 49, 'a', 'nuketorp'); waveHit(g, q, 0.5, 'a'); assert.ok(q.parts.some((h) => h === 0) || q.parts.some((h) => h < 0.4));
});
