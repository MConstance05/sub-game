// Destroyed weapon places (src/sim/losses.js) and the one answer to "may this be fired?" (src/sim/orders.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duel, run, receiver, seeded, sea } from './helpers.js';
import { PLACES, lose, placesUnder, lostNames, loadedIn, inTurn } from '../src/sim/losses.js';
import * as orders from '../src/sim/orders.js';
import { hole } from '../src/sim/hullmarks.js';
import { unpackStock } from '../src/sim/stock.js';
import { Interpolator } from '../src/net/interp.js';
import { ANTI, HYPER, ICBM, MISSILE, ROCKETS } from '../src/sim/constants.js';

const { factsOf, factsFrom } = orders, all = (kind) => PLACES[kind].map((_, n) => kind + n), FAR = { x: 0, z: -2000, depth: 30 };
const LOTS = { icbm: 8, deep: 8, missile: -1, hyper: 6, torpedo: 9, tomahawk: 4, needle: 4, nuketorp: 2, rockets: 3, podair: 12, podshield: 21, podgun: 24, mine: 4, decoy: 8, anti: 6, sam: 8 };
const boat = (more = {}) => { const d = duel({ far: 4000, loadout: LOTS, ...more }); d.a.y = d.a.orderY = -1; return d; };
const fires = (ev, kinds) => ev.filter((e) => kinds.includes(e.e)).length;

test('the places are the hatches the model has, and a hole over one of them takes it', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(PLACES).map(([k, l]) => [k, l.length])), { c: 12, s: 8, n: 16, a: 6, t: 4, d: 10, m: 2, b: 1, p: 1, r: 1 });
  for (const kind of ['c', 's', 'n', 'a', 'd', 'm']) PLACES[kind].forEach(([x, y, z], n) => assert.ok(placesUnder([z, Math.atan2(x, y), 6]).includes(kind + n), `${kind}${n}`));
  assert.deepEqual(placesUnder([-10, Math.PI, 6.9]), [], 'nothing under the keel');
});

// The same boat, asked on the host and on the page of its captain, over many states
test('the host and the captain\'s page give the same answer to every question', () => {
  const chance = seeded(5), pick = (l) => l[Math.floor(chance() * l.length)], said = new Map();
  for (let i = 0; i < 700; i++) {
    const { g, a } = boat({ seed: i + 1, off: pick([[], [], ['missile'], ['icbm', 'decoy'], ['anti', 'sam', 'mine'], ['torpedo', 'rockets'], ['plane', 'heli'], ['scan', 'hyper']]), ...(chance() < 0.3 && { loadout: undefined }) });
    if (chance() < 0.7) lose(g, a, Object.keys(PLACES).flatMap((k) => (chance() < 0.25 ? all(k) : all(k).filter(() => chance() < 0.3))));
    a.y = -pick([0, 1, 8, 18, 40, 90, 200]); a.v = pick([0, 2, 12]); a.podLoad = pick([0, 0, 1, 2, 3]); a.load = pick([0, 1, 2, 3]);
    for (const k of ['missileCd', 'antiCd', 'samCd', 'mineCd', 'buoyCd', 'scanCd', 'podCd']) a[k] = pick([0, 0, 0, 3]); if (chance() < 0.3) a.decoyCd = a.decoyUp = 0;
    for (const k of ['missiles', 'hypers', 'icbms', 'deeps', 'antis', 'sams', 'mines', 'decoys', 'buoys', 'salvos']) if (chance() < 0.15) a[k] = 0;
    const h = factsOf(g, a), me = receiver(g, 'a')().me, p = (unpackStock(me), factsFrom(me, [...g.off])), at = { x: a.x + (chance() - 0.5) * 3000, z: a.z + (chance() - 0.5) * 3000, depth: chance() * 160 };
    for (const [name, ask] of Object.entries({ torpedo: (f) => orders.noTorpedo(f), tomahawk: (f) => orders.noTorpedo(f, at), cruise: (f) => orders.noMissile(f, false, at), hyper: (f) => orders.noMissile(f, true, at), icbm: (f) => orders.noBallistic(f, false, at, g.terrain), deep: (f) => orders.noBallistic(f, true, at, g.terrain), pod: (f) => orders.noPod(f, at), up: (f) => orders.noPod(f, undefined, false), sam: orders.noSam, anti: orders.noAnti, mine: orders.noMine, buoy: orders.noBuoy, decoy: orders.noDecoy, scan: orders.noScan })) {
      const word = ask(h); assert.equal(ask(p), word, `${name}, state ${i}`); said.set(name, (said.get(name) ?? new Set()).add(word));
    }
  }
  for (const [name, words] of said) assert.ok(words.has(null) && words.has('gone') && words.has('off'), `${name}: ${[...words]}`);
});

