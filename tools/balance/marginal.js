// What a little more of one thing adds to the chance of winning: a small kit against the same kit with the extra. node tools/balance/marginal.js 300 torpedo:4 missile:4+anti:2
// Against somebody who carries missiles or calls aircraft: --foe missile:6 (both sides have it)
import { rounds, stop, error } from './pool.js';
const args = process.argv.slice(2), take = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; }, kit = (t) => Object.fromEntries((t ?? '').split('+').filter(Boolean).map((q) => { const [k, n] = q.split(':'); return [k, Number(n)]; }));
const foe = kit(take('--foe')), habit = take('--habit') ?? 'mixed', seats = Number(take('--seats')) || 2, war = Number(take('--war')) || 0, map = take('--map') ?? 'medium', base = { torpedo: 6, decoy: 4, ...foe }, N = Number(args.shift());
const add = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] ?? 0) + b[k]; return o; };
for (const text of args) {
  const r = await rounds([add(base, kit(text)), ...Array(seats - 1).fill(base)], N, { habit, war, map }), p = r.score[0];
  console.log(JSON.stringify({ add: text, win: Number(p.toFixed(3)), error: Number(error(p, N).toFixed(3)), seats, habit, foe, time: Math.round(r.time), used: r.fired[0], hurt: Object.fromEntries(Object.entries(r.hurt[0]).map(([k, v]) => [k, Math.round(v)])) }));
}
stop();
