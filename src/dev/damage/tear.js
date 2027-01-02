// The shape of a hole, worked out from its record alone, so that every page and both sides of the hull agree: where plate is gone, how it has split and folded inwards, what is bent round it and how far.
// Everybody who draws something of a hole takes it from here (rend.js, the outer skin, the water, the patch) and adds no edge, soot or hole of their own. No three.js.
// Places are told in the plating: u metres round the hull, v metres along it (towards the stern), deep metres inwards from the outside of the pressure hull
import { seeded } from './chance.js';

export const PLATE = 0.042, LINING = 0.25, FRAMES = 0.8; // thickness of the pressure hull; how far inside of it the room's own wall lies; metres from rib to rib
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// Uneven numbers that run smoothly through space, from -1 to 1
const cell = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function rough(x, y, z = 0) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t) => t * t * (3 - 2 * t), a = e(x - i), b = e(y - j), c = e(z - k), m = (p, q, t) => p + (q - p) * t; return m(m(m(cell(i, j, k), cell(i + 1, j, k), a), m(cell(i, j + 1, k), cell(i + 1, j + 1, k), a), b), m(m(cell(i, j, k + 1), cell(i + 1, j, k + 1), a), m(cell(i, j + 1, k + 1), cell(i + 1, j + 1, k + 1), a), b), c); }

