// The watertight doors belong to the boat: whoever presses E at one asks the host, and every page shows what the host says (docs/submarine-shared.md, section 3). Until an answer is there, and where nobody
// answers (a page without a match), the door does what was asked, so that it never feels slow
import { behind, openState } from './read.js';

const NO = { 'jammed shut': 'the door is jammed', 'jammed open': 'the door is jammed open', torn: 'the door is torn off' }, WAIT = 1.5, DRIPS = 0.02, OPEN = new Set(['open', 'jammed open', 'torn']);
/** who: the mover; state.me: the boat of the snapshot; ask: (order) => sends it, set by game.js while a match runs */
export function createDoorsOf(who, state) {
  const asked = new Map(), passing = new Map(), led = new Set(), pressed = new Map(), inDoor = (d) => Math.abs(who.at[2] - d.at[2]) < 0.75 && Math.abs(who.at[0] - d.at[0]) < 0.7 && Math.abs(who.at[1] - d.at[1]) < 0.3, full = (d) => inDoor(d) || !!me.someone?.(d), hatches = [...who.doors.values()].filter((q) => q.d.kind === 'hatch'), me = {
    ask: null, /* set by others: someone(d), whether anybody but the player stands in it; bars(id), a ladder has come down where it swings, and the crew waits; used(id), somebody is on that ladder */ someone: null, bars: null, used: null,
    // Answers true when the host is asked and the mover has nothing more to do
    use(o) { if (o?.kind !== 'door' || !me.ask) return false; const q = who.doors.get(o.door.id), open = !q.want; if (pressed.has(o.door.id) || (!open && full(o.door)) || (open && me.used?.(o.door.id))) return true; pressed.set(o.door.id, 0.6); if (!open) passing.delete(o.door.id); asked.set(o.door.id, { open, t: WAIT }); q.want = open ? 1 : 0; me.ask({ a: 'way', id: `door.${o.door.id}`, open }); return true; },
    // A way out is opened whose ladder comes down where this door swings: it is shut, if nobody stands in it
    clear(id) { const q = who.doors.get(id); if (!q?.want || full(q.d)) return; passing.delete(id); if (!me.ask) { q.want = 0; return; } asked.set(id, { open: false, t: WAIT }); q.want = 0; me.ask({ a: 'way', id: `door.${id}`, open: false }); },
    refused(id) { asked.delete(id?.replace('door.', '')); },
    // The crew goes through a shut door and shuts it behind: for the eye only, the boat's own order about the door stands. 15 seconds at most, should somebody forget it.
    // Not where water stands over the sill: it would have to pour through, and only the host can let it. Answers whether the door opens; the doors a repair team opens come from the host as open.
    // team: one of a repair team, who may come a little after the host's team has gone through and shut it again
    pass(id, open, team = false) { const no = open && !me.may(id, team); if (open && !no) { passing.set(id, 15); if (team) led.add(id); }  else { passing.delete(id); led.delete(id); } if (!me.ask || !state.me) { const q = who.doors.get(id); if (q) q.want = open && !no ? 1 : 0; } return !no; },
    may: (id, team = led.has(id)) => { if (!team && me.bars?.(id)) return false; const s = openState(state.me, `door.${id}`); return OPEN.has(s) || (s !== 'jammed shut' && (team || behind(state.me, `door.${id}`) < DRIPS)); },
    // A door that is stuck says so when it is looked at
    why: (id) => { const q = who.doors.get(id); return NO[openState(state.me, `door.${id}`)] ?? (q?.want ? (me.someone?.(q.d) ? 'somebody is in the doorway' : null) : me.used?.(id) ? 'somebody is on the ladder' : null); },
    step(dt) { for (const [id, t] of pressed) if (t > dt) pressed.set(id, t - dt); else pressed.delete(id); if (!me.ask || !state.me) return; for (const q of hatches) { const a = asked.get(q.d.id), s = openState(state.me, `door.${q.d.id}`), now = OPEN.has(s); if (a) { a.t -= dt; if (a.t <= 0 || (s !== 'moving' && now === a.open)) asked.delete(q.d.id); else continue; } if (s === 'moving') { q.want = 1; continue; } const p = passing.get(q.d.id); if (p !== undefined) { if (full(q.d)) passing.set(q.d.id, Math.max(p - dt, 1)); /* not on anybody who is going through */ else if (p - dt > 0) passing.set(q.d.id, p - dt); else { passing.delete(q.d.id); led.delete(q.d.id); } } q.want = now || (passing.has(q.d.id) && (q.open > 0.2 && full(q.d) || me.may(q.d.id))) ? 1 : 0; } },
  }; return me;
}
