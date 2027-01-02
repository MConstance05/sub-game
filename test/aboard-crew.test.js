// What the crew does where nobody sits, in the real rules and without a browser
import test from 'node:test'; import assert from 'node:assert/strict';
import { duel, run, sea, seeded, receiver } from './helpers.js'; import { unpackStock } from '../src/sim/stock.js';
import { createCrew, createHelmsman, freshConn } from '../src/dev/aboard/crewwork.js';
// Plays boat `a` with the crew alone. on(t) may change what is ordered
export function sail(d, { seconds = 60, conn = {}, route = [], target = null, guard = true, seed = 1, terrain = d.g.terrain, each } = {}) {
  const c = Object.assign(freshConn(), conn), crew = createCrew({ random: seeded(seed) }), look = receiver(d.g, 'a'), said = [], acts = []; let n = 0, s = null;
  const ev = run(d.g, seconds, (t) => { each?.(t); if (n++ % 2 || !d.a.alive) return; s = look(); if (!s.me) return; unpackStock(s.me); const o = crew.step(s, { conn: c, route, target, off: [], terrain, does: { helm: true, weapons: true }, guard: { helm: guard, weapons: guard } }, 1 / 15); if (o.stick) d.g.input('a', o.stick); for (const [a, x] of o.acts) { d.g.action('a', { ...x, a }); acts.push(a); } said.push(...o.said.map((q) => q[0])); });
  return { said, acts, conn: c, ev };
}
test('the helmsman brings the boat round a route without swinging past it', () => {
  const s = { x: 0, z: 0, h: 0, v: 7 }, route = [{ x: 400, z: -300 }, { x: 300, z: -900 }], h = createHelmsman(); let turn = 0, t = 0, o; do { o = h.steer(s, route, 0.1); turn += (o.rud * 0.05 - turn) * 0.05; s.h += turn * 0.1; s.x += Math.sin(s.h) * 0.7; s.z -= Math.cos(s.h) * 0.7; t += 0.1; } while (!o.done && t < 400); assert.ok(o.done && t < 260, `${t}`);
});
test('ordered speed, depth and course are reached and held', () => { const d = duel({ far: 5000 }), o = sail(d, { seconds: 70, conn: { thr: 3, depth: 150, course: -2 } }); assert.ok(Math.abs(d.a.y + 150) < 5, `${d.a.y}`); assert.ok(Math.abs(d.a.hdg + 2) < 0.1, `${d.a.hdg}`); assert.equal(d.a.thr, 3); assert.deepEqual(o.said, []); });
test('the crew never runs the boat into the ground or below what the hull bears', () => {
  const slope = { ...sea(), heightAt: (x, z) => Math.min(-60, -400 + Math.max(0, 900 - z) * 0.35) }, d = duel({ far: 2000, terrain: slope }), hull = d.a.hull; let least = 99; sail(d, { seconds: 90, conn: { thr: 4, depth: 300 }, each: () => { least = Math.min(least, d.a.y - slope.heightAt(d.a.x, d.a.z)); } }); assert.ok(least > 12, `${least}`); assert.equal(d.a.hull, hull);
  const deep = duel({ far: 5000, terrain: sea(900) }); sail(deep, { seconds: 60, conn: { depth: 400 } }); assert.ok(deep.a.y > -315, `${deep.a.y}`); assert.equal(deep.a.hull, hull);
});
test('without orders the crew neither shoots nor changes anything', () => { const d = duel({ far: 800 }); d.g.contact('a', 'b'); const y = d.a.orderY, o = sail(d, { seconds: 20 }); assert.deepEqual(o.acts, []); assert.ok(Math.abs(d.a.orderY - y) < 1, `${d.a.orderY}`); });
test('against torpedoes the crew does better than a boat that sails on, and worse than it could: it is no shield', () => {
  const hits = (guard) => { let n = 0; for (let k = 0; k < 16; k++) { const d = duel({ far: 1100, seed: k + 1 }); Object.assign(d.a, { y: -90, orderY: -90, thr: 3, v: 8, hdg: (k % 4) * 1.57 }); Object.assign(d.b, { y: -90, orderY: -90, hdg: Math.PI }); d.g.fireTorpedo(d.b, { hdg: Math.PI, depth: 90, lock: 'a' }); const was = d.a.hull; sail(d, { seconds: 60, guard, seed: k + 7, each: () => { d.b.y = d.b.orderY = -90; } }); if (d.a.hull < was) n++; } return n; };
  const still = hits(false), crew = hits(true); assert.ok(still >= 10, `${still}`); assert.ok(crew >= 2 && crew <= still * 0.7, `${crew} of ${still}`);
});
test('an ordered dive waits on the surface while the hatches to the deck are open', () => {
  const d = duel({ far: 5000 }), crew = createCrew({ random: seeded(1) }), o = (y, rigging, tp = []) => crew.step({ now: 9, me: { ...d.a, x: 0, z: 0, h: 0, v: 0, y, alive: true }, tp, c: [] }, { conn: { ...freshConn(), depth: 60 }, route: [], target: null, off: [], terrain: null, rigging, does: { helm: true, weapons: false }, guard: { helm: true, weapons: false } }, 0.1).stick.dive;
  assert.equal(o(-4.7, true), 0); assert.equal(o(-4.7, false), -1); assert.equal(o(-30, true), -1);
});
