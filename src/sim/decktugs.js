// The tugs of an aircraft carrier: small cars that find their way over the deck round all that stands there, back up to the nose of an aircraft, and hold it by a towbar. How they stand while
// they pull or push follows from the way of the aircraft (deckway.js); the way there and back is worked out here. An aircraft waits for its tug (flightdeck.js)
import { DECK, ISLAND, SPOTS, PARKED, onDeck } from './carrierplan.js';
import { tugAt, TUG } from './deckway.js';
import { clamp, wrapAngle } from './constants.js';

export const YARD = [[13.9, 82, 0], [13.9, 87.5, 0], [13.9, 93, 0]], CELLAR = [[13.6, 28, Math.PI], [13.6, 18, 0]]; // where they wait: along the wall of the island, and in the hangar
const FAST = 5.5, REAR = 1.7, GAIN = 1.6, BRAKE = 2.2, TIGHT = 3.4, BACK = 5; // metres a second forwards and in reverse; metres a second squared; its smallest turning circle, half; and how far ahead of an aircraft it stops before it backs up to it
export const newTugs = () => [...YARD.map((home) => ({ home, low: false })), ...CELLAR.map((home) => ({ home, low: true }))].map((t) => ({ ...t, x: t.home[0], z: t.home[1], h: t.home[2], v: 0, bar: 0, busy: null, on: false, way: null, rest: 0, parked: true }));

// ---- the way there ------------------------------------------------------------------------------
const CELL = 2, X0 = -40, Z0 = -90, W = 38, H = 128, at = (x, z) => Math.floor((x - X0) / CELL) + W * Math.floor((z - Z0) / CELL), mid = (i) => [X0 + ((i % W) + 0.5) * CELL, Z0 + (Math.floor(i / W) + 0.5) * CELL];
let bare = null; // what never changes: the deck without a rim of two metres, and without the island
const floor = () => (bare ??= Uint8Array.from({ length: W * H }, (_, i) => { const [x, z] = mid(i); return [[-2, 0], [2, 0], [0, -2], [0, 2], [0, 0]].every(([a, b]) => onDeck(x + a, z + b)) && !(x > ISLAND.x[0] - 0.2 && x < ISLAND.x[1] + 1.2 && z > ISLAND.z[0] - 4 && z < ISLAND.z[1] + 1.2) ? 0 : 1; }));
const SHAPE = { jet: [[0, 1.7, 9.6], [2.5, 6.9, 3], [7.4, 4.4, 1.6]], folded: [[0, 1.7, 9.6], [2.5, 4.5, 3], [7.4, 4.4, 1.6]], heli: [[3, 1.5, 8.6]] }; // [behind its middle, half across, half along]
const covers = (kind, p, x, z, more) => { const s = Math.sin(p.h), c = Math.cos(p.h), dx = x - p.x, dz = z - p.z, side = dx * c + dz * s, aft = -dx * s + dz * c; return SHAPE[kind].some(([b, w, l]) => Math.abs(side) < w + more && Math.abs(aft - b) < l + more); };
// A heap: the one with the least first
function put(l, v) { let i = l.push(v) - 1; while (i > 0) { const p = (i - 1) >> 1; if (l[p][0] <= v[0]) break; l[i] = l[p]; i = p; } l[i] = v; }
function least(l) { const top = l[0], v = l.pop(); if (!l.length) return top; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= l.length) break; if (k + 1 < l.length && l[k + 1][0] < l[k][0]) k++; if (l[k][0] >= v[0]) break; l[i] = l[k]; i = k; } l[i] = v; return top; }
// `solid`: [kind, place] of all that stands in the way. Gives corners from `a` to `b`, or null when there is no way round
export function route(a, b, solid) {
  const f = floor(), shut = (i) => { if (f[i]) return true; const [x, z] = mid(i); return solid.some(([k, p]) => covers(k, p, x, z, 2.2)); }, seen = new Map(), from = at(...a), to = at(...b), cost = new Map([[from, 0]]), came = new Map(), done = new Set(), open = [[0, from]];
  const free = (i) => { let v = seen.get(i); if (v === undefined) seen.set(i, (v = !shut(i))); return v; }, [tx, tz] = mid(to), boxed = !free(from); // it stands in the room of something, and has to get out of it first
  while (open.length) {
    const i = least(open)[1]; if (i === to) break; if (done.has(i)) continue; done.add(i); const [x, z] = mid(i), col = i % W;
    for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) { if ((!r && !q) || col + q < 0 || col + q >= W) continue; const n = i + q + r * W; if (n < 0 || n >= W * H) continue; const near = ((boxed && Math.abs(x - a[0]) + Math.abs(z - a[1]) < 6) || Math.abs(x - tx) + Math.abs(z - tz) < 4) && !f[n]; if (!near && (!free(n) || (q && r && (!free(i + q) || !free(i + r * W))))) continue;
      const c = cost.get(i) + Math.hypot(q, r) * CELL + (near && !free(n) ? 30 : 0); if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); came.set(n, i); const [u, w] = mid(n); put(open, [c + Math.hypot(u - tx, w - tz), n]); } }
  }
  if (!came.has(to) && from !== to) return null; const cells = [b]; for (let i = came.get(to); i !== undefined && i !== from; i = came.get(i)) cells.unshift(mid(i));
  const clear = ([x, z], [u, w]) => { const d = Math.hypot(u - x, w - z), n = Math.ceil(d / 1.2); for (let k = 1; k < n; k++) if (!free(at(x + ((u - x) * k) / n, z + ((w - z) * k) / n))) return false; return true; }, out = []; let p = a;
  for (let i = 0; i < cells.length; ) { let j = cells.length - 1; while (j > i && !clear(p, cells[j])) j--; out.push((p = cells[j])); i = j + 1; } return out;
}

