// Looks for a loadout within the budget that beats all the examples: many at random, few rounds each, and the better half goes on to more. node tools/balance/search.js 96 [habit]
import { rounds, stop } from './pool.js';
import { seeded } from './arena.js';
import { EXAMPLES, PRICE, LEAST, costOf, fits, BUDGET } from './prices.js';
const habit = process.argv[3] ?? 'mixed', r = seeded(Number(process.argv[4]) || 5), keys = Object.keys(PRICE), foes = Object.values(EXAMPLES);
function any() { // one to five kinds of things on top of the least
  const kit = { ...LEAST }, liked = Array.from({ length: 1 + Math.floor(r() * 5) }, () => [keys[Math.floor(r() * keys.length)], 0.2 + r()]); liked.push(['torpedo', 0.3 * r()], ['decoy', 0.2 * r()]);
  for (let i = 0; i < 500; i++) { let q = r() * liked.reduce((a, [, w]) => a + w, 0); const k = (liked.find(([, w]) => (q -= w) <= 0) ?? liked[0])[0], next = { ...kit, [k]: (kit[k] ?? 0) + PRICE[k][1] }; if (fits(next) && costOf(next) <= BUDGET) kit[k] = next[k]; }
  return kit;
}
let all = [{ torpedo: 24, decoy: 18 }, { torpedo: 4, needle: 24, decoy: 10 }, { torpedo: 24, needle: 6, decoy: 6 }, { torpedo: 12, missile: 12, decoy: 8, anti: 5 }, ...Array.from({ length: Number(process.argv[2]) || 96 }, any)].map((kit) => ({ kit, s: 0, n: 0 })), from = 90000;
for (const n of [3, 6, 15, 40]) {
  await Promise.all(all.map(async (c) => { const q = await Promise.all(foes.map((f, i) => rounds([c.kit, f], n, { habit, seed: from + i * 100 }))); c.s += q.reduce((a, x) => a + x.score[0] * n, 0); c.n += n * foes.length; }));
  from += 5000; all.sort((a, b) => b.s / b.n - a.s / a.n); if (n < 40) all = all.slice(0, Math.max(6, Math.ceil(all.length / 3.3)));
  console.log(`-- after ${n}`); for (const c of all.slice(0, 8)) console.log((100 * c.s / c.n).toFixed(1), c.n, costOf(c.kit), JSON.stringify(c.kit));
}
stop();
