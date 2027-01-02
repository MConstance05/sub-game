// Pipes, air ducts, cable trays, valves and cabinets for a described submarine, as plain shapes: a stand-in for the equipment of a finished interior, to see how full the
// rooms will feel. Placed by rule, not by hand. Nothing of it can be bumped into, because it is only put where nobody of any height gets to: overhead, or behind something
import { boundsOf } from '../../boats/shape.js';
import { bodyOf, space } from './fit.js';

const HEAD = 1.97, TALL = bodyOf(1.92), SMALL = bodyOf(1.66, 0.29); // nothing hangs lower than HEAD over a way
export function dressing(boat) {
  const s = space(boat), out = [], solid = [...boat.parts.map(boundsOf), ...(boat.trunks ?? []).map((t) => [t.at[0] - t.r - 0.05, t.from, t.at[1] - t.r - 0.05, t.at[0] + t.r + 0.05, t.to, t.at[1] + t.r + 0.05]), ...boat.ladders.map((l) => [l.at[0] - 0.5, Math.min(...l.joins), l.at[1] - 0.45, l.at[0] + 0.5, Math.max(...l.joins) + 2.3, l.at[1] + 0.45])], boxes = solid;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, clash = (b) => boxes.some((q) => [0, 1, 2].every((k) => b[k] < q[k + 3] && b[k + 3] > q[k])), put = (p) => { out.push({ name: 'Pipes, ducts, cables and cabinets', solid: false, fill: true, ...p }); };
  const walks = (x, y, z) => [TALL, SMALL].some((b) => !s.stops(x, y, z, b));
  for (const f of s.floors) {
    const r = boat.rooms.find((q) => f.from >= q.from - 0.1 && f.to <= q.to + 0.1), a = Math.max(f.from, r.from + 0.08), b = Math.min(f.to, r.to - 0.08), sides = f.x && f.x[0] > 0, high = f.y > 2 && !f.x;
    // [how far to the side, how far under the roof, half width, half height, what it is]
    const runs = sides ? [3.45, 3.62, 4.45, 4.75, 4.95].map((x, i) => [x, 0.05, i > 3 ? 0.05 : 0.035, 0, 'pipe']) : f.x ? [[0.56, 0.12, 0.09, 0.05, 'cable'], [0.4, 0.07, 0.035, 0, 'pipe'], [0.3, 0.07, 0.03, 0, 'pipe']] : high ? [[0, 0.24, 0.27, 0.16, 'duct'], [0.62, 0.2, 0.2, 0.05, 'cable'], [0.92, 0.12, 0.05, 0, 'pipe'], [1.6, 0.12, 0.06, 0, 'pipe'], [1.78, 0.1, 0.045, 0, 'pipe'], [1.95, 0.14, 0.07, 0, 'pipe'], [2.3, 0.13, 0.14, 0.04, 'cable'], [2.6, 0.1, 0.04, 0, 'pipe'], [2.72, 0.12, 0.04, 0, 'pipe'], [0.62, 0.36, 0.045, 0, 'pipe'], [0.95, 0.34, 0.035, 0, 'pipe']]
      : [[0.34, 0.05, 0.04, 0, 'pipe'], [0.46, 0.05, 0.04, 0, 'pipe'], [0.62, 0.05, 0.035, 0, 'pipe'], [1.75, 0.06, 0.16, 0.04, 'cable'], [2.1, 0.05, 0.045, 0, 'pipe'], [2.3, 0.05, 0.045, 0, 'pipe'], [3.0, 0.18, 0.24, 0.15, 'duct'], [3.6, 0.05, 0.045, 0, 'pipe'], [4.1, 0.06, 0.18, 0.04, 'cable'], [4.6, 0.09, 0.07, 0, 'pipe'], [4.85, 0.1, 0.06, 0, 'pipe']];
    for (const [x0, under, w, h, kind] of runs) for (const side of x0 ? [-1, 1] : [1]) {
      const x = x0 * side, t = h || w, step = 0.25; let from = null, y = 0;
      const done = (z) => { if (from !== null && z - from > 0.7) { const box = [x, y, (from + z) / 2, w * 2, t * 2, z - from]; boxes.push([x - w, y - t, from, x + w, y + t, z]); if (h) put({ id: `fill.${out.length}`, kind, box }); else { put({ id: `fill.${out.length}`, kind, look: 'pipe', tube: [[x, y, from], [x, y, z], w] }); if (z - from > 2 && y - 0.2 > f.y + 2.02 && rnd() < 0.4) { const at = from + 0.6 + rnd() * (z - from - 1.2); put({ id: `fill.${out.length}`, kind: 'fitting', look: 'valve', box: [x, y, at, 0.2, 0.2, 0.12] }); } } } from = null; };
      for (let z = a; z < b - 0.01; z += step) { const e = Math.min(b, z + step), hY = Math.min(s.roof(x - w * side, f.y, z), s.roof(x + w * side, f.y, z), s.roof(x + w * side, f.y, e)) + f.y - under; if (from !== null && Math.abs(hY - y) > 0.06) done(z); const yy = from === null ? hY : y, low = yy - t - f.y < HEAD && [z, (z + e) / 2, e].some((q) => [-w - 0.24, -w, 0, w, w + 0.24].some((d) => walks(x + d, f.y, q))); if (yy - t < f.y + 1.2 || low || clash([x - w, yy - t, z, x + w, yy + t, e])) { done(z); continue; } if (from === null) { from = z; y = yy; } } done(b);
    }
    // Cabinets, junction boxes and gauges against the hull between the frames, behind and above what stands there
    for (const side of [-1, 1]) for (let z = Math.ceil((a - (boat.pressure.from + boat.pressure.cap)) / 1.5) * 1.5 + boat.pressure.from + boat.pressure.cap; z < b - 1.4; z += 1.5) for (const [lo, hi] of [[0.15, 0.85], [0.95, 1.5], [1.55, 2]]) {
      const l = 0.5 + rnd() * 0.75, y0 = f.y + lo, y1 = y0 + (hi - lo) * (0.6 + rnd() * 0.4), deep = 0.16 + rnd() * 0.16, R = s.skin(z) + 0.02, wide = Math.sqrt(Math.max(0, R * R - Math.max(Math.abs(y0), Math.abs(y1)) ** 2)), x1 = wide - 0.02, x0 = x1 - deep, mid = z + 0.75; if (x0 < 1.6 || !s.floorAt(side * x0 * 0.9, f.y, mid) && !sides && f.x) continue;
      const box = [side * (x0 + x1) / 2, (y0 + y1) / 2, mid, x1 - x0, y1 - y0, l], q = [box[0] - box[3] / 2, y0, mid - l / 2, box[0] + box[3] / 2, y1, mid + l / 2]; if (clash(q)) continue; let ok = true; for (let u = Math.round((x0 - 0.3) * 10); u <= Math.round(x1 * 10) + 1 && ok; u++) for (let v = Math.round((mid - l / 2 - 0.3) * 10); v <= Math.round((mid + l / 2 + 0.3) * 10) && ok; v++) if (walks((side * u) / 10, f.y, v / 10)) ok = false; if (!ok) continue; boxes.push(q); put({ id: `fill.${out.length}`, kind: rnd() < 0.3 ? 'cable' : 'fitting', box });
    }
  }
  return out;
}
export const dressed = (boat) => ({ ...boat, parts: [...boat.parts, ...dressing(boat)] });
