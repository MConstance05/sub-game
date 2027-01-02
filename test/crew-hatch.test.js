// Another player who comes out through a hatch, and goes back in: hands on its edge, and never a foot left over the hole
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rigFrom } from '../src/view/crewrig.js';
import { createBody } from '../src/view/crewmotion.js';
import { createFigure } from '../src/dev/aboard/crew/figure.js';
import { createFollow } from '../src/dev/aboard/crew/follow.js';
import { climberOf, createTopside, packClimber } from '../src/dev/aboard/topside.js';
import { TRUNKS } from '../src/dev/aboard/hatches.js';
import next from '../src/dev/boats/next.js';

const b = fs.readFileSync(new URL('../src/assets/people/crewman.glb', import.meta.url)), { rig } = await rigFrom(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''));
for (const k of Object.keys(TRUNKS)) for (const fps of [20, 60]) test(`out through ${k} and back in at ${fps} pictures a second`, () => {
  const t = TRUNKS[k], dt = 1 / fps, now = { pose: { x: 300, y: -4.7, z: -200, h: 0, p: 0, r: 0 }, sea: () => 0, speed: 0 }, s = createTopside(next), follow = createFollow({ boat: next }), body = createBody(rig, { name: 'idle' }), f = createFigure(body, {}), from = [t.at[0], t.foot, t.at[1] + 0.6]; f.play('idle', { over: 0 });
  const p = { f, body, x: from[0], y: from[1], z: from[2], h: 0, v: 0, look: null }, at = (n) => f.ofBone(n).clone(); let last = null, seen = new Set();
  const one = (want = {}) => {
    s.hatches.step(dt, (y, x, z) => s.over(y, x, z), s.busy); s.step(dt, want, now); if (!s.where) return;
    p.goal = { at: [...s.at], yaw: 0, v: s.speed, hold: s.way, climber: s.way ? climberOf({ hold: s.way, at: s.at, c: packClimber(s.climber) }) : null }; follow(p, dt); body.pose(true); const all = ['hand_l', 'hand_r', 'ball_l', 'ball_r', 'pelvis'].map(at);
    if (f.through) { const w = f.through; seen.add(w.up ? 'up' : 'down'); if (last) all.forEach((q, i) => assert.ok(q.distanceTo(last[i]) < 14 * dt + 0.03, `${i} jumps ${q.distanceTo(last[i])} at ${w.u}`)); /* while they push themselves up, both hands lie on the edge */ if (w.up && w.u > 0.24 && w.u < 0.32) for (const q of all.slice(0, 2)) assert.ok(Math.abs(q.y - t.end) < 0.17, `a hand ${q.y - t.end} from the deck`); }
    last = all;
  };
  s.hatches.order(`way.${k}`, true); for (let i = 0; i < 4 * fps; i++) one(); s.enter(k, from, 0); for (let i = 0; i < 25 * fps && !['deck', 'bridge'].includes(s.where); i++) one({ ahead: 1 }); for (let i = 0; i < 2 * fps; i++) one();
  for (const n of ['ball_l', 'ball_r']) { const q = at(n); assert.ok(Math.abs(q.y - s.at[1]) < 0.09, `${n} ${q.y - s.at[1]} over the deck`); assert.ok(Math.hypot(q.x - s.at[0], q.z - s.at[2]) < 0.35, `${n} stays behind`); }
  s.targets(() => {}).find((q) => q.kind === 'ladder').use(); for (let i = 0; i < 2 * fps; i++) one({ ahead: -1 }); assert.deepEqual([...seen], ['up', 'down']); assert.ok(f.climbs, 'on the ladder again');
});
test('far crew take up fewer postures on the lower settings, and on high as many as ever', async () => {
  const { registerHooks } = await import('node:module'); registerHooks({ resolve: (name, at, go) => (name.endsWith('?url') ? { url: 'data:text/javascript,export default ""', shortCircuit: true } : go(name, at)) });
  const { paceOf } = await import('../src/view/crewman.js'), all = (quality) => [1, 3, 6, 12].flatMap((d) => [true, false].map((moves) => paceOf(d, { indoors: true, moves, quality })));
  assert.deepEqual(all('high'), [0, 0, 0, 1 / 60, 1 / 90, 1 / 60, 1 / 60, 1 / 40]); const [high, medium, low] = ['high', 'medium', 'low'].map(all); high.forEach((v, i) => assert.ok(v <= medium[i] && medium[i] <= low[i])); assert.equal(paceOf(1, { indoors: true, quality: 'low' }), 0, 'close by every picture');
  assert.equal(paceOf(50), 1 / 45); assert.equal(paceOf(10, { quality: 'low' }), 0); assert.ok(paceOf(50, { quality: 'low' }) > 1 / 30);
});
