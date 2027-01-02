// Off duty in turns. Forty-five to fifty of the crew are up at a time, so that there is room for those who are torn from their sleep: the stations, the machinery and the repair teams always, and of everybody else those named here. The others are in their berths with the curtain
// drawn, where nobody sees them. Every minute or so some get up and walk to what they do, and others walk off to sleep. Nobody comes or goes before somebody's eyes: only in a room that is not being drawn
const people = (...l) => l;
// up: how many of these units are about at a time. unit: who does something together (nobody talks to an empty chair). from: where their berths are
export const SHIFTS = [
  { id: 'tables', up: 1, from: 'bunks', units: [people('mess.eat.16', 'mess.eat.17'), people('mess.eat.18', 'mess.talk.19'), people('mess.eat.22', 'mess.talk.23'), people('mess.eat.15', 'mess.read.20'), people('mess.eat.21', 'mess.eat.24'), people('mess.eat.25')] },
  { id: 'galley', up: 1, from: 'bunks', units: [people('mess.serve.27'), people('mess.wash.28')] },
  { id: 'cabins', up: 1, from: 'bunks', units: [people('cabins.talk.31', 'cabins.talk.32'), people('cabins.read.30', 'cabins.work.34'), people('cabins.work.33', 'cabins.wash.35')] },
  { id: 'quarters', up: 1, from: 'bunks', units: [people('lobby.type.40'), people('bunks.wash.36'), people('lobby.read.39')] },
  { id: 'torpedo room', up: 1, from: 'torpedo.2', units: [people('torpedo.1.type.41', 'torpedo.1.count.43'), people('torpedo.1.type.42', 'torpedo.1.count.44')] },
  { id: 'torpedo berths', up: 1, from: 'torpedo.2', units: [people('torpedo.2.read.45', 'torpedo.2.read.46'), people('torpedo.2.sit.47')] },
  { id: 'upkeep', up: 2, from: 'bunks', units: [people('silos.2.spares.0'), people('silos.3.cleaning.3'), people('torpedo.3.bench.4'), people('silos.3.stores.2'), people('cruise.2.launch check.5')] },
];
// Places that would only have people stand about in a way: nobody takes them
export const NEVER = new Set(['mess.stand.29', 'bunks.talk.37', 'bunks.talk.38', 'torpedo.2.stand.48', 'bunks.sleep.50', 'bunks.sleep.53', 'bunks.sleep.55' /* their berths are empty: they are on watch */]);
// Free floor beside the berths
export const BERTHS = { bunks: [[0.28, -2.2, -11.1], [0.22, -2.2, -10.1]], 'torpedo.2': [[-0.82, 0.35, -42.0], [0.1, 0.35, -42.9]] };
const STAYS = 110, EVERY = [25, 55], WATCHED = 20; // seconds: how long somebody is up at least, between two changes, and how long one who is being watched waits at the berths before going back
/** seen(zone): is that room being drawn. send(p): on their way to where they belong now. put(p, aim): they are there at once. acts: what somebody does who waits at the berths */
export function createShifts({ list, seen, send, put, roll, acts }) {
  const by = new Map(list.map((p) => [p.id, p])), rest = (p) => { p.off = true; p.gone = true; p.errand = null; put(p, { key: 'rests', x: p.x, y: p.y, z: p.z, h: p.h }); }, groups = SHIFTS.map((s) => ({ ...s, units: s.units.map((ids) => ({ who: ids.map((id) => by.get(id)).filter(Boolean), up: false, since: 0 })).filter((u) => u.who.length) })); let t = 0, next = 20;
  for (const p of list) if (NEVER.has(p.id)) rest(p); for (const g of groups) g.units.forEach((u, i) => { u.up = i < g.up; u.since = -STAYS * roll(); if (!u.up) u.who.forEach(rest); });
  const clear = ([x, y, z]) => !list.some((p) => !p.gone && Math.abs(p.y - y) < 0.5 && Math.hypot(p.x - x, p.z - z) < 0.7), beside = (p) => list.some((q) => q !== p && !q.gone && !q.there && Math.abs(q.y - p.y) < 0.5 && Math.hypot(q.x - p.x, q.z - p.z) < 1.4) /* somebody is just sitting down next to them, and would be in their way out */, idle = (u) => u.who.every((p) => !p.gone && !beside(p) && p.there && !p.still && !p.errand && !p.flees && !(p.dazed > 0));
  const rises = (g, u) => { const at = BERTHS[g.from].filter(clear); if (seen(g.from) || at.length < u.who.length) return false; u.who.forEach((p, i) => { const [x, y, z] = at[i]; p.off = false; p.gone = false; put(p, { key: 'rises', x, y, z, h: Math.PI }); p.comes = true; send(p); }); u.up = true; u.since = t; return true; };
  const turnsIn = (g, u) => { u.up = false; u.since = t; u.who.forEach((p, i) => { const [x, y, z] = BERTHS[g.from][i]; p.errand = { key: `berth.${i}`, x, y, z, h: 0, day: true, stays: 1e9, turnsIn: u, acts }; send(p); }); };
  /** Danger where they rest: one of those behind the curtains comes out, if nobody is looking just then. Returns who, or null */
  const rouse = (threatened) => { for (const g of groups) { const at = BERTHS[g.from].find(clear); if (!at || seen(g.from) || !threatened({ home: at })) continue; const p = g.units.flatMap((u) => u.who).find((q) => q.off); if (!p) continue; const [x, y, z] = at; p.off = false; p.gone = false; put(p, { key: 'rises', x, y, z, h: Math.PI }); return p; } return null; };
  return { groups, beside, rouse, step(dt, calm) {
    t += dt; for (const p of list) { const e = p.errand; if (!e?.turnsIn) continue; if (!calm) { e.turnsIn.up = true; p.errand = null; continue; } // everybody is needed
      if (p.there && p.aim === e) { if (!seen(p.zone)) rest(p); else if ((e.watched = (e.watched ?? 0) + dt) > WATCHED) { const u = e.turnsIn; u.up = true; u.since = t; for (const q of u.who) { if (q.off) { q.off = false; q.gone = false; } if (q.errand?.turnsIn) q.errand = null; send(q); } } } }
    for (const g of groups) for (const u of g.units) if (!u.up && u.who.some((p) => !p.off && !p.errand?.turnsIn)) u.up = true; // called away on their way to bed, to somebody hurt for one
    if (!calm || (next -= dt) > 0) return; next = 4; const moving = list.filter((p) => p.errand?.turnsIn || (p.comes && !p.there)).length; for (const p of list) if (p.comes && p.there) p.comes = false; if (moving > 1) return;
    for (const g of [...groups].sort(() => roll() - 0.5)) { const up = g.units.filter((u) => u.up), tired = up.filter((u) => t - u.since > STAYS && idle(u)).sort((a, b) => a.since - b.since)[0]; if (up.length > g.up) { if (tired) { turnsIn(g, tired); next = EVERY[0]; return; } continue; } const fresh = g.units.filter((u) => !u.up && u.who.every((p) => p.off)).sort((a, b) => a.since - b.since)[0]; if (!fresh || (up.length === g.up && !tired)) continue; if (rises(g, fresh)) { if (tired) turnsIn(g, tired); next = EVERY[0] + (EVERY[1] - EVERY[0]) * roll(); return; } }
  } };
}
