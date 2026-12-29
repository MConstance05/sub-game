// How the match rules scale: more and more of one thing in a match, and how long one rule step and one snapshot take.
// No drawing and no browser: the same code as the host's worker, in Node. One processor core.
//   node tools/assess/sim-scale.mjs [--seconds 4] [--only subs,torpedoes]
// Numbers above the game's own limits (rules.js) are put in from outside; the game never makes them by itself.
import { Game } from '../../src/sim/game.js';
import { buildTerrain } from '../../src/sim/terrain.js';
import { Slimmer } from '../../src/net/slim.js';
import { FLEET } from '../../src/sim/rules.js';
import { callJet } from '../../src/sim/jet.js';

const arg = (k, or) => { const i = process.argv.indexOf('--' + k); return i < 0 ? or : process.argv[i + 1]; };
const seconds = Number(arg('seconds', 4)), only = arg('only', '')?.split(',').filter(Boolean);
const terrain = buildTerrain('large'); terrain.use('large', 'classic');
const seeded = (q) => () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
const at = (list, k) => { const q = [...list].sort((a, b) => a - b); return q[Math.min(q.length - 1, Math.floor(q.length * k))] ?? 0; };
const mean = (q) => q.reduce((a, b) => a + b, 0) / (q.length || 1);
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' }));
const bots = (n) => Array.from({ length: n }, (_, i) => ({ id: `enemy-${i}`, name: `E${i}`, color: '#fff', distance: 1500, captain: ['hunter', 'ghost', 'gunner', 'trapper'][i % 4] }));

// Keeps up the number of one thing. `fill` is called before every step
function measure({ players = 4, targets = 0, war = 0, cargo = 0, fleet = null, warm = 3, fill = () => {} }) {
  const g = new Game({ players: people(players), terrain, random: seeded(5), practice: false, ffa: false, traffic: true, war, targets: bots(targets), cargo, limit: Infinity, sweeps: false, fleet: { ...FLEET.usual, count: 0, ...fleet } });
  g.time = 0; g.hurt = () => {}; g.checkOver = () => {}; // nobody goes down, so that the number stays the same
  const ids = [...g.subs.keys()].filter((k) => k.startsWith('p')), slims = ids.map(() => new Slimmer()), tick = [], snap = [], bytes = [], whole = []; let events = 0;
  const steps = Math.round((warm + seconds) * 30);
  for (let i = 0; i < steps; i++) {
    fill(g, i); const a = performance.now(); g.tick(1 / 30); const b = performance.now(); const ev = g.takeEvents(); let c = 0;
    if (i % 3 !== 1) { const p = performance.now(); const packs = ids.map((id, k) => slims[k].pack(g.snapshotFor(id))); c = performance.now() - p; if (i >= warm * 30) { snap.push(c); bytes.push(mean(packs.map((q) => JSON.stringify(q).length))); if (i % 30 === 0) whole.push(JSON.stringify(g.snapshotFor(ids[0])).length); } }
    if (i >= warm * 30) { tick.push(b - a); events += JSON.stringify(ev).length; }
  }
  return { tick: mean(tick), tick99: at(tick, 0.99), snap: mean(snap), bytes: mean(bytes), whole: mean(whole), busy: (mean(tick) * 30 + mean(snap) * 20) / 10, up: (mean(bytes) * 20 * 8) / 1000 };
}

