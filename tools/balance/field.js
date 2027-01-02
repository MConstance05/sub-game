// Many different loadouts against each other, to work out afterwards what each thing in them is worth (worth.py). Writes one line for every round
// node tools/balance/field.js <rounds> <first seed> <file> [habit]
import { appendFileSync } from 'node:fs';
import { rounds, stop } from './pool.js';
import { seeded } from './arena.js';
import { PRICE, LEAST, fits, costOf, BUDGET } from './prices.js';
const [n, seed, file, habit = 'mixed'] = process.argv.slice(2), N = Number(n), S = Number(seed), r = seeded(S + 17), keys = Object.keys(PRICE);
// A few kinds of things, each with a taste for it, until the points are gone
export function anyKit() {
  const kit = { ...LEAST }, liked = keys.filter((k) => r() < (['torpedo', 'decoy', 'needle', 'missile'].includes(k) ? 0.7 : 0.33)).map((k) => [k, 0.3 + r()]), all = BUDGET * (0.85 + 0.25 * r());
  for (let i = 0, miss = 0; i < 300 && miss < 25; i++) { const sum = liked.reduce((a, [, w]) => a + w, 0); let q = r() * sum; const k = (liked.find(([, w]) => (q -= w) <= 0) ?? ['torpedo'])[0], next = { ...kit, [k]: (kit[k] ?? 0) + PRICE[k][1] }; if (fits(next) && costOf(next) <= all) kit[k] = next[k]; else miss++; }
  return kit;
}
await Promise.all(Array.from({ length: N }, async (_, i) => { const a = anyKit(), b = anyKit(), q = await rounds([a, b], 1, { seed: S + i, layout: ['classic', 'classic', 'trenches', 'dropoff', 'islands'][i % 5], habit }); appendFileSync(file, `${JSON.stringify({ a, b, s: q.score[0], t: Math.round(q.time), fa: q.fired[0], fb: q.fired[1], ha: q.hurt[0], hb: q.hurt[1] })}\n`); }));
stop();
