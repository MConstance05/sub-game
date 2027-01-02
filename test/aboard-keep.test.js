// A match that goes on in another page after the one that ran it is gone
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DT, room, seeded } from './helpers.js'; import { cleanRules } from '../src/sim/rules.js'; import { Room } from '../src/sim/room.js'; import { keepRoom, read, reviveRoom, squeeze, unsqueeze, write } from '../src/dev/aboard/keep.js';
const RULES = cleanRules({ bots: ['hunter', 'ghost', 'gunner', 'trapper'], ends: true, minutes: 20, warships: 2, cargo: 3, fleet: { count: 1, jets: 6, helis: 3, escorts: 2 } });
const line = (got = []) => ({ open: true, busy: false, got, send(m) { got.push(m); }, close() { this.open = false; } }), full = (n = 1) => { const r = room(n); r.r.rules = RULES; r.start(); return r; }, over = (r) => { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); };
const revived = (text) => { const q = new Room('TEST', () => {}); reviveRoom(q, text); clearInterval(q.timer); return q; };

test('odd numbers, maps, sets and things that point to each other come back as they were', () => { const a = { n: [NaN, Infinity, -Infinity, -0, undefined, null, 1.5] }; a.me = a; a.m = new Map([['x', a.n], [a.n, new Set([1, a])]]); const b = read(write(a)); assert.deepEqual(b.n, a.n); assert.ok(Object.is(b.n[3], -0)); assert.equal(b.me, b); assert.equal(b.m.get('x'), b.n); assert.ok(b.m.get(b.n).has(b)); assert.throws(() => write({ f() {} })); assert.throws(() => read('[]')); assert.throws(() => read('[[0,{"r":7}]]')); });
// The first place where two matches differ. Left out: what deckroom.js notes on a way once it has worked it out (`sweep..`, `out`), which depends only on the way
function apart(a, b, at = '', seen = new Set()) {
  if (Object.is(a, b) || seen.has(a)) return null; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${at}: ${a} and ${b}`; seen.add(a); const parts = (o) => (o instanceof Map ? [...o] : o instanceof Set ? [...o].map((v, i) => [i, v]) : Object.entries(o).filter(([k]) => !/^(sweep\d+|out)$/.test(k))), A = parts(a), B = new Map(parts(b)); if (A.length !== B.size) return `${at}: ${A.length} and ${B.size} parts`;
  for (const [k, v] of A) { const d = a instanceof Map && typeof k === 'object' ? null : apart(v, B.get(k), `${at}.${String(k)}`, seen); if (d) return d; } return null;
}
test('a big match goes on exactly as if nothing had happened', () => {
  const real = Math.random; try {
    for (const seed of [1, 12, 27]) { // in the same place of this process, so no round may end: the next one would change the sea floor for both
      Math.random = seeded(seed * 77 + 1); const r = room(1); r.r.rules = { ...RULES, ends: false }; r.start(); r.r.game.random = seeded(seed); r.run(80); const text = keepRoom(r.r), q = revived(text), ends = []; assert.equal(keepRoom(q), text);
      for (const one of [r.r, q]) { one.game.random = seeded(5); Math.random = seeded(9); for (let i = 0; i < 30 / DT; i++) one.step(DT); ends.push(read(keepRoom(one))); } assert.ok(ends[0].game.time > 70); assert.equal(apart(...ends), null); r.end(); over(q);
    }
  } finally { Math.random = real; }
});
test('everybody comes back with their token, to the same boat, and is told the round and a whole snapshot', () => {
  const r = full(2); r.run(20); const [a, b] = r.r.players, q = revived(keepRoom(r.r)), x = line(), y = line(); assert.equal(q.add(x, 'Ann', a.token), null); assert.equal(q.add(y, 'Bo', b.token), null); q.step(DT); q.sendSnapshots();
  for (const [l, p] of [[x, a], [y, b]]) { assert.equal(l.got.find((m) => m.t === 'joined').id, p.id); assert.equal(l.got.find((m) => m.t === 'round').n, r.r.round); const s = l.got.find((m) => m.t === 's'); assert.ok(Math.abs(s.me.x - r.r.game.subs.get(p.id).x) < 2); } assert.equal(q.hostId, a.id); r.end(); over(q);
});
test('no match, no text; and what is not a match is refused', () => { const r = room(1); assert.equal(keepRoom(r.r), null); assert.throws(() => reviveRoom(new Room('X', () => {}), write({ room: { phase: 'lobby' } }))); r.end(); });
test('small and quick enough to be sent every two seconds', async () => { const r = full(4); r.run(60); const t = performance.now(), text = keepRoom(r.r), ms = performance.now() - t, small = await squeeze(text); assert.equal(await unsqueeze(small), text); assert.ok(small.length < 90_000, `${small.length}`); console.log(`match ${text.length} bytes, squeezed ${small.length}, written in ${ms.toFixed(1)} ms`); r.end(); });
test('the waves of nuclear blasts do not stop it, and run on round the islands as they did', () => {
  const real = Math.random; try {
    Math.random = seeded(78); const r = room(1); r.r.rules = { ...RULES, ends: false }; r.start(); const g = r.r.game; g.random = seeded(1); r.run(5); g.torpedoBlast({ x: 300, y: -40, z: 200, owner: null }); g.greats.push({ great: true, much: 0.5, x: -900, z: 400, age: 0, by: null, hit: new Set() });
    assert.ok(keepRoom(r.r)); r.run(6); const own = [...g.tides, ...g.greats]; assert.ok(own.length > 1 && own.some((w) => w.field) && own.every((w) => w.field === null || w.field.done)); const text = keepRoom(r.r), q = revived(text), his = [...q.game.tides, ...q.game.greats]; assert.equal(keepRoom(q), text);
    for (const [i, w] of own.entries()) { assert.deepEqual(his[i].field?.data, w.field?.data); assert.deepEqual(his[i].echo?.data, w.echo?.data); assert.ok(!('sea' in his[i])); } assert.ok(text.length < 3e6);
    for (const one of [r.r, q]) { one.game.random = seeded(5); Math.random = seeded(9); for (let i = 0; i < 10 / DT; i++) one.step(DT); } assert.equal(apart(read(keepRoom(r.r)), read(keepRoom(q))), null); r.end(); over(q);
  } finally { Math.random = real; }
});