const sub = (g, i) => { const all = [...g.subs.values()]; return all[i % all.length]; };
const topUp = (list, n, make) => { for (let i = 0; g_len(list) < n && i < 60; i++) make(i); }; const g_len = (f) => f().length;
const torpedo = (g, i) => { const s = sub(g, i); Object.assign(s, { tubes: s.tubes.map(() => 0), load: 0, swap: null }); g.fireTorpedo(s, { hdg: s.hdg + g.random() - 0.5, depth: 60 + g.random() * 80 }); };
const missile = (g, i) => { const s = sub(g, i), was = s.y; s.y = -10; Object.assign(s, { missiles: 8, missileCd: 0 }); for (const h of s.hatches) Object.assign(h, { empty: false }); g.fireMissile(s, { x: (g.random() - 0.5) * 6000, z: (g.random() - 0.5) * 6000, depth: 5 }); s.y = was; };
const mine = (g) => { const x = (g.random() - 0.5) * 7000, z = (g.random() - 0.5) * 7000, s = sub(g, g.nextId); Object.assign(s, { mines: 4, mineCd: 0 }); const at = [s.x, s.z]; const n = g.mines.length; g.dropMine(s); if (g.mines.length > n) Object.assign(g.mines.at(-1), { x, z, hold: 0, y: Math.max(-120, terrain.heightAt(x, z) + 8) }); void at; };
const jet = (g, i) => { const s = sub(g, i), y = s.y, m = s.mast, cd = s.jetCd; Object.assign(s, { mast: true, y: -5, jetCd: 0 }); const id = s.id, n = g.aircraft.length, hidden = g.aircraft; g.aircraft = hidden.filter((q) => q.owner !== id); callJet(g, s, { x: (g.random() - 0.5) * 5000, z: (g.random() - 0.5) * 5000, load: 'air' }); g.aircraft = [...hidden.filter((q) => q.owner === id), ...g.aircraft]; void n; Object.assign(s, { y, mast: m, jetCd: cd }); };

const TESTS = {
  baseline: [[0], () => ({ targets: 3, war: 1, cargo: 2 })],
  subs: [[2, 6, 12, 24, 48], (n) => ({ targets: n })],
  destroyers: [[0, 1, 3, 6, 12, 24], (n) => ({ targets: 2, war: n })],
  cargo: [[0, 4, 12, 24], (n) => ({ targets: 2, cargo: n })],
  carriers: [[0, 1, 2, 4], (n) => ({ targets: 2, fleet: { count: n, jets: 12, helis: 6, escorts: 3 }, warm: 60 })],
  torpedoes: [[0, 25, 50, 100, 200, 400], (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => g.torpedoes, n, (i) => torpedo(g, i)) })],
  missiles: [[0, 25, 50, 100, 200, 400], (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => g.missiles, n, (i) => missile(g, i)) })],
  mines: [[0, 25, 50, 100, 200, 400], (n) => ({ targets: 6, fill: (g) => topUp(() => g.mines, n, () => mine(g)) })],
  jets: [[0, 6, 12, 24, 48], (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => g.aircraft.filter((q) => q.kind === 'jet'), n, (i) => jet(g, i)) })],
  mixed: [[1, 2, 4, 8], (k) => ({ targets: 6 * k, war: 3 * k, cargo: 4 * k, warm: 6, fill: (g) => { topUp(() => g.torpedoes, 20 * k, (i) => torpedo(g, i)); topUp(() => g.missiles, 20 * k, (i) => missile(g, i)); topUp(() => g.mines, 20 * k, () => mine(g)); topUp(() => g.aircraft.filter((q) => q.kind === 'jet'), 6 * k, (i) => jet(g, i)); } })],
};
measure({ targets: 6, war: 2 }); // lets the compiler warm up
console.log('| What | How many | Step, ms | Slowest 1% | 4 snapshots, ms | One core busy, % | Snapshot, bytes | Whole one, bytes | To each player, kbit/s |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const [name, [counts, make]] of Object.entries(TESTS)) {
  if (only.length && !only.includes(name)) continue;
  for (const n of counts) {
    try { const r = measure(make(n)); console.log(`| ${name} | ${n} | ${r.tick.toFixed(3)} | ${r.tick99.toFixed(3)} | ${r.snap.toFixed(3)} | ${r.busy.toFixed(1)} | ${Math.round(r.bytes)} | ${Math.round(r.whole)} | ${Math.round(r.up)} |`); } catch (e) { console.log(`| ${name} | ${n} | failed: ${e.message} |`, e.stack.split('\n')[1]); }
  }
}
