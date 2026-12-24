// The fixed parts of the submarine: its skin, and everything bolted to it, merged into two meshes
// (hull fittings and sail) so that a boat with hundreds of details still draws in a few calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HULL_RADIUS, radiusAt } from './hull.js';
import { ICBM } from '../sim/constants.js';

const R = HULL_RADIUS;
import { addPodHousing } from './pod.js';

export const DECK = R * 0.965; // height of the flat walking deck
export const SAIL_Z = -14.5;
export const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function hullTexture() {
  const W = 4096, H = 2048, c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = W; c.height = H; b.width = W / 2; b.height = H / 2;
  const g = c.getContext('2d'), h = b.getContext('2d'), rnd = random(99);
  h.scale(0.5, 0.5);
  const X = (z) => ((z + 55) / 110) * W, Y = (a) => ((a / 6.28319 + 2) % 1) * H; // metres along the hull, angle round it
  g.fillStyle = '#292e32'; g.fillRect(0, 0, W, H);
  h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
  // Sound-absorbing tiles in brick courses, each slightly different, a few replaced, lifted or missing
  const tw = 36, th = 32;
  for (let y = 0, row = 0; y < H; y += th, row++) for (let x = row % 2 ? -tw / 2 : 0; x < W; x += tw) {
    const v = rnd(), s = 124 + rnd() * 9;
    g.fillStyle = v > 0.992 ? 'rgba(125,130,130,0.3)' : v > 0.985 ? 'rgba(0,0,0,0.4)' : v > 0.5 ? `rgba(255,255,255,${rnd() * 0.04})` : `rgba(0,0,0,${rnd() * 0.16})`;
    g.fillRect(x, y, tw, th);
    h.fillStyle = v > 0.985 ? '#5e5e5e' : `rgb(${s},${s},${s})`; h.fillRect(x, y, tw, th);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y, 1.4, th); g.fillRect(x, y, tw, 1.4);
    h.fillStyle = '#5c5c5c'; h.fillRect(x, y, 2.6, th); h.fillRect(x, y, tw, 2.6);
  }
  // Broad patches of older and newer coating
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '12,14,16' : '92,102,106'},${0.03 + rnd() * 0.07})`; g.fillRect(Math.floor((rnd() * W) / tw) * tw, Math.floor((rnd() * H) / th) * th, tw * (3 + Math.floor(rnd() * 16)), th * (2 + Math.floor(rnd() * 9))); }
  // Red-brown anti-fouling paint on the lower hull; the keel is at the middle of the texture
  const red = g.createLinearGradient(0, H * 0.293, 0, H * 0.707);
  red.addColorStop(0, 'rgba(82,34,27,0)'); red.addColorStop(0.012, 'rgba(82,34,27,0.93)'); red.addColorStop(0.988, 'rgba(82,34,27,0.93)'); red.addColorStop(1, 'rgba(82,34,27,0)');
  g.fillStyle = red; g.fillRect(0, H * 0.293, W, H * 0.414);
  // The smooth sonar dome at the bow
  const dome = X(-47.5);
  for (const [k, col] of [[g, 'rgba(36,40,43,0.86)'], [h, 'rgb(132,132,132)']]) { k.fillStyle = col; k.fillRect(0, 0, dome, H); }
  g.fillStyle = 'rgba(70,31,26,0.75)'; g.fillRect(0, H * 0.297, dome, H * 0.406);
  const line = (x, w, dark = 0.5) => { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(x, 0, w, H); h.fillStyle = '#4a4a4a'; h.fillRect(x, 0, w * 1.5, H); };
  line(dome, 5, 0.7);
  for (const z of [-39, -29.5, -8, 6.5, 19, 30, 38.4, 46]) line(X(z), 3); // joints between hull sections
  const slot = (z, a, w, t) => { g.fillStyle = 'rgba(3,4,5,0.92)'; g.fillRect(X(z), Y(a) - t / 2, w, t); h.fillStyle = '#1c1c1c'; h.fillRect(X(z), Y(a) - t / 2, w, t); g.fillStyle = 'rgba(160,165,160,0.14)'; g.fillRect(X(z), Y(a) + t / 2, w, 2); };
  const panel = (z, a, w, t, col = '0,0,0') => { for (const [k, s, n] of [[g, `rgba(${col},0.55)`, 2.5], [h, '#484848', 4]]) { k.strokeStyle = s; k.lineWidth = n; k.strokeRect(X(z), Y(a) - t / 2, w, t); } };
  for (const s of [-1, 1]) {
    for (let z = -33; z < 27; z += 1.15) slot(z, s * 1.02, 24, 9); // free-flood holes under the deck casing
    for (const z of [-44, -41.5, 27.5, 30.8, 34]) for (let i = 0; i < 5; i++) slot(z, s * (2.62 + i * 0.045), 62, 8); // ballast tank grates by the keel
    for (const z of [-24, -10, 3, 16]) panel(z, s * 1.25, 90, 120);
    for (const z of [-37, 9, 23]) panel(z, s * 0.62, 130, 80);
    slot(14, s * 1.95, 74, 46); slot(17, s * 1.95, 74, 46); // sea water intakes
    // Draught marks at bow and stern, clear of the bow openings
    g.fillStyle = 'rgba(205,208,200,0.8)'; g.font = '700 21px sans-serif'; g.textAlign = 'center';
    for (const z of [-40, 35]) for (let i = 0; i < 9; i++) { g.save(); g.translate(X(z), Y(s * (1.12 + i * 0.13))); g.rotate(s > 0 ? 0 : Math.PI); g.fillText(String(32 - i * 2), 0, 8); g.fillRect(16, -1, 14, 2.5); g.restore(); }
  }
  // Worn walkway and the safety rail let into the deck
  g.fillStyle = 'rgba(110,116,116,0.1)'; for (const a of [-0.13, 0.05]) g.fillRect(X(-34), Y(a) % H, X(29) - X(-34), H * 0.013);
  for (const a of [-0.2, 0.2]) slot(-4, a, X(29) - X(-4), 3.5);
  // Salt, slime and rust running down from the waterline and the holes
  for (let i = 0; i < 1900; i++) {
    const up = rnd() < 0.5, x = rnd() * W, len = 30 + rnd() * 240, y = up ? H * 0.293 - rnd() * 170 : H * 0.707 + rnd() * 170, v = rnd();
    const s = g.createLinearGradient(0, y, 0, y + (up ? len : -len)), col = v < 0.55 ? '150,160,150' : v < 0.93 ? '18,20,18' : '120,66,38';
    s.addColorStop(0, `rgba(${col},${0.04 + rnd() * 0.11})`); s.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = s; g.fillRect(x, Math.min(y, y + (up ? len : -len)), 1 + rnd() * 6, len);
  }
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bump]) { t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return { map, bump };
}

// Plain tiles that repeat, for everything that is not the hull itself
export function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), rnd = random(7);
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 64) { const v = Math.floor(205 + rnd() * 50); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 64, 64); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x, y, 2, 64); g.fillRect(x, y, 64, 2); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.12})`; g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 4, 20 + rnd() * 120); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function hullGeometry() {
  const seg = 96, rows = 230, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, z = t < 0.25 ? -55 + 16 * (t / 0.25) ** 2 : -39 + ((t - 0.25) / 0.75) * 89, r = radiusAt(z); // more rows in the rounded bow
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2; // 0 = top, half way = keel
      pos.push(Math.sin(a) * r, Math.min(Math.cos(a) * r, DECK), z);
      uv.push((z + 55) / 110, i / seg);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// A streamlined fin: rounded leading edge, sharp trailing edge, optionally tapering and swept
export function finGeometry({ chord, tip = chord, thick, span, sweep = 0, cap = 0.25, n = 14 }) {
  const outline = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) ** 1.6; outline.push([t, (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * 5]); }
  const loop = [...outline.map(([t, w]) => [t, w / 2]), ...outline.slice(1, -1).reverse().map(([t, w]) => [t, -w / 2])];
  const m = loop.length, levels = [[0, 1], [0.25, 1], [0.5, 1], [0.75, 1], [1 - cap * 0.25, 1], [1 - cap * 0.14, 0.95], [1 - cap * 0.06, 0.84], [1 - cap * 0.015, 0.68], [1, 0.5]];
  const pos = [], uv = [], idx = [];
  for (const [h, squeeze] of levels) {
    const c = chord + (tip - chord) * h;
    for (const [t, w] of loop) {
      const tt = 0.5 + (t - 0.5) * (0.4 + 0.6 * squeeze);
      pos.push(w * thick * squeeze * (c / chord), h * span, (tt - 0.5) * c + sweep * h);
      uv.push(t * chord * 0.2, h * span * 0.2);
    }
  }
  for (let l = 0; l < levels.length - 1; l++) for (let i = 0; i < m; i++) { const a = l * m + i, b = l * m + ((i + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); }
  const top = (levels.length - 1) * m;
  for (let i = 1; i < m - 1; i++) idx.push(top, top + i + 1, top + i, 0, i, i + 1); // closed at both ends
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---- collecting parts into one mesh ----------------------------------------
const COLORS = { plain: 0x24292d, dark: 0x101316, red: 0x4a211a, metal: 0x8a8d86, bronze: 0x8a6a3a, glass: 0x0a1216, white: 0xb4b8b2, zinc: 0x9aa0a0, rubber: 0x1b1f22,
  wall: 0x9c9f92, deck: 0x3c4246, machine: 0x5f7f74, lagging: 0xb9b3a0, pipe: 0x86603a, valve: 0x9a2a1e, weapon: 0x2f5a3c, cable: 0x15181a, bunk: 0x3a4f72, crate: 0x59636a, chrome: 0x50575b, mark: 0xb98d22, signal: 0xff2a1c, lamp: 0xffb060, screen: 0x49c8d8 };
const SHINE = { metal: 1, bronze: 1, zinc: 0.6, glass: 0.85, pipe: 0.7, lamp: 2, screen: 2, signal: 2, chrome: 1 };
export function collector() {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(), at = new THREE.Vector3();
  const add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one.set(sx, sy, sz)));
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3), shine = new Float32Array(p.count).fill(SHINE[color] ?? 0), c = new THREE.Color(COLORS[color]);
    for (let i = 0; i < p.count; i += 3) { // each face is tiled from the direction it looks
      const facing = (k) => Math.abs(k(i) + k(i + 1) + k(i + 2)) / 3, end = facing((j) => n.getZ(j)) > 0.75, flat = facing((j) => n.getY(j)) > 0.7;
      for (let j = i; j < i + 3; j++) { uv[j * 2] = (end ? p.getX(j) : p.getZ(j)) * 0.19; uv[j * 2 + 1] = (flat ? p.getX(j) : p.getY(j)) * 0.19; c.toArray(col, j * 3); }
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aShine', new THREE.BufferAttribute(shine, 1));
    parts.push(g);
  };
  return { add, done: () => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; } };
}
export const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, r2 = r, seg = 16) => new THREE.CylinderGeometry(r, r2, 1, seg), ring = (r, t, seg = 36) => new THREE.TorusGeometry(r, t, 8, seg);
export const HALF = Math.PI / 2;

