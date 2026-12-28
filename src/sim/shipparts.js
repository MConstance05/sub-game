// The parts of the destroyer that can be hurt by themselves: guns, missile cells, radar, funnels and so on. A hurt part works worse
// the more it is hurt. The crew mends it once things are quiet, but a part that is wrecked stays wrecked. Fires burn where the hits
// were, hurt what is around them and can spread. All of this is the host's, and what a player needs to draw it is in `partsSeen`.
import { WARSHIP, clamp } from './constants.js';
import { build } from './shipclass.js';

const HOLES = 40, SCARS = 8, SOOT = 40, // SOOT: seconds of full fire until it has blackened all it will
  numbers = new Map();
export const partNo = (name, T = WARSHIP) => { if (!numbers.has(T)) numbers.set(T, Object.fromEntries(T.parts.map((p, i) => [p[0], i]))); return numbers.get(T)[name]; }; // each class of ship has parts of its own
export const newParts = (T = WARSHIP) => ({ parts: T.parts.map(() => 1), torn: 0, fires: [], burnt: [], holes: [], struck: -99, tend: 0 });
// How well a part works, from 1 down to 0. It gets worse faster than it gets hurt at first, and a wrecked one does nothing
export const works = (q, name) => { const h = q.parts?.[partNo(name, q.cls ? build(q) : WARSHIP)] ?? 1; return h <= 0 ? 0 : 0.35 + 0.65 * h * h * (3 - 2 * h); };
const off = ([, x, y, z, a, b, c], p) => Math.hypot(Math.max(0, Math.abs(p.x - x) - a), Math.max(0, Math.abs(p.y - y) - b), Math.max(0, Math.abs(p.z - z) - c)); // metres from the outside of a part
const tear = (q, id) => { q.torn |= 1 << id; };

export function hurt(q, i, much, least = 0) { // least: what is left of a sound part however much it is hurt
  const { parts: PARTS, pieces: PIECES } = build(q);
  if (q.parts[i] <= 0 || much <= 0) return;
  q.parts[i] = Math.max(q.parts[i] > least ? least : q.parts[i], q.parts[i] - much); if (q.parts[i] < 0.03) q.parts[i] = 0;
  if (q.parts[i] === 0) for (const [id, , , , , part] of PIECES) if (part === PARTS[i][0]) tear(q, id);
}
// Something has gone off at `p`, in the ship's own directions, and tore a hole `hole` metres wide
export function hurtParts(g, q, p, kind, hole, fire) {
  const { parts: PARTS, pieces: PIECES, wound: WOUND } = build(q), [much, reach] = WOUND[kind] ?? [0, 1]; q.struck = g.time;
  PARTS.forEach((o, i) => { const d = off(o, p); if (d < reach) hurt(q, i, much * (1 - d / reach), q.parts[i] > 0.7 || kind === 'cook' ? 0.1 : 0); }); // one hit alone never finishes off a part that was sound, and neither do fuel and weapons that burn on board
  for (const [id, x, y, z, r, part] of PIECES) if (!part && Math.hypot(p.x - x, p.y - y, p.z - z) < hole * 0.95 + r) tear(q, id);
  if (fire > 0 && p.y > 1) light(q, p.x, p.y, p.z, fire);
}
// A nuclear blast, or the wave it raises, reaches the whole ship: every part suffers, some of them far worse than others
export function shakeParts(g, q, share) { q.struck = g.time; q.parts.forEach((h, i) => hurt(q, i, share * build(q).wound.wave * (0.3 + g.random()), h > 0.7 ? 0.1 : 0)); }
export function light(q, x, y, z, v) {
  const MEND = build(q).mend;
  const r = Math.round, near = q.fires.find((f) => Math.hypot(f.x - x, f.y - y, f.z - z) < 6); if (near) { near.v = Math.min(1, near.v + v * 0.6); near.most = Math.max(near.most, near.v); return; }
  if (q.fires.length >= MEND.fires) out(q, q.fires.reduce((a, f) => (f.v < a.v ? f : a)));
  q.burnt = q.burnt.filter((f) => Math.hypot(f.x - x, f.y - y, f.z - z) > 3); v = Math.min(1, 0.25 + v);
  q.fires.push({ x: r(x * 10) / 10, y: r(y * 10) / 10, z: r(z * 10) / 10, v, most: v, soot: 0 });
}
const out = (q, f) => { q.fires = q.fires.filter((o) => o !== f); q.burnt.push(f); if (q.burnt.length > SCARS - build(q).mend.fires) q.burnt.shift(); }; // what it blackened stays black
// A cannon round goes in at `p`, on its way along `u`: it hurts the first part in its way, and leaves a hole
export function riddle(g, q, p, u) {
  const { parts: PARTS, wound: WOUND } = build(q);
  q.struck = g.time;
  for (let s = 0; s < 18; s += 1.5) { const at = { x: p.x + u.x * s, y: p.y + u.y * s, z: p.z + u.z * s }, i = PARTS.findIndex((o) => off(o, at) < 0.8); if (i >= 0) { hurt(q, i, WOUND.cannon[0]); break; } }
  pierce(q, p, u);
}
export function pierce(q, p, u) { // the hole alone
  const r = (v) => Math.round(v * 10) / 10; q.holes.push([r(p.x), r(p.y), r(p.z), Math.round(Math.atan2(u.x, -u.z) * 20) / 20, Math.round(Math.asin(clamp(u.y, -1, 1)) * 20) / 20]); if (q.holes.length > HOLES) q.holes.shift();
}
export function burnAll(q) { for (const [x, y, z] of build(q).pyre ?? [[0, 14, -20], [3, 14, 10], [-3, 12, 38]]) light(q, x, y, z, 0.8); }