// [name, places, what orders it, the news of a launch]
const WAYS = [
  ['torpedo', 't', (g) => g.action('a', { a: 'torpedo', hdg: 0, depth: 10 }), ['launch']], ['Tomahawk', 't', (g, s) => { s.load = 1; g.action('a', { a: 'torpedo', ...FAR }); }, ['launch']], ['cruise missile', 'c', (g) => g.action('a', { a: 'missile', ...FAR }), ['missile']],
  ['hypersonic', 'c', (g) => g.action('a', { a: 'hyper', ...FAR }), ['missile']], ['SLBM', 'n', (g) => g.action('a', { a: 'icbm', ...FAR }), ['icbm', 'icbmUp']], ['surface-to-air', 's', (g) => g.action('a', { a: 'sam' }), ['sam']], ['anti-missile', 'a', (g) => g.action('a', { a: 'anti' }), ['anti']],
  ['mine', 'm', (g) => g.action('a', { a: 'mine' }), ['mine']], ['decoy', 'd', (g) => g.action('a', { a: 'decoy' }), ['decoy']], ['buoy', 'b', (g) => g.action('a', { a: 'buoy' }), ['buoy']], ['SeaScan', 'p', (g) => g.action('a', { a: 'scan' }), ['scan']], ['canisters', 'r', (g, s) => g.action('a', { a: 'rockets', x: s.x, z: s.z - 600 }), ['rocket']],
];
const stock = (s) => [s.missiles, s.hypers, s.icbms, s.deeps, s.sams, s.antis, s.mines, s.decoys, s.buoys, s.salvos, ...(s.racks ?? [])];
for (const [name, kind, order] of WAYS) test(`${name}: ordered by hand it leaves from a sound place, and never with all of them destroyed`, () => {
  const was = boat(), before = stock(was.a); order(was.g, was.a); const heard = was.g.takeEvents().map((e) => e.ev.e), began = String(stock(was.a)) !== String(before) || was.a.bay || was.a.pod || was.g.drones.length || was.g.torpedoes.length || was.a.missileCd > 0; assert.ok(began || heard.some((e) => e === 'samNo' || e === 'antiNo'), 'works while it is whole');
  const { g, a } = boat(); lose(g, a, all(kind)); g.takeEvents(); const left = stock(a), count = g.torpedoes.length + g.missiles.length; order(g, a); assert.equal(g.torpedoes.length + g.missiles.length, count); assert.deepEqual(stock(a), left, 'nothing spent'); assert.ok(!a.bay && !a.bays.length && !a.pod && !g.drones.length && !g.decoys.length && !g.mines.length && !g.buoys.length); assert.deepEqual(g.takeEvents().map((e) => e.ev.e), [], 'and no news of a launch');
});

test('with some places destroyed the others go on, one after the other', () => {
  const { g, a } = boat(); lose(g, a, ['s0', 's1', 's3', 'a0', 'a2', 'c0', 'c1', 'n0', 'n1', 'm1', 't0', 'd0', 'd1']); assert.equal(a.sams, 5); assert.equal(a.antis, 4); assert.equal(a.mines, 4); assert.equal(a.decoys, 8);
  const used = new Set(); for (let i = 0; i < 1200; i++) { a.y = a.orderY = -1; g.action('a', { a: 'mine' }); g.action('a', { a: 'missile', ...FAR }); g.action('a', { a: 'torpedo', hdg: 0, depth: 10 }); g.tick(1 / 30); for (const p of receiver(g, 'a')().me.pt ?? []) used.add(p); }
  assert.ok([...used].some((p) => p[0] === 'c') && used.has('m0') && [...used].some((p) => p[0] === 't')); for (const p of a.razed) assert.ok(!used.has(p), `${p} opened`);
  assert.equal(a.mines, 0, 'every one that is left was laid');
  for (const [kind, key, k] of [['s', 'sam', 'sams'], ['a', 'anti', 'antis']]) { const from = []; while (a[k] > 0) { const full = loadedIn(kind, a.used[key], a[k], a.razed), n = inTurn(a, kind, key); assert.ok(full.has(n)); from.push(n); a.used[key]++; a[k]--; } assert.deepEqual(from, all(kind).filter((p) => !a.razed.has(p)).map((p) => +p.slice(1))); }
});

