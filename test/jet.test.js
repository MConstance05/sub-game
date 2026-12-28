// The fighter jet: calling it, how it flies, its weapons, its defences, and those who shoot at it
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { Slimmer, Filler } from '../src/net/slim.js';
import { Interpolator } from '../src/net/interp.js';
import { buildTerrain } from '../src/sim/terrain.js';
import { addWarship } from '../src/sim/warship.js';
import { JET, HELI, WORLD, SUB, ICBM } from '../src/sim/constants.js';
import { fallTime, dropAt, offNose, lead, vapour, KINDS } from '../src/sim/jetaim.js';
import { hurt } from '../src/sim/jet.js';
import { fit, wound, struckAt, anywhere, powerless, stopped, wild } from '../src/sim/jetparts.js';
import { orders, remembered, forget, isUsual } from '../src/ui/remember.js';
import { cleanRules, describe, START } from '../src/sim/rules.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// `a` near the middle at periscope depth, `b` far off and deep. `load`: a jet is already over the place
function set({ seed = 5, y = -12, terrain = flat, load = 'air', at = { x: 300, z: 0 }, more = {} } = {}) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain, random: seeded(seed), ...more }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b'), stick = { f: 0, s: 0, u: 0, h: 0, p: 0, g: 0 }; Object.assign(a, { x: 0, z: 0, y, orderY: y, thr: 1, v: 0 }); Object.assign(b, { x: 2300, z: 2000, y: -200, orderY: -200, thr: 1, v: 0 });
  const o = { g, a, b, stick, seen: [], hold: false, y, by: -200, jet: (id = 'a') => g.aircraft.find((q) => q.owner === id && q.kind === 'jet'), snap: (id = 'a') => g.snapshotFor(id), me: (id = 'a') => g.snapshotFor(id).me,
    call(l = load, p = at, id = 'a') { if (id === 'b') b.y = o.by = -12; g.over = null; g.action(id, { a: 'jet', load: l, ...p }); return o.jet(id); },
    over(l, p = at, id = 'a') { const q = o.call(l, p, id); Object.assign(q, { x: p.x, z: p.z + 400, y: 300, hdg: 0, v: JET.cruise, state: 'on' }); return q; },
    run(s, f) { for (let i = 0; i < s * 30; i++) { if (f?.() === false) return; a.y = a.orderY = o.y; b.y = b.orderY = o.by; a.v = b.v = 0; g.over = null; if (o.hold) g.input('a', { thr: 1, rud: 0, dive: 0, fly: stick }); g.tick(1 / 30); o.seen.push(...g.takeEvents().map((e) => ({ ...e.ev, to2: e.to }))); } return o.jet(); },
    fly() { o.hold = true; g.action('a', { a: 'jetFly', on: true }); return o.jet(); }, has: (e, f = () => true) => o.seen.some((q) => q.e === e && f(q)), n: (e) => o.seen.filter((q) => q.e === e).length };
  return o;
}
const ship = (o, x, z) => { const w = addWarship(o.g); Object.assign(w, { x, z, hdg: 0, course: 0 }); return w; };

