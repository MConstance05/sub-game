// Small shapes that ships are full of (rails, stairs, ladders, windows, letters), each in one colour, gathered into a single mesh.
// Every shape writes its corners straight away, so thousands of them take a few milliseconds
import * as THREE from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export { sub, add, cross, unit, lerp, gap };

// Block letters, as lines on a grid 4 wide and 6 high
const LETTERS = {
  J: [[3.6, 6, 3.6, 1.2, 2.4, 0, 1.2, 0, 0, 1.2]], V: [[0, 6, 2, 0, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]], Q: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 1.2, 0], [2.6, 1.5, 4.2, -0.3]],
  B: [[0, 0, 0, 6, 3, 6, 3.8, 5.2, 3.8, 3.9, 3, 3.2, 0, 3.2], [3, 3.2, 4, 2.3, 4, 0.9, 3, 0, 0, 0]], C: [[4, 4.8, 2.8, 6, 1.2, 6, 0, 4.8, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2]], F: [[0, 0, 0, 6, 4, 6], [0, 3.1, 3.2, 3.1]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3.1, 4, 3.1]], K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.4, 3.6, 4, 0]], W: [[0, 6, 1, 0, 2, 3.6, 3, 0, 4, 6]], Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]], Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
  A: [[0, 0, 0, 4.6, 1.2, 6, 2.8, 6, 4, 4.6, 4, 0], [0, 2.4, 4, 2.4]], D: [[0, 0, 0, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 0, 0]], E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3.1, 3.2, 3.1]], G: [[4, 4.8, 2.8, 6, 1.2, 6, 0, 4.8, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2, 4, 2.8, 2.4, 2.8]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 3.8, 0]],
  M: [[0, 0, 0, 6, 2, 2.6, 4, 6, 4, 0]], N: [[0, 0, 0, 6], [0.3, 5.45, 3.7, 0.55], [4, 0, 4, 6]], O: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 1.2, 0]], P: [[0, 0, 0, 6, 3, 6, 4, 5.1, 4, 3.7, 3, 2.8, 0, 2.8]], R: [[0, 0, 0, 6, 3, 6, 4, 5.1, 4, 3.8, 3, 2.9, 0, 2.9], [2.2, 2.9, 4, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3.1, 3, 2.9, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  T: [[2, 0, 2, 6], [0, 6, 4, 6]], U: [[0, 6, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2, 4, 6]], 0: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 1.2, 0]], 1: [[0.8, 4.8, 2, 6, 2, 0]], 2: [[0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 3.7, 0, 0, 4, 0]], 3: [[0, 6, 4, 6, 2, 3.5, 3, 3.5, 4, 2.4, 4, 1.1, 2.8, 0, 1, 0, 0, 1]], 4: [[3, 0, 3, 6, 0, 1.7, 4, 1.7]], 5: [[4, 6, 0.4, 6, 0, 3.4, 2.8, 3.6, 4, 2.5, 4, 1.1, 2.8, 0, 1, 0, 0, 0.9]], 6: [[3.6, 6, 1.4, 4.6, 0, 2.4, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2, 4, 2.2, 2.8, 3.3, 0.3, 3]],
  7: [[0, 6, 4, 6, 1.4, 0]], 8: [[1, 3.2, 0, 4.2, 0, 5, 1, 6, 3, 6, 4, 5, 4, 4.2, 3, 3.2, 1, 3.2, 0, 2.2, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.2, 3, 3.2]], 9: [[0.4, 0, 2.6, 1.4, 4, 3.6, 4, 4.8, 2.8, 6, 1.2, 6, 0, 4.8, 0, 3.8, 1.2, 2.7, 3.7, 3]],
};

