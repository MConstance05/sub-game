// The islands. landform.js and terrain.js say where land lies and how high it is, on a net of places 20 m apart. That is too coarse for a shore, so here
// everything that is land or near it is worked out again on a net of 5 m: smooth hills, beaches that run out gently, cliffs with a foot of rock, coves and
// headlands. The rules use the same heights that are drawn. Deep water next to a steep shore can lose some depth under the smoother slope; the channels between islands stay open (test/isles.test.js).
// Only sums over fixed numbers, so every player's computer makes the same islands.
import { clamp } from './constants.js';
import { noise2 } from './noise.js';

export const BLOCK = 15, PARTS = 4, SIDE = BLOCK * PARTS + 1; // places of the coarse net along a block; how many steps of the fine net go into one of those; points along a block
const BAND = 240, DEEP = -60, FINE = -13; // metres: how far from a shore things are changed; below DEEP the floor stays as it was; blocks that reach above FINE get the fine net
const LIFT = 17; // metres: the foot of the land comes up by this much, or the beaches would eat up the small islands
const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const least = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); }; // the lower of two, without a crease

// Rounds the land off. What lies deep keeps its height
function smoothed(h, n, rounds, from = DEEP) {
  let a = h.slice(), b = h.slice();
  for (let r = 0; r < rounds; r++) {
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const c = j * n + i; if (h[c] < from) continue; const k = ease(from, from + 35, h[c]); b[c] = a[c] + k * ((a[c] * 4 + (a[c + 1] + a[c - 1] + a[c + n] + a[c - n]) * 2 + a[c + n + 1] + a[c + n - 1] + a[c - n + 1] + a[c - n - 1]) / 16 - a[c]); }
    [a, b] = [b, a];
  }
  return a;
}

// How far every place near a shore is from it, metres, more than 0 on land. With it which island that shore belongs to and how broad that is
function shores(S, n, size) {
  const far = new Float32Array(n * n).fill(BAND), isle = new Int16Array(n * n).fill(-1), name = new Int16Array(n * n).fill(-1), isles = [], R = Math.ceil(BAND / size);
  for (let q = 0; q < S.length; q++) if (S[q] > 0 && name[q] < 0) { const all = [q], id = isles.length; name[q] = id; let x = 0, z = 0, top = 0; for (let k = 0; k < all.length; k++) { const p = all[k], i = p % n; x += i; z += (p - i) / n; top = Math.max(top, S[p]); for (const d of [i < n - 1 ? 1 : 0, i ? -1 : 0, n, -n]) { const o = p + d; if (o >= 0 && o < S.length && S[o] > 0 && name[o] < 0) { name[o] = id; all.push(o); } } } isles.push({ x: x / all.length, z: z / all.length, cells: all.length, top, broad: 0 }); }
  const put = (ax, az, bx, bz, id) => {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1e-9, i0 = Math.max(0, Math.floor(ax) - R), i1 = Math.min(n - 1, Math.ceil(ax) + R), j0 = Math.max(0, Math.floor(az) - R), j1 = Math.min(n - 1, Math.ceil(az) + R);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const t = clamp(((i - ax) * dx + (j - az) * dz) / l, 0, 1), ex = i - ax - dx * t, ez = j - az - dz * t, d = Math.sqrt(ex * ex + ez * ez) * size, c = j * n + i; if (d < far[c]) { far[c] = d; isle[c] = id; } }
  };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const q = [j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i], v = q.map((c) => S[c]), on = v.map((y) => y > 0); if (on.every(Boolean) || !on.some(Boolean)) continue;
    const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], cut = []; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; if (on[k] !== on[m]) { const t = v[k] / (v[k] - v[m]); cut.push(at[k][0] + (at[m][0] - at[k][0]) * t, at[k][1] + (at[m][1] - at[k][1]) * t); } }
    const id = name[q[on.indexOf(true)]]; for (let k = 0; k + 3 < cut.length; k += 4) put(cut[k], cut[k + 1], cut[k + 2], cut[k + 3], id);
  }
  for (let c = 0; c < far.length; c++) { if (S[c] > 0) { if (name[c] >= 0) { isle[c] = name[c]; isles[name[c]].broad = Math.max(isles[name[c]].broad, far[c]); } } else far[c] = -far[c]; }
  return { far, isle, isles };
}

