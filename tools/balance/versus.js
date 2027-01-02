// The example loadouts, each against each: how often the one in the row beats the one in the column. node tools/balance/versus.js 120 [habit] [map]
import { rounds, stop } from './pool.js';
import { EXAMPLES, costOf, fits } from './prices.js';
const N = Number(process.argv[2]) || 120, habit = process.argv[3] ?? 'mixed', map = process.argv[4] ?? 'medium', names = Object.keys(EXAMPLES), T = names.map(() => names.map(() => null)), used = names.map(() => ({}));
for (const k of names) console.log(k, costOf(EXAMPLES[k]), fits(EXAMPLES[k]) ? '' : 'DOES NOT FIT');
await Promise.all(names.flatMap((a, i) => names.slice(i + 1).map(async (b, n) => { const j = i + 1 + n, r = await rounds([EXAMPLES[a], EXAMPLES[b]], N, { habit, map, seed: 5000 }); T[i][j] = r.score[0]; T[j][i] = r.score[1]; for (const [x, q] of [[i, 0], [j, 1]]) for (const k in r.fired[q]) used[x][k] = (used[x][k] ?? 0) + r.fired[q][k] / N / (names.length - 1); })));
names.forEach((a, i) => { const row = T[i].filter((v) => v !== null); console.log(a.padEnd(16), (100 * row.reduce((p, v) => p + v, 0) / row.length).toFixed(1).padStart(5), '|', T[i].map((v) => (v === null ? ' --' : String(Math.round(100 * v)).padStart(3))).join(' '), '|', Object.entries(used[i]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' ')); });
stop();
