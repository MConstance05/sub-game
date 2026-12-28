// What is left of an aircraft that has burnt on deck: it has come down on its belly with its back broken, one wing has come off and lies beside it, so does a fin or
// the tail boom, its skin has burnt through to the frames, and small pieces lie all round. Made from the shape of the whole aircraft, once for each kind and way of breaking.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { lumpy } from './tornplate.js';

export const WAYS = 3; // how many ways each kind breaks
const chance = (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
let steel = null, bits = null; const made = new Map();

// Burnt through in places, where the frames inside show
export const wreckMat = () => {
  if (steel) return steel; steel = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.35 })); const was = steel.onBeforeCompile;
  steel.onBeforeCompile = (s, r) => {
    was(s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHole; varying float vHole; varying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHole = aHole; vOwn = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vHole; varying vec3 vOwn;
      float sh(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float lumpy(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(sh(i), sh(i + vec3(1,0,0)), f.x), mix(sh(i + vec3(0,1,0)), sh(i + vec3(1,1,0)), f.x), f.y), mix(mix(sh(i + vec3(0,0,1)), sh(i + vec3(1,0,1)), f.x), mix(sh(i + vec3(0,1,1)), sh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float eaten = lumpy(vOwn * 1.1) * 0.6 + lumpy(vOwn * 3.3) * 0.4, gap = vHole * 0.47 - eaten; if (vHole > 0.0 && gap > 0.0) discard;
      float ash = lumpy(vOwn * 2.3 + 7.0) * 0.6 + lumpy(vOwn * 7.0) * 0.4; diffuseColor.rgb *= 0.55 + 0.9 * ash; if (vHole > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.125, 0.12), smoothstep(-0.05, -0.01, gap) * 0.8); // bare metal along the edge of a hole
      if (!gl_FrontFacing) diffuseColor.rgb *= 0.45;`);
  };
  steel.customProgramCacheKey = () => 'deckwreck'; return steel;
};

// geos: the shape of the whole aircraft, nose towards -z, standing `high` metres above the deck
export function wreckGeo(kind, way, geos, high) {
  const key = kind + way; if (made.has(key)) return made.get(key); const r = chance(way * 977 + (kind === 'jet' ? 5 : 71)), up = (a, b) => a + (b - a) * r(), jet = kind === 'jet', P = [];
  for (const g of geos) { const p = g.attributes.position, I = g.index, n = I ? I.count : p.count; for (let i = 0; i < n; i++) { const k = I ? I.getX(i) : i; P.push(p.getX(k), p.getY(k), p.getZ(k)); } }
  let hx = 0, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 3) { hx = Math.max(hx, Math.abs(P[i])); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const lost = way % 2 ? 1 : -1, long = z1 - z0, ground = -high + 0.05, sink = jet ? 0.75 : 0.55, fold = z0 + long * up(0.42, 0.58), nose = up(0.05, 0.13), tail = up(0.05, 0.12), roll = -lost * up(0.03, 0.09), root = hx * (jet ? 0.36 : 9), boom = z0 + long * 0.64;
  const off = { x: lost * up(1.2, 2.4), z: up(0.6, 3), a: lost * up(0.25, 0.8), tilt: up(-0.06, 0.06) }, fin = { side: -lost, x: -lost * up(1.5, 3), z: up(0.5, 2.6), a: up(-0.7, 0.7) }, yaw = up(-0.5, 0.5) + (way % 2 ? 0.5 : -0.5), pos = [], col = [], hole = [], at = new THREE.Vector3(), c = new THREE.Vector3();
  const kinds = { body: 0, wing: 1, fin: 2, boom: 3 };
  for (let t = 0; t < P.length; t += 9) {
    c.set((P[t] + P[t + 3] + P[t + 6]) / 3, (P[t + 1] + P[t + 4] + P[t + 7]) / 3, (P[t + 2] + P[t + 5] + P[t + 8]) / 3); const jag = (lumpy(c.x * 1.4 + 9, c.y, c.z * 1.4) - 0.5) * 1.1;
    let part = kinds.body; if (jet) { if (c.x * lost > root + jag && c.y < 1.1) part = kinds.wing; else if (c.y > 0.75 && c.z > z0 + long * 0.66 && c.x * fin.side > 0.6) part = kinds.fin; } else if (c.z > boom + jag * 0.6 && c.y < 2.2) part = kinds.boom;
    if (!jet && c.y > (way === 2 ? 1.5 : 9) && r() < 0.8) continue; // the rotor of some has burnt away
    const tone = lumpy(c.x * 0.5 + way * 3, c.y * 0.5, c.z * 0.5), ends = part === kinds.wing ? soft(root, hx, Math.abs(c.x)) : part === kinds.body ? soft(0.55, 1, Math.abs(c.z - (z0 + z1) / 2) / (long / 2)) * 0.7 : 0.4, paint = clamp((tone - 0.35) * 2 * ends, 0, 0.8), heart = part === kinds.body ? soft(0.75, 0.1, Math.abs(c.z - fold) / long) : 0.35 * (1 - ends);
    for (let k = 0; k < 9; k += 3) {
      at.set(P[t + k], P[t + k + 1], P[t + k + 2]); const { x, y, z } = at, n1 = lumpy(x * 0.8 + 3, y * 0.8, z * 0.8) - 0.5, n2 = lumpy(x * 0.8, y * 0.8 + 11, z * 0.8) - 0.5, n3 = lumpy(x * 2.2, y * 2.2, z * 2.2 + 5) - 0.5; at.x += (n1 * 0.7 + n3 * 0.18) * (0.35 + heart); at.y += (n2 * 0.9 + n3 * 0.22) * (0.3 + heart) - heart * 0.35 * Math.max(0, y + 0.6); at.z += n1 * 0.3 * heart;
      if (part === kinds.wing) { const X = at.x - lost * root, Z = at.z - 1.2, ca = Math.cos(off.a), sa = Math.sin(off.a); at.set(lost * root + off.x + X * ca - Z * sa, ground + 0.10 + (at.y + 0.25) * 0.45 + Math.abs(X) * 0.03 + (n2 * 0.25), 1.2 + off.z + X * sa + Z * ca); }
      else if (part === kinds.fin) { const Y = at.y - 0.75, Z = at.z - z1 * 0.8, X = (at.x - fin.side * 1.6) * 0.4, ca = Math.cos(fin.a), sa = Math.sin(fin.a), L = Y * -fin.side * -1; at.set(fin.side * (hx * 0.42) + fin.x * 0.6 + L * ca - Z * sa, ground + 0.14 + Math.abs(X) * 0.4 + n2 * 0.2, z1 * 0.8 + fin.z + L * sa + Z * ca); }
      else if (part === kinds.boom) { const Z = at.z - boom, ca = Math.cos(yaw), sa = Math.sin(yaw), X = at.x; at.set(X * ca + Z * sa, at.y - sink - Z * 0.16, boom + 0.5 + Z * ca - X * sa); }
      else {
        const d = at.z - fold; at.y -= sink; at.y -= d < 0 ? -d * nose * 0.6 : d * tail * 0.6; at.y -= 0.35 * soft(1.8, 0, Math.abs(d)); const w = Math.abs(at.x); if (jet && w > hx * 0.3) at.y -= (w - hx * 0.3) * 0.11; const y1 = at.y; at.y = y1 * Math.cos(roll) + at.x * Math.sin(roll); at.x = at.x * Math.cos(roll) - y1 * Math.sin(roll);
      }
      at.y = Math.max(at.y, ground + 0.02 + Math.abs(n3) * 0.10); pos.push(at.x, at.y, at.z);
      const grey = 0.018 + 0.028 * tone + 0.13 * paint + (tone > 0.72 ? 0.07 * (tone - 0.72) / 0.28 : 0), rust = clamp((0.42 - tone) * 2.2, 0, 1) * (1 - paint); col.push(grey * mix(1, 1.7, rust), grey * mix(0.97, 0.95, rust), grey * mix(0.93, 0.6, rust)); hole.push(clamp(heart * 1.05 + (part === kinds.wing ? 0.42 : 0.1), 0, 0.92));
    }
  }
  const plain = (o, m, tone = [0.03, 0.028, 0.026]) => { const g = (o.index ? o.toNonIndexed() : o).applyMatrix4(m), p = g.attributes.position; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), Math.max(ground, p.getY(i)), p.getZ(i)); col.push(...tone); hole.push(0); } }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  // The frames, seen where the skin has gone
  const wide = jet ? 1.5 : 1.05, tall = jet ? 0.58 : 0.9; for (let z = z0 + long * 0.2; z < (jet ? z1 - long * 0.12 : boom); z += 0.62) { const d = z - fold, y = -sink - (d < 0 ? -d * nose * 0.6 : d * tail * 0.6) - 0.35 * soft(1.8, 0, Math.abs(d)) - 0.1; plain(new THREE.TorusGeometry(1, 0.045, 4, 12, Math.PI * 1.02), m.compose(at.set(0, y, z), q.setFromEuler(e.set(up(-0.12, 0.12), 0, up(-0.05, 0.05))), c.set(wide * up(0.8, 1), tall * up(0.7, 1), 1)), r() < 0.4 ? [0.07, 0.045, 0.03] : [0.05, 0.048, 0.045]); }
  for (const x of [-0.7, 0, 0.7]) plain(new THREE.BoxGeometry(0.07, 0.09, long * 0.55), m.compose(at.set(x * wide, -sink - 0.35 + (x ? 0 : 0.5) * tall, fold), q.setFromEuler(e.set(0, 0, 0)), one));
  for (let i = 0; i < 42; i++) { const a = up(0, 6.283), d = up(0.25, 1) * hx * 1.25; plain(piece(r), m.compose(at.set(Math.cos(a) * d, ground + 0.06, Math.sin(a) * d * 1.25), q.setFromEuler(e.set(up(-0.3, 0.3), up(0, 6.28), up(-0.3, 0.3))), one), r() < 0.25 ? [0.065, 0.063, 0.06] : [0.028, 0.026, 0.024]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aHole', new THREE.Float32BufferAttribute(hole, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); made.set(key, g); return g;
}
// One small piece: a scrap of skin, a length of pipe, a block
function piece(r) {
  const k = r(), s = 0.12 + 0.5 * r() ** 2; if (k < 0.25) return new THREE.CylinderGeometry(0.03 + 0.03 * r(), 0.04, 0.5 + r(), 5).rotateZ(1.57); if (k < 0.4) return new THREE.BoxGeometry(s * 0.7, 0.14 + 0.2 * r(), s * 0.8);
  const g = new THREE.PlaneGeometry(s * 2, s * 1.6, 2, 2).rotateX(-1.57), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.6 + 0.8 * r()), p.getY(i) + 0.22 * s * r(), p.getZ(i) * (0.6 + 0.8 * r())); return g;
}
// What lies about where something has burnt or gone off, even after the wreck has gone over the side
export function litter() {
  if (bits) return bits; const r = chance(401), all = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 1.5 + 9 * r() ** 0.8, o = piece(r), g = (o.index ? o.toNonIndexed() : o).applyMatrix4(m.compose(v.set(Math.cos(a) * d, 0.05, Math.sin(a) * d), q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5)), one)), n = g.attributes.position.count, t = r() < 0.2 ? 0.07 : 0.018 + 0.03 * r(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); for (let j = 0; j < n; j++) if (g.attributes.position.getY(j) < 0.02) g.attributes.position.setY(j, 0.02); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => t), 3)); g.setAttribute('aHole', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); all.push(g); }
  bits = mergeGeometries(all); bits.computeVertexNormals(); bits.computeBoundingSphere(); return bits;
}
