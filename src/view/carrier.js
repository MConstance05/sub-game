// The aircraft carrier: a modern nuclear-powered one, 333 m long, from the model files. It takes damage through the same shader as the other ships.
// The elevators, blast deflectors, catapult shuttles, arresting wires, radars, weapons, screws and rudders are parts by themselves, named as in
// sim/carrierplan.js. The aircraft that never fly are drawn here, all of a kind at once. Bow at -z, the waterline at y = 0.
import { turnBarrels, FINE, TILT } from './ciws.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { shared } from './water.js';
import { shipMaterial, damageUniforms, breakable } from './shipdamage.js';
import { SINKS } from './halves.js';
import { wreckGeo, wreckMat, litter, WAYS } from './deckwreck.js';
import { ruin, mountWreck } from './mountwreck.js';
import { skinOf, holeSheet, createHoles } from './shipholes.js';
import { glows, evening } from './glow.js';
import { createLamps, lampDark, tipsOf, tipLamps, HELI_TIPS } from './lamps.js';
import { carrierLamps, sourcesOf, piecesOf, paneOf, bake, shipLights } from './shiplight.js';
import { ZONE_GLSL } from './nearshader.js';
import { wantShade } from './sunshade.js';
import { patchOf, patchUnder } from './contact.js';
import { createCarrier as standIn } from './carrierstand.js';
import { loadCarrierFiles } from './carriermodel.js';
import { paintDeckCars, parkedCars, PLACES, detail, swing, DETAIL } from './deckcars.js';
import { paintDeck } from './carrierdeck.js';
import { loadHangar, createHangar, hangarLamps } from './hangar.js';
import { cutPits, withoutStruts, createRecess } from './blastshield.js';
import { jetPaint } from './jetview.js';
import { airPaint } from './airmodels.js';
import { packAll } from './squeeze.js';
import { DECK, HANGAR, STAND, PARKED, PARTS, PIECES, ELEVATORS, ISLAND } from '../sim/carrierplan.js';
import { within } from './small.js';

const BOW = -166, DZ = 3, NZ = 113, LOW = -12.4, DY = 1.5, NY = 22; // where the width of the hull is measured
const FIXED = ['body', 'deck', 'fittings', 'details', 'fine', 'glass', 'lamps', 'stumps'], NAMES = PARTS.map((p) => p[0]);
const TORN = Object.fromEntries(PIECES.map(([id, , , , , part]) => [id, part])), STILL = [1, 2, 10, 14, 15]; // the pieces that are marked in what stands still. The others are parts that move
const domeAt = (x) => (x < 26.2 ? 14 : x < 31.2 ? 2 : 15); // the three satellite domes are one piece in the model file. Here each gets a number of its own
// What is wrecked where it stands (mountwreck.js): the part, the shape, how it breaks, which way
const MOUNTS = { ciws1: ['ciws', 'ciws', 0], ciws2: ['ciws', 'ciws', 1], ciws3: ['ciws', 'ciws', 0], ram1: ['ram', 'box', 0], ram2: ['ram', 'box', 1], essm1: ['essm', 'box', 1], essm2: ['essm', 'box', 0], radar1: ['radar1', 'bar', 0], radar2: ['radar2', 'bar', 1], radar3: ['radar3', 'dish', 0], dome1: ['dome1', 'dome', 0], dome2: ['dome2', 'dome', 1], dome3: ['dome3', 'dome', 2], lights: ['lights', 'box', 0] };
const HELD = ELEVATORS.flatMap((e, n) => { const g = -Math.sign(e.x), Y = (e.w - 0.05) / 2, m = Math.abs(e.x) - 0.0; return [-Y + 2.3, Y * 0.42].flatMap((a) => (n === 2 && a > 0 ? [-1] : [-1, 1]).flatMap((s) => [0, 1, 2, 3].map((i) => ({ n, x: -g * (m + a + (i - 1.5) * 0.15), z: e.z + s * (e.l / 2 - 0.08) })))); }); // the wire ropes of the elevators (elevator() in carrier/source/fitout.py)
const WEAPONS = ['ciws1', 'ciws2', 'ciws3', 'ram1', 'ram2', 'essm1', 'essm2'], NEAR = 900, CLOSE = 420;
export const HULL = { stem: 156.5, long: 317, draught: 11.9, flare: 0.62, half: (s) => (s < 116 ? 20.4 * (1 - (1 - Math.max(0, s) / 116) ** 1.85) : 20.4 * (1 - 0.37 * Math.min(1, Math.max(0, (s - 212.5) / 104)) ** 1.9)) }; // its waterline, for the sea round it (carriersea.js)
const ALOFT = /^(radar_|flag)/; // what goes with the mast
const UP = new THREE.Vector3(0, 1, 0), ON = new THREE.Vector3(1, 0, 0), OVER = new THREE.Vector3(0, 0, 1), q4 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);
let kit = null;

