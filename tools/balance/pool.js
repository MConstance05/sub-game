// Plays many rounds on all processors. Half of them with the two sides changed over, so that neither gains by where it starts
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { play } from './arena.js';

const LAYOUTS = ['classic', 'classic', 'trenches', 'dropoff', 'islands'];
if (!isMainThread && workerData?.pool) parentPort.on('message', ({ i, list, opts }) => {
  const turn = i % list.length, r = play(list.map((_, k) => list[(k + turn) % list.length]), { layout: LAYOUTS[i % 5], ...opts, seed: (opts.seed ?? 0) + i, ...(opts.habits && { habits: opts.habits.map((_, k) => opts.habits[(k + turn) % list.length]) }) }), back = (a) => a.map((_, k) => a[(k - turn + list.length) % list.length]);
  parentPort.postMessage({ i, won: r.won === null ? null : (r.won + turn) % list.length, why: r.why, time: r.time, hull: back(r.hull), stats: back(r.stats), fired: back(r.fired) });
});
let workers = null;
const jobs = [];
function start(n) { workers = Array.from({ length: n }, () => { const w = new Worker(new URL(import.meta.url), { workerData: { pool: true } }); w.on('message', (m) => { const { done } = w.job; w.job = null; done(m); feed(w); }); w.on('error', (e) => { throw e; }); return w; }); }
function feed(w) { if (!w.job && jobs.length) { w.job = jobs.shift(); w.postMessage(w.job.msg); } }
export function rounds(list, n, opts = {}) {
  if (!workers) start(Number(process.env.CORES) || availableParallelism());
  const all = Array.from({ length: n }, (_, i) => new Promise((done) => jobs.push({ msg: { i, list, opts }, done }))); workers.forEach(feed);
  return Promise.all(all).then((rs) => sum(rs, list.length));
}
export const stop = () => { workers?.forEach((w) => w.terminate()); workers = null; };
function sum(rs, n) {
  const add = (to, from) => { for (const k in from) to[k] = (to[k] ?? 0) + from[k]; return to; };
  const out = { n: rs.length, score: Array(n).fill(0), time: 0, why: {}, fired: [], hurt: [], hits: [], kills: [] };
  for (const r of rs) { out.time += r.time / rs.length; out.why[r.why] = (out.why[r.why] ?? 0) + 1; if (r.won === null) out.score = out.score.map((v) => v + 1 / n); else out.score[r.won]++; }
  for (let k = 0; k < n; k++) { out.fired[k] = rs.reduce((a, r) => add(a, r.fired[k]), {}); for (const q of ['hurt', 'hits', 'kills']) out[q][k] = rs.reduce((a, r) => add(a, r.stats[k][q]), {}); }
  out.score = out.score.map((v) => v / rs.length); return out;
}
// Half the width of the range in which the true share lies 19 times out of 20
export const error = (p, n) => 1.96 * Math.sqrt(Math.max(0.04, p * (1 - p)) / n);
