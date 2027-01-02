// Makes a model file small to fetch without changing what the game gets from it: after loading, every number has the same kind, and its place in memory, as in the file it was made from.
//   node tools/models/pack.mjs <in.glb | in.pack> <out>   one file
//   node tools/models/pack.mjs all                        the files of originals.json again, from their originals
//   node tools/models/pack.mjs originals <folder>         those originals, as they were
// Shapes are squeezed with meshopt. Numbers that were whole stay exactly as they were, pictures are copied byte for byte. Only numbers with a fraction are rounded, to the STEPS below.
// Triangles and corners are put in an order that squeezes well, and that a graphics card likes; not where something can be seen through, because there the order shows.
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync, gunzipSync } from 'node:zlib'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto';

const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
// The steps numbers are rounded to, as powers of two. Places: a 65,536th of the largest mesh, never coarser than a quarter of a millimetre, and one grid for the whole file, so that parts that touch still do
const STEPS = { NORMAL: -12, TEXCOORD: -15, COLOR: -14, other: -14 }, PLACE = { most: -12, parts: 16 };
const stepOf = (name, place) => (/^(POSITION|_REST)$/.test(name) ? place : STEPS[name.split('_')[0]] ?? STEPS.other);

export function readGlb(file) { const b = file[0] === 0x1f && file[1] === 0x8b ? gunzipSync(file) : file, n = b.readUInt32LE(12); return { J: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) }; }
export function values(J, bin, i) { // the numbers of one accessor, closely packed
  const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = KIND[a.componentType], size = PARTS[a.type], one = size * T.BYTES_PER_ELEMENT, stride = v.byteStride ?? one, out = new T(a.count * size), to = new Uint8Array(out.buffer), from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (a.sparse || v.extensions) throw new Error('this file is packed already'); for (let k = 0; k < a.count; k++) to.set(bin.subarray(from + k * stride, from + k * stride + one), k * one); return out;
}
export function packGlb(file, E, { steps = {} } = {}) {
  const { J, bin } = readGlb(file), prims = J.meshes.flatMap((m) => m.primitives), parts = [], views = [], accessors = []; let at = 0, plain = 0;
  const put = (bytes) => { const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } parts.push(Buffer.from(bytes)); const from = at; at += bytes.length; return from; };
  const squeeze = (bytes, count, stride, mode, view, filter) => { const enc = E.encodeGltfBuffer(bytes, count, stride, mode, 0), from = put(enc); views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...view, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: from, byteLength: enc.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); plain += (count * stride + 3) & ~3; return views.length - 1; };
  const widest = Math.max(...prims.map((p) => J.accessors[p.attributes.POSITION]).map((a) => Math.max(...a.max.map((v, i) => v - a.min[i])))), place = steps.place ?? Math.min(PLACE.most, Math.floor(Math.log2(widest)) - PLACE.parts);
  const sets = new Map(); for (const p of prims) { const key = JSON.stringify(Object.entries(p.attributes).sort()); (sets.get(key) ?? sets.set(key, []).get(key)).push(p); } const owners = new Map(); for (const [key, [p]] of sets) for (const i of Object.values(p.attributes)) { if (owners.has(i) && owners.get(i) !== key) throw new Error('corners shared in part'); owners.set(i, key); }
  for (const list of sets.values()) {
    const first = list[0], count = J.accessors[first.attributes.POSITION].count, lists = new Map(); let remap = null, left = count;
    for (const p of list) { if (p.indices === undefined || (p.mode ?? 4) !== 4) throw new Error('triangles with an index only'); lists.set(p.indices, Uint32Array.from(values(J, bin, p.indices))); }
    const clear = list.some((p) => (J.materials?.[p.material]?.alphaMode ?? 'OPAQUE') === 'BLEND');
    if (!clear && lists.size === 1) { const I = [...lists.values()][0]; [remap, left] = E.reorderMesh(I, true, true); }
    const moved = new Map();
    for (const [name, i] of Object.entries(first.attributes)) {
      const a = J.accessors[i], old = values(J, bin, i), n = PARTS[a.type], stride = (n * old.BYTES_PER_ELEMENT + 3) & ~3, raw = new Uint8Array(left * stride), float = a.componentType === 5126, T = float ? Int32Array : KIND[a.componentType], out = new T(raw.buffer), wide = stride / old.BYTES_PER_ELEMENT, step = stepOf(name, place), { bufferView, byteOffset, ...rest } = a, lo = Array(n).fill(Infinity), hi = Array(n).fill(-Infinity);
      for (let k = 0; k < count; k++) { const to = remap ? remap[k] : k; if (to === 0xffffffff) continue; for (let c = 0; c < n; c++) { let v = old[k * n + c]; if (float) { const m = Math.round(v / 2 ** step); if (Math.abs(m) >= 2 ** 23) throw new Error(`${name}: ${v} is too large for its step`); out[to * wide + c] = ((step & 255) << 24) | (m & 0xffffff); v = m * 2 ** step; } else out[to * wide + c] = v; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); } }
      const stridden = J.bufferViews[bufferView].byteStride !== undefined || stride !== n * old.BYTES_PER_ELEMENT, now = { ...rest, bufferView: squeeze(raw, left, stride, 'ATTRIBUTES', { ...(stridden ? { byteStride: stride } : {}), target: 34962 }, float && 'EXPONENTIAL'), count: left }; if (a.min) { now.min = lo; now.max = hi; } accessors.push(now); moved.set(i, accessors.length - 1);
    }
    for (const [i, I] of lists) { const a = J.accessors[i], T = KIND[a.componentType], { bufferView, byteOffset, ...rest } = a; accessors.push({ ...rest, bufferView: squeeze(new Uint8Array(T.from(I).buffer), I.length, T.BYTES_PER_ELEMENT, clear ? 'INDICES' : 'TRIANGLES', { target: 34963 }) }); moved.set(i, accessors.length - 1); }
    for (const p of list) { p.attributes = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, moved.get(i)])); p.indices = moved.get(p.indices); }
  }
  for (const im of J.images ?? []) { const v = J.bufferViews[im.bufferView], raw = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); views.push({ buffer: 0, byteOffset: put(raw), byteLength: raw.length }); im.bufferView = views.length - 1; }
  if (J.animations || J.skins) throw new Error('movements and bones are not handled here'); put(new Uint8Array(0));
  const all = Buffer.concat(parts), need = (k, ...x) => { J[k] = [...new Set([...(J[k] ?? []), ...x])]; }; need('extensionsUsed', 'EXT_meshopt_compression'); need('extensionsRequired', 'EXT_meshopt_compression');
  Object.assign(J, { accessors, bufferViews: views, buffers: [{ byteLength: all.length }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }] });
  const text = Buffer.from(JSON.stringify(J)), j = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), body = Buffer.concat([all, Buffer.alloc(-all.length & 3)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + body.length, 8); head.writeUInt32LE(j.length, 12); head.writeUInt32LE(0x4e4f534a, 16); mid.writeUInt32LE(body.length, 0); mid.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, j, mid, body]);
}
export async function encoder() { const from = process.env.MESHOPT; if (!from) throw new Error('MESHOPT: the folder of the npm package meshoptimizer (README.md)'); const { MeshoptEncoder: E } = await import(pathToFileURL(path.join(from, 'meshopt_encoder.js'))); await E.ready; return E; }

// The files as they were before, out of the history of the repository. Every one is checked against its fingerprint
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), { commit, files } = JSON.parse(fs.readFileSync(new URL('originals.json', import.meta.url), 'utf8'));
export function original(name) { const b = execFileSync('git', ['show', `${commit}:src/assets/${name}`], { cwd: ROOT, maxBuffer: 1e9 }); if (createHash('sha256').update(b).digest('hex') !== files[name]) throw new Error(`${name}: not the original`); return b; }
export const names = Object.keys(files);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [what, to] = process.argv.slice(2), mb = (n) => (n / 1e6).toFixed(2), write = (was, out, E) => { const glb = packGlb(was, E), b = out.endsWith('.pack') ? gzipSync(glb, { level: 9 }) : glb; fs.writeFileSync(out, b); console.log(`${path.basename(out)}: ${mb(was.length)} -> ${mb(b.length)} MB`); };
  if (what === 'originals') { fs.mkdirSync(to, { recursive: true }); for (const n of names) fs.writeFileSync(path.join(to, n), original(n)); }
  else if (what === 'all') { const E = await encoder(); for (const n of names) write(original(n), path.join(ROOT, 'src/assets', n), E); }
  else write(fs.readFileSync(what), to, await encoder());
}
