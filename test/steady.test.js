// Aircraft that land and stand on ships: how steadily they are drawn against the deck under them. The whole way from the rules of the host to the picture,
// with the snapshots and what blends them in between
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import * as modules from 'node:module';
import * as THREE from 'three';
import { Game } from '../src/sim/game.js';
import { WARSHIP } from '../src/sim/constants.js';
import { addWarship } from '../src/sim/warship.js';
import { sendHawk } from '../src/sim/air.js';
import { Interpolator } from '../src/net/interp.js';

const test = modules.registerHooks ? nodeTest : nodeTest.skip; // Node 22.15 or newer: the models are not needed here
modules.registerHooks?.({ load: (url, at, next) => (/\.(glb|webp|pack|bin)(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, at)) });
const { deckStart, onShip } = modules.registerHooks ? await import('../src/view/deckops.js') : {}, { rideSea } = modules.registerHooks ? await import('../src/view/deepnuke.js') : {};

const flat = { heightAt: () => -300, lineBlocked: () => false, hit: () => null, floorCover: () => 0 }, PAD = WARSHIP.hawk.pad;
// A destroyer in a hard turn sends its helicopter up and takes it back. Returns, for every picture, where the ship is and where the helicopter is against the deck
function watched(fps) {
  let a = 3; const random = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random }); g.time = 0;
  const q = addWarship(g), it = new Interpolator(), stage = { objects: new Map() }, out = [], place = (key, e) => { let o = stage.objects.get(key); if (!o) { stage.objects.set(key, (o = new THREE.Object3D())); o.rotation.order = 'YXZ'; } o.position.set(e.x, e.y, e.z); o.rotation.set(e.p ?? 0, -e.h, -(e.r ?? 0)); return o; };
  Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 }); for (const [id, x] of [['a', -900], ['b', 900]]) Object.assign(g.subs.get(id), { x, z: 700, y: -200, orderY: -200, thr: 1, v: 0 });
  for (let f = 0, tick = 0; f < 90 * fps; f++) {
    const t = f / fps; for (; tick / 30 <= t; tick++) { g.over = null; q.hull = 100; q.dodge = 6; q.course = g.time % 40 < 20 ? 1 : -0.6; if (tick === 90) sendHawk(g, q, { x: q.x + 500, z: q.z + 300 }); const h = g.aircraft.find((e) => e.home === q); if (h && tick > 900) h.left = Math.min(h.left, 1); g.tick(1 / 30); g.takeEvents(); if (tick % 3 !== 1) { const s = structuredClone(g.snapshotFor(null)); s.tr ??= []; it.push(s, s.now); } }
    const s = it.sample(t), e = s?.tr.find((o) => o.w); if (!e || t < 3) continue; const o = place('ship', e); stage.objects.set('q' + e.i, o); const w = rideSea(o.userData.sea ??= {}, e.x, e.z, e.h, 1 / fps, t); o.position.y += w.y; o.rotation.x += w.p; o.rotation.z -= w.r; o.updateMatrixWorld();
    deckStart(stage, s); const h = s.ac.find((b) => b.ak === 1), one = { t, x: e.x, z: e.z, h: e.h }; if (h) { const m = place('heli', h); onShip(stage, m, h); m.updateMatrixWorld(); const l = o.worldToLocal(m.position.clone()), up = new THREE.Vector3(0, 1, 0).transformDirection(m.matrixWorld).angleTo(new THREE.Vector3(0, 1, 0).transformDirection(o.matrixWorld)); one.heli = { x: l.x, y: l.y, z: l.z, up, still: (h.rp ?? 1) < 1 }; } out.push(one);
  }
  return out;
}
for (const fps of [30, 60, 144]) test(`a helicopter keeps its wheels on the pad of a destroyer that turns and rides the sea, at ${fps} pictures a second`, () => {
  const list = watched(fps), still = list.filter((e) => e.heli?.still); assert.ok(still.length > 5 * fps, `it stood for ${still.length} pictures`);
  for (const { t, heli: l } of still) { assert.ok(Math.abs(l.y - PAD[1]) < 0.1, `${(l.y - PAD[1]).toFixed(2)} m off the deck at ${t.toFixed(1)} s`); assert.ok(Math.hypot(l.x, l.z - PAD[0]) < 0.6, `${Math.hypot(l.x, l.z - PAD[0]).toFixed(2)} m from the middle of the pad at ${t.toFixed(1)} s`); assert.ok(l.up < 0.03, `it stands ${l.up.toFixed(3)} askew at ${t.toFixed(1)} s`); }
});

// The largest sudden change of speed from one picture to the next, in metres a second
const kick = (list, at, fps) => { let most = 0; for (let i = 3; i < list.length; i++) { const v = [0, 1, 2, 3].map((k) => at(list[i - k])); if (v.some((e) => e === undefined) || list[i].t - list[i - 3].t > 3.5 / fps) continue; most = Math.max(most, Math.abs(v[0] - 2 * v[1] + v[2]) * fps); } return most; };
for (const fps of [60, 144]) test(`a ship runs and turns without shaking, and what comes down on it does so smoothly, at ${fps} pictures a second`, () => {
  const list = watched(fps).filter((e) => e.t > 4), over = list.filter((e) => e.heli && Math.hypot(e.heli.x, e.heli.z - PAD[0]) < 9); assert.ok(over.length > 5 * fps);
  for (const [name, from, at, most] of [['the ship to the east', list, (e) => e.x, 0.8], ['the ship to the south', list, (e) => e.z, 0.8], ['the bow', list, (e) => 80 * Math.sin(e.h), 0.7], ...['x', 'y', 'z'].map((k) => [`the helicopter over the deck, ${k}`, over, (e) => e.heli?.[k], 2])]) { const k = kick(from, at, fps); assert.ok(k < most, `${name}: its speed jumps by ${k.toFixed(2)} m/s from one picture to the next`); }
});

test('on its way home a helicopter stays well above the bridge and the hangar until it is over the pad', () => {
  let near = 0; for (const [dx, dz] of [[500, 300], [-500, 200], [100, -600], [300, -200], [-200, -300], [0, 500]]) {
    let a = 3; const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: flat, random: () => { a = (a * 16807) % 2147483647; return a / 2147483647; } }), q = addWarship(g); g.time = 0; Object.assign(q, { x: 0, z: 0, hdg: 0, course: 0 }); for (const s of g.subs.values()) Object.assign(s, { x: 900, z: 700, y: -200, orderY: -200 });
    sendHawk(g, q, { x: dx, z: dz }); for (let i = 0; i < 30 * 90; i++) {
      g.over = null; q.hull = 100; const h = g.aircraft.find((e) => e.home === q); if (h && i > 900) h.left = Math.min(h.left, 1); g.tick(1 / 30); if (!h) continue; const x = (h.x - q.x) * Math.cos(q.hdg) + (h.z - q.z) * Math.sin(q.hdg), z = (h.z - q.z) * Math.cos(q.hdg) - (h.x - q.x) * Math.sin(q.hdg);
      if (Math.abs(x) < 18 && Math.abs(z) < PAD[0] - 16) { near++; assert.ok(h.y > 20, `${h.y.toFixed(1)} m up at ${x.toFixed(0)}, ${z.toFixed(0)} on the way from ${dx}, ${dz}`); }
    }
  } assert.ok(near > 20);
});
