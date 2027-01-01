// The carts that drive over the flight deck of an aircraft carrier, only for looks: each player's own game moves them, and the rules know nothing of them. So it is they
// who give way. One at a time leaves its place, and only while no aircraft moves or comes in to land; when one begins to, it hurries to the nearest end of its road. That
// is always soon enough, because an aircraft takes six seconds to start its engines, and one on its way in is seen for longer. No drawing here (deckops.js does that)
import { SPOTS } from '../sim/carrierplan.js';
import { wrapAngle, clamp } from '../sim/constants.js';

const ROAD = 11.7, PACE = 5.5, HURRY = 10, NOSE = 12; // metres to starboard of the middle where the road runs; metres a second; and where it stands at the nose of a jet
// Where they wait: beside the island, and forward by the crane. [x, z, heading]
// Only places that no tug waits in (YARD in decktugs.js). One with `tow: true` pulls a trailer with bombs and can't have a place at the front, where there is no room to turn with something behind
export const CARTS = [{ a: [15.2, 98.8, 0], b: [24, -27.8, Math.PI / 2] }];
export const HITCH = 2.5, BAR = 2.35; // metres from the middle of the cart back to its hook, and from there to the middle of what it tows
const BACK = -22; // forward of here an aircraft on its way to a catapult is in nobody's way, unless a cart wants to go forward too

export const newTraffic = () => ({ carts: CARTS.map((c) => ({ c, end: 'a', x: c.a[0], z: c.a[1], h: c.a[2], v: 0, way: null, wait: 0, ...(c.tow && { tow: { x: c.a[0] - Math.sin(c.a[2]) * (HITCH + BAR), z: c.a[1] + Math.cos(c.a[2]) * (HITCH + BAR), h: c.a[2] } }) })), next: 6 });
// The last bit of the way to an end. With time to spare it goes past its place beside the island, turns round and comes in facing forward
const into = (o, end, quick) => { const [x, z] = o.c[end]; return end === 'b' ? [[ROAD + 1.4, -24], [17.5, -27.8], [x, z]] : quick || o.tow ? o.tow ? [[ROAD + 0.9, z - 15], [x - 0.6, z - 9], [x, z]] : [[ROAD - 0.4, z - 11], [ROAD, z - 6], [x, z]] : [[ROAD - 1, z + 1], [ROAD - 4.5, z + 9], [ROAD - 1.5, z + 11.5], [x - 0.9, z + 6.5], [x, z]]; };
const out = (o) => {
  if (o.end === 'b') return [[13, -26.5], [ROAD - 1, -17], [ROAD, -8]];
  const z = o.c.a[1], w = o.tow ? [[ROAD + 1.5, z - 8], [ROAD, z - 15]] : [[ROAD + 0.2, z - 4.5], [ROAD - 0.4, z - 12]]; if (Math.abs(wrapAngle(o.h)) > 1.6) w.push([ROAD - 6, w[1][1] - 6]); return w; // backed out, it turns round on the open side
};
const length = (o, way) => { let d = 0, x = o.x, z = o.z; for (const [a, b] of way) { d += Math.hypot(a - x, b - z); x = a; z = b; } return d; };

// movers: what moves on deck. landing: somebody comes in. sp: who stands on the spots. shut: the deck is no place to drive now
export function drive(T, { movers, landing, sp = '', shut = false }, dt, random = Math.random) {
  const jets = movers.filter((m) => m.ak === 2 && !m.ct), ahead = shut || landing || jets.length > 0, busy = shut || landing || jets.some((m) => m.z > BACK); T.next -= dt;
  for (const o of T.carts) {
    if (!o.way) {
      if (busy || T.next > 0 || (ahead && o.end === 'b') || T.carts.some((e) => e.way) || random() > dt * 0.5) continue;
      const arming = SPOTS.filter((s, i) => s.kind === 'jet' && s.z < 60 && s.z > -5 && /[0-8]/.test(sp[i] ?? '-')), s = arming[Math.floor(random() * arming.length)], to = ahead || !o.c.b || (s && o.end === 'a' && random() < 0.4) ? 'a' : o.end === 'a' ? 'b' : 'a'; if (to === o.end && !s) continue;
      const k = o.end === 'a' ? 1 : -1; o.way = [...out(o), ...(s && (to === o.end || random() < 0.7) ? [[ROAD - 3, s.z + k * 6], [NOSE, s.z, 'stop'], [ROAD - 2, s.z + (to === 'b' ? 7 : -7)]] : []), ...into(o, to)]; // to the nose of a jet that is being armed
      o.end = to; o.flee = o.back = false; o.first = 2; T.next = 8 + random() * 25;
    }
    if (o.flee ? false : busy || (ahead && o.end === 'b')) { o.flee = true; o.wait = 0; o.back = false; const go = ((ahead && !busy) || !o.c.b ? ['a'] : ['a', 'b']).map((e) => { const w = o.way.length === 1 && e === o.end ? o.way : into(o, e, true); return { e, w, d: length(o, w) }; }).sort((p, q) => p.d - q.d)[0]; o.end = go.e; o.way = go.w; }
    if (o.wait > 0) { o.wait -= dt; o.v = 0; continue; }
    const [x, z, stop] = o.way[0], last = o.way.length === 1, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, -dz); if (o.first > 0 && o.v < 0.4 && !o.back && Math.abs(wrapAngle(to - o.h)) > 1.9) o.back = true; // out of its place it goes in reverse, until there is room to turn round
    const turn = wrapAngle(to + (o.back ? Math.PI : 0) - o.h), top = (o.flee ? HURRY : PACE) * (o.back ? 0.5 : 1), want = Math.min(top * Math.max(0.25, Math.cos(clamp(turn, -1.4, 1.4))), last || stop ? 0.5 + d * 1.1 : 99);
    o.v += clamp(want - o.v, -9 * dt, (o.flee ? 5 : 2) * dt); o.h = wrapAngle(o.h + clamp(turn, -1, 1) * Math.min(1, dt * o.v * 1.1)); // it turns only as it rolls
    const go = o.back ? -o.v : o.v; o.x += Math.sin(o.h) * go * dt; o.z -= Math.cos(o.h) * go * dt;
    if (d < (last || stop ? 0.5 : 2.6) || (d < 4 && Math.abs(turn) > 1.5)) { o.way.shift(); o.first--; if (o.back) { o.back = false; o.v = 0.3; } if (stop) o.wait = 9 + random() * 14; if (last) { o.way = null; o.v = 0; } }
  }
  for (const o of T.carts) if (!o.way) { const p = o.c[o.end], k = Math.min(1, dt * 2.5), l = wrapAngle(p[2] - o.h), t = o.end === 'a' && Math.abs(l) > 1.6 ? wrapAngle(l + Math.PI) : l; o.x += (p[0] - o.x) * k; o.z += (p[1] - o.z) * k; o.h = wrapAngle(o.h + t * k); } // the last half metre
  for (const o of T.carts) if (o.tow) { // what is towed follows the hook; pushed back, it is steered so that it stays in line
    const t = o.tow, x = o.x - Math.sin(o.h) * HITCH, z = o.z + Math.cos(o.h) * HITCH, h = o.back ? t.h + wrapAngle(o.h - t.h) * Math.min(1, dt * o.v * 0.5) : Math.atan2(x - t.x, t.z - z); t.h = wrapAngle(o.h + clamp(wrapAngle(h - o.h), -1.2, 1.2) * (o.way ? 1 : 1 - Math.min(1, dt * 1.5))); t.x = x - Math.sin(t.h) * BAR; t.z = z + Math.cos(t.h) * BAR;
  }
}
