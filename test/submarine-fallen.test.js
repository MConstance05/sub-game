// Those who were hurt aboard: who it is follows from what the host tells of the boat, they stay down, and get up again only in a new match
import test from 'node:test';
import assert from 'node:assert/strict';
import { casualties, room } from '../src/dev/aboard/crew/fallen.js';
import { partOf } from '../src/dev/damage/read.js';

const ways = { fits: (x) => Math.abs(x) < 1.2 }, person = (id, [x, y, z], o = {}) => ({ id, x, y, z, h: 0, at: 1, size: 1, body: { pose() {} }, aimHome: { key: 'home', x, y, z, h: 0 }, f: { down: { on: false }, seat: null, lies: null, rise: 2, ...o } });
function scene() {
  const b = partOf('desk.sonar').bounds, by = [(b[0] + b[3]) / 2, 2.9, b[5] + 0.4], list = [person('sits', by, { seat: {}, rise: 0 }), person('stands', by), person('far', [0, 2.9, by[2] + 9]), person('below', [by[0], -2.2, by[2]]), { ...person('mate', by), other: true }, { ...person('team', by), team: 0 }], put = [];
  const minds = { put: (p, aim) => { put.push([p.id, aim.key]); Object.assign(p, { aim, x: aim.x, y: aim.y, z: aim.z }); } }; return { list, put, step: casualties({ list, ways, minds, away: new Set(), take: (p, o) => { p.does = o; } }) };
}
test('whoever is at a machine when it is destroyed stays there, others do not', () => {
  const { list, step } = scene(); step({ dm: { p: { 'desk.sonar': 2 } } }); assert.ok(list.every((p) => !p.still)); step({ dm: { p: { 'desk.sonar': 3 } } }); assert.deepEqual(list.map((p) => p.still ?? null), ['seat', 'deck', null, null, null, null]);
});
test('a machine that only stands in water hurts nobody, and a new match has everybody up again', () => {
  const a = scene(); a.step({ dm: { p: { 'desk.sonar': 3 }, wo: ['desk.sonar'] } }); assert.ok(a.list.every((p) => !p.still));
  const b = scene(); b.step({ dm: { p: { 'desk.sonar': 3 } } }); b.step({}); assert.ok(b.list.every((p) => !p.still)); assert.deepEqual(b.put.filter(([, k]) => k === 'home').map(([i]) => i), ['sits', 'stands']);
});
test('somebody falls where there is floor for it, away from what threw them and not onto others', () => {
  const q = room({ fits: (x, y, z) => Math.abs(z) < 0.5 }, { x: 0, y: 0, z: 0, h: 0 }); assert.ok(Math.abs(Math.cos(q.a)) < 0.6, 'along the gap'); const open = { fits: () => true }, p = { x: 0, y: 0, z: 0, h: 0 };
  assert.ok(Math.sin(room(open, p, { from: [-1, 0] }).a) > 0.7, 'away from it'); assert.ok(Math.sin(room(open, p, { from: [-1, 0], taken: [[0.9, 0], [1.3, 0]] }).a) < 0.9, 'not onto somebody'); assert.equal(room({ fits: (x, y, z) => Math.hypot(x, z) < 0.55 }, p).kind, 'heap', 'no room to lie');
});
test('every posture of somebody hurt keeps to what joints can do, and the body goes from one into the next without a jump, at any frame rate', async () => {
  const fs = await import('node:fs'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js'), b = fs.readFileSync(new URL('../src/assets/people/crewman.glb', import.meta.url)), gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), { rigFrom } = await import('../src/view/crewrig.js'), { rig } = await rigFrom(gltf), { createBody } = await import('../src/view/crewmotion.js'), { createFigure } = await import('../src/dev/aboard/crew/figure.js'), { createLegs } = await import('../tools/boat/legs.mjs'), legs = createLegs(rig);
  for (const fps of [20, 60]) for (const [kind, a, at] of [['side', Math.PI / 2, [0.42, 0, 0]], ['side', -Math.PI / 2, [-0.42, 0, 0]], ['back', Math.PI, [0, 0, 0.44]], ['front', 0, [0, 0, -0.58]], ['heap', Math.PI / 2, [0.3, 0, 0.22]]]) {
    const body = createBody(rig, { name: 'idle' }), f = createFigure(body, {}); f.play('idle', { over: 0 }); let last = null; const go = (s) => { for (let i = 0; i < s * fps; i++) { f.step(1 / fps); f.advance(1 / fps); body.pose(true); const now = ['head', 'pelvis', 'hand_l', 'hand_r', 'foot_l', 'foot_r'].map((n) => f.ofBone(n).clone()); if (last) now.forEach((v, j) => assert.ok(v.distanceTo(last[j]) < 7.5 / fps + 0.01, `${kind} ${fps}: a jump of ${v.distanceTo(last[j]).toFixed(3)} m, ${f.down.phase} ${f.down.t?.toFixed(2)}`)); last = now; for (const [j, n] of ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'].entries()) void n, void j; for (const v of now) assert.ok(v.y > 0.015, `${kind}: nothing goes into the deck (${v.y.toFixed(3)})`); for (const s2 of ['l', 'r']) { const k = legs(body, s2); assert.ok(k.knee > -6 && k.knee < 158, `${kind}: a knee bends ${k.knee}`); } } };
    go(0.4); f.down.fall(at, a, { kind, g: kind === 'side' || kind === 'heap' ? Math.sign(Math.sin(a)) : 1 }); go(2.2); assert.ok(f.ofBone('head').y < (kind === 'heap' ? 0.75 : 0.3), 'down'); f.down.wake(); go(5); assert.ok(f.ofBone('head').y > 0.6, 'sits'); const [x, z, h] = f.down.stands(); Object.assign(f, { x, z, h }); f.plant(); f.down.rise(); go(5); assert.ok(!f.down.on && f.ofBone('head').y > 1.4, 'stands');
  }
});
