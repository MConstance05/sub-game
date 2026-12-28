import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { turnDepth } from '../src/ui/burstdepth.js';
import { DEEPNUKE, DEEPWAVE, ICBM, WARSHIP, burstAt, deepShelter, deepDamage, surfacesAfter, surfaceShare, shipWaveDamage } from '../src/sim/constants.js';

const sea = (deep) => ({ heightAt: () => -deep, lineBlocked: () => false });
function duel({ deep = 420, at = 0, depth = 200, ground, ...more } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: ground ?? sea(deep), random: () => 0.5, ...more }); g.time = 1; const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 1500, y: -15, orderY: -15, v: 0, thr: 1 }); Object.assign(b, { x: at, z: -500, y: -depth, orderY: -depth, v: 0, thr: 1 });
  return { g, a, b, run(s, until) { const all = []; for (let i = 0; i < s * 30; i++) { b.x = at; b.z = -500; b.y = b.orderY = -depth; g.tick(1 / 30); for (const { ev } of g.takeEvents()) { all.push(ev); if (until?.(ev)) return all; } } return all; } };
}
const fire = (t, burst) => { t.g.action('a', { a: 'icbm', deep: true, x: 0, z: -500, burst }); return t.run(ICBM.prepare + ICBM.flight + 12, (e) => e.e === 'boom'); };

test('the second nuclear missile comes down, sinks and goes off just above the sea floor', () => {
  const t = duel({ at: 900 }), seen = fire(t), b = seen.at(-1); assert.equal(b.k, 'deep'); assert.ok(Math.abs(b.y + 420 - DEEPNUKE.spare) < 3); assert.ok(seen.some((e) => e.e === 'icbm' && !('dp' in e))); assert.ok(seen.some((e) => e.e === 'splash')); assert.equal(t.a.deeps, 0); assert.equal(t.a.icbms, 1);
  const s = duel({ at: 900, deep: 230, depth: 60 }); assert.ok(Math.abs(fire(s).at(-1).y + 230 - DEEPNUKE.spare) < 3);
  const land = duel({ deep: 60, depth: 30 }); land.g.action('a', { a: 'icbm', deep: true, x: 0, z: -500 }); assert.equal(land.a.bay, null, 'too shallow for it');
});
test('it sinks those in the deep and hardly touches those near the surface, the opposite of the first', () => {
  const low = duel({ depth: 230 }); fire(low); low.run(1); assert.equal(low.b.alive, false);
  const high = duel({ depth: 12 }); fire(high); high.run(1); assert.ok(high.b.hull > 80, `${high.b.hull}`);
  const wide = duel({ depth: 230, at: DEEPNUKE.radius + 10 }); fire(wide); wide.run(1); assert.equal(wide.b.hull, 100);
  assert.ok(deepDamage(250, 200) > deepDamage(500, 200)); assert.ok(deepDamage(100, 5) < 40);
});
test('rock in between takes most of it, and both missiles can be used one after the other', () => {
  const t = duel({ depth: 230, at: 120, ground: { heightAt: () => -420, lineBlocked: () => true } }); fire(t); t.run(1); assert.ok(t.b.alive && t.b.hull > 40, `${t.b.hull}`);
  t.run(6); t.g.action('a', { a: 'icbm', x: 0, z: -500 }); assert.equal(t.a.bay.n, 0); t.run(ICBM.prepare + 1); assert.equal(t.a.icbms, 0);
});
test('a match without nuclear missiles has neither', () => { const t = duel({ off: ['icbm'] }); t.g.action('a', { a: 'icbm', deep: true, x: 0, z: -500 }); assert.equal(t.a.bay, null); });

