import test from 'node:test';
import assert from 'node:assert/strict';
import { slide, loose } from '../src/view/deckslide.js';
import { comers } from '../src/view/gunwatch.js';
import * as THREE from 'three';
import { airOver, wave } from '../src/view/flags.js';
import { onDeck } from '../src/sim/carrierplan.js';

const down = (roll) => [Math.sin(roll), -Math.cos(roll), 0]; // the way down on a deck that leans to starboard

test('what stands on deck holds on a level ship, and slides off one that leans over', () => {
  const list = [loose({}, 24, 20, 0, 2, 5, () => 0.5), loose({}, 0, -60, 0, 0, 1.6, () => 0.5), loose({}, -20, 60, 0, 0, 1.6, () => 0.9)], at = list.map((o) => [o.x, o.z]);
  for (let i = 0; i < 300; i++) assert.equal(slide(list, down(0.05), 1 / 30).length, 0); assert.deepEqual(list.map((o) => [o.x, o.z]), at);
  const off = new Set(); for (let i = 0; i < 1800 && off.size < 3; i++) for (const o of slide(list.filter((e) => !off.has(e)), down(0.45), 1 / 30)) { assert.ok(!onDeck(o.x, o.z)); assert.ok(o.x > 0, 'over the low side'); off.add(o); }
  assert.equal(off.size, 3);
});

test('guns turn to a missile on its way in, and not to one that leaves or passes far off', () => {
  const S = { seen: new Map() }, ship = [{ x: 0, z: 0 }]; let seen; const fly = (t) => [{ i: 1, x: 1200 - 250 * t, y: 60, z: 20 }, { i: 2, x: -400 - 250 * t, y: 60, z: 0 }, { i: 3, x: 1200 - 250 * t, y: 60, z: 900 }];
  for (let i = 0; i < 30; i++) seen = comers(S, fly(i / 30), ship, 1 / 30); assert.deepEqual(seen[0].map((e) => e.m.i), [1]);
});

test('flags stream aft on a fast ship, whichever way it heads', () => {
  for (const h of [0, 1, 2.5, -2]) { const a = airOver(h, 40); assert.ok(Math.abs(a.to) < 0.25, `${a.to}`); assert.ok(a.speed > 30); }
});

// ---- the ripple of a flag, drawn picture by picture ----
const hoist = (long = 3) => { const g = new THREE.PlaneGeometry(long, 1.6, 14, 6).rotateY(-Math.PI / 2).translate(0, -0.8, long / 2), o = new THREE.Group(); o.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial())); return { part: { flag1: o }, tip: () => { const p = g.attributes.position; let k = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(k)) k = i; return p.getX(k); }, o }; };
// How far the loose end moves from one picture to the next, over `s` seconds that begin `from` seconds into the match
function flown(from, s, fps, q) { const f = hoist(), out = []; wave(f.part, q(0), from); let was = f.tip(); for (let i = 1; i <= s * fps; i++) { wave(f.part, q(i / fps), from + i / fps); const x = f.tip(); out.push(Math.abs(x - was) * fps); was = x; } return out; }
const most = (l) => Math.max(...l);
test('a flag waves no faster late in a match, nor while the ship speeds up, slows down or turns', () => {
  const calm = most(flown(1, 8, 60, () => ({ h: 0.4, v: 8 }))); // metres a second
  for (const from of [30, 600, 3600]) for (const q of [(t) => ({ h: 0.4, v: 4 + Math.round(t * 8) / 10 }), (t) => ({ h: 0.4, v: 12 - Math.round(t * 8) / 10 }), (t) => ({ h: 0.4 + t * 0.03, v: 8 })]) assert.ok(most(flown(from, 8, 60, q)) < calm * 1.5, `${most(flown(from, 8, 60, q))} beside ${calm}, ${from} s into the match`);
});
test('a flag moves alike at 30, 60 and 144 pictures a second, never stands still, and swings round instead of jumping', () => {
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, at = [30, 60, 144].map((fps) => mean(flown(500, 12, fps, () => ({ h: 1, v: 10 })))); for (const v of at) assert.ok(Math.abs(v / at[1] - 1) < 0.08, at.join());
  for (const k of [30, 60]) { const l = flown(500, 6, k, () => ({ h: 1, v: 10 })), still = l.map((v, i) => v < 1e-4 && l[i + 1] < 1e-4).some(Boolean); assert.ok(!still); }
  const f = hoist(); wave(f.part, { h: 0, v: 14 }, 10); let was = f.o.rotation.y; for (let i = 1; i < 120; i++) { wave(f.part, { h: 2.5, v: 14 }, 10 + i / 60); const d = Math.abs(Math.atan2(Math.sin(f.o.rotation.y - was), Math.cos(f.o.rotation.y - was))); assert.ok(d < 0.12, `${d}`); was = f.o.rotation.y; }
});
