// The way somebody takes through the boat, and how long it is: for the repair teams of the rules on the host, and for whoever draws them, so that both are at the same place at the same moment.
//   way(from, to, { shut, level }) -> { points: [{ at: [x, floor, z], t: seconds, door }], seconds }, or null if there is none
// shut(id): a door that can't be opened. level(at): metres of water over the floor there: wading is slow, and nobody goes where it is over their chest
import next from '../boats/next.js';
import { openings } from '../boats/openings.js';
import { ZONES, zoneAt } from '../aboard/zones.js';
import { floorOf } from './rooms.js';

// Times for two people with their gear as the crew is seen to do it (crew/ways.js, measured with tools/boat/crewaudit.mjs): they wait for each other at doors and ladders, so a team is there when its first one is
export const PACE = { run: 1.65, ladder: 6, door: 6, wade: 0.5, deepest: 1.4, start: 1 };
const floorAt = (x, y, z) => { let best = null; for (const f of next.floors) if (f.y <= y + 0.25 && z >= f.from - 0.1 && z <= f.to + 0.1 && (!f.x || (Math.abs(x) >= f.x[0] - 0.4 && Math.abs(x) <= f.x[1] + 0.4)) && (best === null || f.y > best)) best = f.y; return best; };
const LINKS = openings(next).filter((o) => o.kind === 'door' || o.kind === 'way' || o.kind === 'deck').map((o) => { const [x, y, z] = o.at; if (o.kind !== 'deck') { const f = floorAt(x, y, z) ?? y; return { id: o.id, door: o.kind === 'door' ? o.id : null, a: o.a, b: o.b, pa: [x, f, z], pb: [x, f, z], cost: 0 }; } return { id: o.id, door: null, a: o.a, b: o.b, pa: [x, y, z], pb: [x, floorAt(x, y - 0.5, z) ?? floorOf(o.b), z], cost: PACE.ladder }; });
export const zoneOf = ([x, y, z]) => zoneAt(x, y + 0.6, z)?.id ?? null;
export const ZONE_IDS = ZONES.map((z) => z.id);
export function way(from, to, { shut = () => false, level = () => 0 } = {}) {
  const start = zoneOf(from), end = zoneOf(to); if (!start || !end) return null;
  const walk = (p, q) => { const d = Math.hypot(p[0] - q[0], p[2] - q[2]), w = Math.max(level(p), level(q)); return w > PACE.deepest ? Infinity : d / (PACE.run * (w > 0.4 ? PACE.wade : 1)) + (Math.abs(p[1] - q[1]) > 1 ? PACE.ladder : 0); };
  const best = new Map(), todo = [{ zone: start, at: from, t: PACE.start, by: null, points: [{ at: from, t: 0, door: null }, { at: from, t: PACE.start, door: null }] }]; let done = null;
  while (todo.length) {
    let i = 0; for (let j = 1; j < todo.length; j++) if (todo[j].t < todo[i].t) i = j; const n = todo.splice(i, 1)[0]; if (done && n.t >= done.seconds) break;
    if (n.zone === end) { const t = n.t + walk(n.at, to); if (t < (done?.seconds ?? Infinity)) done = { points: [...n.points, { at: to, t, door: null }], seconds: t }; }
    for (const l of LINKS) { if (l.id === n.by) continue; const on = l.a === n.zone ? 1 : l.b === n.zone ? -1 : 0; if (!on || (l.door && shut(l.door))) continue; const p = on > 0 ? l.pa : l.pb, q = on > 0 ? l.pb : l.pa, t = n.t + walk(n.at, p), u = t + (l.door ? PACE.door : l.cost), key = l.id + on; if (!(u < (best.get(key) ?? Infinity)) || level(q) > PACE.deepest) continue; best.set(key, u); todo.push({ zone: on > 0 ? l.b : l.a, at: q, t: u, by: l.id, points: [...n.points, { at: p, t, door: null }, { at: q, t: u, door: l.door }] }); }
  } return done;
}
// Where on it somebody is after this many seconds, and the door they are working at
export function along(w, t) { const p = w.points; for (let i = 1; i < p.length; i++) if (t < p[i].t) { const k = (t - p[i - 1].t) / (p[i].t - p[i - 1].t || 1); return { at: p[i - 1].at.map((v, j) => v + (p[i].at[j] - v) * k), door: p[i].door, done: false }; } return { at: [...p.at(-1).at], door: null, done: true }; }
