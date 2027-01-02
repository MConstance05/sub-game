// A round between submarines that each carry a loadout of their own, without changing the rules of the game: the game knows one loadout for
// everybody, so this hands it another one for each boat while that boat is fitted out. Only for measuring; the public game never loads it.
import { Game } from '../../src/sim/game.js';
import { LOADOUT } from '../../src/sim/rules.js';
import { PODS, WARSHIP } from '../../src/sim/constants.js';
import { buildTerrain } from '../../src/sim/terrain.js';
import { Skipper } from './skipper.js';

export const seeded = (a = 1) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30, ZERO = Object.fromEntries(LOADOUT.map(([k]) => [k, 0]));
let kits = {}; export const fit = (k) => { kits = k; };
export class Arena extends Game {
  addSub(id, ...more) { this.loadout = kits[id]; return super.addSub(id, ...more); }
  // What took how much off whose hull. The news of a hit calls every missile a missile and every torpedo a torpedo, so it is written down here, by the weapon itself
  strike(s, damage, by, cause, flood, at) {
    const k = cause === 'missile' ? (at.hyper ? 'hyper' : at.capsule ? 'tomahawk' : 'missile') : cause === 'torpedo' ? (at.nuke ? 'nuketorp' : at.fast ? 'needle' : at.harm ? (at.harm === WARSHIP.torpedo.harm ? 'ship' : 'heli') : 'torpedo') : cause === 'hellfire' ? 'heli' : cause;
    (this.book ??= []).push([by, s.id, k, Math.min(damage, Math.max(0, s.hull))]); super.strike(s, damage, by, cause, flood, at);
  }
}
const grounds = new Map();
export const ground = (map, layout) => { const k = `${map}/${layout}`; if (!grounds.has(k)) grounds.set(k, buildTerrain(map)); const t = grounds.get(k); t.use(map, layout); return t; };
export const podOf = (kit) => Math.max(0, PODS.findIndex((k) => kit[k] > 0)); // one load for the launcher, the first that it has

// kits: [{ torpedo: 8, decoy: 6, … , scan, plane, heli, jet: 1 }]. Gives back who won (index, or null), why, how long it took and what each did with what it had
export function play(list, { seed = 1, map = 'medium', layout = 'classic', habit = 'mixed', habits = null, skill = 0.85, war = 0, limit } = {}) {
  const random = seeded(seed), ids = list.map((_, i) => `p${i}`), terrain = ground(map, layout);
  kits = Object.fromEntries(list.map((k, i) => [ids[i], { ...ZERO, ...k }]));
  const g = new Arena({ players: ids.map((id, i) => ({ id, name: id, pod: podOf(list[i]) })), terrain, random, traffic: true, war, loadout: kits.p0, ...(limit && { limit }) });
  const skippers = ids.map((id, i) => new Skipper(g, id, kits[id], { habit: habits?.[i] ?? habit, skill, random: seeded(seed * 7919 + i) }));
  const stats = ids.map(() => ({ hurt: {}, hits: {}, taken: 0, kills: {}, left: null })), at = (id) => stats[ids.indexOf(id)];
  while (!g.over && g.time < 1300) {
    for (const s of skippers) s.step(DT);
    g.tick(DT);
    for (const [by, to, k, d] of g.book ?? []) { const q = at(by); if (q && by !== to) { q.hurt[k] = (q.hurt[k] ?? 0) + d; q.hits[k] = (q.hits[k] ?? 0) + 1; } } g.book = [];
    for (const { ev } of g.takeEvents()) {
      if (ev.e === 'sunk' && at(ev.by)) { const q = at(ev.by); q.kills[ev.k] = (q.kills[ev.k] ?? 0) + 1; }
      for (const s of skippers) s.hear(ev);
    }
  }
  const won = g.over?.winner ? ids.indexOf(g.over.winner) : null;
  return { won, why: g.over?.reason ?? 'stuck', time: Math.round(g.time), hull: ids.map((id) => Math.round(g.subs.get(id).hull)), stats, fired: skippers.map((s) => s.fired) };
}
