// Whole matches worked out beforehand by the game's own rules, in Node: the list of messages the host would have sent. src/bench.js plays such a list
// (takeOver({ told })), so a new fight to measure needs no change to the game. Same seed, same match.
//
// A match: { about, map, layout, seed, rules, before, seconds, act(g, me, t, tools) }. `before` seconds pass unseen first, so that aircraft are up and ships are spread out.
// act is called before every step. Nobody sinks the player: the pictures are taken from there.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const seeded = (q) => () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
export const load = (root, file) => import(pathToFileURL(path.join(root, file)).href);
const every = (t, s) => Math.floor(t * 30) % Math.round(s * 30) === 0;

export const MATCHES = {
  typical: {
    about: 'A standard match against three computer captains, with a destroyer and two cargo ships. Nobody helps it along', map: 'medium', seed: 11, before: 20, seconds: 60, rules: {},
    act(g, me, t, { act }) { if (every(t, 9)) act({ a: 'torpedo', hdg: me.hdg + 0.2, depth: 60 }); if (every(t, 14)) act({ a: 'decoy' }); if (every(t, 20)) act({ a: 'ping' }); },
  },
  most: {
    about: 'The fullest match the lobby allows: six captains, three destroyers, four cargo ships, two full carrier groups and the orbital ship, all against all, on the largest map. Weapons are fired as fast as the rules allow',
    map: 'large', seed: 29, before: 150, seconds: 30,
    rules: { bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], sides: 'ffa', warships: 3, cargo: 4, orbital: true, most: true, full: true, loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } },
    start(g, me) { const c = g.traffic.find((q) => q.cls === 'carrier'); if (c) Object.assign(me, { x: c.x + 330, z: c.z + 120, y: -10, orderY: -10 }); },
    act(g, me, t, { act, near }) { const w = t / 10; act({ a: 'missile', x: near(me.x + Math.sin(w) * 1500), z: near(me.z + Math.cos(w) * 1500), depth: 5 }); if (every(t, 1.5)) act({ a: 'torpedo', hdg: w, depth: 60 }); },
  },
  decks: {
    about: 'Two full carriers beside each other, their decks at work, the player between them', map: 'large', seed: 29, before: 195, seconds: 72, rules: { bots: ['gunner', 'gunner'], sides: 'team', warships: 0, cargo: 0, fleet: { count: 2, jets: 99, helis: 99, escorts: 0, side: 'players', rearm: 60, skill: 'fierce' } },
    start(g, me) { const [a, b] = g.traffic.filter((q) => q.cls === 'carrier'); Object.assign(b, { x: a.x + Math.cos(a.hdg) * 480, z: a.z + Math.sin(a.hdg) * 480, hdg: a.hdg }); this.pair = [a, b]; },
    act(g, me) { const [a, b] = this.pair, s = Math.sin(a.hdg), c = Math.cos(a.hdg); Object.assign(me, { x: (a.x + b.x) / 2 - s * 0, z: (a.z + b.z) / 2 - c * 0, hdg: a.hdg }); },
  },
  sinkone: {
    about: 'One destroyer is hit by two torpedoes, breaks and goes down', map: 'medium', seed: 5, before: 6, seconds: 40, rules: { bots: ['ghost'], warships: 1, cargo: 0 },
    start(g, me) { me.y = me.orderY = -8; for (const q of g.traffic) if (q.war) Object.assign(q, { x: me.x, z: me.z - 220, v: 4 }); },
    act(g, me, t, { once, hit }) { const q = g.traffic.find((s) => s.war); if (q) { once(2, () => hit(q, 7, -3, 4, 'torpedo')); once(4, () => hit(q, 7, -3, -6, 'torpedo')); once(6, () => hit(q, 7, -3, 20, 'torpedo')); } },
  },
  sinkmany: {
    about: 'Three destroyers and four cargo ships sink at the same time, close together', map: 'medium', seed: 5, before: 6, seconds: 40, rules: { bots: ['ghost'], warships: 3, cargo: 4 },
    start(g, me) { me.y = me.orderY = -8; g.traffic.filter((q) => q.kind === 'ship').forEach((q, i) => Object.assign(q, { x: me.x + (i % 4) * 230 - 345, z: me.z - 250 - Math.floor(i / 4) * 260, v: 3 })); },
    act(g, me, t, { once, hit }) { g.traffic.filter((q) => q.kind === 'ship').forEach((q, i) => { const a = 1 + i * 0.7; once(a, () => hit(q, 9, -3, 6, 'torpedo')); once(a + 2, () => hit(q, 9, -3, -8, 'torpedo')); once(a + 4, () => hit(q, 0, 8, 20, 'missile')); once(a + 5, () => hit(q, -9, -3, 30, 'torpedo')); }); },
  },
};

// Plays it and returns the messages: [seconds, message]
export async function play(root, name, { seconds } = {}) {
  root = process.env.RULES_FROM || root; const M = MATCHES[name]; if (!M) throw new Error(`No match called ${name}. There are: ${Object.keys(MATCHES).join(' ')}`);
  const [{ Room }, R, { Filler }, { hitShip }] = await Promise.all(['src/sim/room.js', 'src/sim/rules.js', 'src/net/slim.js', 'src/sim/shipwreck.js'].map((f) => load(root, f)));
  const chance = Math.random; Math.random = seeded(M.seed);
  try {
    const list = [], filler = new Filler(); let now = -1, room = null;
    const conn = { open: true, close() {}, send(m) { m = structuredClone(m); const whole = m.t === 's' ? filler.fill(m) : m; if (now >= 0 || !['s', 'ev'].includes(m.t)) list.push([Math.max(now, 0), whole]); } };
    room = new Room('PERF', () => {}); room.add(conn, 'Bench'); const p = room.players[0], { most, ...rules } = M.rules;
    room.handle(p, { t: 'map', map: M.map });
    room.handle(p, { t: 'rules', rules: { ...R.START, ends: false, ...rules, ...(most && { fleet: { ...R.FLEET.most, side: 'all', rearm: 60, skill: 'fierce' } }) } });
    room.handle(p, { t: 'start' }); clearInterval(room.timer);
    const g = room.game, me = g.subs.get(p.id), done = new Set(); g.time = 0; M.start?.(g, me);
    const tools = {
      act: (o) => g.action(p.id, o), near: (v) => Math.max(-3900, Math.min(3900, v)),
      hit(q, x, y, z, kind) { const a = Math.sin(q.hdg), b = Math.cos(q.hdg); hitShip(g, q, { x: q.x + x * b - z * a, y, z: q.z + x * a + z * b, k: kind }, kind, 'none'); },
      once(t, f) { if (now >= t && !done.has(t)) { done.add(t); f(); } },
    };
    for (let i = -Math.round(M.before * 30); i < 30 * (seconds ?? M.seconds); i++) {
      now = i / 30; if (now >= 0) M.act?.(g, me, now, tools);
      g.over = null; me.alive = true; me.hull = 100; me.flood = 0; if (now < 0) { me.y = me.orderY; me.v = 0; }
      room.step(1 / 30); if (i % 3 !== 1) room.sendSnapshots();
    }
    clearInterval(room.timer); room.game = null; return list;
  } finally { Math.random = chance; }
}
