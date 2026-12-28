import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { ICBM, MISSILE, PLAN } from '../src/sim/constants.js';

const DT = 1 / 30, terrain = buildTerrain(7);
function begin(y = -12, more = {}) {
  const g = new Game({ players: [{ id: 'a', name: 'A', hyper: 0 }, { id: 'b', name: 'B' }], terrain, random: () => 0.4, ...more }), a = g.subs.get('a'), b = g.subs.get('b'), log = [], emit = g.emit.bind(g); g.time = 1; let depth = y;
  g.emit = (e, to) => { if (['missile', 'icbm', 'planEnd', 'planOn', 'bayOff', 'orbitHunt', 'sam', 'samNo', 'boom'].includes(e.e)) log.push({ ...e, at: g.time }); emit(e, to); };
  const hold = () => { Object.assign(a, { x: 0, z: 900, y: depth, orderY: depth, v: 0, vy: 0, thr: 1, hull: 100 }); Object.assign(b, { x: -2000, z: 0, y: -260, orderY: -260, v: 0, hull: 100 }); g.over = null; }; hold();
  return { g, a, b, log, hold, run: (s) => { for (let i = 0; i < s / DT; i++) { hold(); g.tick(DT); } }, dive: (d) => { depth = d; hold(); }, count: (e) => log.filter((q) => q.e === e).length };
}
const cruise = (n) => Array.from({ length: n }, (_, i) => ({ k: 'm', x: -900 + i * 150, z: -600 })), nukes = [{ k: 'n', x: 1200, z: -800 }, { k: 'd', x: -1100, z: -1200 }];
const deep = [[-1100, -1200], [1500, 1500], [-1500, 1200], [0, -1500], [600, -1500]].find(([x, z]) => terrain.heightAt(x, z) < -170); Object.assign(nukes[1], { x: deep[0], z: deep[1] });

