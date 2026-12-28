import test from 'node:test';
import assert from 'node:assert/strict';
import { lookOf, createTeller, createEyes } from '../src/eyes.js';
import { cleanLook } from '../src/sim/spectate.js';

const settings = { zoom: false, map: false, auto: true, autoSam: false }, play = () => ({ scan: null, chase: null, kill: null, lock: null, skipped: 0, contacts: new Map([['a', {}]]) });
function eyes(t) {
  const el = () => ({ dataset: {}, append() {} }), had = globalThis.document; globalThis.document = { createElement: el }; t.after(() => { globalThis.document = had; });
  const p = play(), v = { yaw: 0, pitch: 0, dist: 135, side: 0 }, fish = { i: 7, f: undefined }, e = createEyes({ stage: { view: v }, hud: { root: el() }, play: p, own: () => [fish], rideDrone: (on) => { p.scan = on ? {} : null; }, rideWith: (q) => { p.chase = { id: q.i, last: q, look: { yaw: 0, pitch: 0, dist: 1 } }; } });
  e.open('ann'); return { e, p, v, s: { me: { alive: true, h: 0 }, sd: [] }, tell: (o) => e.told({ id: 'ann', ...cleanLook({ ...lookOf({ yaw: 0, pitch: 0, dist: 135, side: 0 }, play(), settings), ...o }) }) };
}
test('what a player sends of their view arrives as it was', () => {
  const p = { ...play(), lock: 'a', chase: { id: 7, look: { yaw: 0.1, pitch: -0.2, dist: 2 } }, scan: {} }, look = lookOf({ yaw: 1.23456, pitch: -0.2, dist: 90.4, side: 1, aim: true }, p, { ...settings, zoom: true, map: true });
  assert.deepEqual(cleanLook(JSON.parse(JSON.stringify(look))), look); assert.deepEqual([look.y, look.u, look.l, look.w], [1.235, 1, 'a', [7, 0, 0.1, -0.2, 2]]);
});
test('it is told twenty times a second at most, and once a second when nothing moves', () => {
  let n = 0; const tell = createTeller(() => n++); for (let t = 1000; t < 3000; t += 10) tell({ y: t }, t); assert.ok(n >= 35 && n <= 41, String(n)); n = 0; for (let t = 3000; t < 6000; t += 10) tell({ y: 1 }, t); assert.ok(n >= 3 && n <= 4, String(n));
});
test('the view goes where the player looks, evenly, and jumps only to a new one', (t) => {
  const { e, v, s, tell } = eyes(t); tell({ y: 1 }); e.follow(s, 1 / 60); assert.equal(v.yaw, 1, 'at once at first'); tell({ y: 1.2, p: -0.1 }); e.follow(s, 1 / 60); assert.ok(v.yaw > 1.02 && v.yaw < 1.15); for (let i = 0; i < 60; i++) e.follow(s, 1 / 60); assert.ok(Math.abs(v.yaw - 1.2) < 1e-3);
  tell({ y: 3.1 }); e.follow(s, 1 / 60); assert.ok(Math.abs(v.yaw - 3.1) < 1e-9); tell({ y: -3.1 }); e.follow(s, 1 / 60); assert.ok(Math.abs(v.yaw) > 3.09, 'the short way round');
});
test('it rides along with the weapon, the drone and the lock of the player, and comes back with them', (t) => {
  const { e, p, s, tell } = eyes(t); tell({ w: [7, 0, 0.5, 0, 1], l: 'a' }); e.follow(s, 1 / 60); assert.equal(p.chase.id, 7); assert.equal(p.chase.look.yaw, 0.5); assert.equal(p.lock, 'a');
  tell({ r: 1, l: 'gone' }); e.follow(s, 1 / 60); assert.equal(p.chase, null); assert.equal(p.lock, null); assert.equal(p.scan, null, 'no drone yet'); e.follow({ ...s, sd: [{ o: 1 }] }, 1 / 60); assert.ok(p.scan); tell({}); e.follow(s, 1 / 60); assert.equal(p.scan, null);
});
test('what another player looks at is not taken for theirs', (t) => { const { e } = eyes(t); e.told({ id: 'bo', y: 1 }); assert.equal(e.look, null); e.open('bo'); assert.equal(e.look.y, 1, 'it came just before they were opened'); e.open('ann'); assert.equal(e.look, null); });
test('behind a submarine of the computer the view turns along with it, and the mouse still turns it', (t) => {
  const { e, v, s } = eyes(t); e.follow(s, 1 / 60); s.me.h = 0.1; e.follow(s, 1 / 60); assert.ok(Math.abs(v.yaw - 0.1) < 1e-9); v.yaw += 1; e.follow(s, 1 / 60); assert.ok(Math.abs(v.yaw - 1.1) < 1e-9);
});
test('a watched player at the door gun is seen behind the gun, and not in a jet', (t) => {
  const gunner = { ...play(), fly: { door: { h: 1 } } }, look = lookOf({ yaw: 0, pitch: 0, dist: 135, side: 0 }, gunner, settings); assert.equal(look.g, 1); assert.equal(cleanLook(look).g, 1);
  const { e, p, s, tell } = eyes(t); p.fly = {}; tell({ g: 1 }); e.follow(s, 0.02); assert.ok(p.fly.door); tell({}); e.follow(s, 0.02); assert.ok(!p.fly.door);
  p.fly = { jet: true }; tell({ g: 1 }); e.follow(s, 0.02); assert.ok(!p.fly.door);
});
