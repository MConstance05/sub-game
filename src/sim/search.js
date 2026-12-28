// How the computer's boats look for the players when they fight as one side. Each sets out in its own time and works through the map piece by piece, a
// different piece than the others. They go by nothing but what they heard themselves: only the last place where one of them heard somebody is worth a look.
// Not on the smallest map (WORLD.far is 0), where everybody hears everybody from the start.
import { PRACTICE, WORLD } from './constants.js';

const S = PRACTICE.search;
export function nextGoal(g, s) {
  const crew = g.targets.map((t) => g.subs.get(t.id)).filter(Boolean), i = Math.max(0, crew.indexOf(s)), n = Math.max(3, crew.length);
  s.setOut ??= g.time + (i + g.random()) * S.stagger * WORLD.wide; // one after the other
  if (g.time < s.setOut) return null;
  // Where it lost somebody, unless another one is on its way there
  let last = null; for (const [id, c] of g.contacts.get(s.id)) if (c.heard && !g.sameSide(id, s.id) && g.subs.get(id)?.alive && c.heard.at > (s.looked ?? -1e9) && g.time - c.heard.at < S.remember && c.heard.at > (last?.at ?? -1e9)) last = c.heard;
  if (last) {
    s.looked = last.at;
    if (!crew.some((o) => o !== s && o.alive && o.goal?.trail && Math.hypot(o.goal.x - last.x, o.goal.z - last.z) < S.alone)) return (s.goal = { x: last.x, z: last.z, trail: true });
  }
  if (s.goal && Math.hypot(s.goal.x - s.x, s.goal.z - s.z) > 300 && g.time < (s.giveUp ?? Infinity)) return s.goal;
  s.beat = (s.beat ?? i) + 1; s.giveUp = g.time + S.patience * Math.max(1, WORLD.wide);
  for (let k = 0; k < 20; k++) { // somewhere a submarine could be, in the next piece
    const a = ((s.beat + g.random()) / n) * Math.PI * 2, r = Math.sqrt(g.random()) * WORLD.battleRadius * S.reach; s.goal = { x: Math.sin(a) * r, z: -Math.cos(a) * r };
    if (g.openWater(s.goal.x, s.goal.z)) break;
  }
  return s.goal;
}
