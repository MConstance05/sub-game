// How many of each weapon there are: what the host counts, what it lets you fire, and what arrives at the player must be one and the same, for every kind there is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOADOUT, WEAPONS, UNLIMITED, cleanLoadout, emptyOf } from '../src/sim/rules.js';
import { STOCK, packed, unpackStock, stockOf } from '../src/sim/stock.js';
import { LOADS, PODS, ICBM } from '../src/sim/constants.js';
import { duel, receiver, run } from './helpers.js';

const KINDS = LOADOUT.map(([k]) => k), OF = Object.fromEntries(LOADOUT.map(([k, of]) => [k, of]));
const only = (kind, n) => ({ ...Object.fromEntries(KINDS.map((k) => [k, 0])), [kind]: n });
const match = (kind, n, more = {}) => { const o = duel({ far: 2600, loadout: cleanLoadout(only(kind, n)), limit: Infinity, sweeps: false, ...more }); return { ...o, look: receiver(o.g, 'a') }; };
const nuke = (deep) => ({ g, a, b }) => { const n = g.missiles.length; g.action('a', { a: 'icbm', x: b.x, z: b.z, ...(deep && { deep: true }) }); if (a.bay) a.bay.t = ICBM.prepare - 0.05; const out = run(g, 0.2), sent = g.missiles.length > n; g.missiles.length = 0; for (let i = 0; i < 600 && a.bay; i++) run(g, 0.1); return sent && out.length > 0; };
const tube = ({ g, a, b }) => { a.tubes.fill(0); const n = g.torpedoes.length + g.missiles.length; g.action('a', { a: 'torpedo', hdg: 0, depth: 15, x: b.x, y: b.y, z: b.z }); return g.torpedoes.length + g.missiles.length > n; };
const rocket = (hyper) => ({ g, a, b }) => { a.missileCd = 0; const n = g.missiles.length; g.action('a', { a: hyper ? 'hyper' : 'missile', x: b.x, z: b.z, depth: 15 }); return g.missiles.length > n; };
// A raised launcher fires by itself at whatever comes, so it is given something to do and counted for a while. `count`: how many have left, at most `most`
const lookout = (kind, prey) => (o, most) => {
  const { g, a } = o, k = PODS.indexOf(kind); a.y = a.orderY = -3; a.hull = 1e9; a.podLoad = k; let shots = 0; g.action('a', { a: 'rockets' });
  for (let t = 0; t < 150 && shots < most; t++) shots += run(g, 1, () => { a.hull = 1e9; prey(o); }).filter((e) => (e.e === 'podShot' || e.e === 'podGun') && e.own === 'a').length; return shots;
};
const missiles = ({ g, b }) => { b.y = b.orderY = -15; b.missiles = b.hypers = 9; if (g.missiles.length < 4 && b.missileCd <= 0) g.fireMissile(b, { x: 0, z: 1300, depth: 2, lock: 'a' }); };
const plane = ({ g, b }) => { if (!g.aircraft.length) { g.off.delete('plane'); b.y = b.orderY = -15; b.planes = 1; g.action('b', { a: 'awacs' }); } for (const q of g.aircraft) Object.assign(q, { x: 700, y: 250, z: 1000, hp: 1e9, left: 1e9, state: q.state === 'fall' ? 'on' : q.state }); };
const FIRE = {
  icbm: nuke(false), deep: nuke(true), torpedo: tube, tomahawk: tube, needle: tube, nuketorp: tube, missile: rocket(false), hyper: rocket(true),
  mine: ({ g, a }) => { a.mineCd = 0; const n = g.mines.length; g.action('a', { a: 'mine' }); return g.mines.length > n; },
  decoy: ({ g, a }) => { a.decoyCd = 0; a.decoyUp = 2; const n = g.decoys.length; g.action('a', { a: 'decoy' }); return g.decoys.length > n; },
  sam: (o) => { const { g, a } = o; plane(o); a.samCd = 0; const n = g.sams.length; g.action('a', { a: 'sam' }); return g.sams.length > n; },
  anti: (o) => { const { g, a } = o; if (!g.missiles.length) { o.b.missiles = 9; g.allowed = () => true; o.b.missileCd = 0; g.fireMissile(o.b, { x: 0, z: 1300, depth: 2, lock: 'a' }); for (let i = 0; i < 60 && !(g.missiles[0]?.phase === 1 && Math.hypot(g.missiles[0].x - a.x, g.missiles[0].z - a.z) < 1300); i++) run(g, 0.5); delete g.allowed; } a.antiCd = 0; const n = g.antis.length; g.action('a', { a: 'anti' }); return g.antis.length > n; },
  rockets: ({ g, a, b }) => { a.y = a.orderY = -3; for (let i = 0; i < 40 && a.pod; i++) run(g, 1); /* it folds away first, to be filled */ a.podCd = 0; g.rockets.length = 0; const n = a.used.rockets; g.action('a', { a: 'rockets', x: b.x, z: a.z - 900 }); for (let i = 0; i < 40 && a.used.rockets === n && a.pod; i++) run(g, 1); return a.used.rockets > n; },
};
const WATCH = { podair: lookout('podair', plane), podshield: lookout('podshield', missiles), podgun: lookout('podgun', missiles) };

