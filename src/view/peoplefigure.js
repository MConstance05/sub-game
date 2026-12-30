// How people look: one figure in three levels of detail that wears what its work asks for. All parts of its gear are in one shape, and those that somebody does not wear shrink to nothing.
// A picture sheet gives the folds, seams and faces; what is worn takes its colour from a list for each person. The skeleton is in crewmoves.js. Its turns, and those colours, lie in
// one small picture for everybody, a line for each person, which the graphics card reads. Made in crew/source outside this repository; `crew.bin` is squeezed with meshopt
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { throughWater } from './seabed.js';
import { lampDark } from './lamps.js';
import { BONES, animate, matrices, moves, sample, PROP, STRIDE } from './crewmoves.js';
import { pack, packed } from './squeeze.js';
import { BOOKWIDE as WIDE, ROWS, bookData, clear, crewBook, places, letGo } from './crewbook.js';
import shapeFile from '../assets/crew.bin?url';
import colorFile from '../assets/crew-color.webp?url';
import foldFile from '../assets/crew-folds.webp?url';

if (WIDE !== BONES.length * 3 + 8) throw new Error('The lines of the crew are not as wide as its bones and colours');
const N = BONES.length, NEAR = 16, MID = 60; // metres, through a lens of 50 degrees
export const PART = { base: 0, head: 3, hair: 4, helmet: 5, cap: 6, hard: 7, vest: 8, kapok: 9, gloves: 10, hands: 11, binos: 12, crank: 13, roller: 14, broom: 15, chocks: 16, toolbag: 17, line: 18, collar: 19, wands: 20 };
const SKINS = [0xc58a6b, 0xd19a7c, 0x9a6244, 0x6a4029, 0xb87c5c, 0x4e2e1e, 0xc99274, 0x845238], HAIRS = [0x2a1c12, 0x15100c, 0x4a3320, 0x100c0a, 0x6b4c2c];

// ---- what somebody wears. o: { shirt, legs, vest, kind: 'vest' | 'kapok', hat, on: 'helmet' | 'cap' | 'hard', gloves, collar }, colours as numbers
export function outfit(o, n = 0) {
  const c = (hex) => { const k = new THREE.Color(hex ?? 0x222222); return [k.r, k.g, k.b]; }, cloth = (hex) => { const k = c(hex), g = k[0] * 0.3 + k[1] * 0.55 + k[2] * 0.15; return k.map((v) => (v + (g - v) * 0.24) * 0.74); } /* cotton that has seen sun, salt and washing */, parts = [PART.base, PART.head, PART[o.on ?? 'helmet'], o.gloves === null ? PART.hands : PART.gloves]; if (o.vest !== undefined) parts.push(PART[o.kind ?? 'vest']); if (o.collar) parts.push(PART.collar); if (o.on === 'cap' || o.on === 'hard') parts.push(PART.hair);
  const worn = 0.9 + ((n * 7) % 5) * 0.035, dim = (a) => a.map((v) => v * worn); // washed more or less often
  return { mask: parts.reduce((s, p) => s + 2 ** p, 0), dyes: [dim(cloth(o.shirt)), dim(cloth(o.legs ?? 0x1c2330)), c(SKINS[(n * 5 + 1) % SKINS.length]), dim(cloth(o.vest)), cloth(o.hat ?? o.shirt), c(HAIRS[(n * 3) % HAIRS.length]), [1, 1, 1], c(o.gloves ?? 0x1b1b1d)], job: o.job }; // the work: the detailed people dress by it (crewwear.js)
}

