// The outer wings of a jet that stands on deck fold up, as on the parked ones of the model: hinged 4.28 m from its middle line, on top of the wing, 7 degrees past upright.
// The jet's own model is one piece there, so it is cut in two along the hinge, and both ends are closed
import * as THREE from 'three';

export const HINGE = 4.28, UPRIGHT = (97 * Math.PI) / 180; const AFT = 5.9; // behind this it is the tail, which stays
// geo: triangles without an index. Gives what stays and, for each side, what folds, with its middle on the hinge at `top`
export function cutWings(geo, top) {
  const names = Object.keys(geo.attributes), A = names.map((n) => geo.attributes[n]), sizes = A.map((a) => a.itemSize), sum = sizes.reduce((a, b) => a + b, 0), px = names.slice(0, names.indexOf('position')).reduce((s, _, i) => s + sizes[i], 0), nx = names.includes('normal') ? names.slice(0, names.indexOf('normal')).reduce((s, _, i) => s + sizes[i], 0) : -1;
  const out = { body: [], [-1]: [], 1: [] }, rim = { [-1]: [], 1: [] }, at = (i) => { const v = []; A.forEach((a, k) => { for (let c = 0; c < sizes[k]; c++) v.push(a.getComponent(i, c)); }); return v; };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), fan = (to, poly) => { for (let i = 2; i < poly.length; i++) to.push(...poly[0], ...poly[i - 1], ...poly[i]); };
  for (let t = 0; t < A[0].count; t += 3) {
    const tri = [at(t), at(t + 1), at(t + 2)], s = Math.sign(tri[0][px] + tri[1][px] + tri[2][px]) || 1, o = tri.map((v) => v[px] * s - HINGE); if (tri.every((v) => v[px + 2] > AFT) || o.every((d) => d <= 0)) { out.body.push(...tri.flat()); continue; } if (o.every((d) => d >= 0)) { out[s].push(...tri.flat()); continue; }
    const inside = [], outside = [], cut = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = tri[i], b = tri[j]; (o[i] <= 0 ? inside : outside).push(a); if ((o[i] <= 0) !== (o[j] <= 0)) { const m = lerp(a, b, o[i] / (o[i] - o[j])); inside.push(m); outside.push(m); cut.push(m); } } fan(out.body, inside); fan(out[s], outside); if (cut.length === 2) rim[s].push(cut);
  }
  for (const s of [-1, 1]) if (rim[s].length > 2) { // both ends closed, facing each other
    const all = rim[s].flat(), mid = all[0].map((_, i) => all.reduce((q, v) => q + v[i], 0) / all.length); const cap = (to, dir) => { for (const [a, b] of rim[s]) { const f = (b[px + 1] - a[px + 1]) * (mid[px + 2] - a[px + 2]) - (b[px + 2] - a[px + 2]) * (mid[px + 1] - a[px + 1]), l = f * dir > 0 ? [a, b, mid] : [b, a, mid]; for (const v of l) { const w = v.slice(); if (nx >= 0) { w[nx] = dir; w[nx + 1] = w[nx + 2] = 0; } to.push(...w); } } }; cap(out.body, s); cap(out[s], -s);
  }
  const make = (list, x = 0) => { if (!list.length) return null; const n = list.length / sum, g = new THREE.BufferGeometry(); let from = 0; names.forEach((name, k) => { const d = new Float32Array(n * sizes[k]); for (let i = 0; i < n; i++) for (let c = 0; c < sizes[k]; c++) d[i * sizes[k] + c] = list[i * sum + from + c]; g.setAttribute(name, new THREE.BufferAttribute(d, sizes[k])); from += sizes[k]; }); if (x) g.translate(-x, -top, 0); return g; };
  return { body: make(out.body), left: make(out[-1], -HINGE), right: make(out[1], HINGE) };
}
// How high the top of the wing is at the hinge
export function hingeTop(list) { let y = -9; for (const [g] of list) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getX(i)) - HINGE) < 0.8 && p.getZ(i) < AFT) y = Math.max(y, p.getY(i)); } return y; }
