// The tugs of an aircraft carrier: small cars that find their way over the deck round all that stands there, back up to the nose of an aircraft, and hold it by a towbar. How they stand while
// they pull or push follows from the way of the aircraft (deckway.js); the way there and back is worked out here. An aircraft waits for its tug (flightdeck.js)
import { DECK, ISLAND, SPOTS, PARKED, STRIP, onDeck } from './carrierplan.js';
import { tugAt, TUG } from './deckway.js';
import { meet, car, room } from './deckroom.js';
import { clamp, wrapAngle } from './constants.js';

const from = (x, z) => [x, z, 0, [[x - 4.7, z + 9], [x - 2.4, z + 4.5]], [[x - 4.7, z - 9], [x - 2.4, z - 4.5]]]; // how one drives in there from the lane: from behind, or from ahead, and then it stands the other way round
export const YARD = [[16.6, 59, 0, [[11.6, 68], [13, 63.8], [15, 61.2]], [[11.6, 50], [13, 54.2], [15, 56.8]]], from(16.4, 73.5), from(13.9, 88), [27.5, -32, Math.PI / 2, [[15, -32], [21, -32]]]], CELLAR = [[13.6, 28, Math.PI], [13.6, 18, 0]]; // where they wait: between the lane and the second elevator, where no wing passes, by the wall of the island, and in the hangar
const FAST = 5.5, REAR = 1.7, GAIN = 1.6, BRAKE = 2.2, TIGHT = 3.4, ROUND = 3.9, BACK = 5; // metres a second forwards and in reverse; metres a second squared; its smallest turning circle, half; and how far ahead of an aircraft it stops before it backs up to it
export const newTugs = () => [...YARD.map((home) => ({ home, low: false })), ...CELLAR.map((home) => ({ home, low: true }))].map((t) => ({ ...t, x: t.home[0], z: t.home[1], h: t.home[2], v: 0, bar: 0, busy: null, on: false, way: null, rest: 0, parked: true }));