// What each island is like: how much of its coast is cliff, how high, how rugged inside. Taken from its place on the map, so neighbours differ
function character(q, size, half, sx, sz) {
  const k = (s) => noise2((q.x * size - half + sx) / 611 + 0.37, (q.z * size - half + sz) / 611 + 0.71, s) * 1.6; // -1 to 1
  return { cliffs: clamp(0.42 + 0.5 * k(811) + (q.top > 110 ? 0.12 : 0) - (q.top < 50 ? 0.2 : 0), 0.05, 0.92), tall: clamp(1 + 0.5 * k(823), 0.55, 1.5), rugged: clamp(0.85 + 0.5 * k(827), 0.55, 1.25) };
}
// Two sizes of noise, each turned away from the grid, so that no hill follows it. About -1 to 1
const lie = (x, z, w, s) => noise2((x * 0.829 - z * 0.559) / w, (x * 0.559 + z * 0.829) / w, s) * 1.15 + 0.5 * noise2((x * 0.391 + z * 0.920) / (w * 0.47), (z * 0.391 - x * 0.920) / (w * 0.47), s + 1);

// Cubic pieces through four neighbours, for each of the PARTS places between two of them
const SPLINE = Array.from({ length: PARTS }, (_, q) => { const t = q / PARTS, u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6]; });

