// Aircraft that fly into each other. Wherever a jet meets a jet, a helicopter or a radar plane in the air, the two shapes are followed along the whole of
// their step, so that nothing passes through anything, however fast. Body against body destroys both. A wing that clips something may be torn off, and
// that jet spins down; otherwise both fly on with damage where they touched. Places are metres on the aircraft: x to its right, y up, z to its back.
import { JET, clamp, wrapAngle } from './constants.js';
import { wound, tearWing } from './jetparts.js';
import { down } from './air.js';
import { FALL } from './fall.js';

const C = JET.clash, r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
const ON_SHIP = new Set(['lift', 'land', 'final', 'wave', 'ditch']); // taking off, coming down on a deck or going round again: the deck crew keeps these apart
const flies = (q) => !q.dead && q.state !== 'fall' && !ON_SHIP.has(q.state) && !(q.kind === 'heli' && (q.power ?? 1) < 1);

// ---- shapes ---------------------------------------------------------------------
// What is at a place on it: 'body', 'wing', 'tail' or nothing. A little is added all round for thickness
const SHAPE = {
  jet(x, y, z) {
    const o = Math.abs(x); if (z < -7.6 || z > 9.6) return null; // the last two metres of the nose do not count: it goes in before anything blows up, so that they are seen to hit
    if (o < 2.1 && Math.abs(y) < 1.2 && z < 7.6) return z < -3 && o > 1.3 ? null : 'body';
    if (z > 4.6 && o > 1 && o < 3 && y > 0 && y < 2.8) return 'tail'; if (Math.abs(y) > 0.55) return null;
    if (z > 6.3 && o < 4.6) return 'tail'; return o < 6.9 && z > (o - 2.1) * 0.8 - 1.2 && z < 6.4 - 0.28 * (o - 2) ? 'wing' : null;
  },
  heli: (x, y, z) => ((Math.abs(x) < 1.6 && y > -2 && y < 2.4 && z > -5.6 && z < 11.6) || (y > 1 && y < 3.1 && Math.hypot(x, z) < 8.2) ? 'body' : null), // whatever touches the rotor brings it down as well
  plane(x, y, z) {
    const o = Math.abs(x); if (o < 2.2 && y > -2.8 && y < 2.4 && z > -23 && z < 22.5) return 'body'; if (o < 0.6 && y > 0 && y < 8.6 && z > 14 && z < 22.5) return 'tail'; if (y > 4.8 && y < 7.5 && Math.hypot(x, z - 7.5) < 4.7) return 'tail';
    if (o < 7 && z > 15 && z < 22 && Math.abs(y - 0.8) < 1) return 'tail'; const front = (o - 2) * 0.72 - 8.5; return o < 22.3 && z > front && z < front + 10 - o * 0.28 && y > -2.4 && y < 1.6 ? 'wing' : null;
  },
};
export const partAt = (kind, x, y, z) => SHAPE[kind](x, y, z);
const REACH = { jet: 12, heli: 13, plane: 32 }, BOX = { jet: [6.9, -1, 2.6, -7.5, 9.5], heli: [8, -1.8, 2.7, -8, 11], plane: [22, -2.4, 8.4, -23, 22.4] };
// Points all over each of them, close enough together that no part of another one fits between them
const POINTS = Object.fromEntries(Object.keys(SHAPE).map((k) => {
  const [w, y0, y1, z0, z1] = BOX[k], list = [], gap = k === 'plane' ? 2 : 1.15, n = (a) => Math.max(1, Math.ceil(a / gap));
  for (let i = -n(w); i <= n(w); i++) for (let a = 0; a <= n(y1 - y0); a++) for (let b = 0; b <= n(z1 - z0); b++) { const p = [(w * i) / n(w), y0 + ((y1 - y0) * a) / n(y1 - y0), z0 + ((z1 - z0) * b) / n(z1 - z0)], part = SHAPE[k](...p); if (part) list.push([...p, part]); }
  return [k, list];
}));
// Its axes in the world: right, up and back
function axes(q) {
  const sh = Math.sin(q.hdg), ch = Math.cos(q.hdg), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), sr = Math.sin(q.roll), cr = Math.cos(q.roll), a = [ch, 0, sh], b = [-sh * sp, cp, ch * sp];
  return [a.map((v, i) => v * cr - b[i] * sr), a.map((v, i) => v * sr + b[i] * cr), [-sh * cp, -sp, ch * cp]];
}
const out = (M, p) => [0, 1, 2].map((i) => M[0][i] * p[0] + M[1][i] * p[1] + M[2][i] * p[2]), into = (M, d) => M.map((k) => k[0] * d[0] + k[1] * d[1] + k[2] * d[2]);

// What touches what while b, seen from a, moves from `from` along `way`. `at`: where they first touch, from a's middle, and `when`: how far along. Null when they miss
export function touches(a, b, from, way) {
  const A = axes(a), B = axes(b), L = Math.hypot(...way), n = Math.min(120, Math.max(1, Math.ceil(L / 0.8))), pa = POINTS[a.kind].map((p) => [out(A, p), p]), pb = POINTS[b.kind].map((p) => [out(B, p), p]);
  let hit = null; const seen = (x, y, d, when) => { hit ??= { a: new Map(), b: new Map(), full: false, at: d, when }; if (x[3] === 'body' && y[3] === 'body') hit.full = true; for (const [k, p] of [['a', x], ['b', y]]) { const was = hit[k].get(p[3]); if (!was || Math.abs(p[0]) < Math.abs(was[0])) hit[k].set(p[3], p); } };
  for (let i = 0; i <= n; i++) {
    const d = from.map((v, k) => v + (way[k] * i) / n); if (Math.hypot(...d) > REACH[a.kind] + REACH[b.kind]) continue;
    for (const [w, p] of pa) { const l = into(B, w.map((v, k) => v - d[k])), part = SHAPE[b.kind](...l); if (part) seen(p, [...l, part], w, i / n); }
    for (const [w, p] of pb) { const l = into(A, w.map((v, k) => v + d[k])), part = SHAPE[a.kind](...l); if (part) seen([...l, part], p, w.map((v, k) => v + d[k]), i / n); }
    if (hit?.full) break;
  }
  return hit;
}

