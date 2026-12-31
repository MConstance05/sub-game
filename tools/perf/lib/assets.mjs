// What the files of the game hold and weigh, read from the files themselves: models, pictures, and the built game as it is sent to a player. No browser needed.
// Sizes on the card are worked out as this game uses its files: pictures unpacked to four bytes a pixel, with mipmaps (a third more), unless they are packed for the card.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const hash = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 12);

// Width, height and kind of a picture, from its first bytes
export function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { kind: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const k = b.toString('latin1', 12, 16); if (k === 'VP8X') return { kind: 'webp', w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (k === 'VP8L') { const n = b.readUInt32LE(21); return { kind: 'webp', w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }; } return { kind: 'webp', w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  }
  if (b.length > 48 && b.toString('latin1', 1, 7) === 'KTX 20') return { kind: 'ktx2', w: b.readUInt32LE(20), h: b.readUInt32LE(24), packed: true };
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { kind: 'jpeg', w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
const onCard = (p) => (p ? Math.round(p.w * p.h * (p.packed ? 1 : 4) * (4 / 3)) : 0);

export function readGlb(b) {
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a .glb file'); const n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n).toString()), bin = 28 + n, view = (i) => { const v = J.bufferViews[i]; return b.subarray(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + v.byteLength); };
  const bytes = (i) => { const a = J.accessors[i]; return a.count * SIZE[a.componentType] * PARTS[a.type]; }, used = new Set(), parts = []; let triangles = 0, vertices = 0, shapes = 0, prims = 0;
  // How often each mesh is placed: a shape used twice is stored once and drawn twice
  const times = new Map(); for (const o of J.nodes ?? []) if (o.mesh !== undefined) times.set(o.mesh, (times.get(o.mesh) ?? 0) + (o.extensions?.EXT_mesh_gpu_instancing ? J.accessors[Object.values(o.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1)); let placed = 0;
  for (const [i, m] of (J.meshes ?? []).entries()) { let t = 0, by = 0; for (const p of m.primitives) { prims++; t += (p.indices !== undefined ? J.accessors[p.indices].count : J.accessors[p.attributes.POSITION].count) / 3; for (const a of [...Object.values(p.attributes), p.indices, ...(p.targets ?? []).flatMap((q) => Object.values(q))]) if (a !== undefined && !used.has(a)) { used.add(a); by += bytes(a); if (a === p.attributes.POSITION) vertices += J.accessors[a].count; } } triangles += t; placed += t * (times.get(i) ?? 0); shapes += by; parts.push({ name: m.name ?? `mesh ${i}`, triangles: Math.round(t), bytes: by, times: times.get(i) ?? 0 }); }
  const pictures = (J.images ?? []).map((im) => { const d = im.bufferView !== undefined ? view(im.bufferView) : Buffer.alloc(0), p = pictureSize(d); return { name: im.name ?? '', bytes: d.length, hash: hash(d), ...(p ?? { w: 0, h: 0, kind: im.mimeType ?? '?' }), card: onCard(p) }; });
  const clips = new Set(); for (const a of J.animations ?? []) for (const s of a.samplers) { clips.add(s.input); clips.add(s.output); }
  return { triangles: Math.round(triangles), placed: Math.round(placed), vertices, meshes: J.meshes?.length ?? 0, parts: parts.sort((a, b) => b.triangles - a.triangles).slice(0, 10), draws: prims, materials: J.materials?.length ?? 0, pictures, bones: (J.skins ?? []).reduce((q, s) => Math.max(q, s.joints.length), 0), clips: J.animations?.length ?? 0, clipBytes: [...clips].reduce((q, i) => q + bytes(i), 0), shapeBytes: shapes, packed: (J.extensionsUsed ?? []).filter((e) => /meshopt|draco|quantiz|basisu/i.test(e)) };
}

export function auditAssets(root) {
  const dir = path.join(root, 'src/assets'), files = [], seen = new Map(), twice = [];
  for (const f of fs.readdirSync(dir, { recursive: true }).map(String).sort()) {
    const full = path.join(dir, f); if (!fs.statSync(full).isFile() || f.endsWith('.md')) continue; const b = fs.readFileSync(full), name = f.replaceAll('\\', '/'), h = hash(b), a = { file: name, bytes: b.length, gzip: zlib.gzipSync(b, { level: 6 }).length, hash: h, card: 0 };
    if (seen.has(h)) twice.push({ a: seen.get(h), b: name, bytes: b.length }); seen.set(h, name);
    if (name.endsWith('.glb')) { Object.assign(a, readGlb(b)); a.card = a.shapeBytes + a.pictures.reduce((n, p) => n + p.card, 0); for (const p of a.pictures) { const who = `${name}: ${p.name || 'picture'}`; if (p.bytes > 2000 && seen.has(p.hash)) twice.push({ a: seen.get(p.hash), b: who, bytes: p.bytes }); seen.set(p.hash, who); } }
    else { const p = pictureSize(b); if (p) { a.pictures = [{ name, bytes: b.length, hash: h, ...p, card: onCard(p) }]; a.card = onCard(p); } } files.push(a);
  }
  return { files, twice };
}

// The built game. sent: as it goes over the wire (text packed; models and pictures as they are, which is what GitHub Pages does with them)
export function auditBuild(dist) {
  const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { walk(p); continue; } const b = fs.readFileSync(p), name = path.relative(dist, p).replaceAll('\\', '/'), text = /\.(js|css|html|json|svg)$/.test(name); if (/^perf-/.test(name)) continue; files.push({ file: name, plain: name.replace(/-[\w-]{8}(?=\.\w+$)/, ''), bytes: b.length, sent: text ? zlib.gzipSync(b, { level: 9 }).length : b.length, kind: /\.js$/.test(name) ? 'code' : /\.(glb|pack|bin)$/.test(name) ? 'models' : /\.(webp|png|jpg|ktx2|avif)$/.test(name) ? 'pictures' : /\.woff2?$/.test(name) ? 'fonts' : 'other' }); } })(dist);
  // What a player fetches before the menu: all of it but the speed test, the older kind of font, which today's browsers leave alone, and what is only fetched once it is needed: the finest shape of the crews, when somebody
  // comes within 3 metres of the camera (loadCrewmanClose in src/view/crewman.js)
  const toFetch = files.filter((f) => !/^assets\/(bench|inspect)-/.test(f.file) && !f.file.endsWith('.woff')), late = toFetch.filter((f) => /^assets\/crewman-near-/.test(f.file)), first = toFetch.filter((f) => !late.includes(f)); const add = (l, k) => l.reduce((n, f) => n + f[k], 0), by = {}; for (const f of first) { const q = (by[f.kind] ??= { bytes: 0, sent: 0, files: 0 }); q.bytes += f.bytes; q.sent += f.sent; q.files++; }
  return { files, first: { bytes: add(first, 'bytes'), sent: add(first, 'sent'), files: first.length }, later: { sent: add(late, 'sent') }, by };
}
