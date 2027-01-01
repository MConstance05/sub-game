// A copy of a shape with no long edges left, so that the plating can bend: a flat deck, a hatch or a bulkhead has only a few corners of its own, and bent by those alone it
// would stay flat and cut through what lies around it. An edge is halved by its length alone, so two triangles that share one always agree
import * as THREE from 'three';

// `most(x, y, z)`: the longest an edge may be there. The place on the hull is in _rest for parts that move
export function refined(geo, most) {
  const names = Object.keys(geo.attributes), sets = names.map((k) => {
    const a = geo.attributes[k], n = a.itemSize, src = a.isInterleavedBufferAttribute ? a.data.array : a.array, step = a.isInterleavedBufferAttribute ? a.data.stride : n, from = a.isInterleavedBufferAttribute ? a.offset : 0, all = new Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let q = 0; q < n; q++) all[i * n + q] = src[i * step + from + q];
    return { n, all, type: src.constructor, norm: a.normalized };
  });
  const at = sets[names.indexOf(geo.attributes._rest ? '_rest' : 'position')].all;
  let idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: at.length / 3 }, (_, i) => i), halves;
  const old = idx; let first = Array.from({ length: idx.length / 3 + 1 }, (_, i) => i * 3); // where the pieces of each old triangle start
  const half = (a, b) => {
    const p = a * 3, q = b * 3, x = at[p] - at[q], y = at[p + 1] - at[q + 1], z = at[p + 2] - at[q + 2], l = most((at[p] + at[q]) / 2, (at[p + 1] + at[q + 1]) / 2, (at[p + 2] + at[q + 2]) / 2);
    if (x * x + y * y + z * z <= l * l) return -1;
    const key = a < b ? a * 4194304 + b : b * 4194304 + a; let v = halves.get(key);
    if (v === undefined) { v = at.length / 3; for (const { n, all } of sets) for (let k = 0; k < n; k++) all.push((all[a * n + k] + all[b * n + k]) / 2); halves.set(key, v); }
    return v;
  };
  for (let pass = 0; pass < 10; pass++) {
    halves = new Map(); const now = [], start = []; let t = 0;
    for (let i = 0; i < idx.length; i += 3) {
      while (first[t] === i) { start.push(now.length); t++; }
      const a = idx[i], b = idx[i + 1], c = idx[i + 2], x = half(a, b), y = half(b, c), z = half(c, a), n = (x >= 0) + (y >= 0) + (z >= 0);
      if (n === 0) now.push(a, b, c);
      else if (n === 3) now.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (n === 1) { if (x >= 0) now.push(a, x, c, x, b, c); else if (y >= 0) now.push(b, y, a, y, c, a); else now.push(c, z, b, z, a, b); }
      else if (x < 0) now.push(c, z, y, z, a, b, z, b, y); else if (y < 0) now.push(a, x, z, x, b, c, x, c, z); else now.push(b, y, x, y, c, a, y, a, x);
    }
    start.push(now.length); idx = now; first = start; if (!halves.size) break;
  }
  const out = new THREE.BufferGeometry(); sets.forEach(({ n, all, type, norm }, i) => out.setAttribute(names[i], new THREE.BufferAttribute(new type(all), n, norm)));
  out.setIndex(new THREE.BufferAttribute(at.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); out.userData = { old: new Uint32Array(old), first: new Uint32Array(first) }; return out;
}

// Which triangles of the old shape were cut up at all, and the box round each: only those have to be looked at when the boat is hit
function cutsOf(fine) {
  if (fine.userData.cuts) return fine.userData.cuts; const { old, first } = fine.userData, p = (fine.attributes._rest ?? fine.attributes.position).array, which = []; for (let t = 0; t < old.length / 3; t++) if (first[t + 1] - first[t] > 3) which.push(t);
  const box = new Float32Array(which.length * 6); which.forEach((t, k) => { for (let e = 0; e < 3; e++) { const a = p[old[t * 3] * 3 + e], b = p[old[t * 3 + 1] * 3 + e], c = p[old[t * 3 + 2] * 3 + e]; box[k * 6 + e] = Math.min(a, b, c); box[k * 6 + 3 + e] = Math.max(a, b, c); } });
  return (fine.userData.cuts = { which: new Uint32Array(which), box });
}
// The refined shape near the marks and the old one everywhere else, where nothing bends. It borrows the corners of `fine`, so only the list of triangles is its own.
// marks: [x, y, z, how far it bends the plating]. A boat, its wreck and the pieces of that have the same marks, so they get the same shape: whoever is done with it says so with letGo
let scratch = null; const near = new Map();
export function refinedNear(fine, marks) {
  const key = `${fine.uuid}|${marks.map((m) => m.slice(0, 4).join()).join('|')}`, known = near.get(key); if (known) { known.userData.users++; return known; }
  const { old, first } = fine.userData, { which, box } = cutsOf(fine), all = fine.index.array; let n = 0, from = 0, idx = (scratch ??= new Uint32Array(all.length)); if (idx.length < all.length) idx = scratch = new Uint32Array(all.length);
  const copy = (a, i, j) => { if (j > i) { idx.set(a.subarray(i, j), n); n += j - i; } }, gap = (low, high, v) => (v < low ? low - v : v > high ? v - high : 0);
  for (let k = 0, b = 0; k < which.length; k++, b += 6) for (const [x, y, z, r] of marks) {
    const dz = gap(box[b + 2], box[b + 5], z); if (dz > r) continue; const dx = gap(box[b], box[b + 3], x), dy = gap(box[b + 1], box[b + 4], y); if (dx * dx + dy * dy + dz * dz >= r * r) continue;
    const t = which[k]; copy(old, from, t * 3); copy(all, first[t], first[t + 1]); from = t * 3 + 3; break;
  }
  copy(old, from, old.length);
  const g = new THREE.BufferGeometry(); for (const k in fine.attributes) g.setAttribute(k, fine.attributes[k]); g.setIndex(new THREE.BufferAttribute(idx.slice(0, n), 1)); if (!fine.boundingSphere) fine.computeBoundingSphere(); g.boundingSphere = fine.boundingSphere;
  g.userData = { users: 1, key }; near.set(key, g); return g;
}
export function letGo(g) { if (--g.userData.users > 0) return; near.delete(g.userData.key); for (const k in g.attributes) g.deleteAttribute(k); g.dispose(); } // the corners stay, for the others that use them