// Out of the way of those that roll: the nearest place that none of them needs. Null when it stands well where it is
export function aside([x, z], solid, roll) {
  const f = floor(), hit = (u, w) => roll.some(([k, p]) => covers(k, p, u, w, 2.6)); if (!hit(x, z)) return null; const near = []; for (let i = 0; i < W * H; i++) { const [u, w] = mid(i), d = Math.hypot(u - x, w - z); if (d < 34 && !f[i]) near.push([d, u, w]); }
  let tries = 0; for (const [, u, w] of near.sort((a, b) => a[0] - b[0])) { if (hit(u, w) || solid.some(([k, p]) => covers(k, p, u, w, 2.2))) continue; const way = route([x, z], [u, w], solid); if (way) return way; if (++tries > 3) break; } return null;
}

// ---- driving ----------------------------------------------------------------------------------------
const ahead = (t, d) => [t.x + Math.sin(t.h) * d, t.z - Math.cos(t.h) * d];
function rolls(t, dt, want, curve) { t.v += clamp(want - t.v, -BRAKE * dt, GAIN * dt); const d = t.v * dt, B = TUG.axle, x = t.x - Math.sin(t.h) * B, z = t.z + Math.cos(t.h) * B; t.h = wrapAngle(t.h + clamp(curve, -1 / TIGHT, 1 / TIGHT) * d); t.x = x + Math.sin(t.h) * (d + B); t.z = z - Math.cos(t.h) * (d + B); } // its rear axle goes where it points
const stay = (t, dt) => rolls(t, dt, 0, 0); // no way through just now
// Along its corners, steering for a point a little ahead of it. True when it has come to the last one
function follows(t, dt, stop, behind = false) {
  while (t.way.length > 1 && Math.hypot(t.way[0][0] - t.x, t.way[0][1] - t.z) < 2.2) t.way.shift(); const [x, z] = t.way[0], dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz), last = t.way.length === 1, off = wrapAngle(Math.atan2(dx, -dz) - t.h);
  if (last && (d < 0.35 || (d < 2.5 && Math.abs(off) > 1.4))) { rolls(t, dt, 0, 0); return t.v < 0.05; }
  if (Math.abs(off) > (t.rev ? 1.1 : 2) && d > 1 && !behind) { t.rev = true; rolls(t, dt, stop ? 0 : -1.6, -Math.sign(off) / TIGHT); return false; } t.rev = false; // it lies behind: back, with the wheel turned, until it can drive there
  const curve = (2 * Math.sin(clamp(off, -1.57, 1.57))) / Math.max(d < 7 ? d : 7, 2.4), left = last ? d : d + 6; rolls(t, dt, stop ? 0 : Math.min(FAST * (Math.abs(off) > 0.5 ? 0.4 : 1), Math.sqrt(2 * 1.1 * Math.max(0.03, left - 0.2))), curve); return false;
}
// In reverse until it stands at `g` ({x, z, h}): its rear end leads, and it comes into line on the way
function backs(t, g, dt) {
  const s = Math.sin(g.h), c = Math.cos(g.h), dx = t.x - g.x, dz = t.z - g.z, along = dx * s - dz * c, side = dx * c + dz * s, off = wrapAngle(t.h - g.h); if (along < 0.06) { t.v = 0; return true; }
  rolls(t, dt, -Math.min(REAR, 0.12 + along * 0.8), clamp(1.1 * off - 0.55 * side, -1 / TIGHT, 1 / TIGHT)); return false;
}
// on: those that move on board (next: the places where they will be in a moment). sp and pk: who stands on the spots, and those that never fly, as the snapshot has them
export function tugsStep(tugs, on, { sp = '', pk = '' }, dt) {
  dt = Math.min(dt, 0.1); const need = on.filter((a) => a.tg || a.tw), low = (a) => (a.tg ? a.on.y < DECK - 0.5 : !!a.tw[5]);
  for (const t of tugs) if (t.busy !== null && !need.some((a) => a.i === t.busy && low(a) === t.low)) { t.stays = t.on && !t.low; t.busy = null; t.on = false; t.way = null; t.rest = 0.8; t.v = 0; } // it stays where it is, at the nose of the one it has brought there, until it is wanted, or that one wants to leave
  const wants = (o, t) => (Math.hypot(o.on.x - t.x, o.on.z - t.z) < 16 && (o.th > 0 || o.tw)) || (o.i !== t.busy && o.to && Math.hypot(o.to[0] - t.x, o.to[1] - t.z) < 15); // it stands before the nose of one that leaves, or where one comes to stand
  const quiet = !need.length && !on.some((a) => a.ak === 2 && a.on.y > DECK && !a.ct); tugs.idle = quiet ? (tugs.idle ?? 0) + dt : 0;
  const solid = () => [...SPOTS.flatMap((s, i) => (/[\dx]/.test(sp[i] ?? '-') ? [[s.kind === 'jet' ? 'folded' : 'heli', s]] : [])), ...PARKED.flatMap((p, i) => ((pk[i] ?? '-') !== '-' ? [[p.kind === 'jet' ? 'folded' : 'heli', p]] : []))];
  // Those that roll, with the room they need next. Whoever drives near one looks for a new way every second
  const moving = on.filter((o) => o.ak === 2 && o.on.y > DECK && (o.v > 0.15 || o.ct || o.th > 0)), rolling = (own) => moving.flatMap((o) => [o.on, ...(o.next ?? [])].map((p) => ['jet', p]));
  /* no way through to where it should be: out of the way of those that roll, and back towards its own place */ const flees = (t, dt) => { const roll = rolling(t.busy), w = aside([t.x, t.z], solid(), roll) ?? (Math.hypot(t.home[0] - t.x, t.home[1] - t.z) > 6 ? route([t.x, t.z], [9, t.home[1] + 9], [...solid(), ...roll]) : null); if (w) { t.way = w; t.look = 1; follows(t, dt, false, true); } else { t.shut = 1; stay(t, dt); } };
  for (const t of tugs) if (!t.low && t.way && !(t.stage > 0 && t.busy !== null) && (t.look = (t.look ?? 0) - dt) < 0 && moving.some((o) => Math.hypot(o.on.x - t.x, o.on.z - t.z) < 55)) { t.look = 1; t.way = null; }
  for (const a of need) if (!tugs.some((t) => t.busy === a.i)) { const g = a.tg ? a.on : { x: a.tw[0], z: a.tw[1] }, t = tugs.filter((e) => e.busy === null && e.low === low(a)).sort((p, r) => Math.hypot(p.x - g.x, p.z - g.z) - Math.hypot(r.x - g.x, r.z - g.z))[0]; if (!t) continue; Object.assign(t, { busy: a.i, on: false, way: null, stage: 0, ready: false, parked: false, went: 0, dir: -1, stays: false }); }
  for (const t of tugs) {
    const a = t.busy === null ? null : need.find((e) => e.i === t.busy), kind = a?.ak === 1 ? 'heli' : 'jet';
    if (a?.tg) { // it holds it. What is left between the two when it takes hold goes away bit by bit
      const g = tugAt({ x: a.on.x, z: a.on.z, h: a.on.h, b: a.nw, g: a.ta }, kind); if (!t.on) { t.on = true; const d = Math.hypot(t.x - g.x, t.z - g.z), w = wrapAngle(t.h - g.h); t.gap = d < 3 ? [t.x - g.x, t.z - g.z, w] : [0, 0, 0]; } const k = Math.exp(-1.6 * dt); t.gap = t.gap.map((v) => v * k);
      t.x = g.x + t.gap[0]; t.z = g.z + t.gap[1]; t.h = wrapAngle(g.h + t.gap[2]); t.v = 0; t.bar = wrapAngle(Math.atan2(g.hook[0] - g.from[0], g.from[1] - g.hook[1]) - t.h); t.way = null; t.long = Math.hypot(g.hook[0] - g.from[0], g.hook[1] - g.from[1]); continue;
    }
    t.bar *= 1 - Math.min(1, dt * 1.5); if (t.rest > 0 && !a) { t.rest -= dt; t.v = 0; continue; }
    const other = on.some((o) => o.i !== t.busy && o.ak === 2 && Math.abs(o.on.y - (t.low ? 10.6 : DECK + 2)) < 4 && (t.rev ? [-2, -3.5] : [2, 4, 6]).some((d) => covers('jet', o.on, ...ahead(t, d), o.v > 0.2 ? 1.8 : 1.1)) && !covers('jet', o.on, t.x, t.z, 1)); // somebody rolls by in front of it
    const nook = !t.low && t.x > 14.5 && t.x < 18 && Math.abs(t.v) < 0.05 && (a || !t.parked) && t.stage !== 1; // still at the nose of the last one, out of the way of those that roll by: it lets them pass first
    if (nook && on.some((o) => o.i !== t.busy && o.ak === 2 && !o.ct && o.on.y > DECK && o.on.x < 14 && Math.abs(o.on.z - t.z) < 34 && (o.v > 0.1 || o.th > 0)) && !on.some((o) => o.ak === 2 && wants(o, t)) && (t.lets = (t.lets ?? 0) + dt) < 40) { t.v = 0; t.way = null; continue; } if (!nook) t.lets = 0;
    if ((t.shut = (t.shut ?? 0) - dt) > 0) { stay(t, dt); continue; }
    const blind = !t.low && solid().some(([k, p]) => covers(k, p, ...ahead(t, -3), 0.9)); // something stands right behind it
    if (a) {
      const g = tugAt({ x: a.tw[0], z: a.tw[1], h: a.tw[2], b: a.tw[3], g: a.tw[4] }, kind), p = [g.x + Math.sin(g.h) * BACK, g.z - Math.cos(g.h) * BACK];
      if (!t.low && t.stage === 0 && !t.way && a.v > 0.3 && Math.hypot(a.on.x - a.tw[0], a.on.z - a.tw[1]) > 3 && Math.hypot(t.x - p[0], t.z - p[1]) < 45) { t.v = 0; continue; } // it is near enough to wait until that one is past
      if (t.stage === 0) { if (!t.way) { t.way = t.low ? [p] : route([t.x, t.z], p, [...solid(), ...rolling(t.busy), [a.fw ? 'folded' : kind, { x: a.tw[0], z: a.tw[1], h: a.tw[2] }]]); if (!t.way) { flees(t, dt); continue; } if (!t.low) t.way.splice(-1, 0, [p[0] - Math.sin(g.h) * 1.5, p[1] + Math.cos(g.h) * 1.5]); } if (follows(t, dt, other, blind) && Math.hypot(p[0] - t.x, p[1] - t.z) < 3.5) t.stage = 1; else if (t.v < 0.05 && t.way.length === 1 && Math.hypot(t.way[0][0] - t.x, t.way[0][1] - t.z) < 2.5) { t.way = null; t.shut = 0.5; } }
      else if (t.stage === 1) { const w = wrapAngle(g.h - t.h); if (Math.abs(w) < 0.3) t.stage = 2; else { t.went = (t.went ?? 0) + Math.abs(t.v) * dt; if (t.went > 2.4) { t.went = 0; t.dir = -(t.dir ?? -1); } const dir = (t.dir ??= -1); rolls(t, dt, dir * 1.4, (Math.sign(w) * dir) / TIGHT); } } // to and fro, as one turns a car in a narrow street
      else if (Math.hypot(a.on.x - a.tw[0], a.on.z - a.tw[1]) < 24 && Math.abs(wrapAngle(a.on.h - a.tw[2])) < 0.5 && Math.abs(a.on.y - (t.low ? 10.6 : DECK + 2)) < 0.5) t.ready = backs(t, g, dt); continue;
    }
    if (t.stays && tugs.idle < 25 && !on.some((o) => o.ak === 2 && o.on.y > DECK && wants(o, t))) { t.v = 0; continue; } t.stays = false;
    const [x, z, h] = t.home, d = Math.hypot(x - t.x, z - t.z); if (d < 0.6 || t.parked) { t.parked = true; t.v = 0; const k = Math.min(1, dt); t.x += (x - t.x) * k; t.z += (z - t.z) * k; t.h = wrapAngle(t.h + clamp(wrapAngle(h - t.h), -0.8 * dt, 0.8 * dt)); t.way = null; continue; }
    if (!t.way) { t.way = t.low ? [[x, z]] : route([t.x, t.z], [9, z + 9], [...solid(), ...rolling(null)]); if (!t.way) { flees(t, dt); continue; } if (!t.low) t.way.push([x - 0.4, z + 1.5], [x, z]); } if (follows(t, dt, other, blind)) { if (Math.hypot(x - t.x, z - t.z) < 1.5) t.parked = true; else { t.way = null; t.shut = 0.5; } }
  }
}
// Is there one at its nose, ready to take hold?
export const tugReady = (tugs, id) => tugs.some((t) => t.busy === id && (t.ready || t.on));
// What players are told: nothing for one that waits in its place, the number of the aircraft that it holds, or where it is
export const tugsSeen = (tugs) => (tugs?.some((t) => !t.parked) ? tugs.map((t) => (t.parked ? 0 : t.on ? [t.busy] : [Math.round(t.x * 100) / 100, Math.round(t.z * 100) / 100, Math.round(t.h * 1000) / 1000, Math.round(t.bar * 100) / 100])) : undefined);
