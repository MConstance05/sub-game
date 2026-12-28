// How a broken ship is drawn going down: low enough, settling as it lifts, and without a jump
import test from 'node:test';
import assert from 'node:assert/strict';
import { halves, settled, SINKS } from '../src/view/halves.js';

// Where a point of a half is, above or below the sea: z along the ship, y up from her keel's own zero
const high = (h, z, y, q) => q.y + h.y + y * Math.cos(h.a) - z * Math.sin(h.a);
// As in the rules: she sags while she fills, then goes under faster and faster
function* sinking(T, br, i, folds) { let fo = 0, y = 0, vy = 0; for (let t = 0; t < 60; t += 1 / 30) { fo = Math.min(T.fold, fo + (folds / 30) * (1 + 3 * fo)); if (t < 14) y += (-9 - y) * 0.01; else { vy = Math.max(-7, vy - 0.55 / 30); y += vy / 30; } yield { t, i, br, fo, y }; } }
const all = (f) => { for (const [name, T] of Object.entries(SINKS)) for (const br of [-0.25, 0, 0.25]) for (const i of [1, 7, 12, 31]) f(T, Math.round(T.length * br), i, `${name} ${br} ${i}`, name === 'carrier' ? 0.017 : 0.035); };

test('the ends of a broken ship come out of the sea, but not far', () => {
  all((T, br, i, who, folds) => { let top = -99; for (const q of sinking(T, br, i, folds)) halves(q, T).forEach((h, n) => { top = Math.max(top, high(h, ((n ? 1 : -1) * T.length) / 2, -T.draught, q)); }); assert.ok(top < 14, `${who}: ${top}`); });
});
test('the torn ends go under before the outer ends', () => {
  all((T, br, i, who, folds) => { for (const q of sinking(T, br, i, folds)) if (q.fo > 0.3) halves(q, T).forEach((h, n) => assert.ok(high(h, br, 0, q) < high(h, ((n ? 1 : -1) * T.length) / 2, 0, q), `${who} at ${q.t}`)); });
});
test('nothing jumps, and at the moment of the break both halves are where the whole ship was', () => {
  all((T, br, i, who, folds) => { let was = null; for (const h of halves({ br, i, fo: 0, y: 0 }, T)) assert.ok(Math.abs(h.a) + Math.abs(h.r) + Math.abs(h.y) + Math.abs(h.z) < 1e-9, who);
    for (const q of sinking(T, br, i, folds)) { const now = halves(q, T); if (was) now.forEach((h, n) => assert.ok(Math.abs(h.a - was[n].a) < 0.01 && Math.abs(h.y - was[n].y) < 0.6 && Math.abs(h.z - was[n].z) < 0.6, `${who} at ${q.t}`)); was = now; } });
});
test('it looks the same for every player, and not the same for every ship', () => {
  const T = SINKS.carrier, q = { br: 10, fo: 0.5, y: -12 }; assert.deepEqual(halves({ ...q, i: 4 }, T), halves({ ...q, i: 4 }, T)); assert.notDeepEqual(halves({ ...q, i: 4 }, T), halves({ ...q, i: 5 }, T));
});
test('one that sinks whole is drawn lower only when an end would stand high', () => {
  for (const T of Object.values(SINKS)) { assert.equal(settled({ y: 0, p: 0.4, i: 1 }, T), 0); assert.equal(settled({ lo: 1, y: -9, p: 0, i: 1 }, T), 0); let was = 0; for (let p = 0; p < 0.8; p += 0.005) { const d = settled({ lo: 1, y: -15, p, i: 1 }, T); assert.ok(d >= was && d - was < 3); was = d; } assert.ok(was > 0); }
});
