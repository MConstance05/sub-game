// The ice on the sea: a second ground that hangs from above. Worked out from numbers alone, so that everybody has the same without a word being sent. On a net of
// CELL metres it holds how deep the ice reaches (draft), how high it stands (top) and what it is (kind). The only thing that changes in a match are openings
// (icebreak.js): a short list which the host owns. Nothing here knows of a match or of a picture.
import { noise2, fbm, ridged, hash } from './noise.js';

export const CELL = 10, OPEN = 0, THIN = 1, YOUNG = 2, OLD = 3, BERG = 4;
const COARSE = 4, BOX = 120; // the ice's own closeness is kept on every fourth point; openings are looked up by squares of this many metres
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), soft = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// Where the closed ice begins: a line across the map, [x, z] in shares of half the map, and how wide the broken zone in front of it is. North of it is ice
function closeness(edge, half) {
  const pts = edge.line.map(([x, z]) => [x * half, z * half]), wide = edge.wide * half;
  return (x, z) => {
    let s = pts.at(-1)[1]; for (let i = 0; i < pts.length - 1; i++) if (x <= pts[i + 1][0]) { const [a, b] = [pts[i], pts[i + 1]]; s = a[1] + (b[1] - a[1]) * soft((x - a[0]) / (b[0] - a[0])); break; }
    return soft((s + 70 * noise2(x / 300, 3, 9) - z) / wide);
  };
}

// The two nearest of points strewn one to a square: which floe a place is on and how far it is from the next
function nearest(u, v, s1, s2, out) {
  const I = Math.floor(u), J = Math.floor(v); let d1 = 81, d2 = 81, i1 = 0, j1 = 0, i2 = 0, j2 = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const gi = I + p, gj = J + q, ex = u - gi - hash(gi, gj, s1), ez = v - gj - hash(gi, gj, s2), e = ex * ex + ez * ez;
    if (e < d1) { d2 = d1; i2 = i1; j2 = j1; d1 = e; i1 = gi; j1 = gj; } else if (e < d2) { d2 = e; i2 = gi; j2 = gj; }
  }
  out.gap = (Math.sqrt(d2) - Math.sqrt(d1)) * 0.5; out.a = i1 * 7919 + j1 * 104729; out.b = i2 * 7919 + j2 * 104729; out.i = i1; out.j = j1; return out;
}

// spec (layouts.js): seed, floe: metres across; thin, old: shares of floes that are new or old ice; leads, ridges: shares of seams that stand open or are pressed up;
// deepest: of a keel; edge; bergs: [x, z, radius, draft, height, longer than wide, turn], x and z in shares of half the map
export function iceShape(spec, half) {
  const { seed, floe } = spec, close = closeness(spec.edge, half), F = {}, G = {}, bergs = spec.bergs.map(([bx, bz, r, deep, high, long, turn]) => ({ cx: bx * half, cz: bz * half, r, R: r * 1.9, deep, high, long, co: Math.cos(turn), si: Math.sin(turn) }));
  // What is at a place, put into `o`: d how deep, t how high, k what it is. The same whatever net asks for it, so a picture can look closer than the host does (view/ice.js)
  const at = (x, z, o) => {
    const much = close(x, z); let d = 0, t = 0, k = OPEN;
    if (much > 0) {
      const wx = x + 70 * noise2(x / 260, z / 260, seed) + 22 * noise2(x / 70, z / 70, seed + 1), wz = z + 70 * noise2(x / 260, z / 260, seed + 2) + 22 * noise2(x / 70, z / 70, seed + 3);
      nearest(wx / floe, wz / floe, seed + 8, seed + 9, F); const gap = F.gap * floe, lo = Math.min(F.a, F.b), hi = Math.max(F.a, F.b), pair = hash(lo, hi, seed + 12), strong = hash(lo, hi, seed + 13), age = hash(F.i, F.j, seed + 5), own = hash(F.i, F.j, seed + 6);
      k = age < spec.thin ? THIN : age < spec.thin + spec.old ? OLD : YOUNG; d = 0.9 * (k === THIN ? 0.25 + 0.55 * own : k === YOUNG ? 1.1 + 0.7 * own : 2.4 + own); t = d * 0.11;
      if (pair < spec.leads) { // a lead, open or under new ice
        if (gap < (14 + 46 * strong) * (0.6 + 0.8 * noise2(x / 300, z / 300, seed + 20))) { const fresh = hash(lo, hi, seed + 14) < 0.55; k = fresh ? THIN : OPEN; d = fresh ? 0.3 + 0.35 * strong : 0; t = fresh ? 0.04 : 0; }
      } else if (pair < spec.leads + spec.ridges) { // two floes pressed together: a keel below, and a ridge a good four times lower above
        const keel = Math.min(spec.deepest, 5 - 6.6 * Math.log(1 - 0.985 * strong)) * (0.72 + 0.5 * noise2(x / 95, z / 95, seed + 21)), r = 1 - gap / (keel * 2.1);
        if (r > 0) { d = Math.max(d, d + Math.max(0, keel - d) * soft(r * 1.15)); const sail = keel / 4.4, rs = 1 - gap / (sail * 3.2 + 2); if (rs > 0) t += sail * soft(rs); }
      }
      if (k >= YOUNG) { const q = (ridged(wx / 230, wz / 230, seed + 30, 2) - 0.64) / 0.07; if (q > 0) { const e = (4.5 + 11 * (0.5 + 0.5 * noise2(x / 130, z / 130, seed + 33))) * soft(q) * (k === OLD ? 1.25 : 0.8); d += e; t += e / 5; } } // older ridges inside a floe
      if (much < 1) { // towards the sea it is broken up, smaller and further apart
        const size = much < 0.22 ? 17 : much < 0.5 ? 34 : much < 0.78 ? 62 : 110, room = nearest(x / size, z / size, seed + 41, seed + 42, G).gap * size;
        if (room < 1.5 + 22 * (1 - much) ** 1.5 || noise2(x / 420, z / 420, seed + 44) * 0.5 + 0.5 > 0.18 + much * 1.15) { d = t = 0; k = OPEN; } else d = Math.min(d, 2.5 + 9 * much);
      }
    }
    for (const { cx, cz, r, R, deep, high, long, co, si } of bergs) {
      const ex = x - cx, ez = z - cz; if (ex > R || ex < -R || ez > R || ez < -R) continue;
      const q = (Math.hypot((ex * co + ez * si) / long, (-ex * si + ez * co) * Math.sqrt(long)) / r) * (1 + 0.24 * fbm(x / (r * 0.9), z / (r * 0.9), seed + 50, 3) + 0.17 * (ridged(x / (r * 0.42), z / (r * 0.42), seed + 52, 3) - 0.5)); if (q >= 1) continue;
      const e = deep * (0.72 + 0.28 * soft((1 - q) * 1.6)) * (0.3 * soft((1 - q) * 14) + 0.7 * soft((0.97 - q) * 3.1)); if (e <= d) continue;
      d = e; k = BERG; t = q < 0.82 ? high * (0.72 + 0.45 * ridged(x / (r * 0.8), z / (r * 0.8), seed + 51, 3)) * soft((0.84 - q) * 9) : 0.2;
    }
    o.d = d; o.t = t; o.k = k;
  };
  return { at, close };
}
export function makeIce(spec, half) {
  const n = Math.round((2 * half) / CELL) + 1, m = Math.ceil((n - 1) / COARSE) + 1, draft = new Float32Array(n * n), top = new Float32Array(n * n), kind = new Uint8Array(n * n), pack = new Uint8Array(m * m), { at, close } = iceShape(spec, half), o = {}; let deepest = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) pack[j * m + i] = Math.round(255 * close(i * CELL * COARSE - half, j * CELL * COARSE - half));
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const c = b * n + a; at(a * CELL - half, b * CELL - half, o); draft[c] = o.d; top[c] = o.t; kind[c] = o.k; if (o.d > deepest) deepest = o.d; }
  return { n, half, draft, top, kind, pack, m, deepest, spec };
}

