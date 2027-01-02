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
  let a = h.slice(), b = h.slice(); const at = [], much = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const c = j * n + i; if (h[c] >= from) { at.push(c); much.push(ease(from, from + 35, h[c])); } }
  for (let r = 0; r < rounds; r++) {
    for (let o = 0; o < at.length; o++) { const c = at[o], k = much[o]; b[c] = a[c] + k * ((a[c] * 4 + (a[c + 1] + a[c - 1] + a[c + n] + a[c - n]) * 2 + a[c + n + 1] + a[c + n - 1] + a[c - n + 1] + a[c - n - 1]) / 16 - a[c]); }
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

// What the islands are like. The largest of a map is high, with cliffs; the others take turns, so that no two neighbours are alike.
// cliffs: how much of its coast is one. tall: how high those are. rugged: how broken inside. low: how high the hill is against what it was. heads: how many headlands drop into the sea.
// beach: more sand or less. wood and bare: how much grows there, and how much naked rock shows
const KINDS = {
  high: { cliffs: 0.5, tall: 1.2, rugged: 1.1, low: 1, heads: 2, beach: 0, wood: 0, bare: 0.1 },
  wooded: { cliffs: 0.2, tall: 0.85, rugged: 0.8, low: 0.95, heads: 1, beach: 0, wood: 0.5, bare: 0 },
  dunes: { cliffs: -0.45, tall: 0.6, rugged: 0.5, low: 0.85, heads: 0, beach: 1.4, wood: -1.5, bare: 0 },
  bare: { cliffs: 0.5, tall: 1.05, rugged: 1.25, low: 1.05, heads: 2, beach: -0.6, wood: -1.5, bare: 1 },
  // South, the Mediterranean: pale limestone that falls steeply into the sea, terraces, little sand
  limestone: { cliffs: 0.7, tall: 1.35, rugged: 0.95, low: 1.05, heads: 3, beach: -0.5, wood: -0.4, bare: 0.35 },
  terraces: { cliffs: 0.22, tall: 0.9, rugged: 0.6, low: 0.95, heads: 1, beach: -0.2, wood: -0.2, bare: 0 },
  pines: { cliffs: 0.45, tall: 1, rugged: 0.8, low: 0.9, heads: 2, beach: 0.1, wood: 0.4, bare: 0.1 },
  scorched: { cliffs: 0.6, tall: 1.1, rugged: 1.1, low: 1, heads: 2, beach: -0.6, wood: -1.5, bare: 0.8 },
  // West, the coast of America: low land that the ice has rubbed smooth, woods down to the granite of the shore, and long banks of sand
  spruce: { cliffs: 0.1, tall: 0.4, rugged: 0.35, low: 0.64, heads: 1, beach: -0.5, wood: 0.75, bare: 0.15 },
  farmland: { cliffs: -0.1, tall: 0.35, rugged: 0.3, low: 0.56, heads: 0, beach: 0.3, wood: 0, bare: 0 },
  sandbank: { cliffs: -0.6, tall: 0.4, rugged: 0.3, low: 0.5, heads: 0, beach: 1.6, wood: -0.5, bare: 0 },
  granite: { cliffs: 0.35, tall: 0.6, rugged: 0.65, low: 0.7, heads: 2, beach: -0.7, wood: 0.15, bare: 0.9 },
}, TURN = ['wooded', 'dunes', 'bare', 'high'], TURNS = { south: ['terraces', 'scorched', 'pines', 'limestone'], west: ['sandbank', 'spruce', 'granite', 'farmland'] }, FIRST = { south: 'limestone', west: 'farmland' };
function kindsOf(isles, style, land, size, half) {
  const named = (q) => { let best = 420, kind = null; for (const p of land.islands) { const d = Math.hypot(q.x * size - half - p[0], q.z * size - half - p[1]); if (d < best) { best = d; kind = p[5]; } } return kind; };
  const order = isles.map((_, i) => i).sort((p, q) => isles[q].cells - isles[p].cells || p - q), out = []; let k = 0;
  order.forEach((i, at) => { const turn = TURNS[style] ?? TURN; let name = at ? turn[k++ % turn.length] : FIRST[style] ?? 'high'; if (name === 'dunes' && isles[i].cells > 300) name = 'wooded'; out[i] = (style && named(isles[i])) ?? name; }); return out; // a broad island keeps its height, because boats hide behind it
}
// What the island round a place is like, for plants and the picture: { wood, bare }
export function natureAt(isles, x, z, out = {}) { let sum = 0, wood = 0, bare = 0; for (const q of isles) { const w = (Math.max(1, Math.hypot(q.x - x, q.z - z) / q.r)) ** -6; sum += w; wood += w * KINDS[q.kind].wood; bare += w * KINDS[q.kind].bare; } out.wood = sum > 0 ? wood / sum : 0; out.bare = sum > 0 ? bare / sum : 0; return out; }
// Two sizes of noise, each turned away from the grid, so that no hill follows it. About -1 to 1
const lie = (x, z, w, s) => noise2((x * 0.829 - z * 0.559) / w, (x * 0.559 + z * 0.829) / w, s) * 1.15 + 0.5 * noise2((x * 0.391 + z * 0.920) / (w * 0.47), (z * 0.391 - x * 0.920) / (w * 0.47), s + 1);

// Gullies and the spurs between them, running down a slope whose way down is (dx, dz): 1 on a spur, -1 in the bed. Rows of waves across the slope, each laid out from
// a point of its own, which melt into each other where the slope turns, so that gullies meet and fork as running water makes them
const KEPT = 4096, cellKey = new Float64Array(KEPT).fill(NaN), cellIs = new Float64Array(KEPT * 3); // what a cell is like, kept because its neighbours ask for it again and again
function cell(i, j, seed) {
  const key = ((i + 32768) * 65536 + j + 32768) * 1024 + seed, k = ((i * 73 + j * 1031 + seed * 7) & (KEPT - 1)); if (cellKey[k] !== key) { cellKey[k] = key; cellIs[k * 3] = 0.5 * noise2(i * 1.37 + 0.4, j * 1.37 + 0.2, seed); cellIs[k * 3 + 1] = 0.5 * noise2(i * 1.37 + 0.8, j * 1.37 + 0.6, seed + 1); cellIs[k * 3 + 2] = 3 * noise2(i * 0.73, j * 0.73, seed + 2); }
  return k * 3;
}
function gullies(x, z, dx, dz, w, seed) {
  const X = x / w, Z = z / w, i = Math.floor(X), j = Math.floor(Z); let a = 0, b = 0, sum = 0;
  for (let q = -1; q <= 2; q++) for (let p = -1; p <= 2; p++) {
    const c = cell(i + p, j + q, seed), ex = X - i - p - cellIs[c], ez = Z - j - q - cellIs[c + 1], d = ex * ex + ez * ez; if (d > 2.25) continue;
    const k = (1 - d / 2.25) ** 3, v = (ex * -dz + ez * dx) * 6.2832 + cellIs[c + 2]; a += k * Math.cos(v); b += k * Math.sin(v); sum += k;
  }
  return sum > 0 ? 2 * Math.hypot(a, b) / sum * (1 - 2 * Math.abs(Math.sin(Math.atan2(b, a) / 2))) * 0.5 : 0;
}

// Cubic pieces through four neighbours, for each of the PARTS places between two of them
const SPLINE = Array.from({ length: PARTS }, (_, q) => { const t = q / PARTS, u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6]; }), SLOPE = Array.from({ length: PARTS }, (_, q) => { const t = q / PARTS, u = 1 - t; return [-u * u / 2, (3 * t * t - 4 * t) / 2, (4 * u - 3 * u * u) / 2, t * t / 2]; }); // and how steep they are

