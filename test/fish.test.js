import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST, KINDS, WAITING, MOST, PAUSE, createSchool, createSea, moveSchool, startle } from '../src/view/shoal.js';

const { hypot, max, min, abs } = Math;
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const open = { x: 400, y: -30, z: 0, threats: [], floorAt: () => -300 };
const run = (s, seconds, world, each) => { for (let t = 0; t < seconds; t += 1 / 60) { moveSchool(s, 1 / 60, world); each?.(t); } };

test('a school keeps together, nobody touches, and nobody swims backwards or on its side', () => {
  for (const kind of ['mackerel', 'jack', 'tuna']) {
    const n = KINDS[kind].many[1], s = createSchool(kind, n, { x: 0, y: -40, z: 0, h: 1, r: dice(3) }), K = s.K; let close = 0, seen = 0;
    run(s, 40, open, (t) => { if (t < 5) return; for (let i = 0; i < n; i++) { const v = hypot(s.vx[i], s.vy[i], s.vz[i]); assert.ok(v > K.cruise * 0.5 && v < K.burst, `${kind} ${v}`); assert.ok(abs(s.roll[i]) < 1.05 && abs(s.pitch[i]) < 0.8); } });
    let far = 0; for (let i = 0; i < n; i++) { far = max(far, hypot(s.px[i] - s.x, s.py[i] - s.y, s.pz[i] - s.z)); let d = 1e9; for (let j = 0; j < n; j++) if (j !== i) d = min(d, hypot(s.px[i] - s.px[j], s.py[i] - s.py[j], s.pz[i] - s.pz[j])); seen++; if (d < K.len[0] * 0.25) close++; }
    assert.ok(far < K.space * K.len[1] * (2 + 2.2 * n ** (1 / 3)), `${kind} is ${far} wide`); assert.ok(close <= seen * 0.03, `${kind}: ${close} touch`);
  }
});

test('fish keep off a hull, the sea floor and the air', () => {
  const floorAt = (x) => -40 + max(0, x) * 0.12;
  for (const kind of Object.keys(KINDS)) for (const seed of [1, 2, 3]) {
    const n = min(60, KINDS[kind].many[1]), s = createSchool(kind, n, { x: 0, y: -20, z: 0, h: 1.57, r: dice(seed) }), boat = { x: 60, y: -18, z: 55, h: 0, half: 52, wide: 6.5 }; let into = 0;
    run(s, 40, { x: 500, y: -15, z: 0, threats: [boat], floorAt }, () => { boat.z -= 8 / 60; for (let i = 0; i < n; i++) { assert.ok(s.py[i] < 0 && s.py[i] > floorAt(s.px[i]), `${kind} at ${s.py[i]} over ${floorAt(s.px[i])}`); const k = max(-52, min(52, -(s.pz[i] - boat.z))); if (hypot(s.px[i] - boat.x, s.py[i] - boat.y, s.pz[i] - boat.z + k) < 5) into++; } });
    assert.equal(into, 0, `${kind} went through the hull`);
  }
});

test('an explosion sends them off, away from it', () => {
  const s = createSchool('jack', 20, { x: 0, y: -30, z: 0, h: 1.57, r: dice(5) }); run(s, 3, open); const x = s.x, v = hypot(s.vx[0], s.vz[0]);
  assert.ok(!startle(s, 900, -30, 0, 300)); assert.ok(startle(s, s.x + 40, -30, s.z, 300)); run(s, 3, open); assert.ok(s.x < x - 5, `${s.x} from ${x}`); assert.ok(hypot(s.vx[0], s.vz[0]) > v * 1.5);
});

test('now and then some come by, close enough to see and not in the way; sharks hardly ever', () => {
  const many = Object.values(KINDS).map((k) => k.many); for (const k of Object.values(KINDS)) k.many = [min(4, k.many[0]), min(4, k.many[1])]; // fewer, to be quick
  const r = dice(11), sea = createSea(r), seen = {}, near = []; let most = 0, busy = 0, steps = 0; const known = new Map();
  for (let t = 0; t < 3600 * 12; t += 1 / 10) {
    const world = { x: 0, y: -40, z: 0, threats: [], floorAt: () => -200 }; sea.update(1 / 10, world); most = max(most, sea.schools.length); steps++; if (sea.schools.some((s) => hypot(s.x, s.y + 40, s.z) < 90)) busy++;
    for (const s of sea.schools) { const d = hypot(s.x - world.x, s.y - world.y, s.z - world.z); if (!known.has(s)) { seen[s.kind] = (seen[s.kind] ?? 0) + 1; assert.ok(d > 100, 'none appears close by'); } known.set(s, min(known.get(s) ?? 1e9, d)); }
  }
  for (const d of known.values()) near.push(d); near.sort((a, b) => a - b); assert.ok(most <= MOST); assert.ok(near[near.length >> 1] < 60, `half come within ${near[near.length >> 1]} m`);
  const all = known.size, share = (seen.shark ?? 0) / all; assert.ok(all > 90 && all < 300, `${all} in twelve hours`); assert.ok((share > 0) !== WAITING.has('shark') && share < 0.08, `${seen.shark} sharks of ${all}`); for (const kind of WAITING) assert.ok(!seen[kind], `${kind} is still being made`); assert.ok(PAUSE[0] >= 40 && FIRST[0] > 5);
  Object.values(KINDS).forEach((k, i) => { k.many = many[i]; }); assert.ok(busy / steps < 0.5, `some are in sight ${busy / steps} of the time`);
  if (process.env.SAY) console.log(seen, all, busy / steps, near.slice(0, 5), near[near.length >> 1], near.at(-1));
});

test('none come where it is too shallow or too dark', () => {
  for (const world of [{ x: 0, y: -10, z: 0, threats: [], floorAt: () => -20 }, { x: 0, y: -260, z: 0, threats: [], floorAt: () => -400 }]) { const sea = createSea(dice(2)); for (let t = 0; t < 600; t += 0.1) sea.update(0.1, world); assert.equal(sea.schools.length, 0); }
});