// ---- the surfaces that things are fixed to ----------------------------------
// Each gives a point for a place along the boat, a place across it, and a height above the plating
const onDeck = (z, x, h) => [x, Math.min(DECK, Math.sqrt(Math.max(0, radiusAt(z) ** 2 - x * x))) + h, z];
const onSide = (z, a, h) => { const q = radiusAt(z) + h; return [Math.sin(a) * q, Math.cos(a) * q, z]; };
const SAIL = { chord: 15, tip: 14.4, thick: 6.1, span: 7.4, sweep: 0.25, cap: 0.3, n: 26 };
const sailHalf = (z, y) => { // half the width of the sail, `z` from its middle, `y` above the deck
  const h = (y + 0.2) / SAIL.span, c = SAIL.chord + (SAIL.tip - SAIL.chord) * h, t = Math.min(1, Math.max(0, (z - SAIL.sweep * h) / c + 0.5));
  return (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * 2.5 * SAIL.thick * (c / SAIL.chord);
};
const onSail = (s) => (z, y, h) => [s * (sailHalf(z, y) + h), DECK + y, SAIL_Z + z];

// A plate that follows the surface it lies on, with an edge that goes down into it, so that nothing can stand
// clear of the hull or show an underside. `du`, `dv`: half its size; `square`: 2 is round, more is squarer;
// `hollow`: the share left open in the middle
function plate(on, u, v, du, dv, lift, { square = 8, hollow = 0, seg = 32, rings = 3, sink = 0.12 } = {}) {
  const pos = [], idx = [], p = 2 / square, bend = (c) => Math.sign(c) * Math.abs(c) ** p;
  const loop = (k, h) => { for (let i = 0; i < seg; i++) { const a = ((i + 0.5) / seg) * Math.PI * 2; pos.push(...on(u + bend(Math.cos(a)) * du * k, v + bend(Math.sin(a)) * dv * k, h)); } };
  const strip = (j) => { for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg); } };
  let n = 0; const add = (k, h) => { loop(k, h); return n++; };
  if (hollow) { add(hollow, -sink); strip(add(hollow, lift) - 1); }
  for (let j = 0; j <= rings; j++) { const k = hollow + (1 - hollow) * (j / rings); if (j) strip(add(k, lift) - 1); else add(k, lift); }
  add(1, lift); strip(add(1, -sink) - 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// The hollow curve where the sail grows out of the deck
function sailFillet() {
  const line = [], n = 40, W = 1.35, H = 1.5, rows = 10, half = (z) => sailHalf(z, 0), end = SAIL.chord / 2;
  for (let i = 0; i <= n; i++) { const z = -end + SAIL.chord * (i / n) ** 1.7; line.push([half(z), z]); }
  const side = line.map(([x, z], i) => { // each point with the way out from the sail
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return i === 0 ? [x, z, 0, -1] : [x, z, (b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  for (let i = 1; i <= 6; i++) { const [x, z, nx, nz] = side[n], a0 = Math.atan2(nz, nx), a = a0 + (Math.PI / 2 - a0) * (i / 6); side.push([x * (1 - i / 6), z, Math.cos(a), Math.sin(a)]); }
  const all = [...side, ...side.slice(1, -1).reverse().map(([x, z, nx, nz]) => [-x, z, -nx, nz])], m = all.length, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const t = (j / rows) * HALF, out = W * (1 - Math.sin(t)), up = H * (1 - Math.cos(t));
    const lean = (up + 0.2) / SAIL.span, k = 1 + (SAIL.tip / SAIL.chord - 1) * lean, tuck = j === rows ? 0.05 : 0; // it meets the sail at its own height, and ends just inside it
    for (const [x, z, nx, nz] of all) pos.push(...onDeck(SAIL_Z + z * k + SAIL.sweep * lean + nz * (out - tuck), x * k + nx * (out - tuck), up - (j ? 0 : 0.1)));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + ((i + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// The level casing round the missile hatches, sloping down to the hull on both sides and at both ends
export const CASING = 0.05;
function hatchCasing() {
  const across = [-2.75, -2.6, -2.35, -2.1, -2.02, -1, 0, 1, 2.02, 2.1, 2.35, 2.6, 2.75], along = [-35.65, -35.5, -35.35, -33, -30, -27, -24, -23.62, -23.5, -23.4], pos = [], idx = [], w = across.length;
  for (const z of along) for (const x of across) {
    const [, y] = onDeck(z, x, 0), slope = Math.min(1, Math.max(0, (2.72 - Math.abs(x)) / 0.65)), end = Math.min(1, (z + 35.65) / 0.3, (-23.4 - z) / 0.2), k = Math.max(0, Math.min(1, end)) * slope;
    pos.push(x, y - 0.06 + (DECK + CASING - y + 0.06) * k, z);
  }
  for (let j = 0; j < along.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// The hump over the ballistic missile bays: a flat top with sloping sides that run down into the hull
export const HUMP = { from: 11.55, to: 17.95, top: 0.36 };
function hump() {
  const n = 40, half = 2.2, slope = 0.5, pos = [], idx = [], along = [], across = [];
  for (const s of [0, 0.35, 0.7, 1]) along.push(HUMP.from + s * slope, HUMP.to - s * slope);
  for (let i = 1; i < n; i++) along.push(HUMP.from + slope + (i / n) * (HUMP.to - HUMP.from - 2 * slope));
  for (const s of [0, 0.35, 0.7, 1]) across.push(-half + s * slope, half - s * slope);
  for (let i = 1; i < 24; i++) across.push(-half + slope + (i / 24) * 2 * (half - slope));
  for (const l of [along, across]) l.sort((a, b) => a - b);
  const w = across.length;
  for (const z of along) for (const x of across) {
    const [, y] = onDeck(z, x, 0), k = Math.min(1, (z - HUMP.from) / slope, (HUMP.to - z) / slope) * Math.min(1, (half - Math.abs(x)) / slope);
    pos.push(x, y - 0.06 + (DECK + HUMP.top - y + 0.06) * Math.max(0, k), z);
  }
  for (let j = 0; j < along.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// The door of a bay. It lies about its hinge, which is on the starboard side
export const HINGE = 1.5;
export function buildBayDoor() {
  const { add, done } = collector(), r = 1.32, turn = (l) => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y)), 56);
  add(turn([[0.001, -0.1], [r - 0.16, -0.1], [r - 0.06, -0.06], [r, 0], [r, 0.09], [r - 0.05, 0.15], [r - 0.3, 0.2], [0.5, 0.235], [0.001, 0.24]]), 'plain', -HINGE, 0, 0);
  add(ring(r - 0.13, 0.05, 56), 'rubber', -HINGE, -0.1, 0, HALF); // its seal
  add(ring(0.98, 0.016, 48), 'dark', -HINGE, 0.215, 0, HALF);
  for (const a of [0, HALF]) add(box, 'dark', -HINGE, -0.13, 0, 0, a, 0, 2, 0.12, 0.14); // stiffened underneath
  for (const z of [-0.42, 0.42]) { add(box, 'plain', -0.32, 0.14, z, 0, 0, -0.12, 0.85, 0.16, 0.2); add(tube(0.12, 0.12, 14), 'metal', 0, 0.05, z, HALF, 0, 0, 1, 0.3, 1); } // hinge arms
  for (const [x, z] of [[-0.7, 0.7], [-0.7, -0.7], [0.55, 0.85], [0.55, -0.85]]) add(ring(0.07, 0.018, 12), 'metal', -HINGE + x, 0.21, z);
  return done();
}
// What shows once the door is open: a deep tube with its rings and lamps, and the cover over the missile
export function buildBayTube() {
  const { add, done } = collector(), r = ICBM.bore + 0.02, wall = new THREE.CylinderGeometry(r, r, 8, 48, 1, true);
  wall.index.array.reverse(); wall.computeVertexNormals();
  add(wall, 'dark', 0, -4, 0);
  add(new THREE.CircleGeometry(r, 40), 'rubber', 0, -7.98, 0, -HALF);
  for (const y of [-0.5, -1.9, -3.3, -4.7, -6.1]) add(ring(r - 0.02, 0.05, 48), 'metal', 0, y, 0, HALF);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28319 + 0.2; add(box, 'metal', Math.sin(a) * (r - 0.05), -3.9, Math.cos(a) * (r - 0.05), 0, a, 0, 0.09, 7.6, 0.07); }
  return done();
}

export function buildSail() {
  const { add, done } = collector(), Z = SAIL_Z, top = DECK + 7.2;
  add(finGeometry(SAIL), 'plain', 0, DECK - 0.2, Z);
  add(sailFillet(), 'plain');
  add(box, 'dark', 0, top - 0.08, Z - 3.4, 0, 0, 0, 1.45, 0.3, 2.4); // bridge cockpit
  add(box, 'plain', 0, top + 0.08, Z - 4.75, 0, 0, 0, 1.5, 0.5, 0.14);
  add(box, 'glass', 0, top + 0.42, Z - 4.8, -0.35, 0, 0, 1.3, 0.42, 0.05);
  for (const s of [-1, 1]) {
    const on = onSail(s);
    for (let i = 0; i < 2; i++) add(plate(on, -5.6 + i * 0.95, 6.1, 0.36, 0.18, 0.03), 'glass');
    add(plate(on, -1.4, 2.5, 0.52, 0.98, 0.05), 'plain'); add(plate(on, -1.4, 2.5, 0.42, 0.88, 0.07), 'dark'); // access door in its frame
    add(plate(on, -0.4, 4.9, 0.2, 0.2, 0.06, { square: 2 }), 'glass'); // side light
    for (let i = 0; i < 6; i++) add(plate(on, 1.3, 2.8 + i * 0.6, 0.21, 0.03, 0.09, { rings: 1, seg: 16 }), 'metal'); // rungs
    for (let i = 0; i < 4; i++) add(plate(on, 3.6, 2 + i * 0.35, 0.75, 0.065, 0.02), 'dark'); // drains
  }
  // Doors over the masts
  for (const [x, z, w, l] of [[0, -1.15, 0.9, 0.9], [0.42, 0.3, 0.7, 0.8], [-0.42, 0.6, 0.75, 0.9], [0, 2, 1, 1.1], [0.3, 3.2, 0.5, 0.6]]) { add(box, 'dark', x, top + 0.0, Z + z, 0, 0, 0, w, 0.1, l); add(box, 'plain', x, top + 0.03, Z + z, 0, 0, 0, w * 0.86, 0.1, l * 0.88); }
  return done();
}

export function buildFittings() {
  const { add, done } = collector(), onHull = (z, a, h = 0) => onSide(z, a, h), TOP = DECK + CASING;
  add(hatchCasing(), 'plain');
  // Twelve vertical launch hatches forward of the sail, each with a rim, hinge and lifting eye
  for (let i = 0; i < 12; i++) {
    const x = i % 2 ? 0.93 : -0.93, z = -24.6 - Math.floor(i / 2) * 1.95;
    add(tube(0.9, 0.96, 40), 'dark', x, TOP - 0.08, z, 0, 0, 0, 1, 0.26, 1);
    add(tube(0.77, 0.8, 40), 'plain', x, TOP - 0.03, z, 0, 0, 0, 1, 0.26, 1);
    add(ring(0.84, 0.03, 40), 'rubber', x, TOP + 0.07, z, HALF);
    add(box, 'plain', x + Math.sign(x) * 0.9, TOP + 0.02, z, 0, 0, 0, 0.24, 0.16, 0.5);
    add(ring(0.08, 0.02, 12), 'metal', x, TOP + 0.13, z);
  }
  // Six small hatches aft of the sail for the anti-missile missiles, in a low frame
  add(plate(onDeck, 9.3, 0, 2.15, 1.12, 0.05, { square: 8, rings: 4 }), 'plain');
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? 0.5 : -0.5, z = 8 + Math.floor(i / 2) * 1.3, y = onDeck(z, x, 0.05)[1];
    add(tube(0.4, 0.43, 32), 'dark', x, y, z, 0, 0, 0, 1, 0.1, 1); add(tube(0.33, 0.35, 32), 'plain', x, y + 0.03, z, 0, 0, 0, 1, 0.12, 1);
    add(box, 'metal', x + Math.sign(x) * 0.41, y + 0.05, z, 0, 0, 0, 0.12, 0.08, 0.22);
  }
  // The two bays for ballistic missiles further aft, on a hump of their own
  add(hump(), 'plain');
  for (const z of ICBM.bays) {
    const y = DECK + HUMP.top;
    add(ring(1.36, 0.045, 60), 'dark', 0, y + 0.01, z, HALF); // the seat the door closes on
    for (const s of [-0.42, 0.42]) add(box, 'dark', HINGE + 0.06, y - 0.02, z + s, 0, 0, 0, 0.3, 0.16, 0.42);
    add(box, 'metal', -1.5, y + 0.02, z, 0, 0, 0, 0.14, 0.1, 0.3); // latch
  }
  // Escape hatches with the white rescue ring, and the weapon loading hatch
  for (const z of [2, 21]) {
    add(tube(0.78, 0.86, 36), 'plain', 0, DECK + 0.06, z, 0, 0, 0, 1, 0.22, 1);
    add(ring(0.8, 0.05), 'dark', 0, DECK + 0.13, z, HALF); add(plate(onDeck, z, 0, 1.42, 1.42, 0.02, { square: 2, hollow: 0.88, seg: 56, rings: 1 }), 'white');
    add(tube(0.14, 0.14, 12), 'metal', 0, DECK + 0.2, z, 0, 0, 0, 1, 0.12, 1);
    for (let i = 0; i < 4; i++) { const a = i * HALF + 0.785; add(tube(0.07, 0.07, 8), 'metal', Math.sin(a) * 1.6, onDeck(z + Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.03)[1], z + Math.cos(a) * 1.6, 0, 0, 0, 1, 0.12, 1); }
  }
  add(plate(onDeck, -37.05, 0, 1.25, 0.58, 0.03), 'dark'); add(plate(onDeck, -37.05, 0, 1.17, 0.5, 0.06), 'plain');
  addPodHousing(add);
  // Retracting cleats, the capstan and deck lights
  for (const z of [-40.2, -5.5, 8, 18.7, 34]) for (const s of [-1, 1]) {
    const y = onDeck(z, 1.7, 0)[1];
    add(plate(onDeck, z, s * 1.7, 0.55, 0.21, 0.03), 'dark');
    for (const d of [-0.25, 0.25]) add(tube(0.06, 0.07, 10), 'metal', s * 1.7, y + 0.08, z + d, 0, 0, 0, 1, 0.2, 1);
    add(tube(0.055, 0.055, 10), 'metal', s * 1.7, y + 0.18, z, HALF, 0, 0, 1, 0.9, 1);
  }
  add(tube(0.3, 0.36, 20), 'metal', 0, DECK + 0.12, -40.6, 0, 0, 0, 1, 0.3, 1);
  for (const z of [-39.3, -4.6, 33.5]) add(new THREE.SphereGeometry(0.12, 12, 8), 'glass', ...onDeck(z, 0, 0.03));
  for (const s of [-1, 1]) {
    // Wide flank arrays: a low housing that follows the hull, with seven sonar tiles on it
    for (const z of [-27, -9, 9]) {
      add(plate(onSide, z, s * 1.66, 3.7, 0.15, 0.13, { square: 7, seg: 48, rings: 5 }), 'plain');
      for (let i = -3; i <= 3; i++) add(plate(onSide, z + i * 0.95, s * 1.66, 0.42, 0.115, 0.17, { square: 12 }), 'rubber');
    }
    // Torpedo tube shutters, two a side, lying in the curve of the bow, above the SeaScan's opening
    for (const a of [1.19, 1.5]) { add(plate(onSide, -43.6, s * a, 1.35, 0.125, 0.02, { square: 2.6, seg: 48, rings: 5 }), 'dark'); add(plate(onSide, -43.6, s * a, 1.22, 0.105, 0.035, { square: 2.6, seg: 48, rings: 5 }), 'rubber'); }
    // Sacrificial zinc blocks and water scoops towards the stern
    for (let z = 31; z < 47; z += 1.7) add(plate(onSide, z, s * 2.35, 0.28, 0.022, 0.06, { rings: 1, seg: 16 }), 'zinc');
    const q = onHull(22, s * 2.25, 0.05); add(new THREE.CapsuleGeometry(0.42, 1.6, 6, 16), 'red', q[0], q[1], q[2], HALF, 0, 0, 1, 1, 0.8);
  }
  // The long tube for the towed array, running aft along the shoulder
  { const a = 0.5, y = Math.cos(a) * R, x = Math.sin(a) * R; add(new THREE.CapsuleGeometry(0.3, 40, 6, 14), 'plain', x - 0.1, y - 0.04, -2, HALF); for (let z = -18; z < 18; z += 4) add(tube(0.35, 0.35, 14), 'dark', x - 0.1, y - 0.04, z, HALF, 0, 0, 1, 0.12, 1); }
  // Fixed roots of the tail, the end plates and their array dispensers
  for (const [ang, col] of [[0, 'plain'], [HALF, 'plain'], [Math.PI, 'red'], [-HALF, 'plain']]) add(finGeometry({ chord: 4.4, tip: 3.6, thick: 1.0, span: 2.6, sweep: 0.5, cap: 0.05, n: 18 }), col, -Math.sin(ang) * 1.5, Math.cos(ang) * 1.5, 39.7, 0, 0, ang);
  for (const s of [-1, 1]) {
    for (const up of [0, Math.PI]) add(finGeometry({ chord: 4.4, tip: 3.6, thick: 0.6, span: 1.85, sweep: 0.3, n: 18 }), 'plain', s * 7.95, 0, 43.5, 0, 0, up);
    add(new THREE.CapsuleGeometry(0.21, 4.2, 6, 14), 'plain', s * 7.95, 0, 43.9, HALF); add(tube(0.12, 0.2, 14), 'dark', s * 7.95, 0, 46.4, HALF, 0, 0, 1, 0.4, 1);
  }
  // The hull's end closes in to the rotor's hub
  add(new THREE.LatheGeometry([[0.76, 51.2], [0.95, 50.95], [1.4, 50.55], [1.8, 50.2], [radiusAt(49.9), 49.9]].map(([q, z]) => new THREE.Vector2(q, z)), 48), 'plain', 0, 0, 0, HALF);
  // Pump-jet duct with a real aerofoil section, stator vanes and guards
  const duct = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; duct.push([2.98 - 0.62 * t ** 1.6 + 0.34 * Math.sqrt(t) * (1 - t) * 1.3, 48.7 + 5.7 * t]); }
  for (let i = 24; i >= 0; i--) { const t = i / 24; duct.push([2.98 - 0.66 * t ** 1.4 - 0.3 * Math.sqrt(t) * (1 - t), 48.7 + 5.7 * t]); }
  add(new THREE.LatheGeometry(duct.map(([r, z]) => new THREE.Vector2(r, z)), 72), 'plain', 0, 0, 0, HALF);
  add(ring(2.36, 0.05, 64), 'metal', 0, 0, 54.38); add(ring(3.03, 0.05, 64), 'dark', 0, 0, 50.4);
  const vane = finGeometry({ chord: 1.9, tip: 1.6, thick: 0.16, span: 2.35, cap: 0.02, n: 10 });
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.28319; add(vane, 'plain', -Math.sin(a) * 0.6, Math.cos(a) * 0.6, 49.7, 0, 0, a); }
  return done();
}

// One mesh for the rotor: a hub and swept, twisted blades
export function buildRotor() {
  const { add, done } = collector(), n = 11, S = 7;
  const spin = [[0.001, 3.3], [0.12, 3.15], [0.36, 2.3], [0.58, 1.3], [0.74, 0.3], [0.8, -0.7], [0.82, -1.2]].map(([r, z]) => new THREE.Vector2(r, z));
  add(new THREE.LatheGeometry(spin.reverse(), 36), 'bronze', 0, 0, 0, HALF);
  const pos = [], idx = [];
  for (let i = 0; i <= S; i++) {
    const t = i / S, r = 0.7 + 1.62 * t, twist = 1.05 - 0.5 * t, chord = 0.62 + 0.5 * Math.sin(t * 2.6) - 0.1 * t, skew = 0.55 * t * t;
    for (const [u, w] of [[-0.5, 0], [-0.2, 0.06], [0.2, 0.05], [0.5, 0], [0.2, -0.05], [-0.2, -0.06]]) {
      const a = (u * chord * Math.cos(twist) - w * Math.sin(twist)) / r + skew, z = u * chord * Math.sin(twist) + w * Math.cos(twist);
      pos.push(Math.sin(a) * r, Math.cos(a) * r, z);
    }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < 6; j++) { const a = i * 6 + j, b = i * 6 + ((j + 1) % 6); idx.push(a, b, a + 6, b, b + 6, a + 6); }
  for (let j = 1; j < 5; j++) idx.push(S * 6, S * 6 + j, S * 6 + j + 1);
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); blade.setIndex(idx); blade.computeVertexNormals();
  for (let i = 0; i < n; i++) add(blade, 'bronze', 0, 0, 0, 0, 0, (i / n) * 6.28319);
  return done();
}

// Raised masts: two camera masts, snorkel, radio and radar, each with its own head
export function buildMasts() {
  const { add, done } = collector();
  const mast = (x, z, r, h) => { add(finGeometry({ chord: r * 5, thick: r * 2.6, span: h, cap: 0.05, n: 8 }), 'plain', x, -5, z); return h - 5; };
  for (const [x, z, h] of [[0, -15.65, 6.2], [0.42, -14.2, 7.2]]) { const y = mast(x, z, 0.17, h); add(tube(0.23, 0.2, 20), 'plain', x, y + 0.3, z, 0, 0, 0, 1, 0.7, 1); add(new THREE.SphereGeometry(0.23, 20, 10), 'plain', x, y + 0.65, z); add(box, 'glass', x, y + 0.42, z - 0.2, 0, 0, 0, 0.24, 0.26, 0.1); add(tube(0.025, 0.04, 8), 'metal', x, y + 1.1, z, 0, 0, 0, 1, 0.6, 1); }
  { const y = mast(-0.42, -13.9, 0.24, 5.2); add(tube(0.38, 0.34, 20), 'dark', -0.42, y + 0.25, -13.9, 0, 0, 0, 1, 0.8, 1); add(tube(0.42, 0.42, 20), 'plain', -0.42, y + 0.7, -13.9, 0, 0, 0, 1, 0.12, 1); }
  { const y = mast(0, -12.5, 0.26, 4.4); add(box, 'plain', 0, y + 0.25, -12.5, 0, 0.5, 0, 2.0, 0.34, 0.24); }
  { const y = mast(0.3, -11.3, 0.12, 6.4); add(tube(0.03, 0.05, 8), 'white', 0.3, y + 0.9, -11.3, 0, 0, 0, 1, 1.8, 1); add(new THREE.SphereGeometry(0.17, 16, 10), 'white', 0.3, y + 0.05, -11.3); }
  return done();
}

// What hangs out of a hull that has broken in two: torn pipes, cables, stringers and strips of deck.
// `s` is the way the open end faces along the hull.
export function buildLooseEnds(z, s, seed = 5) {
  const { add, done } = collector(), rnd = random(seed * 7919 + 13), r = radiusAt(z) * 0.93, back = z - s * 4;
  for (const f of [0.36, -0.28]) { // deck plates bent down at the break, no two alike
    const y = f * r, w = Math.sqrt(r * r - y * y) * 1.7;
    for (let i = 0; i < 9; i++) { const l = 1.6 + rnd() * rnd() * 4.5, t = s * (0.08 + rnd() * 0.5); add(box, rnd() < 0.7 ? 'cable' : 'plain', (i - 4 + rnd() * 0.5) * w * 0.115, y - 0.2 - Math.abs(Math.sin(t)) * l * 0.5, back + (s * l) / 2, t, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.6, w * (0.04 + rnd() * 0.08), 0.06, l); }
  }
  for (let i = 0; i < 44; i++) { const a = rnd() * 6.28, q = r * (0.35 + rnd() * 0.58), l = 2.5 + rnd() * 5, w = 0.025 + rnd() ** 3 * 0.15; add(tube(w, w, 7), ['cable', 'cable', 'dark', 'plain', 'pipe'][i % 5], Math.sin(a) * q, Math.cos(a) * q, back + (s * l) / 2, HALF + (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7, 1, l, 1); }
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28319, l = 2.5 + rnd() * 4; add(box, 'dark', Math.sin(a) * r * 0.985, Math.cos(a) * r * 0.985, back + (s * l) / 2, 0, 0, -a, 0.12, 0.3, l); }
  return done();
}