// Is this place within the opening? It is as long as `l` and as wide as `w`, with round ends. `more`: metres beyond its edge that still count
export const within = (h, x, z, more = 0) => {
  const dx = x - h.x, dz = z - h.z, s = Math.sin(h.h), c = Math.cos(h.h), a = Math.max(0, Math.abs(dx * s - dz * c) - (h.l - h.w) / 2), b = dx * c + dz * s, r = h.w / 2 + more; return a * a + b * b < r * r;
};
export const opened = (h) => h.p >= CRACKED;
export const CRACKED = 0.2; // how far an opening is: below this the ice only bends and cracks, and still bears

// The cover of one match, as the terrain hands it out (terrain.ice): the ice that was worked out, and what has been opened in it
export function liveIce(made) {
  const { n, half, draft, top, kind, pack, m } = made, last = n - 1.001, far = m - 1.001; let holes = [], boxes = new Map();
  const box = (x, z) => Math.floor((x + half) / BOX) * 4096 + Math.floor((z + half) / BOX);
  const read = (f, x, z) => { const fx = clamp((x + half) / CELL, 0, last), fz = clamp((z + half) / CELL, 0, last), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i; return (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + n] * (1 - u) + f[k + n + 1] * u) * v; };
  const ice = {
    ...made, get holes() { return holes; },
    holeAt(x, z) { const l = boxes.size ? boxes.get(box(x, z)) : null; if (l) for (const h of l) if (opened(h) && within(h, x, z)) return h; return null; },
    draftAt(x, z) { const d = read(draft, x, z); return d < 0.05 || ice.holeAt(x, z) ? 0 : d; }, // metres of ice below the water line, 0 where there is none
    topAt(x, z) { return ice.holeAt(x, z) ? 0 : read(top, x, z); },
    packAt(x, z) { const fx = clamp((x + half) / (CELL * COARSE), 0, far), fz = clamp((z + half) / (CELL * COARSE), 0, far), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * m + i; return ((pack[k] * (1 - u) + pack[k + 1] * u) * (1 - v) + (pack[k + m] * (1 - u) + pack[k + m + 1] * u) * v) / 255; }, // 0: open sea, 1: closed ice
    set(list) { // the openings there are now
      holes = list; boxes = new Map();
      for (const h of list) { const R = h.l / 2 + 2; for (let a = Math.floor((h.x - R + half) / BOX); a <= Math.floor((h.x + R + half) / BOX); a++) for (let b = Math.floor((h.z - R + half) / BOX); b <= Math.floor((h.z + R + half) / BOX); b++) { const k = a * 4096 + b; if (boxes.has(k)) boxes.get(k).push(h); else boxes.set(k, [h]); } }
    },
    // Is there ice in the way? Under water its keels are, above it what stands up
    blocks(x, y, z) { if (y < 0) return y > -made.deepest && ice.draftAt(x, z) > Math.max(3, -y); return y < 45 && ice.topAt(x, z) > y + 0.5; },
  };
  return ice;
}