test('a decoy throws nothing from destroyed tubes, and nothing homes on what is not there', () => {
  const { g, a } = boat(); lose(g, a, ['d0', 'd1', 'd2']); g.action('a', { a: 'decoy' }); const d = g.decoys[0]; assert.deepEqual(d.shut, [0, 1, 2]);
  for (let i = 0; i < 40; i++) assert.ok(![0, 1, 2, 10, 11].includes(g.nearestPod(d, { x: d.x + 10 * Math.sin(i), y: d.y, z: d.z + 10 * Math.cos(i) })));
  assert.deepEqual(receiver(g, 'a')().dc[0].x0, [0, 1, 2]);
});

test('a strike plan leaves out what is destroyed, before it starts and while it runs', () => {
  const shots = [{ k: 'm', ...FAR }, { k: 'm', x: 300, z: -2000, depth: 30 }, { k: 'n', x: 500, z: -2500 }];
  const one = boat(); lose(one.g, one.a, [...all('c'), ...all('n')]); one.g.action('a', { a: 'plan', shots, sync: false }); run(one.g, 30); assert.equal(one.g.missiles.length + fires(run(one.g, 1), ['missile', 'icbm']), 0); assert.ok(!one.a.bay && !one.a.bays.length);
  const two = boat(); two.g.action('a', { a: 'plan', shots, sync: false }); assert.ok(two.a.plan || two.a.bays.length || two.a.bay, 'it has begun'); lose(two.g, two.a, [...all('c'), ...all('n')]); const ev = run(two.g, 40); assert.equal(fires(ev, ['missile', 'icbm', 'icbmUp']), 0); assert.ok(!two.a.bay && !two.a.bays.length);
});

test('an SLBM that is being prepared is lost with its silo, and the next one uses another', () => {
  const { g, a } = boat(); g.action('a', { a: 'icbm', ...FAR }); const n = a.bay.n, had = a.icbms; lose(g, a, [`n${n}`]); assert.ok(a.bay.gone); run(g, 8); assert.equal(a.bay, null); a.y = a.orderY = -1; assert.equal(a.icbms, had - 1);
  g.action('a', { a: 'icbm', ...FAR }); assert.ok(a.bay && a.bay.n !== n); g.action('a', { a: 'hatch', n, on: true }); assert.ok(!a.silos[n].open, 'no order opens it');
});

test('what fires by itself and the computer\'s captains obey too', () => {
  const { g, a, b } = boat({ far: 2500 }); lose(g, a, [...all('a'), ...all('s')]); g.input('a', { thr: 1, rud: 0, auto: true, autoSam: true }); b.y = b.orderY = -10;
  g.action('b', { a: 'missile', x: a.x, z: a.z, depth: 5 }); assert.equal(fires(run(g, 12), ['anti', 'sam']), 0); assert.equal(a.antis, 0);
  const solo = duel({ practice: true, seed: 3, far: 900 }), foe = [...solo.g.subs.values()].filter((s) => s.id !== 'a'); for (const s of foe) lose(solo.g, s, [...all('t'), ...all('c'), ...all('n'), ...all('m'), ...all('d'), ...all('a')]);
  for (let i = 0; i < 90 * 30; i++) { solo.g.tick(1 / 30); for (const t of [...solo.g.torpedoes, ...solo.g.missiles]) assert.ok(!foe.some((s) => s.id === t.owner && s.razed.size), 'a destroyed boat fired'); }
});

test('practice fills up what is sound, never what is destroyed', () => {
  const { g, a } = boat({ practice: true }); const h = a.hatches.map((q) => q.k); Object.assign(a, { antis: 1, sams: 1, hypers: 1, icbms: 1, deeps: 1 }); lose(g, a, ['a0', 'a1', 's0', 'c0', 'c1', 'c2', 'n0', 'n2', 't3', ...all('b')]);
  assert.equal(a.antis, 0); a.y = a.orderY = -30; run(g, 400);
  assert.equal(a.antis, 4); assert.equal(a.sams, 7); assert.equal(a.buoys, 0); assert.equal(a.tubes[3], -1); assert.ok(a.hypers <= h.filter((k, n) => k === 'h' && n > 2).length); assert.ok(a.icbms <= a.silos.filter((q, n) => q.k === 'n' && n && n !== 2).length); assert.ok(!a.silos[0].full && !a.hatches[0].full);
});

test('changing the load of the tubes does not bring a destroyed one back', () => {
  const { g, a } = boat(); lose(g, a, ['t1']); for (let k = 0; k < 6; k++) { g.action('a', { a: 'load' }); run(g, 25); assert.equal(a.tubes[1], -1); } assert.ok(a.tubes.some((t) => t === 0));
});