// `h`: heights of the coarse net, changed in place. Returns the fine net: for each block the number of its tile or -1, and the tiles one after the other
export function shapeIsles(h, n, size, half, land, homes = [], works = [], coves = []) {
  const bays = [...(land.bays ?? []), ...coves]; // the same thing in two sizes: [x, z, direction out to sea, size]
  const [sx, sz] = land.shift, S = smoothed(h, n, 7); for (let c = 0; c < S.length; c++) S[c] += LIFT * ease(-50, -8, S[c]); const { far, isle, isles } = shores(S, n, size), D = smoothed(far, n, 2, -BAND - 40), old = h.slice(), G = new Float32Array(n * n), m = (n - 1) / BLOCK;
  const like = isles.map((q) => character(q, size, half, sx, sz));
  for (let c = 0; c < G.length; c++) G[c] = Math.max(0, S[c]); { const g = smoothed(G, n, 14, -1); G.set(g); } // how high the land is around a place
  for (const q of isles) q.low = Math.min(1, (0.37 * q.broad + 16) / q.top); // a small island is no steep cone
  // What belongs to an island goes over softly into what belongs to the next one, for those that have grown together
  const kinds = isles.map((q, i) => [like[i].cliffs, like[i].tall, like[i].rugged, q.broad, q.low, q.top * q.low]), mean = [0, 1, 2, 3, 4, 5].map((e) => kinds.reduce((a, k) => a + k[e], 0) / Math.max(1, kinds.length)), soft = mean.map((m, e) => { const f = new Float32Array(n * n); for (let c = 0; c < f.length; c++) f[c] = isle[c] >= 0 ? kinds[isle[c]][e] : m; return isles.length > 1 ? smoothed(f, n, 9, -1000) : f; }), own = new Float64Array(6);
  const row = new Float64Array(3);
  const at = (i, j, p, q) => { // S, D and G at a place of the fine net
    const a = SPLINE[p], b = SPLINE[q]; let s = 0, d = 0, g = 0;
    for (let y = 0; y < 4; y++) { const k = clamp(j + y - 1, 0, n - 1) * n; for (let x = 0; x < 4; x++) { const w = a[x] * b[y], c = k + clamp(i + x - 1, 0, n - 1); s += w * S[c]; d += w * D[c]; g += w * G[c]; } }
    row[0] = s; row[1] = d; row[2] = g;
  };
  const height = (i, j, p, q) => {
    const c = j * n + i, u = p / PARTS, v = q / PARTS, r = p ? c + 1 : c, b = q ? c + n : c, e = p ? b + 1 : b;
    const was = u + v < 1 ? old[c] + (old[r] - old[c]) * u + (old[b] - old[c]) * v : old[e] + (old[b] - old[e]) * (1 - u) + (old[r] - old[e]) * (1 - v);
    if (far[c] <= -BAND) return was; if (isle[c] < 0) return was; for (let w = 0; w < 6; w++) { const f = soft[w]; own[w] = (f[c] * (1 - u) + f[r] * u) * (1 - v) + (f[b] * (1 - u) + f[e] * u) * v; } const [cliffs, tall, rugged, wide, lower] = own, peak = Math.max(1, own[5]);
    at(i, j, p, q); let s = row[0]; if (s > 0) s *= lower; const D0 = row[1], g = row[2] * lower, x = (i + u) * size - half + sx, z = (j + v) * size - half + sz; if (D0 < -200) return was;
    // What the coast is like here: 0 a beach, 1 a cliff
    let k = ease(0.28, 0.72, cliffs + 0.62 * noise2(x / 330, z / 330, 831) + 0.22 * noise2(x / 120, z / 120, 833) + (g - 22) / 90), open = 0, rise = 0, sum = 0;
    for (const b of bays) { const K = b[3] ?? 1, ax = (i + u) * size - half - b[0], az = (j + v) * size - half - b[1], sn = Math.sin(b[2]), cs = Math.cos(b[2]), U = ax * sn - az * cs + 42 * K * noise2(x / 130, z / 130, 883), V = az * sn + ax * cs + 42 * K * noise2(x / 130, z / 130, 907), q = 1 - ease(0, 170 * Math.sqrt(K), Math.hypot(Math.max(-290 * K - U, U - 330 * K, 0), Math.max(Math.abs(V) - 120 * K, 0))); if (q > 0) { open = Math.max(open, q); const e = Math.hypot(Math.max(-170 * K - U, 0), Math.max(Math.abs(V) - 60 * K, 0)), w = q * q * q; sum += w; rise += w * (0.36 * (Math.sqrt(e * e + 12000 * K) - 110 * Math.sqrt(K)) + 2.2 * noise2(x / 90, z / 90, 887) + 0.9 * noise2(x / 37, z / 37, 911)); } } if (sum > 0) rise /= sum; // a wide bay with level ground behind it
    k *= 1 - open;
    const small = ease(45, 150, wide), d = D0 - mix(44, 8, k) * small + 24 * noise2(x / 205, z / 205, 837) + (mix(7, 13, k) * noise2(x / 78, z / 78, 839) + (1.5 + 5.5 * k) * noise2(x / 27, z / 27, 853)) * mix(0.35, 1, small); let y;
    if (d > 0) {
      const up = Math.max(s, 0), high = ease(4, 60, up), share = Math.min(1, up / peak), n1 = lie(x, z, 290, 857), n2 = lie(x, z, 118, 859), r3 = Math.sqrt(lie(x, z, 96, 863) ** 2 + 0.012), r4 = Math.sqrt(lie(x, z, 41, 869) ** 2 + 0.02);
      const hill = peak * mix(share, share ** 1.6, 0.55 * ease(25, 80, peak)) * (1 + rugged * high * (0.50 * n1 + 0.27 * n2)) + rugged * high * (15 * (0.34 - r3) + 8 * (0.34 - r4) + 1.6 * noise2(x / 19, z / 19, 867)); // shoulders and valleys, sharp spurs on them, and crags
      const dune = 1.5 * Math.exp(-(((d - 46) / 15) ** 2)) * (0.6 + 0.8 * noise2(x / 52, z / 52, 877)), sand = 3.1 * (1 - Math.exp(-d / 34)) + dune + hill * ease(18, 190, d);
      const top = clamp((7 + 0.62 * g) * tall * (1 + 0.35 * noise2(x / 190, z / 190, 881)), 4, 46), run = 9 + top * 0.32, face = top * (0.13 * ease(0, 5, d) + 0.87 * ease(5, 5 + run, d)), rock = mix(face, Math.max(hill, face * 0.62), ease(26, 170, d));
      y = mix(sand, rock, k); if (open > 0) y = mix(y, Math.min(sand, least(y, 5.5 + rise, 8)), open);
    } else {
      const a = -d, slope = mix(0.06 * a + 0.0012 * a * a, 8.5 * ease(0, 15, a) + 0.42 * a, k); y = -slope + Math.min(0, least(s + slope, 0, 5)) * ease(0, 26, a);
      y = Math.min(y, mix(y, s, ease(70, 170, a))); // away from the shore never shallower than it was
    }
    return mix(y, was, ease(140, 200, -D0));
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (far[j * n + i] > -BAND) h[j * n + i] = height(i, j, 0, 0);
  const index = new Int16Array(m * m).fill(-1), list = [];
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { let most = -Infinity; for (let j = b * BLOCK; j <= (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i <= (a + 1) * BLOCK; i++) most = Math.max(most, h[j * n + i]); if (most > FINE) { index[b * m + a] = list.length; list.push([a, b]); } }
  const tiles = new Float32Array(list.length * SIDE * SIDE);
  for (const [t, [a, b]] of list.entries()) {
    const o = t * SIDE * SIDE, plain = (x, z) => x < 0 || z < 0 || x >= m || z >= m || index[z * m + x] < 0, edge = [plain(a, b - 1), plain(a, b + 1), plain(a - 1, b), plain(a + 1, b)], whole = BLOCK * PARTS;
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
      const i = a * BLOCK + Math.floor(x / PARTS), j = b * BLOCK + Math.floor(y / PARTS), p = x % PARTS, q = y % PARTS; let v;
      if (!p && !q) v = h[j * n + i];
      else if (p && !q && ((!y && edge[0]) || (y === whole && edge[1]))) v = mix(h[j * n + i], h[j * n + i + 1], p / PARTS); // beside a coarse block the edge is as straight as there
      else if (q && !p && ((!x && edge[2]) || (x === whole && edge[3]))) v = mix(h[j * n + i], h[j * n + n + i], q / PARTS);
      else v = height(i, j, p, q);
      tiles[o + y * SIDE + x] = v;
    }
  }
  const fine = { index, tiles, m }; build(h, n, size, half, fine, homes, works); return fine;
}

// How much level ground each building stands on: that many metres round its middle, and how many more until the ground is as it was
export const PADS = { house: [7, 7], long: [10, 8], barn: [9, 8], shed: [4, 5], boathouse: [6, 5], chapel: [10, 8], light: [9, 9], mast: [12, 10], hut: [5, 5], tank: [5, 5] };
export const ROAD = 1.7; // metres: half the width of a lane
// Lanes are smoothed along their length and cut level across, buildings stand on level ground. works: [{ x, z, reach, at(x, z, h) }], for whoever has to change the ground altogether
const SMALL = new Set(['hut', 'shed', 'tank']);
function build(h, n, size, half, { index, tiles, m }, homes, works) {
  const jobs = [], step = size / PARTS, top = (x, z) => { const a = clamp((x + half) / size, 0, n - 1.001), b = clamp((z + half) / size, 0, n - 1.001), t = index[Math.floor(b / BLOCK) * m + Math.floor(a / BLOCK)]; if (t < 0) return h[Math.round(b) * n + Math.round(a)];
    const X = (a % BLOCK) * PARTS, Z = (b % BLOCK) * PARTS, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = t * SIDE * SIDE + j * SIDE + i; return (tiles[k] * (1 - u) + tiles[k + 1] * u) * (1 - v) + (tiles[k + SIDE] * (1 - u) + tiles[k + SIDE + 1] * u) * v; };
  for (const home of homes) {
    for (const line of home.roads) {
      const p = []; for (let i = 0; i + 3 < line.length; i += 2) { const l = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]), c = Math.max(1, Math.round(l / 6)); for (let q = 0; q < c; q++) p.push([line[i] + ((line[i + 2] - line[i]) * q) / c, line[i + 1] + ((line[i + 3] - line[i + 1]) * q) / c]); } p.push([line.at(-2), line.at(-1)]);
      let y = p.map(([x, z]) => top(x, z)); for (let r = 0; r < 8; r++) y = y.map((v, i) => (i && i < y.length - 1 ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v));
      const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1]));
      jobs.push({ x0: x0 - 12, x1: x1 + 12, z0: z0 - 12, z1: z1 + 12, at: (x, z, was) => { let best = 144, w = was; for (let i = 0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = clamp(((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - p[i][0] - dx * t, ez = z - p[i][1] - dz * t, d = ex * ex + ez * ez; if (d < best) { best = d; w = y[i] + (y[i + 1] - y[i]) * t; } } return best >= 144 ? was : mix(w, was, ease(3.2, 11, Math.sqrt(best))); } });
    }
  }
  for (const home of homes) { // after all lanes, also those that lead past from another place
    // Level ground for each building. Between two of them it goes from the one level to the other, and under each it keeps its own
    const pads = []; for (const [kind, x, z] of home.parts) {
      const P = PADS[kind]; if (!P) continue; const main = SMALL.has(kind) && home.parts.find((o) => PADS[o[0]] && !SMALL.has(o[0]) && Math.hypot(o[1] - x, o[2] - z) < PADS[o[0]][0] + P[0] + 7); // a hut beside a mast shares its level
      pads.push({ x, z, y: main ? top(main[1], main[2]) : top(x, z), flat: P[0] + 2, R: P[0] + P[1] + 2 }); // 2 m more, because the net has a place only every 5 m
    }
    if (pads.length) jobs.push({
      x0: Math.min(...pads.map((p) => p.x - p.R)), x1: Math.max(...pads.map((p) => p.x + p.R)), z0: Math.min(...pads.map((p) => p.z - p.R)), z1: Math.max(...pads.map((p) => p.z + p.R)),
      at: (x, z, was) => { let most = 0, sum = 0, y = 0; for (const p of pads) { const d = Math.hypot(x - p.x, z - p.z); if (d >= p.R) continue; const w = 1 - ease(p.flat, p.R, d), k = w / (1.0001 - w); most = Math.max(most, w); sum += k; y += k * p.y; } return sum > 0 ? mix(was, y / sum, most) : was; },
    });
  }
  for (const w of works) jobs.push({ x0: w.x - w.reach, x1: w.x + w.reach, z0: w.z - w.reach, z1: w.z + w.reach, at: w.at });
  for (const q of jobs) {
    const on = (x, z) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1, a0 = clamp(Math.floor((q.x0 + half) / size), 0, n - 1), a1 = clamp(Math.ceil((q.x1 + half) / size), 0, n - 1), b0 = clamp(Math.floor((q.z0 + half) / size), 0, n - 1), b1 = clamp(Math.ceil((q.z1 + half) / size), 0, n - 1);
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const x = i * size - half, z = j * size - half; if (on(x, z)) h[j * n + i] = q.at(x, z, h[j * n + i]); }
    for (let b = Math.max(0, Math.floor((b0 - 1) / BLOCK)); b <= Math.min(m - 1, Math.floor(b1 / BLOCK)); b++) for (let a = Math.max(0, Math.floor((a0 - 1) / BLOCK)); a <= Math.min(m - 1, Math.floor(a1 / BLOCK)); a++) {
      const t = index[b * m + a]; if (t < 0) continue; for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const X = a * BLOCK * size + x * step - half, Z = b * BLOCK * size + y * step - half, c = t * SIDE * SIDE + y * SIDE + x; if (on(X, Z)) tiles[c] = q.at(X, Z, tiles[c]); }
    }
  }
}
