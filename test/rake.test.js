// Gunfire from aircraft against warships: what stands in the open is wrecked, the hull is not
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { FLEET } from '../src/sim/rules.js';
import { JET, WARSHIP, CARRIER } from '../src/sim/constants.js';
import { addWarship } from '../src/sim/warship.js';
import { shipSeen } from '../src/sim/shipwreck.js';
import { carriers, fromShip } from '../src/sim/carrier.js';
import { PARKED, SPOTS, DECK } from '../src/sim/carrierplan.js';
import { works, partNo, hurt } from '../src/sim/shipparts.js';
import { rake, softSpot, TOUGH, RAKE } from '../src/sim/rake.js';
import { Slimmer, Filler } from '../src/net/slim.js';

const sea = { heightAt: () => -400, lineBlocked: () => false };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function meet(kind, seed = 3) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(seed), traffic: kind === 'carrier', cargo: 0, war: true, ...(kind === 'carrier' && { fleet: { ...FLEET.usual, count: 1, escorts: 0 } }) }); g.time = 0;
  for (const s of g.subs.values()) Object.assign(s, { x: 2300, z: 2300, y: -200, orderY: -200, thr: 1, v: 0, quietOn: true });
  let q; if (kind === 'carrier') q = carriers(g)[0]; else { g.traffic = []; q = addWarship(g); } Object.assign(q, { x: 100, z: -50, hdg: 0.7, course: 0.7 });
  // A round at a place in the ship's own directions, that comes from `from` metres to starboard, `up` above it and `aft` of it
  const shoot = (x, y, z, { out = 60, up = 25, aft = 0, gun } = {}) => { const a = fromShip(q, { x: x + out, y: y + up, z: z + aft }), b = fromShip(q, { x, y, z }), d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), u = [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d]; return rake(g, { x: a.x, y: a.y, z: a.z, by: 'a', gun }, ...u, d + 6); };
  return { g, q, shoot, ev: () => g.takeEvents().map((e) => e.ev) };
}
const count = (f, most = 2000) => { let n = 0; while (!f() && n < most) n++; return n; };

