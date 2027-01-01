// What people hold in their hands: crank, roller, broom, chocks, bag, line, binoculars, light wands. All of it is one shape, and what somebody does not hold shrinks to nothing. The thing
// itself moves by a short list of places for each movement; what lies in a hand or before the eyes goes with that hand or head. Made by tools/people/held.mjs
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { throughWater } from './seabed.js';
import { lampDark } from './lamps.js';
import { pack, packed, canPack } from './squeeze.js';
import { BEND_HEAD, BOOKWIDE as WIDE, bookData, crewBook, places, letGo } from './crewbook.js';
import shapeFile from '../assets/people/held.bin?url';
import colorFile from '../assets/people/held-color.webp?url';
import foldFile from '../assets/people/held-folds.webp?url';

export const PART = { binos: 12, crank: 13, roller: 14, broom: 15, chocks: 16, toolbag: 17, line: 18, wands: 20 };
export const PROP = { kneel: 'crank', bag: 'toolbag', binos: 'binos', paint: 'roller', sweep: 'broom' }; // what is in hand while a movement lasts
export const REST = { hand_r: [0.183 + Math.SQRT1_2 * 0.545, 1.445 - Math.SQRT1_2 * 0.545, 0.004], hand_l: [-0.183 - Math.SQRT1_2 * 0.545, 1.445 - Math.SQRT1_2 * 0.545, 0.004], head: [0, 1.585, 0] }; // where hands and head are in the figure these things were made for
const BONE = { thing: 0, hand_r: 1, hand_l: 2, head: 3 }, own = places(1);
let kit = null, coming = null;

export function loadHeld(renderer) {
  return (coming ??= (async () => {
    const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r; };
    const picture = async (url) => { const im = await createImageBitmap(await (await get(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }), t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const [raw, ...pictures] = await Promise.all([get(shapeFile).then((r) => r.arrayBuffer()), picture(colorFile), picture(foldFile), MeshoptDecoder.ready]); pictures.length = 2; const read = readHeld(raw, MeshoptDecoder), geo = new THREE.BufferGeometry(); geo.setIndex(new THREE.BufferAttribute(read.index, 1)); for (const [k, [a, s, norm]] of Object.entries(read.points)) geo.setAttribute(k, new THREE.BufferAttribute(a, s, norm));
    kit = { geo, mat: material(...packAll(renderer, pictures)), acts: read.acts, rows: read.rows };
  })().catch((e) => { coming = null; throw e; }));
}
export function readHeld(raw, decoder) {
  const n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), v = new Uint8Array(h.n * 28), x = new Uint8Array(h.i * 4), d = new DataView(v.buffer); let at = 4 + n;
  decoder.decodeGltfBuffer(v, h.n, 28, new Uint8Array(raw, at, h.v), 'ATTRIBUTES'); at += h.v; decoder.decodeGltfBuffer(x, h.i, 4, new Uint8Array(raw, at, h.x), 'TRIANGLES'); at += h.x;
  const P = new Float32Array(h.n * 3), Q = new Int8Array(h.n * 4), U = new Uint16Array(h.n * 2), b = new Uint8Array(h.n * 4), w = new Uint8Array(h.n * 4), p = new Float32Array(h.n * 3), u = (o) => d.getUint16(o, true);
  for (let i = 0; i < h.n; i++) { const o = i * 28; P[i * 3] = (u(o) / 65535) * 3 - 1; P[i * 3 + 1] = (u(o + 4) / 65535) * 3 - 0.5; P[i * 3 + 2] = 1 - (u(o + 2) / 65535) * 3; Q[i * 4] = v[o + 8] - 128; Q[i * 4 + 1] = v[o + 10] - 128; Q[i * 4 + 2] = 128 - v[o + 9]; U[i * 2] = u(o + 12); U[i * 2 + 1] = u(o + 14); for (let k = 0; k < 4; k++) { b[i * 4 + k] = v[o + 16 + k]; w[i * 4 + k] = v[o + 20 + k]; } p[i * 3] = v[o + 24]; p[i * 3 + 1] = v[o + 25]; }
  return { index: new Uint16Array(new Uint32Array(x.buffer)), points: { position: [P, 3], normal: [Q, 4, true], uv: [U, 2, true], aBone: [b, 4], aWeight: [w, 4, true], aPart: [p, 3] }, acts: h.acts, rows: new Float32Array(raw.slice(at)) };
}
// On the graphics card the two pictures are packed, where it can read that (squeeze.js), and once more when the card was taken away and has come back
function packAll(renderer, was) {
  if (!renderer || !canPack(renderer)) return was; const now = was.map((t) => pack(renderer, t, 'data')); packed(renderer); if (now.includes(null)) return was; for (const t of was) t.dispose();
  renderer.domElement.addEventListener('webglcontextrestored', () => { now.forEach((t, i) => { was[i].needsUpdate = true; t.sourceTexture = pack(renderer, was[i], 'data').sourceTexture; was[i].dispose(); }); packed(renderer); }); return now;
}
function material(map, normalMap) {
  const m = throughWater(new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.7, 1.7), roughness: 1 })), was = m.onBeforeCompile; m.name = 'held';
  m.onBeforeCompile = (s) => {
    was(s); s.uniforms.uCrew = crewBook; s.uniforms.uNight = lampDark; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND_HEAD} varying vec2 vWear;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n mat4 crewM = crewTurn(); objectNormal = mat3(crewM) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = crewHas(aPart.x) < 0.5 ? vec3(0.0) : (crewM * vec4(transformed, 1.0)).xyz; vWear = vec2(aPart.y < 0.5 ? 0.62 : aPart.y < 7.5 ? 0.3 : 0.68, step(8.5, aPart.y));'); // painted things, glass, and the wands that shine
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWear; uniform float uNight;')
      .replace('#include <map_fragment>', 'vec3 heldC = texture2D(map, vMapUv).rgb; diffuseColor.rgb = heldC * heldC * 1.5; if (vWear.y > 0.5) diffuseColor.rgb = mix(vec3(0.02), vec3(0.9, 0.28, 0.04), smoothstep(0.1, 0.4, heldC.r));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vWear.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (vWear.y > 0.5) totalEmissiveRadiance += vec3(1.0, 0.25, 0.02) * smoothstep(0.1, 0.4, heldC.r) * (0.25 + 3.2 * uNight);');
  };
  m.customProgramCacheKey = () => 'held'; return m;
}

