// Ice on the sea: the cover, coming up through it, and what it does to sonar and weapons
import test from 'node:test';
import assert from 'node:assert/strict';
import { ICE, KNOT, SUB, WORLD } from '../src/sim/constants.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { liveIce, CRACKED } from '../src/sim/icecover.js';
import { openIce, blowHole, iceCover, iceHearing, HULL } from '../src/sim/icebreak.js';
import { noMissile, noTorpedo, factsOf } from '../src/sim/orders.js';
import { duel, run, receiver, room, sea, seeded, DT } from './helpers.js';

// A sea 400 m deep under ice of one thickness, or as thick as thick(x, z) says
function under(thick) {
  const n = 721, half = 3600, f = (g) => Float32Array.from({ length: n * n }, (_, k) => g((k % n) * 10 - half, Math.floor(k / n) * 10 - half)), depth = typeof thick === 'function' ? thick : () => thick, draft = f(depth);
  const m = 181, pack = Uint8Array.from({ length: m * m }, (_, k) => (depth((k % m) * 40 - half, Math.floor(k / m) * 40 - half) > 0 ? 255 : 0)), t = sea();
  t.ice = liveIce({ n, half, draft, top: f((x, z) => depth(x, z) * 0.1), kind: new Uint8Array(n * n), pack, m, deepest: draft.reduce((a, b) => Math.max(a, b), 0) });
  t.lineBlocked = (ax, ay, az, bx, by, bz) => { for (let k = 0.02; k < 1; k += 0.02) if (t.ice.blocks(ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k)) return true; return false; };
  return t;
}
const play = (thick, more = {}) => { const d = duel({ terrain: under(thick), far: 1800, ...more }); for (const s of [d.a, d.b]) Object.assign(s, { y: -40, orderY: -40, thr: 1 }); return d; };
const UP = { orderY: -SUB.surfaceDepth };

test('the ice is the same on every computer, open in the south and closed in the north, and there are ways up within reach', () => {
  const a = buildTerrain(), b = buildTerrain(); for (const map of ['small', 'medium', 'large']) {
    a.use(map, 'ice'); b.use(map, 'ice'); assert.deepEqual(a.ice.draft, b.ice.draft); assert.deepEqual(a.ice.top, b.ice.top); assert.ok(a.ice.draft.every((d) => d >= 0 && d < 140));
    const R = WORLD.battleRadius, rnd = seeded(5); assert.ok(a.ice.packAt(0, -R * 0.8) > 0.95 && a.ice.packAt(0, R * 0.8) < 0.05); let way = 0, n = 0;
    for (let k = 0; k < 400; k++) { const x = (rnd() - 0.5) * R, z = -R * (0.25 + 0.5 * rnd()); n++; let ok = false; for (let r = 0; r < 200 && !ok; r += 20) for (let q = 0; q < 6.28 && !ok; q += 0.5) { let t = 0; for (const f of [-50, -25, 0, 25, 50]) t = Math.max(t, a.ice.draftAt(x + Math.sin(q) * r, z + Math.cos(q) * r + f)); ok = t <= ICE.slow; } if (ok) way++; }
    assert.ok(way / n > 0.85, `${map}: ${way / n}`);
  }
  a.use('medium', 'classic'); assert.equal(a.ice, null);
});

test('thin ice breaks at any time, ice of more than a metre only under a boat that lies still, after a while', () => {
  let { g, a } = play(0.6); Object.assign(a, UP, { thr: 3 }); let ev = run(g, 20); assert.ok(a.y > -3, `up at ${a.y}`); assert.equal(a.hull, 100); assert.ok(ev.some((e) => e.e === 'ice' && e.k === 'break')); assert.ok(!ev.some((e) => e.k === 'groan'));
  ({ g, a } = play(1.5)); Object.assign(a, UP); let broke = 0, met = 0; ev = run(g, 45, (t) => { if (!met && a.press > 0) met = t; if (!broke && g.terrain.ice.holes[0]?.p >= CRACKED) broke = t; });
  assert.ok(broke - met > 5 && broke - met < 14, `${broke - met} s`); assert.ok(a.y > -3); assert.equal(a.hull, 100); assert.equal(g.terrain.ice.holes.length, 1); assert.equal(g.terrain.ice.holes[0].p, 1);
  ({ g, a } = play(1.5)); Object.assign(a, UP, { thr: 3, v: 15 }); ev = run(g, 20); assert.ok(a.y < -14, `held at ${a.y}`); assert.ok(ev.some((e) => e.e === 'iceNo' && e.why === 'fast')); assert.equal(g.terrain.ice.holes.length, 0);
});

