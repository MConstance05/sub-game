// What sending in pieces costs the host and the guest: time and bytes for messages of real sizes. One processor core, no browser.
//   node tools/assess/pieces-cost.mjs
import { Cutter, Joiner } from '../../src/net/pieces.js';
import { Slimmer } from '../../src/net/slim.js';
import { Game } from '../../src/sim/game.js';
import { buildTerrain } from '../../src/sim/terrain.js';
const g = new Game({ players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' })), terrain: buildTerrain('large'), practice: true, ffa: true, traffic: true, war: 3, targets: [], sweeps: false }); for (let i = 0; i < 90; i++) { g.tick(1 / 30); g.takeEvents(); }
const one = new Slimmer().pack(JSON.parse(JSON.stringify(g.snapshotFor(null)))), key = Object.keys(one).filter((k) => Array.isArray(one[k]) && one[k].length).sort((a, b) => JSON.stringify(one[b]).length - JSON.stringify(one[a]).length)[0];
const make = (size) => { const m = structuredClone(one), had = JSON.stringify(m).length, item = m[key][0], n = Math.max(0, Math.ceil((size - had) / (JSON.stringify(item).length + 1))); for (let i = 0; i < n; i++) m[key].push({ ...item, i: 1000 + i }); return m; };
const bytes = (m) => Buffer.byteLength(JSON.stringify(m)), time = (f, n = 3000) => { for (let i = 0; i < 300; i++) f(); const t = performance.now(); for (let i = 0; i < n; i++) f(); return ((performance.now() - t) / n) * 1000; };
const rows = []; for (const [name, m] of [['an order from a guest', { t: 'in', thr: 3, rud: 0, dive: 0, scan: 0 }], ...[0, 8000, 14_500, 18_000, 60_000, 200_000].map((s) => [s ? 'snapshot' : 'whole snapshot, standard match', make(s)])]) {
  const c = new Cutter(), parts = c.cut(m), sent = parts.reduce((s, p) => s + bytes(p), 0), j = new Joiner(); let k = 1; const again = parts.map((p) => ({ ...p }));
  rows.push({ message: name, bytes: bytes(m), pieces: parts.length, 'more bytes': `${(100 * (sent / bytes(m) - 1)).toFixed(1)}%`, 'cutting µs': +time(() => c.cut(m)).toFixed(1), 'joining µs': +time(() => { k++; for (const p of again) { if (p.t === 'part') p.id = k; j.take(p, 0); } }).toFixed(1), 'just writing it as text µs': +time(() => JSON.stringify(m)).toFixed(1) });
}
console.table(rows);
