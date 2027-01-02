// The top of the new submarine as a surface to walk on: how high it is, how steep, what stands on it. The same sums as tools/boat/model/hull.py (section, at, sail), which makes the hull itself;
// test/topside.test.js holds them against the finished hull, so that a change of the one without the other is noticed.
import { radiusAt } from '../../boats/shape.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => { const t = clamp(k, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
const smax = (a, b, k) => Math.max(a, b) + Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k), smin = (a, b, k) => -smax(-a, -b, k);
const DOMES = [{ z: -50.1, long: 1.2, wide: 0.5 }, { z: 44, long: 1, wide: 0.44 }]; // the two drops of rubber on the middle line
const LIP = 0.27, FOOT = 0.08; // how far past the flat deck a foot still stands; how high the hollow foot of the sail has risen where it gets too steep to tread on

export function deckShape(boat) {
  const R = boat.hull.radius, K = boat.casing, S = boat.sail, body = (z) => radiusAt(boat.hull, z);
  const section = (z) => { const on = ease((z - (K.from - 13)) / 13) * ease((K.to + 12 - z) / 12), wide = 2.15 + 1.1 * ease((z + 33) / 27) * ease((37 - z) / 15); return [body(z) - 0.55 + on * (K.y + 0.03 - R + 0.55), wide * (0.5 + 0.5 * on)]; };
  // How far the skin is from the middle line in the direction a (0: straight up)
  const far = (z, a) => { const rb = body(z), [y, w] = section(z); if (y <= 1.5 || a > 1.45) return rb; const c = Math.cos(a), s = Math.sin(a), q = 0.012 * s * s, rd = c > 0.05 ? (2 * y) / (c + Math.sqrt(Math.max(1e-6, c * c + 4 * q * y))) : 99, f = Math.atan2(w, y) + Math.acos(clamp(rb / Math.hypot(w, y), 0, 1)), rs = a < f ? rb / Math.max(0.2, Math.cos(f - a)) : rb, rc = smin(rd, rs, 0.3); return Math.max(smax(rb, rc - 0.06 - 0.5 * ease((a - f) / 0.25 + 0.3), 0.24), rb); };
  const bare = (x, z) => { const w = Math.abs(x); let lo = 0, hi = 1.45; if (Math.sin(hi) * far(z, hi) < w) return -9; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (Math.sin(m) * far(z, m) > w) hi = m; else lo = m; } return Math.cos(lo) * far(z, lo); };
  // Half the width of the sail over the deck, `at` metres up from it: widest a third of the way aft, drawn out to an edge
  const line = new Float64Array(122), sailHalf = (z, up = 1) => {
    const y = K.y + up, k = clamp((y - 6.9) / (S.top - 6.9), 0, 1), bow = S.from + 0.55 * k ** 1.5, end = S.to - 0.75 * k ** 1.3, W = S.wide * (1 - 0.1 * k), L = end - bow; let most = 0;
    // The foot goes out square to the outline, further ahead and behind than at the sides: so look for the widest place whose foot reaches this z
    for (let i = 0; i <= 60; i++) {
      const q = clamp(i / 60, 1e-4, 1), f = q < 0.3 ? Math.sqrt(Math.max(0, 1 - Math.abs(1 - q / 0.3) ** 2.3)) : 1 - 0.93 * ((q - 0.3) / 0.7) ** 3.4, m = Math.hypot(f, (q - 0.42) * 2) || 1, nz = ((q - 0.42) * 2) / m, ahead = Math.max(0, -nz) ** 2, aft = Math.max(0, nz) ** 2;
      const t = clamp(up / (1.3 + 1.5 * ahead + 0.5 * aft), 0, 1), out = (0.75 + 1.65 * ahead + 0.6 * aft) * (1 - (1 - (1 - t) ** 2.4) ** (1 / 2.4)), x = W * f + (f / m) * out, at = bow + q * L + nz * out; line[i * 2] = x; line[i * 2 + 1] = at;
      if (i) { const x0 = line[i * 2 - 2], z0 = line[i * 2 - 1]; if ((z - z0) * (z - at) <= 0) most = Math.max(most, Math.abs(at - z0) < 1e-6 ? Math.max(x, x0) : x0 + ((x - x0) * (z - z0)) / (at - z0)); }
    }
    return most;
  };
  // The deck with the foot of the sail on it, as far up as one can stand
  const heightAt = (x, z) => { const y = bare(x, z), w = Math.abs(x); if (w > 2.5 || z < S.from - 2.5 || z > S.to + 1.5 || sailHalf(z, 0) <= w) return y; let lo = 0, hi = FOOT + 0.02; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (sailHalf(z, m) > w) lo = m; else hi = m; } return y + lo; };
  const ends = [-49.5, 41.5], TOO_STEEP = 0.45; // past these the deck bends down towards bow and stern
  const me = {
    section, heightAt, bare, sailHalf, ends,
    /** How the deck itself falls at a place, without the foot of the sail: [to starboard, to the stern], as tangents */
    slope: (x, z) => [(bare(x - 0.1, z) - bare(x + 0.1, z)) / 0.2, (bare(x, z - 0.2) - bare(x, z + 0.2)) / 0.4],
    /** What keeps somebody of radius r from standing at x, z, or null. blocks: [x0, x1, z0, z1] of whatever stands open just now */
    stops(x, z, r, blocks = []) {
      if (z < ends[0] || z > ends[1]) return 'end'; const w = section(z)[1] + LIP; if (Math.abs(x) > w) return 'edge'; if (Math.abs(x) > w - LIP && Math.hypot(...me.slope(x, z)) > TOO_STEEP) return 'edge';
      for (const q of [-r, -r / 2, 0, r / 2, r]) { const h = sailHalf(z + q); if (h && Math.abs(x) < h + Math.sqrt(Math.max(0, r * r - q * q))) return 'sail'; }
      if (Math.abs(x) < sailHalf(z, FOOT)) return 'sail';
      for (const d of DOMES) if (Math.hypot(x / (d.wide + r), (z - d.z) / (d.long + r)) < 1) return 'dome';
      for (const [a, b, c, e] of blocks) if (Math.hypot(x - clamp(x, a, b), z - clamp(z, c, e)) < r) return 'hatch'; return null;
    },
  };
  return me;
}

