// Is a packed file the same model as its original? Both are opened the way the game opens them. Every triangle has to be there once, with the same corners, colours, and place in the picture,
// each number no further off than half a step of pack.mjs; the numbers have to be of the same kind, and parts, paints and pictures the same.   node tools/models/same.mjs
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from '../../node_modules/three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from '../../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { original, names, readGlb } from './pack.mjs';

const hash = (b) => createHash('sha256').update(b).digest('hex'), plain = (b) => (b[0] === 0x1f ? gunzipSync(b) : b);
function bare(file) { // without pictures it opens in Node
  const b = plain(file), { J, bin } = readGlb(b), pics = (J.images ?? []).map((i) => { const v = J.bufferViews[i.bufferView]; return hash(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); }), rest = JSON.stringify({ nodes: J.nodes, scenes: J.scenes, materials: J.materials, textures: J.textures, samplers: J.samplers, meshes: J.meshes.map((m) => [m.name, m.primitives.map((p) => [p.material, Object.keys(p.attributes)])]) });
  for (const k of ['images', 'textures', 'materials']) delete J[k]; for (const m of J.meshes) for (const p of m.primitives) delete p.material;
  const j = Buffer.from(JSON.stringify(J)), text = Buffer.concat([j, Buffer.alloc(-j.length & 3, 32)]), head = Buffer.from(b.subarray(0, 20)), n = b.readUInt32LE(12), out = Buffer.concat([head, text, b.subarray(20 + n)]); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(text.length, 12); return { pics, rest, data: out.buffer.slice(out.byteOffset, out.byteOffset + out.length) };
}
const open = async (f) => { const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(f.data, ''), l = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) l.push(o); }); return l; };
const kind = (a) => [a.isInterleavedBufferAttribute ? `in ${a.data.stride}` : 'own', (a.data ?? a).array.constructor.name, a.itemSize, a.normalized].join();
const raw = (a, i, c) => (a.data ? a.data.array[i * a.data.stride + a.offset + c] : a.array[i * a.itemSize + c]);
let bad = 0; const say = (...x) => { bad++; console.log('NOT THE SAME:', ...x); };
for (const n of names) {
  const was = bare(original(n)), now = bare(fs.readFileSync(new URL(`../../src/assets/${n}`, import.meta.url))), a = await open(was), b = await open(now), most = {}; let triangles = 0;
  if (was.rest !== now.rest) say(n, 'parts or paints'); if (was.pics.join() !== now.pics.join()) say(n, 'pictures'); if (a.length !== b.length) say(n, 'number of meshes');
  const steps = {}; for (const o of b) for (const [k, t] of Object.entries(o.geometry.attributes)) if ((t.data ?? t).array instanceof Float32Array) { let e = steps[k] ?? 0; for (let i = 0; i < t.count; i++) for (let c = 0; c < t.itemSize; c++) { const v = raw(t, i, c); while (v * 2 ** e !== Math.round(v * 2 ** e)) e++; } steps[k] = e; } // the step, from the numbers themselves
  a.forEach((o, m) => {
    const p = b[m], A = o.geometry, B = p.geometry, keys = Object.keys(A.attributes), who = `${n}, ${o.name}`; if (o.name !== p.name || keys.join() !== Object.keys(B.attributes).join() || A.index.count !== B.index.count || o.matrixWorld.elements.join() !== p.matrixWorld.elements.join()) return say(who);
    for (const k of keys) if (kind(A.attributes[k]) !== kind(B.attributes[k])) say(who, k, kind(A.attributes[k]), kind(B.attributes[k])); if (A.index.array.constructor !== B.index.array.constructor) say(who, 'index');
    const corners = (g) => Array.from({ length: g.attributes.position.count }, (_, i) => keys.map((k) => { const t = g.attributes[k], s = 2 ** (steps[k] ?? 0); return Array.from({ length: t.itemSize }, (_, c) => { const v = raw(t, i, c), r = Math.round(v * s); if (g === A) most[k] = Math.max(most[k] ?? 0, Math.abs(r / s - v)); return r + 0; }).join(); }).join('|'));
    const list = (g) => { const C = corners(g), I = g.index, l = []; for (let i = 0; i < I.count; i += 3) { const t = [0, 1, 2].map((e) => C[I.getX(i + e)]); l.push([0, 1, 2].map((f) => [t[f], t[(f + 1) % 3], t[(f + 2) % 3]].join(' ')).sort()[0]); } return l.sort(); }, x = list(A), y = list(B); triangles += x.length;
    let off = 0; x.forEach((v, i) => { if (v !== y[i]) off++; }); if (off) say(who, `${off} of ${x.length} triangles`);
  });
  console.log(n, `${triangles} triangles, furthest off:`, Object.entries(most).filter(([, v]) => v).map(([k, v]) => `${k} ${v.toPrecision(2)}`).join(', '));
}
console.log(bad ? `${bad} faults` : 'All the same'); process.exit(bad ? 1 : 0);
