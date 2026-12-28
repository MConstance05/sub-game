import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { CARRIER, WORLD } from '../src/sim/constants.js';
import { cleanRules, describe, START, FLEET, cleanFleet } from '../src/sim/rules.js';
import { MAPS, USUAL } from '../src/sim/maps.js';
import { LAYOUTS } from '../src/sim/layouts.js';
import { hitShip, shipAt } from '../src/sim/shipwreck.js';
import { carriers, fromShip } from '../src/sim/carrier.js';
import { SPOTS, DECK, BAYS } from '../src/sim/carrierplan.js';
import { carrierSeen } from '../src/sim/airwing.js';
import { Slimmer, Filler } from '../src/net/slim.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sea = { heightAt: () => -400, lineBlocked: () => false }, terrain = buildTerrain(), usual = { ...FLEET.usual, count: 1 };
const game = (more = {}) => new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea, random: rng(5), traffic: true, cargo: 0, fleet: usual, ...more });
const still = (g) => { for (const s of g.subs.values()) Object.assign(s, { thr: 1, v: 0, quietOn: true, y: -300, orderY: -300 }); };
const run = (g, s) => { const all = []; for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); all.push(...g.takeEvents().map((e) => e.ev)); } return all; };

test('it is there only when the match has one, with its air wing and escort on one side', () => {
  assert.equal(carriers(game({ fleet: null })).length, 0); assert.equal(carriers(game({ fleet: FLEET.usual })).length, 0);
  const g = game(), [q] = carriers(g), e = g.traffic.find((o) => o.escorts === q); assert.ok(q && e); assert.deepEqual(q.wing.map((w) => w.kind), ['jet', 'jet', 'jet', 'heli', 'heli']); assert.equal(new Set(q.wing.map((w) => w.spot)).size, 5);
  assert.ok(g.sameSide(q.cid, e.cid)); assert.ok(!g.sameSide(q.cid, 'a') && !g.sameSide('a', 'b')); assert.ok(Math.hypot(e.x - q.x, e.z - q.z) < 900);
});
test('it can fight with the enemy submarines or with the players', () => {
  const targets = [{ id: 'enemy-1', name: 'K', distance: 1500, captain: 'ghost' }];
  for (const [side, friend, foe] of [['bots', 'enemy-1', 'a'], ['players', 'a', 'enemy-1']]) { const g = game({ targets, fleet: { ...usual, side } }), [q] = carriers(g); assert.ok(g.sameSide(q.cid, friend) && !g.sameSide(q.cid, foe)); }
  const g = game({ targets }), [q] = carriers(g); assert.ok(!g.sameSide(q.cid, 'a') && !g.sameSide(q.cid, 'enemy-1') && !g.sameSide('a', 'enemy-1') && g.sameSide('a', 'b'));
});
test('a large wing fills the deck and the rest waits in the hangar', () => {
  const g = game({ fleet: { ...usual, jets: 12, helis: 6 } }), [q] = carriers(g); assert.equal(q.wing.filter((w) => w.at === 'deck').length, SPOTS.length); assert.equal(q.wing.filter((w) => w.at === 'hangar').length, 6); assert.ok(q.parked.slice(0, 6).every((v) => v === -1));
});
test('weapons meet its deck, its island and its hull, and pass where there is nothing', () => {
  const g = game(), [q] = carriers(g); Object.assign(q, { x: 100, z: 200, hdg: 0.7, pitch: 0, roll: 0 }); const at = (x, y, z) => shipAt(g, fromShip(q, { x, y, z }));
  assert.equal(at(-36, DECK, -45), q); assert.equal(at(24, 40, 90), q); assert.equal(at(19, -6, 20), q); assert.equal(at(-34, 3, 0), null); assert.equal(at(0, 30, 0), null);
});
test('about seven torpedoes sink it, spread along the hull, and one or two missiles do not', () => {
  const g = game(), [q] = carriers(g); still(g); let n = 0; const hit = (k, x, y, z) => hitShip(g, q, fromShip(q, { x, y, z }), k, 'a');
  hit('missile', 0, DECK, -20); hit('missile', 5, DECK, 40); assert.ok(q.hull > 80);
  q.hull = 100; while (!q.lost && n < 20) { hit('torpedo', 20, -6, -110 + ((n * 67) % 230)); n++; } assert.equal(n, 7); run(g, 200); assert.ok(q.y < -30, `at ${q.y}`);
});
test('a hit hurts what is there: the engines slow it down', () => {
  const g = game(), [q] = carriers(g); still(g); g.time = 1; hitShip(g, q, fromShip(q, { x: 20, y: -5, z: 50 }), 'torpedo', 'a'); const i = CARRIER.parts.findIndex((p) => p[0] === 'engine2'); assert.ok(q.parts[i] < 0.6); assert.ok(q.parts[CARRIER.parts.findIndex((p) => p[0] === 'radar')] === 1);
});
test('the rules for it are made sensible and described', () => {
  const r = cleanRules({ ...START, fleet: { count: 9, jets: 99, helis: -1, escorts: 'x', side: 'moon', rearm: 1 } }); assert.deepEqual(r.fleet, { count: 2, jets: 12, helis: 0, escorts: 1, side: 'all', rearm: 120, skill: 'usual', nukes: false });
  assert.ok(describe(r).some((l) => l.includes('2 aircraft carriers with 12 jets, no helicopters and 1 escort'))); assert.ok(!describe(cleanRules(START)).some((l) => l.includes('carrier'))); assert.equal(cleanRules({ bots: [] }).fleet.count, 0);
});
test('the snapshot says what stands on deck, and a second one is almost empty', () => {
  const g = game(), [q] = carriers(g); still(g); g.time = 1; Object.assign(g.subs.get('a'), { x: q.x + 600, z: q.z }); const slim = new Slimmer(), fill = new Filler(), one = fill.fill(JSON.parse(JSON.stringify(slim.pack(g.snapshotFor('a'))))), t = one.tr.find((o) => o.cl);
  assert.equal(t.i, q.id); assert.equal(t.cvn.sp, '999-----99--'); assert.equal(t.cvn.pk.length, 11);
  g.tick(1 / 30); const two = slim.pack(g.snapshotFor('a')).tr.find((o) => o.i === q.id); assert.ok(JSON.stringify(two).length < 80, JSON.stringify(two));
});
for (const map of Object.keys(MAPS)) test(`it sails the ${map} map without running aground or into its escort`, () => {
  const layouts = Object.keys(LAYOUTS); let short = 0;
  layouts.forEach((l, k) => { terrain.use(map, l); for (const seed of [1, 2]) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: rng(seed + k * 7), traffic: true, cargo: 1, fleet: usual }), [q] = carriers(g); if (!q) { short++; continue; } still(g); const s0 = [q.x, q.z]; let gone = 0, e = g.traffic.find((o) => o.escorts === q);
    for (let i = 0; i < 30 * 200; i++) { if (i % 15 === 0) { still(g); for (const s of g.subs.values()) s.alive = false; } const x = q.x, z = q.z; g.over = null; g.tick(1 / 30); gone += Math.hypot(q.x - x, q.z - z); g.events = [];
      if (i % 30 === 0) { for (const r of [-150, -75, 0, 75, 150]) { const p = fromShip(q, { x: 0, y: 0, z: r }); assert.ok(terrain.heightAt(p.x, p.z) < -CARRIER.draught, `aground: ${map} ${l} ${seed} at ${Math.round(g.time)} s`); } if (e) assert.ok(Math.hypot(e.x - q.x, e.z - q.z) > 110, `collision ${map} ${l} ${seed}`); } }
    assert.ok(gone > 300, `${map} ${l} ${seed} went ${Math.round(gone)} m`);
  } }); terrain.use(USUAL); assert.ok(short <= 1, `${short} matches without room for it`);
});

