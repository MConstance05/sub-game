// The rules sailing the new submarine: size, rooms, openings. A file of its own, because the boat has to be chosen before anything else is loaded, as in the worker that runs such a match
import '../src/dev/aboard/sailnext.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import next from '../src/dev/boats/next.js';
import { USUAL, boatOf } from '../src/boats/index.js';
import { boundsOf, radiusAt } from '../src/boats/shape.js';
import { SUB, SCAN, ROCKETS } from '../src/sim/constants.js';
import { LAUNCHER, MOUNTS, LEAN, SPLAY, PLACES, outAt, slides } from '../src/sim/ports.js';
import { placesUnder } from '../src/sim/losses.js';
import { podAt } from '../src/sim/pods.js';
import { Game } from '../src/sim/game.js';
import { duel, sea, seeded, DT } from './helpers.js';

test('size, rooms and places are those of the new boat', () => {
  const { a } = duel(); assert.equal(USUAL, next); assert.equal(boatOf(a), next); assert.equal(a.boat, 'next'); assert.deepEqual([SUB.halfLength, SUB.radius, SUB.surfaceDepth], [65, 6.4, 4.7]); assert.equal(PLACES, next.places);
  assert.deepEqual([LAUNCHER.z, LEAN, SPLAY], [36.05, next.lean, next.splay]); for (const m of Object.values(MOUNTS)) assert.ok(m.z === 36.05 && m.up > 6.9); assert.ok(ROCKETS.awash > SUB.surfaceDepth + 1);
});
test('a hole over an opening takes that opening away', () => {
  for (const [kind, l] of Object.entries(next.places)) { if (kind === 'b') continue; /* on top of the sail, where no hole is made */ l.forEach(([x, y, z], n) => { const names = placesUnder([z, Math.atan2(x, y), 4.6], { boat: 'next' }); assert.ok(names.includes(kind + n) || Math.abs(Math.hypot(x, y) - radiusAt(next.hull, z)) > 0.7, `${kind}${n}: ${names}`); }); }
  assert.deepEqual(placesUnder([-35.3, 0, 1.2], { boat: 'next' }), [], 'nothing where the hatches of the old boat were');
});

