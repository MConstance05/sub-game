// Jets that fly into another aircraft: full hits, clips, wings that come off, and the computer's care to avoid it
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { JET } from '../src/sim/constants.js';
import { touches, partAt } from '../src/sim/aircrash.js';
import { Interpolator } from '../src/net/interp.js';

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


// Two jets, the second one put at `at` from the first, each with its own speed and heading, and left to fly straight
function meet({ seed = 5, dx = 0, dy = 0, dz = -300, hdg = Math.PI, v = 300, w = 300, kind = 'jet' } = {}) {
  const o = set({ seed }), a = o.over(), b = o.over('air', { x: 900, z: 900 }, 'b'); Object.assign(a, { x: 0, y: 400, z: 0, hdg: 0, pitch: 0, roll: 0, v }); Object.assign(b, { x: dx, y: 400 + dy, z: dz, hdg, pitch: 0, roll: 0, v: w }); if (kind !== 'jet') b.kind = kind;
  for (const q of [a, b]) q.pilot = { at: 1e9, cut: 0, f: 0, s: 0, u: 0, h: q.hdg, p: 0, g: 0 }; const held = () => { for (const q of [a, b]) if (q.state === 'on') { q.pilot ??= { cut: 0 }; Object.assign(q.pilot, { at: o.g.time, cut: 0, f: q === a ? (v > 240 ? 1 : 0) : w > 240 ? 1 : 0, s: 0, u: 0, h: q === a ? 0 : hdg, p: 0, g: 0 }); } o.b.y = o.by = -12; };
  o.by = -12; return { o, a, b, run(s) { o.run(s, held); return this; }, clash: () => o.seen.filter((e) => e.e === 'jetClash') };
}
test('two jets that fly into each other are both destroyed, however fast', () => {
  for (const [v, w, hdg] of [[300, 300, Math.PI], [370, 370, Math.PI], [160, 370, 0], [300, 300, Math.PI / 2 + Math.PI]]) for (let k = 0; k < 6; k++) {
    const cross = Math.abs(Math.sin(hdg)) > 0.5, m = cross ? meet({ dx: 300, dz: -300 + k * 0.4, hdg, v, w }) : meet({ dz: (hdg ? -300 : 200) - k * 3.7, hdg, v, w }); if (cross) { m.a.v = m.b.v = v; } m.run(3); assert.equal(m.clash().length, 1, `${v} ${w} ${hdg} ${k}`); assert.equal(m.clash()[0].f, 1); assert.ok([m.a, m.b].every((q) => q.state === 'fall' || q.dead)); assert.equal(m.o.seen.filter((e) => e.e === 'airDown' && e.why === 'crash' && e.by === null).length, 2);
  }
});
test('they pass each other by when there is room', () => { for (const at of [{ dx: 15 }, { dx: -15 }, { dy: 5 }, { dy: -5 }]) { const m = meet(at).run(3); assert.equal(m.clash().length, 0, JSON.stringify(at)); assert.equal(m.a.hp ?? 100, 100); } });
test('wing against wing: sometimes a wing comes off and that jet spins down, sometimes both fly on hurt', () => {
  const n = { torn: 0, flies: 0, down: 0 }; for (let seed = 0; seed < 60; seed++) { const m = meet({ seed, dx: 9 + (seed % 9) * 0.4 }).run(2.2); assert.equal(m.clash().length, 1, String(seed)); assert.ok(!m.clash()[0].f); for (const q of [m.a, m.b]) if (q.hurt?.torn) { n.torn++; assert.equal(q.state === 'fall' || q.dead, true); assert.equal(q.hurt.torn, 2, 'the right one, where they met'); assert.ok(q.spin > 0, 'and it rolls to that side'); } else if (q.state !== 'fall' && !q.dead) { n.flies++; assert.ok(q.hp < 100 && q.hurt.wing[1] < 1); assert.equal(q.hurt.wing[0], 1); } else n.down++; }
  assert.ok(n.torn > 30 && n.torn < 90, JSON.stringify(n)); assert.ok(n.flies > 30, JSON.stringify(n));
});
test('everyone is told which wing is gone', () => { let m; for (let seed = 0; seed < 40; seed++) { m = meet({ seed, dx: 9 }).run(1); if (m.a.hurt?.torn) break; } assert.equal(m.o.snap().ac.find((k) => k.i === m.a.id).wo, 2); });
test('a jet that hits a helicopter brings it down, and one on its way off or on to a deck is left alone', () => {
  const m = meet({ kind: 'heli', w: 0 }); m.b.kind = 'heli'; const hit = touches(m.a, { ...m.b, kind: 'heli' }, [0, 0, -40], [0, 0, 80]); assert.ok(hit.full);
  for (const state of ['lift', 'final', 'wave']) { const k = meet({ dz: -30 }); k.b.state = state; k.b.x = k.a.x; k.o.run(0.3, () => { Object.assign(k.b, { x: k.a.x, y: k.a.y, z: k.a.z, state }); }); assert.equal(k.clash().length, 0, state); }
});
test('the shapes: body, wings, tail, and nothing beside them', () => {
  assert.equal(partAt('jet', 0, 0, 0), 'body'); assert.equal(partAt('jet', -5, 0, 4), 'wing'); assert.equal(partAt('jet', 3.5, 0, 8), 'tail'); assert.equal(partAt('jet', 5, 0, -4), null); assert.equal(partAt('jet', 5, 2, 4), null); assert.equal(partAt('plane', 18, -0.5, 6), 'wing'); assert.equal(partAt('heli', 6, 2, 2), 'body');
});
test('jets that the computer flies keep clear of each other', () => {
  let hits = 0; for (let seed = 0; seed < 24; seed++) { const o = set({ seed }), a = o.over(), b = o.over('air', { x: 900, z: 900 }, 'b'), k = seed / 24 * 6.28; o.g.sides?.set?.('b', o.g.sideOf?.('a')); for (const q of [a, b]) Object.assign(q, { y: 300, v: 190, rounds: 0, heat: 0, main: 0, think: 1e9 }); Object.assign(a, { x: 0, z: 0, hdg: 0, cx: 0, cz: -700 }); Object.assign(b, { x: Math.sin(k) * 700, z: -500 - Math.cos(k) * 700, hdg: k + Math.PI, cx: 0, cz: -700 }); o.by = -12; o.run(20); hits += o.n('jetClash'); }
  assert.equal(hits, 0);
});
// What a player sees: snapshots twenty times a second, drawn a moment late, sixty times a second
function watch(m, sec = 1.6) {
  const eye = new Interpolator(), out = { drawn: [], due: null }; let n = 0, k = 0;
  m.o.run(sec, () => { const t = m.o.g.time; if (n++ % 3 !== 1) eye.push(structuredClone(m.o.snap()), t); for (; k < t * 120; k++) { const s = eye.sample(k / 120); if (s) out.drawn.push({ now: s.now, a: s.ac.find((q) => q.i === m.a.id), b: s.ac.find((q) => q.i === m.b.id) }); } for (const q of [m.a, m.b]) if (q.state === 'on') Object.assign((q.pilot ??= { cut: 0 }), { at: t, cut: 0, f: 1, s: 0, u: 0, h: q === m.a ? 0 : Math.PI, p: 0, g: 0 }); m.o.by = -12; });
  return out;
}
const body = (q) => ({ kind: 'jet', hdg: q.h, pitch: q.p, roll: q.r }), touching = (s) => touches(body(s.a), body(s.b), [s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z], [0, 0, 0]);
test('a crash is seen when the drawn jets touch, not before, and nothing is torn off sooner', () => {
  for (const dx of [0, 9]) for (let seed = 0; seed < 10; seed++) {
    const m = meet({ seed, dx, dz: -300 - seed * 3.1 }), { drawn } = watch(m), e = m.clash()[0]; assert.ok(e);
    const all = m.o.seen.filter((k) => ['airDown', 'boom'].includes(k.e)); assert.ok(all.every((k) => k.due === e.due), 'everything about it at one moment');
    const first = drawn.find((s) => s.a && s.b && touching(s)); assert.ok(Math.abs(first.now - e.due) < 0.02, `${dx} ${seed}: seen to touch at ${first.now}, told ${e.due}`);
    for (const s of drawn) if (s.now < e.due) for (const q of [s.a, s.b]) assert.ok(!q || (!q.fa && !q.wo && !q.ed && !q.lo), 'whole until then');
    const s = drawn.find((k) => k.now >= e.due), d = Math.hypot(s.a.x - e.x, s.a.y - e.y, s.a.z - e.z); assert.ok(d < 14, `the place is on the jet: ${d}`);
  }
});
test('a missile is drawn up to where it goes off', () => {
  const o = set(), q = o.over('air', { x: 300, z: 900 }, 'b'); o.by = -12; q.flares = 0; q.jamCd = 99; const eye = new Interpolator(), seen = []; let n = 0; o.g.action('a', { a: 'sam' });
  o.run(12, () => { if (n++ % 3 !== 1) eye.push(structuredClone(o.snap()), o.g.time); const s = eye.sample(o.g.time); if (s) seen.push(s); q.flares = 0; q.think = 1e9; return !o.has('boom') || o.g.time < o.seen.find((e) => e.e === 'boom').due + 0.3; });
  const e = o.seen.find((k) => k.e === 'boom'); assert.ok(e?.due); const last = seen.filter((s) => s.sa.length).at(-1); assert.ok(e.due - last.now < 0.04 && last.now < e.due); assert.ok(seen.filter((s) => s.now >= e.due).every((s) => !s.sa.length));
});
