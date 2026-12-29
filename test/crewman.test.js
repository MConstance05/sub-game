import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rigFrom } from '../src/view/crewrig.js';
import { createBody, createActor } from '../src/view/crewmotion.js';

const DIR = new URL('../src/assets/people/', import.meta.url), read = (n) => { const b = fs.readFileSync(new URL(n, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const open = (n) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(read(n), ''), far = await open('crewman.glb'), near = await open('crewman-near.glb'), { rig, hang } = rigFrom(far);
const meshes = (g) => { const l = []; g.scene.traverse((m) => m.isMesh && l.push(m)); return l; }, bone = (b, n) => Array.from(b.P.slice(rig.B[n] * 3, rig.B[n] * 3 + 3));

test('the crewman file is whole: bones, places to hang things on, levels of detail, movements and size', () => {
  for (const n of ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'jaw', 'eye_l', 'lid_upper_r', 'upperarm_twist_l', 'lowerarm_twist_r', 'hand_l', 'thumb_03_r', 'pinky_03_l', 'thigh_r', 'calf_l', 'foot_r', 'ball_l']) assert.ok(rig.B[n] !== undefined, `no bone ${n}`);
  assert.equal(hang.length, 14); assert.ok(hang.every((h) => h.bone >= 0 && h.at.every(Number.isFinite)));
  for (const n of ['idle', 'look', 'walk', 'start', 'stop', 'turn_left', 'turn_right', 'thumbs_up', 'kneel', 'work', 'rise']) assert.ok(rig.clips[n], `no movement ${n}`);
  const count = {}; for (const m of [...meshes(far), ...meshes(near)]) { let o = m; while (!/lod\d/.test(o.name)) o = o.parent; const l = o.name.match(/lod(\d)/)[1]; count[l] = (count[l] ?? 0) + m.geometry.index.count / 3; }
  assert.ok(count[0] < 255000 && count[1] < 77000 && count[2] < 22500 && count[3] < 8500, JSON.stringify(count)); assert.ok(count[0] > count[1] && count[1] > count[2] && count[2] > count[3]);
  for (const m of [...meshes(far), ...meshes(near)]) { const { position: p, uv, skinIndex: b, skinWeight: w, _part } = m.geometry.attributes; assert.ok(p && uv && b && w && _part, m.name); for (let i = 0; i < p.count; i += 7) { assert.ok(b.getX(i) < rig.N && Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 0.02, `${m.name}: weights`); } }
  for (const g of ['skin', 'cloth', 'gear']) for (const k of ['color', 'normal', 'arm']) for (const e of k === 'arm' && g !== 'skin' ? ['-far'] : ['', '-far']) assert.ok(fs.existsSync(new URL(`${g}-${k}${e}.webp`, DIR)), `${g}-${k}${e}`);
  let size = 0; for (const f of fs.readdirSync(DIR)) size += fs.statSync(new URL(f, DIR)).size; assert.ok(size < 8e6, `${size} bytes`);
  const b = createBody(rig).pose(true); assert.ok(bone(b, 'head')[1] > 1.45 && bone(b, 'head')[1] < 1.75, 'not as tall as a person');
});

test('every movement is sound, joins up and keeps feet and hands out of the deck', () => {
  for (const name of Object.keys(rig.clips)) {
    const b = createBody(rig, { name, seed: 0.2 }), dt = 1 / 60; let was = null;
    for (let t = 0; t < Math.min(12, b.length * 1.2); t += dt) {
      b.step(dt).pose(true); assert.ok(b.P.every(Number.isFinite), name); if (was) { let far = 0; for (let i = 0; i < b.P.length; i++) far = Math.max(far, Math.abs(b.P[i] - was[i])); assert.ok(far < 0.12, `${name} jumps ${far.toFixed(2)} m at ${t.toFixed(2)} s`); } was = Float64Array.from(b.P);
      for (const s of ['l', 'r']) { assert.ok(bone(b, 'foot_' + s)[1] > 0.095 && bone(b, 'ball_' + s)[1] > 0.038 && bone(b, 'calf_' + s)[1] > 0.055, `${name}: a foot or a knee in the deck`); assert.ok(bone(b, 'hand_' + s)[1] > 0.2, `${name}: a hand in the deck`); }
    }
  }
});

test('a foot that stands does not slide, also when he starts, stops and turns', () => {
  const p = createActor(rig, { x: 0, z: 0, h: 0.4 }, [['idle', 1], ['walk', 5], ['idle', 1], ['turn_right', null]], { seed: 0.1 }), dt = 1 / 60, held = { l: null, r: null }; let slid = 0, far = 0, low = 0;
  for (let t = 0; t < 14; t += dt) { p.step(dt); p.body.pose(true); far = Math.max(far, Math.hypot(p.x, p.z)); const c = Math.cos(p.h), s = Math.sin(p.h);
    for (const k of ['l', 'r']) { const [x, y, z] = bone(p.body, 'ball_' + k), at = [p.x + x * c - z * s, p.z + x * s + z * c]; if (y < 0.053) { if (held[k]) { slid += Math.hypot(at[0] - held[k][0], at[1] - held[k][1]); } held[k] = at; low++; } else held[k] = null; } }
  assert.ok(far > 3.5, 'he did not get anywhere'); assert.ok(low > 600, `a foot stood only ${low} times`); assert.ok(slid / (low * dt) < 0.03, `${((slid / (low * dt)) * 100).toFixed(1)} cm/s`);
});

test('a movement that has ended can be played again', () => {
  const b = createBody(rig); b.play('turn_right', { over: 0 }); let h = 0; const go = () => { for (let i = 0; i < 600 && !b.done; i++) { b.step(1 / 60); h += b.travel[2]; } }; go(); const one = h; assert.ok(Math.abs(one) > 1.3); b.play('turn_right', { over: 0.2 }); assert.ok(!b.done); go(); assert.ok(Math.abs(h - 2 * one) < 0.05, `${h} and ${one}`);
});

test('he looks at what he is told to and stays upright on a deck that leans', () => {
  const b = createBody(rig, { seed: 0.3 }); for (let i = 0; i < 60; i++) b.step(1 / 60); b.pose(true); const a = bone(b, 'head'); b.lean = [0.1, 0]; for (let i = 0; i < 60; i++) b.step(1 / 60); b.pose(true); assert.ok(Math.hypot(bone(b, 'head')[0] - a[0], bone(b, 'head')[2] - a[2]) > 0.05);
});

test('nothing of him is in the public game yet: only the developers\' viewer and test ask for him', () => {
  const src = new URL('../src/', import.meta.url), all = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !/^dev[\\/]/.test(f)); for (const f of all) if (!/crew(man|rig|motion)\.js$/.test(f)) assert.ok(!/(from |import\()'[^']*crew(man|motion|rig)\.js'/.test(fs.readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8')), f);
});
