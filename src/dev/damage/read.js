// What everybody asks about a hurt boat: how wet a room is, whether a piece works, whether a door stands open. The only file that knows the letters of `me.dm` and `dv`
// (docs/submarine-shared.md, section 3). `me` is the boat of the snapshot; without `dm` it is whole, and every answer here costs next to nothing.
import next from '../boats/next.js';
import { register, works as chain } from '../boats/register.js';
import { opening } from '../boats/openings.js';
import { ZONES } from '../aboard/zones.js';
import { floorOf, levelOf, roomOfZone, upOf, vessel } from './rooms.js';

export { floorOf, levelOf, upOf } from './rooms.js';
// Numbers of the message, in words. mending: a team is at it and it does not work yet; tended: a team is at it and it goes on working meanwhile
export const PART = ['whole', 'damaged', 'disabled', 'destroyed', 'mending', 'tended'], DOOR = ['shut', 'open', 'jammed open', 'jammed shut', 'torn', 'moving', 'shutting'], RESERVE = ['ready', 'starting', 'running', 'used up'];
export const STATE = ['sailing', 'command room being lost', 'lost', 'broken up', 'imploded', 'at rest'], STAGE = ['ready', 'fetching', 'on the way', 'at work', 'going back'], JOBS = ['plug', 'shore', 'mend', 'free', 'pump', 'carry'];
const BAD = new Set(['disabled', 'destroyed', 'mending']), none = Object.freeze([]), list = register(next), rows = new Map(list.map((r) => [r.id, r]));
export const partOf = (id) => rows.get(id) ?? null;

export const hurt = (me) => !!me?.dm; // anything at all to tell
// The water in a compartment: its share, 0 to 1
export const shareOf = (me, room) => me?.dm?.w?.[room] ?? 0;
// The water in a zone, or null while it is dry there: { share, level: its height in the middle of the compartment, deep: metres over the floor of this zone (below 0: still under it), in: litres a second, up }
export function wet(me, zone) {
  const room = roomOfZone(zone) ?? zone, share = shareOf(me, room); if (!share) return null; const up = upOf(me), level = levelOf(room, share, up);
  return { room, share, level, deep: level - floorOf(zone), in: me.dm.f?.[room] ?? 0, up };
}
// Metres of water over one place in the boat, 0 if it is dry. For whoever walks there, for lamps, for what floats
export function waterOver(me, [x, y, z]) {
  const w = me?.dm?.w; if (!w) return 0; const r = next.rooms.find((q) => z >= q.from && z < q.to), share = r ? w[r.id] : 0; if (!share) return 0;
  const up = upOf(me), v = vessel(r.id), d = levelOf(r.id, share, up) * up[1]; return Math.max(0, d - (x * up[0] + y * up[1] + (z - v.mid) * up[2]));
}
export const stateOf = (me, part) => PART[me?.dm?.p?.[part] ?? 0];
export const reserveOf = (me, part) => RESERVE[me?.dm?.r?.[part] ?? 0];
// Whether it works now: it is not broken itself, and neither is what it can't do without (register.js). Reserves that run count for what they replace
export function works(me, part) {
  const d = me?.dm; if (!d) return true; if (d.pw === 0 && rows.get(part)?.needs.some((n) => n.startsWith('(switches'))) return false;
  return !d.p || chain(list, part, (id) => (BAD.has(stateOf(me, id)) ? 'broken' : 'whole'));
}
export const openState = (me, id) => { const n = me?.dm?.d?.[id]; return n === undefined ? 'shut' : DOOR[n]; };
// Whether water, people and light get through. Openings in decks and light walls always stand open
export const isOpen = (me, id) => { const k = opening(next, id)?.kind; return k === 'deck' || k === 'way' || ['open', 'jammed open', 'torn'].includes(openState(me, id)); };
// Metres of water that stand over the sill of a watertight door, on the side where it is higher; 0 if opening it would let nothing through
export function behind(me, id) {
  if (!me?.dm?.w) return 0; const o = opening(next, id); if (o?.kind !== 'door') return 0; const up = upOf(me), [x, z] = [o.at[0], o.at[2]];
  return Math.max(0, ...o.rooms.map((r) => { const share = shareOf(me, r), v = vessel(r); return share > 0 ? levelOf(r, share, up) * up[1] - (x * up[0] + o.sill * up[1] + (z - v.mid) * up[2]) : 0; }));
}
// Holes: { n, room, z, a, area, left, kind: 's' seep, 'l' leak, 'b' breach, wall, by: what opened it (tear.js, WAYS), at: the place on the hull in the boat's metres }
export const holesOf = (me) => (me?.dm?.h ?? none).map(([n, room, z, a, area, left, kind, wall, by]) => { const v = vessel(room), R = v ? v.high : 5.9; return { n, room, z, a, area, left, kind, wall: wall || null, by: by ?? 'h', at: [Math.sin(a) * R, Math.cos(a) * R, z] }; });
export const teamsOf = (me) => (me?.dm?.t ?? none).map(([n, x, y, z, job, todo, stage, locker]) => ({ n, at: [x, y, z], job: job || null, todo, stage: STAGE[stage ?? 0], locker: locker || null }));
export const jobsOf = (me) => (me?.dm?.j ?? none).map(([n, kind, target, x, y, z]) => ({ n, kind, target, at: [x, y, z] }));
// The boat as a whole: { trim, list (radians, by water alone), heavy (tonnes), battery, power (0 to 1), state }
export const boatState = (me) => { const d = me?.dm ?? {}; return { trim: d.tr ?? 0, list: d.li ?? 0, heavy: d.wt ?? 0, battery: d.bt ?? 1, power: d.pw ?? 1, state: STATE[d.st ?? 0], left: d.lo ?? null }; };
// How bright the lamps of a zone can be: the power of the boat, less where the lamps themselves are under water
export function lampsOf(me, zone) { if (!me?.dm) return 1; const w = wet(me, zone), z = ZONES.find((q) => q.id === zone), high = z?.deck === 0 ? 6 : 2.1; return boatState(me).power * (w ? Math.min(1, Math.max(0, (high - w.deep) / 0.8)) : 1); }
// What others see of a boat (`dv`): { lost: places, holes: [z, a, size, bubbles 0 to 1, patched], pressed: { room: strength }, state }
export const outsideOf = (c) => { const v = c?.dv ?? {}; return { lost: v.x ?? none, holes: (v.h ?? none).map(([z, a, size, air, patched]) => ({ z, a, size, air, patched: !!patched })), pressed: v.s ?? {}, state: STATE[v.st ?? 0] }; };
