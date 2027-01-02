// Keeps people out of what is modelled in the finished rooms. The plain blocks of src/dev/boats/next.js stop most of it; where a model reaches further into the way than they do,
// this finds it and writes small blocks for it. Run it after building a room:
//   node tools/boat/clear.mjs            looks, and says where a model stands more than 15 cm in somebody who can get there
//   node tools/boat/clear.mjs --write    writes src/dev/aboard/solids.json and says whether everything can still be reached
import fs from 'node:fs'; import next from '../../src/dev/boats/next.js'; import { bodyOf, reach } from '../../src/dev/boats/fit.js'; import { unpack } from '../../src/dev/aboard/read.js';
const args = process.argv.slice(2), write = args.includes('--write'), only = args.filter((a) => !a.startsWith('--')), dir = new URL('../../src/assets/aboard/', import.meta.url), to = new URL('../../src/dev/aboard/solids.json', import.meta.url);
// STEP: over sills and plates lower than this one steps
// the leaves of the watertight doors move; who walks is stopped by the doors of next.js
const TALL = 1.92, STEP = 0.26, FLOORS = [...new Set(next.floors.map((f) => f.y))], LOOSE = /^(torpedo|strap|cradle|shaft|curtain|leaf\.stall|door\.|back\.)/, key = (y, a, b) => `${y} ${a} ${b}`, had = fs.existsSync(to) ? JSON.parse(fs.readFileSync(to)) : {};
const run = reach(next, bodyOf(1.66)), free = new Map(); for (const [x, y, z] of run.cells) free.set(key(y, Math.round(x * 10), Math.round(z * 10)), true);
const inWay = (y, x, z, h) => { const R = h > 1.5 ? 0.06 : 0.12; // overhead only the head counts, and it is narrower
  const a = Math.round(x * 10), b = Math.round(z * 10); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (free.has(key(y, a + i, b + j)) && Math.hypot(x - (a + i) / 10, z - (b + j) / 10) < R) return true; return false; };
const all = {};
for (const f of fs.readdirSync(dir).filter((f) => /^(?!hull).*\.bin$/.test(f))) {
  const name = f.slice(0, -4); if (only.length && !only.includes(name)) { if (had[name]) all[name] = had[name]; continue; }
  const d = await unpack(`data:application/octet-stream;base64,${fs.readFileSync(new URL(f, dir)).toString('base64')}`), P = d.a.position.array, I = d.a.index.array, skip = new Uint8Array(I.length / 3), columns = new Map();
  for (const [n, q] of Object.entries(d.parts ?? {})) if (LOOSE.test(n)) for (const [s, c] of q) { skip.fill(1, s / 3, (s + c) / 3); }
  for (let t = 0; t < I.length / 3; t++) if (!skip[t]) {
    const [a, b, c] = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; }), long = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])), low = Math.min(a[1], b[1], c[1]), high = Math.max(a[1], b[1], c[1]);
    if (!FLOORS.some((y) => high > y + STEP && low < y + TALL)) continue; const n = Math.min(60, Math.ceil(long / 0.05)); // points all over each triangle, so that a smooth wall without corners counts as well
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = a[0] * w + b[0] * u + c[0] * v, y = a[1] * w + b[1] * u + c[1] * v, z = a[2] * w + b[2] * u + c[2] * v; for (const fl of FLOORS) { const h = y - fl; if (h < STEP || h > TALL - 0.05 || !inWay(fl, x, z, h)) continue; const k = key(fl, Math.floor(x * 10), Math.floor(z * 10)), q = columns.get(k) ?? columns.set(k, [9, 0, 99, -99, 99, -99]).get(k); q[0] = Math.min(q[0], h); q[1] = Math.max(q[1], h); q[2] = Math.min(q[2], x); q[3] = Math.max(q[3], x); q[4] = Math.min(q[4], z); q[5] = Math.max(q[5], z); } }
  }
  // Columns of 10 cm side by side become one block
  const blocks = []; for (const y of FLOORS) { const left = new Map([...columns].filter(([k]) => +k.split(' ')[0] === y).map(([k, v]) => [k.split(' ').slice(1).join(' '), v])); for (const k of [...left.keys()].sort((p, q) => { const [a, b] = p.split(' ').map(Number), [c, e] = q.split(' ').map(Number); return b - e || a - c; })) { if (!left.has(k)) continue; const [a, b] = k.split(' ').map(Number); let w = 1, l = 1; while (left.has(`${a + w} ${b}`)) w++; while ([...Array(w).keys()].every((i) => left.has(`${a + i} ${b + l}`))) l++; const e = [9, 0, 99, -99, 99, -99]; for (let i = 0; i < w; i++) for (let j = 0; j < l; j++) { const g = `${a + i} ${b + j}`; left.get(g).forEach((v, m) => { e[m] = m % 2 ? Math.max(e[m], v) : Math.min(e[m], v); }); left.delete(g); }
      blocks.push([(e[2] + e[3]) / 2, y + (e[0] + e[1]) / 2, (e[4] + e[5]) / 2, e[3] - e[2] + 0.01, e[1] - e[0] + 0.02, e[5] - e[4] + 0.01].map((v) => +v.toFixed(3))); } }
  if (name === 'bunks') blocks.splice(0, Infinity, ...blocks.filter((b) => Math.abs(b[1] + 0.352) > 0.02)); // the signs over the doors of the four toilets, 1.84 m up: who is taller ducks
  if (blocks.length) all[name] = blocks; console.log(name, blocks.length ? `${blocks.length} blocks, ${(columns.size / 100).toFixed(1)} m2` : 'clear');
}
if (write) {
  fs.writeFileSync(to, `{\n${Object.entries(all).map(([n, l]) => `"${n}": ${JSON.stringify(l)}`).join(',\n')}\n}\n`);
  const boat = { ...next, parts: [...next.parts, ...Object.values(all).flat().map((box, i) => ({ id: `solid.${i}`, box }))] };
  for (const h of [1.66, 1.79, 1.92]) { const was = reach(next, bodyOf(h)), now = reach(boat, bodyOf(h)); console.log(`${h} m: ${was.area.toFixed(0)} m2 before, ${now.area.toFixed(0)} now; lost:`, [...was.places.filter((p) => !now.places.includes(p)), ...next.ladders.filter((l) => !now.ladders.includes(l.id)).map((l) => `ladder ${l.id}`), ...next.posts.filter((p) => !now.near(...p.at, 0.8)).map((p) => `post ${p.id}`)].join(', ') || 'nothing'); }
}
