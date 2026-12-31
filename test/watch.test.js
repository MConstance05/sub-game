import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { things, news, createWatch } from '../src/watch.js';

const players = [{ id: 'a', name: 'Ann', color: '#111' }, { id: 'b', name: 'Bo', color: '#222' }], who = (id) => players.find((p) => p.id === id)?.name ?? 'The destroyer';
const at = (o) => ({ x: 0, y: -20, z: 0, h: 0, ...o });
test('a spectator can follow everything there is, under its own name and in its owner’s colour', () => {
  const s = { c: [at({ l: 2, k: 'a', alive: true, hull: 80 }), at({ l: 2, k: 'b', alive: false, hull: 0 })], tr: [at({ i: 1, k: 1, w: 1, hl: 100 }), at({ i: 2, k: 1, hl: 0 }), at({ i: 3, k: 0, c: 1 })], ac: [at({ i: 4, ak: 2, ow: 'a' }), at({ i: 5, ak: 1, ow: 'carrier-1', dk: 3 })],
    ml: [at({ i: 6, b: 1, ow: 'b' }), at({ i: 7, hy: 1, ow: 'a' })], tp: [at({ i: 8, nk: 1, ow: 'a' }), at({ i: 9, ow: 'a', done: 1 })], mn: [at({ i: 10, ow: 'a', l: 0 })] };
  const l = things(s, players), names = l.map((q) => q.name);
  assert.deepEqual(names, ['Ann', 'Destroyer', 'Whales', 'Jet', 'SLBM', 'Hypersonic missile', 'Nuclear torpedo', 'Mine'], 'what has sunk, stands on a deck or has gone off is not there');
  assert.equal(new Set(l.map((q) => q.key)).size, l.length); assert.equal(l.find((q) => q.name === 'SLBM').color, '#222'); assert.equal(l.find((q) => q.name === 'Jet').of, 'Ann');
  assert.deepEqual(l.filter((q) => q.main).map((q) => q.name), ['Ann', 'Destroyer', 'Jet']); assert.deepEqual(things(null, players), []);
});
test('spectators read who did what to whom', () => {
  assert.equal(news({ e: 'sunk', id: 'a', by: 'b', k: 'torpedo' }, who)[0], 'Bo sank Ann'); assert.equal(news({ e: 'sunk', id: 'a', by: null, k: 'crush depth' }, who)[0], 'Ann was lost to diving too deep');
  assert.equal(news({ e: 'hit', to: 'a', k: 'icbm', d: 140 }, who)[0], 'Ann hit by an SLBM, 100% damage'); assert.equal(news({ e: 'hit', to: 'a', k: 'podgun', d: 1 }, who), null);
  assert.equal(news({ e: 'icbm', own: 'a' }, who)[0], 'Ann launched an SLBM'); assert.equal(news({ e: 'ping' }, who), null);
});

