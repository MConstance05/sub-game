import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { layOut } from '../src/sim/silos.js';
import { Interpolator } from '../src/net/interp.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { ICBM, PLAN } from '../src/sim/constants.js';

const DT = 1 / 30, terrain = buildTerrain(7);
function begin(more = {}) {
  const g = new Game({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], terrain, random: () => 0.4, ...more }), a = g.subs.get('a'), b = g.subs.get('b'), log = [], emit = g.emit.bind(g); g.time = 1; let y = -12;
  g.emit = (e, to) => { log.push({ ...e, to, at: g.time }); emit(e, to); };
  const hold = () => { Object.assign(a, { x: 0, z: 900, y, orderY: y, v: 0, vy: 0, thr: 1, hull: 100 }); Object.assign(b, { x: -2000, z: 0, y: -10, orderY: -10, v: 0, hull: 100 }); g.over = null; }; hold();
  return { g, a, log, me: () => g.snapshotFor('a').me, act: (m) => g.action('a', m), dive: (d) => { y = d; hold(); }, run: (s) => { for (let i = 0; i < s / DT; i++) { hold(); g.tick(DT); } } };
}
const letters = (n, d) => layOut(n, d).map((q) => (q.full ? q.k : '.')).join('');

test('each kind fills its own row first, then the other from the far end', () => {
  assert.equal(letters(1, 1), 'nd..............'); assert.equal(letters(8, 8), 'nd'.repeat(8)); assert.equal(letters(0, 0), '.'.repeat(16)); assert.equal(letters(16, 0), 'n'.repeat(16));
  assert.equal(letters(10, 6), 'nd'.repeat(6) + 'nnnn'); assert.equal(letters(Infinity, 0), 'n.'.repeat(8)); assert.equal(letters(Infinity, Infinity), 'nd'.repeat(8)); assert.ok(letters(Infinity, 16).includes('n'));
});
test('silos open and shut by hand, one or all, only near the surface, and shut on a dive', () => {
  const t = begin(); t.act({ a: 'hatch', n: 4, on: true }); t.run(ICBM.open + 0.2); assert.deepEqual(t.me().hs, [[4, 1, 1]]); assert.equal(t.me().so, 16);
  t.act({ a: 'hatch', n: 0, on: true, all: true }); t.run(ICBM.open + 0.2); assert.equal(t.me().hs.length, 16); assert.equal(t.me().hs[0][2], 0); t.act({ a: 'hatch', n: 4, on: false }); t.run(ICBM.shut + 0.2); assert.equal(t.me().hs.length, 15);
  t.dive(-ICBM.abort - 3); t.run(ICBM.shut + 0.2); assert.equal(t.me().hs, undefined); assert.equal(t.me().so, 0); t.act({ a: 'hatch', n: 1, on: true }); assert.equal(t.me().so, 0);
  for (const m of [{ n: 99, on: true }, { n: 'x', on: true }, { on: true, all: true }]) t.act({ a: 'hatch', ...m });
  assert.ok(!t.log.some((q) => ['bay', 'doors'].includes(q.e)), 'nobody is told');
});
test('an open silo is used first, saves five seconds, and is empty afterwards', () => {
  const t = begin({ loadout: { icbm: 8, deep: 8 } }); t.act({ a: 'hatch', n: 6, on: true }); t.run(ICBM.open + 0.2); t.act({ a: 'icbm', x: 1200, z: -800 }); const from = t.g.time; assert.equal(t.a.bay.n, 6); assert.equal(t.me().ip[5], 6); assert.equal(t.me().ip[6], ICBM.prepare - ICBM.saves);
  t.run(ICBM.prepare); const left = t.log.find((q) => q.e === 'icbm' && q.own); assert.ok(Math.abs(left.at - from - (ICBM.prepare - ICBM.saves)) < 0.1); assert.ok(t.log.some((q) => q.e === 'doors'), 'the usual warning stays'); assert.equal(t.me().si, 'ndndndNdndndndnd');
  t.run(12); assert.equal(t.me().hs, undefined); t.act({ a: 'icbm', x: 1200, z: -800 }); assert.equal(t.a.bay.n, 0); assert.equal(t.me().ip[6], ICBM.prepare);
});
test('in a strike plan open silos go first, and the missiles still leave one after another', () => {
  const t = begin({ loadout: { icbm: 8, deep: 8 } }); t.act({ a: 'hatch', n: 5, on: true }); t.act({ a: 'hatch', n: 8, on: true }); t.run(ICBM.open + 0.2);
  t.act({ a: 'plan', shots: [...Array.from({ length: 3 }, () => ({ k: 'n', x: 1200, z: -800 }))] }); assert.deepEqual([t.a.bay, ...t.a.bays].map((b) => b.n), [8, 0, 2]); const from = t.g.time; t.run(ICBM.prepare + 3 * PLAN.apart);
  const at = t.log.filter((q) => q.e === 'icbm' && q.own).map((q) => q.at - from); assert.equal(at.length, 3); assert.ok(Math.abs(at[0] - 35) < 0.1); assert.ok(Math.abs(at[1] - 40) < 0.1); assert.ok(at[2] - at[1] > PLAN.apart - 0.1);
});
// Seconds from the order to each launch, with [when, what] done meanwhile
function leaves(t, order, ...todo) {
  t.act(order); const from = t.g.time; for (const [at, m] of todo) { t.run(from + at - t.g.time); t.act(m); } t.run(from + 60 - t.g.time);
  return t.log.filter((q) => q.e === 'icbm' && q.own).map((q) => q.at - from);
}
const near = (list, want) => { assert.equal(list.length, want.length); list.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 0.15, `${list.map((q) => q.toFixed(2))}, not ${want}`)); };
const hatch = (n, on = true) => ({ a: 'hatch', n, on }), kinds = (...k) => ({ a: 'plan', shots: k.map((q) => ({ k: q, x: 1200, z: -800 })) }), eight = { loadout: { icbm: 8, deep: 8 } };