export function kit() {
  const pos = [], nor = [], col = [], more = [], c = new THREE.Color(), names = []; let extra = 0;
  const corner = (p, n) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(c.r, c.g, c.b); more.push(extra); };
  const tri = (a, b, d, na, nb = na, nd = na) => { corner(a, na); corner(b, nb); corner(d, nd); };
  const face = (a, b, d, e) => { const n = unit(cross(sub(b, a), sub(d, a))); tri(a, b, d, n); if (e) tri(a, d, e, n); };
  const k = {
    pos, names,
    set light(v) { extra = v; }, // how much light comes out of what follows, for lamps and windows
    quad(hex, a, b, d, e) { c.set(hex); face(a, b, d, e); },
    // Standing on three directions of its own: middle, half sizes along x, y, z
    block(hex, m, x, y, z) { c.set(hex); const p = (i, j, l) => [m[0] + x[0] * i + y[0] * j + z[0] * l, m[1] + x[1] * i + y[1] * j + z[1] * l, m[2] + x[2] * i + y[2] * j + z[2] * l]; for (const [a, b, d, e] of [[[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]) face(p(...a), p(...b), p(...d), p(...e)); },
    box(hex, x, y, z, w, h, d, turn = 0) { const s = Math.sin(turn), o = Math.cos(turn); k.block(hex, [x, y, z], [w / 2 * o, 0, -w / 2 * s], [0, h / 2, 0], [d / 2 * s, 0, d / 2 * o]); },
    span(hex, x0, x1, y0, y1, z0, z1) { k.box(hex, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); },
    // A round bar or pipe between two places, `n` sided, with ends if asked for
    bar(hex, a, b, r, n = 5, ends = false, r2 = r) {
      c.set(hex); const d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u); let was = null, from = null;
      for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2 + Math.PI / 4, w = [u[0] * Math.cos(t) + v[0] * Math.sin(t), u[1] * Math.cos(t) + v[1] * Math.sin(t), u[2] * Math.cos(t) + v[2] * Math.sin(t)]; if (i) { const A = add(a, from, r), B = add(a, w, r), C = add(b, w, r2), D = add(b, from, r2); tri(A, B, C, from, w, w); tri(A, C, D, from, w, from); if (ends) { tri(b, D, C, d); tri(a, B, A, [-d[0], -d[1], -d[2]]); } } from = w; was = w; } return was;
    },
    pipe(hex, list, r, n = 5, ends = false) { for (let i = 1; i < list.length; i++) k.bar(hex, list[i - 1], list[i], r, n, ends); },
    // The same bent through many places, without gaps: ropes, rings, rims. A line that ends where it began closes
    hose(hex, list, r, n = 6) {
      const m = list.length, ring = gap(list[0], list[m - 1]) < 1e-3, turn = list.map((_, i) => unit(sub(list[i < m - 1 ? i + 1 : ring ? 1 : i], list[i ? i - 1 : ring ? m - 2 : 0]))); let u = unit(cross(turn[0], Math.abs(turn[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), last = null; const start = u; c.set(hex);
      list.forEach((p, i) => { const d = turn[i], s = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = ring && i === m - 1 ? start : unit(add(u, d, -s)); const v = cross(d, u), now = Array.from({ length: n + 1 }, (_, j) => { const t = (j / n) * Math.PI * 2, o = Math.cos(t), q = Math.sin(t); return [u[0] * o + v[0] * q, u[1] * o + v[1] * q, u[2] * o + v[2] * q]; }); if (last) for (let j = 0; j < n; j++) { const [a, b, e, f] = [add(list[i - 1], last[j], r), add(list[i - 1], last[j + 1], r), add(p, now[j + 1], r), add(p, now[j], r)]; tri(a, b, e, last[j], last[j + 1], now[j + 1]); tri(a, e, f, last[j], now[j + 1], now[j]); } last = now; });
    },
    // Turned on a lathe: [radius, height] from below, standing at `at` along `axis`
    turned(hex, at, list, n = 12, axis = [0, 1, 0], round = false) { // `round`: smooth from ring to ring as well
      c.set(hex); const u = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(axis, u), p = (r, h, t) => { const e = add(at, axis, h), s = Math.sin(t) * r, o = Math.cos(t) * r; return [e[0] + u[0] * o + v[0] * s, e[1] + u[1] * o + v[1] * s, e[2] + u[2] * o + v[2] * s]; };
      const slope = (j) => { const [r0, h0] = list[j - 1], [r1, h1] = list[j], l = Math.hypot(r1 - r0, h1 - h0) || 1; return [(h1 - h0) / l, (r0 - r1) / l]; }, bend = (j) => { const s = slope(Math.max(1, j)), e = slope(Math.min(list.length - 1, j + 1)), l = Math.hypot(s[0] + e[0], s[1] + e[1]) || 1; return [(s[0] + e[0]) / l, (s[1] + e[1]) / l]; };
      for (let j = 1; j < list.length; j++) { const [r0, h0] = list[j - 1], [r1, h1] = list[j], low = round ? bend(j - 1) : slope(j), high = round ? bend(j) : slope(j), N = (t, [nr, nh]) => { const s = Math.sin(t) * nr, o = Math.cos(t) * nr; return [u[0] * o + v[0] * s + axis[0] * nh, u[1] * o + v[1] * s + axis[1] * nh, u[2] * o + v[2] * s + axis[2] * nh]; };
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; if (r0 > 1e-4) tri(p(r0, h0, a), p(r0, h0, b), p(r1, h1, b), N(a, low), N(b, low), N(b, high)); if (r1 > 1e-4) tri(p(r0, h0, a), p(r1, h1, b), p(r1, h1, a), N(a, low), N(b, high), N(a, high)); } }
    },
    // A flat plate with straight sides (its outline must not bend inwards), `thick` metres along `n`
    plate(hex, list, n, thick) { c.set(hex); const a = list.map((p) => add(p, n, thick / 2)), b = list.map((p) => add(p, n, -thick / 2)), turn = cross(sub(list[1], list[0]), sub(list[2], list[0])), right = turn[0] * n[0] + turn[1] * n[1] + turn[2] * n[2] > 0; for (let i = 2; i < list.length; i++) { right ? face(a[0], a[i - 1], a[i]) : face(a[0], a[i], a[i - 1]); right ? face(b[0], b[i], b[i - 1]) : face(b[0], b[i - 1], b[i]); } for (let i = 0; i < list.length; i++) { const j = (i + 1) % list.length; right ? face(b[i], b[j], a[j], a[i]) : face(a[i], a[j], b[j], b[i]); } },
    // Rings of points one after another, smooth across. `paint` gives the colour of a place
    loft(rings, paint, closed = true) {
      const m = rings[0].length, idx = [], g = new THREE.BufferGeometry(), at = (i, j) => i * m + (j % m); g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
      for (let i = 1; i < rings.length; i++) for (let j = 0; j < (closed ? m : m - 1); j++) idx.push(at(i - 1, j), at(i, j), at(i, j + 1), at(i - 1, j), at(i, j + 1), at(i - 1, j + 1));
      g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let t = 0; t < idx.length; t += 3) { const [a, b, d] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => rings[Math.floor(i / m)][i % m]); c.set(typeof paint === 'function' ? paint(lerp(lerp(a, b, 0.5), d, 1 / 3)) : paint); tri(a, b, d, ...[0, 1, 2].map((e) => [N.getX(idx[t + e]), N.getY(idx[t + e]), N.getZ(idx[t + e])])); }
    },
    // A railing along a line of places: posts, a hand rail and two bars below it
    rail(hex, list, high = 1.05, every = 1.5, r = 0.028, bars = [1, 0.66, 0.33]) {
      for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], n = Math.max(1, Math.round(gap(a, b) / every)); for (const h of bars) k.bar(hex, [a[0], a[1] + high * h, a[2]], [b[0], b[1] + high * h, b[2]], h === 1 ? r * 1.25 : r * 0.8, 4); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const p = lerp(a, b, j / n); k.bar(hex, p, [p[0], p[1] + high, p[2]], r, 4); } }
    },
    // Stairs from the middle of the lowest step to that of the highest, with rails on both sides
    stair(hex, a, b, wide = 0.8, rails = hex) {
      const way = unit([b[0] - a[0], 0, b[2] - a[2]]), side = [way[2], 0, -way[0]], n = Math.round((b[1] - a[1]) / 0.23); for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); k.block(hex, p, side.map((v) => v * wide / 2), [0, 0.02, 0], way.map((v) => v * 0.13)); }
      for (const s of [-1, 1]) { const A = add(a, side, s * wide / 2), B = add(b, side, s * wide / 2), d = unit(sub(B, A)), up = cross(side, d); k.block(hex, lerp(A, B, 0.5), side.map((v) => v * 0.02), up.map((v) => v * 0.12), d.map((v) => v * gap(A, B) / 2)); k.rail(rails, [A, B], 0.95, 1.1, 0.026, [1, 0.5]); }
    },
    ladder(hex, a, b, side, wide = 0.42, cage = null) {
      const n = Math.round(gap(a, b) / 0.32); for (const s of [-1, 1]) k.bar(hex, add(a, side, s * wide / 2), add(b, side, s * wide / 2), 0.028, 4); for (let i = 1; i < n; i++) { const p = lerp(a, b, i / n); k.bar(hex, add(p, side, -wide / 2), add(p, side, wide / 2), 0.016, 3); }
      if (cage) { const hoops = Math.floor(gap(a, b) / 1.1), ring = (p) => [0, 1, 2, 3, 4].map((i) => { const t = (i / 4) * Math.PI; return add(add(p, side, Math.cos(t) * 0.36), cage, Math.sin(t) * 0.72); }); let last = null; for (let i = 2; i <= hoops; i++) { const r = ring(lerp(a, b, i / hoops)); k.pipe(hex, r, 0.018, 3); if (last) for (const j of [1, 2, 3]) k.bar(hex, last[j], r[j], 0.014, 3); last = r; } }
    },
    // Letters standing on a surface: `put(along, up)` gives the place of a point of it. Returns how long the word is
    words(hex, text, high, put, bold = 0.17) {
      c.set(hex); const u = high / 6, t = high * bold / 2, wide = (ch) => (ch === ' ' ? 4.2 : ch === 'I' ? 2.2 : ch === '1' ? 3.6 : 5.6) * u; let x = 0;
      for (const ch of text) { const shift = ch === 'I' ? -1.7 * u : 0; for (const line of LETTERS[ch] ?? []) {
        const p = []; for (let i = 0; i < line.length; i += 2) p.push([x + shift + line[i] * u, line[i + 1] * u]); const m = p.length - 1, ring = p[0][0] === p[m][0] && p[0][1] === p[m][1], way = (i) => { const d = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
        const edge = p.map((q, i) => { const d0 = i ? way(i - 1) : ring ? way(m - 1) : way(0), d1 = i < m ? way(i) : ring ? way(0) : way(m - 1), n = [-d0[1] - d1[1], d0[0] + d1[0]], l = Math.hypot(...n) || 1, k_ = t / l / Math.max(0.78, (n[0] / l) * -d1[1] + (n[1] / l) * d1[0]), e = ring || (i && i < m) ? 0 : i ? t : -t; return [[q[0] + d1[0] * e + n[0] * k_, q[1] + d1[1] * e + n[1] * k_], [q[0] + d1[0] * e - n[0] * k_, q[1] + d1[1] * e - n[1] * k_]]; });
        for (let i = 0; i < m; i++) { const [a0, a1] = edge[i], [b0, b1] = edge[i + 1], n = Math.max(1, Math.round(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 0.9)), on = (q, r, f) => put(q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f); for (let j = 0; j < n; j++) face(on(a1, b1, j / n), on(a1, b1, (j + 1) / n), on(a0, b0, (j + 1) / n), on(a0, b0, j / n)); } }
        x += wide(ch); } return x - 1.6 * u;
    },
    geo(hex, g, m) { const o = g.index ? g.toNonIndexed() : g.clone(); if (m) o.applyMatrix4(m); c.set(hex); const P = o.attributes.position, N = o.attributes.normal; for (let i = 0; i < P.count; i++) corner([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)]); },
    done(light = false) { const g = new THREE.BufferGeometry(), put = (name, list, n) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n)); put('position', pos, 3); const b = new Int8Array(nor.length); for (let i = 0; i < b.length; i++) b[i] = Math.round(nor[i] * 127); g.setAttribute('normal', new THREE.BufferAttribute(b, 3, true)); put('color', col, 3); if (light) put('aPane', more, 1); return g; },
  };
  return k;
}
