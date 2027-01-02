import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { cleanRules } from '../src/sim/rules.js';
import { remembered } from '../src/ui/remember.js';
import { SKYPOD } from '../src/sim/constants.js';
import { incoming, mouthOf, cellOf } from '../src/sim/skypod.js';
import { AIRAT, AIRBOX, CELLAT, MOUNTS, DECK } from '../src/sim/ports.js';
import { buildTerrain } from '../src/sim/terrain.js';

const terrain = buildTerrain(), NAMES = ['podair', 'podshield', 'podgun'];
function match(k = 0, depth = 3) {
  const g = new Game({ players: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }], terrain: { ...terrain, heightAt: () => -400, lineBlocked: () => false } }); g.time = 5;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -depth, orderY: -depth, hdg: 0, v: 0, thr: 1, podLoad: k }); Object.assign(b, { x: 2600, z: 0, y: -60, orderY: -60, v: 0, thr: 1 }); return { g, a, b };
}
const run = (g, s, each = () => {}) => { const ev = []; for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); ev.push(...g.takeEvents().map((e) => e.ev)); each(); } return ev; };
const cruise = (g, b) => { b.y = b.orderY = -20; b.missiles = 9; b.missileCd = 0; g.fireMissile(b, { x: 0, z: 0, depth: 2, lock: 'a' }); }; // a real one, launched by the other boat

