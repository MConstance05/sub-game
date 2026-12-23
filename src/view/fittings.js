// The fixed parts of the submarine: its skin, and everything bolted to it, merged into two meshes
// (hull fittings and sail) so that a boat with hundreds of details still draws in a few calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HULL_RADIUS, radiusAt } from './hull.js';

const R = HULL_RADIUS;
export const DECK = R * 0.965; // height of the flat walking deck
export const SAIL_Z = -14.5;
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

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
    for (const z of [-24, -10, 3, 16]) panel(z, s * 1.35, 90, 120);
    for (const z of [-37, 9, 23]) panel(z, s * 0.62, 130, 80);
    slot(14, s * 1.95, 74, 46); slot(17, s * 1.95, 74, 46); // sea water intakes
    // Draught marks at bow and stern
    g.fillStyle = 'rgba(205,208,200,0.8)'; g.font = '700 21px sans-serif'; g.textAlign = 'center';
    for (const z of [-45.6, 35]) for (let i = 0; i < 9; i++) { g.save(); g.translate(X(z), Y(s * (1.12 + i * 0.13))); g.rotate(s > 0 ? 0 : Math.PI); g.fillText(String(32 - i * 2), 0, 8); g.fillRect(16, -1, 14, 2.5); g.restore(); }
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
  for (let i = 1; i < m - 1; i++) idx.push(top, top + i + 1, top + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---- collecting parts into one mesh ----------------------------------------
const COLORS = { plain: 0x24292d, dark: 0x101316, red: 0x4a211a, metal: 0x8a8d86, bronze: 0x8a6a3a, glass: 0x0a1216, white: 0xb4b8b2, zinc: 0x9aa0a0, rubber: 0x1b1f22 };
const SHINE = { metal: 1, bronze: 1, zinc: 0.6, glass: 0.85 };
function collector() {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(), at = new THREE.Vector3();
  const add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one.set(sx, sy, sz)));
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3), shine = new Float32Array(p.count).fill(SHINE[color] ?? 0), c = new THREE.Color(COLORS[color]);
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getY(i)) > 0.7 ? p.getX(i) : p.getY(i);
      uv[i * 2] = p.getZ(i) * 0.19; uv[i * 2 + 1] = side * 0.19;
      c.toArray(col, i * 3);
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aShine', new THREE.BufferAttribute(shine, 1));
    parts.push(g);
  };
  return { add, done: () => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; } };
}
const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, r2 = r, seg = 16) => new THREE.CylinderGeometry(r, r2, 1, seg), ring = (r, t, seg = 36) => new THREE.TorusGeometry(r, t, 8, seg);
const HALF = Math.PI / 2;

export function buildSail() {
  const { add, done } = collector(), Z = SAIL_Z, top = DECK + 7.2;
  add(finGeometry({ chord: 15, tip: 14.4, thick: 3.05, span: 7.4, sweep: 0.25, cap: 0.3, n: 26 }), 'plain', 0, DECK - 0.2, Z);
  // The curved fairing where the sail meets the deck, longest at the front
  [[19.5, 5.4, 0.75], [18, 4.3, 1.25], [16.8, 3.65, 1.9]].forEach(([chord, thick, span]) => add(finGeometry({ chord, tip: chord * 0.88, thick, span, cap: 1, n: 20 }), 'plain', 0, DECK - 0.35, Z - (chord - 15) * 0.32));
  add(box, 'dark', 0, top - 0.08, Z - 3.4, 0, 0, 0, 1.45, 0.3, 2.4); // bridge cockpit
  add(box, 'plain', 0, top + 0.08, Z - 4.75, 0, 0, 0, 1.5, 0.5, 0.14);
  add(box, 'glass', 0, top + 0.42, Z - 4.8, -0.35, 0, 0, 1.3, 0.42, 0.05);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) add(box, 'glass', s * (0.98 + i * 0.22), top - 1.0, Z - 5.85 + i * 0.95, 0, s * 0.18, 0, 0.12, 0.36, 0.7);
    add(box, 'dark', s * 1.5, DECK + 1.5, Z - 1.4, 0, 0, s * 0.02, 0.06, 1.75, 0.85); // access door, with its frame
    for (const [dy, dz, h, w] of [[0.9, 0, 0.08, 1.0], [-0.9, 0, 0.08, 1.0], [0, 0.46, 1.8, 0.08], [0, -0.46, 1.8, 0.08]]) add(box, 'plain', s * 1.53, DECK + 1.5 + dy, Z - 1.4 + dz, 0, 0, 0, 0.1, h, w);
    add(tube(0.17, 0.17, 14), 'glass', s * 1.42, DECK + 4.9, Z - 0.4, 0, 0, HALF, 1, 0.24, 1); // side light
    for (let i = 0; i < 6; i++) add(box, 'metal', s * 1.45, DECK + 2.8 + i * 0.6, Z + 1.3, 0, 0, 0, 0.12, 0.05, 0.42); // rungs
    for (let i = 0; i < 4; i++) add(box, 'dark', s * (1.38 - i * 0.05), DECK + 1 + i * 0.35, Z + 3.6, 0, -s * 0.09, 0, 0.08, 0.13, 1.5); // drains
  }
  // Doors over the masts
  for (const [x, z, w, l] of [[0, -1.15, 0.9, 0.9], [0.42, 0.3, 0.7, 0.8], [-0.42, 0.6, 0.75, 0.9], [0, 2, 1, 1.1], [0.3, 3.2, 0.5, 0.6]]) { add(box, 'dark', x, top + 0.0, Z + z, 0, 0, 0, w, 0.1, l); add(box, 'plain', x, top + 0.03, Z + z, 0, 0, 0, w * 0.86, 0.1, l * 0.88); }
  return done();
}

