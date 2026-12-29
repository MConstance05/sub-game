import test from 'node:test';
import assert from 'node:assert/strict';
import { Cutter, Joiner, LIMIT, MOST, BROKEN } from '../src/net/pieces.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { botsOf, cleanRules, FLEET, START } from '../src/sim/rules.js';

const REFUSED = 16_300, size = (m) => Buffer.byteLength(JSON.stringify(m)); // what PeerJS refuses to send in one message
const cut = (m, c = new Cutter()) => c.cut(m), P = (n, of, s, o) => ({ t: 'part', id: 1, n, of, len: 7, s, ...o });
const over = (list) => { const j = new Joiner(), got = []; for (const p of list) { assert.ok(size(p) <= LIMIT && LIMIT < REFUSED, `${size(p)} bytes`); const m = j.take(JSON.parse(JSON.stringify(p))); if (m !== undefined) got.push(m); } return got; };

test('a message of any size arrives as it was sent, in pieces the connection takes', () => {
  for (const s of ['a', '"', '\\', 'é', '漢', '🌊', '\ud83c', '\n']) for (const n of [0, 10, 4990, 5000, 7600, 14_970, 15_000, 16_270, 16_299, 16_300, 16_301, 60_000, 100_000]) { const m = { t: 's', s: s.repeat(n), l: [1, { i: 2 }] }; assert.deepEqual(over(cut(m)), [JSON.parse(JSON.stringify(m))], `${n} of ${JSON.stringify(s)}`); }
  const small = { t: 'time', c: 1 }; assert.equal(cut(small)[0], small); assert.equal(cut(small).length, 1);
  const c = new Cutter(), two = [...cut({ t: 'a', s: 'x'.repeat(40_000) }, c), { t: 'b' }, ...cut({ t: 'c', s: 'y'.repeat(40_000) }, c)]; assert.deepEqual(over(two).map((m) => m.t), ['a', 'b', 'c']);
});
test('exactly at the edge a message is still sent as it is, and one byte more is cut', () => {
  const of = (n) => { const m = { t: 's', s: '' }; m.s = 'a'.repeat(n - size(m)); return m; };
  assert.equal(cut(of(LIMIT)).length, 1); assert.equal(cut(of(LIMIT + 1)).length, 2);
  for (const n of [LIMIT + 1, REFUSED - 1, REFUSED, REFUSED + 1, REFUSED * 5]) for (const p of cut(of(n), Object.assign(new Cutter(), { id: 1e9 }))) assert.ok(size(p) <= LIMIT, 'large numbers in it count too');
});
test('a message too large even for pieces is not begun, and the largest one arrives', () => {
  assert.equal(cut({ s: 'a'.repeat(MOST * LIMIT) }), null);
  const m = { s: 'a'.repeat(700_000) }; assert.deepEqual(over(cut(m)), [m]);
});
test('a piece that is missing breaks its message once, and what follows still arrives', () => {
  const c = new Cutter(), big = (t) => ({ t, s: 'x'.repeat(50_000) }), a = cut(big('a'), c), b = cut(big('b'), c), run = (list) => { const j = new Joiner(); return list.map((p) => j.take(p)).filter((m) => m !== undefined).map((m) => (m === BROKEN ? 'broken' : m.t)); };
  assert.ok(a.length > 3);
  assert.deepEqual(run([...a.toSpliced(1, 1), ...b]), ['broken', 'b'], 'one from the middle');
  assert.deepEqual(run([...a.slice(1), ...b]), ['broken', 'b'], 'the first');
  assert.deepEqual(run([...a.slice(0, -1), ...b, ...b]), ['broken'], 'the last: the next message shows it, and is not trusted either');
  assert.deepEqual(run([...a.slice(0, -1), { t: 'time' }, a.at(-1), ...b]), ['time', 'a', 'b'], 'a small message in between does no harm');
  assert.deepEqual(run([a[0], a[2], a[1], ...a.slice(3), ...b]), ['broken', 'b'], 'out of order');
});
test('a piece that comes twice counts once', () => {
  const c = new Cutter(), m = { t: 'a', s: 'x"'.repeat(30_000) }, a = cut(m, c), j = new Joiner(); assert.deepEqual([...a.flatMap((p) => [p, p]), ...a].map((p) => j.take(p)).filter((v) => v !== undefined), [m]);
});
test('pieces that make no sense are refused, whatever is in them, and nothing of them is kept', () => {
  for (const bad of [P(1, 2, 'a'), P(0, 1e9, 'a'), P(0, MOST + 1, 'a'), P(0, 1, '{'), P(0, 2, 5), P(-1, 2, ''), P(0.5, 2, ''), P(2, 2, ''), P(NaN, 2, ''), P('0', 1, '1'), P(0, undefined, '1'), P(0, 0, ''), P(0, 1, '{"a":1}', { len: 6 }), P(0, 1, '{"a":1}', { len: 8 }), P(0, 2, 'x', { len: 1e9 }), P(0, 2, 'x', { len: -1 }), P(0, 1, '{"a":1}', { id: 'x' }), P(0, 1, '{"a":1}', { id: Infinity }), P(0, 1, '{"a":1}', { id: undefined }), P(0, 1, '{"t":"part"}', { len: 12 }), { t: 'part' }]) {
    const j = new Joiner(); assert.equal(j.take(bad), BROKEN, JSON.stringify(bad)); assert.equal(j.now, null); assert.deepEqual(j.take(P(0, 1, '{"a":1}', { id: 2 })), { a: 1 });
  }
  const j = new Joiner(); j.take(P(0, 2, '{"a":')); assert.equal(j.take(P(1, 3, '1}')), BROKEN, 'the number of pieces may not change'); assert.equal(j.take(null), null); assert.equal(j.take(5), 5);
  assert.equal(new Joiner(2).take(P(0, 3, 'a')), BROKEN, 'a stricter limit for guests');
});
test('what is kept while waiting is bounded, and given up when the rest does not come', () => {
  const j = new Joiner(); for (let id = 1; id < 500; id++) { j.take({ t: 'part', id, n: 0, of: MOST, len: 5e5, s: 'x'.repeat(12_000) }); assert.ok((j.now?.parts.length ?? 0) <= 1, 'never more than one message'); }
  const k = new Joiner(); k.take(P(0, 2, '{"a"'), 1000); assert.equal(k.late(10_900), false); assert.equal(k.late(11_100), true); assert.equal(k.now, null); assert.equal(k.late(99_000), false, 'only once'); assert.equal(k.take(P(1, 2, ':1}'), 99_000), undefined, 'the rest comes too late'); assert.deepEqual(k.take(P(0, 1, '{"a":1}', { id: 2 })), { a: 1 });
});
test('the fullest match the lobby allows reaches a player and a spectator who come in at any moment', () => {
  const terrain = buildTerrain('large'); terrain.use('large', 'classic'); let q = 29; const random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  const rules = cleanRules({ ...START, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], sides: 'ffa', ends: false, warships: 3, cargo: 4, orbital: true, fleet: { ...FLEET.most, side: 'all', rearm: 60, skill: 'fierce' }, full: true, loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } });
  const g = new Game({ players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' })), terrain, random, practice: true, ffa: true, traffic: true, war: rules.warships, targets: botsOf(rules), cargo: rules.cargo, limit: Infinity, sweeps: false, orbital: true, fleet: rules.fleet, loadout: rules.loadout }); g.time = 0;
  let largest = 0;
  for (let i = 0; i < 2700; i++) {
    for (let p = 0; p < 4; p++) { const s = g.subs.get(`p${p}`); if (!s.alive) continue; s.orderY = -12; s.hull = 100; const w = i / 300 + p * 1.6, near = (v) => Math.max(-3900, Math.min(3900, v)); g.action(s.id, { a: 'missile', x: near(s.x + Math.sin(w) * 3000), z: near(s.z + Math.cos(w) * 3000), depth: 5 }); if (i % 45 === 0) g.action(s.id, { a: 'torpedo', hdg: w, depth: 60 }); } // they fire as fast as they may
    g.tick(1 / 30); g.takeEvents(); if (i % 60) continue;
    for (const id of [null, 'p0']) { const s = JSON.parse(JSON.stringify(g.snapshotFor(id))), whole = new Slimmer().pack(s); largest = Math.max(largest, size(whole)); const [m, ...rest] = over(cut(whole)); assert.equal(rest.length, 0); assert.deepEqual(new Filler().fill(m), s); }
  }
  assert.ok(largest > LIMIT, `this has to try a message in pieces, the largest was ${largest} bytes`);
});