test('everyone has the load they picked, for the whole match', () => {
  const people = [['a', 2], ['b', 3], ['c', 9], ['d']].map(([id, pod]) => ({ id, name: id, pod })), g = new Game({ players: people, terrain }), held = () => people.map((p) => g.snapshotFor(p.id).me.lo); assert.deepEqual(held(), [2, 3, 0, 0]);
  g.time = 5; g.action('a', { a: 'podLoad', k: 1 }); run(g, 1); assert.deepEqual(held(), [2, 3, 0, 0], 'nothing changes it any more');
});
test("the computer's boats pick one too, and keep it when they come back", () => {
  const seen = new Set(); for (let i = 0; i < 12; i++) {
    const g = new Game({ players: [{ id: 'a', name: 'Ann' }], terrain, practice: true, captains: ['hunter', 'gunner', 'trapper'] }), bots = () => [...g.subs.values()].filter((s) => s.target), had = new Map(bots().map((s) => [s.id, s.podLoad]));
    for (const k of had.values()) seen.add(k); for (const s of bots()) { g.subs.delete(s.id); g.spawnTarget(s.target); } for (const s of bots()) assert.equal(s.podLoad, had.get(s.id));
  }
  assert.equal(seen.size, 4);
});
test('raised, each load stays up and looks round without firing, until it is called back or the boat dives', () => {
  NAMES.forEach((name, i) => {
    const { g, a } = match(i + 1), seen = new Set(); g.action('a', { a: 'rockets' }); const ev = run(g, 25, () => a.pod && seen.add(Math.round(a.pod.yaw * 2)));
    assert.equal(a.pod?.stage, 'up', name); assert.ok(seen.size > 4, `${name} looks round`); assert.ok(!ev.some((e) => e.e === 'podShot' || e.e === 'podGun')); assert.equal(a.podLeft[i + 1], SKYPOD[name].count);
    if (i) g.action('a', { a: 'rockets' }); else a.y = a.orderY = -30; run(g, 8); assert.equal(a.pod, null, `${name} is folded away`);
  });
  const { g, a } = match(1, 12); g.action('a', { a: 'rockets' }); assert.equal(a.pod, null, 'only on the surface');
});
test('missile defence and the gun shoot down cruise missiles by themselves, and anti-air leaves them alone', () => {
  const stops = [1, 2, 3].map((k) => { let n = 0; for (let i = 0; i < 12; i++) { const { g, a, b } = match(k); a.hull = 1e5; g.action('a', { a: 'rockets' }); run(g, 3); cruise(g, b); n += run(g, 40).some((e) => e.e === 'antiHit'); assert.ok(k === 1 || a.podLeft[k] < SKYPOD[NAMES[k - 1]].count); } return n; });
  assert.equal(stops[0], 0); assert.ok(stops[1] >= 7, `${stops}`); assert.ok(stops[2] >= 1, `${stops}`);
});
test('none of them goes for an SLBM or for a missile of a friend', () => {
  const { g, a, b } = match(2); cruise(g, b); assert.equal(g.missiles.length, 1); Object.assign(g.missiles[0], { x: 700, y: 30, z: 0, phase: 1 }); assert.equal(incoming(g, a, SKYPOD.podshield).length, 1);
  g.missiles[0].big = true; assert.equal(incoming(g, a, SKYPOD.podshield).length, 0); g.missiles[0].big = false; g.missiles[0].owner = 'a'; assert.equal(incoming(g, a, SKYPOD.podshield).length, 0);
});
test('missiles leave where the model has its cells', () => {
  assert.equal(CELLAT.length, SKYPOD.podshield.count); assert.equal(AIRAT.length, SKYPOD.podair.count); assert.equal(MOUNTS.podair.up, DECK + AIRBOX.pin);
  const s = { x: 0, y: 0, z: 0, hdg: 0 }, m = mouthOf(s, { yaw: 0, el: 0 }, 'podshield', CELLAT[0]), L = MOUNTS.podshield; assert.ok(Math.abs(m.z - (L.z - L.reach)) < 0.01); assert.ok(Math.abs(m.y - (L.up + CELLAT[0][1])) < 0.01); assert.ok(Math.abs(m.x - CELLAT[0][0]) < 0.01);
});
test('a missile against aircraft leaves the cell that is next, and the launcher holds still until it is out', () => {
  const { g, a, b } = match(1); b.y = b.orderY = -12; run(g, 0.3); g.action('b', { a: 'awacs' }); const q = g.aircraft[0], put = (x) => Object.assign(q, { x, y: 250, z: -300 }); put(700); g.action('a', { a: 'rockets' });
  let shot = null; for (let i = 0; i < 300 && !shot; i++) { put(700); g.tick(1 / 30); shot = g.takeEvents().map((e) => e.ev).find((e) => e.e === 'podShot'); }
  assert.ok(shot, 'it fires'); assert.equal(shot.n, 0); assert.ok(g.sams.some((m) => m.id === shot.i), 'the report says which missile it is'); const aim = () => [a.pod.yaw, a.pod.el], held = aim();
  for (let i = 0; i < 5; i++) { put(-700); g.tick(1 / 30); assert.deepEqual(aim(), held); } for (let i = 0; i < 20; i++) { put(-700); g.tick(1 / 30); } assert.notDeepEqual(aim(), held, 'and then it turns again');
});
test('with more missiles than cells it goes round them again, also after it was folded away', () => {
  const { a } = match(2); a.used.podshield = 23; assert.equal(cellOf(a, 2), 2); const { g, a: s } = match(2); s.used.podshield = 23; g.action('a', { a: 'rockets' }); assert.equal(s.pod.n, 2);
});
test('where the match has none of the load somebody picked, they get the first there is', () => {
  const load = (o, pod) => new Game({ players: [{ id: 'a', name: 'Ann', pod }], terrain, ...o }).subs.get('a').podLoad;
  assert.equal(load({ off: ['podair'] }, 1), 0); assert.equal(load({ off: ['rockets', 'podair'] }, 1), 2); assert.equal(load({ off: ['rockets'] }, 3), 3);
  assert.equal(load({ loadout: cleanRules({ full: true, loadout: { podgun: 0 } }).loadout }, 3), 0);
});
test('it is picked in the lobby, each for themselves, and stays as it is once the match runs, also for somebody who comes back', (t) => {
  const r = new Room('TEST', () => {}), join = (token) => { const c = { open: true, busy: false, send() {}, close() {} }; r.add(c, 'P', token); return c; }, one = join(), two = join(); t.after(() => { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); });
  r.handle(one.player, { t: 'launcher', pod: 2 }); r.handle(two.player, { t: 'launcher', pod: 1 }); r.handle(two.player, { t: 'ready', on: true, rev: r.rev });
  r.handle(two.player, { t: 'launcher', pod: 1 }); assert.ok(two.player.ready, 'the same again changes nothing'); r.handle(two.player, { t: 'launcher', pod: 3 }); assert.ok(!two.player.ready); r.handle(two.player, { t: 'ready', on: true, rev: r.rev });
  r.handle(one.player, { t: 'start' }); clearInterval(r.timer); const held = () => [one, two].map((c) => r.game.snapshotFor(c.player.id).me.lo); assert.deepEqual(held(), [2, 3]);
  r.disconnected(two.player, two); const back = join(two.player.token); assert.equal(back.player, two.player); r.handle(back.player, { t: 'launcher', pod: 0 }); assert.deepEqual(held(), [2, 3]); assert.equal(back.player.pod, 3);
});
test('what was picked is remembered, and nonsense is canisters', () => { assert.equal(remembered({ pod: 2 }).pod, 2); for (const pod of [undefined, 7, -1, '2', 1.5, null]) assert.equal(remembered({ pod }).pod, 0); });