test('opening the silo while its missile is being prepared saves the same five seconds, once', () => {
  near(leaves(begin(), kinds('n')), [40]); near(leaves(begin(), kinds('n'), [10, hatch(0)]), [35]); near(leaves(begin(), { a: 'icbm', x: 1200, z: -800 }, [10, hatch(0)]), [35]);
  near(leaves(begin(), kinds('n'), [2, hatch(0)], [12, hatch(0, false)], [20, hatch(0)]), [35]); near(leaves(begin(), kinds('n'), [10, hatch(5)]), [40]);
  near(leaves(begin(), kinds('n'), [10, hatch(0)], [12, hatch(0, false)]), [40]); // shut again before it stood open
  const t = begin(); t.act(kinds('n')); t.run(10); const was = t.me().ip[0]; t.act(hatch(0)); t.run(0.1); assert.ok(Math.abs(was - t.me().ip[0] - 5) < 0.3, 'the count shows it at once');
});
test('it counts until the last seconds begin, and no missile leaves through a hatch that is not fully open', () => {
  near(leaves(begin(), kinds('n'), [27, hatch(0)]), [35]); near(leaves(begin(), kinds('n'), [31, hatch(0)]), [31 + ICBM.open]); near(leaves(begin(), kinds('n'), [33, hatch(0)]), [40]);
  for (const at of [1, 20, 28, 31.5, 34]) { const t = begin(); let v = null; const emit = t.g.emit; t.g.emit = (e, to) => { if (e.e === 'icbm' && v === null) v = t.a.silos[0].v; emit(e, to); }; leaves(t, kinds('n'), [at, hatch(0)]); assert.ok(v > 0.99, `${at}: ${v}`); }
});
test('with several nuclear missiles the opened one goes first, and they still leave one after another', () => {
  let t = begin(eight); near(leaves(t, kinds('n', 'n', 'n'), [10, hatch(4)]), [35, 40, 43]); assert.equal(t.log.find((q) => q.e === 'planEnd').n, 3);
  near(leaves(begin(eight), kinds('n', 'n', 'n'), [10, { ...hatch(0), all: true }]), [35, 38, 41]);
  t = begin(eight); near(leaves(t, kinds('n', 'n', 'n'), [30, hatch(4)], [34, hatch(2)]), [37.5, 40.5, 43.5]);
  t = begin(eight); t.act(hatch(1)); t.run(ICBM.open + 0.2); t.act({ ...kinds('n'), shots: [{ k: 'n', x: 1200, z: -800 }, { k: 'd', x: 0, z: -1500 }] }); if (t.a.bays.length) assert.equal(t.a.bay.n, 1);
});
test('missiles without a limit come back to the silo they left', () => {
  const t = begin({ loadout: { icbm: -1, deep: 0 } }); t.act({ a: 'icbm', x: 1200, z: -800 }); t.run(ICBM.prepare + 1); assert.equal(t.me().si[0], 'N'); t.run(12); assert.equal(t.me().si[0], 'n');
});
test('used hatches of the other kinds are counted', () => { const t = begin(); t.act({ a: 'missile', x: 0, z: -500, depth: 20 }); assert.deepEqual(t.me().hu, [1, 0, 0]); });
test('doors and the canister launcher move evenly on the screen between the reports', () => {
  const t = begin(), local = new Interpolator(), views = [], jitter = (i) => 0.02 * Math.abs(Math.sin(i * 12.9)); let ticks = 0, sent = [], n = 0;
  const watch = (seconds) => { // reports arrive unevenly, and the picture is drawn 144 times a second
    for (let i = 0; i < seconds / DT; i++) { t.run(DT / 2); if (++ticks % 3) sent.push({ at: t.g.time + jitter(ticks), snap: JSON.parse(JSON.stringify({ ...t.g.snapshotFor('a'), now: t.g.time })) }); while (n / 144 < t.g.time) { const at = n++ / 144; while (sent[0]?.at <= at) local.push(sent.shift().snap, at); const s = local.sample(at); if (s) views.push(s.me); } }
  };
  watch(0.5); t.act({ a: 'hatch', n: 3, on: true }); watch(ICBM.open + 0.5);
  const steps = (get) => views.slice(1).map((m, i) => get(m) - get(views[i])), way = (m) => m.hs?.find((d) => d[0] === 3)?.[1] ?? 0, up = steps(way), most = 1 / ICBM.open / 144;
  assert.equal(way(views.at(-1)), 1); const first = up.findIndex((d) => d > 0), last = up.findLastIndex((d) => d > 0), moving = up.slice(first + 15, last - 15);
  assert.ok(Math.max(...up) < most * 1.5, `no jumps: ${Math.max(...up) / most}`); assert.ok(moving.filter((d) => d < most * 0.4).length < moving.length * 0.02, `never stands still: ${moving.filter((d) => d < most * 0.4).length} of ${moving.length}`);
  views.length = 0; t.act({ a: 'hatch', n: 3, on: false }); watch(1.5); t.act({ a: 'hatch', n: 3, on: true }); watch(1); assert.ok(Math.max(...steps(way).map(Math.abs)) < most * 2.2, 'turning back half way does not jump');
  views.length = 0; t.dive(0); t.act({ a: 'rockets', x: 700, z: 900 }); watch(3); const pod = views.map((m) => m.pd?.[0] ?? 0); assert.ok(pod.at(-1) > 0.3); assert.ok(Math.max(...steps((m) => m.pd?.[0] ?? 0)) < 0.03);
});
