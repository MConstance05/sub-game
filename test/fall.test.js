// How lost aircraft come down (src/sim/fall.js), and what the crash tells the picture
import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, fall, strikes, FALL } from '../src/sim/fall.js';

const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sky = (seed, { blown = false, land = -90 } = {}) => { const list = []; return { list, events: blown ? [{ ev: { e: 'boom', k: 'intercept' } }] : [], random: seeded(seed), terrain: { heightAt: () => land }, emit: (e) => list.push(e) }; };
const craft = (kind, o) => ({ id: 5, kind, x: 0, y: 300, z: 0, v: { jet: 230, heli: 40, plane: 140 }[kind], hdg: 0.4, pitch: 0, roll: 0, ...o });
function drop(kind, seed, o = {}, at = {}, why = 'gun') { const g = sky(seed, at), q = craft(kind, o), path = []; begin(g, q, why); const first = { v: Math.hypot(q.v, q.vy), fall: q.fall }; for (let i = 0; i < 3000 && !q.dead; i++) { fall(g, q, 1 / 30); path.push([q.x, q.y, q.z]); } return { q, g, path, first, crash: g.list[0] }; }

test('it keeps its speed and its way when it is lost', () => {
  for (const kind of ['jet', 'plane']) for (let s = 0; s < 20; s++) { const { first, path } = drop(kind, s, { pitch: -0.4 }); const v = craft(kind).v; assert.ok(Math.abs(first.v - v) < 1); const [a, b] = [path[0], path[3]], d = Math.hypot(...b.map((c, i) => c - a[i])) * 10; assert.ok(d > v * 0.85 && d < v * 1.15, `${kind} ${d}`); assert.ok(b[1] < 300, 'already going down'); }
});
test('everything comes down, without numbers that make no sense, and says how', () => {
  for (const kind of ['jet', 'heli', 'plane']) for (const blown of [false, true]) for (let s = 0; s < 40; s++) {
    const { q, g, crash } = drop(kind, s, {}, { blown }, blown ? 'sam' : 'gun'); assert.ok(q.dead, `${kind} ${s}`); assert.equal(g.list.length, 1); assert.equal(crash.e, 'crash'); assert.equal(crash.w, 1); assert.equal(crash.i, 5);
    for (const k of ['x', 'y', 'z', 'v', 'h', 'd', 'hd', 'p', 'r']) assert.ok(Number.isFinite(crash[k]), `${kind} ${k}`); assert.ok(crash.v > 5 && crash.v < 450); assert.ok(crash.d > 0 && crash.d <= 1.571); assert.ok(crash.fa >= 1 && crash.fa <= 5);
  }
});
test('the manner follows from what hit it', () => {
  const ways = (kind, o, at, why) => new Set(Array.from({ length: 60 }, (_, s) => drop(kind, s, o, at, why).first.fall));
  assert.deepEqual([...ways('jet', {}, {}, 'nuke')], [FALL.apart]); assert.ok(!ways('jet', {}, {}, 'gun').has(FALL.apart), 'guns alone never blow it apart'); assert.ok(ways('jet', {}, { blown: true }, 'sam').has(FALL.apart)); assert.ok(ways('jet', {}, { blown: true }, 'sam').size >= 3);
  assert.deepEqual([...ways('jet', { hurt: { torn: 2 } }, {}, 'gun')], [FALL.roll]); assert.deepEqual([...ways('jet', { y: 2 }, {}, 'gun')], [FALL.glide]);
});
test('a dive is fast, a flat spin is slow', () => {
  let fast = 0, slow = 0; for (let s = 0; s < 60; s++) { const { first, crash } = drop('jet', s, { y: 600 }); if (first.fall === FALL.dive) { fast++; assert.ok(crash.v > 200, `${crash.v}`); } else { slow++; assert.ok(crash.v < 90, `${crash.v}`); } } assert.ok(fast > 5 && slow > 5);
});
test('one draw of luck, the same fall for the same luck', () => {
  let n = 0; const g = sky(3), was = g.random; g.random = () => (n++, was()); begin(g, craft('jet'), 'gun'); assert.equal(n, 1); assert.deepEqual(drop('jet', 9).path, drop('jet', 9).path);
});
test('on land it stops at the ground; put down without fuel it says so too', () => {
  const { crash } = drop('jet', 4, {}, { land: 40 }); assert.equal(crash.w, 0); assert.equal(crash.y, 40);
  const g = sky(1), q = craft('heli', { v: 10, hurt: undefined }); strikes(g, q, 0); assert.equal(g.list[0].fa, FALL.glide); assert.equal(g.list[0].wo, undefined);
});