test('with the launcher up, whatever it holds, every missile and a strike plan can be launched, and it stays up and goes on with its work', () => {
  for (let k = 0; k < 4; k++) {
    const { g, a } = match(k), up = () => { if (!a.pod) { a.podCd = 0; g.action('a', { a: 'rockets', x: 900, z: 0 }); } }, sent = () => [a.missiles, a.hypers, a.icbms, a.deeps]; up(); run(g, 3); assert.equal(a.pod.stage, 'up'); const was = sent();
    g.action('a', { a: 'missile', x: 0, z: -1200, depth: 20 }); run(g, 3); g.action('a', { a: 'hyper', x: 0, z: -2400, depth: 20 }); run(g, 3); assert.deepEqual(sent(), [was[0] - 1, was[1] - 1, was[2], was[3]]);
    g.action('a', { a: 'plan', sync: true, shots: [{ k: 'm', x: 0, z: -1200 }, { k: 'h', x: 0, z: -2400 }, { k: 'n', x: 1500, z: 0 }, { k: 'd', x: 0, z: 1500 }] }); assert.ok(a.plan && a.bay && a.bays.length === 1, NAMES[k - 1] ?? 'canisters');
    run(g, 50, () => { a.hull = 100; if (!k) up(); else assert.equal(a.pod.stage, 'up'); }); assert.deepEqual(sent(), [was[0] - 2, was[1] - 2, was[2] - 1, was[3] - 1]); assert.equal(a.plan, null);
  }
});
test('and the other way round it comes up while an SLBM is being prepared, and while its doors stand open', () => {
  for (let k = 0; k < 4; k++) for (const s of [2, 36]) { const { g, a } = match(k); g.action('a', { a: 'icbm', x: 1500, z: 0 }); run(g, s); assert.equal(!!a.bay.open, s === 36); g.action('a', { a: 'rockets', x: 900, z: 0 }); run(g, 2.5); assert.equal(a.pod.lift, 1); const left = a.icbms; run(g, 41 - s); assert.equal(a.icbms, left - 1); }
});
test('an SLBM from the rearmost silo passes clear of the raised launcher, also at full speed', () => {
  const { g, a } = match(1); a.thr = 5; run(g, 25); g.action('a', { a: 'rockets' }); run(g, 3); const n = 14; a.silos[n].full = true; g.action('a', { a: 'icbm', x: a.x, z: a.z + 1500 }); Object.assign(a.bay, { n, open: true, t: 39.9 }); let near = 99;
  run(g, 5, () => { const m = g.missiles.find((q) => q.big); if (!m || !a.pod) return; for (let u = -5; u <= 5; u += 0.5) { const f = Math.cos(m.pitch) * u, x = m.x + Math.sin(m.hdg) * f - a.x, y = m.y + Math.sin(m.pitch) * u - a.y, z = m.z - Math.cos(m.hdg) * f - a.z; if (y > 6 && y < 10) near = Math.min(near, Math.hypot(x, z - MOUNTS.podair.z)); } });
  assert.ok(a.v > 25); assert.ok(near > 3 + 0.86, `${near}`);
});
test("a computer's boat with its launcher up launches its missiles from the surface", () => {
  const g = new Game({ players: [{ id: 'a', name: 'Ann' }], terrain: { ...terrain, heightAt: () => -400, lineBlocked: () => false }, practice: true, captains: ['gunner'] }), s = [...g.subs.values()].find((q) => q.target), a = g.subs.get('a'); g.time = 200; let sent = 0;
  for (let i = 0; i < 120 * 30 && !sent; i++) { Object.assign(a, { x: 0, z: 0, y: -20, orderY: -20, v: 0, thr: 1, hull: 100 }); s.hull = 100; s.podLoad = 1; if (i === 0) Object.assign(s, { x: 1100, z: 0, y: -3, orderY: -3 }); s.deck ??= { kind: 1, left: 45, idle: 0 }; s.deck.idle = 0; s.deck.left = 45; s.raidCd = s.fireCd = s.icbms = s.deeps = 0; a.exposed = 10; const was = s.missiles + s.hypers; g.tick(1 / 30); g.takeEvents(); if (s.missiles + s.hypers < was) { sent++; assert.equal(s.pod?.stage, 'up'); assert.ok(-s.y < 8); } }
  assert.equal(sent, 1);
});
