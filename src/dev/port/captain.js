// A captain of the computer and the port: the same dock, the same queue and the same times as for a player. It goes there when its boat is badly hurt or has nothing left to fire, and nobody is after it
import { bearingTo, clamp, SUB, wrapAngle } from '../../sim/constants.js';
import { toWorld } from './site.js';
import { P } from './numbers.js';
import { portFor } from './rules.js';

const C = P.captain, deep = (g, x, z) => g.terrain.heightAt(x, z);
/** Nothing left that it could attack with. In a match where weapons come back by themselves that is never so */
const empty = (g, s) => !!(g.loadout || g.limited) && ![0, 1, 2, 3, 4, 5].some((k) => g.canLoad(s, k)) && !(s.missiles > 0 || s.hypers > 0 || s.icbms > 0 || s.deeps > 0);
const pursued = (g, s) => s.dodging || s.raid || s.deck || s.duck || s.shelter?.wait <= 0 || g.torpedoes.some((t) => !t.dead && t.target === s.id);
function threatened(g, s) { const all = g.contacts.get(s.id); return [...g.subs.values()].some((o) => { if (o === s || !o.alive || g.sameSide(o.id, s.id)) return false; const c = all.get(o.id); return c?.level > 0 && c.heard && Math.hypot(c.heard.x - s.x, c.heard.z - s.z) < C.shy; }); }
function wants(g, s) { const hurt = s.hull < (s.yard ? C.whole : C.hurt), out = empty(g, s); return (hurt || out) && !pursued(g, s) && !threatened(g, s); }

/** The way nearest to the one it wants that stays over water deep enough to float in */
function way(g, s, want) {
  const free = (a) => { for (let f = 60; f <= 360; f += 50) for (const v of [-30, 0, 30]) if (deep(g, s.x + Math.sin(a) * f + Math.cos(a) * v, s.z - Math.cos(a) * f + Math.sin(a) * v) > -18) return false; return true; };
  for (let k = 0; k < 20; k++) { const a = wrapAngle(want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.28); if (free(a)) return a; } return want;
}
export function captain(g, s, dt, order) {
  const p = portFor(g, s); if (s.berth) { s.yard = null; s.yardIn = 0; return; } if (s.backing > 0) return; s.yardIn = (s.yardIn ?? 0) - dt; if (s.yardIn <= 0) { s.yardIn = 2; s.yard = wants(g, s) ? { a: s.yard?.a } : null; } if (!s.yard || pursued(g, s)) return;
  const taken = p.who !== null || p.st !== 'open', gate = toWorld(p.at, taken ? C.off : P.wait, taken ? C.aside : 0), wide = toWorld(p.at, C.off, 0), [far, out] = [gate, wide].map((q) => Math.hypot(q.x - s.x, q.z - s.z)), fx = Math.sin(p.at.hdg), fz = -Math.cos(p.at.hdg);
  const before = (s.x - p.at.x) * fx + (s.z - p.at.z) * fz > P.wait - 60, goal = before || out < 150 ? gate : wide; s.goal = null; if (s.yardIn > 1.9 || s.yard.a === undefined) s.yard.a = way(g, s, bearingTo(s.x, s.z, goal.x, goal.z));
  s.course = s.yard.a; s.rudCmd = clamp(wrapAngle(s.course - s.hdg) * 2, -1, 1); let low = -1e9; for (let f = -60; f <= 240; f += 40) low = Math.max(low, deep(g, s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f));
  s.orderY = far < C.slow ? -SUB.surfaceDepth : Math.max(s.orderY > -C.deep && s.dmg?.touched ? s.orderY : -C.deep, clamp(low + 22, -C.deep, -SUB.surfaceDepth)); s.thr = taken && far < 250 ? 1 : far < C.slow ? 2 : 3; s.quietOn = false; if (s.arrayOn) g.cutArray(s);
  if (!taken && far < P.ask - 20 && !(s.askAt > g.time)) { s.askAt = g.time + 3; order(g, s, { a: 'port', do: 'ask', repair: s.hull < C.mends }); }
}
