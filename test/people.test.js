import test from 'node:test';
import assert from 'node:assert/strict';
import { moves, sample, matrices, animate, pose, CLIPS, PACE, STRIDE, BONES, B } from '../tools/people/firstmoves.js';

const row = new Float32Array(BONES.length * 12), a = new Float32Array(STRIDE), at = (name, t) => { sample(moves()[name], t, a); return Array.from(matrices({ a, look: [0, 0] }, row, 0)); }, bone = (P, n) => P.slice(B[n] * 3, B[n] * 3 + 3);

test('every movement is made of sound poses, joins up at its end and keeps the feet out of the deck', () => {
  for (const name of Object.keys(CLIPS)) {
    let was = at(name, 0.999); for (let i = 0; i < 60; i++) {
      const P = at(name, i / 60); assert.ok(P.every(Number.isFinite), name); const far = Math.max(...P.map((v, k) => Math.abs(v - was[k]))); assert.ok(far < 0.26, `${name} jumps ${far.toFixed(2)} m at ${i}`); was = P;
      for (const s of ['r', 'l']) { assert.ok(bone(P, 'toe_' + s)[1] > 0.012 && bone(P, 'foot_' + s)[1] > 0.06, `${name}: a foot in the deck`); assert.ok(bone(P, 'hand_' + s)[1] > 0.2, `${name}: a hand in the deck`); }
      assert.ok(bone(P, 'head')[1] > 0.8 && bone(P, 'head')[1] < 1.72, name);
    }
  }
});

test('the foot on the ground stays where it is while the body walks or runs over it', () => {
  for (const [name, from, to] of [['walk', 0.12, 0.56], ['run', 0.07, 0.3]]) { let last = null; for (let t = from; t < to; t += 0.01) { const z = bone(at(name, t), 'toe_l')[2] - t * PACE[name]; if (last !== null) assert.ok(Math.abs(z - last) < 0.011, `${name} slides ${(z - last).toFixed(3)} at ${t.toFixed(2)}`); last = z; } }
});

test('hands reach what they work on', () => {
  const P = Array.from({ length: BONES.length * 3 }), out = pose({ hand: { r: { at: [0.3, 1.2, -0.3] }, l: { at: [-0.2, 1.3, -0.35] } } }); const Q = matrices({ a: out, look: [0, 0] }, row, 0); assert.ok(P && Math.hypot(Q[B.hand_r * 3] - 0.3, Q[B.hand_r * 3 + 1] - 1.2, Q[B.hand_r * 3 + 2] + 0.3) < 1e-3); assert.ok(Math.hypot(Q[B.hand_l * 3] + 0.2, Q[B.hand_l * 3 + 1] - 1.3, Q[B.hand_l * 3 + 2] + 0.35) < 1e-3);
});

test('one movement goes over into the next without a jump', () => {
  const p = { act: 'idle', v: 0, n: 1 }; let was = null; for (let i = 0; i < 400; i++) { p.act = ['idle', 'walk', 'run', 'kneel', 'binos', 'walk', 'launch', 'sit'][Math.floor(i / 50)]; p.v = p.act === 'walk' ? 1.4 : p.act === 'run' ? 4 : 0; const P = Array.from(matrices(animate(p, 1 / 60), row, 0)); if (was) { const far = Math.max(...P.slice(0, 69).map((v, k) => Math.abs(v - was[k]))); assert.ok(far < 0.17, `${far.toFixed(2)} at ${i}`); } was = P; }
});
