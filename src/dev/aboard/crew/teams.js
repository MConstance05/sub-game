// The repair teams on foot. The rules of the host say where a team is and what it does (me.dm, read only through damage/read.js); here two people belong to each team, and this file says where
// each of them goes and how they work there: gear from the locker, to the place, work at the height where the damage is, back. And who else has to leave a room because of water.
import next from '../../boats/next.js';
import { teamsOf, jobsOf, holesOf, shareOf, openState, isOpen, behind, levelOf, upOf, partOf } from '../../damage/read.js';
import { openings } from '../../boats/openings.js';
import { vessel } from '../../damage/rooms.js';
import { closesAt } from '../../damage/carry.js';
export const HOMES = ['lockers.lobby', 'repair.aft'], DEEP = 1.25, WET = 0.45; // metres of water: over the chest, and where even those at a station get up and leave
const DRIPS = 0.02; // metres of water over the sill of a shut door: with more the crew does not open it (damage/doors.js)
const SMOKES = 90, CALMS = 25; // seconds
export const LEAVES = 0.03; // the share of a compartment under water from which whoever has no work there goes
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), parts = new Map(next.parts.map((p) => [p.id, p])), doors = new Map(next.doors.map((d) => [d.id, d]));
// The point of a piece that somebody at `from` works at: the nearest of its box, at a height hands reach if it has one there
function touches(id, [x, y, z], up = 1.05) { const p = parts.get(id), d = doors.get(id) ?? doors.get(id?.replace?.(/^door\./, '')); if (d) return [d.at[0], d.at[1] + 1.05, d.at[2]]; if (p?.box) { const [a, b, c, w, h, l] = p.box; return [clamp(x, a - w / 2, a + w / 2), clamp(y + up, b - h / 2, b + h / 2), clamp(z, c - l / 2, c + l / 2)]; } const q = p?.ball?.[0]; return q ? [...q] : null; }
// Before a door or at a ladder nobody waits: others have to get past there
export const inTheWay = (x, y, z) => next.doors.some((d) => Math.abs(d.at[1] - y) < 0.5 && Math.abs(d.at[2] - z) < 1.5 && Math.abs(d.at[0] - x) < 1.0) || next.ladders.some((l) => Math.hypot(l.at[0] - x, l.at[1] - z) < 1.0);
const yaw = (from, to) => Math.atan2(to[0] - from[0], -(to[2] - from[2]));
// Two places to stand at a spot, the second beside the first. clear: whether somebody can work there now (nobody lies there)
export function createTeams(ways, clear = () => true) {
  const dread = new Map(), torn = new Map(), known = new Map(), stand = (key, at, on, both = false /* they lift together, so the second stands as close to it as the first */) => { let o = known.get(key); if (!o) { if (known.size > 200) known.clear(); const here = next.rooms.find((q) => at[2] >= q.from && at[2] < q.to); /* not behind the bulkhead */ o = ways.places(...at, 12, 0.62).filter(([, z]) => !here || (z >= here.from && z < here.to)).slice(0, 8).map(([x, z]) => ({ x, y: at[1], z, h: on ? yaw([x, 0, z], on) : 0, on })); if (!o.length) return null; if (both) o.sort((a, b) => Math.hypot(a.x - on[0], a.z - on[2]) - Math.hypot(b.x - on[0], b.z - on[2])); known.set(key, o); } const free = o.filter((q) => clear(q.x, q.y, q.z)); return [free[0] ?? o[0], free[1] ?? o[1] ?? o[0]]; };
  // Two jobs out of three are done on the knees, if the piece has anything at that height
  const low = (job) => { const on = touches(job.target, job.at, 0.68), y = on ? on[1] - floor(job.at[1]) : 9; return job.n % 3 && y > 0.5 && y < 0.84 ? on : touches(job.target, job.at); };
  const floor = (y) => ways.decks.find((d) => d <= y + 0.05) ?? ways.decks.at(-1);
  const locker = (id) => { const p = parts.get(id); if (!p) return null; const [x, y, z, w, , l] = p.box, f = floor(y), on = [x, f + 1.2, z]; for (const [a, b] of l > w ? [[-Math.sign(x), 0], [Math.sign(x), 0]] : [[0, 1], [0, -1]]) { if (next.rooms.find((q) => z >= q.from && z < q.to) !== next.rooms.find((q) => z + b * (l / 2 + 0.36) >= q.from && z + b * (l / 2 + 0.36) < q.to)) continue; /* its other side is behind the bulkhead */ const o = stand(`${id}.${a}.${b}`, [x + a * (w / 2 + 0.36), f, z + b * (l / 2 + 0.36)], null); if (o) { for (const q of o) { q.on = [clamp(q.x, x - w / 2, x + w / 2), f + 1.2, clamp(q.z, z - l / 2, z + l / 2)]; q.h = yaw([q.x, 0, q.z], q.on); } void on; return o; } } return null; };
  return { locker,
    // step, for a hole: 0 the plate is still in their hands, 1 it goes over the hole (flood.js shows it from half on), 2 it is there and is made fast
    // What each team asks of its people now: Map of number -> { stage, step, places: [two], job }, and null for a team that is lost. Undefined while nothing is hurt
    read(me) {
      if (!me?.dm?.t) return null; const out = new Map(HOMES.map((_, n) => [n, null])), jobs = new Map(jobsOf(me).map((j) => [j.n, j])), holes = new Map(holesOf(me).map((h) => [h.n, h]));
      for (const t of teamsOf(me)) { const job = jobs.get(t.job) ?? null, stage = t.stage ?? (job ? (Math.hypot(...job.at.map((v, i) => v - t.at[i])) < 1 ? 'at work' : 'on the way') : 'ready'); let places = null; if (stage === 'fetching') places = locker(t.locker ?? HOMES[t.n]); else if (job) { const on = (job.kind === 'plug' ? holes.get(job.target)?.at : low(job)) ?? [job.at[0], job.at[1] + 1, job.at[2] - 1]; places = stand(`${job.kind}.${job.target}.${job.at}`, [job.at[0], floor(job.at[1]), job.at[2]], on, job.kind === 'plug'); } const hole = job?.kind === 'plug' ? holes.get(job.target) : null; out.set(t.n, { stage, job, places, step: !hole || hole.left < (closesAt(hole) > 0.5 ? 0.01 : 0.2) ? 2 : hole.left < closesAt(hole) ? 1 : 0 }); }
      return out;
    },
    // The water in the whole compartment somebody is in, 0 to 1
    share: (me, z) => { const r = next.rooms.find((q) => z >= q.from && z < q.to); return r ? shareOf(me, r.id) : 0; },
    // The compartments where nobody can sleep on: a hole that is still open, water, a machine torn apart not long ago (it smokes and sparks), and next to water with the door between them open. secs: since it was last asked. A compartment counts as
    // safe again only after a while without any of it, so that nobody lies down and gets up again
    threats(me, secs) {
      const d = me?.dm; if (!d) { dread.clear(); torn.clear(); return dread; } const now = new Set(), roomAt = (z) => next.rooms.find((q) => z >= q.from && z < q.to)?.id; for (const h of holesOf(me)) if (h.left > 0.05) now.add(h.room);
      for (const r of next.rooms) if (shareOf(me, r.id) > 0.004) now.add(r.id); for (const [id, s] of Object.entries(d.p ?? {})) if (s === 3 && !d.wo?.includes(id)) { const t = (torn.get(id) ?? 0) + secs, b = partOf(id)?.bounds; torn.set(id, t); if (t < SMOKES && b) now.add(roomAt((b[2] + b[5]) / 2)); }
      for (const { id, rooms: [a, b] } of openings(next)) if (a !== b && a !== 'sea' && b !== 'sea' && isOpen(me, id)) { if (shareOf(me, a) > 0.02) now.add(b); if (shareOf(me, b) > 0.02) now.add(a); }
      for (const r of now) if (r) dread.set(r, CALMS); for (const [r, t] of dread) if (!now.has(r)) { if (t > secs) dread.set(r, t - secs); else dread.delete(r); } return dread;
    },
    roomAt: (z) => next.rooms.find((q) => z >= q.from && z < q.to)?.id ?? null,
    // Doors nobody gets through: those that are jammed, and for everybody but the repair teams those with water behind them. The host lets its teams through such a door, and their people come after them
    stuck: (me) => { if (!me?.dm) return null; const jammed = [], all = []; for (const d of next.doors) { const id = d.id.startsWith('door.') ? d.id : `door.${d.id}`; if (openState(me, id) === 'jammed shut') { jammed.push(d.id); all.push(d.id); } else if (me.dm.w && !isOpen(me, id) && behind(me, id) > DRIPS) all.push(d.id); } return all.length ? { jammed, all } : null; },
    // Places to wait, up to a dozen round each of the given spots, worked out when water first drives somebody out
    refuges(spots) { return (this.havens ??= spots.flatMap((s) => ways.places(s.x, s.y, s.z, 12, 0.66, 14).filter(([x, z]) => !inTheWay(x, s.y, z)).map(([x, z], i) => ({ x, y: s.y, z, h: s.h + (i % 5) * 0.9 - 1.8, far: Math.hypot(x - s.x, z - s.z), key: `dry.${s.key}.${i}`, does2: 'stand' })))); },
    // Metres of water over a place, as waterOver() in read.js has it. It is asked for thousands of places while a way is looked for, so the level of a compartment is worked out once for each picture
    water(me) { if (!me?.dm?.w) return null; const up = upOf(me), seen = new Map(); return (x, y, z) => { const r = next.rooms.find((q) => z >= q.from && z < q.to); if (!r) return 0; let l = seen.get(r.id); if (l === undefined) { const share = shareOf(me, r.id); seen.set(r.id, l = share ? { d: levelOf(r.id, share, up) * up[1], mid: vessel(r.id).mid } : null); } return l ? Math.max(0, l.d - (x * up[0] + y * up[1] + (z - l.mid) * up[2])) : 0; }; } };
}
// ---- the work itself. high: how far over the feet the damage is. lead: the one with the tool; the other holds. Hands from between the feet, as in life.js
const at = (x, y, z, o = {}) => ({ x, y, z, tip: 8, turn: 6, roll: 0, curl: 0.22, ...o });
export function work(kind, high, lead, step = 2) {
  if (high < 0.85) { // on one knee before it: a wrench and a hand that steadies, or both hands in it; the other one gives light, hands over and holds
    const h = clamp(high, 0.52, 0.8), look = [0, clamp(0.62 - (h - 0.5), 0.3, 0.62)]; return lead ? [() => ({ act: 'kneel', l: at(-0.17, h + 0.05, -0.45, { tip: -8, curl: 0.3 }), r: at(0.12, h, -0.42, { tip: 22 - (h - 0.5) * 60, turn: 0, roll: 42, curl: 0.78, cranks: 60 }), lean: 24, look, prop: 'wrench', for: [9, 15] }), () => ({ act: 'kneel', l: at(-0.10, h - 0.06, -0.47, { tip: 10, turn: 14, curl: 0.5, rolls: 1.6 }), r: at(0.10, h - 0.02, -0.47, { tip: 12, turn: 14, roll: 30, curl: 0.62, rolls: 2.4 }), lean: 27, look, for: [5, 9] })]
      : [() => ({ act: 'kneel', l: at(-0.19, h - 0.04, -0.42, { tip: 6, curl: 0.2 }), r: at(0.17, h + 0.26, -0.30, { tip: 14, turn: 14, roll: 80, curl: 0.82 }), lean: 15, look, prop: 'lamp', for: [9, 15] }), () => ({ act: 'squat', l: at(-0.16, h + 0.06, -0.44, { tip: -12, curl: 0.25 }), r: at(0.16, h + 0.02, -0.44, { tip: -12, curl: 0.25 }), lean: 6, look, for: [6, 10] })]; }
  const h = clamp(high, 0.85, 1.42), flat = { tip: -42, turn: 0, curl: 0.12 }; // palms against what has to stay where it is
  const inBag = (p, o) => { const q = Array.isArray(p.bag) ? p.bag : null, side = q && (q[0] - p.x) * Math.cos(p.h) + (q[2] - p.z) * Math.sin(p.h) < 0 ? -1 : 1, into = at(0.40 * side, 0.34, -0.10, { tip: 58, turn: -24 * side, curl: 0.45, rolls: 1.2 }), rest = at(-0.16 * side, 0.60, -0.34, { tip: 6, curl: 0.25 }); return { act: 'kneel', ...(side > 0 ? { l: rest, r: into } : { l: into, r: rest }), lean: 20, look: [0.5 * side, 0.6], ...o }; };
  const back = (p) => inBag(p, { prop: p.prop, for: [0.9, 1.1] }), seeks = (p) => inBag(p, { for: [2, 3] }); // what they had goes back into the bag in the hand, before they look for the next thing
  if (kind === 'plug' && step === 0) return lead ? [() => ({ l: at(-0.23, h - 0.06, -0.41, flat), r: at(0.23, h - 0.06, -0.41, flat), lean: 7, strain: 1, look: [0, clamp((1.45 - h) * 0.8, -0.1, 0.5)], prop: 'plate', for: [3, 5] }), () => ({ l: at(-0.23, h + 0.05, -0.43, flat), r: at(0.23, h + 0.05, -0.43, flat), lean: 12, strain: 1.3, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'plate', for: [2, 4] })] : [ // the other one kneels at the bag: gives light from below, looks out what is needed next, and has it ready
    () => ({ act: 'kneel', l: at(-0.15, 0.60, -0.36, { tip: 6, curl: 0.25 }), r: at(0.19, 0.98, -0.34, { tip: 34, turn: 10, roll: 80, curl: 0.82 }), lean: 6, look: [0, -0.35], prop: 'lamp', for: [6, 10] }),
    back, seeks,
    () => ({ act: 'kneel', l: at(-0.02, 0.84, -0.37, { tip: 10, turn: 30, curl: 0.55, rolls: 3 }), r: at(0.12, 0.72, -0.36, { tip: 16, turn: 6, roll: 42, curl: 0.78 }), lean: 14, look: [0, 0.35], prop: 'wrench', for: [1.8, 2.6] }), // the jaws set to size with the other hand, then held ready with an eye on the hole
    () => ({ act: 'kneel', l: at(-0.17, 0.58, -0.34, { tip: 6, curl: 0.25 }), r: at(0.16, 0.86, -0.38, { tip: 16, turn: 6, roll: 42, curl: 0.78 }), lean: 7, look: [0.25, -0.45], prop: 'wrench', for: [1.6, 2.6] }), back, seeks];
  if (!lead || (kind === 'plug' && step === 1)) return [(p) => (p.f.low ? { act: 'idle', for: [0.9, 1.1] } /* up first, then the hands */ : { l: at(-0.20, h + 0.10, -0.44, flat), r: at(0.20, h + 0.10, -0.44, flat), lean: 13, strain: 1, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], for: [6, 10] }), () => ({ l: at(-0.20, h - 0.04, -0.43, flat), r: at(0.16, h + 0.16, -0.44, flat), lean: 15, strain: 1.2, look: [0.1, clamp((1.5 - h) * 0.8, -0.1, 0.5)], for: [5, 9] })];
  const turns = { tip: h < 1.2 ? 5 - (h - 0.85) * 128 : -40 - (h - 1.2) * 30, turn: 0, roll: 42, curl: 0.78, cranks: kind === 'plug' || kind === 'shore' ? 75 : 55 }; return [() => ({ l: at(-0.17, h + 0.02, -0.43, flat), r: at(0.13, h, -0.40, turns), lean: 10, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'wrench', for: [6, 11] }), () => ({ l: at(-0.12, h - 0.08, -0.40, { ...turns, cranks: 0 }), r: at(0.15, h + 0.08, -0.41, turns), lean: 12, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'wrench', for: [5, 9] })];
}
// At a locker: doors open, gear out
export const fetch = [() => ({ l: at(-0.17, 1.12, -0.20, { tip: 4, curl: 0.5 }), r: at(0.16, 1.28, -0.23, { tip: -6, curl: 0.5 }), lean: 9, look: [0, 0.2], for: [1.2, 1.9] }), () => ({ l: at(-0.15, 0.98, -0.20, { tip: 10, curl: 0.6 }), r: at(0.15, 1.02, -0.22, { tip: 10, curl: 0.6 }), lean: 14, look: [0, 0.4], for: [1.2, 2] })];
