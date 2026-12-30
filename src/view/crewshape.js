// What makes the one modelled man into different people (docs/character-diversity.md): faces and builds as ways that every point of the shared shape goes, read by the graphics card while it draws.
// They are made by tools/people/shapes.py and lie in crewshapes.bin, eight bytes for each point: three times 12 bits of way, three times 8 bits of turn of its direction. Nothing is loaded before
// loadShapes() is called, and whoever has no form is drawn exactly as he was modelled. Height, breadth of the shoulders and size of the head are lengths of bones (crewmotion.js)
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import file from '../assets/people/crewshapes.bin?url';

const WIDE = 2048, FACE = 199, BUILD = 200, EYE = 201; // where in a person's line of the crew's picture their form stands (crewman.js uses it up to 198)
const picture = (data, h, w = WIDE) => { const t = new THREE.DataTexture(data, w, h, THREE.RGIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RG32UI'; t.needsUpdate = true; return t; };
export const shapeBook = { value: picture(new Uint32Array(2), 1, 1) }, shapeReach = { value: 0 }; let kit = null, coming = null;
export const shapesReady = () => !!kit, shapeNames = (kind) => (kit ? kit.shapes.filter((s) => s.kind === kind).map((s) => s.name) : []), shapeBytes = () => (kit ? shapeBook.value.image.data.byteLength : 0);
export function loadShapes() {
  return (coming ??= (async () => {
    const [raw] = await Promise.all([fetch(file).then((r) => r.arrayBuffer()), MeshoptDecoder.ready]), k = readShapes(raw, MeshoptDecoder); shapeBook.value.dispose(); shapeBook.value = picture(k.data, k.data.length / 2 / WIDE); shapeReach.value = k.reach / 2047; kit = k;
  })().catch((e) => { coming = null; throw e; }));
}
// One list after the other for each shape: the points of the coarser levels, then those of the finest
export function readShapes(raw, decoder) {
  const n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), many = (s) => (s.kind === 'face' ? J.far.faces + J.near.faces : J.far.builds + J.near.builds); let total = 0; for (const s of J.shapes) { s.start = total; total += many(s); }
  const data = new Uint32Array(Math.ceil(total / WIDE) * WIDE * 2); for (const b of J.blocks) { const s = J.shapes[b.shape], at = s.start + (b.part === 'far' ? 0 : s.kind === 'face' ? J.far.faces : J.far.builds); decoder.decodeVertexBuffer(new Uint8Array(data.buffer, at * 8, b.count * 8), b.count, 8, new Uint8Array(raw, 4 + n + b.at, b.size)); }
  const geos = {}; for (const [k, [f, nf, b]] of Object.entries(J.far.geos)) geos[k] = [f, nf, b + 1]; for (const [k, [f, nf, b]] of Object.entries(J.near.geos)) geos[k] = [f + J.far.faces, nf, b + J.far.builds + 1]; return { ...J, data, geos };
}
// Where the points of one shape of one level stand in each list: first place in the faces, how many of its points a face moves, and first place in the builds, counted from 1 (0: nothing there)
export const placeOf = (lod, name) => kit?.geos[`${lod} ${name}`] ?? [0, 0, 0];
// form: { face, faces (of the list below: a second face mixed in: [name, share]), build (-0.6 slim to 1 heavy), eye (colour of the iris, times the painted one) } -> numbers for the person's line
export function writeForm(form, data, at) {
  const put = (i, a, b, c, d) => { data[at + i * 4] = a; data[at + i * 4 + 1] = b; data[at + i * 4 + 2] = c; data[at + i * 4 + 3] = d; }; if (!form || !kit) { put(FACE, 0, 0, 0, 0); put(BUILD, 0, 0, 0, 0); put(EYE, 1, 1, 1, 1); return; }
  const of = (name) => kit.shapes.find((s) => s.name === name)?.start ?? 0, share = form.mix?.[1] ?? 0; put(FACE, of(form.face), kit.shapes.some((s) => s.name === form.face) ? 1 - share : 0, of(form.mix?.[0]), kit.shapes.some((s) => s.name === form.mix?.[0]) ? share : 0);
  put(BUILD, kit.shapes.find((s) => s.kind === 'build').start, form.build ?? 0, 0, 0); put(EYE, ...(form.eye ?? [1, 1, 1]), 1);
}
// How far the eyes sit from where they were modelled, for the bones they turn about: [left, right], each to the right, up, back
export function eyesOf(form) { const o = [[0, 0, 0], [0, 0, 0]], add = (name, k) => kit?.shapes.find((s) => s.name === name)?.eyes.forEach((e, i) => e.forEach((v, c) => { o[i][c] += v * k; })), share = form?.mix?.[1] ?? 0; if (form) { add(form.face, 1 - share); if (share) add(form.mix[0], share); } return o; }

// p and n: a point of the shared shape and its direction, before any bone turns them. Needs BEND_HEAD (peoplefigure.js) before it
export const SHAPE_HEAD = /* glsl */ `attribute vec3 iShape; uniform highp usampler2D uShape; uniform float uReach;
  void crewShapeOf(int at, float k, inout vec3 p, inout vec3 n) { uvec2 t = texelFetch(uShape, ivec2(at % ${WIDE}, at / ${WIDE}), 0).rg; p += (vec3(uvec3(t.x, t.x >> 12, t.y) & 4095u) - 2048.0) * uReach * k; n += (vec3(uvec3(t.x >> 24, t.y >> 12, t.y >> 20) & 255u) - 128.0) / 127.0 * k; }
  void crewShape(inout vec3 p, inout vec3 n) { if (iShape.z < 0.5) return; vec4 b = crewAt(${BUILD}.0); if (b.y != 0.0) crewShapeOf(int(b.x + iShape.z - 0.5) + gl_VertexID, b.y, p, n);
    if (gl_VertexID < int(iShape.y + 0.5)) { vec4 f = crewAt(${FACE}.0); int at = int(iShape.x + 0.5) + gl_VertexID; if (f.y > 0.0) crewShapeOf(int(f.x + 0.5) + at, f.y, p, n); if (f.w > 0.0) crewShapeOf(int(f.z + 0.5) + at, f.w, p, n); } }\n`;
export const IRIS = `crewAt(${EYE}.0).rgb`;