// `h`: heights of the coarse net, changed in place. Returns the fine net: for each block the number of its tile or -1, and the tiles one after the other
export function shapeIsles(h, n, size, half, land, homes = [], coves = [], style = null) {
  const bays = [...(land.bays ?? []), ...coves]; // the same thing in two sizes: [x, z, direction out to sea, size]
  const [sx, sz] = land.shift, S = smoothed(h, n, 7); for (let c = 0; c < S.length; c++) S[c] += LIFT * ease(-50, -8, S[c]); const { far, isle, isles } = shores(S, n, size), D = smoothed(far, n, 2, -BAND - 40), old = h.slice(), G = new Float32Array(n * n), m = (n - 1) / BLOCK;
  const like = kindsOf(isles, style, land, size, half).map((k) => KINDS[k]), layers = style === 'west' ? 0.12 : 1; // west: old rock without steps
  for (let c = 0; c < G.length; c++) G[c] = Math.max(0, S[c]); { const g = smoothed(G, n, 14, -1); G.set(g); } // how high the land is around a place
  isles.forEach((q, i) => { q.low = Math.min(1.08, (0.44 * q.broad + 27) / q.top) * like[i].low; }); // a small island is no steep cone
  // What belongs to an island goes over softly into what belongs to the next one, for those that have grown together
  const kinds = isles.map((q, i) => [like[i].cliffs, like[i].tall, like[i].rugged, q.broad, q.low, q.top * q.low, like[i].beach]), mean = [0, 1, 2, 3, 4, 5, 6].map((e) => kinds.reduce((a, k) => a + k[e], 0) / Math.max(1, kinds.length)), soft = mean.map((m, e) => { const f = new Float32Array(n * n); for (let c = 0; c < f.length; c++) f[c] = isle[c] >= 0 ? kinds[isle[c]][e] : m; return isles.length > 1 ? smoothed(f, n, 9, -1000) : f; }), own = new Float64Array(8);
  // Headlands: in a few directions the hill runs on into the sea and ends in a cliff, away from the bays
  soft.push(smoothed((() => {
    const f = new Float32Array(n * n), out = isles.map((q, i) => { // where the coast lies in each direction, and how well a headland would stand there
      const all = []; for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832; let r = 1; while (r < 200) { const c = Math.round(q.z + Math.sin(a) * r) * n + Math.round(q.x + Math.cos(a) * r); if (!(S[c] > 0)) break; r++; } const x = (q.x + Math.cos(a) * r) * size - half, z = (q.z + Math.sin(a) * r) * size - half; if (bays.some((b) => Math.hypot(b[0] - x, b[1] - z) < 240 + 170 * (b[3] ?? 1))) continue; all.push([a, 0.5 + 0.5 * noise2(x / 90, z / 90, 919) + 0.004 * r]); }
      const best = []; for (const [a] of all.sort((p, q) => q[1] - p[1])) { if (best.length < like[i].heads && best.every((e) => Math.cos(e - a) < 0.3)) best.push(a); } return best; });
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i, q = isles[isle[c]]; if (!q) continue; const a = Math.atan2(j - q.z, i - q.x) + 0.35 * noise2(i / 9, j / 9, 923); for (const e of out[isle[c]]) f[c] = Math.max(f[c], ease(0.86, 0.985, Math.cos(a - e))); } return f;
  })(), n, 3, -1000));
  const row = new Float64Array(6); let sandy = 0;
  const worn = new Float32Array(n * n); // how much is taken off summits that stand up alone, so that none ends in a needle
  const at = (i, j, p, q) => { // S, D and G at a place of the fine net, and the way S rises
    const a = SPLINE[p], b = SPLINE[q], da = SLOPE[p], db = SLOPE[q]; let s = 0, d = 0, g = 0, sx = 0, sz = 0, o = 0;
    for (let y = 0; y < 4; y++) { const k = clamp(j + y - 1, 0, n - 1) * n; for (let x = 0; x < 4; x++) { const w = a[x] * b[y], c = k + clamp(i + x - 1, 0, n - 1); s += w * S[c]; d += w * D[c]; g += w * G[c]; o += w * worn[c]; sx += da[x] * b[y] * S[c]; sz += a[x] * db[y] * S[c]; } }
    row[0] = s; row[1] = d; row[2] = g; row[3] = sx / size; row[4] = sz / size; row[5] = o;
  };
  const height = (i, j, p, q) => {
    const c = j * n + i, u = p / PARTS, v = q / PARTS, r = p ? c + 1 : c, b = q ? c + n : c, e = p ? b + 1 : b;
    const was = u + v < 1 ? old[c] + (old[r] - old[c]) * u + (old[b] - old[c]) * v : old[e] + (old[b] - old[e]) * (1 - u) + (old[r] - old[e]) * (1 - v);
    if (far[c] <= -BAND) return was; if (isle[c] < 0) return was; for (let w = 0; w < 8; w++) { const f = soft[w]; own[w] = (f[c] * (1 - u) + f[r] * u) * (1 - v) + (f[b] * (1 - u) + f[e] * u) * v; } const [cliffs, tall, rugged, wide, lower, , beach] = own, peak = Math.max(1, own[5]);
    at(i, j, p, q); let s = row[0]; if (s > 0) s *= lower; const D0 = row[1], g = row[2] * lower, x = (i + u) * size - half + sx, z = (j + v) * size - half + sz; if (D0 < -200) return was;
    // What the coast is like here: 0 a beach, 1 a cliff
    let k = ease(0.28, 0.72, cliffs + 0.62 * noise2(x / 330, z / 330, 831) + 0.22 * noise2(x / 120, z / 120, 833) + (g - 22) / 90), open = 0, rise = 0, sum = 0; sandy = 0;
    for (const b of bays) { const K = b[3] ?? 1, ax = (i + u) * size - half - b[0], az = (j + v) * size - half - b[1]; if (ax * ax + az * az > (372 * K + 170 * Math.sqrt(K)) ** 2 + (162 * K + 170 * Math.sqrt(K)) ** 2) continue; const sn = Math.sin(b[2]), cs = Math.cos(b[2]), U = ax * sn - az * cs + 42 * K * noise2(x / 130, z / 130, 883), V = az * sn + ax * cs + 42 * K * noise2(x / 130, z / 130, 907), q = 1 - ease(0, 170 * Math.sqrt(K), Math.hypot(Math.max(-290 * K - U, U - 330 * K, 0), Math.max(Math.abs(V) - 120 * K, 0))); if (q > 0) { open = Math.max(open, q); const e = Math.hypot(Math.max((K < 1 ? -75 : -170) * K - U, 0), Math.max(Math.abs(V) - 60 * K, 0)), w = q * q * q; sum += w; rise += w * (0.36 * (Math.sqrt(e * e + 12000 * K) - 110 * Math.sqrt(K)) + 2.2 * noise2(x / 90, z / 90, 887) + 0.9 * noise2(x / 37, z / 37, 911)); } } if (sum > 0) rise /= sum; // a wide bay with level ground behind it
    const head = own[7] * (1 - open); k = Math.max(k, head) * (1 - open);
    // A low sandy island keeps its breadth, but not on the small map, where ships need the water between the islands. Sand lies only in bays. Everywhere else the sea has cut a rough shelf into the rock, with the turf above it on a low edge
    const small = ease(45, 150, wide), bayish = noise2(x / 205, z / 205, 837), lap = noise2(x / 78, z / 78, 839); sandy = Math.max(ease(0.30, 0.62, open), ease(0.10, 0.34, -bayish * 1.1 - lap * 0.35 + 0.25 * noise2(x / 410, z / 410, 843) + beach * 0.6) * (1 - k)); const hard = 1 - sandy;
    const d = D0 - mix(44 - (n > 300 ? 24 : 0) * Math.max(0, beach), 8, Math.max(k, hard * 0.75)) * small + 34 * head + 42 * bayish * (1 - head) + (mix(7, 21, hard) * lap + (1.2 + 8.5 * hard) * noise2(x / 27, z / 27, 853)) * mix(0.35, 1, small); let y; const fine1 = noise2(x / 13, z / 13, 871), fine2 = noise2(x / 34, z / 34, 873);
    if (d > 0) {
      const up = Math.max(s, 0), high = ease(6, 46, up), share = Math.min(1, up / peak), steep = Math.hypot(row[3], row[4]), fx = steep > 1e-4 ? -row[3] / steep : 1, fz = steep > 1e-4 ? -row[4] / steep : 0;
      // Long ridges with saddles between them, and gullies that run down from them to the shore
      const wx = x + 55 * noise2(x / 240, z / 240, 861), wz = z + 55 * noise2(x / 240, z / 240, 865), r1 = 1 - Math.min(1, 2.1 * Math.abs(lie(wx, wz, 330, 857))), r2 = 1 - Math.min(1, 2.1 * Math.abs(lie(wx, wz, 145, 859))), run = ease(0.05, 0.32, steep);
      let hill = least(peak * mix(share, 1 - (1 - share) ** 2.3, 0.7) + 12 * head * ease(0, 60, d), 8 + 16 * head + Math.max(0, d) * (0.56 + 0.34 * noise2(x / 270, z / 270, 891)) * (0.45 + 0.55 * ease(25, 85, d)), 26) * (1 + rugged * ease(0.06, 0.5, share) * (0.62 * (r1 - 0.42) + 0.27 * (r2 - 0.45)));
      hill = least(hill, 20 + 1.15 * g, 24); // old mountains, worn round: no summit stands far above the land about it
      const cut = ease(3, 34, hill) * run * rugged; if (cut > 0) hill += cut * (Math.min(11, 2.2 + hill * 0.13) * (gullies(x, z, fx, fz, 74, 875) - 0.25) + Math.min(4.2, 1 + hill * 0.05) * (gullies(x, z, fx, fz, 31, 879) - 0.2));
      // Old lava in layers: each ends in a cliff, with grass on the step below it. The layers lie a little askew and their edges are broken off in places
      const P = 25, L = (hill + 7 * lie(x, z, 260, 881) + 0.035 * x - 0.022 * z) / P, e = L - Math.floor(L), w = 0.115, band = noise2(Math.floor(L) * 7.3 + x / 105, z / 105 - Math.floor(L) * 3.1, 885) + 0.45 * noise2(x / 29, z / 29, 887), edge = ease(-0.16, 0.14, band + 0.25 * (cliffs - 0.4)) * ease(9, 20, hill) * ease(0.10, 0.28, steep) * clamp(0.55 + 0.5 * rugged, 0, 1) * layers;
      hill += edge * P * (0.74 * (ease(0.5 - w, 0.5 + w, e) - e)) + ease(2, 16, hill) * (1.5 * fine2 + 0.8 * fine1) * (1 + edge);
      const rolling = (2.1 * fine2 + 2.6 * lap + 0.7 * fine1) * ease(14, 60, d) * (1 - 0.75 * open);
      const dune = (2.3 + 1.9 * Math.max(0, beach)) * Math.exp(-(((d - 44) / 13) ** 2)) * (0.6 + 0.9 * noise2(x / 41, z / 41, 877)), sand = 3.1 * (1 - Math.exp(-d / 30)) + dune + rolling + hill * ease(16, 150, d);
      const lip = 11 + 9 * fine2 + 5 * lap, stepUp = 2.4 + 2.6 * noise2(x / 62, z / 62, 889) + 0.10 * Math.min(40, g), shelf = (0.25 + 0.085 * Math.min(d, 22)) * (1 + 0.5 * fine2) + 0.75 * Math.max(0, fine1) * ease(0, 8, d), rim = shelf + Math.max(1.3, stepUp) * ease(lip - 3, lip + 4, d) + 0.055 * Math.max(0, d - lip) * ease(lip, lip + 40, d) * (1 - ease(90, 200, d)) + rolling * 0.8, stony = Math.max(rim, mix(rim, rim * 0.5 + hill, ease(10, 90, d)));
      const top = clamp((9 + 0.66 * g + 13 * head) * tall * (1 + 0.45 * noise2(x / 190, z / 190, 881) + 0.2 * fine2), 5, 58), foot = 8 + top * 0.20, face = top * (0.10 * ease(0, 5, d) + 0.52 * ease(4, 4 + foot * 0.55, d) + 0.38 * ease(4 + foot * 0.75, 5 + foot * 1.25, d)), rock = mix(face, Math.max(hill, face * 0.7), ease(24, 130, d));
      y = mix(mix(stony, sand, sandy), rock, k); if (open > 0) y = mix(y, Math.min(sand, least(y, 4.6 + rise * 1.25 + rolling * 0.5, 8)), open);
      if (row[5] > 0) y = Math.max(y - row[5] * ease(0, 12, d), Math.min(y, 1.5));
    } else {
      const a = -d, slope = mix(mix(0.13 * a + 0.0012 * a * a, 0.06 * a + 0.0012 * a * a, sandy), 8.5 * ease(0, 15, a) + 0.42 * a, k); y = -slope + Math.min(0, least(s + slope, 0, 5)) * ease(0, 26, a);
      y += hard * (1 - k * 0.6) * ease(0, 6, a) * (1 - ease(34, 85, a)) * (2.6 * Math.max(0, fine2 * 1.3 + fine1 * 0.7 + 0.1) + 0.5 * fine1); // reefs, some of them awash
      y = Math.min(y, mix(y, s, ease(70, 170, a))); // away from the shore never shallower than it was
    }
    return mix(y, was, ease(140, 200, -D0));
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (far[j * n + i] > -BAND) h[j * n + i] = height(i, j, 0, 0);
  for (let pass = 0; pass < 8; pass++) {
    const sharp = []; for (let j = 3; j < n - 3; j++) for (let i = 3; i < n - 3; i++) { const q = j * n + i, tall = h[q] > 40; if (h[q] < 4 || far[q] <= -BAND) continue; const over = h[q] - Math.max(h[q - 1], h[q + 1], h[q - n], h[q + n], h[q - n - 1], h[q - n + 1], h[q + n - 1], h[q + n + 1]); if (over > (tall ? 8 : 4.5)) { worn[q] += (over - (tall ? 6 : 3)) * 2.2; sharp.push([i, j]); } }
    if (!sharp.length) break; for (const [i, j] of sharp) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (far[b * n + a] > -BAND) h[b * n + a] = height(a, b, 0, 0);
  }
  const index = new Int16Array(m * m).fill(-1), list = [];
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { let most = -Infinity; for (let j = b * BLOCK; j <= (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i <= (a + 1) * BLOCK; i++) most = Math.max(most, h[j * n + i]); if (most > FINE) { index[b * m + a] = list.length; list.push([a, b]); } }
  const tiles = new Float32Array(list.length * SIDE * SIDE), sand = new Uint8Array(tiles.length);
  for (const [t, [a, b]] of list.entries()) {
    const o = t * SIDE * SIDE, plain = (x, z) => x < 0 || z < 0 || x >= m || z >= m || index[z * m + x] < 0, edge = [plain(a, b - 1), plain(a, b + 1), plain(a - 1, b), plain(a + 1, b)], whole = BLOCK * PARTS;
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
      const i = a * BLOCK + Math.floor(x / PARTS), j = b * BLOCK + Math.floor(y / PARTS), p = x % PARTS, q = y % PARTS; let v;
      if (!p && !q) v = h[j * n + i];
      else if (p && !q && ((!y && edge[0]) || (y === whole && edge[1]))) v = mix(h[j * n + i], h[j * n + i + 1], p / PARTS); // beside a coarse block the edge is as straight as there
      else if (q && !p && ((!x && edge[2]) || (x === whole && edge[3]))) v = mix(h[j * n + i], h[j * n + n + i], q / PARTS);
      else v = height(i, j, p, q);
      if (!p && !q) { sandy = 0; height(i, j, 0, 0); } tiles[o + y * SIDE + x] = v; sand[o + y * SIDE + x] = 255 * sandy;
    }
  }
  const kind = kindsOf(isles, style, land, size, half), fine = { index, tiles, m, sand, isles: isles.map((q, i) => ({ x: q.x * size - half, z: q.z * size - half, r: Math.sqrt(q.cells / 3.1416) * size, kind: kind[i] })) }; // isles: what each is like. sand: how much of it lies at a place, 0 to 255 (only for the picture) 
  build(h, n, size, half, fine, homes); return fine;
}