// ---- the way there ------------------------------------------------------------------------------
const CELL = 2, X0 = -40, Z0 = -90, W = 38, H = 128, at = (x, z) => Math.floor((x - X0) / CELL) + W * Math.floor((z - Z0) / CELL), mid = (i) => [X0 + ((i % W) + 0.5) * CELL, Z0 + (Math.floor(i / W) + 0.5) * CELL];
let bare = null; // what never changes: the deck without a rim of two metres, and without the island
const floor = () => (bare ??= Uint8Array.from({ length: W * H }, (_, i) => { const [x, z] = mid(i); return [[-2, 0], [2, 0], [0, -2], [0, 2], [0, 0]].every(([a, b]) => onDeck(x + a, z + b)) && !(x > ISLAND.x[0] - 0.2 && x < ISLAND.x[1] + 1.2 && z > ISLAND.z[0] - 4 && z < ISLAND.z[1] + 1.2) ? 0 : 1; }));
const SHAPE = { jet: [[0, 1.7, 9.6], [2.5, 6.9, 3], [7.4, 4.4, 1.6]], folded: [[0, 1.7, 9.6], [2.5, 4.5, 3], [7.4, 4.4, 1.6]], body: [[0, 1.7, 9.6]], heli: [[3, 1.5, 8.6]], tug: [[0, 0.6, 1.4]], strip: [[0, STRIP.wide / 2 + 0.5, 150]] }; // [behind its middle, half across, half along]
const covers = (kind, p, x, z, more) => { if (kind !== 'strip' && Math.abs(x - p.x) + Math.abs(z - p.z) > 32) return false; const s = Math.sin(p.h), c = Math.cos(p.h), dx = x - p.x, dz = z - p.z, side = dx * c + dz * s, aft = -dx * s + dz * c; return SHAPE[kind].some(([b, w, l]) => Math.abs(side) < w + more && Math.abs(aft - b) < l + more); };
// A heap: the one with the least first
function put(l, v) { let i = l.push(v) - 1; while (i > 0) { const p = (i - 1) >> 1; if (l[p][0] <= v[0]) break; l[i] = l[p]; i = p; } l[i] = v; }
function least(l) { const top = l[0], v = l.pop(); if (!l.length) return top; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= l.length) break; if (k + 1 < l.length && l[k + 1][0] < l[k][0]) k++; if (l[k][0] >= v[0]) break; l[i] = l[k]; i = k; } l[i] = v; return top; }
// What of the deck is taken: the floor, and round each of `solid` ([kind, place] of all that stands in the way) so many metres more
function taken_(solid, more, out = floor().slice()) {
  for (const [kind, p] of solid) { const s = Math.sin(p.h), c = Math.cos(p.h); for (const [b, w0, l0] of SHAPE[kind]) {
    const w = w0 + more, l = l0 + more, mx = p.x - b * s, mz = p.z + b * c, rx = Math.abs(w * c) + Math.abs(l * s), rz = Math.abs(w * s) + Math.abs(l * c), q1 = Math.min(W - 1, Math.floor((mx + rx - X0) / CELL)), r1 = Math.min(H - 1, Math.floor((mz + rz - Z0) / CELL));
    for (let r = Math.max(0, Math.floor((mz - rz - Z0) / CELL)); r <= r1; r++) for (let q = Math.max(0, Math.floor((mx - rx - X0) / CELL)); q <= q1; q++) { const dx = X0 + (q + 0.5) * CELL - mx, dz = Z0 + (r + 0.5) * CELL - mz; if (Math.abs(dx * c + dz * s) < w && Math.abs(dz * c - dx * s) < l) out[q + r * W] = 1; } } }
  return out;
}
const onFloor = (x, z) => { const i = at(x, z), f = floor(); if (!f[i]) return i; let best = i, d = 5; for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) { const n = i + q + r * W, [u, w] = mid(n), e = Math.hypot(u - x, w - z); if (f[n] === 0 && e < d) { d = e; best = n; } } return best; }; // close to the edge: the nearest place that isn't in its rim
const cost = new Float32Array(W * H), came = new Int16Array(W * H), done = new Uint8Array(W * H);
// Gives corners from `a` to `b`, or null when there is no way round. `shut`: what is taken
export function route(a, b, solid, shut = taken_(solid, 2.2)) {
  const f = floor(), from = at(...a), to = onFloor(...b), free = (i) => !shut[i], open = [[0, from]], [tx, tz] = mid(to), boxed = !free(from); cost.fill(Infinity); came.fill(-1); done.fill(0); cost[from] = 0; // boxed: it stands in the room of something, and has to get out of it first
  while (open.length) {
    const i = least(open)[1]; if (i === to) break; if (done[i]) continue; done[i] = 1; const [x, z] = mid(i), col = i % W;
    for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) { if ((!r && !q) || col + q < 0 || col + q >= W) continue; const n = i + q + r * W; if (n < 0 || n >= W * H || done[n]) continue; const near = ((boxed && Math.abs(x - a[0]) + Math.abs(z - a[1]) < 6) || Math.abs(x - tx) + Math.abs(z - tz) < 4) && !f[n]; if (!near && (!free(n) || (q && r && (!free(i + q) || !free(i + r * W))))) continue;
      const c = cost[i] + Math.hypot(q, r) * CELL + (near && !free(n) ? 30 : 0); if (c < cost[n]) { cost[n] = c; came[n] = i; const [u, w] = mid(n); put(open, [c + Math.hypot(u - tx, w - tz), n]); } }
  }
  if (came[to] < 0 && from !== to) return null; const cells = [b]; for (let i = came[to]; i >= 0 && i !== from; i = came[i]) cells.unshift(mid(i));
  const clear = ([x, z], [u, w]) => { const d = Math.hypot(u - x, w - z), n = Math.ceil(d / 1.2); for (let k = 1; k < n; k++) if (!free(at(x + ((u - x) * k) / n, z + ((w - z) * k) / n))) return false; return true; }, out = []; let p = a;
  for (let i = 0; i < cells.length; ) { let j = cells.length - 1; while (j > i && !clear(p, cells[j])) j--; out.push((p = cells[j])); i = j + 1; } return out;
}

// Out of the way of those that roll: the nearest place that none of them needs. Null when it stands well where it is
export function aside([x, z], solid, roll) {
  if (!roll.some(([k, p]) => covers(k, p, x, z, 2.6))) return null; const shut = taken_(solid, 2.2), all = taken_(roll, 2.6, shut.slice()), near = []; for (let i = 0; i < W * H; i++) if (!all[i]) { const [u, w] = mid(i), d = Math.hypot(u - x, w - z); if (d < 34) near.push([d, u, w]); }
  let tries = 0; for (const [, u, w] of near.sort((a, b) => a[0] - b[0])) { const way = route([x, z], [u, w], solid, shut); if (way) return way; if (++tries > 3) break; } return null;
}