test('the buttons for the carrier change its rules and nothing else', async () => {
  const { fleetHtml, fleetSet } = await import('../src/ui/fleet.js'), f = cleanFleet();
  assert.equal(fleetSet(f, 'warships', { by: 1 }), null); assert.equal(fleetSet(f, 'fleet.count', { by: 1 }).count, 1); assert.equal(fleetSet({ ...f, jets: 12 }, 'fleet.jets', { by: 1 }).jets, 12);
  assert.deepEqual(fleetSet(f, 'fleet.rearm', { value: '240' }), { ...f, rearm: 240 }); assert.equal(fleetSet(f, 'fleet.nukes', { value: '1' }).nukes, true); assert.equal(fleetSet(f, 'fleet.side', { value: 'bots' }).side, 'bots');
  const step = (id) => `[${id}]`, pick = (id) => `[${id}]`; assert.ok(!fleetHtml(f, step, pick, true).includes('fleet.jets'), 'the rest shows once there is one');
  const page = fleetHtml({ ...f, count: 1 }, step, pick, true); for (const k of Object.keys(f)) assert.ok(page.includes(`[fleet.${k}]`), k); assert.ok(!fleetHtml({ ...f, count: 1 }, step, pick, false).includes('fleet.side'), 'without enemies it fights everybody');
});
test('each aircraft below has a bay of its own, keeps it, and is seen there as whole as it is', () => {
  const g = game({ fleet: { ...usual, jets: 12, helis: 6 } }), [q] = carriers(g), seen = () => carrierSeen(q).cvn.hg ?? [], below = q.wing.filter((w) => w.at === 'hangar'), first = seen();
  assert.equal(first.length, below.length); assert.ok(first.every((v) => v[2] === 9)); assert.equal(new Set(first.map(([bay, kind]) => kind * 100 + bay)).size, first.length); for (const [bay, kind] of first) assert.ok(BAYS[kind ? 'heli' : 'jet'][bay]);
  const [gone, stays] = below.filter((w) => w.kind === 'jet'), was = stays.bay, free = gone.bay; gone.at = 'deck'; const hurt = q.wing[0]; hurt.at = 'hangar'; hurt.hp = 30; const now = seen();
  assert.equal(stays.bay, was); assert.equal(hurt.bay, free); assert.equal(now.find(([bay, kind]) => kind === 0 && bay === free)[2], 2); assert.equal(gone.bay, null);
});
test('nobody stands in the hangar unless there were too many for the deck, or one is hurt', () => { const g = game(), [q] = carriers(g); assert.equal(carrierSeen(q).cvn.hg, undefined); });