// Where something lies in the boat's own metres
const inBoat = (s, o) => { const dx = o.x - s.x, dy = o.y - s.y, dz = o.z - s.z, f = Math.sin(s.hdg) * dx - Math.cos(s.hdg) * dz, c = Math.cos(s.pitch), n = Math.sin(s.pitch); return [Math.cos(s.hdg) * dx + Math.sin(s.hdg) * dz, dy * c - f * n, -(f * c + dy * n)]; };
const tubeOf = (place) => next.parts.find((p) => p.for === place);
// How far a place is from the middle line of its tube, and whether it lies between the ends
function inTube(place, q) { const { tube, box } = tubeOf(place); if (box) { const b = boundsOf({ box }); return { off: [0, 1, 2].some((i) => q[i] < b[i] || q[i] > b[i + 3]) ? 9 : 0, k: 0.5 }; } const [a, b] = tube, d = b.map((v, i) => v - a[i]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = d.reduce((n, v, i) => n + v * (q[i] - a[i]), 0) / l2; return { off: Math.hypot(...q.map((v, i) => v - a[i] - k * d[i])), k }; }

test('every weapon and device lies in its own tube before it leaves, and its own door opens', () => {
  const { g, a, b } = duel({ far: 1500, seed: 3 }); a.orderY = a.y = -20; a.hdg = 0.7; const seen = new Set(), known = new Set(), free = () => { Object.assign(a, { missileCd: 0, mineCd: 0, decoyCd: 0, buoyCd: 0, scanCd: 0, antiCd: 0, samCd: 0 }); };
  const look = (list, place) => { for (const o of g[list]) if (!known.has(o) && o.owner === 'a') { known.add(o); const open = [...a.ports.keys()].filter((p) => p[0] === place), q = o.at, found = open.find((p) => inTube(p, q).off < 0.12); assert.ok(found, `${list} at ${q}, open ${open}`); const { k } = inTube(found, q); assert.ok(k > -0.1 && k < 1.05, `${found} ${k}`); seen.add(found); const was = inBoat(a, outAt(a, q)); was.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-6)); } };
  for (let i = 0; i < 4; i++) { free(); g.action('a', { a: 'torpedo', hdg: a.hdg + (i % 2 ? 0.2 : -0.2) }); look('torpedoes', 't'); a.ports?.clear(); }
  a.y = a.orderY = -12; a.hatches.forEach((q) => Object.assign(q, { full: true, k: 'm' })); a.missiles = 12; for (let i = 0; i < 12; i++) { free(); g.action('a', { a: 'missile', x: b.x, z: b.z - 300, depth: 30 }); look('missiles', 'c'); a.ports?.clear(); }
  for (let i = 0; i < 2; i++) { free(); g.action('a', { a: 'mine' }); look('mines', 'm'); a.ports?.clear(); } free(); g.action('a', { a: 'buoy' }); look('buoys', 'b');
  assert.deepEqual([...seen].sort(), [...[0, 1, 2, 3].map((n) => `t${n}`), ...next.places.c.map((_, n) => `c${n}`), 'm0', 'm1', 'b0'].sort());
});
test('ballistic missiles, the SeaScan and the decoys start in their own places', () => {
  const { lies, drone, thrown, places } = next; places.n.forEach(([x, , z], n) => { const t = inTube(`n${n}`, [x, lies.silo, z]); assert.ok(t.off < 1e-9 && Math.abs(t.k - 0.5) < 0.06); });
  const p = inTube('p0', [drone.x, drone.y, drone.z]), [f, t] = tubeOf('p0').tube; assert.ok(p.off < 0.02 && Math.abs(p.k - 0.5) < 0.05); assert.ok(Math.abs(Math.atan2(f[0] - t[0], t[2] - f[2]) - drone.out) < 0.01); assert.equal(SCAN.out, drone.out);
  const s = { x: 0, y: -40, z: 0, hdg: 0, pitch: 0, roll: 0 }, d = { id: 5, x: thrown.middle[0], y: -40 + thrown.middle[1], z: thrown.middle[2], h: 0, v: 0, p: 0, r: 0 }; for (let k = 0; k < 10; k++) { const o = podAt(d, k, 0, sea()); assert.ok(inTube(`d${k}`, inBoat(s, o)).off < 0.15, `decoy ${k}`); }
});
test('it comes to rest where it floats, after an emergency blow and after a slow rise', () => {
  for (const blow of [true, false]) {
    const g = new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain: sea(), random: seeded(2) }), a = g.subs.get('a'); g.time = 0; a.y = a.orderY = -110; if (blow) g.action('a', { a: 'blow' }); else g.input('a', { dive: 1 });
    let top = -999; for (let i = 0; i < 60 / DT; i++) { g.tick(DT); top = Math.max(top, a.y); } assert.ok(Math.abs(a.y + 4.7) < 0.5 && Math.abs(a.pitch) < 0.06, `settled at ${a.y}, ${a.pitch}`); assert.ok(blow ? top > -2 && top < 12 : top < -4.4, `highest ${top}`);
  }
});
// Radius of every weapon and how far it reaches behind and ahead of its middle, folded as it is in its tube, in the measures of its model (tools/boat/deploy.mjs shows them leaving)
const FOLDED = { torpedo: ['t', 0.57, 4.4, 4.75], needle: ['t', 0.54, 4.57, 4.62], nuketorp: ['t', 0.7, 5.21, 5.52], tomahawk: ['t', 0.67, 4.35, 5.62], cruise: ['c', 0.66, 5, 5.38], hyper: ['c', 0.75, 5.2, 4.59], drone: ['p', 0.5, 3.27, 3.62], buoy: ['b', 0.39, 0.91, 0.91] };
test('every weapon has one size, and that size fits its own tube', () => {
  for (const [name, [tube, r, back, front]] of Object.entries(FOLDED)) { const x = next.sizes[name], t = next.tubes[tube]; assert.ok(r * x < t.r, `${name} is ${(r * x).toFixed(2)} wide, its tube ${t.r}`); assert.ok((back + front) * x < t.deep + 0.05, `${name} is ${((back + front) * x).toFixed(1)} long, its tube ${t.deep}`); }
});
test('a torpedo stays on the line of its tube until its tail is out, also while the boat turns and runs', () => {
  const { g, a } = duel({ far: 1500, seed: 5 }); Object.assign(a, { v: 12, thr: 5, y: -40, orderY: -40 }); g.input('a', { rudder: 1 }); a.tubes.fill(0); g.action('a', { a: 'torpedo', hdg: a.hdg + 0.3 }); const o = g.torpedoes.at(-1), k = [...a.ports.keys()][0]; let out = 0, n = 0;
  for (let i = 0; i < 60; i++) { g.tick(DT); const p = inBoat(a, o), [m, e] = tubeOf(k).tube, d = e.map((v, j) => v - m[j]), l = Math.hypot(...d), w = p.map((v, j) => v - m[j]), at = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / l, off = Math.hypot(...w.map((v, j) => v - (d[j] * at) / l)); if (Math.hypot(...p.map((v, j) => v - next.places.t[+k.slice(1)][j])) < 4.5 || o.hold > 0) { n++; assert.ok(off < 0.12, `${off} beside the tube, step ${i}`); } else { out = i; break; } }
  assert.ok(n > 15 && out > 0, `${n} steps in the tube`);
});

test('a torpedo that a helicopter or a warship let go has no tube, and the match goes on', () => {
  assert.equal(slides({ x: 0, y: -5, z: 0, out: undefined }, { alive: true, x: 0, y: -40, z: 0, hdg: 0, pitch: 0 }, 0.05, 14), false);
});