// Does nobody who rolls need any of that way, from where the tug is? `on`: places that somebody will need, as deckroom.js gives them
const open = (t, way, taken) => { let p = [t.x, t.z]; for (const c of [[t.x + Math.sin(t.h) * 4, t.z - Math.cos(t.h) * 4], ...way]) { /* it can't turn on the spot */ const d = Math.hypot(c[0] - p[0], c[1] - p[1]), n = Math.ceil(d / 3), h = Math.atan2(c[0] - p[0], p[1] - c[1]); for (let k = 1; k <= n; k++) { const x = p[0] + ((c[0] - p[0]) * k) / n, z = p[1] + ((c[1] - p[1]) * k) / n, me = [car({ x, z, h }, 0.6)]; if (taken.some(([, u, v, l]) => Math.abs(u - x) + Math.abs(v - z) < 24 && meet(me, l))) return false; } p = c; } return true; };

// The last piece of the way to the nose of an aircraft: it has to stand there with its back to it. Coming from ahead it swings round in one go, on the side that is free; otherwise straight up to its place
function swing(g, p, from, solid) {
  const s = Math.sin(g.h), c = Math.cos(g.h), at_ = (a, b) => [p[0] + s * a + c * b, p[1] - c * a + s * b], ahead = (from[0] - p[0]) * s - (from[1] - p[1]) * c; if (ahead < 4 || Math.hypot(from[0] - p[0], from[1] - p[1]) < 17) return [at_(-1.5, 0), p]; const f = floor();
  for (const k of c < 0 ? [-1, 1] : [1, -1]) { const l = [[9, 2], [4, 2], [-1.6, 1.87], [-3.2, 1], [-1.6, 0.13]].map(([a, b]) => at_(a, b * k * ROUND)); if (l.every(([x, z]) => f[at(x, z)] === 0 && !solid.some(([n, o]) => covers(n, o, x, z, 1.6)))) return [...l, p]; } return [at_(-1.5, 0), p];
}

