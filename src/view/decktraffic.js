// The carts that drive over the flight deck of an aircraft carrier, only for looks: each player's own game moves them, and the rules know nothing of them. So it is they
// who give way. One at a time leaves its place, and only while no aircraft moves or comes in to land; when one begins to, it hurries to the nearest end of its road. That
// is always soon enough, because an aircraft takes six seconds to start its engines, and one on its way in is seen for longer. No drawing here (deckops.js does that)
import { SPOTS } from '../sim/carrierplan.js';
import { wrapAngle, clamp } from '../sim/constants.js';

const ROAD = 12.2, PACE = 5.5, HURRY = 10, NOSE = 12.4; // metres to starboard of the middle where the road runs; metres a second; and where it stands at the nose of a jet
// Where they wait: beside the island, and forward by the crane. [x, z, heading]
export const CARTS = [{ a: [15.3, 75, 0], b: [24, -27.8, Math.PI / 2] }, { a: [15.3, 97.2, 0], b: [29.3, -27.8, Math.PI / 2] }];
const BACK = -22; // forward of here an aircraft on its way to a catapult is in nobody's way, unless a cart wants to go forward too

export const newTraffic = () => ({ carts: CARTS.map((c) => ({ c, end: 'a', x: c.a[0], z: c.a[1], h: c.a[2], v: 0, way: null, wait: 0 })), next: 6 });
// The last bit of the way to an end. With time to spare it goes past its place beside the island, turns round and comes in facing forward
const into = (o, end, quick) => { const [x, z] = o.c[end]; return end === 'b' ? [[ROAD + 1.4, -24], [17.5, -27.8], [x, z]] : quick ? [[ROAD + 0.6, z - 10], [x - 0.5, z - 4], [x, z]] : [[ROAD - 1, z + 1], [ROAD - 4.5, z + 9], [ROAD - 1.5, z + 11.5], [x - 0.9, z + 6.5], [x, z]]; };
const out = (o) => (o.end === 'b' ? [[13, -26.5], [ROAD - 1, -17], [ROAD, -8]] : [[o.c.a[0] - 0.8, o.c.a[1] - 6], [ROAD, o.c.a[1] - 12]]);
const length = (o, way) => { let d = 0, x = o.x, z = o.z; for (const [a, b] of way) { d += Math.hypot(a - x, b - z); x = a; z = b; } return d; };

// movers: what moves on deck. landing: somebody comes in. sp: who stands on the spots. shut: the deck is no place to drive now
export function drive(T, { movers, landing, sp = '', shut = false }, dt, random = Math.random) {
  const jets = movers.filter((m) => m.ak === 2 && !m.ct), ahead = shut || landing || jets.length > 0, busy = shut || landing || jets.some((m) => m.z > BACK); T.next -= dt;
  for (const o of T.carts) {
    if (!o.way) {
      if (busy || T.next > 0 || (ahead && o.end === 'b') || T.carts.some((e) => e.way) || random() > dt * 0.5) continue;
      const arming = SPOTS.filter((s, i) => s.kind === 'jet' && s.z < 60 && s.z > -5 && /[0-8]/.test(sp[i] ?? '-')), s = arming[Math.floor(random() * arming.length)], to = ahead || (s && o.end === 'a' && random() < 0.4) ? 'a' : o.end === 'a' ? 'b' : 'a'; if (to === o.end && !s) continue;
      const k = o.end === 'a' ? 1 : -1; o.way = [...out(o), ...(s && (to === o.end || random() < 0.7) ? [[ROAD - 3, s.z + k * 6], [NOSE, s.z, 'stop'], [ROAD - 2, s.z + (to === 'b' ? 7 : -7)]] : []), ...into(o, to)]; // to the nose of a jet that is being armed
      o.end = to; o.flee = o.back = false; T.next = 8 + random() * 25;
    }
    if (o.flee ? false : busy || (ahead && o.end === 'b')) { o.flee = true; o.wait = 0; o.back = false; const go = (ahead && !busy ? ['a'] : ['a', 'b']).map((e) => { const w = o.way.length === 1 && e === o.end ? o.way : into(o, e, true); return { e, w, d: length(o, w) }; }).sort((p, q) => p.d - q.d)[0]; o.end = go.e; o.way = go.w; }
    if (o.wait > 0) { o.wait -= dt; o.v = 0; continue; }
    const [x, z, stop] = o.way[0], last = o.way.length === 1, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, -dz); if (o.v < 0.4 && !o.back && Math.abs(wrapAngle(to - o.h)) > 1.9) o.back = true; // out of its place it goes in reverse
    const turn = wrapAngle(to + (o.back ? Math.PI : 0) - o.h), top = (o.flee ? HURRY : PACE) * (o.back ? 0.5 : 1), want = Math.min(top * Math.max(0.25, Math.cos(clamp(turn, -1.4, 1.4))), last || stop ? 0.5 + d * 1.1 : 99);
    o.v += clamp(want - o.v, -9 * dt, (o.flee ? 5 : 2) * dt); o.h = wrapAngle(o.h + clamp(turn, -1, 1) * Math.min(1, dt * o.v * 1.1)); // it turns only as it rolls
    const go = o.back ? -o.v : o.v; o.x += Math.sin(o.h) * go * dt; o.z -= Math.cos(o.h) * go * dt;
    if (d < (last || stop ? 0.5 : 2.6) || (d < 4 && Math.abs(turn) > 1.5)) { o.way.shift(); if (o.back) { o.back = false; o.v = 0.3; } if (stop) o.wait = 9 + random() * 14; if (last) { o.way = null; o.v = 0; } }
  }
  for (const o of T.carts) if (!o.way) { const p = o.c[o.end], k = Math.min(1, dt * 2.5), l = wrapAngle(p[2] - o.h), t = o.end === 'a' && Math.abs(l) > 1.6 ? wrapAngle(l + Math.PI) : l; o.x += (p[0] - o.x) * k; o.z += (p[1] - o.z) * k; o.h = wrapAngle(o.h + t * k); } // the last half metre
}
