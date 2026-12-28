import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { FLEET } from '../src/sim/rules.js';
import { WORLD, wrapAngle } from '../src/sim/constants.js';
import { carriers } from '../src/sim/carrier.js';
import { carrierCaptain } from '../src/sim/carriercaptain.js';

const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Only the captain runs here: the ship and the clock are moved by hand
function scene() {
  const g = new Game({ players: [{ id: 'a' }], terrain: { heightAt: () => -400, lineBlocked: () => false }, random: rng(5), traffic: true, cargo: 0, fleet: { ...FLEET.usual, count: 1, escorts: 0, helis: 3 } }), [q] = carriers(g), s = g.subs.get('a');
  Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 }); Object.assign(s, { x: 0, z: WORLD.battleRadius, y: -200 }); g.time = 30; return { g, q, s };
}
const think = (g, q, secs, each = () => {}) => { for (let i = 0; i < secs * 4; i++) { g.time += 0.25; each(); carrierCaptain(g, q, 0.25); q.hdg = wrapAngle(q.hdg + Math.max(-0.008, Math.min(0.008, wrapAngle(q.order.hdg - q.hdg)))); } };
const known = (g, q, s, z) => { Object.assign(s, { x: 0, z }); g.reveal(q.cid, 'a', 1); g.contact(q.cid, 'a').heard = { x: 0, y: -200, z, at: g.time }; };

test('it bends its course to get away from a submarine, but not while an aircraft is coming down', () => {
  for (const landing of [false, true]) {
    const { g, q, s } = scene(), courses = new Set(); think(g, q, 12, () => known(g, q, s, 600)); if (landing) Object.assign(q.wing[0], { at: 'air', job: { kind: 'home' }, craft: { state: 'final', x: 0, z: 900, left: 200, hp: 100, main: 1, heat: 2 } });
    think(g, q, 5, () => known(g, q, s, 600)); think(g, q, 120, () => { known(g, q, s, 600); courses.add(q.order.hdg); }); if (landing) assert.equal(courses.size, 1); else assert.ok(courses.size > 1);
  }
});
test('after losing an aircraft it does not send the next one to the same place at once, but later it does', () => {
  const { g, q, s } = scene(), at = 1600, after = () => q.wing.some((w) => w.kind === 'heli' && w.job?.kind === 'hunt'); think(g, q, 40, () => known(g, q, s, at)); assert.ok(after());
  const w = q.wing.find((o) => o.job?.kind === 'hunt' && o.kind === 'heli'); Object.assign(w, { at: 'air', craft: { state: 'move', x: 0, z: at, left: 100, fish: 2, darts: 2 } }); think(g, q, 1.5, () => known(g, q, s, at)); Object.assign(w, { at: 'lost', craft: null, job: null, spot: null }); for (const o of q.wing) o.job = null;
  think(g, q, 60, () => known(g, q, s, at)); assert.ok(!after()); think(g, q, 130, () => known(g, q, s, at)); assert.ok(after());
});