// The outer side of a trunk as [radius, height] from its lower opening round to its upper one, as tools/boat/model/trunks.py builds it: chamber, upper way through, lower hatch, and how far the roof lies under the top
const CHAMBER = { fore: [0.92, 0.61, 0.52, 0.25], aft: [0.92, 0.61, 0.52, 0.25], sail: [0.80, 0.48, 0.44, 0.30] };
export const canOf = (k, low, top) => { const [r, neck, clear, roof] = CHAMBER[k]; return [[clear + 0.02, low - 0.012], [r + 0.012, low - 0.012], [r + 0.012, top - roof + 0.012], [neck + 0.02, top - roof + 0.012], [neck + 0.02, top - (k === 'sail' ? 0.03 : 0.175)]]; }; // up to the seat of the lid, no higher: from the deck one looks in over its edge
/** Its triangles, all facing outwards, round x 0 and z: seen from inside there is nothing */
export function canTriangles(k, z, low, top, n = 48) {
  const out = [], l = canOf(k, low, top), at = ([r, y], i) => { const a = (i % n) * 2 * Math.PI / n; return [r * Math.cos(a), y, z + r * Math.sin(a)]; };
  for (let j = 0; j + 1 < l.length; j++) for (let i = 0; i < n; i++) { const a = at(l[j], i), b = at(l[j], i + 1), c = at(l[j + 1], i + 1), d = at(l[j + 1], i); out.push(a, c, b, a, d, c); }
  return out.flat();
}
