// held.mjs: what the crews hold in their hands (crank, roller, broom, chocks, bag, line, binoculars, light wands), and how it moves. -> src/assets/people/held.bin, held-color.webp, held-folds.webp
// The things were made for the first crews of the game, together with them. Nothing else of those is used any more, so this takes the things out of their files, which only git still has,
// and lays their parts of the picture together in a small one. Run it again only if a thing changes: node tools/people/held.mjs (needs ffmpeg and git)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { MeshoptDecoder as M } from '../../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { moves, STRIDE, BONES, PROP } from './firstmoves.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../..'), OUT = path.join(ROOT, 'src/assets/people'), FROM = '9a876df', W = 1024, H = 1024, SHEET = 2048, EDGE = 4;
const { MeshoptEncoder: E } = await import(pathToFileURL(path.join(process.env.MESHOPT ?? path.join(HERE, '../../../../carrier/tools-node/node_modules/meshoptimizer'), 'meshopt_encoder.js'))); await E.ready; await M.ready;
const old = (f) => execFileSync('git', ['show', `${FROM}:src/assets/${f}`], { cwd: ROOT, maxBuffer: 1e9 }), first = 12, collar = 19; // the pieces from number 12 on are held, but for the collar

// ---- the shapes: the finest of the three, only what is held
const file = new Uint8Array(old('crew.bin')).buffer, n = new DataView(file).getUint32(0, true), l = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))).lods[0], v = new Uint8Array(l.n * 28), x = new Uint8Array(l.i * 4);
M.decodeGltfBuffer(v, l.n, 28, new Uint8Array(file, 4 + n + l.v[0], l.v[1]), 'ATTRIBUTES'); M.decodeGltfBuffer(x, l.i, 4, new Uint8Array(file, 4 + n + l.x[0], l.x[1]), 'TRIANGLES');
const I = new Uint32Array(x.buffer), d = new DataView(v.buffer), tris = []; for (let i = 0; i < I.length; i += 3) { const p = v[I[i] * 28 + 24]; if (p >= first && p !== collar) tris.push(I[i], I[i + 1], I[i + 2]); }

// ---- the picture: each patch that hangs together moves as a whole, by even numbers of points, so that the half as large picture of the slopes fits as well
const boss = Array.from({ length: l.n }, (_, i) => i), top = (i) => (boss[i] === i ? i : (boss[i] = top(boss[i]))); for (let i = 0; i < tris.length; i += 3) { boss[top(tris[i])] = top(tris[i + 1]); boss[top(tris[i + 1])] = top(tris[i + 2]); }
const uv = (i) => [(d.getUint16(i * 28 + 12, true) / 65535) * SHEET, (1 - d.getUint16(i * 28 + 14, true) / 65535) * SHEET], patches = new Map();
for (const i of tris) { const k = top(i), [a, b] = uv(i), q = patches.get(k) ?? patches.set(k, { x0: 1e9, y0: 1e9, x1: 0, y1: 0 }).get(k); q.x0 = Math.min(q.x0, a); q.y0 = Math.min(q.y0, b); q.x1 = Math.max(q.x1, a); q.y1 = Math.max(q.y1, b); }
const down = (a) => Math.floor(a / 2) * 2, up = (a) => Math.ceil(a / 2) * 2, all = [...patches.values()]; for (const q of all) { q.x = down(q.x0) - EDGE; q.y = down(q.y0) - EDGE; q.w = up(q.x1) + EDGE - q.x; q.h = up(q.y1) + EDGE - q.y; }
all.sort((a, b) => b.h - a.h || b.w - a.w); const shelves = []; let high = 0; for (const q of all) { let s = shelves.find((k) => k.h >= q.h && k.x + q.w <= W); if (!s) shelves.push((s = { y: high, h: q.h, x: 0 })), (high += q.h); q.tx = s.x; q.ty = s.y; s.x += q.w; } if (high > H) throw new Error(`The things need ${high} lines of picture, there are ${H}`);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'held-')), sheet = (name, k, quality) => { // k: how much smaller than the colours
  const S = SHEET / k, w = W / k, h = H / k, to = Buffer.alloc(w * h * 3, 128); fs.writeFileSync(path.join(work, 'a.webp'), old(`${name}.webp`)); const from = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(work, 'a.webp'), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }), hold = (a) => Math.min(S - 1, Math.max(0, a));
  for (const q of all) for (let b = 0; b < q.h / k; b++) for (let a = 0; a < q.w / k; a++) from.copy(to, ((q.ty / k + b) * w + q.tx / k + a) * 3, (hold(q.y / k + b) * S + hold(q.x / k + a)) * 3, (hold(q.y / k + b) * S + hold(q.x / k + a)) * 3 + 3);
  return [to, w, h, quality]; };