// ---- following, as the keys do it ----
const el = () => ({ className: '', innerHTML: '', dataset: {}, hidden: false, firstChild: { dataset: {} }, lastChild: {}, append() {}, classList: { toggle() {} } });
function watching(t, s) {
  const was = [globalThis.document, globalThis.innerWidth, globalThis.innerHeight]; Object.assign(globalThis, { document: { createElement: el, body: el() }, innerWidth: 1600, innerHeight: 900 }); t.after(() => Object.assign(globalThis, { document: was[0], innerWidth: was[1], innerHeight: was[2] }));
  const camera = Object.assign(new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 9000), {}); camera.rotation.order = 'YXZ';
  const stage = { camera, view: { yaw: 0, pitch: 0, zoom: 0, dist: 100 }, shake: 0, terrain: { heightAt: () => -200 }, project(x, y, z, o) { camera.updateMatrixWorld(); const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse), behind = p.z > -1; p.applyMatrix4(camera.projectionMatrix); return Object.assign(o, { x: (p.x + 1) * 800, y: (1 - p.y) * 450, behind, on: !behind && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }); } };
  const w = createWatch({ stage, hud: { root: el(), r: {}, note() {}, bigMap: false }, sound: { click() {} }, play: { keys: new Set() }, settings: {}, save() {}, getRound: () => ({ players }), see() {} });
  const frame = (n = 1) => { for (let i = 0; i < n; i++) { w.look(s); stage.roam?.(1 / 30); } }, from = (x, y, z, to) => { if (w.key) w.press('KeyF'); Object.assign(w.pos, { x, y, z }); const d = Math.hypot(to[0] - x, to[2] - z); stage.view.yaw = Math.atan2(to[0] - x, z - to[2]); stage.view.pitch = Math.atan2(to[1] - y, d); frame(2); };
  w.start(); frame(3); return { w, stage, frame, from };
}
const ship = (o) => ({ k: 1, y: 0, z: 0, h: 0, p: 0, r: 0, v: 8, hl: 100, ...o });
const fleet = () => ({ c: [at({ l: 2, k: 'a', alive: true, hull: 80, x: -3000 })], tr: [ship({ i: 1, w: 1, cl: 1, x: 0 }), ship({ i: 2, w: 1, x: 900 }), ship({ i: 3, x: 1800 })], ac: [at({ i: 4, ak: 2, x: 0, y: 70, z: 100 })] });
test('F takes hold of a ship wherever on it the crosshair is, from the bow to the stern and from every side', (t) => {
  const s = fleet(), { w, from } = watching(t, s);
  for (const [i, x, half] of [[1, 0, 166], [2, 900, 78], [3, 1800, 95]]) for (const [ex, ey, ez] of [[500, 60, 0], [-420, 40, 60], [120, 120, -600], [200, 260, 380]]) for (const k of [-0.85, -0.4, 0, 0.5, 0.85]) {
    from(x + ex, ey, ez, [x, 14, half * k]); assert.equal(w.aim?.key, `ship${i}`, `ship ${i} from ${ex},${ey},${ez} at ${k}`); w.press('KeyF'); assert.equal(w.key, `ship${i}`);
  }
  from(500, 60, 0, [0, 72 - 8 + 6, 0]); assert.equal(w.aim?.key, 'ship1', 'and by the mark over it'); from(500, 60, 0, [0, 70, 100]); assert.equal(w.aim?.key, 'air4', 'an aircraft over the deck can still be meant');
  from(500, 60, 0, [0, 14, 260]); assert.equal(w.aim, null, 'open sea beside it is nothing');
});
test('the camera goes along with a ship that sails and turns, stays with it as it sinks, and is free again when it has gone', (t) => {
  const s = fleet(), { w, stage, frame, from } = watching(t, s), c = s.tr[0]; from(400, 60, 0, [0, 14, -130]); w.press('KeyF'); frame(60);
  const gap = () => Math.hypot(w.pos.x - c.x, w.pos.y - c.y - 14, w.pos.z - c.z), was = gap(); assert.ok(was > 300 && was < 500);
  for (let i = 0; i < 300; i++) { c.h += 0.002; c.x += Math.sin(c.h) * 0.4; c.z -= Math.cos(c.h) * 0.4; frame(); assert.ok(Math.abs(gap() - was) < 1); }
  c.lo = 1; c.hl = 0; for (let i = 0; i < 300; i++) { c.y -= 0.3; frame(); assert.equal(w.key, 'ship1', 'a sinking ship is not let go'); } assert.ok(gap() < 500);
  w.press('ArrowRight'); assert.notEqual(w.key, 'ship1'); for (let i = 0; i < 6; i++) { w.press('ArrowRight'); frame(); assert.notEqual(w.key, 'ship1', 'the arrows pass it by'); }
  from(400, -60, c.z, [c.x, c.y + 14, c.z]); w.press('KeyF'); assert.equal(w.key, 'ship1'); s.tr.shift(); const p = { ...w.pos }; frame(); assert.equal(w.key, null); assert.ok(Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < 1, 'the camera stays where it was'); assert.equal(typeof stage.roam, 'function');
});
test('the arrow keys go through submarines, carrier, destroyer and cargo ship, and F lets go again', (t) => {
  const { w, frame } = watching(t, fleet()), seen = []; for (let i = 0; i < 5; i++) { seen.push(w.key); w.press('ArrowRight'); frame(); } assert.deepEqual(seen, ['suba', 'ship1', 'ship2', 'ship3', 'air4']); assert.equal(w.key, 'suba'); w.press('KeyF'); assert.equal(w.key, null);
});