export function buildFittings() {
  const { add, done } = collector(), onHull = (z, a, h = 0) => { const r = radiusAt(z) + h; return [Math.sin(a) * r, Math.cos(a) * r, z]; };
  // Twelve vertical launch hatches forward of the sail, each with a rim, hinge and lifting eye
  for (let i = 0; i < 12; i++) {
    const x = i % 2 ? 0.93 : -0.93, z = -24.6 - Math.floor(i / 2) * 1.95;
    add(tube(0.9, 0.96, 40), 'dark', x, DECK - 0.08, z, 0, 0, 0, 1, 0.26, 1);
    add(tube(0.77, 0.8, 40), 'plain', x, DECK - 0.03, z, 0, 0, 0, 1, 0.26, 1);
    add(ring(0.84, 0.03, 40), 'rubber', x, DECK + 0.07, z, HALF);
    add(box, 'plain', x + Math.sign(x) * 0.92, DECK + 0.02, z, 0, 0, 0, 0.3, 0.16, 0.5);
    add(ring(0.08, 0.02, 12), 'metal', x, DECK + 0.13, z);
  }
  // Escape hatches with the white rescue ring, and the weapon loading hatch
  for (const z of [2, 21]) {
    add(tube(0.78, 0.86, 36), 'plain', 0, DECK + 0.06, z, 0, 0, 0, 1, 0.22, 1);
    add(ring(0.8, 0.05), 'dark', 0, DECK + 0.13, z, HALF); add(new THREE.RingGeometry(1.25, 1.42, 48), 'white', 0, DECK + 0.02, z, -HALF);
    add(tube(0.14, 0.14, 12), 'metal', 0, DECK + 0.2, z, 0, 0, 0, 1, 0.12, 1);
    for (let i = 0; i < 4; i++) { const a = i * HALF + 0.785; add(tube(0.07, 0.07, 8), 'metal', Math.sin(a) * 1.6, DECK + 0.05, z + Math.cos(a) * 1.6, 0, 0, 0, 1, 0.12, 1); }
  }
  add(box, 'dark', 0, DECK - 0.03, -37, 0.03, 0, 0, 1.15, 0.12, 2.6); add(box, 'plain', 0, DECK + 0.0, -37, 0.03, 0, 0, 1.0, 0.12, 2.45);
  // Retracting cleats, the capstan and deck lights
  for (const z of [-40.2, -5.5, 8, 14.5, 27]) for (const s of [-1, 1]) {
    const y = z < -39 || z > 17 ? Math.min(DECK, Math.sqrt(Math.max(0, radiusAt(z) ** 2 - 1.75 ** 2))) : DECK;
    add(box, 'dark', s * 1.7, y - 0.02, z, 0, 0, 0, 0.42, 0.06, 1.1);
    for (const d of [-0.25, 0.25]) add(tube(0.06, 0.07, 10), 'metal', s * 1.7, y + 0.08, z + d, 0, 0, 0, 1, 0.2, 1);
    add(tube(0.055, 0.055, 10), 'metal', s * 1.7, y + 0.18, z, HALF, 0, 0, 1, 0.9, 1);
  }
  add(tube(0.3, 0.36, 20), 'metal', 0, DECK + 0.12, -40.6, 0, 0, 0, 1, 0.3, 1);
  for (const z of [-22.5, -5.8, 29]) add(new THREE.SphereGeometry(0.12, 12, 8), 'glass', 0, DECK - (z > 17 ? DECK - Math.min(DECK, radiusAt(z)) : 0) + 0.04, z);
  // The chin array under the bow, seen as a faired bulge
  add(new THREE.SphereGeometry(1, 40, 20), 'red', 0, -3.6, -46.2, 0.12, 0, 0, 1.9, 1.35, 4.2);
  for (const s of [-1, 1]) {
    // Wide flank arrays in raised frames
    for (const z of [-27, -1.5, 14]) {
      const y = -0.75, x = Math.sqrt(R * R - y * y) - 0.02;
      add(new THREE.CapsuleGeometry(1, 5.6, 6, 24), 'plain', s * (x - 0.12), y, z, HALF, 0, s * 0.13, 0.42, 1.12, 1.35);
      for (let i = -3; i <= 3; i++) add(box, 'rubber', s * (x + 0.27), y - 0.02, z + i * 0.95, 0, 0, s * 0.13, 0.05, 1.75, 0.8);
    }
    // Torpedo tube shutters, two a side, set into the curve of the bow
    for (const a of [1.38, 1.85]) {
      const p = onHull(-43.2, s * a, 0.0), k = new THREE.Vector3(p[0], p[1], 0).normalize();
      const yaw = Math.atan2(k.x, -0.42), len = Math.hypot(k.x, 0.42);
      add(new THREE.RingGeometry(0.5, 0.62, 32), 'dark', p[0] * 1.012, p[1] * 1.012, p[2] - 0.05, -Math.atan2(k.y, len) * 1, yaw, 0, 1, 1.25, 1);
      add(new THREE.CircleGeometry(0.5, 32), 'rubber', p[0] * 1.01, p[1] * 1.01, p[2] - 0.05, -Math.atan2(k.y, len) * 1, yaw, 0, 1, 1.25, 1);
    }
    // Sacrificial zinc blocks and water scoops towards the stern
    for (let z = 31; z < 47; z += 1.7) { const p = onHull(z, s * 2.35, 0.02); add(box, 'zinc', p[0], p[1], p[2], -0.12, 0, -s * 2.35, 0.16, 0.09, 0.55); }
    const q = onHull(22, s * 2.25, 0.05); add(new THREE.CapsuleGeometry(0.42, 1.6, 6, 16), 'red', q[0], q[1], q[2], HALF, 0, 0, 1, 1, 0.8);
  }
  // The long tube for the towed array, running aft along the shoulder
  { const a = 0.5, y = Math.cos(a) * R, x = Math.sin(a) * R; add(new THREE.CapsuleGeometry(0.3, 40, 6, 14), 'plain', x - 0.1, y - 0.04, -2, HALF); for (let z = -18; z < 18; z += 4) add(tube(0.35, 0.35, 14), 'dark', x - 0.1, y - 0.04, z, HALF, 0, 0, 1, 0.12, 1); }
  // Fixed roots of the tail, the end plates and their array dispensers
  for (const [ang, col] of [[0, 'plain'], [HALF, 'plain'], [Math.PI, 'red'], [-HALF, 'plain']]) add(finGeometry({ chord: 4.4, tip: 3.6, thick: 1.0, span: 2.6, sweep: 0.5, cap: 0.05, n: 18 }), col, -Math.sin(ang) * 1.5, Math.cos(ang) * 1.5, 39.7, 0, 0, ang);
  for (const s of [-1, 1]) {
    add(finGeometry({ chord: 4.6, tip: 3.6, thick: 0.42, span: 3.6, sweep: 0.4, n: 18 }), 'plain', s * 7.95, -1.8, 43.5);
    add(new THREE.CapsuleGeometry(0.21, 4.2, 6, 14), 'plain', s * 7.95, 0, 43.9, HALF); add(tube(0.12, 0.2, 14), 'dark', s * 7.95, 0, 46.4, HALF, 0, 0, 1, 0.4, 1);
  }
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

// What shows where a hull has broken open: a bulkhead, decks, pipework and machinery. `s` is the way
// the open end faces along the hull.
export function buildInnards(z, s, seed = 5) {
  const { add, done } = collector(), rnd = random(seed * 7919 + 13), r = radiusAt(z) * 0.93, back = z - s * 6.5;
  add(tube(1, 1, 40), 'dark', 0, 0, back, HALF, 0, 0, r, 0.3, r);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, q = Math.sqrt(rnd()) * r * 0.8; add(rnd() < 0.5 ? box : tube(0.5, 0.5, 12), rnd() < 0.3 ? 'metal' : 'plain', Math.sin(a) * q, Math.cos(a) * q, back + s * 0.6, HALF, 0, rnd() * 3, 0.5 + rnd() * 1.4, 0.9, 0.5 + rnd()); }
  for (const f of [0.42, -0.05, -0.5]) {
    const y = f * r, w = Math.sqrt(r * r - y * y) * 1.96, l = 5.6 + rnd() * 2.6;
    add(box, 'plain', 0, y, back + (s * l) / 2, s * (rnd() - 0.6) * 0.09, 0, (rnd() - 0.5) * 0.06, w, 0.14, l);
    for (let i = 0; i < 4; i++) { const h = 0.7 + rnd() * r * 0.24; add(box, rnd() < 0.3 ? 'zinc' : 'dark', (rnd() - 0.5) * w * 0.8, y + h / 2, back + s * (1 + rnd() * 4), 0, rnd() * 0.3, 0, 0.6 + rnd() * 1.1, h, 0.6 + rnd()); }
  }
  for (let i = 0; i < 15; i++) { const a = rnd() * 6.28, q = r * (0.45 + rnd() * 0.5), l = 5 + rnd() * 5; add(tube(0.05 + rnd() * 0.12, 0.08, 8), rnd() < 0.4 ? 'metal' : 'zinc', Math.sin(a) * q, Math.cos(a) * q, back + (s * l) / 2, HALF + (rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3, 1, l, 1); }
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28319, l = 4.5 + rnd() * 4.2; add(box, 'dark', Math.sin(a) * r * 0.985, Math.cos(a) * r * 0.985, back + (s * l) / 2, 0, 0, -a, 0.12, 0.3, l); } // stringers left jutting out
  return done();
}