test('it needs the radio: a mast, the surface or a buoy, and a loadout that exists', () => {
  const deep = set({ y: -100 }); deep.call(); assert.ok(!deep.jet());
  const o = set(); for (const load of [undefined, 'x', 'toString', '__proto__', 7, null, {}, ['air']]) { o.call(load ?? null); assert.ok(!o.jet(), String(load)); }
  o.g.action('a', { a: 'jet', load: 'air', x: NaN, z: 0 }); o.g.action('a', { a: 'jet', load: 'air', x: 1e9, z: 0 }); assert.ok(!o.jet());
  for (const load of KINDS) { const k = set(), q = k.call(load); assert.equal(q.main, JET.loads[load][1]); assert.equal(q.heat, 2); assert.equal(q.rounds, JET.gun.rounds); }
});
test('one at a time, five minutes of fuel, then it leaves the map, and the next is ready five minutes later', () => {
  const o = set(); o.run(0.1); const q = o.call(); o.call('bomb', { x: -200, z: 100 }); assert.equal(o.g.aircraft.length, 1); assert.equal(q.load, 'air'); assert.equal(q.cx, -200, 'another call moves it');
  o.run(40); assert.equal(q.state, 'on'); assert.ok(o.has('onStation')); assert.equal(o.me().jc, 0); assert.equal(o.me().jcd, 0);
  o.run(299); assert.ok(o.has('leaving')); assert.equal(o.g.aircraft.length + (o.jet() ? 0 : 1), 1); o.run(40); assert.ok(!o.jet(), 'gone'); const left = o.me().jcd; assert.ok(left > 230 && left < 300, `${left}`);
  o.call(); assert.ok(!o.jet()); o.run(left + 1); assert.equal(o.me().jc, 1); assert.ok(o.a.alive); assert.equal(o.me().lk, 1); o.call('sdb'); assert.equal(o.jet().load, 'sdb');
});
test('shot down, the five minutes start at once', () => {
  const o = set(), q = o.over(); q.hp = 1; o.g.time = 5; o.run(20); q.state = 'fall'; q.vy = 0; q.spin = 0.7; o.run(0.1); assert.ok(o.me().jcd >= 299); o.call(); assert.equal(o.g.aircraft.filter((k) => k.kind === 'jet').length, 1);
});
test('left alone it stays over an area 1.6 km across', () => {
  assert.equal(JET.patrol, 800);
  for (const at of [{ x: 0, z: 0 }, { x: 1500, z: 900 }]) { const o = set({ at }), q = o.over('air', at); let most = 0, least = Infinity; o.run(20); o.run(100, () => { const d = Math.hypot(q.x - at.x, q.z - at.z); most = Math.max(most, d); least = Math.min(least, d); assert.ok(q.y > 100 && q.y < 500); }); assert.ok(most < JET.patrol + 40, `${most}`); assert.ok(least > 200, `${least}`); }
});
test('flown by hand it goes where the nose is pointed, banks into its turns and keeps within its speeds', () => {
  const o = set(), q = o.over(); o.fly(); o.run(0.2); assert.equal(o.me().fy, q.id); o.stick.h = 1.5; o.run(1); assert.ok(q.roll > 0.8, `${q.roll}`); o.run(4); assert.ok(Math.abs(q.hdg - 1.5) < 0.05); assert.ok(Math.abs(q.roll) < 0.15);
  q.x = 0; q.z = 0; o.stick.f = 1; o.run(5, () => { o.stick.h += 0.004; }); assert.ok(q.v > 280 && q.v < JET.fast * 1.06, `${q.v}`); o.stick.f = -1; o.run(12, () => { o.stick.h += 0.01; }); assert.ok(q.v < 125, `${q.v}`);
  o.stick.f = 0; o.stick.p = 0.6; const y = q.y; o.run(2); assert.ok(q.y > y + 80); o.stick.p = 1.2; o.run(20, () => { o.stick.h += 0.02; }); assert.ok(q.y < JET.ceiling + 60, `${q.y}`);
  o.stick.p = -1.2; let low = Infinity; o.run(25, () => { o.stick.h += 0.02; low = Math.min(low, q.y); }); assert.ok(low > 14, `${low}`); // it pulls up by itself
});
test('it never flies into land and never leaves the map while it is flown', () => {
  for (const [map, layout] of [['small', 'islands'], ['medium', undefined], ['large', undefined]]) {
    const T = buildTerrain(); T.use?.(map, layout); const o = set({ terrain: T, seed: 2, at: { x: 0, z: 0 } }), q = o.over('air', { x: 0, z: 0 }), R = seeded(9); q.y = Math.max(300, T.heightAt(q.x, q.z) + 200); o.fly(); let low = Infinity, far = 0, over = 0;
    for (let k = 0; k < 80; k++) { Object.assign(o.stick, { f: R() < 0.7 ? 1 : 0, p: -0.3 - R(), h: k % 5 ? o.stick.h + R() - 0.5 : Math.atan2(-q.x, q.z) + (R() - 0.5) * 2 }); o.run(2.5, () => { q.left = 60; const h = T.heightAt(q.x, q.z); low = Math.min(low, q.y - Math.max(0, h)); far = Math.max(far, Math.hypot(q.x, q.z)); if (h > 5) over++; }); }
    assert.ok(q.pilot, map); assert.ok(low > 11.5, `${map} ${low}`); assert.ok(far < WORLD.half - 150, `${map} ${far} of ${WORLD.half}`);
    T.use?.('medium', undefined);
  }
});
test('without a link, or with nobody at the stick, the computer takes it back', () => {
  const o = set(), q = o.over(); o.fly(); o.run(1); o.y = -90; o.run(2); assert.ok(!q.pilot); assert.ok(o.has('flyOff', (e) => e.why === 'link' && e.k === 'jet')); o.run(30); assert.ok(o.jet(), 'and flies on');
  const p = set(), r = p.over(); p.fly(); p.run(1); p.hold = false; p.run(3); assert.ok(!r.pilot && p.has('flyOff', (e) => e.why === 'idle'));
  const t = set(), u = t.over(); t.fly(); u.left = 1; t.run(1.5); assert.ok(t.has('flyOff', (e) => e.why === 'time')); assert.equal(u.state, 'go');
});
test('nonsense from a player does nothing', () => {
  const o = set(), q = o.over('bomb'); o.fly(); o.run(0.2); for (const fly of [null, 7, 'x', [], { f: NaN, s: 'a', u: Infinity, h: NaN, p: {}, g: 'yes' }, { p: 1e9, h: 1e300 }]) o.g.input('a', { fly });
  for (const m of [{}, { w: 7 }, { w: 'main' }, { w: 'main', x: NaN, z: 1 }, { w: 'heat', lock: {} }, { w: 'heat', lock: 'a' }]) o.g.action('a', { a: 'jetFire', ...m });
  o.run(2); for (const k of ['x', 'y', 'z', 'hdg', 'pitch', 'roll', 'v']) assert.ok(Number.isFinite(q[k]), k); assert.equal(q.main, 2); assert.equal(q.heat, 2);
});

