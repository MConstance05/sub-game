// What follows from a submarine's description (multipurpose.js): how thick it is, where its rooms are, what a solid takes up. For the rules, the picture, tools and
// tests alike, so there is nothing of three.js in here. Metres from the middle of the boat: x to starboard, y up, z towards the stern.
export const radiusAt = ({ radius: R, nose: n, tail: t }, z) => {
  if (z < n.from) return R * Math.sqrt(Math.max(0, 1 - ((n.from - z) / n.long) ** n.bend));
  if (z > t.from) return R * (1 - t.taper * ((z - t.from) / t.long) ** t.bend);
  return R;
};
// Half the width of the hull at this height
export const widthAt = (r, y) => (r > Math.abs(y) ? Math.sqrt(r * r - y * y) : 0);
// The pressure hull at this place, 0 where there is none. A description without one of its own has it the same distance in everywhere, between its first and last bulkhead
export const pressureAt = (boat, z) => {
  const p = boat.pressure, r = radiusAt(boat.hull, z) - boat.hull.gap; if (!p) return z < boat.rooms[0].from || z > boat.rooms.at(-1).to ? 0 : Math.max(0, r);
  if (z < p.from || z > p.to) return 0; const k = Math.min(1, (z - p.from) / p.cap); return Math.max(0, Math.min(r, p.radius)) * Math.sqrt(1 - (1 - k) ** 2);
};
// The room at a place along the hull. In front of the first bulkhead and behind the last one the sea is inside
export const roomAt = (boat, z) => boat.rooms.find((q) => z >= q.from && z < q.to) ?? null;

// Solids. `box` [x, y, z, width, height, length] round its middle; `tube` [from, to, radius] between two places; `ball` [middle, radius]
export function insideOf(s) {
  if (s.box) { const [x, y, z, w, h, l] = s.box; return (p) => Math.abs(p[0] - x) < w / 2 && Math.abs(p[1] - y) < h / 2 && Math.abs(p[2] - z) < l / 2; }
  if (s.ball) { const [m, r] = s.ball; return (p) => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) < r; }
  const [a, b, r] = s.tube, d = b.map((v, i) => v - a[i]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (p) => { const q = p.map((v, i) => v - a[i]), t = (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2; return t > 0 && t < 1 && Math.hypot(q[0] - t * d[0], q[1] - t * d[1], q[2] - t * d[2]) < r; };
}
// The box round it: [least x, y, z, most x, y, z]
export function boundsOf(s) {
  if (s.box) { const [x, y, z, w, h, l] = s.box; return [x - w / 2, y - h / 2, z - l / 2, x + w / 2, y + h / 2, z + l / 2]; }
  if (s.ball) { const [m, r] = s.ball; return [...m.map((v) => v - r), ...m.map((v) => v + r)]; }
  const [a, b, r] = s.tube, l = Math.hypot(...b.map((v, i) => v - a[i])), out = a.map((v, i) => r * Math.sqrt(Math.max(0, 1 - ((b[i] - v) / l) ** 2)));
  return [...a.map((v, i) => Math.min(v, b[i]) - out[i]), ...a.map((v, i) => Math.max(v, b[i]) + out[i])];
}
// How many cubic metres two solids share, counted in small cubes. 0: they are clear of each other
export function shared(a, b, step = 0.08) {
  const p = boundsOf(a), q = boundsOf(b), lo = [0, 1, 2].map((i) => Math.max(p[i], q[i])), hi = [3, 4, 5].map((i) => Math.min(p[i], q[i])); if (lo.some((v, i) => v >= hi[i])) return 0;
  const n = lo.map((v, i) => Math.max(1, Math.ceil((hi[i] - v) / step))), d = lo.map((v, i) => (hi[i] - v) / n[i]), A = insideOf(a), B = insideOf(b); let c = 0;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) { const m = [lo[0] + (i + 0.5) * d[0], lo[1] + (j + 0.5) * d[1], lo[2] + (k + 0.5) * d[2]]; if (A(m) && B(m)) c++; }
  return c * d[0] * d[1] * d[2];
}