// ---- driving ----------------------------------------------------------------------------------------
const entry = (t) => (t.home[4] && t.z < t.home[1] - 7 ? t.home[4] : t.home[3]); // whichever it comes to first: nobody turns round in the lane
const gap = (t, [x, z]) => Math.hypot(x - t.x, z - t.z);
const WALL = 13.95; // the island: it never drives into it
const ahead = (t, d) => [t.x + Math.sin(t.h) * d, t.z - Math.cos(t.h) * d];
// Where it will be when it has driven so many metres more along its corners
function onward(t, list) {
  if (!t.way?.length || t.rev) return list.map((d) => ahead(t, d)); const out = []; let p = [t.x, t.z], gone = 0, i = 0; for (const [q, w] of t.way.entries()) { const d = Math.hypot(w[0] - p[0], w[1] - p[1]); while (i < list.length && gone + d >= list[i]) { const k = (list[i++] - gone) / (d || 1); out.push([p[0] + (w[0] - p[0]) * k, p[1] + (w[1] - p[1]) * k]); } if (i >= list.length) break; gone += d; p = w; } return out;
}
function rolls(t, dt, want, curve) { t.v += clamp(want - t.v, -BRAKE * dt, GAIN * dt); t.edge = !t.low && Math.abs(want) > 0 && !onDeck(...ahead(t, Math.sign(want) * (2.5 + t.v * t.v * 0.3))); if (t.edge) t.v = 0; /* not over the edge of the deck */ const d = t.v * dt, B = TUG.axle, x = t.x - Math.sin(t.h) * B, z = t.z + Math.cos(t.h) * B; t.h = wrapAngle(t.h + clamp(curve, -1 / TIGHT, 1 / TIGHT) * d); t.x = x + Math.sin(t.h) * (d + B); t.z = z - Math.cos(t.h) * (d + B); if (!t.low && t.x > WALL && t.z > ISLAND.z[0] - 2.5 && t.z < ISLAND.z[1] + 2.5) t.x = WALL; } // its rear axle goes where it points
const stay = (t, dt) => rolls(t, dt, 0, 0); // no way through just now
// Along its corners, steering for a point a little ahead of it. True when it has come to the last one
function follows(t, dt, stop, behind = false, tight = null) { // tight: would it run into something that is parked if it turned that way?
  const past = ([x, z]) => { const d = Math.hypot(x - t.x, z - t.z); return d < 2.2 || (d < 7 && Math.abs(wrapAngle(Math.atan2(x - t.x, t.z - z) - t.h)) > 1.45 && !t.rev); }; while (t.way.length > 1 && past(t.way[0])) t.way.shift(); /* also a corner that it could only circle round */ const [x, z] = t.way[0], dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz), last = t.way.length === 1, off = wrapAngle(Math.atan2(dx, -dz) - t.h);
  if (last && (d < 0.35 || (d < 2.5 && Math.abs(off) > 1.4))) { rolls(t, dt, 0, 0); return t.v < 0.05; }
  if (d > 1 && !behind && (Math.abs(off) > (t.rev ? 1.1 : 2) || (Math.abs(off) > 0.6 && tight?.(Math.sign(off))))) { t.rev = true; rolls(t, dt, -1.6, -Math.sign(off) / TIGHT); return false; } t.rev = false; // it lies behind: back, with the wheel turned, until it can drive there
  const curve = (2 * Math.sin(clamp(off, -1.57, 1.57))) / Math.max(d < 7 ? d : 7, 2.4), left = last ? d : d + 6; rolls(t, dt, stop ? 0 : Math.min(FAST * (Math.abs(off) > 0.5 ? 0.4 : 1), Math.sqrt(2 * 1.1 * Math.max(0.03, left - 0.2))), curve); return false;
}
// In reverse until it stands at `g` ({x, z, h}): its rear end leads, and it comes into line on the way
function backs(t, g, dt) {
  const s = Math.sin(g.h), c = Math.cos(g.h), dx = t.x - g.x, dz = t.z - g.z, along = dx * s - dz * c, side = dx * c + dz * s, off = wrapAngle(t.h - g.h); if (along < 0.06) { t.v = 0; return true; }
  rolls(t, dt, -Math.min(REAR, 0.12 + along * 0.8), clamp(1.1 * off - 0.55 * side, -1 / TIGHT, 1 / TIGHT)); return false;
}
// In its place: it comes to stand there just so
function settles(t, dt) { const [x, z, h0] = t.home; t.turned ??= !!t.home[4] && Math.abs(wrapAngle(t.h - h0)) > 1.57; const h = h0 + (t.turned ? Math.PI : 0), k = Math.min(1, dt); t.parked = t.still = true; t.v = 0; t.x += (x - t.x) * k; t.z += (z - t.z) * k; t.h = wrapAngle(t.h + clamp(wrapAngle(h - t.h), -0.8 * dt, 0.8 * dt)); t.way = null; }
// on: those that move on board (next: the places where they will be in a moment). sp and pk: who stands on the spots, and those that never fly, as the snapshot has them
export function tugsStep(tugs, on, { sp = '', pk = '', soon = [], lands = false, taken = () => [] }, dt) {
  dt = Math.min(dt, 0.1); const need = [...on.filter((a) => a.tg || a.tw), ...soon], low = (a) => (a.tg ? a.on.y < DECK - 0.5 : !!a.tw[5]);
  for (const t of tugs) if (t.busy !== null && !need.some((a) => a.i === t.busy && low(a) === t.low)) { t.stays = t.on && !t.low; t.busy = null; t.on = false; t.jams = 0; t.way = null; t.rest = 0.8; t.v = 0; t.still ||= t.stays; } // it stays where it is, at the nose of the one it has brought there, until it is wanted, or that one wants to leave
  const wants = (o, t) => (Math.hypot(o.on.x - t.x, o.on.z - t.z) < 13 && (o.th > 0 || o.tw)) || (o.i !== t.busy && o.to && Math.hypot(o.to[0] - t.x, o.to[1] - t.z) < 13); // it stands before the nose of one that leaves, or where one comes to stand
  const quiet = !need.length && !on.some((a) => a.ak === 2 && a.on.y > DECK && !a.ct); tugs.idle = quiet ? (tugs.idle ?? 0) + dt : 0;
  let stands = null; const solid = () => (stands ??= [...SPOTS.flatMap((s, i) => (/[\dx]/.test(sp[i] ?? '-') ? [[s.kind === 'jet' ? 'folded' : 'heli', s]] : [])), ...PARKED.flatMap((p, i) => ((pk[i] ?? '-') !== '-' ? [[p.kind === 'jet' ? 'folded' : 'heli', p]] : [])), ...on.flatMap((o) => (o.ak === 1 && o.on.y > DECK && o.on.y < DECK + 6 ? [['heli', o.on]] : o.sets ? [['folded', o.on]] : []))]);
  // Those that roll, with the room they need next. Whoever drives near one looks for a new way every second
  const moving = on.filter((o) => o.ak === 2 && o.on.y > DECK && (o.v > 0.15 || o.ct || o.th > 0)), rolling = (own) => moving.flatMap((o) => [o.on, ...(o.next ?? [])].map((p) => ['jet', p]));
  const strip = lands ? [['strip', { x: (STRIP.from[0] + STRIP.to[0]) / 2, z: (STRIP.from[1] + STRIP.to[1]) / 2, h: STRIP.hdg }]] : []; // somebody is about to land: nobody drives over there
  const others = (t) => [...strip, ...tugs.filter((e) => e !== t && !e.low && !e.on && Math.abs(e.v) < 0.3).map((e) => ['tug', e])];
  /* no way through to where it should be: out of the way of those that roll, and back towards its own place */ const flees = (t, dt) => { const roll = rolling(t.busy), w = aside([t.x, t.z], solid(), roll) ?? (Math.hypot(t.home[0] - t.x, t.home[1] - t.z) > 6 ? route([t.x, t.z], entry(t)[0], [...solid(), ...roll]) : null); if (w) { t.way = w; t.look = 1; follows(t, dt, false, true); } else { t.shut = 1; stay(t, dt); } };
  for (const t of tugs) if (!t.low && t.way && !(t.stage > 0 && t.busy !== null) && Math.abs(t.v) < 0.1 && (t.look = (t.look ?? 0) - dt) < 0 && moving.some((o) => Math.hypot(o.on.x - t.x, o.on.z - t.z) < 55)) { t.look = 1; t.way = null; }
  const post = (a) => (a.tg ? a.on : { x: a.tw[0] + Math.sin(a.tw[2]) * 11.5, z: a.tw[1] - Math.cos(a.tw[2]) * 11.5 }); // where the tug has to be: before the nose
  for (const a of need) if (!tugs.some((t) => t.busy === a.i)) { const g = post(a), t = tugs.filter((e) => e.busy === null && e.low === low(a) && (e.low || e.still || e.parked)).sort((p, r) => Math.hypot(p.x - g.x, p.z - g.z) - Math.hypot(r.x - g.x, r.z - g.z))[0]; if (!t) continue; if (t.parked) t.still = true; Object.assign(t, { busy: a.i, jams: 0, on: false, way: null, stage: 0, ready: false, parked: false, went: 0, dir: -1, stays: false }); }
  // Two that haven't set off yet take each other's aircraft when that is shorter for both together
  const waits = tugs.filter((t) => !t.low && t.still && t.busy !== null && !t.stage && !t.on && !t.way); for (const t of waits) for (const e of waits) { if (e === t) continue; const [p, r] = [t, e].map((k) => { const n = need.find((a) => a.i === k.busy); return n && [post(n).x, post(n).z]; }); if (p && r && gap(t, r) + gap(e, p) < gap(t, p) + gap(e, r) - 3) [t.busy, e.busy] = [e.busy, t.busy]; }
  const clearOf = (t) => { const mine = [[t.x, t.z], ...onward(t, [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36])]; return !tugs.some((e) => e !== t && !e.low && !e.on && Math.abs(e.v) > 0.3 && [[e.x, e.z], ...onward(e, [3, 6, 9, 12, 15, 18, 21, 24])].some(([x, z]) => mine.some(([u, w]) => Math.hypot(u - x, w - z) < 3.6))); }; // no other tug is on its way there
  for (const t of tugs) {
    const a = t.busy === null ? null : need.find((e) => e.i === t.busy), kind = a?.ak === 1 ? 'heli' : 'jet';
    if (a?.tg) { // it holds it. What is left between the two when it takes hold goes away bit by bit
      const g = tugAt({ x: a.on.x, z: a.on.z, h: a.on.h, b: a.nw, g: a.ta }, kind); if (!t.on) { t.on = true; const d = Math.hypot(t.x - g.x, t.z - g.z), w = wrapAngle(t.h - g.h); t.gap = d < 3 ? [t.x - g.x, t.z - g.z, w] : [0, 0, 0]; } const k = Math.exp(-1.6 * dt); t.gap = t.gap.map((v) => v * k);
      t.x = g.x + t.gap[0]; t.z = g.z + t.gap[1]; t.h = wrapAngle(g.h + t.gap[2]); t.v = 0; t.bar = wrapAngle(Math.atan2(g.hook[0] - g.from[0], g.from[1] - g.hook[1]) - t.h); t.way = null; t.long = Math.hypot(g.hook[0] - g.from[0], g.hook[1] - g.from[1]); continue;
    }
    if (!t.parked) t.turned = undefined; t.bar *= 1 - Math.min(1, dt * 1.5); if (t.rest > 0 && !a) { t.rest -= dt; t.v = 0; continue; }
    if (!a && t.parked) { settles(t, dt); continue; } if (!t.low && t.still && t.ask > 0 && !t.shoo && t.gives === undefined) { t.ask -= dt; t.v = 0; continue; }
    // Somebody rolls by there, or stands there: it doesn't drive under a wing, and one that is under a wing already doesn't drive into the body
    const by = (list) => on.some((o) => (o.i !== t.busy || t.stage === 0) && Math.abs(o.on.y - (t.low ? 10.6 : DECK + 2)) < 4 && Math.hypot(o.on.x - t.x, o.on.z - t.z) < (o.v > 1 ? 34 : 22) && (o.ak === 1 ? ['heli'] : t.jams > 3 && !(o.v > 0.05) ? ['body'] : ['jet', 'body']).some((k) => !covers(k, o.on, t.x, t.z, 0.3) && list.some((d) => covers(k, o.on, ...d, o.v > 0.2 ? 1.8 : t.jams > 3 ? 0.4 : o.i === t.gives ? 0.7 : 1.1)))); // after a while without a way out it goes under the wing of one that stands
    const tugBy = (list, near) => !t.low && !(t.jams > 5) && tugs.some((e) => e !== t && !e.low && Math.hypot(e.x - t.x, e.z - t.z) < 14 && (Math.abs(e.v) > 0.3 && !e.on ? tugs.indexOf(t) > tugs.indexOf(e) && [[e.x, e.z], ...onward(e, [2, 4, 6])].some(([x, z]) => list.some((q) => Math.hypot(q[0] - x, q[1] - z) < 3)) : list.some((q, i) => { const d = Math.hypot(q[0] - e.x, q[1] - e.z), p = i ? list[i - 1] : [t.x, t.z]; return d < 5.5 && d < Math.hypot(t.x - e.x, t.z - e.z) && (d < near || meet([car({ x: q[0], z: q[1], h: Math.atan2(q[0] - p[0], p[1] - q[1]) })], [car(e)])); }))); // another tug: it lets that one go first, or finds a way round it when it stays there
    const way = onward(t, [1.5, 3, 4.5, 6]), back = [ahead(t, -2), ahead(t, -3.5), ahead(t, -5)];
    const tight = (k) => !t.low && [1.5, 3, 4.5].some((d) => { const h = t.h + (k * d) / TIGHT / 2, x = t.x + Math.sin(h) * d, z = t.z - Math.cos(h) * d; return solid().some(([n, p]) => covers(n, p, x, z, t.jams > 3 ? 0.4 : 1.1) && !covers(n, p, t.x, t.z, t.jams > 3 ? 0.4 : 1.1)); });
    if (Math.abs(t.v) > 2) t.jams = 0; if (t.low || t.still || t.on || (a && t.stage > 0) || !t.was || Math.hypot(t.x - t.was[0], t.z - t.was[1]) > 1.5) t.was = [t.x, t.z, 0]; else if ((t.was[2] += dt) > 8) { t.was[2] = 0; t.jams = Math.max(4, t.jams ?? 0); t.way = null; } // it only shuffles on the spot
    const wedged = t.jams > 3; // it has tried for a while: its driver squeezes past what only stands there
    const bumps = (d) => !t.low && solid().some(([k, p]) => { if (Math.abs(p.x - t.x) + Math.abs(p.z - t.z) > 24) return false; const [x, z] = ahead(t, d); return meet([car({ x, z, h: t.h }, -0.2)], room({ kind: k }, p, 0)) && Math.hypot(x - p.x, z - p.z) < Math.hypot(t.x - p.x, t.z - p.z); }); // squeezed or not, never right into what stands there
    const parked = (d) => !t.low && !wedged && solid().some(([k, p]) => covers(k, p, ...ahead(t, d), 0.9) && !covers(k, p, t.x, t.z, 0.9)), blind = !t.low && (parked(-3) || bumps(-0.7) || by(back) || tugBy(back, 2.4)), other = by([ahead(t, 2), ...way]) || parked(2.6) || bumps(0.7), meets = tugBy([ahead(t, 2.4), ...way], 2.5); // blind: something is right behind it
    if (meets && t.way && t.stage !== 1) { t.met = (t.met ?? 0) + dt; if (t.met > 1.5) { t.met = 0; t.way = null; } } else t.met = 0;
    if (t.shoo && !t.low) { // an aircraft can't get on because of it: out of its way, to where that one doesn't need the deck
      const [id, roll] = t.shoo; t.shoo = null; const works = t.stage > 0 && a; t.begged = works ? (t.begged ?? 0) + dt : 0; /* one at work stays at first, but not for good: what it waits for may be stuck on an elevator that is out */ if (t.gives === undefined && !(works && t.begged < 15)) { const w = aside([t.x, t.z], [...solid(), ...others(t), ['body', roll[0][1]]], roll); /* and not right through under its nose */ if (w) { t.gives = id; t.gone = 14; t.way = w; t.still = false; if (works) { t.stage = 0; t.ready = false; t.begged = 0; } } } }
    if (t.gives !== undefined) { t.gone -= dt; if (t.gone < 0 || !t.way || follows(t, dt, other || meets, blind, tight)) { t.gives = undefined; t.way = null; t.still = true; t.ask = 1; } continue; }
    const nook = !t.low && t.still && (a || !t.parked); // it stands where it is in nobody's way: it sets off when nobody needs its way, and then goes all the way
    if (nook && (t.ask = (t.ask ?? 0) - dt) > 0) { t.v = 0; continue; }
    if ((t.shut = (t.shut ?? 0) - dt) > 0) { stay(t, dt); continue; }
    // Face to face with somebody for a while: it backs away a little, or goes on a little when something is behind it, and looks for a way round
    if (!t.low && !t.still && (other || meets) && t.stage !== 1 && Math.abs(t.v) < 0.05) { if ((t.held = (t.held ?? 0) + dt) > 2.5) { t.held = 0; t.jams = (t.jams ?? 0) + 1; t.room = 1.5 + 0.8 * tugs.indexOf(t); t.onward = blind; } } else if (!(t.room > 0)) t.held = 0;
    if (t.room > 0) { const front = [ahead(t, 2.4), ahead(t, 4)], full = t.onward ? parked(2.6) || by(front) || tugBy(front, 2.5) : blind; t.room -= dt; t.way = null; if (full) { t.room = 0; stay(t, dt); } else rolls(t, dt, t.onward ? 1.6 : -1.6, 0); continue; }
    if (a) {
      const g = tugAt({ x: a.tw[0], z: a.tw[1], h: a.tw[2], b: a.tw[3], g: a.tw[4] }, kind), ahead_ = t.low ? BACK : [BACK, 4, 3, 2, 1].find((k) => floor()[at(g.x + Math.sin(g.h) * k, g.z - Math.cos(g.h) * k)] === 0) ?? 1, p = [g.x + Math.sin(g.h) * ahead_, g.z - Math.cos(g.h) * ahead_]; // less room at the edge of the deck
      if (!t.low && t.stage === 0 && !t.way && a.v > 0.3 && Math.hypot(a.on.x - a.tw[0], a.on.z - a.tw[1]) > 3 && Math.hypot(t.x - p[0], t.z - p[1]) < 45) { t.v = 0; continue; } // it is near enough to wait until that one is past
      if (t.stage === 0) { if (!t.way) { if (t.low) t.way = [p]; else { const all = [...solid(), ...rolling(t.busy), ...others(t), [a.fw ? 'folded' : kind, { x: a.tw[0], z: a.tw[1], h: a.tw[2] }]], end = swing(g, p, [t.x, t.z], all); t.way = route([t.x, t.z], end[0], all); if (!t.way) { if (nook) { t.ask = 0.5; t.v = 0; } else flees(t, dt); continue; } t.way.push(...end.slice(1)); } if (nook && !(clearOf(t) && open(t, t.way, taken(a.i)))) { t.way = null; t.ask = 0.5; t.v = 0; continue; } t.still = false; } if (follows(t, dt, other || meets, blind, tight) && Math.hypot(p[0] - t.x, p[1] - t.z) < 3.5) t.stage = 1; else if (t.v < 0.05 && t.way.length === 1 && Math.hypot(t.way[0][0] - t.x, t.way[0][1] - t.z) < 2.5) { t.way = null; t.shut = 0.5; } }
      else if (t.stage === 1) { const w = wrapAngle(g.h - t.h); if (Math.abs(w) < 0.3) t.stage = 2; else { t.went = (t.went ?? 0) + Math.abs(t.v) * dt; if (t.went > 2.4 || t.edge) { t.went = 0; t.dir = -(t.dir ?? -1); } const dir = (t.dir ??= -1); rolls(t, dt, dir * 1.4, (Math.sign(w) * dir) / TIGHT); } } // to and fro, as one turns a car in a narrow street
      else if (Math.hypot(a.on.x - a.tw[0], a.on.z - a.tw[1]) < 24 && Math.abs(wrapAngle(a.on.h - a.tw[2])) < 0.5 && Math.abs(a.on.y - (t.low ? 10.6 : DECK + 2)) < 0.5) t.ready = backs(t, g, dt); continue;
    }
    if (t.stays && tugs.idle < 25 && !on.some((o) => o.ak === 2 && o.on.y > DECK && wants(o, t))) { t.v = 0; continue; } t.stays = false;
    if (!t.low && !t.way && !t.parked) for (const e of tugs) if (e !== t && !e.low && !e.parked && e.busy === null && gap(t, e.home) + gap(e, t.home) < gap(t, t.home) + gap(e, e.home) - 1 && (t.jams > 0 || (gap(t, t.home) > 14 && gap(e, e.home) > 14))) { [t.home, e.home] = [e.home, t.home]; if (!e.still) e.way = null; } // two on their way home don't cross each other's way
    const [x, z] = t.home, d = Math.hypot(x - t.x, z - t.z); if (d < 0.6) { settles(t, dt); continue; }
    if (!t.way) { t.way = t.low ? [[x, z]] : route([t.x, t.z], entry(t)[0], [...solid(), ...rolling(null), ...others(t)]); if (!t.way) { if (nook) { t.ask = 0.5; t.v = 0; } else flees(t, dt); continue; } if (!t.low) t.way.push(...entry(t).slice(1), [x, z]); if (nook && !(clearOf(t) && open(t, t.way, taken(null, t)))) { t.way = null; t.ask = 0.5; t.v = 0; continue; } t.still = false; } if (follows(t, dt, other || meets, blind, tight)) { if (Math.hypot(x - t.x, z - t.z) < 1.5) t.parked = true; else { t.way = null; t.shut = 0.5; } }
  }
}
// Does one that is on its way drive through these places in a moment? `list`: as deckroom.js gives them
export const comesBy = (t, list) => !t.low && !t.on && !t.still && !!t.way && onward(t, [4, 8, 12, 16, 20, 24, 28, 32, 36]).some(([x, z]) => { const me = [car({ x, z, h: 0 }, 1)]; return list.some((o) => meet(me, o[3])); });
// Is there one at its nose, ready to take hold?
export const tugReady = (tugs, id) => tugs.some((t) => t.busy === id && (t.ready || t.on));
// What players are told: 0 for one that waits in its place, or the number of another's place in which it waits, less than 0 when it stands there the other way round; the aircraft that it holds; or where it is
const homeNo = (t, i) => { const k = YARD.indexOf(t.home); return t.turned ? -k - 1 : k < 0 || k === i ? 0 : k + 1; };
export const tugsSeen = (tugs) => (tugs?.some((t, i) => !t.parked || homeNo(t, i)) ? tugs.map((t, i) => (t.parked ? homeNo(t, i) : t.on ? [t.busy] : [Math.round(t.x * 100) / 100, Math.round(t.z * 100) / 100, Math.round(t.h * 1000) / 1000, Math.round(t.bar * 100) / 100])) : undefined);
// And where to draw it by that: [x, z, heading, how the bar stands]. While it holds an aircraft it is drawn by that one
export const tugShown = (e, home) => { if (Array.isArray(e) && e.length > 1) return e; const [x, z, h] = (typeof e === 'number' && YARD[Math.abs(e) - 1]) || home; return [x, z, e < 0 ? h + Math.PI : h, 0]; };
