// A match that goes on in another page after the one that ran it is gone
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DT, room, seeded } from './helpers.js'; import { cleanRules } from '../src/sim/rules.js'; import { Room } from '../src/sim/room.js'; import { keepRoom, read, reviveRoom, squeeze, unsqueeze, write } from '../src/dev/aboard/keep.js';
const RULES = cleanRules({ bots: ['hunter', 'ghost', 'gunner', 'trapper'], ends: true, minutes: 20, warships: 2, cargo: 3, fleet: { count: 1, jets: 6, helis: 3, escorts: 2 } });
const line = (got = []) => ({ open: true, busy: false, got, send(m) { got.push(m); }, close() { this.open = false; } }), full = (n = 1) => { const r = room(n); r.r.rules = RULES; r.start(); return r; }, over = (r) => { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); };
const revived = (text) => { const q = new Room('TEST', () => {}); reviveRoom(q, text); clearInterval(q.timer); return q; };

test('odd numbers, maps, sets and things that point to each other come back as they were', () => { const a = { n: [NaN, Infinity, -Infinity, -0, undefined, null, 1.5] }; a.me = a; a.m = new Map([['x', a.n], [a.n, new Set([1, a])]]); const b = read(write(a)); assert.deepEqual(b.n, a.n); assert.ok(Object.is(b.n[3], -0)); assert.equal(b.me, b); assert.equal(b.m.get('x'), b.n); assert.ok(b.m.get(b.n).has(b)); assert.throws(() => write({ f() {} })); assert.throws(() => read('[]')); assert.throws(() => read('[[0,{"r":7}]]')); });
test('a big match goes on exactly as if nothing had happened', () => {
  const r = full(); r.run(80); const text = keepRoom(r.r), q = revived(text); r.r.game.random = seeded(5); q.game.random = seeded(5); const ends = []; assert.equal(keepRoom(q), text);
  const real = Math.random; for (const room of [r.r, q]) { Math.random = seeded(9); for (let i = 0; i < 40 / DT; i++) { room.step(DT); } ends.push(keepRoom(room)); } Math.random = real; assert.equal(ends[0], ends[1]); r.end(); over(q);
});
test('everybody comes back with their token, to the same boat, and is told the round and a whole snapshot', () => {
  const r = full(2); r.run(20); const [a, b] = r.r.players, q = revived(keepRoom(r.r)), x = line(), y = line(); assert.equal(q.add(x, 'Ann', a.token), null); assert.equal(q.add(y, 'Bo', b.token), null); q.step(DT); q.sendSnapshots();
  for (const [l, p] of [[x, a], [y, b]]) { assert.equal(l.got.find((m) => m.t === 'joined').id, p.id); assert.equal(l.got.find((m) => m.t === 'round').n, r.r.round); const s = l.got.find((m) => m.t === 's'); assert.ok(Math.abs(s.me.x - r.r.game.subs.get(p.id).x) < 2); } assert.equal(q.hostId, a.id); r.end(); over(q);
});
test('no match, no text; and what is not a match is refused', () => { const r = room(1); assert.equal(keepRoom(r.r), null); assert.throws(() => reviveRoom(new Room('X', () => {}), write({ room: { phase: 'lobby' } }))); r.end(); });
test('small and quick enough to be sent every two seconds', async () => { const r = full(4); r.run(60); const t = performance.now(), text = keepRoom(r.r), ms = performance.now() - t, small = await squeeze(text); assert.equal(await unsqueeze(small), text); assert.ok(small.length < 90_000, `${small.length}`); console.log(`match ${text.length} bytes, squeezed ${small.length}, written in ${ms.toFixed(1)} ms`); r.end(); });