test('two metres only give way to an emergency blow from deep down, and that costs; four metres never do', () => {
  let { g, a } = play(2.2); Object.assign(a, UP); let ev = run(g, 40); assert.ok(a.y < -14); assert.ok(ev.some((e) => e.e === 'iceNo' && e.why === 'blow'));
  ({ g, a } = play(2.2)); Object.assign(a, { y: -90, orderY: -90 }); g.blow(a); ev = run(g, 25); assert.ok(a.y > -3, `up at ${a.y}`); assert.ok(a.hull < 92 && a.hull > 65, `hull ${a.hull}`); assert.ok(ev.some((e) => e.k === 'burst'));
  ({ g, a } = play(4)); Object.assign(a, { y: -90, orderY: -90 }); g.blow(a); ev = run(g, 25); assert.ok(a.y < -16); assert.ok(a.hull < 96 && a.hull > 70, `hull ${a.hull}`); assert.equal(g.terrain.ice.holes.length, 0); assert.ok(a.alive);
  ({ g, a } = play(1.5)); Object.assign(a, UP); run(g, 60, () => { a.flood = 1.6; a.hull = 100; a.dcCd = 50; }); assert.ok(a.y < -14, 'a flooded boat is too heavy for it');
});

test('a keel stops a boat, and its opening stays for it and for others', () => {
  let { g, a } = play((x, z) => (Math.abs(z) < 30 ? 50 : 1.2)); Object.assign(a, { z: 300, thr: 4, v: 14, hdg: 0 }); run(g, 30); assert.ok(a.z > 55, `stopped at ${a.z}`); assert.ok(a.hull < 100 && a.hull > 80);
  let b; ({ g, a, b } = play(1.5)); Object.assign(a, UP); run(g, 45); Object.assign(a, { orderY: -60 }); run(g, 30); assert.ok(a.y < -40); const q = g.terrain.ice.holes[0];
  Object.assign(b, { x: q.x, z: q.z + 1, y: -40, hdg: q.h }, UP); a.x += 300; run(g, 32); assert.ok(b.y > -3, 'straight up through it'); assert.equal(g.terrain.ice.holes.length, 1);
  Object.assign(b, { thr: 2 }); run(g, 30); assert.ok(Math.hypot(b.x - q.x, b.z - q.z) < 30, 'and the edge holds it');
});

test('on the surface a boat can go on through thin ice and leaves a channel, and the list never grows without end', () => {
  const { g, a } = play(0.5); Object.assign(a, UP); run(g, 15); a.thr = 2; const z = a.z; run(g, 60); assert.ok(z - a.z > 150, `${z - a.z} m on`); const all = g.terrain.ice.holes; assert.ok(all.length > 2 && all.length < 14, `${all.length}`);
  for (let i = 0; i < 300; i++) openIce(g, i * 9 - 1500, 900, 0, 30, 30, HULL); assert.ok(g.terrain.ice.holes.length <= ICE.most); assert.equal(g.terrain.ice.draftAt(a.x, a.z), 0, 'where it lies stays open');
});

test('openings reach whoever heard or saw them, once, and somebody who sees everything gets them all', () => {
  const { g, a, b } = play(1.5); Object.assign(a, UP); Object.assign(b, { x: 2600, z: -2200 }); const A = receiver(g, 'a'), B = receiver(g, 'b'); A(); B(); run(g, 40);
  assert.equal(A().ic.length, 1); assert.deepEqual(B().ic, []); assert.deepEqual(Object.keys(A().ic[0]).sort(), ['h', 'i', 'k', 'l', 'p', 's', 't', 'w', 'x', 'z']); assert.equal(g.snapshotFor(null).ic.length, 1);
  Object.assign(b, { x: 400, z: 900, y: -40, orderY: -40 }); run(g, 2); assert.equal(B().ic.length, 1); assert.ok(!('ic' in duel().g.snapshotFor('a')));
  for (const v of Object.values(A().ic[0])) assert.ok(Number.isFinite(v));
});

