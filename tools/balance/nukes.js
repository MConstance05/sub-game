// How dangerous are several SLBMs at once? A boat orders them at the place where another one is heading, spread out over where it may be when they come down.
// The other one sails as usual and gets out of the way as soon as it hears a launch. node tools/balance/nukes.js
import { Arena, fit, ground, seeded } from './arena.js';
import { Skipper } from './skipper.js';
import { LOADOUT } from '../../src/sim/rules.js';
const DT = 1 / 30, zero = Object.fromEntries(LOADOUT.map(([k]) => [k, 0])), N = Number(process.argv[2]) || 60;
for (const [up, down, skill] of [[1, 0, 1], [0, 1, 1], [1, 1, 1], [2, 2, 1], [4, 4, 1], [8, 8, 1], [1, 0, 0], [0, 1, 0], [1, 1, 0]]) {
  let sunk = 0, hull = 0; for (let k = 1; k <= N; k++) {
    const r = seeded(k * 31), terrain = ground('medium', 'classic'); fit({ a: { ...zero, icbm: up, deep: down }, b: { ...zero } });
    const g = new Arena({ players: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }], terrain, random: r, loadout: zero, limit: Infinity }), a = g.subs.get('a'), b = g.subs.get('b'), q = new Skipper(g, 'b', { ...zero }, { habit: 'mixed', skill, random: seeded(k) });
    const go = (s) => { while (g.time < s) { q.step(DT); q.pingAt = 99; a.hull = 100; a.thr = 1; a.orderY = -20; g.tick(DT); for (const { ev } of g.takeEvents()) q.hear(ev); } };
    go(40); let n = 0; for (let i = 0; i < Math.max(up, down); i++) for (const deep of [false, true]) if (i < (deep ? down : up)) { const t = 52, c = Math.max(up, down), w = c > 1 ? (i / c) * 6.283 : 0, R = c > 1 ? (c > 4 ? 480 : 330) : 0, p = { x: b.x + Math.sin(b.hdg) * b.v * t * 0.6 + Math.sin(w) * R, z: b.z - Math.cos(b.hdg) * b.v * t * 0.6 + Math.cos(w) * R }; g.fireIcbm(a, { ...p, deep, ...(deep && { burst: 120 }) }, n++); }
    go(140); hull += 100 - b.hull; sunk += !b.alive;
  } console.log(`${up} surface + ${down} deep, ${skill ? 'warned' : 'asleep'}: hull lost ${(hull / N).toFixed(0)}, sunk ${Math.round((100 * sunk) / N)}%`);
}