// Where the thing in hand is at t (0 to 1) of that movement, between two rows of the list: three rows of four numbers, as the graphics card wants them
export function thingAt({ acts, rows }, act, t, out, at) {
  const [from, n] = acts[act], f = (((t % 1) + 1) % 1) * n, i = Math.floor(f) % n, k = f - Math.floor(f), a = (from + i) * 7, b = (from + ((i + 1) % n)) * 7, mix = (c, s = 1) => rows[a + c] * (1 - k) + rows[b + c] * k * s; let d = 0; for (let c = 3; c < 7; c++) d += rows[a + c] * rows[b + c];
  const s = d < 0 ? -1 : 1; let x = mix(3, s), y = mix(4, s), z = mix(5, s), w = mix(6, s); const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
  out[at] = 1 - 2 * (y * y + z * z); out[at + 1] = 2 * (x * y - z * w); out[at + 2] = 2 * (x * z + y * w); out[at + 3] = mix(0); out[at + 4] = 2 * (x * y + z * w); out[at + 5] = 1 - 2 * (x * x + z * z); out[at + 6] = 2 * (y * z - x * w); out[at + 7] = mix(1); out[at + 8] = 2 * (x * z - y * w); out[at + 9] = 2 * (y * z + x * w); out[at + 10] = 1 - 2 * (x * x + y * y); out[at + 11] = mix(2);
}
// Room for `count` people who hold something. put(k, place, act, t, parts, bones): the k-th of them is at such a place (a matrix) and does that movement, t from 0 to 1. parts: which things, a bit
// for each. bones: where its hands and its head are, as { hand_r, hand_l, head }, each a matrix from the figure these things were made for
export function createHeld(count) {
  const geo = new THREE.InstancedBufferGeometry(); geo.index = kit.geo.index; for (const [k, a] of Object.entries(kit.geo.attributes)) geo.setAttribute(k, a); const w = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); w.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWho', w);
  const m = new THREE.InstancedMesh(geo, kit.mat, count), rows = []; m.name = 'held'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.userData = { w, lod: 0 }; own.room(count);
  m.userData.put = (k, place, act, t, parts, bones) => {
    const row = (rows[k] ??= own.take()); if (row < 0) return; const data = bookData(), at = row * WIDE * 4; if (kit.acts[act]) thingAt(kit, act, t, data, at);
    for (const n in bones) { const e = bones[n].elements, o = at + BONE[n] * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r]; } m.setMatrixAt(k, place); w.setXY(k, row, parts);
  };
  m.userData.done = (k) => { m.count = k; m.visible = k > 0; if (k) { w.needsUpdate = m.instanceMatrix.needsUpdate = crewBook.value.needsUpdate = true; } while (rows.length > k) { const r = rows.pop(); if (r >= 0) own.give(r); } };
  m.userData.dispose = () => { m.userData.done(0); own.room(-count); m.dispose(); letGo(geo); }; return m;
}