test('together: cruise missiles wait for the open doors, then go two seconds apart, with both nukes a few seconds after each other', () => {
  const t = begin(); t.g.action('a', { a: 'plan', sync: true, shots: [...cruise(6), ...nukes] }); assert.ok(t.a.bay && t.a.bays.length === 1); t.run(ICBM.prepare - PLAN.lead - 1); assert.equal(t.count('missile'), 0); assert.equal(t.g.snapshotFor('a').me.sp[2], 1); assert.ok(t.g.snapshotFor('a').me.bays?.length === 1);
  t.run(16); const m = t.log.filter((q) => q.e === 'missile').map((q) => q.at), n = t.log.filter((q) => q.e === 'icbm' && q.own).map((q) => q.at); assert.equal(m.length, 6); assert.equal(n.length, 2);
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(m[i] - m[i - 1] - MISSILE.cooldown) < 0.1); assert.ok(Math.abs(n[0] - m[0] - PLAN.lead) < 0.1); assert.ok(Math.abs(n[1] - n[0] - PLAN.apart) < 0.1);
  assert.equal(t.a.missiles, MISSILE.count - 6); assert.equal(t.a.icbms, 0); assert.equal(t.a.deeps, 0); assert.equal(t.a.plan, null); assert.equal(t.log.find((q) => q.e === 'planEnd').why, 'done');
});
test('not together: the cruise missiles leave at once, the nukes when they are ready', () => {
  const t = begin(); t.g.action('a', { a: 'plan', sync: false, shots: [...cruise(12), nukes[0]] }); t.run(24); assert.equal(t.count('missile'), 12); assert.equal(t.count('icbm'), 0); t.run(18); assert.ok(t.count('icbm') > 0); assert.equal(t.a.plan, null);
});
test('it starts only shallow enough, and going deeper ends it and keeps what has not left', () => {
  const t = begin(-60); t.g.action('a', { a: 'plan', sync: false, shots: cruise(4) }); assert.ok(!t.a.plan); t.dive(-28); t.g.action('a', { a: 'plan', sync: false, shots: [...cruise(6), ...nukes] }); t.run(5); const sent = t.count('missile'); assert.ok(sent >= 2 && sent < 6); t.dive(-ICBM.abort - 4); t.run(1);
  const end = t.log.find((q) => q.e === 'planEnd'); assert.equal(end.why, 'deep'); assert.equal(end.m, sent); t.run(60); assert.equal(t.count('missile'), sent); assert.equal(t.count('icbm'), 0); assert.equal(t.a.missiles, MISSILE.count - sent); assert.equal(t.a.icbms, 1); assert.equal(t.a.deeps, 1); assert.ok(!t.a.bay && !t.a.bay2);
});
test('it can be called off, and nonsense does nothing', () => {
  const t = begin(); t.g.action('a', { a: 'plan', sync: true, shots: [...cruise(3), ...nukes] }); t.run(5); t.g.action('a', { a: 'plan', off: true }); assert.equal(t.a.plan, null); t.run(50); assert.equal(t.count('missile') + t.count('icbm'), 0);
  for (const shots of [null, 'x', [null, 5, { k: 'm' }, { k: 'q', x: 1, z: 1 }, { k: 'm', x: 'a', z: NaN }], [{ k: 'n', ship: true }]]) { t.g.action('a', { a: 'plan', shots }); assert.ok(!t.a.plan); }
  t.g.action('a', { a: 'plan', shots: cruise(40) }); t.run(40); assert.equal(t.a.missiles, 0); assert.equal(t.count('missile'), 12);
});
test('a missile too close to its target is passed over, and the rest still go', () => {
  const t = begin(); t.g.action('a', { a: 'plan', shots: [{ k: 'm', x: 0, z: 800 }, ...cruise(2)] }); t.run(8); assert.equal(t.count('missile'), 2); const end = t.log.find((q) => q.e === 'planEnd'); assert.equal(end.lost, 1); assert.equal(t.a.missiles, MISSILE.count - 2);
});
test('a plan can aim at the orbital ship, and open doors are seen once', () => {
  const t = begin(-12, { orbital: true }); t.g.action('a', { a: 'plan', sync: true, shots: [{ k: 'n', ship: true }, nukes[1]] }); t.run(37); assert.equal(t.g.snapshotFor('a').me.ip[4], 1); assert.equal(t.count('orbitHunt'), 1); t.run(7); assert.ok(t.g.missiles.some((m) => m.sky)); assert.ok(t.g.missiles.some((m) => m.deep));
});
test('with more nuclear missiles aboard a plan sends as many of each kind as there are, each from a silo of its own', () => {
  const t = begin(-12, { loadout: { icbm: 10, deep: 6 } }), all = [...Array.from({ length: 11 }, (_, i) => ({ k: 'n', x: 1200, z: -800 - i * 20 })), ...Array.from({ length: 6 }, () => nukes[1])]; t.g.action('a', { a: 'plan', shots: all });
  assert.equal(t.a.bays.length, 15); const silos = [t.a.bay, ...t.a.bays].map((b) => b.n); assert.equal(new Set(silos).size, 16); assert.ok(silos.every((n) => n >= 0 && n < 16)); t.g.action('a', { a: 'icbm', x: 0, z: -900 }); // one more order now calls the first one off, or does nothing
  assert.ok(t.g.snapshotFor('a').me.iq.length >= 14);
});
test('sixteen leave one after another, and the captain is told how many of each did', () => {
  const t = begin(-12, { loadout: { icbm: 10, deep: 6 } }); t.g.action('a', { a: 'plan', shots: [...Array.from({ length: 10 }, () => nukes[0]), ...Array.from({ length: 6 }, () => nukes[1])] }); t.run(ICBM.prepare + 16 * PLAN.apart + 2);
  assert.equal(t.log.filter((q) => q.e === 'icbm' && q.own).length, 16); assert.equal(t.a.icbms, 0); assert.equal(t.a.deeps, 0); const end = t.log.find((q) => q.e === 'planEnd'); assert.equal(end.why, 'done'); assert.equal(end.n, 10); assert.equal(end.d, 6); t.run(12); assert.equal(t.a.bay, null); assert.equal(t.a.bays.length, 0);
});
test('called off halfway, what has not left stays on board', () => {
  const t = begin(-12, { loadout: { icbm: 6, deep: -1 } }); t.g.action('a', { a: 'plan', shots: Array.from({ length: 6 }, () => nukes[0]) }); t.run(ICBM.prepare + 2 * PLAN.apart + 1); t.dive(-45); t.run(1);
  const end = t.log.find((q) => q.e === 'planEnd'); assert.equal(end.why, 'deep'); assert.equal(end.n, 3); assert.equal(t.a.icbms, 3); assert.equal(t.a.deeps, Infinity);
});
test('together can be switched on a plan under way until its first missile leaves, and not after', () => {
  const t = begin(), order = (more) => t.g.action('a', { a: 'plan', ...more }), sp = () => t.g.snapshotFor('a').me.sp;
  order({ sync: true, shots: [...cruise(4), nukes[0]] }); t.run(10); assert.equal(t.count('missile'), 0); assert.deepEqual(sp(), [0, 4, 1, 1]);
  order({ sync: false }); t.run(1); assert.equal(t.count('missile'), 1); assert.equal(sp()[3], 0); assert.ok(t.a.bay && !t.a.bay.gone);
  order({ sync: true }); t.run(8); assert.equal(t.count('missile'), 4); assert.equal(t.a.plan.sync, false); t.run(30); assert.equal(t.a.icbms, 0); assert.equal(t.log.find((q) => q.e === 'planEnd').why, 'done');
  const u = begin(); u.a.missileCd = 5; u.g.action('a', { a: 'plan', sync: false, shots: [...cruise(2), nukes[0]] }); u.run(2); assert.equal(u.count('missile'), 0);
  u.g.action('a', { a: 'plan', sync: true }); u.run(ICBM.prepare - PLAN.lead - 4); assert.equal(u.count('missile'), 0); u.run(8); assert.equal(u.count('missile'), 2); assert.equal(u.a.icbms, 0);
});
test('a shot with a number can be moved until its missile leaves, and goes to the last place it was given', () => {
  const t = begin(), order = (more) => t.g.action('a', { a: 'plan', ...more });
  order({ sync: true, shots: [...cruise(3).map((q, i) => ({ ...q, i })), { ...nukes[0], i: 7 }, { ...nukes[1], i: 8 }] }); t.run(20);
  order({ aim: [{ i: 1, x: 500, z: -700, depth: 60, lock: 'b' }, { i: 7, x: -1300, z: -400 }, { i: 8, x: 0, z: 800 }, { i: 99, x: 1, z: 1 }, null, { i: 2, x: 'a', z: 4 }] }); t.run(24);
  const at = t.g.missiles.map((m) => [Math.round(m.tx), Math.round(m.tz)].join()), all = t.log.find((q) => q.e === 'planEnd'); assert.ok(at.includes('500,-700')); assert.ok(at.includes('-1300,-400')); assert.ok(at.includes(`${deep[0]},${deep[1]}`)); // too close to yourself: it keeps its place
  const m = t.g.missiles.find((q) => Math.round(q.tx) === 500); assert.equal(m.lock, 'b'); assert.equal(m.ty, -60); assert.equal(m.seek, true); assert.deepEqual([...all.i].sort(), [0, 1, 2, 7, 8]);
});
test('missiles whose target has sunk stay on board, and the rest still go together', () => {
  const t = begin(), order = (more) => t.g.action('a', { a: 'plan', ...more });
  order({ sync: true, shots: [...cruise(4).map((q, i) => ({ ...q, i })), { ...nukes[0], i: 7 }, { ...nukes[1], i: 8 }] }); t.run(10); order({ aim: [{ i: 0, off: true }, { i: 3, off: true }, { i: 7, off: true }] }); t.run(20); assert.equal(t.count('missile'), 0); t.run(25);
  assert.equal(t.count('missile'), 2); assert.equal(t.a.icbms, 1); assert.equal(t.a.deeps, 0); const end = t.log.find((q) => q.e === 'planEnd'); assert.equal(end.why, 'done'); assert.deepEqual([...end.i].sort(), [1, 2, 8]);
});
test('a deep SLBM on the plan keeps the depth it was set to, and it can be changed until it leaves', () => {
  const t = begin(-12), d = nukes[1]; t.g.action('a', { a: 'plan', shots: [{ ...d, i: 5, burst: 90 }] }); assert.equal(t.g.snapshotFor('a').me.ip[7], 90);
  t.g.action('a', { a: 'plan', aim: [{ k: 'd', i: 5, x: d.x, z: d.z, burst: 60 }] }); assert.equal(t.g.snapshotFor('a').me.ip[7], 60); t.run(ICBM.prepare + ICBM.flight + 6);
  assert.equal(t.log.find((q) => q.e === 'boom' && q.k === 'deep').y, -60);
});
