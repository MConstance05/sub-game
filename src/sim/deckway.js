// How something on wheels gets over the deck. A vehicle goes where its fixed wheels point: the middle of its main axle runs along the way, and the rest of it follows from that. The nose swings out
// in a bend, and nothing slides sideways or turns on the spot. A tug pulls or pushes at the end of a towbar, so it has a heading of its own. No rules of the game here and no drawing.
// Places are [x, z] in the ship's own directions, headings as everywhere: 0 to the bow, plus to starboard.
import { clamp, wrapAngle } from './constants.js';

// Metres from the middle of an aircraft: `axle` back to its main wheels, `nose` forward to the wheel that steers, `bar` from there (a helicopter: from its main wheels, which hold the bar)
// to the hook of the tug. A towbar is as long as it takes for the tug and its driver to stay clear of the nose
export const WHEELS = { jet: { axle: 2.32, nose: 5.4, bar: 3.4 }, heli: { axle: -1.96, nose: null, bar: 3.6 } };
export const TUG = { hook: 2.7, axle: 1.13, wide: 0.92, front: 2, back: 1.95 }; // from its middle: back to its hook and to its rear axle; half its width; and its two ends
const STEP = 0.5, SWING = 0.32, SIDE = 0.8, GAIN = 1.1, BRAKE = 1.1; // metres between two places of a way; radians a second it turns at most; metres a second squared sideways, when it gathers speed, and when it brakes

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), on = (p, u, k) => [p[0] + u[0] * k, p[1] + u[1] * k], dir = (h) => [Math.sin(h), -Math.cos(h)], head = (u) => Math.atan2(u[0], -u[1]);
// A bend whose curve grows from nothing and goes back to nothing, as somebody turns a wheel: five control points in line at both ends
const B = [1, 5, 10, 10, 5, 1];
function bend(c, u, v, t, out) {
  const P = [on(c, u, -t), on(c, u, -t * 0.62), on(c, u, -t * 0.2), on(c, v, t * 0.2), on(c, v, t * 0.62), on(c, v, t)], n = 40;
  for (let k = 1; k <= n; k++) { const s = k / n, m = 1 - s; let x = 0, z = 0; for (let i = 0; i < 6; i++) { const w = B[i] * m ** (5 - i) * s ** i; x += P[i][0] * w; z += P[i][1] * w; } out.push([x, z]); }
}
// `list`: the corners of the way for the middle of the aircraft, whose straight parts its axle shares. `back`: tail first. `kind`: what goes. `tug`: at the end of a bar; `from`: how the tug stood before.
// Gives a place for every half metre: [x, z, heading, the bar to the heading, the tug to the heading, the fastest it goes there]
export function wheelway(list, { back = false, kind = 'jet', tug = null, room = 13 } = {}) {
  const W = WHEELS[kind], c = []; for (const p of list) if (!c.length || len(sub(p, c.at(-1))) > 0.05) c.push(p);
  const u = c.slice(1).map((p, i) => { const d = sub(p, c[i]), l = len(d); return [d[0] / l, d[1] / l]; }), shift = back ? W.axle : -W.axle; // its axle is behind its middle, so it begins and ends there
  c[0] = on(c[0], u[0], shift); c[c.length - 1] = on(c.at(-1), u.at(-1), shift);
  const pts = [c[0]], sharp = u.slice(1).map((d, i) => Math.abs(wrapAngle(head(d) - head(u[i]))) + 0.15); let left = c[0]; // a sharper bend gets more of the straight part between two
  for (let i = 1; i < c.length - 1; i++) { const a = len(sub(c[i], left)), b = len(sub(c[i + 1], c[i])), last = i === c.length - 2; const t = Math.min(room, a * 0.98, b * (last ? 0.98 : (0.98 * sharp[i - 1]) / (sharp[i - 1] + sharp[i]))); bend(c[i], u[i - 1], u[i], t, pts); left = on(c[i], u[i], t); }
  pts.push(c.at(-1)); const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + len(sub(pts[i], pts[i - 1])));
  const L = S.at(-1), n = Math.max(4, Math.ceil(L / STEP)), ds = L / n, axle = []; let j = 0; for (let k = 0; k <= n; k++) { const s = k * ds; while (j < S.length - 2 && S[j + 1] < s) j++; const t = clamp((s - S[j]) / (S[j + 1] - S[j] || 1), 0, 1); axle.push(on(pts[j], sub(pts[j + 1], pts[j]), t)); }
  const flip = back ? Math.PI : 0, h = axle.map((_, i) => wrapAngle(head(i === 0 ? u[0] : i === n ? u.at(-1) : sub(axle[i + 1], axle[i - 1])) + flip)), curve = h.map((_, i) => wrapAngle(h[Math.min(n, i + 1)] - h[Math.max(0, i - 1)]) / (ds * (i === 0 || i === n ? 1 : 2)) * (back ? -1 : 1)); // to starboard for each metre forwards
  const out = axle.map((p, i) => { const f = dir(h[i]), bar = W.nose === null ? 0 : Math.atan((W.axle + W.nose) * curve[i]); return [...on(p, f, W.axle), h[i], bar, 0, 0]; });
  if (tug !== null) { // the hook goes where the bar takes it, and the rear axle of the tug never slides. Pulled, that is solved from the end to the beginning, because the driver steers for where it has to be next
    const hook = out.map((p, i) => on(on(p, dir(h[i]), W.nose ?? -W.axle), dir(h[i] + p[3]), W.bar)), k = TUG.hook - TUG.axle, face = new Array(n + 1);
    if (back) { face[0] = h[0] + (tug || 0); for (let i = 0; i < n; i++) { const d = sub(hook[i + 1], hook[i]), l = len(d), to = head(d) + Math.PI, e = wrapAngle(face[i] - to); face[i + 1] = l < 1e-6 ? face[i] : to + 2 * Math.atan(Math.tan(clamp(e, -3, 3) / 2) * Math.exp(-l / k)); } }
    else { face[n] = h[n]; for (let i = n - 1; i >= 0; i--) { const d = sub(hook[i + 1], hook[i]), l = len(d), to = head(d), e = wrapAngle(face[i + 1] - to); face[i] = l < 1e-6 ? face[i + 1] : to + 2 * Math.atan(Math.tan(clamp(e, -3, 3) / 2) * Math.exp(-l / k)); } }
    face.forEach((a, i) => { out[i][4] = wrapAngle(a - h[i]); });
  }
  // The pace: as the bends allow, and so that it is down to that in time without braking hard
  for (let i = 0; i <= n; i++) { const k = Math.abs(curve[i]); out[i][5] = Math.min(20, k < 1e-4 ? 20 : Math.min(SWING / k, Math.sqrt(SIDE / k))); } for (let i = n - 1; i >= 0; i--) out[i][5] = Math.min(out[i][5], Math.sqrt(out[i + 1][5] ** 2 + 2 * BRAKE * ds));
  return { pts: out, len: L, back, kind };
}
// Where it is after `s` metres: x, z, h, and how the bar (b), the tug (g) and the pace (v) are there
export function along(w, s) {
  const k = clamp(s / w.len, 0, 1) * (w.pts.length - 1), i = Math.min(w.pts.length - 2, Math.floor(k)), t = k - i, a = w.pts[i], b = w.pts[i + 1], m = (n) => a[n] + (b[n] - a[n]) * t, turn = (n) => wrapAngle(a[n] + wrapAngle(b[n] - a[n]) * t);
  return { x: m(0), z: m(1), h: turn(2), b: turn(3), g: turn(4), v: m(5) };
}
// The place of the tug that holds an aircraft at `p` ({x, z, h, b, g} as `along` gives them), and of the hook
export function tugAt(p, kind) {
  const W = WHEELS[kind], f = dir(p.h), q = on([p.x, p.z], f, W.nose ?? -W.axle), bar = p.h + (W.nose === null ? 0 : p.b ?? 0), k = on(q, dir(bar), W.bar), h = wrapAngle(p.h + (p.g ?? 0)), c = on(k, dir(h), TUG.hook);
  return { x: c[0], z: c[1], h, from: q, hook: k };
}
export const PACE = { gain: GAIN, brake: BRAKE };
