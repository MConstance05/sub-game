// Building blocks for models made in code: fins, tiles, and a collector that merges many small parts into one mesh
import { painted } from './squeeze.js';
import * as THREE from 'three';
import { welded } from './lean.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HULL_RADIUS, radiusAt } from './hull.js';

const R = HULL_RADIUS;

export const DECK = R * 0.965; // height of the flat walking deck
export const SAIL_Z = -14.5;
export const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Plain tiles that repeat, for everything that is not the hull itself
export function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), rnd = random(7);
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 64) { const v = Math.floor(205 + rnd() * 50); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 64, 64); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x, y, 2, 64); g.fillRect(x, y, 64, 2); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.12})`; g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 4, 20 + rnd() * 120); }
  const t = painted(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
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
  return { add, done: () => { const g = welded(mergeGeometries(parts)); for (const p of parts) p.dispose(); return g; } };
}
export const box = new THREE.BoxGeometry(1, 1, 1), tube = (r, r2 = r, seg = 16) => new THREE.CylinderGeometry(r, r2, 1, seg), ring = (r, t, seg = 36) => new THREE.TorusGeometry(r, t, 8, seg);
export const HALF = Math.PI / 2;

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