test('every weapon of the loadout is known to those who count, send and test it', () => {
  assert.deepEqual(Object.keys(STOCK).sort(), [...KINDS].sort(), 'a new weapon needs its place in STOCK (src/sim/stock.js), or "unlimited" arrives as none left');
  assert.deepEqual([...Object.keys(FIRE), ...Object.keys(WATCH)].sort(), [...KINDS].sort(), 'and a way to fire it in this test');
  LOADS.forEach((k, i) => assert.deepEqual(STOCK[k], ['rk', i])); PODS.forEach((k, i) => { if (i) assert.deepEqual(STOCK[k], ['la', i]); });
  const at = Object.values(STOCK).map(String); assert.equal(new Set(at).size, at.length, 'no two share a place');
});
test('without limits it is Infinity at both ends, and other numbers stay as they are', () => {
  assert.equal(packed(Infinity), UNLIMITED); for (const n of [0, 1, 12]) assert.equal(packed(n), n);
  const me = unpackStock({ ms: -1, hy: 0, rk: [-1, 2, 0, -1], y: -1, vy: -1, hull: 7 }); assert.deepEqual(me, { ms: Infinity, hy: 0, rk: [Infinity, 2, 0, Infinity], y: -1, vy: -1, hull: 7 }, 'a depth of 1 m is not a stock'); assert.deepEqual(unpackStock({ ...me }), me, 'twice does no harm');
});
for (const kind of KINDS) {
  test(`${kind}: unlimited, a few, one, none and switched off, as counted, as fired and as shown`, () => {
    for (const n of [UNLIMITED, 3, 1, 0]) {
      const o = match(kind, n), left = () => stockOf(unpackStock(o.look().me), kind), full = n === UNLIMITED ? Infinity : n; assert.equal(left(), full, `${n} at the start`);
      const tries = n === UNLIMITED ? 18 : n + 2; // more than there are hatches
      if (WATCH[kind]) { const shots = WATCH[kind](o, n === UNLIMITED ? 4 : n + 1); assert.equal(shots, n === UNLIMITED ? Math.max(4, shots) : n, `${n}: fires as many as there are`); } else {
        for (let i = 0; i < tries; i++) { const out = FIRE[kind](o); assert.equal(out, i < full, `${n}: shot ${i + 1}`); assert.equal(left(), Math.max(0, full - i - 1), `${n}: shown after shot ${i + 1}`); }
      }
      assert.equal(left(), n === UNLIMITED ? Infinity : 0, `${n} at the end`);
    }
    const off = match(kind, 3, { off: [OF[kind]] }); if (WATCH[kind]) assert.equal(WATCH[kind](off, 1), 0, 'switched off'); else assert.equal(FIRE[kind](off), false, 'switched off');
  });
}
test('a kind that nobody carries counts as switched off on the bar, and an unlimited one never does', () => {
  for (const kind of KINDS) { assert.ok(!emptyOf(cleanLoadout(only(kind, UNLIMITED))).includes(OF[kind])); assert.ok(emptyOf(cleanLoadout(only(kind, 0))).includes(OF[kind])); }
  assert.ok(emptyOf(cleanLoadout(only('mine', 1))).every((w) => WEAPONS.some(([k]) => k === w)));
});
test('a strike plan launches as many hypersonics as it is given when they never run out', () => {
  const o = match('hyper', UNLIMITED), { g, a, b } = o; g.action('a', { a: 'plan', shots: Array.from({ length: 6 }, (_, i) => ({ k: 'h', x: b.x + i * 20, z: b.z, i })) }); assert.equal(a.plan?.cruise.length, 6);
  let sent = 0; run(g, 60, () => { a.missileCd = Math.min(a.missileCd, 0.5); sent = Math.max(sent, a.sent ?? 0); }); assert.equal(sent, 6); assert.equal(a.hypers, Infinity);
});
