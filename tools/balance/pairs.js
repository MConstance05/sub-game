// Single questions, such as what happens without decoys or with half the points. node tools/balance/pairs.js 300
import { rounds, stop, error } from './pool.js';
import { EXAMPLES, costOf } from './prices.js';
const N = Number(process.argv[2]) || 200, all = EXAMPLES['All-rounder'], hunt = EXAMPLES['Torpedo hunter'];
const ASK = {
  'hunter, no decoys': [{ ...hunt, decoy: 0 }, hunt], 'hunter, 4 decoys': [{ ...hunt, decoy: 4 }, hunt], 'hunter, 20 decoys': [{ ...hunt, decoy: 20 }, hunt],
  '500 points against 1,000': [{ torpedo: 6, needle: 2, missile: 3, decoy: 5, anti: 2, mine: 2, plane: 1 }, all], '1,500 points against 1,000': [{ torpedo: 14, needle: 6, missile: 9, decoy: 12, anti: 6, mine: 4, heli: 1, plane: 1, jet: 1, sam: 4 }, all],
  'All-rounder without the jet, 4 torpedoes more': [{ ...all, jet: 0, torpedo: 14 }, all], 'only 4 torpedoes, rest cruise': [{ torpedo: 4, missile: 12, decoy: 8, anti: 6, hyper: 0, mine: 2, heli: 1, plane: 1, sam: 2 }, all],
};
await Promise.all(Object.entries(ASK).map(async ([k, [a, b]]) => { const r = await rounds([a, b], N, { seed: 7000 }); console.log(`${k}: ${(100 * r.score[0]).toFixed(0)}% ±${(100 * error(r.score[0], N)).toFixed(0)} (${costOf(a)} against ${costOf(b)} points)`); }));
stop();
