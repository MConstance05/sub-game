// What makes the one modelled man into different people (docs/character-diversity.md): faces and bodies as ways that every point of the shared shape goes, read by the graphics card while it draws.
// They are made by tools/people/shapes.py and lie in crewshapes.bin. A body is told for every point. A face is told for some thousand places of the head (nodes), and every point follows three of
// them; so the faces of one person are mixed here, once, however many they are, and only the sum goes to the graphics card. Nothing is loaded before loadShapes() is called, and whoever has no
// form is drawn exactly as he was modelled. Height, breadth of the shoulders and size of the head are lengths of bones (crewmotion.js)
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import file from '../assets/people/crewshapes.bin?url';

const WIDE = 2048, FACE = 199, BUILD = 200, EYE = 201, NODES = 4096, ROOM = 2; // where in a person's line of the crew's picture their form stands (crewman.js uses it up to 198, and from 202); nodes in a line; how much further than one shape a mixture may go
const picture = (data, h, w = WIDE) => { const t = new THREE.DataTexture(data, w, h, THREE.RGIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RG32UI'; t.needsUpdate = true; return t; };
const heads = (lines) => { const t = new THREE.DataTexture(new Uint32Array(NODES * 2 * lines), NODES / 2, lines, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RGBA32UI'; t.whole = true; t.onUpdate = () => { t.whole = false; }; t.needsUpdate = true; return t; }; // whole: nothing of it is on the graphics card yet
export const shapeBook = { value: picture(new Uint32Array(2), 1, 1) }, shapeReach = { value: 0 }, headBook = { value: heads(1) }; let kit = null, coming = null;
export const shapesReady = () => !!kit, shapeNames = (kind) => (kit ? kit.shapes.filter((s) => s.kind === kind).map((s) => s.name) : []), shapeBytes = () => (kit ? shapeBook.value.image.data.byteLength + headBook.value.image.data.byteLength : 0);
export function loadShapes() {
  return (coming ??= (async () => {
    const [raw] = await Promise.all([fetch(file).then((r) => r.arrayBuffer()), MeshoptDecoder.ready]), k = readShapes(raw, MeshoptDecoder); shapeBook.value.dispose(); shapeBook.value = picture(k.data, k.data.length / 2 / WIDE); shapeReach.value = k.reach / 2047; kit = k;
  })().catch((e) => { coming = null; throw e; }));
}
const field = (v, at, bits) => (v >>> at) & (2 ** bits - 1);
// In the picture: which nodes each point of a head follows, coarser levels first, then those of the finest; after them the bodies in the same order. The nodes themselves stay here as plain numbers
export function readShapes(raw, decoder) {
  const n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), F = J.far.faces + J.near.faces; let total = F; for (const s of J.shapes) if (s.kind === 'build') { s.start = total; total += J.far.builds + J.near.builds; }
  const data = new Uint32Array(Math.ceil(total / WIDE) * WIDE * 2); let places = null;
  for (const b of J.blocks) { const from = new Uint8Array(raw, 4 + n + b.at, b.size), into = (o, at) => decoder.decodeVertexBuffer(new Uint8Array(o.buffer, at * 8, b.count * 8), b.count, 8, from); if (b.what === 'follow') into(data, b.part === 'far' ? 0 : J.far.faces); else if (b.what === 'build') into(data, J.shapes[b.shape].start + (b.part === 'far' ? 0 : J.far.builds));
    else if (b.what === 'places') into((places = new Float32Array(b.count * 2)), 0); else { const u = new Uint32Array(b.count * 2), w = new Float32Array(b.count * 6); into(u, 0); for (let i = 0; i < b.count; i++) { const [p, q] = [u[i * 2], u[i * 2 + 1]]; [field(p, 0, 12), field(p, 12, 12), field(q, 0, 12)].forEach((v, c) => { w[i * 6 + c] = ((v - 2048) * J.reach) / 2047; }); [field(p, 24, 8), field(q, 12, 8), field(q, 20, 8)].forEach((v, c) => { w[i * 6 + 3 + c] = (v - 128) / 127; }); } J.shapes[b.shape].way = w; } }
  const geos = {}; for (const [k, [f, nf, b]] of Object.entries(J.far.geos)) geos[k] = [f, nf, b + 1]; for (const [k, [f, nf, b]] of Object.entries(J.near.geos)) geos[k] = [f + J.far.faces, nf, b + J.far.builds + 1];
  return { ...J, data: onlyMoved(J, data, geos, F), geos, places };
}
// Hair, eyes and lenses go with the face only, and no body moves them: their points need no place in the lists of the bodies (-1), which is 4 MB less on the graphics card
const STAYS = [(2048 | (2048 << 12) | (128 << 24)) >>> 0, (2048 | (128 << 12) | (128 << 20)) >>> 0];
function onlyMoved(J, data, geos, faces) {
  const builds = J.shapes.filter((s) => s.kind === 'build'), rows = [...Object.entries(J.far.geos), ...Object.entries(J.near.geos)].map(([k, [, , , n]]) => [k, geos[k][2] - 1, n]), still = ([, b, n]) => builds.every((s) => { for (let i = (s.start + b) * 2, end = i + n * 2; i < end; i += 2) if (data[i] !== STAYS[0] || data[i + 1] !== STAYS[1]) return false; return true; });
  const kept = []; let each = 0; for (const r of rows) if (still(r)) geos[r[0]][2] = -1; else { geos[r[0]][2] = each + 1; kept.push([r[1], each, r[2]]); each += r[2]; }
  const out = new Uint32Array(Math.ceil((faces + each * builds.length) / WIDE) * WIDE * 2); out.set(data.subarray(0, faces * 2)); let at = faces; for (const s of builds) { for (const [from, to, n] of kept) out.set(data.subarray((s.start + from) * 2, (s.start + from + n) * 2), (at + to) * 2); s.start = at; at += each; } return out;
}
// Where the points of one shape of one level stand in each list: first place in the heads, how many of its points a face moves, and first place in the bodies, counted from 1 (-1: no body moves it; 0 in all three: nothing there)
export const placeOf = (lod, name) => kit?.geos[`${lod} ${name}`] ?? [0, 0, 0];
// form: { face, mix: a second face mixed in, [name, share], full and aged: how much weight and how many years lie over it (0 to 1), uneven: how much more of all that on the right than on the left,
// woman: her body instead of his (0 or 1), build: -0.6 slim to 1 heavy, eye: colour of the iris, times the painted one }
const parts = (form) => [[form.face, 1 - (form.mix?.[1] ?? 0)], ...(form.mix ? [form.mix] : []), ['full', form.full ?? 0], ['aged', form.aged ?? 0]].map(([n, k]) => [kit.shapes.find((s) => s.name === n), k]).filter(([s, k]) => s && k);
const side = (x, uneven) => 1 + uneven * Math.max(-1, Math.min(1, x / 0.03));
let sum = null; function writeHead(form, slot) { // the way of every node for this person, into their line
  let t = headBook.value; if (slot >= t.image.height) { const more = heads(Math.max(slot + 1, Math.ceil(t.image.height * 1.5) + 15)); more.image.data.set(t.image.data); t.dispose(); headBook.value = t = more; }
  const N = kit.nodes, o = t.image.data, at = slot * NODES * 2; sum ??= new Float32Array(N * 6); sum.fill(0); for (const [s, k] of parts(form)) for (let i = 0; i < N * 6; i++) sum[i] += s.way[i] * k;
  const k = 2047 / kit.reach / ROOM, u = form.uneven ?? 0; for (let i = 0; i < N; i++) { const f = side(kit.places[i * 2], u), w = (c) => Math.max(0, Math.min(4095, Math.round(sum[i * 6 + c] * f * k) + 2048)), d = (c) => Math.max(0, Math.min(255, Math.round((sum[i * 6 + 3 + c] * f * 127) / ROOM) + 128)); o[at + i * 2] = w(0) | (w(1) << 12) | (d(0) << 24); o[at + i * 2 + 1] = w(2) | (d(1) << 12) | (d(2) << 20); }
  if (!t.whole) t.addUpdateRange(at, NODES * 2); t.needsUpdate = true;
}
// -> numbers for the person's line; slot: their number among all people, for the line of their head
export function writeForm(form, data, at, slot = 0) {
  const put = (i, a, b, c, d) => { data[at + i * 4] = a; data[at + i * 4 + 1] = b; data[at + i * 4 + 2] = c; data[at + i * 4 + 3] = d; }; if (!form || !kit) { put(FACE, -1, 0, 0, 0); put(BUILD, 0, 0, 0, 0); put(EYE, 1, 1, 1, 1); return; }
  const of = (name) => kit.shapes.find((s) => s.name === name)?.start ?? 0, any = parts(form).length > 0; if (any) writeHead(form, slot); put(FACE, any ? slot : -1, 0, 0, 0); put(BUILD, of('heavy'), form.build ?? 0, of('woman'), form.woman ?? 0); put(EYE, ...(form.eye ?? [1, 1, 1]), 1);
}
// How far the eyes sit from where they were modelled, for the bones they turn about: [left, right], each to the right, up, back
export function eyesOf(form) { const o = [[0, 0, 0], [0, 0, 0]]; if (form && kit) for (const [s, k] of parts(form)) s.eyes.forEach((e, i) => e.forEach((v, c) => { o[i][c] += v * k * side(i ? 0.03 : -0.03, form.uneven ?? 0); })); return o; }

// p and n: a point of the shared shape and its direction, before any bone turns them. Needs BEND_HEAD (crewbook.js) before it
export const SHAPE_HEAD = /* glsl */ `attribute vec3 iShape; uniform highp usampler2D uShape, uHeads; uniform float uReach;
  uvec2 crewShapeAt(int at) { return texelFetch(uShape, ivec2(at % ${WIDE}, at / ${WIDE}), 0).rg; }
  void crewGo(uvec2 t, float k, inout vec3 p, inout vec3 n) { p += (vec3(uvec3(t.x, t.x >> 12, t.y) & 4095u) - 2048.0) * uReach * k; n += (vec3(uvec3(t.x >> 24, t.y >> 12, t.y >> 20) & 255u) - 128.0) / 127.0 * k; }
  void crewShape(inout vec3 p, inout vec3 n) { if (iShape.z == 0.0) return; if (iShape.z > 0.5) { vec4 b = crewAt(${BUILD}.0); if (b.y != 0.0) crewGo(crewShapeAt(int(b.x + iShape.z - 0.5) + gl_VertexID), b.y, p, n); if (b.w != 0.0) crewGo(crewShapeAt(int(b.z + iShape.z - 0.5) + gl_VertexID), b.w, p, n); }
    if (gl_VertexID < int(iShape.y + 0.5)) { int line = int(floor(crewAt(${FACE}.0).x + 0.5)); if (line >= 0) { uvec2 t = crewShapeAt(int(iShape.x + 0.5) + gl_VertexID); ivec3 who = ivec3(uvec3(t.x, t.x >> 12, t.y) & 4095u); vec3 much = vec3(float((t.x >> 24) & 63u), float((t.y >> 12) & 63u), 0.0) / 63.0; much.z = 1.0 - much.x - much.y;
      for (int i = 0; i < 3; i++) if (much[i] > 0.0) { uvec4 h = texelFetch(uHeads, ivec2(who[i] >> 1, line), 0); crewGo((who[i] & 1) == 0 ? h.xy : h.zw, much[i] * ${ROOM}.0, p, n); } } } }\n`;
export const IRIS = `crewAt(${EYE}.0).rgb`;