// ---- what it does -----------------------------------------------------------------
let met = null; // where the two that are being dealt with touch, and when
function blown(g, q) { const at = (k, i) => r1(met.at[i] + (q[k] - met.at[i]) * 0.3); g.emit({ e: 'boom', k: 'intercept', x: at('x', 0), y: at('y', 1), z: at('z', 2), h: r3(q.hdg) }); down(g, q, null, 'crash'); }
function loseWing(g, q, side) { tearWing(q, side); down(g, q, null, 'crash'); q.spin = (side ? 1 : -1) * C.spin; if (q.fall !== FALL.glide) q.fall = FALL.roll; } // the side without a wing drops
// One of the two after a clip. `parts`: where it was touched, by part. `by`: which parts of the other did it
function hurtBy(g, q, parts, other) {
  const body = parts.get('body'), wing = parts.get('wing'), tail = parts.get('tail'), r = g.random; if (q.kind === 'heli') { blown(g, q); return; }
  const cost = body ? C.body : C.clip, share = (cost[0] + r() * (cost[1] - cost[0])) * (q.kind === 'plane' ? 1.3 : 1); q.hp = (q.hp ?? 100) - share;
  if (q.kind === 'plane') { if (q.hp <= 0) blown(g, q); return; }
  if (q.hp <= 0) { blown(g, q); return; }
  if (wing && !body) { const deep = clamp((6.9 - Math.abs(wing[0])) / 3.6, 0, 1); if (r() < C.tear[0] + (C.tear[1] - C.tear[0]) * deep * (other.kind === 'jet' ? 1 : 1.3)) { loseWing(g, q, wing[0] > 0 ? 1 : 0); return; } }
  q.hitBy = { by: null, why: 'crash' }; for (const p of [body, wing, tail]) if (p) for (let i = 0; i < 2; i++) wound(g, q, p[0], p[2], C.much, share / 2 / [body, wing, tail].filter(Boolean).length, 'crash'); // it flies on, knocked aside
  const side = Math.sign((body ?? wing ?? tail)[0]) || 1; q.roll = clamp(q.roll + side * 0.5, -1.45, 1.45); q.hdg = wrapAngle(q.hdg + side * 0.06); q.v *= 0.93;
}
function clash(g, a, b, hit) {
  // They touch somewhere on the way through this step, up to twenty metres before where they are now
  const full = hit.full, f = clamp(hit.when, 0, 1), was = a.was?.at ?? [a.x, a.y, a.z], [x, y, z] = [a.x, a.y, a.z].map((v, i) => was[i] + (v - was[i]) * f + hit.at[i]), due = r3(g.time - (1 - f) * (g.time - (a.was?.t ?? g.time))), n = g.events.length; met = { at: [x, y, z] };
  g.emit({ e: 'jetClash', a: a.id, b: b.id, x: r1(x), y: r1(y), z: r1(z), ...(full && { f: 1 }), own: [...new Set([a.owner, b.owner])] });
  if (full) { for (const q of [a, b]) { if (q.kind === 'jet') { const s = g.random() < 0.5 ? 1 : 0; tearWing(q, s); if (g.random() < C.shorn) tearWing(q, 1 - s); } blown(g, q); } } else { hurtBy(g, a, hit.a, b); hurtBy(g, b, hit.b, a); }
  a.ht = b.ht = due; for (const { ev } of g.events.slice(n)) if (ev.due !== undefined) ev.due = due;
}
// Every step, after all of them have moved
export function crashes(g) {
  const list = g.aircraft.filter(flies), jets = list.some((q) => q.kind === 'jet');
  if (jets) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if ((a.kind !== 'jet' && b.kind !== 'jet') || a.state === 'fall' || b.state === 'fall') continue; const R = REACH[a.kind] + REACH[b.kind], now = [b.x - a.x, b.y - a.y, b.z - a.z]; if (Math.abs(now[1]) > R + 40 || Math.hypot(...now) > R + 60) continue;
    let from = a.was && b.was && a.was.t === b.was.t ? now.map((_, k) => b.was.at[k] - a.was.at[k]) : now, way = now.map((v, k) => v - from[k]); if (Math.hypot(...way) > 60) { from = now; way = [0, 0, 0]; } // it has been put somewhere else
    if (a.brushed?.id === b.id && g.time - a.brushed.at < C.again) continue;
    if (!touches(a, b, from, way)) continue;
    // They touch. How deep they go into each other shows a little further along the same way
    const go = Math.min(6, C.look / Math.max(1e-3, Math.hypot(...way))); a.brushed = { id: b.id, at: g.time }; const hit = touches(a, b, from, way.map((v) => v * Math.max(1, go))); hit.when *= Math.max(1, go); clash(g, a, b, hit);
  }
  for (const q of g.aircraft) { q.was ??= { at: [0, 0, 0] }; q.was.t = g.time; q.was.at[0] = q.x; q.was.at[1] = q.y; q.was.at[2] = q.z; }
}