// ---- everybody's turns and colours
const own = places(1, ROWS), book = crewBook.value;
// Other figures can stand in for these: make(count) gives what createPeople gives, warm() what belongs into the warm-up (crewjobs.js)
export const figures = { make: null, warm: null, match: 0 }; // match: its number (`who` in the snapshots)
export const BEND_HEAD = `attribute vec4 aBone, aWeight; attribute vec4 aPart; attribute vec2 iWho; uniform sampler2D uCrew;
  vec4 crewAt(float x) { int i = int(x + 0.5); return texelFetch(uCrew, ivec2(i % ${WIDE}, int(iWho.x + 0.5) + i / ${WIDE}), 0); }
  mat4 crewBone(float b) { return transpose(mat4(crewAt(b * 3.0), crewAt(b * 3.0 + 1.0), crewAt(b * 3.0 + 2.0), vec4(0.0, 0.0, 0.0, 1.0))); }
  float crewHas(float part) { int k = int(part + 0.5); return float(((k < 24 ? int(iWho.y) : int(crewAt(192.0).a)) >> (k % 24)) & 1); } // the detailed people have more than 24 pieces: the rest is told in their line of the picture
  mat4 crewTurn() { return crewBone(aBone.x) * aWeight.x + crewBone(aBone.y) * aWeight.y + crewBone(aBone.z) * aWeight.z + crewBone(aBone.w) * aWeight.w; }
  float crewTuck() { return aPart.z * (aPart.y < 1.5 || aPart.y > 3.5 ? max(crewHas(8.0), crewHas(9.0)) : aPart.y > 2.5 ? crewHas(5.0) : 1.0); }\n`;
// Whatever has no such numbers (a ship, a jet) has zeros there and stays as it is: this goes for the picture of the shadows too (sunshade.js)
export const BEND_BODY = 'if (aWeight.x > 0.01) { transformed = crewHas(aPart.x) < 0.5 ? vec3(0.0) : (crewTurn() * vec4(transformed, 1.0)).xyz; }';

