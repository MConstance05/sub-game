import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { AWACS, BUOY, HELI, KNOT, SAM } from '../src/sim/constants.js';
import { fireSam } from '../src/sim/air.js';

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null };
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function pair(seed = 5) {
  const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: seeded(seed) }); g.time = 0;
  const a = g.subs.get('a'), b = g.subs.get('b');
  Object.assign(a, { x: 0, z: 0, y: -100, orderY: -100, thr: 1, v: 0 }); Object.assign(b, { x: 700, z: 0, y: -40, orderY: -40, thr: 1, v: 0 });
  return { g, a, b };
}
const run = (g, s, f) => { const seen = []; for (let i = 0; i < s * 30; i++) { g.tick(1 / 30); seen.push(...g.takeEvents().map((e) => ({ ...e.ev, to: e.to }))); f?.(); } return seen; };
const withLink = (seed) => { const o = pair(seed); o.g.action('a', { a: 'buoy' }); run(o.g, 20); return o; };

test('a radio buoy goes out from 150 m at up to 15 knots, floats up and only then works', () => {
  const { g, a } = pair();
  a.y = a.orderY = -160; g.action('a', { a: 'buoy' }); assert.equal(g.buoys.length, 0);
  a.y = a.orderY = -140; a.v = 16 * KNOT; g.action('a', { a: 'buoy' }); assert.equal(g.buoys.length, 0);
  a.v = 14 * KNOT; g.action('a', { a: 'buoy' }); assert.equal(g.buoys.length, 1); assert.equal(a.buoys, BUOY.count - 1);
  run(g, 5); assert.equal(g.snapshotFor('a').me.bw, 1); assert.equal(g.snapshotFor('b').by.length, 0, 'nobody else knows of it until it is used');
  g.action('a', { a: 'awacs' }); assert.equal(g.aircraft.length, 0); run(g, 20); assert.equal(g.snapshotFor('a').me.bw, 2);
});
test('the radar plane sees shallow boats in its circle, only through the buoy, for five minutes, once', () => {
  const { g, a, b } = withLink(); g.action('a', { a: 'awacs' }); assert.equal(g.aircraft.length, 1);
  assert.equal(g.snapshotFor('b').by.length, 1, 'the signal gives the buoy away'); run(g, 60);
  const spot = () => g.snapshotFor('a').c.find((c) => c.rd); assert.ok(spot()); assert.ok(Math.hypot(spot().x - b.x, spot().z - b.z) <= AWACS.error);
  b.y = b.orderY = -60; run(g, 8); assert.ok(!spot(), 'too deep'); b.y = b.orderY = -40; run(g, 8); assert.ok(spot());
  b.x = 2000; run(g, 8); assert.ok(!spot(), 'outside its circle'); b.x = 700; run(g, 6); assert.ok(spot());
  g.buoys[0].dead = true; run(g, 8); assert.ok(!spot(), 'no buoy, no reports'); assert.equal(g.aircraft.length, 1);
  g.action('a', { a: 'buoy' }); run(g, 24); assert.ok(spot(), 'a new buoy brings it back');
  g.action('a', { a: 'awacs' }); assert.equal(g.aircraft.length, 1, 'one a round');
  const q = g.aircraft[0]; let far = 0; run(g, 100, () => { far = Math.max(far, Math.hypot(q.x - q.cx, q.z - q.cz)); }); assert.ok(far > 450 && far < 900, `${far}`);
  run(g, 200); assert.equal(g.aircraft.length, 0);
});
test('a torpedo or a missile blast destroys a buoy', () => {
  const { g, b } = withLink(); g.action('a', { a: 'awacs' }); const q = g.buoys[0]; Object.assign(b, { x: q.x + 600, z: q.z, hdg: -Math.PI / 2, y: -20, orderY: -20 });
  g.action('b', { a: 'torpedo', hdg: -Math.PI / 2, depth: 3, lock: `b${q.id}` }); const seen = run(g, 25); assert.equal(g.buoys.length, 0); assert.ok(seen.some((e) => e.e === 'buoyEnd' && e.to.has('a')));
});
test('a surface-to-air missile brings the radar plane down, and so does a nuclear blast', () => {
  const { g, b } = withLink(3); g.action('a', { a: 'awacs' }); run(g, 45); b.y = b.orderY = -15; g.action('b', { a: 'sam' }); assert.equal(g.sams.length, 1); assert.equal(b.sams, SAM.count - 1);
  const seen = run(g, 40); assert.ok(seen.some((e) => e.e === 'airDown' && e.by === 'b')); assert.ok(seen.some((e) => e.e === 'crash')); assert.equal(g.aircraft.length, 0);
  const o = withLink(9); o.g.action('a', { a: 'awacs' }); run(o.g, 45); const q = o.g.aircraft[0]; o.g.nuclear({ x: q.x + 200, y: 0, z: q.z, owner: 'b' }, -300); assert.equal(q.state, 'fall');
});
test('it can only be shot at when you can see it, from 60 m or shallower', () => {
  const { g, b } = withLink(); g.action('a', { a: 'awacs' }); run(g, 45); b.y = b.orderY = -40; Object.assign(g.aircraft[0], { x: 2600, z: 0 }); assert.equal(fireSam(g, b), false); b.y = b.orderY = -70; b.x = 2500; assert.equal(fireSam(g, b), false); assert.equal(b.sams, SAM.count);
});
test('the helicopter hunts with its sonar, drops torpedoes on a boat it finds, goes home after two minutes and needs five more', () => {
  let hits = 0, found = 0;
  for (let k = 1; k <= 6; k++) {
    const { g, a, b } = withLink(k * 31); b.thr = 2; b.v = 8; g.action('a', { a: 'heli', x: 600, z: 0 }); assert.equal(g.aircraft.length, 1);
    const seen = run(g, 270, () => { for (const q of [...g.aircraft, ...g.chutes]) assert.ok(Number.isFinite(q.x + q.y + q.z)); });
    assert.equal(g.aircraft.length, 0, 'gone home'); assert.ok(a.heliCd > 100 && a.heliCd <= HELI.again); assert.ok(!g.mines.length); assert.ok(seen.filter((e) => e.e === 'heliDrop').length <= 2);
    assert.ok(seen.some((e) => e.e === 'rotor' && e.to.has('b'))); found += seen.some((e) => e.e === 'dipFound'); hits += seen.some((e) => e.e === 'hit' && e.k === 'torpedo');
    if (a.alive) { g.action('a', { a: 'heli', x: 600, z: 0 }); assert.equal(g.aircraft.length, 0, 'not yet'); }
  }
  assert.ok(found >= 5, `${found}`); assert.ok(hits >= 3, `${hits}`);
});
test('its spot can be moved while there is contact, and not without', () => {
  const { g, a, b } = withLink(); Object.assign(b, { x: 2300, z: 0, y: -120, orderY: -120 }); g.action('a', { a: 'heli', x: 0, z: -600 }); run(g, 40);
  g.action('a', { a: 'heli', x: 500, z: 200 }); assert.equal(g.aircraft.length, 1); run(g, 35); const q = g.aircraft[0]; assert.ok(Math.hypot(q.x - 500, q.z - 200) < 400, 'there');
  g.buoys = []; Object.assign(a, { y: -100, orderY: -100 }); g.action('a', { a: 'heli', x: -600, z: 0 }); assert.equal(q.cx, 500);
});
test('Hellfires go for boats on the surface, and hurt less than a torpedo', () => {
  const { g, b } = withLink(77); Object.assign(b, { x: 700, z: 0, y: -2, orderY: -2, thr: 1, v: 0 }); g.action('a', { a: 'heli', x: 500, z: 0 });
  const seen = run(g, 60, () => { b.y = Math.max(b.y, -3); }), hit = seen.filter((e) => e.e === 'hit' && e.k === 'hellfire');
  assert.equal(seen.filter((e) => e.e === 'hellfire').length, 2); assert.equal(hit.length, 2); assert.ok(hit[0].d < 25, `${hit[0].d}`);
});
test('with nobody there it drops nothing, and a deep boat does not hear it', () => {
  const { g, b } = withLink(); Object.assign(b, { x: 2300, z: 0, y: -120, orderY: -120 }); g.action('a', { a: 'heli', x: 0, z: -600 });
  const seen = run(g, 120); assert.ok(!seen.some((e) => e.e === 'heliDrop' || e.e === 'rotor')); assert.ok(seen.some((e) => e.e === 'dipPing'));
});
test('flares save it about half the time', () => {
  let down = 0; const N = 60;
  for (let k = 0; k < N; k++) {
    const { g, b } = withLink(1000 + k * 77); g.action('a', { a: 'heli', x: 600, z: 200 }); run(g, 40); Object.assign(b, { x: 0, z: 0, y: -15, orderY: -15 });
    assert.ok(fireSam(g, b)); down += run(g, 12).some((e) => e.e === 'airDown');
  }
  assert.ok(down > N * 0.33 && down < N * 0.67, `${down} of ${N}`);
});