test('the gun: eight seconds of fire, and enough of it wrecks another jet', () => {
  const o = set(), q = o.over(); o.fly(); o.stick.g = 1; o.run(1); assert.ok(Math.abs(q.rounds - JET.gun.rounds + 60) <= 6, `${q.rounds}`); o.run(7.3); assert.equal(q.rounds, 0); assert.equal(o.g.slugs.length > 0, true); o.run(2); assert.equal(o.g.slugs.length, 0);
  let won = 0; for (let seed = 0; seed < 12; seed++) {
    const p = set({ seed }), j = p.over(), k = p.over('air', { x: 300, z: -350 }, 'b'); p.y = p.by = -12; k.think = 1e9; Object.assign(k, { y: 300 }); p.fly(); p.run(8, () => { if (k.state === 'fall' || p.g.aircraft.indexOf(k) < 0) return false; const t = lead(j, k); p.stick.h = Math.atan2(t.x - j.x, -(t.z - j.z)); p.stick.p = Math.atan2(t.y - j.y, Math.hypot(t.x - j.x, t.z - j.z)); p.stick.g = offNose(j, t) < 0.03 ? 1 : 0; p.stick.f = 0.6; }); if (k.state === 'fall' || fit(k).turn < 0.75 || fit(k).thrust < 0.7) won++; }
  assert.ok(won >= 8, `${won} of 12`);
});
test('the gun scratches a boat on the surface and not one under it', () => {
  for (const [by, hit] of [[-SUB.surfaceDepth, true], [-15, false]]) { const o = set(), q = o.over('air', { x: 0, z: 0 }); o.by = by; Object.assign(o.b, { x: 0, z: -400, hdg: 0 }); o.fly(); o.stick.p = Math.atan2(-q.y, 800); o.stick.g = 1; Object.assign(q, { pitch: o.stick.p }); o.run(1.2, () => { const d = Math.hypot(q.x - o.b.x, q.z - o.b.z); o.stick.p = Math.atan2(-q.y, d); }); o.stick.g = 0; o.run(1); assert.equal(o.b.hull < 100, hit, `${by} ${o.b.hull}`); assert.ok(o.b.hull > 78); }
});
test('radar missiles and heat seekers bring down jets, helicopters and radar planes, and flares and the jammer save some', () => {
  const down = (kind, w, flares) => { let n = 0; for (let seed = 0; seed < 40; seed++) {
    const o = set({ seed, more: {} }), q = o.over(), far = w === 'heat' ? 600 : 1100; o.y = o.by = -12; q.think = 1e9; let k;
    if (kind === 'jet') { k = o.over('air', { x: 300, z: 0 }, 'b'); k.think = 1e9; } else { o.b.y = -12; o.g.action('b', { a: kind === 'heli' ? 'heli' : 'awacs', x: 300, z: 0 }); k = o.g.aircraft.find((p) => p.owner === 'b'); }
    Object.assign(k, { x: q.x, z: q.z - far, y: 200 }); if (!flares) { k.flares = 0; k.jamCd = 1e9; } o.fly(); o.stick.p = 0; o.run(0.1); o.g.action('a', { a: 'jetFire', w: w === 'heat' ? 'heat' : 'main' }); o.run(9, () => k.state !== 'fall'); if (k.state === 'fall') n++; } return n / 40; };
  for (const kind of ['jet', 'heli', 'plane']) for (const w of ['radar', 'heat']) { const n = down(kind, w, false); assert.ok(kind === 'jet' ? n > 0.08 && n < 0.5 : n > 0.9, `${kind} ${w} ${n}`); }
  for (const w of ['radar', 'heat']) { const n = down('jet', w, true); assert.ok(n < 0.35, `${w} ${n}`); }
});
test('while a player flies it, flares and the jammer still work by themselves', () => {
  for (const w of ['heat', 'radar']) { const o = set(), q = o.over(), k = o.over('air', { x: 300, z: 900 }, 'b'); k.think = 1e9; Object.assign(k, { x: q.x, z: q.z + 700, y: q.y, hdg: 0 }); o.by = -12; o.fly(); o.run(0.1); o.g.jetShots.push({ id: 9e5, w, owner: 'b', target: q, x: q.x, y: q.y, z: q.z + 700, hdg: 0, pitch: 0, v: 400, t: 1, ...(w === 'radar' && { radar: true }) }); o.run(3); if (w === 'heat') assert.ok(q.flares < 8); else { assert.equal(q.flares, 8); assert.ok(q.jamCd > 0); } }
});
test('a player who flies it can set off flares and the jammer sooner, and is warned of missiles', () => {
  const o = set(), q = o.over(); o.by = -12; Object.assign(o.b, { x: 300, z: -300 }); o.fly(); o.run(0.1); o.g.action('b', { a: 'sam' }); o.run(1.2, () => !o.me().jw); assert.ok(o.me().jw?.[1] > 0); assert.equal(o.me().jw[2], 0); assert.equal(q.flares, 8, 'none while it is far off');
  o.g.action('a', { a: 'jetFlare' }); o.g.action('a', { a: 'jetFlare' }); assert.equal(q.flares, 7); o.g.action('a', { a: 'jetJam' }); o.run(0.1); assert.ok(o.snap().ac.find((k) => k.i === q.id).jm); assert.ok(o.snap().ac.find((k) => k.i === q.id).jc > 0);
});