test('a place stays destroyed when its hole has long made room for others', () => {
  const { g, a } = boat({ practice: true }); a.y = a.orderY = -60; const [x, y, z] = PLACES.s[2]; hole(g, a, { x: 0, y: 0, z }, 1); a.scars.length = 0; a.razed.clear(); a.sams = 8; // set one by hand, right over the hatch
  a.scars.push([z, Math.atan2(x, y), 6]); lose(g, a, placesUnder(a.scars[0])); const lost = [...a.razed]; assert.ok(lost.includes('s2'));
  const chance = seeded(9); for (let i = 0; i < 40; i++) { a.hull = 100; const u = chance() * 6.28; hole(g, a, { x: Math.sin(u) * 5, y: Math.cos(u) * 5, z: (chance() - 0.5) * 80 }, 1); a.hull = 100; run(g, 1); }
  for (const p of lost) assert.ok(a.razed.has(p)); assert.ok(a.scars.length <= 6);
  // What the picture shows is what the rules say: whatever lies under a hole is destroyed, and every destroyed place is in the captain's list
  for (const q of a.scars) for (const p of placesUnder(q)) assert.ok(a.razed.has(p), p); assert.deepEqual([...receiver(g, 'a')().me.xp].sort(), [...a.razed].sort());
  a.scars.length = 0; for (let i = 0; i < 30; i++) { a.hull = 100; run(g, 1); } for (const p of lost) assert.ok(a.razed.has(p), 'without any hole left'); assert.ok(!loadedIn('s', a.used.sam, a.sams, a.razed).has(2));
});

test('a new boat is whole, others see what is destroyed, and it arrives smoothly', () => {
  const { g, a, b } = boat({ far: 300 }); lose(g, a, ['s4']); const ev = g.takeEvents(); assert.ok(ev.some((e) => e.ev.e === 'lost' && e.ev.p[0] === 's4')); assert.equal(b.razed.size, 0); a.y = b.y = 0; run(g, 2);
  const look = receiver(g, 'b'), i = new Interpolator(); i.push(look(), 1); run(g, 0.1); i.push(look(), 1.1); const c = i.sample(1.18).c.find((q) => q.l === 2); assert.ok(c, 'b sees a'); assert.deepEqual(c.xp, ['s4']);
  g.takeEvents(); a.hull = 1; g.damage?.(a, 500, 'b', 'torpedo'); assert.equal(duel().a.razed.size, 0);
});

test('the news names what is destroyed', () => { assert.equal(lostNames(['s2', 's3']), 'Surface-to-air hatches 3 and 4'); assert.equal(lostNames(['b0', 'd0']), 'Radio buoy hatch, decoy tube 1'); });

test('with unlimited weapons a destroyed place stays shut for the rest of the round, and the others keep firing', () => {
  const none = Object.fromEntries(Object.keys(LOTS).map((k) => [k, -1])), wrecked = ['c0', 'c1', 'c5', 'n0', 'n1', 'n7', 's0', 's3', 'a1', 'a4', 't1', 't2', 'd0', 'd3', 'm1'];
  for (const practice of [false, true]) {
    const { g, a, b } = boat({ practice, loadout: none }), AT = { x: 1500, z: -500, depth: 30 }; lose(g, a, wrecked); const opened = new Set(), ev = [], look = receiver(g, 'a'); b.y = b.orderY = -200; g.input('a', { thr: 1, rud: 0, auto: true, autoSam: true });
    for (let i = 0; i < 240 * 30; i++) { a.y = a.orderY = -1; a.hull = b.hull = 1000; if (i % 15 === 0) { const s = Math.floor(i / 15) % 8; g.action('a', [{ a: 'missile', ...AT }, { a: 'icbm', ...AT }, { a: 'torpedo', hdg: 0, depth: 20 }, { a: 'decoy' }, { a: 'mine' }, { a: 'hyper', ...AT }, { a: 'icbm', ...AT, deep: true }, { a: 'load' }][s]); } g.tick(1 / 30); ev.push(...g.takeEvents().map((e) => e.ev)); a.silos.forEach((q, n) => { if (q.v > 0) opened.add('n' + n); }); if (i % 3 === 0) for (const p of look().me.pt ?? []) opened.add(p); }
    for (const p of wrecked) { assert.ok(a.razed.has(p), p); assert.ok(!opened.has(p), `${p} opened`); } for (const k of 'cntm') assert.ok([...opened].some((p) => p[0] === k), `nothing left ${k}: ${[...opened]}`);
    for (const i of [1, 2]) assert.equal(a.tubes[i], -1); assert.ok(fires(ev, ['missile']) > 8 && fires(ev, ['icbm', 'icbmUp']) > 2, `${fires(ev, ['missile'])} ${fires(ev, ['icbm', 'icbmUp'])}`);
  }
});
