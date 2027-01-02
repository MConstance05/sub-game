// The two launch keys, and people on deck, played with the real rules of a match (aboard-boat.js)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { acts, boat } from './aboard-boat.js';
const up = (x) => { Object.assign(x.me(), { y: -20, orderY: -20 }); x.go(0.5); }, ready = (x) => { const m = x.me(); return [m.bay, ...m.bays].filter((b) => b && !b.gone).length; }, two = (x) => ({ list: [{ x: x.me().x + 1500, z: x.me().z, w: 'icbm' }, { x: x.me().x + 1500, z: x.me().z + 300, w: 'deep' }] }), keys = (x) => x.captain.plan().keys;
const flat = (x) => { const g = x.g(); g.terrain.heightAt = () => -300; };
test('alone at the table: one key and the officer, both missiles leave in the time they always took', () => {
  const x = boat(1, { inside: true }); flat(x); up(x); x.captain.sit('me', 'table'); const had = [x.me().icbms, x.me().deeps]; x.captain.order('strike', two(x)); x.captain.order('propose'); x.go(1); assert.equal(ready(x), 2); assert.equal(acts(x, 'plan'), 1); assert.equal(keys(x).n, 2);
  x.captain.order('key', { k: 'a' }); x.go(4); assert.ok(keys(x).go); assert.equal(keys(x).b.by, 'crew'); x.go(41); assert.deepEqual([x.me().icbms, x.me().deeps], [had[0] - 1, had[1] - 1]); assert.equal(keys(x), null); x.end();
});
test('no key: called off before the silo opens, and nothing is lost', () => {
  const x = boat(1, { inside: true }); flat(x); up(x); x.captain.sit('me', 'table'); const had = x.me().icbms; x.captain.order('strike', two(x)); x.captain.order('propose'); x.go(33); assert.equal(ready(x), 0); assert.equal(x.me().icbms, had); assert.equal(keys(x), null); assert.match(x.said.at(-1)[0], /called off/); x.end();
});
test('two people: each has one key, the helm has none, and either can call it off', () => {
  const x = boat(3, { inside: true }); flat(x); x.a.m.send('sit', { post: 'helm' }); x.b.m.send('sit', { post: 'missiles' }); x.captain.sit('me', 'table'); up(x); x.captain.order('strike', two(x)); x.captain.order('propose'); x.go(0.5); assert.equal(ready(x), 0); x.b.m.order('launch'); x.go(1); assert.equal(ready(x), 2);
  x.a.m.order('key', { k: 'a' }); assert.equal(keys(x).a.s, 0); assert.match(x.a.words.at(-1), /Tactical command does that/); x.b.m.order('key', { k: 'b' }); x.go(3); assert.equal(keys(x).b.s, 2); assert.equal(keys(x).go, false); assert.ok(x.a.plan.keys.wait > 0); x.captain.order('key', {}); x.go(2); assert.ok(x.b.plan.keys.go);
  x.a.m.order('calloff'); assert.equal(ready(x), 2); x.b.m.order('calloff'); x.go(0.5); assert.equal(ready(x), 0); assert.equal(keys(x), null); x.end();
});
test('from outside an SLBM is ordered as ever, and the crew turns both keys', () => { const x = boat(1); flat(x); up(x); const had = x.me().icbms; x.captain.gate({ t: 'act', a: 'icbm', x: x.me().x + 1500, z: x.me().z }); x.go(6); assert.ok(keys(x).go); x.go(37); assert.equal(x.me().icbms, had - 1); x.end(); });
test('odd orders about keys and cameras change nothing', () => { const x = boat(2); for (const k of ['key', 'calloff', 'view']) for (const d of [null, undefined, { k: 'c' }, { views: 7 }, { k: {}, far: {} }]) x.a.m.order(k, d); x.go(0.3); assert.equal(keys(x), null); assert.equal(x.captain.plan().views['pilot.0'], 'fore'); x.a.m.order('view', { views: { 'pilot.0': 'keel' } }); x.go(0.3); assert.equal(x.captain.plan().views['pilot.0'], 'keel'); x.end(); });
test('a dive waits for who is on deck, but not for ever', () => {
  const x = boat(2); x.a.m.send('sit', { post: 'helm' }); x.captain.sit('me', 'table'); Object.assign(x.me(), { y: -4.7, orderY: -4.7 }); x.go(0.5); x.view.top = true; x.go(0.2); assert.equal(x.captain.onDeck(), 1); x.a.m.send('in', { m: { t: 'in', thr: 2, rud: 0, dive: -1, auto: true, autoSam: false } }); x.go(4); assert.equal(x.me().dive, 0);
  x.go(10); assert.equal(x.me().dive, -1); x.end();
});
test('nobody outside and everything shut: a dive begins at once, by order, by hand and in an emergency', () => {
  const surfaced = (x) => { Object.assign(x.me(), { y: -4.7, orderY: -4.7, vy: 0 }); x.go(0.5); }, began = (x, s = 12) => { let at = null; x.go(s, (t) => { if (at === null && (x.me().dive < 0 || x.me().plunging)) at = t; }); return at; };
  for (const inside of [true, false]) { const x = boat(1, { inside }); flat(x); surfaced(x); x.captain.order('crew', { depth: 60 }); assert.ok(began(x) <= 0.3, 'by order'); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.captain.input({ t: 'in', thr: 2, rud: 0, dive: -1, auto: true, autoSam: false }); assert.ok(began(x) <= 0.3, 'by hand'); assert.ok(!x.said.some(([t]) => /Diving/.test(t))); x.end(); }
  { const x = boat(1, { inside: true }); flat(x); surfaced(x); x.view.top = true; x.captain.order('crew', { depth: 60 }); let gone = null; x.go(14, (t) => { if (t > 4 && x.view.top) x.view.top = false; if (gone === null && x.me().dive < 0) gone = t; }); assert.ok(gone > 3.8 && gone < 4.5, `as soon as the last one is below: ${gone}`); assert.ok(x.said.some(([t]) => /Diving\. One person is outside/.test(t))); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.view.top = true; x.captain.gate({ t: 'act', a: 'plunge' }); assert.ok(x.said.some(([t]) => /EMERGENCY DIVE in 5 seconds\. One person is outside/.test(t)), 'told before the water comes'); const at = began(x); assert.ok(at > 4.5 && at < 5.5, `a few seconds to reach a hatch: ${at}`); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.view.top = true; x.captain.gate({ t: 'act', a: 'plunge' }); let at = null; x.go(5, (t) => { if (t > 2) x.view.top = false; if (at === null && x.me().plunging) at = t; }); assert.ok(at > 1.9 && at < 2.6, `as soon as they are below: ${at}`); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.view.top = true; x.captain.gate({ t: 'act', a: 'plunge' }); x.go(1); assert.ok(!x.me().plunging); x.captain.gate({ t: 'act', a: 'plunge' }); assert.ok(began(x) <= 0.3, 'ordered twice: at once'); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.view.top = true; x.captain.gate({ t: 'act', a: 'plunge' }); x.captain.input({ t: 'in', thr: 1, rud: 0, dive: 1, auto: true, autoSam: false }); x.go(0.5); x.captain.input({ t: 'in', thr: 1, rud: 0, dive: 0, auto: true, autoSam: false }); assert.equal(began(x), null, 'called off by steering up'); x.end(); }
  { const x = boat(1); flat(x); surfaced(x); x.captain.gate({ t: 'act', a: 'plunge' }); assert.ok(began(x) <= 0.3, 'nobody outside: at once'); x.end(); }
});
test('the crew ordered to periscope depth gets there, so that the masts work', () => { const x = boat(1, { inside: true }); flat(x); x.captain.order('crew', { depth: 20 }); x.go(60); assert.ok(x.g().mastUp(x.me()), `${x.me().y}`); assert.ok(x.me().y < -17); x.end(); });

test('who climbs is seen on the other players\' pages, and nothing is sent for who does not', () => { const x = boat(3); let seen; const l = x.b.l, f = l.f; l.take((m) => { if (m.t === 'plan') seen = m.people; f(m); }); x.a.m.send('at', { at: [0, 4.4, -42.4], yaw: 0, v: 0.8, out: false, hold: 'fore', c: 16 }); x.captain.step(0.2); x.go(0); x.captain.step(0.2); const p = seen.find((q) => q.hold); assert.ok(p && p.c === 16 && p.hold === 'fore', JSON.stringify(seen)); assert.ok(seen.filter((q) => q !== p).every((q) => !('c' in q))); x.end(); });
