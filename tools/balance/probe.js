// One weapon at a time at a boat that knows nothing of it, reacts as usual, or hides deep: how much of the hull it takes. Shows whether the captain of these runs uses a weapon
// well, without everything else that happens in a round. node tools/balance/probe.js
import { rounds, stop } from './pool.js';
const N = Number(process.argv[2]) || 60, one = { torpedo: 8, needle: 8, nuketorp: 4, tomahawk: 6, missile: 8, hyper: 6, icbm: 3, deep: 3, rockets: 3, mine: 6, heli: 2, jet: 2 };
const own = { rockets: 'rocket', jet: 'bomb' };
await Promise.all(Object.entries(one).map(async ([k, n]) => {
  const out = [k.padEnd(9)];
  for (const [name, decoy, habit] of [['mixed, no defence', 0, 'mixed'], ['mixed, 6 decoys', 6, 'mixed'], ['deep, 6 decoys', 6, 'deep']]) {
    const r = await rounds([{ [k]: n }, { decoy, anti: decoy ? 4 : 0 }], N, { habits: ['mixed', habit], limit: 420 }), f = r.fired[0][k] ?? 0, h = r.hurt[0][own[k] ?? k] ?? 0;
    out.push(`${name}: ${(f / N).toFixed(1)} used, ${(h / (f || 1)).toFixed(1)} each, ${((r.hits[0][own[k] ?? k] ?? 0) / (f || 1)).toFixed(2)} hits, sunk ${Math.round(100 * (r.why.last ?? 0) / N)}%`);
  }
  console.log(out.join(' | '));
}));
stop();
