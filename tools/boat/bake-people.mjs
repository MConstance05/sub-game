// The approved people (pull request 130, src/view/crewman.js) as still figures for the grey hull and the walk through it: three heights in a few poses, only shapes
// and the kind of surface. Run again when the people change:  node tools/boat/bake-people.mjs <folder with the people>
// Out comes src/dev/boats/people.bin: a line of JSON, then triangles, kinds and places (millimetres, 16 bits), one block for each figure
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const from = path.resolve(process.argv[2] ?? '.'), get = (f) => import(pathToFileURL(path.join(from, f))), { rigFrom } = await get('src/view/crewrig.js'), { createBody } = await get('src/view/crewmotion.js');
const raw = fs.readFileSync(path.join(from, 'src/assets/people/crewman.glb')), gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), ''), { rig } = await rigFrom(gltf), names = gltf.parser.json.extras.parts;
const WEAR = ['face', 'hands', 'hair', 'overall', 'slacks', 'belt', 'boots'], KINDS = { skin: 0, eye: 1, hair: 2, work: 3, gear: 4 }, POSES = { stand: ['idle', 0, 0], walk: ['walk', 0.12, 0], sit: ['sit', 0.4, -0.5], talk: ['talk', 0.9, 0], reach: ['reach', 1.4, 0] };
const tris = [], kinds = [], points = []; gltf.scene.traverse((m) => {
// Under the hair the head is painted dark too
  if (!m.isMesh || !m.name.includes('lod2')) return; const { position: p, skinIndex: b, skinWeight: w, _part } = m.geometry.attributes, I = m.geometry.index, at = new Map();
  for (let i = 0; i < I.count; i += 3) { if (!WEAR.includes(names[_part.getX(I.getX(i))])) continue; for (let k = 0; k < 3; k++) { const e = I.getX(i + k), v = `${p.getX(e).toFixed(4)} ${p.getY(e).toFixed(4)} ${p.getZ(e).toFixed(4)}`; if (!at.has(v)) { at.set(v, points.length); points.push([[p.getX(e), p.getY(e), p.getZ(e)], [b.getX(e), b.getY(e), b.getZ(e), b.getW(e)], [w.getX(e), w.getY(e), w.getZ(e), w.getW(e)]]); const y = p.getY(e); kinds.push(m.material.name === 'skin' && y > 1.70 && (p.getZ(e) > -0.05 ? y > 1.70 : y > 1.755) ? 2 : KINDS[m.material.name] ?? 3); } tris.push(at.get(v)); } }
});
// Taller people have longer legs and arms and hardly a larger head: the same sums as personOf() in crewpeople.js
function person(height) { const far = (height - 1.79) / 0.07, legs = 1 + 0.012 * far, arms = 1 + 0.012 * far, trunk = 1 - 0.004 * far, head = 1 - 0.017 * far, now = 1.79 + 0.838 * (legs - 1) + 0.436 * (trunk - 1) + 0.15 * (head - 1); return { form: { legs, arms, trunk, head, shoulders: 1 }, size: height / now }; }
const figures = [], blocks = [], bones = new Float32Array(rig.N * 12);
for (const height of [1.66, 1.79, 1.92]) for (const [pose, [clip, at, lift]] of Object.entries(POSES)) {
  const { form, size } = person(height), body = createBody(rig, { name: clip, form, seed: 0.37 }); body.blink = 0; if (at) for (let t = 0; t < at; t += 1 / 60) body.step(1 / 60); body.pose(true).write(bones, 0); const out = new Int16Array(points.length * 3), lo = [9, 9, 9], hi = [-9, -9, -9];
  points.forEach(([p, b, w], i) => { const q = [0, 0, 0]; for (let k = 0; k < 4; k++) if (w[k]) for (let r = 0; r < 3; r++) { const o = b[k] * 12 + r * 4; q[r] += w[k] * (bones[o] * p[0] + bones[o + 1] * p[1] + bones[o + 2] * p[2] + bones[o + 3]); } q[1] += lift; for (let r = 0; r < 3; r++) { q[r] *= size; out[i * 3 + r] = Math.round(q[r] * 1000); lo[r] = Math.min(lo[r], q[r]); hi[r] = Math.max(hi[r], q[r]); } });
  const eye = ['eye_l', 'eye_r'].map((n) => body.P[rig.B[n] * 3 + 1]).reduce((a, b) => a + b) / 2; figures.push({ height, pose, eye: +((eye + lift) * size).toFixed(3), box: [...lo, ...hi].map((v) => +v.toFixed(3)) }); blocks.push(out);
}
const head = Buffer.from(JSON.stringify({ points: points.length, triangles: tris.length / 3, figures })), pad = (n, k) => Buffer.alloc((k - (n % k)) % k, 32), text = Buffer.concat([head, pad(head.length + 4, 4)]), size = Buffer.alloc(4); size.writeUInt32LE(text.length);
const file = Buffer.concat([size, text, Buffer.from(new Uint16Array(tris).buffer), pad(tris.length * 2, 4), Buffer.from(new Uint8Array(kinds)), pad(kinds.length, 4), ...blocks.map((b) => Buffer.from(b.buffer)).flatMap((b) => [b, pad(b.length, 4)])]);
fs.writeFileSync('src/dev/boats/people.bin', file); console.log(`${points.length} points, ${tris.length / 3} triangles, ${file.length} bytes`); for (const f of figures) console.log(f.height, f.pose, 'eyes', f.eye, 'box', f.box.join(' '));
