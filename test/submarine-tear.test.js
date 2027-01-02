// The shape of a hole and what it makes of a room (src/dev/damage/tear.js, rend.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { tearOf } from '../src/dev/damage/tear.js';
import { MOST_BITS, rend } from '../src/dev/damage/rend.js';
const R = 5.9, H = (n, area) => ({ n, z: -31, a: 1.25, area });
// A bit of wall 0.13 m inside of the plate and a locker in front of it, as read.js hands a room over
function room() {
  const P = [], N = [], C = [], U = [], L = [], I = [], t = tearOf(H(1, 1), R), quad = (ps) => { const k = P.length / 3; for (const p of ps) { P.push(...p); N.push(0, 127, 0, 0); C.push(120, 120, 110, 0); U.push(p[2], p[1]); L.push(200, 0, 0, 0); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) quad([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => t.wall(u * 0.6, v * 0.6, 0.13))); quad([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => t.wall(u, v, 0.6)));
  const a = { position: [Float32Array, P, 3], normal: [Int8Array, N, 4], color: [Uint8Array, C, 4], uv: [Float32Array, U, 2], light: [Uint8Array, L, 4], index: [Uint32Array, I, 1] }; return { a: Object.fromEntries(Object.entries(a).map(([k, [T, l, each]]) => [k, { array: new T(l), each }])), top: [1, 1, 1, 1] };
}
test('a hole has the same shape on every page, and no two holes the same', () => {
  const ring = (t) => Array.from({ length: 24 }, (_, i) => t.edge(i / 24 * 6.283)); assert.deepEqual(ring(tearOf(H(3, 0.6), R)), ring(tearOf(H(3, 0.6), R))); assert.notDeepEqual(ring(tearOf(H(3, 0.6), R)), ring(tearOf(H(4, 0.6), R)));
  let last = 0; for (const area of [0.02, 0.1, 0.35, 0.8, 1.6]) { const t = tearOf(H(5, area), R); assert.ok(t.reach > last); last = t.reach; for (const e of ring(t)) assert.ok(e > 0.03 && e < t.reach * 0.8, `${area}: ${e}`); }
});
test('the plate is gone in the middle, folded inwards at the edge and as it was farther off', () => {
  for (const n of [1, 2, 3, 4, 5, 6]) { const t = tearOf(H(n, 0.8), R); assert.ok(t.plate(0.001, 0) < 0); assert.ok(t.plate(t.reach, 0) > 0); let most = 0; for (let f = 0; f < 6.28; f += 0.1) { const e = t.edge(f) * 0.9, [, , deep] = t.own(t.folded(Math.cos(f) * e, Math.sin(f) * e)); most = Math.max(most, deep); assert.ok(deep > -0.06, `${n}: bent outwards, ${deep}`); } assert.ok(most > 0.05);
    const [u, v] = [t.reach * 0.98, 0], p = t.own(t.folded(u, v)), q = t.own(t.wall(...t.pushed(u, v, 0.2))); assert.ok(Math.hypot(p[0] - u, p[1] - v, p[2]) < 0.01); assert.ok(Math.hypot(q[0] - u, q[1] - v, q[2] - 0.2) < 0.01); }
});
test('a room torn open: only near the hole, in whole numbers a card can draw, and joined to what stays as it was', () => {
  for (const area of [0.05, 0.4, 1.2]) { const t = tearOf(H(2, area), R), d = rend(room(), t, { box: [-6, 6] }), n = d.bit.length; assert.equal(d.index.length % 3, 0); assert.ok(d.index.length > 300 && d.index.length < 600000); for (const i of d.index) assert.ok(i < n); for (const k of ['position', 'move', 'uv']) for (const v of d[k]) assert.ok(Number.isFinite(v), k); assert.ok(d.bits.length <= MOST_BITS);
    for (let i = 0; i < n; i++) { const p = [...d.position.subarray(i * 3, i * 3 + 3)], [u, v] = t.own(p), far = Math.hypot(u, v); if (far > t.reach * 0.985 && !d.bit[i]) assert.ok(Math.hypot(...d.move.subarray(i * 3, i * 3 + 3)) < 0.012, `moved at ${far} of ${t.reach}`); }
    assert.deepEqual(rend(room(), t, { box: [-6, 6] }).position, d.position); }
});
test('a repair covers the hole, comes piece by piece and lies on the hull', async () => {
  const { patchOf, spanOf } = await import('../src/dev/damage/patch.js'), { deckAt, solid } = await import('../src/dev/damage/solid.js');
  for (const area of [0.05, 0.2, 0.5]) { const t = tearOf(H(1, area), R), d = patchOf(t, { blocked: solid, deck: deckAt }), s = spanOf(t), lo = [9, 9], hi = [-9, -9]; assert.ok(d.pieces.length >= 2 && d.pieces.length <= MOST_BITS); for (let i = 0; i < d.bit.length; i++) { const p = [0, 1, 2].map((k) => d.position[i * 3 + k] + d.pieces[d.bit[i] - 1].mid[k]), [u, v, deep] = t.own(p); assert.ok(p.every(Number.isFinite)); assert.ok(deep > -0.01, `${area}: through the hull, ${deep}`); lo[0] = Math.min(lo[0], u); hi[0] = Math.max(hi[0], u); lo[1] = Math.min(lo[1], v); hi[1] = Math.max(hi[1], v); } assert.ok(lo[0] <= s.u0 && hi[0] >= s.u1 && lo[1] < s.v0 && hi[1] > s.v1);
    for (let i = 1; i < d.pieces.length; i++) assert.ok(d.pieces[i].on[0] >= 0 && d.pieces[i].on[0] + d.pieces[i].on[1] <= 1.0001); }
});
test('no part of a repair is there before somebody brings it, or moves without a hand on it', async () => {
  const { patchOf } = await import('../src/dev/damage/patch.js'), { createCarry, spin } = await import('../src/dev/damage/carry.js'), { deckAt, solid } = await import('../src/dev/damage/solid.js'), h = { n: 1, z: -31, a: 1.25, area: 0.45, room: 'cruise', at: [5.6, 1.86, -31] }, P = patchOf(tearOf(h, R), { blocked: solid, deck: deckAt }).pieces, errand = {}, now = [], last = [], turns = [], set = (i, at, turn) => { now[i] = at && [...at]; turns[i] = turn; }, pushed = (i) => P.some((r, j) => { if (r.kind !== 'ram' || !now[j]) return false; /* the end of a timber is on it, and that timber is in somebody's hands */ const L = spin(r.long, turns[j]), tip = now[j].map((v, k) => v - L[k] * r.len / 2 - now[i][k]), deep = tip.reduce((s, v, k) => s + v * P[i].face[k], 0); return Math.hypot(...tip) < 0.25 && Math.abs(deep) < 0.1 && two.some((p) => c.holds.get(p)?.l.id.split('.')[1] === String(j)); });
  const one = (role, z) => ({ team: 0, role, x: 4.15, y: 0.35, z, h: Math.PI / 2, size: 1, there: false, errand, aim: errand, bag: true, f: { hands: {} } }), two = [one('lead', -30.95), one('mate', -31.85)], m = { dm: { t: [[0, 4.1, 0.35, -31, 7, 10, 3]], j: [[7, 'plug', 1, 4.1, 0.35, -31]] } }, c = createCarry({ solid, deck: deckAt });
  assert.equal(c.step(0.03, { dm: {} }, h, P, 0, [], set), false); assert.ok(now.every((q) => q === null));
  for (let t = -2; t < 20.1; t += 1 / 30) { for (const p of two) p.there = t > -1; const shut = Math.min(1, Math.max(0, t / 20)); c.step(1 / 30, m, h, P, shut, two, set); P.forEach((q, i) => { const v = now[i] && last[i] ? Math.hypot(...now[i].map((x, j) => x - last[i][j])) * 30 : 0; assert.ok(v < 5, `part ${i} jumps at ${t.toFixed(2)}: ${v}`); if (t > 0.3 && v > (q.kind === 'ram' ? 0.5 /* put down again */ : 0.08)) assert.ok(pushed(i) || two.some((p) => { const o = c.holds.get(p); return o && (o.put === q.kind /* set down together */ || [o.l, o.r].some((h) => h?.id.split('.')[1] === String(i))); }), `part ${i} moves by itself at ${t.toFixed(2)}, ${v.toFixed(2)} m/s, ${two.map((p) => `${c.holds.get(p)?.l.id} ${c.holds.get(p)?.r?.id}`)}`); last[i] = now[i]; }); }
  P.forEach((q, i) => assert.ok(q.kind === 'ram' ? now[i][1] < 1.1 /* back beside them */ : Math.hypot(...now[i].map((x, j) => x - q.mid[j])) < 1e-6));
});
test('what came off lies on the deck, and only what can swim rises with the water', async () => {
  const { createDrift } = await import('../src/dev/damage/drift.js'), at = { mid: [4, 2, -31], size: [0.2, 0.02, 0.1], at: [1, 0.4, -31], turn: [0, 1, 0], flat: 1 }, d = createDrift([{ ...at, kind: 'floats' }, { ...at, kind: 'sinks' }, { ...at, kind: 'soaks' }], { solid: () => false, deck: () => 0.35, fresh: true }), go = (s, level) => { for (let i = 0; i < s * 30; i++) d.step(1 / 30, { level: () => level, flows: [[1, -31.5, 1, 1]], t: i / 30 }); return d.list.map((o) => o.p[1]); };
  for (const y of go(3, -99)) assert.ok(Math.abs(y - 0.364) < 0.01, y); let [f, s, p] = go(8, 1); assert.ok(f > 0.9 && p > 0.9 && s < 0.4); [f, s, p] = go(90, 1); assert.ok(f > 0.9 && p < 0.4 && s < 0.4); for (const y of go(10, -99)) assert.ok(y < 0.4); for (const o of d.list) assert.ok(o.p.every(Number.isFinite));
});