test('it breaks out at the surface when the picture does, and its wave damages ships within 300 m', () => {
  for (const [y, ground, after] of [[-186, -200, 12.4], [-200, -214, 12.8], [-265, -279, 14.8], [-400, -700, 20.2], [-700, -1200, 29.3]]) { const now = surfacesAfter(y, ground); assert.ok(now <= after / 2 && now > after * 0.42, `${y}: ${now}`); } // Matt: at most half of what it first took
  assert.equal(shipWaveDamage(50), 100); assert.ok(shipWaveDamage(150) > shipWaveDamage(280)); assert.equal(shipWaveDamage(DEEPWAVE.near + 1), 0);
  const t = duel({ at: 1500, depth: 30, deep: 300 }), ship = (id, x) => { const q = { id, kind: 'ship', x, y: 0, z: -500, hdg: 0, v: 0, pitch: 0, roll: 0, hull: 100, leaks: [0, 0, 0, 0, 0, 0], holds: [0, 0, 0, 0, 0, 0], hits: [], lean: 0, fire: 0, cut: null, noise: 0, known: new Map(), shown: new Map() }; return q; };
  const all = [ship(901, 60), ship(902, 200), ship(903, 700)]; fire(t); const seen = []; let first = null;
  for (let i = 0; i < 30 * 45; i++) { t.g.time += 1 / 30; t.g.traffic = all; for (const w of t.g.greats) t.g.moveGreat(w, 1 / 30); for (const { ev } of t.g.takeEvents()) { seen.push(ev); if (ev.e === 'shipHit') first ??= i / 30; } }
  const share = surfaceShare(-286); for (const i of [0, 1]) { const lost = 100 - all[i].hull; assert.ok(lost > 1 && lost <= 100 * share + 1, `${lost}`); } assert.ok(all[0].hull < all[1].hull); assert.equal(all[2].hull, 100);
  assert.equal(seen.filter((e) => e.e === 'shipHit' && e.k === 'tide').length, 2); assert.ok(first > surfacesAfter(-286, -300) && first < surfacesAfter(-286, -300) + 4, `${first}`);
});
test('the deeper it goes off, the less of it reaches the surface', () => {
  for (const y of [-5, -30, -50]) assert.equal(surfaceShare(y), 1); let last = 1; for (let y = -60; y >= -390; y -= 20) { const now = surfaceShare(y); assert.ok(now < last, `${y}: ${now}`); last = now; }
  assert.ok(surfaceShare(-400) < 0.1 && surfaceShare(-440) > 0);
});
test('the wave strikes a boat on the surface nearby, and only rocks one further off', () => {
  const near = duel({ at: 200, depth: 4, deep: 300 }); fire(near); const before = near.b.hull; near.run(30); assert.ok(near.b.hull < before - 8, `${near.b.hull}`);
  const far = duel({ at: 640, depth: 4, deep: 300 }); fire(far); far.run(45); assert.equal(far.b.hull, 100);
});
test('every blast has its own number, and those whose clouds still stand are told to whoever comes back into the round', () => {
  const t = duel({ at: 900 }), first = fire(t).at(-1); t.g.nuclear({ x: 40, y: 0, z: 900, owner: 'a' }, -400); const second = t.g.takeEvents().map((q) => q.ev).find((e) => e.k === 'nuclear'); assert.ok(first.n > 0 && second.n > first.n);
  const told = () => t.g.snapshotFor('b').nb; assert.deepEqual(told().map((q) => [q.i, q.d]), [[first.n, 1], [second.n, 0]]); assert.equal(told()[1].x, 40);
  t.g.time += ICBM.cloud + 1; assert.equal(told().length, 0);
});
test('its captain can set how deep it goes off, from 50 m down to the sea floor, and is told so', () => {
  for (const [set, deep, want] of [[50, 420, 50], [180, 420, 180], [5, 420, 50], [-40, 420, 50], [900, 420, 406], [null, 420, 406], [undefined, 420, 406], ['60', 420, 406], [NaN, 420, 406], [200, 100, 86], [50, 64, 50]]) {
    assert.equal(burstAt(set, deep), want); const t = duel({ at: 900, deep, depth: 30 }), seen = fire(t, set); assert.equal(-seen.at(-1).y, want, `${set} in ${deep}`);
  }
  const t = duel({ at: 900 }); t.g.action('a', { a: 'icbm', deep: true, x: 0, z: -500, burst: 120 }); assert.equal(t.g.snapshotFor('a').me.ip[7], 120); let told = [], soon = 99;
  t.run(ICBM.prepare + ICBM.flight + 12, (e) => { const m = t.g.snapshotFor('a').ml.find((q) => q.dp); if (m) { told = m.to; soon = Math.min(soon, m.left); assert.ok(!t.g.snapshotFor('b').ml.some((q) => q.to || q.dp)); } return e.e === 'boom'; }); assert.deepEqual(told, [0, -500, 120]); assert.ok(soon < 25);
  const quick = duel({ at: 900 }), slow = duel({ at: 900 }); fire(quick, 50); fire(slow); assert.ok(slow.g.time - quick.g.time > 4, 'it sinks for less long');
});
test('set shallow it spares nobody close to it, and the deep is safer', () => {
  const top = duel({ depth: 12 }); fire(top, 50); top.run(0.1); assert.equal(top.b.alive, false); assert.ok(deepShelter(60, 12) < 0.25 && deepShelter(60, 12, 50) === 1);
  const off = duel({ depth: 12, at: 420 }); fire(off, 50); off.run(0.1); assert.ok(off.b.hull > 80, String(off.b.hull)); // further off the surface still shelters
  const under = [50, null].map((set) => { const t = duel({ depth: 300, at: 400 }); fire(t, set); t.run(0.1); return t.b.hull; }); assert.ok(under[0] > under[1] + 15, String(under));
  for (const d of [100, 300, 500]) assert.equal(deepDamage(d, 12, 406), deepDamage(d, 12)); // on a deep floor nothing has changed
});
test('the wheel sets the depth in steps of ten metres and stops at both ends', () => {
  let now = 0; const turn = (at, by, sea = 414, wait = 500) => turnDepth(at, by, sea, now += wait);
  assert.equal(turn(null, -120), 390); assert.equal(turn(390, -120), 380); assert.equal(turn(380, 100), 390); assert.equal(turn(390, 100), null); assert.equal(turn(null, 100), null); assert.equal(turn(50, -100), 50); assert.equal(turn(60, -100), 50);
  assert.equal(turn(200, -100, 414, 20), 180, 'a quick spin'); let at = 200; for (let i = 0; i < 10; i++) at = turn(at, 4); assert.equal(at, 210, 'a touchpad'); assert.equal(turn(300, -100, 150), 130, 'from what the sea allows there'); assert.equal(turn(null, -100, 40), null);
});