test('at periscope depth the boat calls aircraft itself, which shows where it is, and going deeper cuts the link', () => {
  const { g, a, b } = pair(); g.action('a', { a: 'awacs' }); assert.equal(g.aircraft.length, 0, 'too deep');
  a.y = a.orderY = -12; run(g, 0.2); assert.equal(g.snapshotFor('a').me.lk, 1); g.action('a', { a: 'awacs' }); assert.equal(g.aircraft.length, 1);
  const call = g.takeEvents().map((e) => e.ev).find((e) => e.e === 'called'); assert.equal(call.s, 1); assert.equal(g.contact('b', 'a').level, 2, 'the enemy knows where it is');
  run(g, 50); assert.ok(g.snapshotFor('a').c.some((c) => c.rd)); const from = g.time;
  a.y = a.orderY = -100; run(g, 12); assert.equal(g.snapshotFor('a').me.lk, 0); assert.ok(!g.snapshotFor('a').c.some((c) => c.rd), 'no reports without a link');
  g.action('a', { a: 'buoy' }); run(g, 30); assert.equal(g.snapshotFor('a').me.lk, 1); assert.ok(g.snapshotFor('a').c.some((c) => c.rd), 'and back through a buoy'); assert.ok(g.time > from && b.alive);
});
test('the radar plane throws two lots of flares', () => {
  let fooled = 0, down = 0;
  for (let seed = 1; seed < 25; seed++) {
    const { g, a, b } = pair(seed); a.y = a.orderY = -12; run(g, 0.1); g.action('a', { a: 'awacs' }); const q = g.aircraft[0]; assert.equal(q.flares, AWACS.flares); Object.assign(q, { x: 900, z: -500 });
    b.y = b.orderY = -10; fireSam(g, b); const ev = run(g, 12); if (ev.some((e) => e.e === 'samFooled' && e.k === 'plane')) { fooled++; assert.equal(q.flares, AWACS.flares - 1); } if (ev.some((e) => e.e === 'airDown')) down++;
  }
  assert.ok(fooled > 5 && down > 5, `${fooled} fooled, ${down} down`);
});
test('the buoy hangs on an 800 m cable that breaks when the boat goes too fast for long, and is dragged along at its end', () => {
  let { g, a } = withLink(); assert.ok(g.snapshotFor('a').by[0].cl > 600); assert.equal(g.snapshotFor('b').by.length, 0);
  const fast = () => { a.v = 20 * KNOT; }; run(g, 2, fast); assert.equal(g.buoys.length, 1, 'a short dash is fine'); a.v = 0; run(g, 5); assert.equal(run(g, 4, fast).find((e) => e.e === 'buoyEnd').why, 'fast');
  const tow = (kn, seconds, seed = 6, more) => { const o = withLink(seed), q = o.g.buoys[0], x = q.x; o.a.x = q.x + 780; const seen = run(o.g, seconds, () => { o.a.v = kn * KNOT; o.a.hdg = Math.PI / 2; o.a.z = 0; more?.(o, q); }); return { ...o, q, x, seen, far: Math.hypot(q.x - o.a.x, q.y - o.a.y, q.z - o.a.z) }; };
  const slow = tow(9, 90); assert.equal(slow.g.buoys.length, 1); assert.ok(slow.q.x > slow.x + 200, `${slow.q.x - slow.x}`); assert.ok(slow.far < 801, `${slow.far}`); const s = slow.g.snapshotFor('a'); assert.equal(s.me.lk, 1); assert.equal(s.by[0].ta, 1); assert.equal(s.by[0].dg, 1);
  assert.equal(tow(13, 60).seen.find((e) => e.e === 'buoyEnd').why, 'drag'); assert.equal(tow(9, 60, 6, (o) => { o.g.terrain = { ...flat, heightAt: (x) => (x > 120 && x < 200 ? 10 : -300) }; }).seen.find((e) => e.e === 'buoyEnd')?.why, 'cable');
  const back = tow(9, 60); run(back.g, 5, () => { back.a.v = 0; }); const x = back.q.x; run(back.g, 5, () => { back.a.v = 0; }); assert.equal(back.q.x, x, 'it stays where it is once the boat stops'); assert.ok(!back.g.snapshotFor('a').by[0].dg);
});
test('helicopters of different sides within 150 m shoot at each other until one falls', () => {
  const wins = { a: 0, b: 0 }, times = [];
  for (let k = 0; k < 24; k++) {
    const { g, a, b } = pair(k * 3 + 1); for (const s of [a, b]) Object.assign(s, { y: -12, orderY: -12, x: s === a ? -900 : 900, z: 900 });
    g.action('a', { a: 'heli', x: 0, z: 0 }); g.action('b', { a: 'heli', x: 60, z: 0 }); const [p, q] = g.aircraft; Object.assign(p, { x: 0, z: 0, y: 25, state: 'dip', v: 0, t: 0, pings: 0 }); Object.assign(q, { x: 400, z: 0, y: 25, state: 'dip', v: 0, t: 0, pings: 0 });
    const hold = (x) => () => { for (const [h, at] of [[p, 0], [q, x]]) Object.assign(h, { x: at, z: 0, tx: at, tz: 0, cx: at, cz: 0, v: 0 }); }; const far = run(g, 3, hold(400)); assert.ok(!far.some((e) => e.e === 'doorGun'));
    let t = 0; while (![p, q].some((h) => h.state === 'fall') && t < 90) { run(g, 1, hold(100)); t++; } times.push(t); assert.ok(t < 90); if (p.state !== 'fall') wins.a++; else wins.b++;
  }
  const mean = times.reduce((s, t) => s + t) / times.length; assert.ok(mean > 6 && mean < 35, `${mean} s`); assert.ok(wins.a > 4 && wins.b > 4, JSON.stringify(wins));
});
test('eight surface-to-air missiles, each out of a hatch of its own', () => {
  const { g, b } = withLink(3); g.action('a', { a: 'awacs' }); run(g, 45); assert.equal(b.sams, 8); const from = new Set();
  for (let i = 0; i < 8; i++) { b.y = b.orderY = -15; b.samCd = 0; const n = g.sams.length; g.action('b', { a: 'sam' }); if (g.sams.length > n) from.add(g.sams.at(-1).at.join()); }
  assert.equal(from.size, 8); assert.equal(b.sams, 0);
});
test('surface-to-air missiles leave by themselves only when that is switched on, one for each aircraft at a time', () => {
  const tried = (on) => { const { g, b } = withLink(3); g.action('a', { a: 'awacs' }); run(g, 45); b.y = b.orderY = -15; g.input('b', { autoSam: on }); let most = 0; for (let i = 0; i < 20; i++) { run(g, 0.5); b.y = b.orderY = -15; most = Math.max(most, g.sams.filter((m) => m.owner === 'b').length); } return { most, used: SAM.count - b.sams }; };
  assert.equal(tried(false).used, 0); const on = tried(true); assert.ok(on.used >= 1); assert.equal(on.most, 1);
});
