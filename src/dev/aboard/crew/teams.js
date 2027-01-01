// The repair teams on foot. The rules of the host say where a team is and what it does (me.dm, read only through damage/read.js); here two people belong to each team, and this file says where
// each of them goes and how they work there: gear from the locker, to the place, work at the height where the damage is, back. And who else has to leave a room because of water.
import next from '../../boats/next.js';
import { teamsOf, jobsOf, holesOf, shareOf, openState, isOpen, behind, levelOf, upOf } from '../../damage/read.js';
import { vessel } from '../../damage/rooms.js';
export const HOMES = ['lockers.lobby', 'repair.aft'], DEEP = 1.25, WET = 0.45; // metres of water: over the chest, and where even those at a station get up and leave
const DRIPS = 0.02; // metres of water over the sill of a shut door: with more the crew does not open it (damage/doors.js)
export const LEAVES = 0.03; // the share of a compartment under water from which whoever has no work there goes
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), parts = new Map(next.parts.map((p) => [p.id, p])), doors = new Map(next.doors.map((d) => [d.id, d]));
// The point of a piece that somebody at `from` works at: the nearest of its box, at a height hands reach if it has one there
function touches(id, [x, y, z]) { const p = parts.get(id), d = doors.get(id) ?? doors.get(id?.replace?.(/^door\./, '')); if (d) return [d.at[0], d.at[1] + 1.05, d.at[2]]; if (p?.box) { const [a, b, c, w, h, l] = p.box; return [clamp(x, a - w / 2, a + w / 2), clamp(y + 1.05, b - h / 2, b + h / 2), clamp(z, c - l / 2, c + l / 2)]; } const q = p?.ball?.[0]; return q ? [...q] : null; }
// Before a door or at a ladder nobody waits: others have to get past there
const inTheWay = (x, y, z) => next.doors.some((d) => Math.abs(d.at[1] - y) < 0.5 && Math.abs(d.at[2] - z) < 1.5 && Math.abs(d.at[0] - x) < 1.0) || next.ladders.some((l) => Math.hypot(l.at[0] - x, l.at[1] - z) < 1.0);
const yaw = (from, to) => Math.atan2(to[0] - from[0], -(to[2] - from[2]));
// Two places to stand at a spot, the second beside the first
export function createTeams(ways) {
  const known = new Map(), stand = (key, at, on) => { let o = known.get(key); if (!o) { if (known.size > 200) known.clear(); o = ways.places(...at, 2, 0.62).map(([x, z]) => ({ x, y: at[1], z, h: on ? yaw([x, 0, z], on) : 0, on })); if (!o.length) return null; if (o.length < 2) o.push(o[0]); known.set(key, o); } return o; };
  const floor = (y) => ways.decks.find((d) => d <= y + 0.05) ?? ways.decks.at(-1);
  const locker = (id) => { const p = parts.get(id); if (!p) return null; const [x, y, z, w, , l] = p.box, f = floor(y), on = [x, f + 1.2, z]; for (const [a, b] of l > w ? [[-Math.sign(x), 0], [Math.sign(x), 0]] : [[0, 1], [0, -1]]) { const o = stand(`${id}.${a}.${b}`, [x + a * (w / 2 + 0.36), f, z + b * (l / 2 + 0.36)], null); if (o) { for (const q of o) { q.on = [clamp(q.x, x - w / 2, x + w / 2), f + 1.2, clamp(q.z, z - l / 2, z + l / 2)]; q.h = yaw([q.x, 0, q.z], q.on); } void on; return o; } } return null; };
  return { locker,
    // step, for a hole: 0 the plate is still in their hands, 1 it goes over the hole (flood.js shows it from half on), 2 it is there and is made fast
    // What each team asks of its people now: Map of number -> { stage, step, places: [two], job }, and null for a team that is lost. Undefined while nothing is hurt
    read(me) {
      if (!me?.dm?.t) return null; const out = new Map(HOMES.map((_, n) => [n, null])), jobs = new Map(jobsOf(me).map((j) => [j.n, j])), holes = new Map(holesOf(me).map((h) => [h.n, h]));
      for (const t of teamsOf(me)) { const job = jobs.get(t.job) ?? null, stage = t.stage ?? (job ? (Math.hypot(...job.at.map((v, i) => v - t.at[i])) < 1 ? 'at work' : 'on the way') : 'ready'); let places = null; if (stage === 'fetching') places = locker(t.locker ?? HOMES[t.n]); else if (job) { const on = (job.kind === 'plug' ? holes.get(job.target)?.at : touches(job.target, job.at)) ?? [job.at[0], job.at[1] + 1, job.at[2] - 1]; places = stand(`${job.kind}.${job.target}.${job.at}`, [job.at[0], floor(job.at[1]), job.at[2]], on); } const hole = job?.kind === 'plug' ? holes.get(job.target) : null; out.set(t.n, { stage, job, places, step: !hole || hole.left < 0.2 ? 2 : hole.left < 0.5 ? 1 : 0 }); }
      return out;
    },
    // The water in the whole compartment somebody is in, 0 to 1
    share: (me, z) => { const r = next.rooms.find((q) => z >= q.from && z < q.to); return r ? shareOf(me, r.id) : 0; },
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
  if (high < 0.72) return lead ? [() => ({ act: 'kneel', prop: 'wrench', for: [14, 24] })] : [() => ({ act: 'squat', for: [7, 12] }), () => ({ act: 'kneel', for: [8, 14] })];
  const h = clamp(high, 0.85, 1.42), flat = { tip: -42, turn: 0, curl: 0.12 }; // palms against what has to stay where it is
  if (kind === 'plug' && step === 0) return lead ? [() => ({ l: at(-0.23, h - 0.06, -0.41, flat), r: at(0.23, h - 0.06, -0.41, flat), lean: 7, look: [0, clamp((1.45 - h) * 0.8, -0.1, 0.5)], prop: 'plate', for: [3, 5] }), () => ({ l: at(-0.23, h + 0.05, -0.43, flat), r: at(0.23, h + 0.05, -0.43, flat), lean: 12, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'plate', for: [2, 4] })] : [() => ({ act: 'kneel', for: [8, 14] })]; // the other one is at the bag
  if (!lead || (kind === 'plug' && step === 1)) return [(p) => (p.f.low ? { act: 'idle', for: [0.9, 1.1] } /* up first, then the hands */ : { l: at(-0.20, h + 0.10, -0.44, flat), r: at(0.20, h + 0.10, -0.44, flat), lean: 13, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], for: [6, 10] }), () => ({ l: at(-0.20, h - 0.04, -0.43, flat), r: at(0.16, h + 0.16, -0.44, flat), lean: 15, look: [0.1, clamp((1.5 - h) * 0.8, -0.1, 0.5)], for: [5, 9] })];
  const turns = { tip: h < 1.2 ? 5 - (h - 0.85) * 128 : -40 - (h - 1.2) * 30, turn: 0, roll: 42, curl: 0.78, cranks: kind === 'plug' || kind === 'shore' ? 75 : 55 }; return [() => ({ l: at(-0.17, h + 0.02, -0.43, flat), r: at(0.13, h, -0.40, turns), lean: 10, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'wrench', for: [6, 11] }), () => ({ l: at(-0.12, h - 0.08, -0.40, { ...turns, cranks: 0 }), r: at(0.15, h + 0.08, -0.41, turns), lean: 12, look: [0, clamp((1.5 - h) * 0.8, -0.1, 0.5)], prop: 'wrench', for: [5, 9] })];
}
// At a locker: doors open, gear out
export const fetch = [() => ({ l: at(-0.17, 1.12, -0.20, { tip: 4, curl: 0.5 }), r: at(0.16, 1.28, -0.23, { tip: -6, curl: 0.5 }), lean: 9, look: [0, 0.2], for: [1.2, 1.9] }), () => ({ l: at(-0.15, 0.98, -0.20, { tip: 10, curl: 0.6 }), r: at(0.15, 1.02, -0.22, { tip: 10, curl: 0.6 }), lean: 14, look: [0, 0.4], for: [1.2, 2] })];