test('bombs land where they were aimed, or as near to it as they can', () => {
  for (const w of ['bomb', 'sdb', 'nuke']) { const o = set(), q = o.over(w, { x: 0, z: 0 }); o.fly(); o.run(0.1); const T = fallTime(q.y, w), at = { x: 60, z: q.z - q.v * T * 0.8 }, fits = dropAt(q, w, at.x, at.z); assert.ok(fits.ok, w); let last; o.g.action('a', { a: 'jetFire', w: 'main', ...at }); o.run(T + 4, () => { last = o.g.bombs[0] ? { ...o.g.bombs[0] } : last; }); assert.equal(o.g.bombs.length, 0); assert.ok(Math.hypot(last.x - at.x, last.z - at.z) < 12, `${w} ${last.x} ${last.z}`); assert.equal(q.main, JET.loads[w][1] - 1); }
  const q = { x: 0, y: 300, z: 0, hdg: 0, pitch: 0, v: 160 }; assert.ok(!dropAt(q, 'bomb', 0, 500).ok, 'not behind it'); assert.ok(!dropAt(q, 'bomb', 0, -9000).ok);
});
test('heavy bombs hurt boats down to about periscope depth, small ones only near the surface', () => {
  const hit = (w, depth) => { const o = set(), q = o.over(w, { x: 0, z: 0 }); o.by = -depth; const T = fallTime(q.y, w); Object.assign(o.b, { x: 0, z: q.z - q.v * T * 0.8, hdg: 1 }); o.fly(); o.run(0.1); o.g.action('a', { a: 'jetFire', w: 'main', x: o.b.x, z: o.b.z }); o.run(T + 3); return 100 - o.b.hull; };
  assert.ok(hit('bomb', 2.4) > 60); assert.ok(hit('bomb', 18) > 15 && hit('bomb', 18) < 60, `${hit('bomb', 18)}`); assert.equal(hit('bomb', 40), 0); assert.ok(hit('sdb', 2.4) > 10 && hit('sdb', 2.4) < 24); assert.equal(hit('sdb', 20), 0);
  assert.ok(hit('nuke', 18) >= 90, `${hit('nuke', 18)}`); assert.equal(hit('nuke', JET.nuke.deep + 5), 0); assert.ok(JET.nuke.deep < ICBM.safe);
});
test('anti-ship missiles hit a destroyer and a boat on the surface, and two are not enough to sink the destroyer', () => {
  let hits = 0; for (let seed = 0; seed < 10; seed++) { const o = set({ seed }), q = o.over('ship', { x: 0, z: 0 }), w = ship(o, 0, -900); w.aa = 0; o.run(60); assert.ok(!w.lost); hits += w.hits.length; assert.equal(q.main, 0, 'both are away'); } assert.ok(hits >= 6 && hits <= 19, `${hits}`);
  const o = set(), q = o.over('ship', { x: 0, z: 0 }); o.by = -2.4; Object.assign(o.b, { x: 200, z: -900 }); o.run(30); assert.ok(o.b.hull < 60, `${o.b.hull}`); assert.ok(q.main < 2);
});
test('by itself it bombs a destroyer, and drops nothing nuclear near its own submarine', () => {
  for (const w of ['bomb', 'sdb']) { const o = set(), q = o.over(w, { x: 0, z: 0 }), s = ship(o, 0, -500); s.aa = 0; s.ciws = [1e9, 1e9]; o.run(90); assert.ok(s.hull < 70, `${w} ${s.hull}`); assert.ok(q.main < JET.loads[w][1]); }
  const o = set({ seed: 1 }), q = o.over('nuke', { x: 0, z: 0 }), s = ship(o, 0, -500); s.aa = 0; s.ciws = [1e9, 1e9]; o.run(60); assert.equal(q.main, 2); o.a.x = 1500; Object.assign(q, { left: 200 }); o.run(60, () => { o.a.x = 1500; }); assert.ok(s.lost); assert.ok(o.has('boom', (e) => e.k === 'nuclear')); assert.ok(!o.has('hit', (e) => e.k === 'jetnuke')); assert.ok(o.jet(), 'it is clear of its own blast');
});
test('two jets fight, and one of them usually goes down', () => {
  let end = 0; for (let seed = 0; seed < 16; seed++) { const o = set({ seed }); o.by = -12; const q = o.over('air', { x: 0, z: 0 }), k = o.over('air', { x: 0, z: -600 }, 'b'); k.z = -900; k.hdg = Math.PI; o.run(120, () => q.state !== 'fall' && k.state !== 'fall'); if (q.state === 'fall' || k.state === 'fall') end++; } assert.ok(end >= 11, `${end}`);
});
test('subs, destroyers and helicopters all shoot at it', () => {
  const o = set({ seed: 3 }), q = o.over('bomb', { x: 0, z: 0 }); q.main = 0; q.heat = 0; q.rounds = 0; o.b.y = o.by = -12; Object.assign(o.b, { x: 900, z: 0 }); o.g.action('b', { a: 'sam' }); assert.equal(o.g.sams.length, 1);
  const p = set({ seed: 4 }), r = p.over('bomb', { x: 0, z: 0 }), w = ship(p, 0, 300); Object.assign(r, { main: 0, heat: 0, rounds: 0 }); p.run(80, () => r.state !== 'fall'); assert.ok(w.aa < JET.sam.count); assert.ok(p.has('aaShot')); assert.ok(p.has('guard'));
  let n = 0; for (let seed = 0; seed < 10; seed++) { const h = set({ seed }), j = h.over('bomb', { x: 0, z: 0 }); h.b.y = h.by = -12; h.g.action('b', { a: 'heli', x: 0, z: 0 }); const k = h.g.aircraft.find((c) => c.kind === 'heli'); k.flares = 0; h.run(8, () => { Object.assign(k, { x: j.x + 60, y: j.y, z: j.z, state: 'move' }); Object.assign(j, { main: 0, heat: 0, rounds: 0 }); }); if (h.has('doorGun')) n++; } assert.equal(n, 10);
});
test('a boat near the surface hears it, and a mast only sees it so far', () => {
  const o = set(), q = o.over('air', { x: 0, z: 0 }); o.by = -50; Object.assign(o.b, { x: 500, z: 0 }); o.run(1); assert.ok(o.has('jetHeard', (e) => e.to2.has('b'))); assert.ok(o.snap('b').ac.some((k) => k.ak === 2 && !k.o)); o.by = -100; o.run(1); assert.ok(!o.snap('b').ac.length);
  o.by = -12; Object.assign(o.b, { x: -2600, z: 0 }); Object.assign(q, { x: 700, z: 0 }); o.run(0.1); assert.ok(!o.snap('b').ac.length);
});