// How much level ground each building stands on: that many metres round its middle, and how many more until the ground is as it was
export const PADS = { house: [7, 7], long: [10, 8], barn: [9, 8], shed: [4, 5], boathouse: [6, 5], chapel: [10, 8], light: [9, 9], mast: [12, 10], hut: [5, 5], tank: [5, 5] };
// The buildings of the Mediterranean and the American islands (homekit-south.js, homekit-west.js)
for (const [names, pad] of [['s_house0 s_house1 s_house2 s_house3 s_house4', [4.8, 6.5]], ['s_villa0 s_villa1', [10, 10]], ['s_hotel', [16, 14]], ['s_taverna', [9, 8]], ['s_church', [9, 9]], ['s_mill', [6, 6]], ['s_store', [4, 5]], ['s_hut', [4, 4]], ['a_cape0 a_farm1 a_farm2', [7.5, 7]], ['a_cape1', [12.5, 8]], ['a_farm0', [8, 8.5]], ['a_beach0 a_beach1', [6.5, 7.5]], ['a_store', [7.5, 9.5]], ['a_diner', [10.5, 9.5]], ['a_motel', [17.5, 11]], ['a_church', [7, 11]], ['a_tower', [7, 7]], ['a_shack0 a_shack1', [5.5, 7.5]], ['a_barn', [11, 10]], ['a_shed', [3, 3]]]) for (const name of names.split(' ')) PADS[name] = pad;
export const ROAD = 1.7; // metres: half the width of a lane
// Kinds of roads, as `made` of a place names them, one number for each of its roads: 0 a lane of gravel, 1 a lane paved with stone, 2 a street with pavements on both sides, 3 a paved road. Half their width
export const WAYS = [ROAD, 1.6, 7.1, 2.9], wayOf = (home, i) => home.made?.[i] ?? 0, halfOf = (home, i) => WAYS[wayOf(home, i)];
export const QUAY = 1.72; // metres: how high a quay lies over the sea. part: ['quay', x, z, way out to sea, length along the water, depth inland], x and z in the middle of its edge
// Lanes are smoothed along their length and cut level across, buildings stand on level ground.
const SMALL = new Set(['hut', 'shed', 'tank']);
function build(h, n, size, half, fine, homes) {
  const { index, tiles, m } = fine;
  const jobs = [], top = (x, z) => { const a = clamp((x + half) / size, 0, n - 1.001), b = clamp((z + half) / size, 0, n - 1.001), t = index[Math.floor(b / BLOCK) * m + Math.floor(a / BLOCK)]; if (t < 0) return h[Math.round(b) * n + Math.round(a)];
    const X = (a % BLOCK) * PARTS, Z = (b % BLOCK) * PARTS, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = t * SIDE * SIDE + j * SIDE + i; return (tiles[k] * (1 - u) + tiles[k + 1] * u) * (1 - v) + (tiles[k + SIDE] * (1 - u) + tiles[k + SIDE + 1] * u) * v; };
  const quays = homes.flatMap((h) => h.parts.filter((p) => p[0] === 'quay')); const level_ = (end, beyond) => { if (quays.length) apply(h, n, size, half, fine, quays.map(([, x, z, deg, long, deep]) => { // level behind the edge, and water deep enough for boats before it
    const a = (deg * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), r = Math.hypot(long / 2, 70) + 20; return { x0: x - r, x1: x + r, z0: z - r, z1: z + r, at: (px, pz, was) => { const u = (px - x) * fx + (pz - z) * fz, t = Math.max(0, Math.abs((px - x) * -fz + (pz - z) * fx) - long / 2), want = mix(QUAY - 0.16, Math.min(was, -3.4), ease(-5.2, 3.4, u)), w = (1 - ease(1, beyond, t)) * (u > 0 ? 1 - ease(26, 62, u) : 1 - ease(deep + end, deep + beyond, -u)); return mix(was, want, w); } };
  })); }; level_(0, 16);
  for (const home of homes) {
    for (const [k, line] of home.roads.entries()) { const level = halfOf(home, k) + 2.7, soft = level + 8.6, far = soft * soft;
      const p = []; for (let i = 0; i + 3 < line.length; i += 2) { const l = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]), c = Math.max(1, Math.round(l / 6)); for (let q = 0; q < c; q++) p.push([line[i] + ((line[i + 2] - line[i]) * q) / c, line[i + 1] + ((line[i + 3] - line[i + 1]) * q) / c]); } p.push([line.at(-2), line.at(-1)]);
      let y = p.map(([x, z]) => top(x, z)); for (let r = 0; r < 8; r++) y = y.map((v, i) => (i && i < y.length - 1 ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v));
      const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1]));
      jobs.push({ x0: x0 - soft, x1: x1 + soft, z0: z0 - soft, z1: z1 + soft, at: (x, z, was) => { let best = far, w = was; for (let i = 0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = clamp(((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - p[i][0] - dx * t, ez = z - p[i][1] - dz * t, d = ex * ex + ez * ez; if (d < best) { best = d; w = y[i] + (y[i + 1] - y[i]) * t; } } return best >= far ? was : mix(w, was, ease(level, soft, Math.sqrt(best))); } });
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
  apply(h, n, size, half, fine, jobs); level_(1.5, 7); // and once more, since lanes and houses behind it have moved the ground
}
/** Large works, done on a finished floor: [{ x, z, reach, at(x, z, h), sand(x, z, s) }], for whoever has to change the ground altogether (terrain.js). sand: how much of it is left, 0 to 255 */
export function workGround(h, n, size, half, fine, works) {
  // Where they fill up deep water the fine net is made longer. It begins as the coarse one lies there
  const more = []; for (let b = 0; b < fine.m; b++) for (let a = 0; a < fine.m; a++) { if (fine.index[b * fine.m + a] >= 0) continue; let most = -Infinity; for (let j = b * BLOCK; j <= (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i <= (a + 1) * BLOCK; i++) { const x = i * size - half, z = j * size - half; for (const w of works) if (Math.abs(x - w.x) <= w.reach && Math.abs(z - w.z) <= w.reach) most = Math.max(most, w.at(x, z, h[j * n + i])); } if (most > FINE) more.push([a, b]); }
  if (more.length) {
    const N = SIDE * SIDE, had = fine.tiles.length / N, tiles = new Float32Array((had + more.length) * N), sand = new Uint8Array(tiles.length); tiles.set(fine.tiles); sand.set(fine.sand);
    for (const [k, [a, b]] of more.entries()) { fine.index[b * fine.m + a] = had + k; for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const i = Math.min(a * BLOCK + Math.floor(x / PARTS), n - 2), j = Math.min(b * BLOCK + Math.floor(y / PARTS), n - 2), u = a * BLOCK + x / PARTS - i, v = b * BLOCK + y / PARTS - j, c = j * n + i; tiles[(had + k) * N + y * SIDE + x] = u + v < 1 ? h[c] + (h[c + 1] - h[c]) * u + (h[c + n] - h[c]) * v : h[c + n + 1] + (h[c + n] - h[c + n + 1]) * (1 - u) + (h[c + 1] - h[c + n + 1]) * (1 - v); } }
    Object.assign(fine, { tiles, sand });
  }
  apply(h, n, size, half, fine, works.map((w) => ({ x0: w.x - w.reach, x1: w.x + w.reach, z0: w.z - w.reach, z1: w.z + w.reach, at: w.at }))); const { index, tiles, m, sand } = fine, whole = SIDE - 1, plain = (x, z) => x >= 0 && z >= 0 && x < m && z < m && index[z * m + x] < 0;
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const t = index[b * m + a], side = BLOCK * size, x0 = a * side - half, z0 = b * side - half; if (t < 0) continue; for (const w of works) if (x0 < w.x + w.reach && x0 + side > w.x - w.reach && z0 < w.z + w.reach && z0 + side > w.z - w.reach) for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const c = t * SIDE * SIDE + y * SIDE + x; sand[c] = w.sand(x0 + (x * size) / PARTS, z0 + (y * size) / PARTS, sand[c]); } }
  // They reach out into deep water, where the net is coarse: beside it the edge is as straight as there
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
    const o = index[b * m + a] * SIDE * SIDE; if (o < 0) continue; const line = (from, step) => { for (let i = 0; i < whole; i++) if (i % PARTS) { const p = o + from + (i - (i % PARTS)) * step; tiles[o + from + i * step] = mix(tiles[p], tiles[p + PARTS * step], (i % PARTS) / PARTS); } };
    if (plain(a, b - 1)) line(0, 1); if (plain(a, b + 1)) line(whole * SIDE, 1); if (plain(a - 1, b)) line(0, SIDE); if (plain(a + 1, b)) line(whole, SIDE);
  }
}
function apply(h, n, size, half, { index, tiles, m }, jobs) {
  const step = size / PARTS; for (const q of jobs) {
    const on = (x, z) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1, a0 = clamp(Math.floor((q.x0 + half) / size), 0, n - 1), a1 = clamp(Math.ceil((q.x1 + half) / size), 0, n - 1), b0 = clamp(Math.floor((q.z0 + half) / size), 0, n - 1), b1 = clamp(Math.ceil((q.z1 + half) / size), 0, n - 1);
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const x = i * size - half, z = j * size - half; if (on(x, z)) h[j * n + i] = q.at(x, z, h[j * n + i]); }
    for (let b = Math.max(0, Math.floor((b0 - 1) / BLOCK)); b <= Math.min(m - 1, Math.floor(b1 / BLOCK)); b++) for (let a = Math.max(0, Math.floor((a0 - 1) / BLOCK)); a <= Math.min(m - 1, Math.floor(a1 / BLOCK)); a++) {
      const t = index[b * m + a]; if (t < 0) continue; for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const X = a * BLOCK * size + x * step - half, Z = b * BLOCK * size + y * step - half, c = t * SIDE * SIDE + y * SIDE + x; if (on(X, Z)) tiles[c] = q.at(X, Z, tiles[c]); }
    }
  }
}
