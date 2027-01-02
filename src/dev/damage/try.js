// A hurt boat by hand, for everybody who builds something that answers to damage before the rules do, and for pictures that have to be the same each time. The form is that of the real message:
//   me = tried(me, 'breach', seconds)
// Scenes run by themselves with the seconds since the hit; a fixed number gives a still one. Nothing here is a rule of the game.
import { vessel } from './rooms.js';
const r2 = (v) => Math.round(v * 100) / 100 + 0, r3 = (v) => Math.round(v * 1000) / 1000 + 0, over = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const between = (p, q, k) => p.map((v, i) => r2(v + (q[i] - v) * k));
const HOLE = [-31, 1.25], AT = [4.1, 0.35, -31], HOME = [0, 2.9, -50], DOORS = ['door.torpedo-cruise', 'door.cruise-command', 'door.cruise-command.upper'];
// A hole in the forward missile compartment: water comes in, the doors shut, a team walks there (as long as the people who are seen need for it), closes it, and the pumps empty the room
function breach(t, { area = 0.35, most = 0.19, walk = 33, closed = 63, dry = 137, kind = 'b' } = {}) {
  const left = r2(1 - over(t, walk, closed)), share = r3(most * (1 - (1 - over(t, 0, closed)) ** 1.6) * (1 - over(t, closed, dry))), go = over(t, 3, walk), v = vessel('cruise'), dm = { h: [[1, 'cruise', ...HOLE, area, left, kind]] };
  if (share > 0) dm.w = { cruise: share }; if (left > 0) dm.f = { cruise: Math.round(area * left * 20600) };
  dm.d = t < 2 ? Object.fromEntries(DOORS.map((d) => [d, 5])) : undefined; if (!dm.d) delete dm.d; if (t > 2) { dm.t = [[0, ...between(HOME, AT, go), t < closed ? 1 : 0, Math.max(0, Math.round(closed - t))], [1, 1.2, 2.9, 30, 0, 0]]; if (t < closed) dm.j = [[1, 'plug', 1, ...AT]]; }
  dm.p = { 'cruise.3': 3, 'cruise.5': t > closed && t < closed + 20 ? 4 : t < closed + 20 ? 2 : 1 }; dm.wt = Math.round(Math.max(0, share * v.holds - 200)); dm.tr = r3(-0.21 * Math.tanh((share * v.holds * 31) / 24000)); dm.li = r3(0.05 * Math.min(1, share * 5)); return dm;
}
export const SCENES = {
  leak: (t) => breach(t, { area: 0.04, most: 0.02, walk: 33, closed: 43, dry: 64, kind: 's' }), breach, large: (t) => breach(t, { area: 0.45 }),
  'two rooms': (t) => { const d = breach(t, { area: 0.45, most: 0.55, walk: 33, closed: 103, dry: 300 }); const k = d.w?.cruise ?? 0; return { ...d, w: { ...d.w, torpedo: r3(k * 0.6) }, d: { 'door.torpedo-cruise': 2 }, j: [...(d.j ?? []), [2, 'free', 'door.torpedo-cruise', 0.9, 0.35, -37.6]], tr: r3((d.tr ?? 0) * 1.7), wt: Math.round(k * 1350) }; },
  dark: (t) => ({ p: { switches: 2, 'switches.aux': 2, 'generator.port': 3, 'generator.star': 2 }, r: { battery: 2, motor: t < 8 ? 1 : 2 }, bt: r2(1 - over(t, 0, 240)), pw: t < 1.5 ? 0 : 0.25, t: [[0, 0, 2.9, -50, 0, 0], [1, ...between([1.2, 2.9, 30], [1.6, 0.35, 43], over(t, 3, 14)), 1, Math.max(0, Math.round(40 - t))]], j: [[1, 'mend', 'switches', 1.6, 0.35, 43]] }),
  'command lost': (t) => { const k = r3(over(t, 0, 38) * 0.78); return { h: [[1, 'command', -17, -1.1, 0.9, 1, 'b']], w: { command: k }, f: { command: 18500 }, p: { battery: t > 12 ? 2 : 1, 'desk.sonar': 3, table: t > 25 ? 2 : 1 }, pw: t > 12 ? 0.3 : 1, tr: r3(-0.1 * k), wt: Math.round(k * 986), st: t > 37 ? 2 : 1 }; },
};
// Any compartment by its name, as far under as asked for, for looking at it: 'flooded:engine:0.3:door.auxiliary-engine' (room, share, door that stands open, the hole's place along the boat)
function flooded(name) { const [k, room, share = 0.25, door, at] = name.split(':'), v = k === 'flooded' && vessel(room); if (!v) return null; const w = Number(share), z = at ? Number(at) : v.mid; return () => ({ h: [[1, room, z, 1.25, 0.35, 1, 'l']], w: { [room]: w }, f: { [room]: 7000 }, ...(door ? { d: { [door]: 2 } } : {}), tr: r3(0.0012 * v.mid * w * 4), li: r3(0.03 * Math.min(1, w * 4)), wt: Math.round(w * v.holds) }); }
// Machines in any state: 'broken:cruise.3=3,table=1' (3 destroyed when nothing is said). They broke at 0 seconds
function broken(name) { if (!name.startsWith('broken:')) return null; const p = Object.fromEntries(name.slice(7).split(',').map((q) => { const [id, s = 3] = q.split('='); return [id, Number(s)]; })); return () => ({ p }); }
/** The boat of the snapshot with a scene laid over it. Trim and list are part of its angles, as the rules will send them */
export function tried(me, name, t = 30) { const f = SCENES[name] ?? flooded(name) ?? broken(name); if (!f) throw new Error(`No such scene: ${name}. There are ${Object.keys(SCENES).join(', ')}`); if (t < 0) return me; /* before the hit */ const dm = f(t); return { ...me, dm, p: (me?.p ?? 0) + (dm.tr ?? 0), r: (me?.r ?? 0) + (dm.li ?? 0) }; }