// Half the width of the ship to each side, at every place along it and every height, from the skin of the model itself. The two sides are not alike
function measure(geo) {
  const P = geo.attributes.position, I = geo.index, w = [new Float32Array(NZ * NY), new Float32Array(NZ * NY)], v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let t = 0; t < I.count; t += 3) {
    const [a, b, c] = v; v.forEach((p, k) => p.fromBufferAttribute(P, I.getX(t + k)));
    const d = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z); if (Math.abs(d) < 1e-7) continue;
    const span = (k, from, size, n) => [Math.max(0, Math.ceil((Math.min(a[k], b[k], c[k]) - from) / size)), Math.min(n - 1, Math.floor((Math.max(a[k], b[k], c[k]) - from) / size))];
    const [z0, z1] = span('z', BOW, DZ, NZ), [y0, y1] = span('y', LOW, DY, NY);
    for (let i = z0; i <= z1; i++) for (let j = y0; j <= y1; j++) {
      const z = BOW + i * DZ, y = LOW + j * DY, m = ((y - a.y) * (c.z - a.z) - (c.y - a.y) * (z - a.z)) / d, n = ((b.y - a.y) * (z - a.z) - (y - a.y) * (b.z - a.z)) / d;
      if (m >= -1e-5 && n >= -1e-5 && m + n <= 1.00001) { const x = a.x + m * (b.x - a.x) + n * (c.x - a.x), s = w[x > 0 ? 1 : 0]; s[i * NY + j] = Math.max(s[i * NY + j], Math.abs(x)); }
    }
  }
  const at = (i, j, s) => (i < 0 || j < 0 || i >= NZ || j >= NY ? 0 : w[s > 0 ? 1 : 0][i * NY + j]);
  const wide = (z, y, s = 0) => { // anywhere between. Without a side: the wider one
    if (!s) return Math.max(wide(z, y, 1), wide(z, y, -1)); if (y > DECK + 0.3) return 0;
    const a = Math.min(NZ - 1.001, Math.max(0, (z - BOW) / DZ)), b = Math.min(NY - 1.001, Math.max(0, (y - LOW) / DY)), i = Math.floor(a), j = Math.floor(b), f = a - i, h = b - j;
    return (at(i, j, s) * (1 - f) + at(i + 1, j, s) * f) * (1 - h) + (at(i, j + 1, s) * (1 - f) + at(i + 1, j + 1, s) * f) * h;
  };
  return { at, wide };
}
// What a hole lays open below and above the hangar: decks, bulkheads, passages and machinery
function rooms(at) {
  const pos = [], col = [], c = new THREE.Color(), IN = 0.93, quad = (a, b, d, e, hex) => { pos.push(...a, ...b, ...d, ...b, ...e, ...d); c.set(hex); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b); };
  const room = (i, j) => [-1, 1].map((s) => Math.min(at(i, j, s), at(i, j + 1, s), at(i + 1, j, s), at(i + 1, j + 1, s)) * IN);
  for (let i = 2; i < NZ - 3; i++) for (let j = 2; j < NY - 1; j += 2) {
    const z = BOW + i * DZ, Z = z + DZ, y = LOW + j * DY; if (y > 6.8 && y < 14.6) continue; const [p, s] = room(i, j); if (p < 1 || s < 1) continue;
    quad([-p, y, z], [s, y, z], [-p, y, Z], [s, y, Z], y < 7 ? 0x6b6f6c : 0x7d827f); const top = Math.min(y + 2 * DY, y < 8 ? HANGAR - 0.3 : DECK - 0.6);
    for (const x of [-12, -5, 5, 12, 21, -21]) if (x > -p + 1 && x < s - 1) quad([x, y, z], [x, top, z], [x, y, Z], [x, top, Z], 0x9a9f98);
    if (i % 5 === 0) quad([-p, y, z], [s, y, z], [-p, top, z], [s, top, z], 0x8d918b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const parts = [g];
  const drum = (x, y, z, r, l, hex, up) => { const m = new THREE.CylinderGeometry(r, r, l, 16).toNonIndexed(); up || m.rotateX(Math.PI / 2); m.translate(x, y, z); m.deleteAttribute('uv'); c.set(hex); m.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: m.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); parts.push(m); };
  for (const x of [-9, 9]) for (const z of [-20, 50]) { drum(x, -5.5, z, 3.2, 8, 0x59645a, true); drum(x, -7, z + 12, 1.9, 9, 0x4d5a50); drum(x * 0.5, -7.6, z + 22, 1.5, 7, 0x5a5f58); }
  return mergeGeometries(parts);
}
// The triangles of one piece, with everything they carry
function cutOut(geo, id) {
  const I = geo.index, A = geo.attributes._piece, from = []; if (!A) return null; for (let t = 0; t < I.count; t += 3) if (Math.round(A.getX(I.getX(t))) === id) from.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); if (!from.length) return null;
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(geo.attributes)) { const out = new Float32Array(from.length * a.itemSize); from.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) out[k * a.itemSize + c] = a.getComponent(i, c); }); g.setAttribute(n, new THREE.BufferAttribute(out, a.itemSize)); }
  return g;
}
// Lamps, and the hangar with its own light: they shine in the colour they have. `power`: how well each part of the ship is fed (shiplight.js)
function lit(mat, strength, power, key) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uPower = power; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uPower;' + ZONE_GLSL.replace('zoned', 'fed')).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * fed(uPower, vShip.z) * (1.0 - 0.94 * dDark) * ${strength.toFixed(2)};`); };
  mat.customProgramCacheKey = () => 'lit-' + key; return mat;
}
// Painted steel is never one even colour: rain and salt have run down it, dirt sits in it, here and there rust shows. For all that has no picture of its own
function worn(mat, key) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear, vWearN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = position; vWearN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWear, vWearN; ${/uniform[^;]*uNoise/.test(s.fragmentShader) ? '' : 'uniform sampler2D uNoise;'}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float side = 1.0 - smoothstep(0.5, 0.8, abs(vWearN.y)), along = abs(vWearN.x) > abs(vWearN.z) ? vWear.z : vWear.x; vec2 m = side > 0.5 ? vec2(along, vWear.y) : vWear.xz;
        float mid = texture2D(uNoise, m / 4.7 + vWear.x * 0.013).r, fine = texture2D(uNoise, m * 0.83).g, run_ = smoothstep(0.50, 0.72, texture2D(uNoise, vec2(along * 0.55, vWear.y * 0.045 + 0.3)).r) * side;
        diffuseColor.rgb *= 0.80 + 0.26 * mid + 0.16 * fine; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.48), run_ * 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.045, 0.024), smoothstep(0.60, 0.72, fine * 0.55 + mid * 0.45) * 0.38); roughnessFactor = clamp(roughnessFactor + (mid - 0.5) * 0.3, 0.2, 1.0); }`); };
  mat.customProgramCacheKey = () => 'worn-' + key; return mat;
}
// Lamps under coloured glass: by day a dark, shining bowl with ribs in it and a weak light behind; after dark it glows, hottest where one looks straight into it
function lenses(mat, power) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uPower = power; s.uniforms.uNight = lampDark; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uPower; uniform float uNight;' + ZONE_GLSL.replace('zoned', 'fed'))
    .replace('#include <color_fragment>', `#include <color_fragment>
      float rib = 1.0, clear = step(0.5, vColor.b) * step(0.9, vColor.r); { float px = length(fwidth(vShip)), a = vShip.y * 42.0, k = 1.0 - smoothstep(0.004, 0.02, px); rib = 1.0 + 0.32 * k * sin(a * 6.2832 * 0.5); if (vColor.g > 0.3 && vColor.b < 0.1) rib = 0.72 + 0.28 * smoothstep(0.0, 0.5, abs(fract(vShip.y / 0.524) - 0.5)); diffuseColor.rgb *= mix(0.62 * rib, 1.0, clear); }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float on = fed(uPower, vShip.z) * (1.0 - 0.94 * dDark), face = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), hot = pow(face, 5.0); vec3 c = vColor.rgb;
        vec3 day = c * (vColor.b < 0.1 && vColor.g > 0.3 ? 0.05 : 0.08 + 0.36 * hot) * rib, night = c * (0.40 + 0.42 * rib * face) + (c * 0.55 + vec3(0.16, 0.12, 0.05)) * hot * hot; totalEmissiveRadiance += mix(mix(day, night, uNight), c * 1.6, clear) * on; }`); };
  mat.customProgramCacheKey = () => 'lenses'; return mat;
}
// Windows with someone behind them: after dark the light inside shows, brighter towards the ceiling, and some rooms are dark. By day it is lost
// `alone`: only that light, drawn after the dusk of the orbital ship, which would dim it
function windows(mat, power, alone = false) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uPower = power; s.uniforms.uNight = lampDark; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPane; varying float vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uPower; uniform float uNight; varying float vPane;' + ZONE_GLSL.replace('zoned', 'fed')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.68, 0.34) * vPane * fed(uPower, vShip.z) * uNight;'); if (alone) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor = vec4(vec3(0.95, 0.78, 0.52) * (vPane * fed(uPower, vShip.z) * uNight * (1.0 - uUnder)), 1.0);'); };
  mat.customProgramCacheKey = () => (alone ? 'windows-alone' : 'windows'); return alone ? glows(mat) : mat;
}
function panes(geo) { const a = new Float32Array(geo.attributes.position.count), P = geo.attributes.position; for (const p of piecesOf(geo)) if (p.at[1] > DECK + 6) for (const i of p.list) a[i] = paneOf(p.at) * (0.45 + 0.6 * (P.getY(i) - p.box.min.y) / Math.max(0.1, p.size[1])); geo.setAttribute('aPane', new THREE.BufferAttribute(a, 1)); return geo; }

// Things of which there are many (life rafts, hose reels) are in the file once, with a list of where each stands: x, y, z, the way it faces, and the piece of the ship it goes with
function spread(o) {
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld), at = o.userData.at, n = g.attributes.position.count, m = g.index.count, P = g.attributes.position.array, N = g.attributes.normal, C = g.attributes.color.array, p = new Float32Array(n * 3 * at.length), l = new Int8Array(p.length), c = new Float32Array(p.length), s = new Float32Array(n * at.length), I = new Uint32Array(m * at.length);
  at.forEach(([x, y, z, a, id], k) => {
    const cos = Math.cos(a), sin = Math.sin(a), b = k * n * 3; c.set(C, b); s.fill(id, k * n, (k + 1) * n);
    for (let i = 0, q = b; i < n; i++, q += 3) { const u = P[i * 3], w = P[i * 3 + 2], e = N.getX(i), f = N.getZ(i); p[q] = x + u * cos + w * sin; p[q + 1] = y + P[i * 3 + 1]; p[q + 2] = z - u * sin + w * cos; l[q] = Math.round((e * cos + f * sin) * 127); l[q + 1] = Math.round(N.getY(i) * 127); l[q + 2] = Math.round((f * cos - e * sin) * 127); }
    for (let i = 0; i < m; i++) I[k * m + i] = g.index.array[i] + k * n;
  });
  const out = new THREE.BufferGeometry(); for (const [name, a, w, norm] of [['position', p, 3], ['normal', l, 3, true], ['color', c, 3], ['_piece', s, 1]]) out.setAttribute(name, new THREE.BufferAttribute(a, w, norm)); out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
// Fetched while the loading screen is up, once the jets and the aircraft are there: those on deck share their pictures
// renderer: its paint is packed on that card (squeeze.js), a quarter of the memory
export async function loadCarrier(renderer = null) {
  if (kit) return; const f = (await Promise.all([loadCarrierFiles(), loadHangar()]))[0], got = {}, parts = {}, many = { copy: [], copyfine: [] }; let map = null;
  for (const o of [...(f.ship.getObjectByName('carrier') ?? f.ship).children]) {
    if (o.userData.at) many[o.name.split('_')[0]].push(spread(o));
    else if (FIXED.includes(o.name) && o.isMesh) { got[o.name] = o.geometry.clone().applyMatrix4(o.matrixWorld); if (o.name === 'body') map = o.material.map; } else if (!/_muzzle$/.test(o.name)) parts[o.name] = o;
  }
  for (const [n, l] of [['details', many.copy], ['fine', many.copyfine]]) { const g = got[n], w = new THREE.BufferGeometry(); for (const a of ['position', 'color', '_piece']) w.setAttribute(a, g.attributes[a]); const N = g.attributes.normal, e = new Int8Array(N.count * 3); for (let i = 0; i < N.count; i++) { e[i * 3] = Math.round(N.getX(i) * 127); e[i * 3 + 1] = Math.round(N.getY(i) * 127); e[i * 3 + 2] = Math.round(N.getZ(i) * 127); } w.setAttribute('normal', new THREE.BufferAttribute(e, 3, true)); w.setIndex(g.index); got[n] = mergeGeometries([w, ...l]); got[n].computeBoundingBox(); got[n].computeBoundingSphere(); }
  for (const g of Object.values(got)) { const A = g.attributes._piece, P = g.attributes.position; for (let i = 0; A && i < A.count; i++) if (Math.round(A.getX(i)) === 2) A.setX(i, domeAt(P.getX(i))); }
  map.anisotropy = 8; [map] = packAll(renderer, [map], 'color'); const plain = (color = 0xffffff) => { const m = worn(throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), 'part'); m.color.set(color); return m; }, wide = measure(got.body), dark = plain(0x544c47), list = carrierLamps(wide.wide, got.lamps); panes(got.glass);
  const k = { ...got, map, deckMap: f.deck, plain: plain(), many: plain() /* for those drawn many at a time, which needs another program */, sooty: plain(0x8f8983), black: dark, bronze: throughWater(new THREE.MeshStandardMaterial({ color: 0x9c7f50, roughness: 0.35, metalness: 0.9 })), board: paintDeck(throughWater(new THREE.MeshStandardMaterial({ roughness: 0.9 })), f.deck, 'lift'), parts, wide: wide.wide, inner: rooms(wide.at), sheet: holeSheet(), lamps: got.lamps, points: list.filter((l) => l[2] !== 0), light: bake([...sourcesOf(got, list), ...hangarLamps().map((at) => ({ at, c: [1, 0.78, 0.5], reach: 13, k: 0.8, aim: [0, -1, 0], tight: 1, inside: true }))]) };
  for (const o of Object.values(parts)) o.traverse((m) => { if (m.isMesh) m.material = ((m.userData.top = /^deck/.test(m.material.name))) ? k.board : /^screw/.test(o.name) ? k.bronze : k.plain; });
  const bare = (g) => { const n = new THREE.BufferGeometry(); n.setAttribute('position', g.attributes.position); n.setAttribute('_piece', g.attributes._piece ?? new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); n.setIndex(g.index); return n; }; k.skin = skinOf(mergeGeometries([bare(got.body), bare(got.deck)]));
  paintDeckCars(renderer); Object.assign(parts, parkedCars());
  const shields = [1, 2, 3, 4].map((n) => parts['jbd' + n]).filter(Boolean); if (shields.length) for (const n of ['deck', 'fittings']) k[n] = cutPits(got[n], shields.map((o) => o.matrixWorld.clone().invert())); for (const o of shields) o.traverse((m) => { if (m.isMesh) m.geometry = withoutStruts(m.geometry); }); // a real recess lies under each
  k.pieces = Object.fromEntries(STILL.map((id) => [id, ['fittings', 'details', 'fine', 'glass', 'lamps'].map((n) => cutOut(got[n], id)).filter(Boolean)]));
  k.rope = new THREE.CylinderGeometry(0.024, 0.024, 1, 6, 1, true).translate(0, 0.5, 0); k.wire = throughWater(new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.5, metalness: 0.4 }));
  k.burnt = throughWater(new THREE.MeshStandardMaterial({ color: 0x1d1b19, roughness: 0.95 })); // aircraft that have burnt out
  const skin = { jet: throughWater(new THREE.MeshStandardMaterial({ map: jetPaint(), vertexColors: true, roughness: 0.6 })), heli: throughWater(new THREE.MeshStandardMaterial({ map: airPaint('helicopter'), vertexColors: true, roughness: 0.6 })) };
  k.air = Object.fromEntries(['jet', 'heli'].map((n) => [n, Object.fromEntries(['near', 'far'].map((d) => { const l = []; f.air.getObjectByName(`${n}_${d}`).traverse((m) => m.isMesh && l.push([m.geometry, m.material.name === 'skin' ? skin[n] : k.many])); return [d, l]; }))]));
  k.under = Object.fromEntries(['jet', 'heli'].map((n) => [n, patchOf(k.air[n].near.map(([geo]) => geo), 26, 0.05 - STAND[n])])); for (const [n, o] of Object.entries(parts)) if (/^(cart_|fire_|forklift|crane)/.test(n)) o.add(patchUnder(o));
  k.tips = Object.fromEntries(['jet', 'heli'].map((n) => [n, n === 'heli' ? HELI_TIPS : tipsOf(k.air[n].near.map(([geo]) => geo))])); // the lamps of those that stand there, on the ends of their folded wings
  k.airLamps = PARKED.flatMap((p) => tipLamps(k.tips[p.kind]).map(([[x, y, z], c, s]) => [[p.x + x * Math.cos(p.h) - z * Math.sin(p.h), DECK + STAND[p.kind] + y, p.z + x * Math.sin(p.h) + z * Math.cos(p.h)], c, s]));
  kit = k;
}

export function createCarrier() {
  if (!kit) return standIn();
  const k = kit, g = new THREE.Group(), u = g.userData, hits = damageUniforms(shared.uTime), made = [], lights = createLamps(k.points, true), shining = shipLights(k.light, [lights]), power = { value: shining.zones }, holes = createHoles(k.skin); holes.geo.boundingSphere.radius = 200;
  const half = (cut) => {
    const own = { ...hits, uCut: { value: cut } }, o = new THREE.Group(), both = { side: THREE.DoubleSide }, steel = { vertexColors: true, roughness: 0.6, ...both };
    const mats = {
      hull: shipMaterial({ map: k.map, roughness: 0.6, ...both }, 'hull', own), steel: worn(shipMaterial(steel, 'steel', own), 'ship'), deck: paintDeck(shipMaterial({ roughness: 0.9, ...both }, 'steel', own), k.deckMap, 'ship'),
      glass: windows(shipMaterial({ color: 0x74868d, roughness: 0.06, metalness: 0.92, transparent: true, opacity: 0.42, depthWrite: false }, 'steel', own), power), inner: shipMaterial({ vertexColors: true, roughness: 0.85, ...both }, 'holds', own), lamps: lenses(shipMaterial({ ...steel, roughness: 0.16 }, 'steel', own), power),
      panes: windows(shipMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 'steel', own), power, true),
      stump: shipMaterial(steel, 'steel', { ...own, uStump: { value: 1 } }), hole: shipMaterial({ map: k.sheet, vertexColors: true, roughness: 0.7, ...both, transparent: true, forceSinglePass: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'steel', own),
    };
    const mesh = (geo, m) => { const x = new THREE.Mesh(geo, m); o.add(x); return x; }; mesh(k.body, mats.hull); mesh(k.deck, mats.deck); mesh(k.fittings, mats.steel);
    const inner = mesh(k.inner, mats.inner), stumps = mesh(k.stumps, mats.stump), marks = mesh(holes.geo, mats.hole), fine = mesh(k.fine, mats.steel), small = [mesh(k.details, mats.steel), mesh(k.glass, mats.glass), mesh(k.lamps, mats.lamps)], panes = mesh(k.glass, mats.panes), below = createHangar(k.air, own, power); if (below) o.add(below); inner.visible = stumps.visible = marks.visible = false;
    o.userData = { own, inner, stumps, marks, small, fine, panes, below }; made.push(...Object.values(mats)); return o;
  };
  // Moving parts keep the way they stand in the model, and turn from there
  const part = {}, set = (name, axis, a) => { const o = part[name]; o.quaternion.copy(o.userData.base).multiply(q4.setFromAxisAngle(axis, a)); };
  for (const [name, o] of Object.entries(k.parts)) { const c = o.clone(); c.userData = { base: o.quaternion.clone(), home: o.position.clone(), a: 0 }; part[name] = c; g.add(c); }
  const recess = [1, 2, 3, 4].map((n) => { const o = part['jbd' + n], r = o && createRecess(k.plain); if (!r) return null; r.position.copy(o.position); r.quaternion.copy(o.quaternion); g.add(r); return r; }).filter(Boolean);
  const loose = Object.keys(part).filter((n) => /^(cart_|fire_|forklift|crane|flag)/.test(n)); // vehicles and flags: parts that can move by themselves
  g.add(lights);
  // The aircraft that never fly, each kind near and far in one go
  const herd = []; let state = null;
  for (const kind of ['jet', 'heli']) for (const how of ['near', 'far', 'under']) for (const [geo, mat] of how === 'under' ? [[k.under[kind].geo, k.under[kind].mat]] : k.air[kind][how]) {
    const own = PARKED.map((p, i) => [p, i]).filter(([p]) => p.kind === kind), m = new THREE.InstancedMesh(geo, mat, own.length); m.frustumCulled = false; m.userData = { own, how }; if (how === 'under') m.renderOrder = 0.5; own.forEach((_, n) => { m.setMatrixAt(n, NONE); m.setColorAt(n, new THREE.Color(1, 1, 1)); }); herd.push(m); g.add(m);
  }
  const burnt = new Map(), rubble = []; // what is left of those that have burnt, and what lies about where something has
  const air = createLamps(k.airLamps, true), stood = PARKED.flatMap((p, i) => tipLamps(k.tips[p.kind]).map(() => i)); g.add(air);
  const ruins = new Map(), still = []; // what is left of the mounts, and of those that are no part by themselves the meshes, which go with their half of a broken ship
  let tail = null, cutAt = 999; const dress = () => { // who is there, who is burnt, and on which half of a broken ship
    for (const m of [...herd, ...(tail ?? [])]) { m.userData.own.forEach(([p, i], n) => { const s = state?.[i] ?? '1', here = (m.userData.how === 'under' ? s !== '-' : s === '1') && !u.taken?.has(i) && (p.z > cutAt) === !!m.userData.aft; m.setMatrixAt(n, here ? m4.makeRotationY(-p.h).setPosition(p.x, DECK + STAND[p.kind], p.z) : NONE); m.setColorAt(n, SOUND); }); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    PARKED.forEach((p, i) => { let o = burnt.get(i); if (state?.[i] !== '0' || u.taken?.has(i)) { if (o) o.visible = false; return; } if (!o) { o = new THREE.Mesh(wreckGeo(p.kind, i % WAYS, k.air[p.kind].near.map(([g]) => g), STAND[p.kind]), wreckMat()); o.position.set(p.x, DECK + STAND[p.kind], p.z); o.rotation.y = -p.h; burnt.set(i, o); } o.visible = true; (p.z > cutAt ? u.partAt(p.z) : u.fore).add(o); });
    air.userData.keep((_, n) => (state?.[stood[n]] ?? '1') === '1' && !u.taken?.has(stood[n])); air.userData.power({ x: 1, y: 1, z: 1, w: 1 }, [0, 0, 0]);
  };
  dress(); u.hangar = () => u.fore?.userData.below;
  breakable(g, hits, {
    half, wide: k.wide, sinks: SINKS.carrier, skin: k.skin,
    holed(list) { for (const n of [...WEAPONS, 'jbd1', 'jbd2', 'jbd3', 'jbd4', ...loose]) { const o = part[n], p = o.userData.home; if (list.some((h) => Math.hypot((p.x - h.x) * 0.55, p.y - h.y, (p.z - h.z) * 0.85) < h.w * 0.6)) { o.visible = false; o.userData.gone = true; } } }, // whatever stood where the hole is now has gone
    moved(aft, cut) { cutAt = cut; u.aft = aft; lain = '-'; for (const W of still) if (W.z > cut) aft.add(W.mesh); for (const o of Object.values(part)) (o.userData.home.z > cut ? aft : u.fore).add(o); for (const r of recess) (r.position.z > cut ? aft : u.fore).add(r); tail = herd.map((m) => { const c = new THREE.InstancedMesh(m.geometry, m.material, m.count); c.frustumCulled = false; c.userData = { ...m.userData, aft: true }; c.renderOrder = m.renderOrder; c.setColorAt(0, SOUND); aft.add(c); u.fore.add(m); return c; }); dress(); },
  });
  // Those that never fly, handed over to deckslide.js when the ship goes down: from then on they are not drawn here
  u.hand = () => { u.taken = new Set(); const out = []; PARKED.forEach((p, i) => { const s = state?.[i] ?? '-'; if (s === '-') return; u.taken.add(i); const o = new THREE.Group(); if (s === '0') o.add(new THREE.Mesh(wreckGeo(p.kind, i % WAYS, k.air[p.kind].near.map(([g]) => g), STAND[p.kind]), wreckMat())); else for (const [geo, mat] of k.air[p.kind].near) o.add(new THREE.Mesh(geo, mat === k.many ? k.plain : mat)); out.push([p, o]); }); dress(); return out; };
  // A burnt aircraft by itself, to go over the side
  u.husk = (kind) => { const o = new THREE.Group(); o.add(new THREE.Mesh(wreckGeo(kind, Math.floor(Math.random() * WAYS), k.air[kind].near.map(([g]) => g), STAND[kind]), wreckMat())); return o; };
  u.skin = u.steel = k.skin; u.closed = DECK - 1; u.wideAt = u.wide0 = k.wide; u.hull = HULL; u.hinge = { 1: { at: [24.9, 42.9, 90], over: 1.55, slow: 0.42 } };
  u.past = (x, y, z) => { // where smoke and fire come out of a fire inside the island
    if (y < DECK + 0.5 || y > 36 || x < ISLAND.x[0] || x > ISLAND.x[1] || z < ISLAND.z[0] || z > ISLAND.z[1]) return null; const gaps = [x - ISLAND.x[0], ISLAND.x[1] - x, z - ISLAND.z[0], ISLAND.z[1] - z], i = gaps.indexOf(Math.min(...gaps));
    return i < 2 ? [ISLAND.x[i] + (i ? 0.4 : -0.4), y, z] : [x, y, ISLAND.z[i - 2] + (i === 3 ? 0.4 : -0.4)];
  };
  // What has been torn off, and how each part looks now. Hands every piece that has just gone to `fell`, but not those that were gone when the ship came into sight
  let torn = null, looks = '', lain = '';
  const wrecked = (name, q, burst) => { // it goes up, and what is left of it stays where it is. burst: nothing when it was so before the ship came into sight
    if (ruins.has(name)) return; const [shape, kind, way] = MOUNTS[name], o = part[/^radar/.test(name) ? 'radar_' + name.at(-1) : name]; let W, turn = new THREE.Quaternion(), base;
    if (o) { if (o.userData.gone) return; W = ruin(o, shape, kind, way); turn.copy(o.quaternion); base = o.position.clone(); }
    else { const id = PIECES.find((p) => p[5] === name)[0], g2 = new THREE.Group(); hits.uGone.value[id] = 1; for (const x of k.pieces[id]) g2.add(new THREE.Mesh(x, k.plain)); W = mountWreck(shape, kind, g2, way); const m = new THREE.Mesh(W.stay, wreckMat()); base = new THREE.Vector3(); u.partAt(W.blast.z).add(m); still.push({ mesh: m, z: W.blast.z }); }
    ruins.set(name, W); if (burst) burst(W, W.blast.clone().applyQuaternion(turn).add(base), turn, base);
  };
  u.wreck = (q, fell, burst) => {
    const lying = (q.fs ?? []).filter((f) => Math.abs(f[1] - DECK - 0.5) < 1.6 && f[4] >= 0.4), mark = lying.map((f) => f[0] + ',' + f[2]).join(); if (mark !== lain) { lain = mark; while (rubble.length < lying.length) rubble.push(new THREE.Mesh(litter(), wreckMat())); rubble.forEach((o, i) => { const f = lying[i]; o.visible = !!f; if (!f) return; o.position.set(f[0], DECK, f[2]); o.rotation.y = f[0] * 3 + f[2]; u.partAt(f[2]).add(o); }); }
    holes.show(q); const now = q.tn ?? 0, fresh = torn === null ? 0 : now & ~torn, first = torn === null; torn = now;
    if (fresh || (first && now)) for (const [id, name] of Object.entries(TORN)) if (((now >> id) & 1) && !MOUNTS[name]) {
      const still = STILL.includes(+id), o = still ? null : part[name], was = !o || !o.userData.gone; if (still) hits.uGone.value[id] = 1; else { o.visible = false; o.userData.gone = true; } if (+id === 1) for (const n of Object.keys(part)) if (ALOFT.test(n)) { part[n].visible = false; part[n].userData.gone = true; }
      if (!((fresh >> id) & 1) || !was || !fell) continue;
      if (o) { const c = o.clone(); c.visible = true; c.traverse((m) => { if (m.isMesh) m.material = k.black; }); fell(+id, c, o.position.clone()); continue; }
      const g2 = new THREE.Group(), box = new THREE.Box3(), mine = damageUniforms(shared.uTime), s = shipMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }, 'steel', mine); made.push(s);
      for (const x of k.pieces[id]) g2.add(new THREE.Mesh(x, s)); if (+id === 1) for (const n of Object.keys(k.parts)) if (ALOFT.test(n)) { const c = part[n].clone(); c.visible = true; g2.add(c); } if (!g2.children.length) continue;
      box.setFromObject(g2); const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length(); mine.uLit.value = 1; mine.uFires.value[0].set(mid.x, box.min.y, mid.z, size * 0.5); fell(+id, g2, mid); // scorched where it broke
    }
    const pt = q.pt ?? 'whole'; if (pt !== looks) { looks = pt; for (const [name, o] of Object.entries(part)) { const i = NAMES.indexOf(/^(screw|rudder)\d/.test(name) ? name.slice(0, -1) + 's' : /^jbd|^shuttle/.test(name) ? 'cat' + name.at(-1) : /^wire/.test(name) ? 'wires' : /^radar_/.test(name) ? 'radar' + name.at(-1) : name), h = i < 0 || !q.pt ? 9 : +q.pt[i]; o.userData.dead = h === 0; if (/^screw/.test(name) || PLACES[name] || o.userData.ruin) continue; const m = h === 0 ? k.black : h < 5 ? k.sooty : k.plain; o.traverse((x) => { if (x.isMesh && !x.userData.patch) x.material = x.userData.top ? k.board : m; }); }
      if (q.pt) for (const name in MOUNTS) if (q.pt[NAMES.indexOf(name)] === '0') wrecked(name, q, first ? null : burst); }
  };
  const cars = Object.keys(PLACES), reach = (o, to, dt, rate) => o + (to - o) * Math.min(1, dt * rate);
  // `q`: what the host says. `far`: how far the camera is
  let hangs = false; u.hang = (dt) => { if (hangs) swing(part.crane, g.quaternion, dt); }; // after the sea has leaned her
  u.animate = (dt, q = {}, far = 0, camera = null) => {
    const near = within(u, far, NEAR), c = q.cvn, spin = (part.screw1.userData.a += dt * (q.v ?? 0) * 0.55);
    for (let i = 1; i <= 4; i++) { set('screw' + i, ON, i % 2 ? spin : -spin); part['screw' + i].visible = near; } for (const n of ['rudder1', 'rudder2']) set(n, UP, (q.ru ?? 0) * 0.6);
    for (const n of Object.keys(part)) if (/^radar_/.test(n) && !part[n].userData.dead && !q.lo) set(n, UP, (part[n].userData.a += dt * (n === 'radar_3' ? 1.1 : 2.4)));
    for (const n of WEAPONS) { const o = part[n].userData; turnBarrels(part[n], o, dt, far); if (o.want !== undefined && !o.dead) { const d = Math.atan2(Math.sin(o.want - o.a), Math.cos(o.want - o.a)); o.a += Math.sign(d) * Math.min(Math.abs(d), dt * (n[0] === 'c' ? 5 : 2.2)); set(n, UP, o.a); const gun = part[n].getObjectByName(n + '_gun'), k = dt * (n[0] === 'c' ? 2.5 : 1.2); if (gun) gun.rotation.z += Math.min(k, Math.max(-k, (o.up ?? 0) - gun.rotation.z)); } }
    if (c) {
      u.ropes(c.el); ELEVATORS.forEach((e, i) => { part[e.name].position.y = DECK + (HANGAR - DECK) * c.el[i]; });
      c.jb.forEach((on, i) => { const o = part[`jbd${i + 1}`]; if (o.userData.dead) return; const was = o.userData.a; o.userData.a = reach(was, on ? 0.92 : 0, dt, 2); if (Math.abs(was - o.userData.a) > 1e-5 || !o.userData.laid) { o.userData.laid = true; set(o.name, OVER, -o.userData.a); } });
      recess.forEach((r, i) => { const o = part[`jbd${i + 1}`]; r.userData.show(o.userData.a, !o.userData.gone); });
      if (c.pk !== state) { state = c.pk; dress(); }
    }
    u.rope.visible = far < 500 && !tail; for (const n of ['wire1', 'wire2', 'wire3', 'shuttle1', 'shuttle2', 'shuttle3', 'shuttle4', ...loose]) if (!part[n].userData.gone) part[n].visible = near;
    if (near) { for (const n of cars) { const o = part[n]; if (o.visible && o.parent === g) detail(o, !camera || o.getWorldPosition(v).distanceToSquared(camera) < DETAIL * DETAIL); } } hangs = near && !tail;
    for (const m of [...herd, ...(tail ?? [])]) m.visible = m.userData.how === 'under' ? far < 1200 : far < 4200 && (m.userData.how === 'near') === far < CLOSE;
    for (const o of [u.fore, tail?.[0]?.parent]) if (o?.userData.small) { for (const m of o.userData.small) m.visible = near; o.userData.fine.visible = within(o.userData, far, FINE); o.userData.panes.visible = near && evening(); o.userData.stumps.visible = !!q.tn; o.userData.marks.visible = near && !!(q.bh || q.ht); }
    shining.update(g, q, dt, far, camera ?? g.position); if (!tail) wantShade(g, hits.uGone, far); air.visible = far < 1800 && !tail && !q.lo;
  };
  // Turns a weapon towards something, and says where it fires from
  u.firing = (n) => { const o = part[`ciws${n + 1}`]?.userData; if (o) o.hot = 0.2; };
  const v = new THREE.Vector3(); u.aim = (name, to) => {
    const o = part[name]; g.updateMatrixWorld(true); const l = o.parent.worldToLocal(v.copy(to)).sub(o.position), e = o.userData; e.front ??= Math.atan2(-ON.clone().applyQuaternion(e.base).z, ON.clone().applyQuaternion(e.base).x); e.want = Math.atan2(-l.z, l.x) - e.front; e.up = Math.min(name[0] === 'c' ? 1.3 : 0.8, Math.max(-0.2, Math.atan2(l.y - 1.9, Math.hypot(l.x, l.z)) - (name[0] === 'c' ? TILT.rest : 0))); // its muzzle is along its own x
    return o.getObjectByName(name + '_muzzle').getWorldPosition(new THREE.Vector3());
  };
  { const m = new THREE.InstancedMesh(k.rope, k.wire, HELD.length); m.frustumCulled = false; g.add(m); let was = ''; u.ropes = (el) => { const now = el.join(); if (now === was) return; was = now; HELD.forEach((h, i) => { const top = DECK - 1.0, foot = DECK + (HANGAR - DECK) * el[h.n] - 1.9; m.setMatrixAt(i, m4.makeScale(1, Math.max(0.05, top - foot), 1).setPosition(h.x, foot, h.z)); }); m.instanceMatrix.needsUpdate = true; }; u.ropes([0, 0, 0]); u.rope = m; }
  u.part = part; u.dispose = () => { u.fore?.userData.below?.userData.dispose(); tail?.[0]?.parent?.userData.below?.userData.dispose(); shining.dispose(); lights.userData.dispose(); air.userData.dispose(); holes.dispose(); for (const m of made) m.dispose(); u.unbend(); for (const m of [...herd, ...(tail ?? [])]) m.dispose(); };
  return g;
}
const SOUND = new THREE.Color(1, 1, 1);
