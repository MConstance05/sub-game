// How deep a cruise missile reaches
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { harm } from '../src/sim/hyper.js';
import { MISSILE, PRACTICE } from '../src/sim/constants.js';

const DT = 1 / 30, flat = { heightAt: () => -400, lineBlocked: () => false };
function duel(more = {}) {
  const g = new Game({ players: [{ id: 'a', hyper: 0 }, { id: 'b', hyper: 0 }], terrain: flat, random: () => 0.4, ...more }), a = g.subs.get('a'), b = g.subs.get('b'); g.time = 1; g.traffic.length = 0;
  const hold = (deep) => { Object.assign(a, { x: 0, z: 700, y: -15, orderY: -15, v: 0 }); Object.assign(b, { x: 0, z: -700, y: -deep, orderY: -deep, v: 0, thr: 1, flood: 0 }); };
  return { g, a, b, hold, run: (s, deep) => { for (let i = 0; i < s / DT; i++) { hold(deep); g.tick(DT); } } };
}

test('a cruise missile hits as hard as ever down to 60 m, less below that, and does nothing from 80 m down', () => {
  const hurt = (deep, ordered = 60) => { const { g, a, b, hold, run } = duel(); hold(deep); g.action('a', { a: 'missile', x: 0, z: -700, depth: ordered }); assert.equal(a.missiles, MISSILE.count - 1); run(16, deep); assert.equal(g.missiles.length, 0); return 100 - b.hull; };
  const [near, full, half, none, far] = [30, 60, 70, 80, 95].map((d) => hurt(d));
  assert.ok(near > 45 && full > 45, `${near} ${full}`); assert.ok(half > 15 && half < 35, `${half}`); assert.equal(none, 0); assert.equal(far, 0);
  assert.ok(hurt(60, 79) > 45, 'ordered deeper than it can go, it goes off at its limit');
});
test('one ordered at a target it can do nothing to stays on board', () => {
  const { g, a, hold } = duel(); hold(90); g.action('a', { a: 'missile', x: 0, z: -700, depth: 90, lock: 'b' }); assert.equal(a.missiles, MISSILE.count); assert.equal(g.missiles.length, 0);
  const ends = [], emit = g.emit.bind(g); g.emit = (e, to) => { if (e.e === 'planEnd') ends.push(e); emit(e, to); };
  g.action('a', { a: 'plan', shots: [{ k: 'm', x: 0, z: -700, depth: 120, lock: 'b' }, { k: 'm', x: 0, z: -700, depth: 50 }] }); for (let i = 0; i < 150; i++) { hold(90); g.tick(DT); }
  assert.equal(a.missiles, MISSILE.count - 1); assert.equal(ends[0].lost, 1);
});
test('a Tomahawk keeps its own depth', () => { assert.equal(harm({ capsule: true }, 0, 100), MISSILE.damage); assert.equal(harm({}, 0, 100), 0); });
test('computer captains send cruise missiles only at what these can reach', () => {
  const raids = (deep) => {
    let n = 0; for (let seed = 1; seed < 6; seed++) {
      let q = seed * 7919; const random = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; }, g = new Game({ players: [{ id: 'a' }], practice: true, terrain: flat, random }), a = g.subs.get('a'), bots = [...g.subs.values()].filter((o) => o.target), b = bots[0];
      for (const o of bots.slice(1)) Object.assign(o, { alive: false, x: 9999 }); g.time = PRACTICE.peace + 1; b.captain = 'gunner'; b.hypers = 0; const contact = g.contact.bind(g); g.contact = (i, k) => (i === b.id && k === 'a' ? { ...contact(i, k), level: 2, solved: 1 } : contact(i, k)); g.allowed = (w) => w !== 'icbm' && w !== 'hyper';
      for (let i = 0; i < 90 / DT; i++) { Object.assign(a, { x: 0, z: 1000, y: -deep, orderY: -deep, v: 0, hull: 100, flood: 0, alive: true }); Object.assign(b, { x: 0, z: -600, hull: 100, flood: 0 }); const m = g.missiles.length; g.tick(DT); if (g.missiles.length > m) n++; }
    } return n;
  };
  assert.ok(raids(40) > 0); assert.equal(raids(100), 0);
});