for (const [name, out, k, quality] of [['crew-color', 'held-color', 1, 92], ['crew-folds', 'held-folds', 2, 94]]) { const [px, w, h] = sheet(name, k); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', path.join(OUT, `${out}.webp`)], { input: px }); }
fs.rmSync(work, { recursive: true });

// ---- one file: the points as the first crews had them, with fewer bones (the thing itself, the hands, the head), and where the thing is in each movement: place and turn, so many rows a round
const bone = { [BONES.indexOf('prop')]: 0, [BONES.indexOf('hand_r')]: 1, [BONES.indexOf('hand_l')]: 2, [BONES.indexOf('head')]: 3 }, names = [...new Set(tris)], number = new Map(names.map((i, k) => [i, k])), V = new Uint8Array(names.length * 28), D = new DataView(V.buffer);
for (const [i, k] of number) { V.set(v.subarray(i * 28, i * 28 + 28), k * 28); const q = patches.get(top(i)), [a, b] = uv(i); D.setUint16(k * 28 + 12, Math.round(((a - q.x + q.tx) / W) * 65535), true); D.setUint16(k * 28 + 14, Math.round((1 - (b - q.y + q.ty) / H) * 65535), true); for (let j = 0; j < 4; j++) if (V[k * 28 + 20 + j]) { const to = bone[V[k * 28 + 16 + j]]; if (to === undefined) throw new Error(`Bone ${V[k * 28 + 16 + j]}`); V[k * 28 + 16 + j] = to; } else V[k * 28 + 16 + j] = 0; }
const T = new Uint32Array(tris.map((i) => number.get(i))), ev = Buffer.from(E.encodeGltfBuffer(V, names.length, 28, 'ATTRIBUTES')), ei = Buffer.from(E.encodeGltfBuffer(new Uint8Array(T.buffer), T.length, 4, 'TRIANGLES')), rows = [], acts = {}, N = BONES.length;
for (const act of Object.keys(PROP).filter((a) => a !== 'binos')) { const { n: many, d: r } = moves()[act]; acts[act] = [rows.length / 7, many]; for (let i = 0; i < many; i++) { const o = i * STRIDE; rows.push(r[o + N * 4 + 3], r[o + N * 4 + 4], r[o + N * 4 + 5], ...r.subarray(o + (N - 1) * 4, o + N * 4)); } }
const er = Buffer.from(new Float32Array(rows).buffer); let head = JSON.stringify({ n: names.length, i: T.length, v: ev.length, x: ei.length, acts }); while ((Buffer.byteLength(head) + 4 + ev.length + ei.length) % 4) head += ' '; const size = Buffer.alloc(4); size.writeUInt32LE(Buffer.byteLength(head));
fs.writeFileSync(path.join(OUT, 'held.bin'), Buffer.concat([size, Buffer.from(head), ev, ei, er])); console.log(`${T.length / 3} triangles, ${names.length} points, ${all.length} patches in ${high} of ${H} lines, ${rows.length / 7} places; ${['held.bin', 'held-color.webp', 'held-folds.webp'].map((f) => `${f} ${fs.statSync(path.join(OUT, f)).size}`).join(', ')}`);
