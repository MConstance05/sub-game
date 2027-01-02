// Shapes that take no more of the graphics card than they need. The picture stays as it is
import * as THREE from 'three';

// Corners that are alike in everything are kept once. Parts are put together triangle by triangle, and then a pipe has each of its corners six times
export function welded(geo) {
  if (geo.index) return geo; const A = Object.entries(geo.attributes), n = geo.attributes.position.count, W = A.map(([, a]) => { const size = (a.itemSize * a.array.BYTES_PER_ELEMENT) / 4; return Number.isInteger(size) && a.array.byteOffset % 4 === 0 && !a.isInterleavedBufferAttribute ? [new Uint32Array(a.array.buffer, a.array.byteOffset, n * size), size] : null; }); if (W.includes(null)) return geo;
  let room = 1024; while (room < n * 2) room *= 2; const table = new Int32Array(room).fill(-1), keep = new Uint32Array(n), idx = new Uint32Array(n); let kept = 0;
  const same = (i, j) => { for (const [w, s] of W) for (let e = 0; e < s; e++) if (w[i * s + e] !== w[j * s + e]) return false; return true; };
  for (let i = 0; i < n; i++) {
    let h = 0; for (const [w, s] of W) for (let e = 0; e < s; e++) { h = Math.imul(h ^ w[i * s + e], 0x9e3779b1); h ^= h >>> 15; } let at = h & (room - 1);
    while (table[at] >= 0 && !same(keep[table[at]], i)) at = (at + 1) & (room - 1);
    if (table[at] < 0) { table[at] = kept; keep[kept++] = i; } idx[i] = table[at];
  }
  const out = new THREE.BufferGeometry(); for (const [name, a] of A) { const s = a.itemSize, b = new a.array.constructor(kept * s); for (let k = 0; k < kept; k++) for (let e = 0; e < s; e++) b[k * s + e] = a.array[keep[k] * s + e]; out.setAttribute(name, new THREE.BufferAttribute(b, s, a.normalized)); }
  out.setIndex(new THREE.BufferAttribute(kept > 65535 ? idx : new Uint16Array(idx), 1)); out.userData = geo.userData; return out;
}

// Colours and directions in 16 bits a number instead of 32: a colour is then right to 1/65535, a direction to 0.002 degrees. Each corner gets two bytes more than it uses, because a card wants them in steps of four.
// To be called last: afterwards the numbers are read with getX, getY and getZ, not from .array, and shapes like this cannot be merged
export function slim(geo) {
  for (const [name, Type, most] of [['color', Uint16Array, 65535], ['normal', Int16Array, 32767]]) {
    const a = geo.attributes[name]; if (!a || a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.itemSize !== 3) continue;
    const from = a.array, out = new Type(a.count * 4), low = name === 'color' ? 0 : -1; let fits = true; for (let i = 0, k = 0; i < from.length; i += 3, k += 4) for (let e = 0; e < 3; e++) { const v = from[i + e]; if (!(v <= 1.0001 && v >= low - 0.0001)) fits = false; out[k + e] = Math.round(Math.min(1, Math.max(low, v)) * most); }
    if (fits) geo.setAttribute(name, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(out, 4), 3, 0, true)); // brighter than white stays as it is
  }
  return geo;
}
export const slimAll = (o) => { o.traverse((m) => { if (m.isMesh) slim(m.geometry); }); return o; };
// The triangles of one piece of a ship, with everything they carry
export function cutOut(geo, id) {
  const I = geo.index, A = geo.attributes._piece, from = [], now = new Map(), idx = []; if (!A) return null;
  for (let t = 0; t < I.count; t += 3) if (Math.round(A.getX(I.getX(t))) === id) for (let e = 0; e < 3; e++) { const i = I.getX(t + e); let k = now.get(i); if (k === undefined) { now.set(i, (k = from.length)); from.push(i); } idx.push(k); } if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(geo.attributes)) { const out = new Float32Array(from.length * a.itemSize); from.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) out[k * a.itemSize + c] = a.getComponent(i, c); }); g.setAttribute(n, new THREE.BufferAttribute(out, a.itemSize)); }
  g.setIndex(idx); return slim(g);
}
