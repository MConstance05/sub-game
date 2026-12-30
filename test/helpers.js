// What most tests need. New tests take it from here; older ones have their own copies, and change over when somebody works on them anyway.
import { Game } from '../src/sim/game.js';
import { Room } from '../src/sim/room.js';
import { Slimmer, Filler } from '../src/net/slim.js';

export const DT = 1 / 30;
// Chance that comes out the same every time (mulberry32)
export const seeded = (a = 1) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Open water of the same depth everywhere
export const sea = (depth = 400) => ({ heightAt: () => -depth, lineBlocked: () => false, hit: () => null });

// Two submarines on open water, `far` metres apart, on the way: a (south, heading north) and b. Without ships and animals unless asked for
export function duel({ far = 1000, terrain = sea(), seed = 1, ...more } = {}) {
  const g = new Game({ players: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }], terrain, random: seeded(seed), ...more }), a = g.subs.get('a'), b = g.subs.get('b'); g.time = 1; g.traffic.length = 0;
  Object.assign(a, { x: 0, z: far / 2, y: -15, orderY: -15, hdg: 0, v: 0, thr: 1 }); Object.assign(b, { x: 0, z: -far / 2, y: -15, orderY: -15, hdg: 0, v: 0, thr: 1 });
  return { g, a, b };
}
// Plays on for so many seconds and returns the news of that time
export function run(g, seconds, each) { const ev = []; for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(i * DT); g.tick(DT); ev.push(...g.takeEvents().map((e) => e.ev)); } return ev; }

// What arrives at a player: through the same packing as in a match, and as text. `look()` gives the next snapshot
export function receiver(g, id) { const slim = new Slimmer(), fill = new Filler(); return () => fill.fill(JSON.parse(JSON.stringify(slim.pack(g.snapshotFor(id))))); }

// A room with `n` players whose match is moved by hand with run(), not by the clock
export function room(n = 1, make = (...a) => new Room(...a)) {
  const r = make('TEST', () => {}), got = [], conns = Array.from({ length: n }, (_, i) => ({ open: true, busy: false, send: (m) => got.push({ to: i, ...m }), close() { this.open = false; } }));
  conns.forEach((c, i) => r.add(c, `P${i}`));
  return {
    r, got, conns, ids: conns.map((c) => c.player.id), last: (t) => got.filter((m) => m.t === t).at(-1), say: (i, m) => r.handle(conns[i].player, m),
    start() { for (const p of r.players) r.handle(p, { t: 'ready', on: true, rev: r.rev }); r.handle(conns[0].player, { t: 'start' }); clearInterval(r.timer); return r.game; },
    run(seconds) { clearInterval(r.timer); for (let i = 0; i < Math.round(seconds / DT) && r.game; i++) { r.step(DT); if (i % 2 === 0 && r.game) r.sendSnapshots(); } },
    end() { r.stop(); for (const p of r.players) clearTimeout(p.dropTimer); },
  };
}
