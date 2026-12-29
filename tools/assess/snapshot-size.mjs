// How large the messages to a player and to a spectator get in the fullest match the lobby allows, played by the computer's submarines.
// PeerJS refuses any single message of 16300 bytes or more on a JSON connection, and the game then treats the connection as lost.
//   node tools/assess/snapshot-size.mjs [--minutes 12] [--map large] [--seeds 3,11,29] [--salvo]
// --salvo: a host's own loadout without limits (which the lobby allows), and the four players fire cruise missiles as fast as the rules let them
import { Game } from '../../src/sim/game.js';
import { buildTerrain } from '../../src/sim/terrain.js';
import { Slimmer } from '../../src/net/slim.js';
import { botsOf, cleanRules, START } from '../../src/sim/rules.js';
const arg = (k, or) => { const i = process.argv.indexOf('--' + k); return i < 0 ? or : process.argv[i + 1]; }, minutes = Number(arg('minutes', 12)), map = arg('map', 'large');
const salvo = process.argv.includes('--salvo'), seeds = arg('seeds', '3,11,29').split(',').map(Number);
const seeded = (q) => () => { q = (q * 16807) % 2147483647; return q / 2147483647; }, terrain = buildTerrain(map); terrain.use(map, 'classic');
const rules = cleanRules({ ...START, bots: ['hunter', 'gunner', 'trapper', 'gunner', 'hunter', 'gunner'], sides: 'ffa', ends: false, warships: 3, cargo: 4, orbital: true, fleet: { count: 2, jets: 12, helis: 6, escorts: 3, side: 'all', rearm: 60, skill: 'fierce' }, ...(salvo && { full: true, loadout: { missile: -1, hyper: 0, icbm: 8, deep: 8, anti: -1, decoy: -1, torpedo: -1 } }) });
const LIMIT = 16300;
for (const seed of seeds) {
  const g = new Game({ players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' })), terrain, random: seeded(seed), practice: true, ffa: true, traffic: true, war: rules.warships, targets: botsOf(rules), cargo: rules.cargo, limit: Infinity, sweeps: false, orbital: true, fleet: rules.fleet, loadout: rules.full ? rules.loadout : null });
  g.time = 0; const views = { spectator: [null, new Slimmer()], player: ['p0', new Slimmer()] }, seen = { spectator: [], player: [] }, whole = { spectator: [], player: [] }, tick = [], snap = []; const most = {};
  for (let i = 0; i < minutes * 1800; i++) {
    if (salvo) for (let p = 0; p < 4; p++) { const q = g.subs.get(`p${p}`); if (!q.alive) continue; q.orderY = -12; q.hull = 100; const w = i / 300 + p * 1.6, far = 3000; g.action(q.id, { a: 'missile', x: Math.max(-3900, Math.min(3900, q.x + Math.sin(w) * far)), z: Math.max(-3900, Math.min(3900, q.z + Math.cos(w) * far)), depth: 5 }); if (i % 45 === 0) g.action(q.id, { a: 'torpedo', hdg: w, depth: 60 }); }
    const a = performance.now(); g.tick(1 / 30); tick.push(performance.now() - a); g.takeEvents();
    if (i % 3 === 1) continue;
    for (const k in views) { const [id, slim] = views[k], b = performance.now(), s = g.snapshotFor(id), m = slim.pack(s); snap.push(performance.now() - b); seen[k].push(Buffer.byteLength(JSON.stringify(m))); if (i % 30 === 0) whole[k].push(Buffer.byteLength(JSON.stringify(s))); }
    for (const k of ['missiles', 'torpedoes', 'aircraft', 'traffic', 'jetShots', 'mines', 'decoys']) most[k] = Math.max(most[k] ?? 0, g[k].length);
  }
  const mean = (q) => q.reduce((x, y) => x + y, 0) / q.length, top = (q) => q.reduce((x, y) => Math.max(x, y), 0), p99 = (q) => [...q].sort((x, y) => x - y)[Math.floor(q.length * 0.99)];
  for (const k in views) console.log(`seed ${seed} ${k.padEnd(9)}: usual message ${Math.round(mean(seen[k]))} B (99% ${p99(seen[k])}, largest ${top(seen[k])}), ${Math.round(mean(seen[k]) * 20 * 8 / 1000)} kbit/s; whole ${Math.round(mean(whole[k]))} B (largest ${top(whole[k])}), over the limit ${(100 * whole[k].filter((n) => n >= LIMIT).length / whole[k].length).toFixed(1)}% of the time`);
  console.log(`   step ${mean(tick).toFixed(3)} ms, 99% ${p99(tick).toFixed(3)}, slowest ${top(tick).toFixed(1)}; snapshot ${mean(snap).toFixed(3)} ms; most at once ${JSON.stringify(most)}`);
}