// The crew: fires first, then two parts at a time, the worst one that can still be saved first
export function tendShip(g, q, dt) {
  const { parts: PARTS, mend: MEND } = build(q);
  if ((q.tend += dt) < 0.5) return; const s = q.tend; q.tend = 0; const calm = !q.lost && g.time - q.struck > MEND.after;
  for (const f of q.fires) {
    f.v += s * (q.y + f.y < 1 ? -0.5 : q.lost ? 0.006 : -(calm ? MEND.douse : MEND.burn)); f.v = Math.min(1, f.v); f.soot = Math.min(1, (f.soot ?? 0) + (Math.max(0, f.v) * s) / SOOT); if (f.v <= 0 || q.lost) continue;
    PARTS.forEach((o, i) => { if (off(o, f) < 5) hurt(q, i, f.v * MEND.scorch * s, 0.12); }); // a fire alone doesn't finish a part off
    if (f.v > 0.5 && q.fires.length < MEND.fires && g.random() < f.v * MEND.spread * s) {
      const to = PARTS.filter((o) => { const d = Math.hypot(o[1] - f.x, o[2] - f.y, o[3] - f.z); return o[2] > 5 && d > 6 && d < 19 && !q.fires.some((e) => Math.hypot(o[1] - e.x, o[2] - e.y, o[3] - e.z) < 6); });
      if (to.length) { const o = to[Math.floor(g.random() * to.length)]; light(q, o[1], o[2], o[3], 0.25); f.v *= 0.8; }
    }
  }
  for (const f of q.fires) { f.most = Math.max(f.most, f.v); if (f.v <= 0) out(q, f); } q.fire = q.fires.reduce((a, f) => Math.max(a, f.v), 0);
  if (!calm) return;
  q.hull = Math.min(100, q.hull + MEND.hull * s); q.leaks = q.leaks.map((l) => (l < 0.001 ? 0 : l * (1 - MEND.patch * s))); q.holds = q.holds.map((h) => Math.max(0, h - MEND.pump * s));
  const list = q.parts.map((h, i) => [h, i]).filter(([h, i]) => h > 0 && h < 1 && !q.fires.some((f) => f.v > 0.25 && off(PARTS[i], f) < 5)).sort((a, b) => a[0] - b[0]);
  for (const [, i] of list.slice(0, MEND.teams)) q.parts[i] = Math.min(1, q.parts[i] + MEND.rate * s);
}
// pt: a digit for each part, 9 is whole and 0 wrecked. tn: what has been torn off. fs: the fires, how big each one is and was at its biggest, and how much soot it has left (0 to 1); one that is out has left its mark. bh: bullet holes and which way each round went
export const partsSeen = (q) => ({
  ...(q.parts.some((h) => h < 1) ? { pt: q.parts.map((h) => (h <= 0 ? 0 : Math.max(1, Math.floor(h * 9)))).join('') } : {}), ...(q.torn ? { tn: q.torn } : {}),
  ...(q.fires.length + q.burnt.length ? { fs: [...q.fires, ...q.burnt].map((f) => [f.x, f.y, f.z, f.v > 0 ? Math.max(0.05, Math.round(f.v * 20) / 20) : 0, Math.round(f.most * 10) / 10, Math.round((f.soot ?? 0) * 20) / 20]) } : {}), ...(q.holes.length ? { bh: [...q.holes] } : {}),
});