/** hole: { n, z, a, area } as the host tells of it; R: radius of the pressure hull there. skin: the same hole in the thin outer hull over it, a little wider, its tongues short and laid over the edge of the plate */
export function tearOf({ n, z, a, area }, R, skin = false) {
  const rnd = seeded(7919 * n + Math.round(z * 10)), r = Math.max(0.15, Math.sqrt(area / Math.PI) * 1.55) * (skin ? 1.2 : 1), long = 0.78 + rnd() * 0.5, turn = (rnd() - 0.5) * 1.1, waves = [2, 3, 4, 5, 7].map((k) => [k, (rnd() * 0.17) / Math.sqrt(k - 1), rnd() * TAU]);
  // Where the plate has split: from these places cracks run on into what still stands, and between them lie the tongues that were folded in
  const many = clamp(Math.round(2.6 + r * 1.8 + rnd()), 3, 6), cracks = []; let at = rnd() * TAU; for (let i = 0; i < many; i++) { cracks.push({ at: at % TAU, long: r * (0.10 + 0.50 * rnd() ** 2.2), wide: 0.004 + 0.012 * r * rnd() }); at += (TAU / many) * (0.45 + rnd() * 1.1); } const over = at - cracks[0].at - TAU; cracks.forEach((c, i) => { c.at = (((c.at - (over * i) / many) % TAU) + TAU) % TAU; c.at = (c.at - 0.2 * Math.sin(4 * c.at) + TAU) % TAU; /* plate splits along its seams and its ribs rather than anywhere */ }); cracks.sort((p, q) => p.at - q.at);
  const tongues = cracks.map((c, i) => { const to = i + 1 < many ? cracks[i + 1].at : cracks[0].at + TAU; const l = 0.42 + rnd() * 0.5, b = 1.15 + rnd() * 1.35; return { from: c.at, to, long: skin ? l * 0.34 : l, bend: skin ? b * 0.45 : b, curl: rnd() * 0.9, lean: (rnd() - 0.5) * 0.7, seed: rnd() * 90 }; });
  const tongueAt = (f) => { const q = ((f % TAU) + TAU) % TAU; for (const t of tongues) if (q >= t.from && q < t.to) return t; return tongues.at(-1); };
  // How far from its middle the plate has given way, in the direction f
  // Ships that were hit show it: the edge runs ragged and then, for a good part of the way, straight along a seam or beside a rib that held
  const seams = [0, 1, 2].map((i) => ({ f: (Math.floor(rnd() * 4) + (rnd() - 0.5) * 0.12) * (TAU / 4), d: r * (0.66 + 0.2 * i * rnd() + 0.12 * rnd()) }));
  const edgeAt = (f) => { let k = 1; for (const [m, s, p] of waves) k += s * Math.sin(f * m + p); const c = Math.cos(f - turn), s = Math.sin(f - turn); return Math.min(...seams.map((q) => { const x = Math.cos(f - q.f); return x > 0.2 ? (q.d + 0.02 * r * rough(Math.sin(f) * 9, Math.cos(f) * 9, q.f + n)) / x : 99; }), (1.1 * r * (k + 0.07 * rough(Math.cos(f) * 4, Math.sin(f) * 4, n) + 0.035 * rough(Math.cos(f) * 11, Math.sin(f) * 11, n))) / Math.sqrt((c * long) ** 2 + (s / long) ** 2)); };
  const STEPS = 2048, rim = Float64Array.from({ length: STEPS + 1 }, (_, i) => edgeAt((i / STEPS) * TAU)), edge = (f) => { const q = ((((f / TAU) % 1) + 1) % 1) * STEPS, i = Math.floor(q); return rim[i] + (rim[i + 1] - rim[i]) * (q - i); }; // asked for hundreds of thousands of times
  // Metres to the nearest crack, below 0 inside it
  const split = (f, d, e) => { let best = 9; for (const c of cracks) { let q = Math.abs(f - c.at - 0.16 * rough((d / r) * 3.3, c.at * 7)) % TAU; if (q > Math.PI) q = TAU - q; if (q > 0.7) continue; const past = d - e, w = past < 0 ? c.wide * (1 + (-past / e) * 1.5) : c.wide * (1 - past / c.long); if (past > c.long) continue; best = Math.min(best, q * d - w - 0.006 * rough(d * 31, c.at * 9)); } return best; };
  const mean = r / Math.sqrt((long + 1 / long) / 2), reach = r * 2.15 + 0.35, far = r * 1.5 + 0.85, window = (d, deep) => (1 - soft(reach * 0.72, reach * 0.97, d)) * (1 - soft(far * 0.6, far * 0.97, deep));
  const wall = (u, v, deep = 0) => { const t = a + u / R, q = R - deep; return [Math.sin(t) * q, Math.cos(t) * q, z + v]; }, own = ([x, y, w]) => { let t = Math.atan2(x, y) - a; if (t > Math.PI) t -= TAU; if (t < -Math.PI) t += TAU; return [t * R, w - z, R - Math.hypot(x, y)]; };
  // ---- the plate: [metres to where it ends, below 0: gone]. Inside of the edge it lies folded in tongues
  const plate = (u, v) => { const d = Math.hypot(u, v), f = Math.atan2(v, u), e = edge(f), s = split(f, d, e); if (d >= e) return s; const t = tongueAt(f), k = (e - d) / e; return Math.min(s, (t.long * (1 + 0.20 * rough(u * 5 / r, v * 5 / r, t.seed)) - k) * e + 0.02 * rough(u * 23, v * 23, 3)); };
  // Where a point of the plate lies now
  const folded = (u, v, deep = 0, much = 1) => {
    const d = Math.hypot(u, v) || 1e-6, f = Math.atan2(v, u), e = edge(f), dish = 0.17 * r * much, past = Math.max(0, d - e), down = dish * Math.exp(-((past / (0.42 * r + 0.06)) ** 1.5)) * (1 - soft(reach * 0.7, reach * 0.95, d)); if (d >= e) { const w = 0.012 * r * much * rough(u * 4 / r, v * 4 / r, 8) * Math.exp(-past / (0.5 * r)) * 4; return wall(u, v, deep + down + w * (1 - soft(reach * 0.7, reach * 0.95, d))); }
    // the strip from the edge towards the middle runs along a curve that turns inwards more and more
    const t = tongueAt(f), s = e - d, L = t.long * e, top = t.bend * much, steps = 6; let x = 0, y = 0, turnNow = 0.35 * much; const ds = s / steps; for (let i = 0; i < steps; i++) { const k = Math.min(1, (ds * (i + 0.5)) / L); turnNow = 0.35 * much + (top - 0.35 * much) * soft(0, 0.55, k) + t.curl * k * k * much; x += Math.cos(turnNow) * ds; y += Math.sin(turnNow) * ds; }
    const k = Math.min(1, s / L), side = t.lean * k * k * L * 0.5 * much, buckle = 0.03 * r * much * rough(u * 3.5 / r, v * 3.5 / r, t.seed) * k, out = e - x + Math.sin(turnNow) * (deep + buckle), c = Math.cos(f), q = Math.sin(f); return wall(c * out - q * side, q * out + c * side, down + y + Math.cos(turnNow) * (deep + buckle));
  };
  const dished = (d, f) => 0.17 * r * Math.exp(-((Math.max(0, d - edge(f)) / (0.42 * r + 0.06)) ** 1.5)) * (1 - soft(reach * 0.7, reach * 0.95, d)); // how far the plate round it is pressed in
  // How wide the blow is at a depth, against the hole itself: what stands close behind the wall is torn open wider than the plate, and farther in it ends in a point
  const wide = (deep) => 1.03 + 0.42 * soft(0.22, 0.5, deep) - 0.85 * soft(0.55, far * 1.05, deep);
  // How hard a place was hit, 0 to 1
  const force = (u, v, deep) => { const d = Math.hypot(u, v), e = edge(Math.atan2(v, u)) * wide(deep); return Math.exp(-((Math.max(0, d - e) / (0.5 * r + 0.05)) ** 1.25)) * window(d, deep); };
  // ---- what stands behind it, hit by the blow and by pieces of the plate: less and less of it is gone the farther in it stands. by: how much sooner (below 1) or later it gives way
  const room = (u, v, deep, by = 1, seed = 0) => { const d = Math.hypot(u, v), f = Math.atan2(v, u), e = edge(f) * by * wide(deep), k = rough(u * 2.6 / r, v * 2.6 / r, deep * 2 / r + seed) * 0.17 * r + rough(u * 9, v * 9, deep * 9 + seed) * 0.035; let g = d - e - k; if (deep < 0.5) g = Math.min(g, split(f, d, e) * 0.8 + 0.01); if (deep > far * 0.75) g += (deep - far * 0.75) * 4; return g; };
  // How far it was pushed: inwards and aside, most at the edge of what is gone, with folds that run away from the blow
  const pushed = (u, v, deep, much = 1) => { const d = Math.hypot(u, v) || 1e-6, f = Math.atan2(v, u), e = edge(f) * wide(deep), past = Math.max(0, d - e), w = window(d, deep), k = Math.exp(-((past / (0.5 * r + 0.05)) ** 1.25)) * w * much, fold = Math.min(1, k * 1.6) * (Math.sin(f * 11 + 3 * rough(u * 2, v * 2, 5) + deep * 3) * 0.5 + rough(u * 6, v * 6, deep * 6)), inw = k * r * (0.44 + 0.16 * fold) * soft(0, 0.35, deep + 0.1) + dished(d, f) * much * (1 - 0.8 * soft(0.2, 0.9, deep)), aside = k * r * (0.13 + 0.06 * fold), drop = k * r * 0.05; return [u + (u / d) * aside, v + (v / d) * aside, deep + inw + drop]; };
  // Soot and bare metal: a flash, so close round the hole and in streaks away from it
  const soot = (u, v, deep = 0) => { const d = Math.hypot(u, v), f = Math.atan2(v, u), past = Math.max(0, d - edge(f) * (1 - 0.5 * soft(0.1, far, deep))), streak = 0.5 + 0.3 * rough(Math.cos(f) * 2.2, Math.sin(f) * 2.2, 4) + 0.2 * rough(u * 7, v * 7, 6); return Math.exp(-past / (r * (0.16 + 0.16 * streak))) * (0.55 + 0.45 * streak) * window(d, deep); };
  return { n, z, a, area, R, r, long, turn, mean, reach, far, at: wall(0, 0), into: [-Math.sin(a), -Math.cos(a), 0], cracks, tongues, edge, split, force, plate, dished: (u, v) => dished(Math.hypot(u, v), Math.atan2(v, u)), folded, room, pushed, soot, wall, own, rnd,
    /** In the part of the room that is taken over by rend.js: d from the axis of the blow, and depth */
    within: (p) => { const [u, v, deep] = own(p); return Math.hypot(u, v) < reach && deep < far; } };
}