test('snapshots with a jet, its missiles and bombs survive the way over the net', () => {
  const o = set(), a = new Slimmer(), b = new Filler(), I = new Interpolator(), q = o.over('sdb'); o.fly(); let n = 0, t = 0, jb = 0, jm = 0; const k = o.over('ship', { x: 0, z: -900 }, 'b'); k.think = 1e9;
  o.run(14, () => { if (n === 20) for (let i = 0; i < 14; i++) wound(o.g, q, i % 2 ? 5 : -0.6, 4, 1); if (n === 60) o.g.action('a', { a: 'jetFire', w: 'main', x: q.x, z: q.z - 700 }); if (n === 5) o.g.action('a', { a: 'jetFire', w: 'heat', lock: `a${k.id}` }); if (n++ % 2) return; const s = o.snap(), got = b.fill(JSON.parse(JSON.stringify(a.pack(s)))); assert.deepEqual(got, JSON.parse(JSON.stringify(s))); I.push(got, (t += 1 / 15)); const w = I.sample(t); jb += w.jb.length; jm += w.jm.length; });
  assert.ok(jb > 10 && jm > 2, `${jb} ${jm}`);
});
test('nuclear bombs are a switch of their own, on in a standard match, and remembered', () => {
  const sent = [], r = new Room({ terrain: buildTerrain() }, () => {}); assert.equal(r.bombs, true); assert.equal(r.settings().bombs, true); void sent;
  const on = set({ more: { off: [] } }), no = set({ more: { off: ['jetnuke'] } }), none = set({ more: { off: ['jet'] } }); assert.ok(on.call('nuke')); assert.ok(!no.call('nuke')); assert.ok(no.call('bomb')); assert.ok(!none.call('air'));
  const s = remembered({ bombs: false }); assert.equal(s.bombs, false); assert.ok(orders(s).some((m) => m.t === 'bombs' && m.on === false)); forget(s); assert.equal(s.bombs, true); assert.ok(isUsual(s)); assert.equal(remembered({ bombs: 'x' }).bombs, true);
  assert.match(describe(cleanRules({ ...START, off: ['jetnuke'] })).join(), /nuclear bombs for jets/);
});
test('the afterburner uses fuel three times as fast, and only with the key for it', () => {
  const o = set(), q = o.over(); o.fly(); o.run(1); const used = (f) => { q.x = q.z = 0; o.stick.f = f; o.run(1, () => { o.stick.h += 0.004; }); const was = q.left; o.run(4, () => { o.stick.h += 0.004; }); return was - q.left; };
  const dry = used(0.6); assert.ok(Math.abs(dry - 4) < 0.1, `${dry}`); assert.equal(q.burn, 0); const wet = used(1); assert.ok(Math.abs(wet - 4 * JET.thirst) < 0.2, `${wet}`); assert.equal(q.burn, 1); assert.ok(q.v > JET.quick + 10); assert.ok(Math.abs(used(0) - 4) < 0.1);
});
test('the computer patrols without the burner, and lights it to get away from a missile', () => {
  const o = set(), q = o.over(); o.run(20, () => { assert.equal(q.burn, 0); assert.ok(!q.past); }); Object.assign(o.b, { x: 300, z: -700 }); o.by = -12; let lit = false; o.g.action('b', { a: 'sam' }); o.run(9, () => { lit ||= q.burn === 1; }); assert.ok(lit || !o.has('samFired'), 'burner');
});
test('with the burner it breaks the speed of sound, everyone gets the boom once, and boats far off hear it', () => {
  const o = set(), q = o.over(); o.by = -40; Object.assign(o.b, { x: 2500, z: 1500 }); o.fly(); Object.assign(q, { x: 0, z: 1500 }); o.stick.f = 0.6; o.run(5); assert.ok(q.v < 210); assert.equal(o.n('jetMach'), 0); assert.ok(!o.has('jetHeard')); q.z = 1500; o.stick.f = 1; o.run(8); assert.ok(q.v > JET.mach, `${q.v}`); assert.equal(o.n('jetMach'), 1); assert.ok(o.has('jetHeard'));
});
test('it turns tighter the slower it goes, and much tighter than a plane without moving nozzles', () => {
  const half = (f, v) => { const o = set(), q = o.over(); o.fly(); Object.assign(q, { v, x: 0, z: 0 }); o.stick.f = f; o.run(1); o.stick.h = q.hdg + 3; let n = 0; const from = q.hdg; o.run(15, () => { n++; return Math.abs(q.hdg - from) < 2.6; }); return n / 30; };
  const [slow, cruise, fast] = [half(-1, 105), half(0, 160), half(1, 370)]; assert.ok(slow < 3.2 && slow < cruise && cruise < 4.2 && cruise < fast, `${slow} ${cruise} ${fast}`);
});
test('hits take engines, wings and control surfaces, and the jet flies the worse for it', () => {
  const o = set(), q = o.over(), look = () => o.snap().ac.find((k) => k.i === q.id); assert.equal(fit(q).turn, 1); assert.equal(look().ho, undefined);
  for (let i = 0; i < 12 && !(q.hurt?.engine[0] === 0); i++) wound(o.g, q, -0.7, 5, 1); assert.equal(look().ed, 1); assert.equal(q.hurt.engine[1], 1); assert.ok(o.g.takeEvents().some((e) => e.ev.e === 'jetHurt' && e.ev.p.includes('engL')));
  o.fly(); Object.assign(q, { x: 0, z: 1500 }); o.stick.f = 1; o.run(9); assert.ok(q.v > 200 && q.v < 260, `on one engine ${q.v}`); const before = fit(q).turn;
  for (let i = 0; i < 30; i++) wound(o.g, q, 5.5, 4, 1); assert.ok(look().lo & 2, 'right aileron'); assert.equal(look().ho[1], 8); assert.ok(fit(q).turn < before * 0.8); assert.ok(fit(q).turn > 0.2); assert.ok(fit(q).lean > 0, 'the right wing drops by itself'); assert.ok(look().tu < 80);
  for (let i = 0; i < 12; i++) wound(o.g, q, 0.7, 5, 1); assert.ok(powerless(q), 'the last engine'); for (let i = 0; i < 200; i++) wound(o.g, q, ...anywhere(o.g), 3); o.stick.f = 0; o.run(10); for (const k of ['x', 'y', 'z', 'hdg', 'pitch', 'roll', 'v']) assert.ok(Number.isFinite(q[k]), k);
});
test('a jet without engines glides, its engine starts again once, and it is lost when nobody can steer it', () => {
  const o = set(), q = o.over(); o.fly(); o.run(0.5); for (let i = 0; i < 12; i++) { hurt(o.g, q, 19, 'b', [0.7, 5]); hurt(o.g, q, 19, 'b', [-0.7, 5]); } assert.ok(powerless(q) && q.state === 'on'); assert.ok(q.hp > 10, `${q.hp}`); q.hp = 100; assert.ok(o.me() && o.snap().ac.find((k) => k.i === q.id).re[0] > 0);
  const v = q.v; o.run(6); assert.ok(q.v < v - 5 && q.state === 'on', `${q.v}`); o.run(JET.wound.relight); assert.ok(!powerless(q)); assert.ok(o.has('jetFixed')); const pw = fit(q).thrust; assert.ok(pw > 0.3 && pw < 0.8, `${pw}`);
  q.hp = 100; for (let i = 0; i < 12; i++) { hurt(o.g, q, 19, 'b', [0.7, 5]); hurt(o.g, q, 19, 'b', [-0.7, 5]); } o.run(60, () => q.state === 'on'); assert.equal(q.state, 'fall', 'no second start: it comes down'); assert.ok(q.y < 40, `${q.y}`); assert.ok(!o.has('boom', (e) => e.k === 'intercept')); assert.ok(o.has('airDown', (e) => e.by === 'b' && e.why === 'gun'));
  const p = set(), k = p.over(); for (let i = 0; i < 300 && k.state === 'on'; i++) { k.hp = 100; hurt(p.g, k, 19, 'b'); } assert.ok(wild(k)); assert.equal(k.state, 'fall');
});
test('guns take its systems first and destroy it only after many hits', () => {
  let hits = 0, first = 0; for (let seed = 0; seed < 40; seed++) { const o = set({ seed }), q = o.over(); let n = 0, f = 0; while (q.state !== 'fall' && n < 200) { hurt(o.g, q, 19, 'b'); n++; if (!f && fit(q).turn < 1) f = n; } hits += n; first += f; } assert.ok(hits / 40 > 18 && hits / 40 < 32, `${hits / 40}`); assert.ok(first / 40 < 6, `${first / 40}`);
});
test('a hit stops the gun, the jammer, the weapon bays or a fuel tank for a while', () => {
  const o = set(), q = o.over(); for (let i = 0; i < 60; i++) { q.hp = 100; hurt(o.g, q, 19, 'b', [0, -5]); hurt(o.g, q, 19, 'b', [0, 0]); } for (const k of ['gun', 'jam', 'bay', 'fuel']) assert.ok(stopped(q, k), k); assert.equal(fit(q).turn, 1); o.fly(); o.stick.g = 1; const n = q.rounds, m = q.main, left = q.left; o.run(1); o.g.action('a', { a: 'jetFire', w: 'main' }); o.g.action('a', { a: 'jetJam' }); o.run(1); assert.equal(q.rounds, n); assert.equal(q.main, m); assert.ok(!(q.jamT > 0)); assert.ok(q.left < left - 4);
  o.stick.g = 0; o.run(JET.wound.down); o.stick.g = 1; o.run(1); assert.ok(q.rounds < n); for (const k of ['gun', 'jam', 'bay', 'fuel']) assert.ok(!stopped(q, k), k);
});
test('rounds from behind and from the side go in where they should', () => {
  const o = set(), q = Object.assign(o.over(), { hdg: 0.7, pitch: 0.2, roll: 0 }), s = Math.sin(0.7), c = Math.cos(0.7); let right = 0; for (let i = 0; i < 40; i++) { const [x] = struckAt(o.g, q, { x: c * 4, y: 0, z: s * 4 }, { x: s, y: 0, z: -c }); if (x > 0) right++; } assert.equal(right, 40, 'its right wing');
});
test('to roll right, the right nozzle points up and the left one down', () => {
  const o = set(), q = o.over(); o.fly(); o.run(1); o.stick.h = q.hdg + 1; o.run(0.1); const k = o.snap().ac.find((a) => a.i === q.id); assert.ok(k.cs[1] > 0.5 && k.r > 0, JSON.stringify(k.cs)); assert.ok(k.nz[1] > k.nz[0], JSON.stringify(k.nz));
});
test('pushing the nose down is no pull', () => {
  const o = set(), q = o.over(); o.fly(); o.run(2); o.stick.p = -0.5; let most = 0; o.run(0.4, () => { most = Math.max(most, q.pull); }); assert.ok(q.pitch < -0.05); assert.ok(most < 0.2, `${most}`); o.stick.p = 0.6; o.run(0.5, () => { most = Math.max(most, q.pull); }); assert.ok(most > 0.6, `${most}`);
});
test('vapour over the wings: only in a hard turn at speed, and sooner low down', () => {
  assert.equal(vapour({ pl: 0, v: 240, y: 50 }), 0); assert.equal(vapour({ pl: 0.3, v: 240, y: 50 }), 0); assert.equal(vapour({ pl: 1, v: 105, y: 300 }), 0);
  assert.ok(vapour({ pl: 1, v: 200, y: 60 }) > 0.9); assert.ok(vapour({ pl: 0.8, v: 180, y: 60 }) > vapour({ pl: 0.8, v: 180, y: 600 })); assert.ok(vapour({ pl: 0.75, v: 240, y: 200 }) > vapour({ pl: 0.75, v: 180, y: 200 }));
});
test('it goes after a boat that gives itself away by firing, or that its own submarine has fixed, but not one too deep for its bombs', () => {
  const went = (depth, f) => { const o = set(), q = o.over('bomb', { x: 0, z: 0 }); o.by = -depth; Object.assign(o.b, { x: 0, z: -1300 }); Object.assign(q, { x: 0, z: 0, think: 0 }); f(o); o.run(0.1); return q.goal?.at === o.b; };
  assert.ok(!went(18, () => {})); assert.ok(went(18, (o) => { o.b.flare = 4; })); assert.ok(!went(60, (o) => { o.b.flare = 4; }));
});
test('a jet that stays in the stream of a close-in gun soon loses systems and then falls, but one run past it does not cost it', () => {
  const median = (a) => a.sort((x, y) => x - y)[a.length >> 1], first = [], lost = []; let passed = 0;
  const pass = (seed, stay) => {
    const o = set({ seed }), q = o.over('bomb'), w = ship(o, 0, -300); o.fly(); let n = 0, hurtAt = null; const down_ = () => q.state === 'fall' || q.dead;
    if (!stay) Object.assign(q, { x: w.x, z: w.z + 1000 });
    o.run(stay ? 60 : 10, () => {
      n++; w.aa = 0; o.g.sams.length = 0; if (down_()) return false; const a = seed + n / 60;
      if (stay) Object.assign(q, { x: w.x + Math.cos(a) * 285, z: w.z + Math.sin(a) * 285, y: 115 }); else Object.assign(q, { x: w.x, y: 250, hdg: 0, pitch: 0, roll: 0, v: 200 });
      if (hurtAt === null && o.seen.some((e) => e.e === 'jetHurt')) hurtAt = n / 30; return true;
    }); return { hurtAt: hurtAt ?? 60, t: down_() ? n / 30 : 60, down: down_() };
  };
  for (let s = 1; s <= 15; s++) { const r = pass(s * 13, true); first.push(r.hurtAt); lost.push(r.t); if (!pass(s * 13, false).down) passed++; }
  assert.ok(median(first) < 8, `${median(first)}`); const t = median(lost); assert.ok(t > 9 && t < 32, `${t}`); assert.ok(passed >= 14, `${passed}`);
});
