import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rigFrom } from '../src/view/crewrig.js';
import * as modules from 'node:module';
import { byPiece, stretch } from '../src/view/crewpieces.js';
import { personAt, SHARE, FACES, SURNAMES } from '../src/view/crewcast.js';
import { mannerOf, createBody, createActor, formedRig } from '../src/view/crewmotion.js';

const DIR = new URL('../src/assets/people/', import.meta.url), read = (n) => { const b = fs.readFileSync(new URL(n, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const open = (n) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(read(n), ''), far = await open('crewman.glb'), near = await open('crewman-near.glb'), { rig, hang } = await rigFrom(far);
const meshes = (g) => { const l = []; g.scene.traverse((m) => m.isMesh && l.push(m)); return l; }, bone = (b, n) => Array.from(b.P.slice(rig.B[n] * 3, rig.B[n] * 3 + 3));

test('the crewman file is whole: bones, places to hang things on, levels of detail, movements and size', () => {
  for (const n of ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'jaw', 'eye_l', 'lid_upper_r', 'upperarm_twist_l', 'lowerarm_twist_r', 'hand_l', 'thumb_03_r', 'pinky_03_l', 'thigh_r', 'calf_l', 'foot_r', 'ball_l']) assert.ok(rig.B[n] !== undefined, `no bone ${n}`);
  assert.equal(hang.length, 14); assert.ok(hang.every((h) => h.bone >= 0 && h.at.every(Number.isFinite)));
  for (const n of ['idle', 'look', 'walk', 'start', 'stop', 'turn_left', 'turn_right', 'thumbs_up', 'kneel', 'work', 'rise']) assert.ok(rig.clips[n], `no movement ${n}`);
  const count = {}; for (const m of [...meshes(far), ...meshes(near)]) { let o = m; while (!/lod\d/.test(o.name)) o = o.parent; const l = o.name.match(/lod(\d)/)[1]; count[l] = (count[l] ?? 0) + m.geometry.index.count / 3; }
  assert.ok(count[0] < 450000 && count[1] < 142000 && count[2] < 44500 && count[3] < 15500, JSON.stringify(count)); assert.ok(count[0] > count[1] && count[1] > count[2] && count[2] > count[3]);
  for (const m of [...meshes(far), ...meshes(near)]) { const { position: p, uv, skinIndex: b, skinWeight: w, _part } = m.geometry.attributes; assert.ok(p && uv && b && w && _part, m.name); for (let i = 0; i < p.count; i += 7) { assert.ok(b.getX(i) < rig.N && Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 0.02, `${m.name}: weights`); } }
  for (const g of ['skin', 'cloth', 'gear', 'work']) for (const k of ['color', 'normal', 'arm']) assert.ok(fs.existsSync(new URL(`${g}-${k}.webp`, DIR)), `${g}-${k}`);
  let size = 0; for (const f of fs.readdirSync(DIR)) if (f !== 'crewshapes.bin') size += fs.statSync(new URL(f, DIR)).size; assert.ok(size < 10.3e6, `${size} bytes`);
  const b = createBody(rig).pose(true); assert.ok(bone(b, 'head')[1] > 1.45 && bone(b, 'head')[1] < 1.75, 'not as tall as a person');
});

test('every movement is sound, joins up and keeps feet and hands out of the deck', () => {
  for (const name of Object.keys(rig.clips)) {
    const b = createBody(rig, { name, seed: 0.2 }), dt = 1 / 60; let was = null;
    for (let t = 0; t < Math.min(12, b.length * 1.2); t += dt) {
      b.step(dt).pose(true); assert.ok(b.P.every(Number.isFinite), name); if (was) { let far = 0; for (let i = 0; i < b.P.length; i++) far = Math.max(far, Math.abs(b.P[i] - was[i])); assert.ok(far < (name === 'run' ? 0.26 : 0.12), `${name} jumps ${far.toFixed(2)} m at ${t.toFixed(2)} s`); } was = Float64Array.from(b.P);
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

let hooked = false; const urls = () => { if (!hooked) modules.registerHooks({ resolve: (name, at, next) => (name.endsWith('?url') ? { url: 'data:text/javascript,export default ""', shortCircuit: true } : next(name, at)) }); hooked = true; }; // addresses of files, which only the build knows
test('of the crews before them nothing is left to fetch, and nothing of the developers is in the game', () => {
  const src = new URL('../src/', import.meta.url), all = fs.readdirSync(src, { recursive: true }).map(String); assert.deepEqual(all.filter((f) => /(^|[\\/])(crew(-color|-folds)?\.(bin|webp)|peoplefigure\.js|crewmoves\.js)$/.test(f)), []);
  for (const f of all) if (f.endsWith('.js') && !/^dev[\\/]/.test(f)) assert.ok(!/(from |import\()'[^']*\/(dev|tools)\//.test(fs.readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8').replace(/^.*import\.meta\.env\.DEV.*$/gm, '')), f); // a line that is only there for developers may
});

// ---- what they hold (crewheld.js)
test('every thing in hand has its shape, and moves as it did in the hands it was made for', async () => {
  if (!modules.registerHooks) return; urls(); const { readHeld, thingAt, PART, PROP, REST } = await import('../src/view/crewheld.js'), { moves, sample, matrices, STRIDE, BONES, JOINT, B } = await import('../tools/people/firstmoves.js');
  const kit = readHeld(read('held.bin'), MeshoptDecoder), [part] = kit.points.aPart, [bones] = kit.points.aBone, [uv] = kit.points.uv, seen = new Set(); for (const i of kit.index) seen.add(part[i * 3]); assert.deepEqual([...seen].sort((a, b) => a - b), Object.values(PART).sort((a, b) => a - b)); assert.ok(Math.max(...bones) <= 3); assert.ok(kit.index.length / 3 < 2000); assert.ok(uv.some((v) => v > 0));
  for (const n in REST) REST[n].forEach((v, i) => assert.ok(Math.abs(v - JOINT[B[n]][i]) < 1e-9, n));
  const a = new Float32Array(STRIDE), was = new Float32Array(BONES.length * 12), now = new Float32Array(12); for (const act of Object.keys(PROP)) { if (act === 'binos') continue; for (let t = 0; t < 1; t += 0.037) { sample(moves()[act], t, a); matrices({ a, look: [0, 0] }, was, 0); thingAt(kit, act, t, now, 0); for (let i = 0; i < 12; i++) assert.ok(Math.abs(now[i] - was[B.prop * 12 + i]) < 1e-4, `${act} at ${t}: ${now[i]}, not ${was[B.prop * 12 + i]}`); } }
});

// ---- different people (docs/character-diversity.md)
const TALL = { legs: 1.033, arms: 1.033, trunk: 0.989, shoulders: 1.035, head: 0.954 }, SMALL = { legs: 0.967, arms: 0.967, trunk: 1.011, shoulders: 0.979, head: 1.046 };
test('the shapes of other people fit the points of every level', async () => {
  const raw = read('crewshapes.bin'), n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))); assert.ok(raw.byteLength < 2.8e6, `${raw.byteLength} bytes`); assert.ok(J.reach > 0.01 && J.reach < 0.08, 'nobody is that much wider');
  const points = {}; for (const m of [...meshes(far), ...meshes(near)]) { let o = m; while (!/lod\d/.test(o.name)) o = o.parent; points[`${o.name.match(/lod(\d)/)[1]} ${m.material.name}`] = m.geometry.attributes.position.count; }
  let got = 0; for (const part of [J.near, J.far]) { let faces = 0, builds = 0; for (const [k, [f, nf, b, un]] of Object.entries(part.geos)) { assert.equal(un, points[k], k); assert.equal(f, faces, k); assert.equal(b, builds, k); assert.ok(nf <= un, k); faces += nf; builds += un; got++; } assert.equal(faces, part.faces); assert.equal(builds, part.builds); } assert.equal(got, Object.keys(points).length);
  assert.deepEqual(J.shapes.filter((s) => s.kind === 'face').map((s) => s.name).sort(), [...Object.keys(FACES).filter((f) => f !== 'first'), 'aged', 'full'].sort());
  if (!modules.registerHooks) return; urls(); const { readShapes } = await import('../src/view/crewshape.js'); // Node 22.15 or newer
  const K = readShapes(raw, MeshoptDecoder), F = J.far.faces + J.near.faces; for (let i = 0; i < F; i += 11) { const a = K.data[i * 2], b = K.data[i * 2 + 1]; for (const n of [a & 4095, (a >>> 12) & 4095, b & 4095]) assert.ok(n < J.nodes, 'follows a node that is not there'); } for (const s of K.shapes) if (s.kind === 'face') assert.ok(s.way.some((v) => Math.abs(v) > 1e-3), `${s.name}: an empty shape`);
  // What no body moves (hair, eyes, lenses) has no place in the lists, and everything else says what the file says
  let none = 0; for (const b of J.blocks) if (b.what === 'build') { const was = new Uint32Array(b.count * 2), part = J[b.part]; MeshoptDecoder.decodeVertexBuffer(new Uint8Array(was.buffer), b.count, 8, new Uint8Array(raw, 4 + n + b.at, b.size)); for (const [k, [, , from, many]] of Object.entries(part.geos)) { const to = K.geos[k][2]; if (to < 0) { none++; assert.ok(/hair|eye|lens/.test(k), k); } const at = to < 0 ? 0 : (K.shapes[b.shape].start + to - 1) * 2, still = [2048 | (2048 << 12) | (128 << 24), 2048 | (128 << 12) | (128 << 20)].map((v) => v >>> 0); let bad = 0; for (let i = 0; i < many * 2; i++) if (was[from * 2 + i] !== (to < 0 ? still[i % 2] : K.data[at + i])) bad++; assert.equal(bad, 0, `${b.what} ${k}`); } } assert.ok(none >= 16, `${none} without a place`); assert.ok(K.data.byteLength < 6.3e6, `${K.data.byteLength} bytes on the graphics card`);
});

test('tall and small people move as soundly as the modelled man', () => {
  for (const form of [TALL, SMALL]) for (const name of Object.keys(rig.clips)) { const b = createBody(rig, { name, seed: 0.2, form }), dt = 1 / 30;
    for (let t = 0; t < Math.min(8, b.length * 1.1); t += dt) { b.step(dt).pose(true); assert.ok(b.P.every(Number.isFinite), name); for (const s of ['l', 'r']) assert.ok(bone(b, 'foot_' + s)[1] > 0.09 && bone(b, 'ball_' + s)[1] > 0.034 && bone(b, 'calf_' + s)[1] > 0.05 && bone(b, 'hand_' + s)[1] > 0.18, `${name}: in the deck`); } }
  const top = (form) => bone(createBody(rig, { form }).pose(true), 'head')[1]; assert.ok(top(TALL) - top(SMALL) > 0.04); assert.ok(formedRig(rig).off.every((v, i) => Math.abs(v - rig.off[i]) < 1e-6), 'nobody in particular is not the modelled man');
  const p = createBody(rig, { name: 'walk', seed: 0.1, form: TALL }), held = { l: null, r: null }; let z = 0, x = 0, slid = 0, n = 0; for (let t = 0; t < 6; t += 1 / 60) { p.step(1 / 60); x += p.travel[0]; z += p.travel[1]; p.pose(true); for (const k of ['l', 'r']) { const b = bone(p, 'ball_' + k), at = [x + b[0], z + b[2]]; if (b[1] < 0.053) { if (held[k]) slid += Math.hypot(at[0] - held[k][0], at[1] - held[k][1]); held[k] = at; n++; } else held[k] = null; } } assert.ok(n > 200); assert.ok(slid / (n / 60) < 0.04, `slides ${((slid / n) * 6000).toFixed(1)} cm/s`);
});

test('the new people know every movement of every crew there is on a ship', async () => {
  const { CLIPS } = await import('../tools/people/firstmoves.js'), text = fs.readFileSync(new URL('../src/view/crewjobs.js', import.meta.url), 'utf8'), names = new Function(`return ${text.match(/const NAMES = (\{[^}]*\})/)[1]}`)();
  for (const act of Object.keys(CLIPS)) { const n = names[act] ?? act; assert.ok(rig.clips[n], `nobody can ${act}`); assert.ok(rig.clips[n].loop, `${n} ends`); }
});

test('there is a place for everybody on the largest fleet, for many more than that, and it is used again', async () => {
  const { places, crewBook, clear } = await import('../src/view/crewbook.js'), before = crewBook.value.image.height, p = places(3), taken = new Set(), ships = [38, 28, 38, 28, ...Array(9).fill(10), ...Array(4).fill(6)]; // two carriers with their hangars, nine destroyers, four cargo ships
  for (const n of ships) p.room(n); const height = crewBook.value.image.height; for (const n of ships) for (let i = 0; i < n; i++) { const r = p.take(); assert.ok(r >= before && r % 1 === 0 && !taken.has(r)); taken.add(r); }
  assert.equal(crewBook.value.image.height, height, 'the picture grew while they were walking about'); for (const a of taken) for (const k of [1, 2]) assert.ok(!taken.has(a + k), 'two of them share a line');
  const rows = new Map([...taken].map((r) => [{}, r])), stay = [...rows.keys()].slice(0, 5), kept = stay.map((k) => rows.get(k)); clear(rows, stay, p.give); assert.equal(rows.size, 5); assert.deepEqual(stay.map((k) => rows.get(k)), kept); const free = p.free; assert.equal(free, p.made - 5);
  for (const n of ships) p.room(-n); for (let round = 0; round < 50; round++) { for (const n of ships) p.room(n); const l = []; for (let i = 0; i < 200; i++) l.push(p.take()); l.forEach(p.give); for (const n of ships) p.room(-n); } assert.equal(crewBook.value.image.height, height, 'it grows from one match to the next');
  p.room(500); let n = 0; while (n < 5000 && p.take() >= 0) n++; assert.ok(n >= 500 && n < 5000, `${n}`); assert.ok(crewBook.value.image.height <= 2048, 'taller than every graphics card can do');
});

// ---- who is who (crewcast.js)
const crewOf = (match, ship, kind, n = 60) => Array.from({ length: n }, (_, i) => personAt(match, ship, kind, i));
test('everybody on every ship is the same person for every player, whoever asks first, and other people work on the next ship', () => {
  const a = crewOf(8123, 12, 'carrier'), late = Array.from({ length: 60 }, (_, i) => personAt(8123, 12, 'carrier', 59 - i)).reverse(); assert.deepEqual(a, late); assert.notDeepEqual(a, crewOf(8123, 13, 'carrier')); assert.notDeepEqual(a, crewOf(8124, 12, 'carrier'));
  const game = fs.readFileSync(new URL('../src/view/crewcast.js', import.meta.url), 'utf8'); assert.ok(!/Math\.random|Date|performance/.test(game));
});
test('as many women as there should be, neighbours who differ, and sizes and mixtures a person can have', () => {
  for (const kind of ['carrier', 'navy', 'cargo']) {
    let women = 0, all = 0, twins = 0; for (let ship = 0; ship < 40; ship++) { const l = crewOf(77, ship, kind, 60); l.forEach((p, i) => { all++; const w = !!FACES[p.face].woman; women += w; if (p.mix) { assert.equal(!!FACES[p.mix[0]].woman, w); assert.notEqual(p.mix[0], p.face); assert.ok(p.mix[1] <= 0.45); } assert.ok(p.height >= (w ? 1.55 : 1.65) && p.height <= (w ? 1.8 : 1.92)); assert.ok(p.build >= -0.6 && p.build <= (w ? 0.6 : 1) && p.age >= 0 && p.age <= 1); if (kind !== 'cargo') assert.ok(!['beard', 'stubble'].includes(p.beard)); if (w) assert.equal(p.beard, 'shaven'); for (const q of l.slice(Math.max(0, i - 3), i)) if (q.face === p.face && q.tone === p.tone && q.hair === p.hair) twins++; }); }
    assert.equal(women / all, 1 / SHARE[kind]); assert.equal(twins, 0, kind); }
});
test('nobody on a ship has the surname of another, and the next ship and the next match have other names', () => {
  assert.equal(SURNAMES.length, 127); assert.equal(new Set(SURNAMES).size, 127); for (const n of SURNAMES) assert.match(n, /^[A-Z]{3,10}$/);
  const of = (match, ship) => crewOf(match, ship, 'navy', 110).map((p) => SURNAMES[p.name]), a = of(8123, 4); assert.ok(a.every(Boolean)); assert.equal(new Set(a).size, 110); assert.deepEqual(a, of(8123, 4)); assert.notDeepEqual(a.slice(0, 10), of(8123, 5).slice(0, 10)); assert.notDeepEqual(a.slice(0, 10), of(8124, 4).slice(0, 10));
});
test('where a wheel or a seat waits, somebody of middling height works', () => { for (let i = 0; i < 200; i++) { const p = personAt(5, 3, 'navy', i, true); assert.ok(p.height >= 1.65 && p.height <= 1.86, p.height); } });
// The whole way from the rules to the stage, as a match takes it: a made-up snapshot once hid that the number never arrived
test('the number of the match reaches everybody, also with mines about and for whoever comes late, and goes out once', async () => {
  const { Game } = await import('../src/sim/game.js'), { Slimmer, Filler } = await import('../src/net/slim.js'), { Interpolator } = await import('../src/net/interp.js');
  const terrain = { heightAt: () => -400, lineBlocked: () => false }, match = () => new Game({ players: [{ id: 'a' }, { id: 'b' }], terrain });
  const far = () => { const s = new Slimmer(), f = new Filler(), i = new Interpolator(); let sent = 0; return { hear: (snap, at) => { const m = JSON.parse(JSON.stringify(s.pack(snap))); if ('who' in m) sent++; i.push(f.fill(m), at); return i.sample(at).who; }, sent: () => sent }; };
  const one = match(), two = match(), a = far(), b = far(), late = far(), watcher = far(); assert.notEqual(one.number, two.number);
  for (let t = 0; t < 20; t++) { one.tick(1 / 20); const mines = one.mines; if (t > 5) one.mines = [{ id: 900, owner: 'a', x: 0, y: -40, z: 0, known: new Map(), rough: new Map() }]; const at = t / 20;
    assert.equal(a.hear(one.snapshotFor('a'), at), one.number); assert.equal(b.hear(one.snapshotFor('b'), at), one.number); if (t > 12) { assert.equal(late.hear(one.snapshotFor('b'), at), one.number); assert.equal(watcher.hear(one.snapshotFor(null), at), one.number); } if (t < 19) one.mines = mines; }
  for (const p of [a, b, late]) assert.equal(p.sent(), 1); assert.equal(one.snapshotFor('a').mn.length, 1, 'the mines are still there');
  assert.notDeepEqual(crewOf(one.number, 12, 'carrier'), crewOf(two.number, 12, 'carrier'));
  const rules = fs.readFileSync(new URL('../src/sim/game.js', import.meta.url), 'utf8'); assert.equal(rules.match(/this\.number\b/g).length, 2);
});
test('whoever has a walk of their own still does not slide, and keeps the feet where they stand', () => {
  for (let i = 0; i < 24; i++) { const n = (i * 0.618) % 1, manner = mannerOf(n, { woman: i % 2, age: (i % 5) / 4 }), form = i % 3 ? TALL : SMALL, p = createBody(rig, { name: 'walk', seed: n, form, manner }), held = { l: null, r: null }; let z = 0, slid = 0, m = 0, went = 0;
    for (let t = 0; t < 5; t += 1 / 60) { p.step(1 / 60); z += p.travel[1]; went += p.travel[1]; p.pose(true); for (const k of ['l', 'r']) { const b = bone(p, 'ball_' + k), at = [b[0], z + b[2]]; if (b[1] < 0.053) { if (held[k]) slid += Math.hypot(at[0] - held[k][0], at[1] - held[k][1]); held[k] = at; m++; } else held[k] = null; } }
    assert.ok(m > 150); assert.ok(slid / (m / 60) < 0.055, `${i} slides ${((slid / m) * 6000).toFixed(1)} cm/s`); assert.ok(Math.abs(-went / 5 - p.v) < 0.03, `${-went / 5} ${p.v}`);
    const s = createBody(rig, { seed: n, form, manner }); let low = 9, far = 0, was = null; for (let t = 0; t < 4; t += 0.1) { s.step(0.1).pose(true); for (const k of ['l', 'r']) low = Math.min(low, bone(s, 'ball_' + k)[1]); const b = bone(s, 'ball_l'); if (was) far = Math.max(far, Math.hypot(b[0] - was[0], b[2] - was[2])); was = b; } assert.ok(low > 0.034 && far < 0.02, `${low} ${far}`); }
});

test('the pictures of the crew have sizes that can be packed on the graphics card', () => {
  const at = new URL('../src/assets/people/', import.meta.url), size = (b) => { const kind = b.toString('ascii', 12, 16); if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]; const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; };
  const all = fs.readdirSync(at).filter((n) => n.endsWith('.webp')); assert.ok(all.length > 10); for (const n of all) for (const v of size(fs.readFileSync(new URL(n, at)))) assert.ok(v >= 4 && (v & (v - 1)) === 0, `${n}: ${v} points is no power of two`);
});

test('the triangles stand piece by piece, and the stretch for a few people has everything they wear', () => {
  const names = far.parser.json.extras.parts, wears = [['face', 'hair_low', 'overall', 'names', 'slacks', 'belt', 'boots', 'hands'], ['face', 'hair_low', 'hair_part', 'overall', 'names', 'slacks', 'belt', 'boots', 'hands', 'rolled', 'arms', 'beard']];
  for (const m of [...meshes(far), ...meshes(near)]) {
    const from = m.geometry.index.array, part = m.geometry.attributes._part, piece = (i) => part.getX(i), to = byPiece(from, piece, names), count = (l, a = 0, b = l.length) => { const c = new Map(); for (let i = a; i < b; i += 3) c.set(piece(l[i]), (c.get(piece(l[i])) ?? 0) + 1); return c; };
    assert.equal(to.length, from.length); assert.deepEqual([...count(to)].sort(), [...count(from)].sort()); const spans = []; for (let i = 0; i < to.length; i += 3) { const p = piece(to[i]); if (spans.at(-1)?.[0] !== p) spans.push([p, i, i]); spans.at(-1)[2] = i + 3; } assert.equal(new Set(spans.map((s) => s[0])).size, spans.length, 'a piece is in two places');
    for (const w of wears) { const uses = new Uint8Array(names.length); for (const n of w) uses[names.indexOf(n)] = 1; const [a, n] = stretch(spans, uses), all = count(from), drawn = n ? count(to, a, a + n) : new Map(); for (const k of w) assert.equal(drawn.get(names.indexOf(k)) ?? 0, all.get(names.indexOf(k)) ?? 0, k); }
  }
});