let kit = null, coming = null;
export const peopleReady = () => !!kit;
export function loadPeople() {
  return (coming ??= (async () => {
    const picture = async (url) => { const im = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }), t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const [raw, color, folds] = await Promise.all([fetch(shapeFile).then((r) => r.arrayBuffer()), picture(colorFile), picture(foldFile), MeshoptDecoder.ready]), n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), at = 4 + n;
    const shapes = J.lods.map((l) => {
      const v = new Uint8Array(l.n * 28), x = new Uint8Array(l.i * 4); MeshoptDecoder.decodeGltfBuffer(v, l.n, 28, new Uint8Array(raw, at + l.v[0], l.v[1]), 'ATTRIBUTES'); MeshoptDecoder.decodeGltfBuffer(x, l.i, 4, new Uint8Array(raw, at + l.x[0], l.x[1]), 'TRIANGLES');
      const d = new DataView(v.buffer), P = new Float32Array(l.n * 3), Q = new Int8Array(l.n * 4), U = new Uint16Array(l.n * 2), b = new Uint8Array(l.n * 4), w = new Uint8Array(l.n * 4), p = new Float32Array(l.n * 3), u = (o) => d.getUint16(o, true);
      for (let i = 0; i < l.n; i++) { const o = i * 28, y = (u(o + 2) / 65535) * 3 - 1; P[i * 3] = (u(o) / 65535) * 3 - 1; P[i * 3 + 1] = (u(o + 4) / 65535) * 3 - 0.5; P[i * 3 + 2] = -y; Q[i * 4] = v[o + 8] - 128; Q[i * 4 + 1] = v[o + 10] - 128; Q[i * 4 + 2] = 128 - v[o + 9]; U[i * 2] = u(o + 12); U[i * 2 + 1] = u(o + 14); for (let k = 0; k < 4; k++) { b[i * 4 + k] = v[o + 16 + k]; w[i * 4 + k] = v[o + 20 + k]; } p[i * 3] = v[o + 24]; p[i * 3 + 1] = v[o + 25]; p[i * 3 + 2] = v[o + 26] / 255; }
      const I = new Uint32Array(x.buffer), g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(l.n < 65536 ? new Uint16Array(I) : I, 1)); for (const [k, a, s, norm] of [['position', P, 3], ['normal', Q, 4, true], ['uv', U, 2, true], ['aBone', b, 4], ['aWeight', w, 4, true], ['aPart', p, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, s, norm)); return g;
    });
    kit = { shapes, mat: material(color, folds), ...dots() };
  })());
}
function material(map, normalMap) {
  const m = throughWater(new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.7, 1.7), roughness: 1 })), was = m.onBeforeCompile; m.name = 'people';
  m.onBeforeCompile = (s) => {
    was(s); s.uniforms.uCrew = crewBook; s.uniforms.uNight = lampDark; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND_HEAD} varying vec3 vDye; varying vec2 vWear;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n mat4 crewM = crewTurn(); float crewIn = crewTuck(); objectNormal = mat3(crewM) * objectNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed = crewHas(aPart.x) < 0.5 ? vec3(0.0) : (crewM * vec4(transformed - normal.xyz * 0.014 * crewIn, 1.0)).xyz; float zone = aPart.y;
        vDye = (zone < 0.5 || zone > 8.5 ? vec3(1.0) : crewAt(${N * 3}.0 + zone - 1.0).rgb) * (1.0 - 0.45 * crewIn); vWear = vec2(zone < 0.5 ? 0.62 : zone < 2.5 ? 0.92 : zone < 3.5 ? 0.52 : zone < 4.5 ? 0.85 : zone < 5.5 ? 0.45 : zone < 6.5 ? 0.6 : zone < 7.5 ? 0.3 : 0.68, step(8.5, zone));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDye; varying vec2 vWear; uniform float uNight;')
      .replace('#include <map_fragment>', 'vec3 crewC = texture2D(map, vMapUv).rgb; diffuseColor.rgb = crewC * crewC * 1.5 * vDye; if (vWear.y > 0.5) diffuseColor.rgb = mix(vec3(0.02), vec3(0.9, 0.28, 0.04), smoothstep(0.1, 0.4, crewC.r));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vWear.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (vWear.y > 0.5) totalEmissiveRadiance += vec3(1.0, 0.25, 0.02) * smoothstep(0.1, 0.4, crewC.r) * (0.25 + 3.2 * uNight);');
  };
  m.customProgramCacheKey = () => 'people'; return m;
}
// Where only what is held is still drawn from these pictures: packed (squeeze.js), a quarter as large
export function squeezePeople(renderer) { if (!kit) return; const m = kit.mat, was = [m.map, m.normalMap], now = [pack(renderer, was[0], 'data'), pack(renderer, was[1], 'data')]; packed(renderer); if (!now[0] || !now[1]) return; [m.map, m.normalMap] = now; for (const t of was) t.dispose(); renderer.domElement.addEventListener('webglcontextrestored', () => { now.forEach((t, i) => { was[i].needsUpdate = true; t.sourceTexture = pack(renderer, was[i], 'data').sourceTexture; was[i].dispose(); }); packed(renderer); }); }
let feet = null; export const footSpot = () => (feet ??= (() => { const { dark } = dots(); return { dark, spot: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) }; })()); // for the detailed crew (crewman.js)
function dots() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.45, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return { spot: new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), dark: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }) };
}

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), eye = new THREE.Vector3(), inv = new THREE.Matrix4();
// Room for `count` people, to hang on a ship. show(list, dt, camera): each of the list is { x, y, z, h, v, act, look, size, wear (from outfit), off }, in the ship's own directions
export function createPeople(count, crew) { // crew: { ship: its number, kind: carrier, navy or cargo }, for those figures who are somebody (crewcast.js)
  if (!kit) return null; if (figures.make) return figures.make(count, crew); own.room(count); const g = new THREE.Group(), men = kit.shapes.map((s, n) => {
    const geo = new THREE.InstancedBufferGeometry(); geo.index = s.index; for (const [k, a] of Object.entries(s.attributes)) geo.setAttribute(k, a); const w = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); w.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWho', w);
    const m = new THREE.InstancedMesh(geo, kit.mat, count); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.userData = { w, lod: n }; g.add(m); return m; });
  const spots = new THREE.InstancedMesh(kit.spot, kit.dark, count); spots.frustumCulled = false; spots.renderOrder = 0.5; spots.count = 0; g.add(spots); const rows = new Map(); let turn = 0;
  g.userData.show = (list, dt, camera) => {
    let data = bookData();
    g.updateWorldMatrix(true, false); eye.copy(camera.position).applyMatrix4(inv.copy(g.matrixWorld).invert()); const lens = Math.tan(((camera.fov ?? 50) * Math.PI) / 360) / 0.466; for (const m of men) m.count = 0; spots.count = 0; turn++;
    for (const [i, p] of list.entries()) {
      if (p.off) continue; let row = rows.get(p); if (row === undefined) { row = own.take(); if (row < 0) continue; data = bookData(); rows.set(p, row); const at = (row * WIDE + N * 3) * 4; p.wear.dyes.forEach((c, k) => { data[at + k * 4] = c[0]; data[at + k * 4 + 1] = c[1]; data[at + k * 4 + 2] = c[2]; }); p.owe = 9; }
      const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) * lens, lod = d < NEAR ? 0 : d < MID ? 1 : 2; p.owe = (p.owe ?? 0) + dt; if (d < 120 || p.owe > 1 || (i + turn) % 3 === 0) { matrices(animate(p, Math.min(p.owe, 0.2)), data, row * WIDE * 4); p.owe = 0; } // far away every third picture will do
      const m = men[lod], k = m.count++; m4.compose(v3.set(p.x, p.y, p.z), q4.setFromAxisAngle(UP, -p.h), one.setScalar(p.size ?? 1)); m.setMatrixAt(k, m4); m.userData.w.setXY(k, row, p.wear.mask + (PROP[p.act] ? 2 ** PART[(p.act === 'bag' && p.holds) || PROP[p.act]] : 0) + (p.wands && lampDark.value > 0.05 && p.act !== 'walk' ? 2 ** PART.wands : 0));
      if (p.act !== 'sit') { m4.compose(v3.set(p.x, p.y + 0.025, p.z), q4, one.setScalar(1)); spots.setMatrixAt(spots.count++, m4); }
    }
    for (const m of men) { m.visible = m.count > 0; m.userData.w.needsUpdate = m.instanceMatrix.needsUpdate = true; } spots.visible = spots.count > 0; spots.instanceMatrix.needsUpdate = true; book.needsUpdate = true; clear(rows, list, own.give);
  };
  g.userData.dispose = () => { for (const r of rows.values()) own.give(r); rows.clear(); own.room(-count); for (const m of men) { m.dispose(); letGo(m.geometry); } spots.dispose(); }; // the shapes themselves belong to everybody and stay
  return g;
}
// One in each size, for the warm-up: nothing to see, but the graphics card gets to know them
export function peopleWarm() {
  if (kit && figures.warm) return figures.warm(); const g = createPeople(1); if (!g) return []; g.traverse((m) => { if (!m.isInstancedMesh) return; m.count = 1; m.setMatrixAt(0, m4.identity()); m.userData.w?.setXY(0, ROWS - 1, 1); }); return [g];
}
// Only what is held in the hand, for figures of another kind: the crank, the roller, the broom, bags, binoculars and wands. put(k, place, act, t, more): the k-th of them is at such a
// place (a matrix) and does that movement, t from 0 to 1. bones: where its own hands and head are, as { hand_r, hand_l, head }, each a matrix from this figure at rest
export function createHeld(count) {
  const from = kit.shapes[0], part = from.attributes.aPart, I = from.index.array, to = []; for (let i = 0; i < I.length; i += 3) if (part.getX(I[i]) >= PART.binos && part.getX(I[i]) !== PART.collar) to.push(I[i], I[i + 1], I[i + 2]);
  const geo = new THREE.InstancedBufferGeometry(); geo.setIndex(to); for (const [k, a] of Object.entries(from.attributes)) geo.setAttribute(k, a); const w = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); w.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWho', w);
  const m = new THREE.InstancedMesh(geo, kit.mat, count), rows = [], was = new Float32Array(STRIDE), who = { a: was, look: [0, 0] }; m.name = 'held'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.userData = { w, lod: 0 }; own.room(count);
  m.userData.put = (k, place, act, t, parts, bones) => {
    const row = (rows[k] ??= own.take()), data = bookData(); if (row < 0) return; sample(moves()[act], t, was); matrices(who, data, row * WIDE * 4); for (const n in bones) { const e = bones[n].elements, at = (row * WIDE + BONES.indexOf(n) * 3) * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[at + r * 4 + c] = e[c * 4 + r]; } const at = (row * WIDE + N * 3) * 4; data.fill(1, at, at + 32); data[at + 24] = data[at + 25] = data[at + 26] = 1; m.setMatrixAt(k, place); w.setXY(k, row, parts);
  };
  m.userData.done = (k) => { m.count = k; m.visible = k > 0; if (k) { w.needsUpdate = m.instanceMatrix.needsUpdate = book.needsUpdate = true; } while (rows.length > k) { const r = rows.pop(); if (r >= 0) own.give(r); } };
  m.userData.dispose = () => { m.userData.done(0); own.room(-count); m.dispose(); letGo(geo); }; return m;
}