test('close under ice a slow boat is hard to find with a ping but not hard to hear; under it all is calm, at its edge loud', () => {
  const { g, a, b } = play(3); Object.assign(a, { y: -24, v: 2 }); assert.equal(iceCover(g, a), 1); a.v = 20; assert.equal(iceCover(g, a), 0); Object.assign(a, { v: 2, y: -80 }); assert.equal(iceCover(g, a), 0);
  const calm = iceHearing(g, a, b); assert.ok(Math.abs(calm - 1 - ICE.sound.still) < 1e-6); const t = buildTerrain(); t.use('medium', 'ice'); let loud = 1; for (let z = -2000; z < 2500; z += 50) loud = Math.min(loud, iceHearing({ terrain: t }, { x: 0, z }, { x: 0, z })); assert.ok(loud < 0.7);
  Object.assign(a, { y: -24, v: 2 }); const far = g.passiveRange(b, a); g.terrain.ice = null; g.terrain.lineBlocked = () => false; const open = g.passiveRange(b, a); assert.ok(far > open * 0.98, 'hiding under it does not silence you');
});

test('what leaves the deck needs open water, a capsule is lost under ice, and a warhead opens a hole', () => {
  const { g, a } = play(1.5); a.y = a.orderY = -28; const at = { x: 0, z: -900, depth: 0 }; assert.equal(noMissile(factsOf(g, a), false, at), 'ice'); assert.equal(noTorpedo(factsOf(g, a)), null);
  openIce(g, a.x, a.z, a.hdg, ICE.long, ICE.wide, HULL); assert.equal(noMissile(factsOf(g, a), false, at), null);
  g.fireMissile(a, { ...at }); const ev = run(g, 25); assert.ok(ev.some((e) => e.e === 'ice' && e.k === 'blast')); assert.equal(g.terrain.ice.holes.length, 2); assert.equal(g.terrain.ice.draftAt(0, -900), 0);
  g.terrain.ice.set([]); a.load = 1; a.tubes = [0, 0, 0, 0]; g.fireTomahawk(a, { x: 0, z: -1500, depth: 10 }); assert.ok(run(g, 25).some((e) => e.e === 'capsuleLost')); assert.equal(blowHole(g, 9e3, 9e3, 10)?.k ?? 1, 1);
});

test('at half time cracks open in the closed ice, the same for everybody', () => {
  const t = buildTerrain(); t.use('medium', 'ice'); const { g } = duel({ terrain: t, limit: 100 }); g.time = 49.9; const ev = run(g, 1); assert.ok(ev.some((e) => e.e === 'iceLeads')); const A = g.snapshotFor('a').ic, B = g.snapshotFor('b').ic; assert.ok(A.length >= 3); assert.deepEqual(A, B);
  const again = duel({ terrain: t }); assert.equal(again.g.terrain.ice.holes.length, 0, 'the next round begins whole');
});

test('the computer\'s captains play a match in the ice without running into it', () => {
  const r = room(1); r.say(0, { t: 'layout', layout: 'ice' }); assert.equal(r.r.layout, 'ice');
  const t = buildTerrain(); t.use('medium', 'ice'); let knocks = 0, sunk = 0;
  for (const seed of [3, 8]) { const g = duel({ terrain: t, seed }).g; g.subs.clear(); g.targets = Array.from({ length: 5 }, (_, i) => ({ id: `e${i}`, name: 'x', color: 1, distance: 900 })); g.ffa = true; g.time = 1; for (const q of g.targets) g.spawnTarget(q); for (const s of g.subs.values()) s.dcCd = 1; run(g, 150).forEach((e) => { if (e.e === 'ice' && e.k === 'knock') knocks++; if (e.e === 'sunk' && e.k === 'ice') sunk++; }); for (const s of g.subs.values()) assert.ok(Number.isFinite(s.y)); }
  assert.equal(sunk, 0); assert.ok(knocks < 6, `${knocks} knocks`); r.end();
});