test('a close-in gun, a launcher, a radar and the mast stop working step by step, and then for good', () => {
  for (const [kind, names] of [['carrier', ['ciws1', 'ciws2', 'ciws3', 'ram1', 'ram2', 'essm1', 'essm2', 'radar1', 'radar2', 'radar3', 'dome1', 'dome2', 'dome3', 'lights']], ['destroyer', ['ciws1', 'ciws2', 'radar1', 'dir1', 'dir2', 'dir3', 'gun', 'mortars1', 'mortars2', 'tubes2']]]) for (const name of names) {
    const { q, shoot, ev } = meet(kind), T = kind === 'carrier' ? CARRIER : WARSHIP, [, x, y, z] = T.parts.find((p) => p[0] === name), side = name === 'radar3' ? { out: 0, aft: -60 } : /ciws3|dome/.test(name) ? { out: 0, aft: 60 } : { out: x < 0 || name === 'radar1' ? -60 : 60 }, n = TOUGH[kind][name]; ev();
    for (let i = 0; i < n / 2; i++) assert.ok(shoot(x, y, z, side)); const half = works(q, name); assert.ok(half > 0.35 && half < 0.8, `${kind} ${name} ${half}`);
    const more = count(() => { shoot(x, y, z, side); return works(q, name) === 0; }); assert.ok(more <= n / 2 + 1, `${kind} ${name} ${more}`); assert.ok(ev().some((e) => e.e === 'raked' && e.k === name && e.own === 'a'));
    assert.equal(q.parts[partNo('engines', T)] ?? 1, 1); if (kind === 'carrier') assert.equal(q.parts[partNo('magazine', T)], 1);
  }
});
test('only what the bullets hit is damaged, however near its neighbours stand', () => {
  const { q, shoot } = meet('carrier'), at = (n) => CARRIER.parts.find((p) => p[0] === n).slice(1, 4), left = () => CARRIER.parts.map(([n], i) => [n, q.parts[i]]).filter(([, h]) => h < 1).map(([n]) => n);
  count(() => { shoot(...at('dome1'), { out: 0, aft: 60 }); return works(q, 'dome1') === 0; }); assert.deepEqual(left(), ['dome1']); assert.ok(Math.abs(works(q, 'comms') - 2 / 3) < 0.01, 'two of three still talk');
  for (const n of ['dome2', 'dome3']) count(() => { shoot(...at(n), { out: 0, aft: 60 }); return works(q, n) === 0; }); assert.deepEqual(left(), ['dome1', 'dome2', 'dome3']); assert.equal(works(q, 'comms'), 0);
  for (const n of ['radar1', 'radar2', 'radar3']) { assert.ok(works(q, 'radar') > 0); count(() => { shoot(...at(n), n === 'radar3' ? { out: 0, aft: -60 } : { out: n === 'radar1' ? -60 : 60 }); return works(q, n) === 0; }); } assert.equal(works(q, 'radar'), 0); assert.ok(!(q.torn & 2), 'bullets do not fell the mast');
  const { q: d } = meet('destroyer'); hurt(d, partNo('radar'), 1); assert.equal(works(d, 'radar1'), 0, 'what stands on the mast falls with it'); assert.equal(works(d, 'dir1'), 1);
});
test('guns never sink a ship, however long they fire, and hardly mark the hull', () => {
  for (const kind of ['carrier', 'destroyer']) {
    const { g, q, shoot } = meet(kind), r = rng(5), T = kind === 'carrier' ? CARRIER : WARSHIP; for (let i = 0; i < JET.gun.rounds / 2; i++) shoot((r() - 0.5) * 20, 3, (r() - 0.5) * T.length * 0.8, { up: 10 }); assert.ok(q.hull > 99, `${kind} ${q.hull}`);
    for (let i = 0; i < 60000; i++) shoot((r() - 0.5) * T.beam * 1.6, r() * 35, (r() - 0.5) * T.length, { out: r() < 0.5 ? -60 : 60 }); assert.ok(!q.lost); assert.ok(q.hull >= RAKE.floor && q.holds.every((h) => h === 0)); for (let i = 0; i < 30 * 40; i++) { g.tick(1 / 30); g.over = null; g.takeEvents(); } assert.ok(!q.lost); assert.ok(q.hull >= RAKE.floor);
    q.hull = 4; shoot(0, 3, 0, { up: 10 }); assert.equal(q.hull, 4, 'nor does it get better');
  }
});
test('aircraft on deck are shot to pieces and lost, wherever they stand', () => {
  const { g, q, shoot, ev } = meet('carrier'); q.parked = PARKED.map(() => 1); const w = q.wing.find((o) => o.kind === 'jet' && o.at === 'deck' && !o.craft), s = SPOTS.find((o) => o.name === w.spot); ev();
  const n = count(() => { shoot(s.x, DECK + 2, s.z, { out: -60 }); return w.at === 'lost'; }); assert.ok(n > 22 && n < 34, `${n}`); assert.ok(q.wrecks.some((o) => o.spot === s.name)); assert.ok(q.fires.length); assert.ok(ev().some((e) => e.e === 'deckLoss'));
  const p = PARKED[2], m = count(() => { shoot(p.x, DECK + 2, p.z, { out: -60 }); return q.parked[2] === 0; }); assert.ok(m > 22 && m < 34, `${m}`); assert.equal(q.parked[0], 1); for (let i = 0; i < 30 * 200; i++) { g.tick(1 / 30); g.over = null; } assert.equal(w.at, 'lost', 'and none replaces it');
});
test('the helicopter on the pad of the destroyer burns too', () => {
  const { g, q, shoot, ev } = meet('destroyer'); g.tick(1 / 30); assert.ok(q.pad); ev(); const n = count(() => { shoot(0, 11, 65); return q.hawk.lost; }); assert.ok(n > 22 && n < 34, `${n}`); assert.equal(shipSeen(q).hd, undefined); assert.ok(ev().some((e) => e.e === 'raked' && e.k === 'heli')); assert.ok(!q.lost);
});
test('a round flies on over the deck, stops at the first thing in its way, and spares its own side', () => {
  const { g, q, shoot } = meet('destroyer'); q.pad = 0; assert.equal(shoot(0, 20, 60, { up: 0 }), false, 'above the pad'); assert.equal(shoot(0, 34, 40, { up: 0 }), false); assert.equal(shoot(0, 3, 0, { up: 4 }), true);
  const { q: c, shoot: at } = meet('carrier'); at(25.5, 15.5, -97, { out: -90, up: 6 }); assert.equal(works(c, 'ciws1'), 1, 'the hull is in the way');
  g.sameSide = () => true; const [, x, y, z] = WARSHIP.parts[partNo('ciws1')]; assert.ok(shoot(x, y, z)); assert.equal(works(q, 'ciws1'), 1);
});
test('a door gun does the same, only more slowly', () => {
  const { q, shoot } = meet('destroyer'), [, x, y, z] = WARSHIP.parts[partNo('ciws2')], n = count(() => { shoot(x, y, z, { gun: 'door' }); return works(q, 'ciws2') === 0; }); assert.ok(Math.abs(n - TOUGH.destroyer.ciws2 / RAKE.door) < 6, `${n}`);
});
test('rounds of a jet are fast, and still never pass through a thin mount', () => {
  const { g, q } = meet('destroyer'), [, x, y, z] = WARSHIP.parts[partNo('ciws1')], b = fromShip(q, { x, y, z }); q.hdg = 0.7; q.v = 0; Object.assign(b, { y });
  for (const far of [120, 133, 141, 155, 168]) { const a = { x: b.x + far * 0.9, y: b.y + far * 0.3, z: b.z + far * 0.3 }, d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), was = q.parts[partNo('ciws1')]; g.slugs = [{ by: 'a', from: null, x: a.x, y: a.y, z: a.z, vx: ((b.x - a.x) / d) * 1200, vy: ((b.y - a.y) / d) * 1200, vz: ((b.z - a.z) / d) * 1200, t: 0 }]; for (let i = 0; i < 8; i++) { g.tick(1 / 30); g.takeEvents(); } assert.ok(q.parts[partNo('ciws1')] < was, `${far}`); assert.equal(g.slugs.length, 0); }
});
test('the computer aims at what still works', () => { const { g, q } = meet('destroyer'); assert.ok(softSpot(g, q)); for (const n of Object.keys(TOUGH.destroyer)) q.parts[partNo(n)] = 0; q.pad = 0; assert.equal(softSpot(g, q), null); });
test('who joins late sees the same wrecks', () => {
  const { q, shoot } = meet('carrier'); q.parked = PARKED.map(() => 1); const early = new Slimmer(), a = new Filler(), see = () => ({ t: 1, now: 1, tr: [{ i: q.id, k: 1, ...shipSeen(q) }] }), send = () => a.fill(JSON.parse(JSON.stringify(early.pack(see())))); send();
  for (let i = 0; i < 90; i++) { shoot(25.5, 15.5, -97); shoot(PARKED[1].x, DECK + 2, PARKED[1].z, { out: -60 }); if (i % 9 === 0) send(); } const had = send(), late = new Filler().fill(JSON.parse(JSON.stringify(new Slimmer().pack(see())))); assert.deepEqual(had.tr[0], late.tr[0]); assert.equal(late.tr[0].cvn.pk[1], '0'); assert.ok(late.tr[0].bh.length && late.tr[0].pt.includes('0'));
});
