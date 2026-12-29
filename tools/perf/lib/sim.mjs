// What the rules of a match cost, without drawing and without a browser: the same code as the host's worker, in Node, on one core.
// More and more of one thing is put into a match, and one step (30 a second) and one round of snapshots (20 a second) are timed.
// Numbers above the lobby's own limits are put in from outside; the game never makes them by itself.
//
//   node tools/perf/lib/sim.mjs --root <folder of the game> --json [--only subs,mixed] [--seconds 3] [--work]    (used by run() below, in a process of its own)
import { spawn } from 'node:child_process';
import inspector from 'node:inspector';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, seeded } from './matches.mjs';
import { mean, quantile } from './stats.mjs';

const SELF = fileURLToPath(import.meta.url), STEP = 1000 / 30;
// [how many, the match with that many]. `usual` is a standard match; mixed 1 is about the size of the largest one that players set up, 2 to 8 are multiples of it
const COUNTS = { usual: [1], subs: [2, 6, 12, 24, 48], destroyers: [0, 3, 6, 12, 24], cargo: [0, 4, 12, 24], carriers: [0, 1, 2, 4], torpedoes: [0, 25, 50, 100, 200, 400], missiles: [0, 25, 50, 100, 200, 400], mines: [0, 25, 100, 400], jets: [0, 6, 12, 24, 48], mixed: [1, 2, 4, 8] };
export const SETS = { quick: ['usual', 'mixed:1,2,4', 'carriers:2', 'torpedoes:100', 'missiles:100', 'subs:24'], full: Object.keys(COUNTS) };

export async function createSim(root) {
  const [{ Game }, { buildTerrain }, { Slimmer }, R, { callJet }] = await Promise.all(['src/sim/game.js', 'src/sim/terrain.js', 'src/net/slim.js', 'src/sim/rules.js', 'src/sim/jet.js'].map((f) => load(root, f)));
  const terrain = buildTerrain('large'); terrain.use('large', 'classic');
  const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff' })), bots = (n) => Array.from({ length: n }, (_, i) => ({ id: `enemy-${i}`, name: `E${i}`, color: '#fff', distance: 1500, captain: ['hunter', 'ghost', 'gunner', 'trapper'][i % 4] }));
  const sub = (g, i) => { const all = [...g.subs.values()]; return all[i % all.length]; }, topUp = (list, n, make) => { for (let i = 0; list().length < n && i < 60; i++) make(i); };
  const torpedo = (g, i) => { const s = sub(g, i); Object.assign(s, { tubes: s.tubes.map(() => 0), load: 0, swap: null }); g.fireTorpedo(s, { hdg: s.hdg + g.random() - 0.5, depth: 60 + g.random() * 80 }); };
  const missile = (g, i) => { const s = sub(g, i), y = s.y; s.y = -10; Object.assign(s, { missiles: 8, missileCd: 0 }); for (const h of s.hatches) Object.assign(h, { empty: false }); g.fireMissile(s, { x: (g.random() - 0.5) * 6000, z: (g.random() - 0.5) * 6000, depth: 5 }); s.y = y; };
  const mine = (g) => { const x = (g.random() - 0.5) * 7000, z = (g.random() - 0.5) * 7000, s = sub(g, g.nextId), n = g.mines.length; Object.assign(s, { mines: 4, mineCd: 0 }); g.dropMine(s); if (g.mines.length > n) Object.assign(g.mines.at(-1), { x, z, hold: 0, y: Math.max(-120, terrain.heightAt(x, z) + 8) }); };
  const jet = (g, i) => { const s = sub(g, i), { y, mast, jetCd } = s, all = g.aircraft; Object.assign(s, { mast: true, y: -5, jetCd: 0 }); g.aircraft = all.filter((q) => q.owner !== s.id); callJet(g, s, { x: (g.random() - 0.5) * 5000, z: (g.random() - 0.5) * 5000, load: 'air' }); g.aircraft = [...all.filter((q) => q.owner === s.id), ...g.aircraft]; Object.assign(s, { y, mast, jetCd }); };
  const jets = (g) => g.aircraft.filter((q) => q.kind === 'jet');
  const MAKE = {
    usual: () => ({ players: 1, targets: 3, war: 1, cargo: 2 }), subs: (n) => ({ targets: n }), destroyers: (n) => ({ targets: 2, war: n }), cargo: (n) => ({ targets: 2, cargo: n }), carriers: (n) => ({ targets: 2, fleet: { count: n, jets: 12, helis: 6, escorts: 3 }, warm: 40 }),
    torpedoes: (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => g.torpedoes, n, (i) => torpedo(g, i)) }), missiles: (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => g.missiles, n, (i) => missile(g, i)) }), mines: (n) => ({ targets: 6, fill: (g) => topUp(() => g.mines, n, () => mine(g)) }), jets: (n) => ({ targets: 6, warm: 6, fill: (g) => topUp(() => jets(g), n, (i) => jet(g, i)) }),
    mixed: (k) => ({ targets: 6 * k, war: 3 * k, cargo: 4 * k, warm: 6, fill: (g) => { topUp(() => g.torpedoes, 20 * k, (i) => torpedo(g, i)); topUp(() => g.missiles, 20 * k, (i) => missile(g, i)); topUp(() => g.mines, 20 * k, () => mine(g)); topUp(() => jets(g), 6 * k, (i) => jet(g, i)); } }),
  };
  // `timed` false: only plays it, for counting what is called
  function measure({ players = 4, targets = 0, war = 0, cargo = 0, fleet = null, warm = 3, fill = () => {} }, seconds, begin = () => {}) {
    const chance = Math.random; Math.random = seeded(3);
    try {
      const g = new Game({ players: people(players), terrain, random: seeded(5), practice: false, ffa: false, traffic: true, war, targets: bots(targets), cargo, limit: Infinity, sweeps: false, fleet: { ...R.FLEET.usual, count: 0, ...fleet } });
      g.time = 0; g.hurt = () => {}; g.checkOver = () => {}; // nobody goes down, so that the number stays the same
      const ids = [...g.subs.keys()].filter((k) => k.startsWith('p')), slims = ids.map(() => new Slimmer()), tick = [], snap = [], bytes = [], whole = []; let made = 0;
      for (let i = 0; i < Math.round((warm + seconds) * 30); i++) {
        const on = i >= warm * 30; if (i === Math.round(warm * 30)) begin(); const f = performance.now(); fill(g, i); const a = performance.now(); g.tick(1 / 30); const b = performance.now(); g.takeEvents(); if (on) { tick.push(b - a); made += a - f; } if (i % 3 === 1) continue;
        const p = performance.now(), packs = ids.map((id, k) => slims[k].pack(g.snapshotFor(id))), text = packs.map((q) => JSON.stringify(q)); if (!on) continue; snap.push(performance.now() - p); bytes.push(mean(text.map((t) => t.length))); if (i % 30 === 0) whole.push(JSON.stringify(g.snapshotFor(ids[0])).length);
      }
      const t = mean(tick), s = mean(snap); return { tick: t, tick99: quantile(tick, 0.99), tickWorst: Math.max(...tick), snap: s, bytes: mean(bytes), whole: mean(whole), busy: (t * 30 + s * 20) / 10, headroom: STEP / (t + (s * 20) / 30), create: made / tick.length, steps: tick.length };
    } finally { Math.random = chance; }
  }
  return { measure, make: (what, n) => MAKE[what](n) };
}
// 'mixed:1,2' and 'subs' as [what, how many]
export const cases = (list) => list.flatMap((w) => { const [what, n] = w.split(':'); if (!COUNTS[what]) throw new Error(`Nothing called ${what} to put into a match. There are: ${Object.keys(COUNTS).join(' ')}`); return (n ? n.split(',').map(Number) : COUNTS[what]).map((k) => [what, k]); });

// What was called, and how often: the same on every computer and in every run, so even a small change shows. A busy loop inside one function shows as well, because each block is counted
async function work(sim, what, n, seconds) {
  const s = new inspector.Session(); s.connect(); const post = (m, p) => new Promise((ok, no) => s.post(m, p, (e, r) => (e ? no(e) : ok(r)))); await post('Profiler.enable');
  // Counting starts before anything has run, in a process that compiles nothing for speed (NOFAST) and does this one case only: V8 keeps no full count of what it has made fast. Taking the counts sets them back to nothing
  await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true }); let ready; const { bytes } = sim.measure(sim.make(what, n), seconds, () => { ready = post('Profiler.takePreciseCoverage'); }); await ready; const { result } = await post('Profiler.takePreciseCoverage'); await post('Profiler.stopPreciseCoverage'); s.disconnect();
  let calls = 0, blocks = 0; const by = {}; for (const f of result) { if (!/\/src\/(sim|net)\//.test(f.url)) continue; const file = f.url.replace(/^.*\/src\//, ''); for (const q of f.functions) { calls += q.ranges[0].count; for (const r of q.ranges) { blocks += r.count; by[file] = (by[file] ?? 0) + r.count; } } } return { calls: calls / (seconds * 30), blocks: blocks / (seconds * 30), bytes, by };
}
// Where the time goes: own time of each file and of the largest functions, sampled ten thousand times a second
async function profile(sim, what, n, seconds) {
  const s = new inspector.Session(); s.connect(); const post = (m, p) => new Promise((ok, no) => s.post(m, p, (e, r) => (e ? no(e) : ok(r)))); await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 100 });
  let ready; sim.measure(sim.make(what, n), seconds, () => { ready = post('Profiler.start'); }); await ready; const { profile: p } = await post('Profiler.stop'); s.disconnect(); return tally(p, (u) => u.match(/\/src\/(.+)$/)?.[1]);
}
// Own time of a processor profile, by file and by function. `where` gives the name of the file for a place in the code, or nothing
export function tally(p, where) {
  const by = new Map(p.nodes.map((n) => [n.id, n])), files = {}, functions = {}; let all = 0; p.samples.forEach((id, i) => {
    const n = by.get(id), f = n.callFrame, ms = p.timeDeltas[i] / 1000; if (f.functionName === '(idle)' || ms < 0) return; all += ms; const at = f.functionName === '(garbage collector)' ? 'memory clean-up' : f.functionName === '(program)' ? 'the browser itself' : where(f.url, f.lineNumber, f.columnNumber) ?? 'other';
    files[at] = (files[at] ?? 0) + ms; const k = `${f.functionName || '(unnamed)'} · ${at}`; functions[k] = (functions[k] ?? 0) + ms; });
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, ms]) => ({ name, ms: Math.round(ms * 10) / 10, share: Math.round((1000 * ms) / all) / 10 })); return { ms: Math.round(all), files: top(files, 40), functions: top(functions, 25) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  const arg = (k, or) => { const i = process.argv.indexOf('--' + k); return i < 0 ? or : process.argv[i + 1]; }, has = (k) => process.argv.includes('--' + k), seconds = Number(arg('seconds', 3)), list = cases(arg('only', SETS.quick.join(' ')).split(' ')), sim = await createSim(path.resolve(arg('root', '.'))), out = [];
  if (!has('work')) sim.measure(sim.make('mixed', 1), 2); // lets the compiler warm up
  for (const [what, n] of list) { try { out.push({ what, n, ...(has('work') ? { work: await work(sim, what, n, seconds) } : has('profile') ? { profile: await profile(sim, what, n, seconds) } : sim.measure(sim.make(what, n), seconds)) }); } catch (e) { out.push({ what, n, failed: e.message }); } }
  console.log(JSON.stringify(out));
}

const NOFAST = ['--no-opt', '--no-maglev'];
const child = (root, only, ...more) => new Promise((ok, no) => { const c = spawn(process.execPath, [...(more.includes('--work') ? NOFAST : []), SELF, '--root', root, '--only', only.join(' '), ...more], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('error', no); c.on('exit', (code) => { try { ok(JSON.parse(s)); } catch { no(new Error(`The rules of ${root} could not be timed (code ${code})`)); } }); });

// Times one or two versions of the game in turns, each time in a fresh process, so that a slow moment of the computer touches both alike.
// Returns for each root a list of the runs. The work is counted once: it does not vary
export async function run(roots, { set = 'quick', only = null, seconds = 3, repeat = 5, counted = true, onRun = () => {} } = {}) {
  const list = only ?? SETS[set], out = roots.map(() => []); for (let i = 0; i < repeat; i++) for (const k of i % 2 ? [...roots.keys()].reverse() : roots.keys()) { out[k].push(await child(roots[k], list, '--seconds', String(seconds))); onRun(i, k); }
  return Promise.all(roots.map(async (r, k) => ({ runs: out[k], work: counted ? await workOf(r, list) : null })));
}
// Several at a time, because other work on the computer does not change a count
const queue = []; let busy = 0; const turn = async (f) => { if (busy >= Math.max(1, os.cpus().length - 1)) await new Promise((r) => queue.push(r)); busy++; try { return await f(); } finally { busy--; queue.shift()?.(); } };
export const workOf = (root, list = SETS.quick) => Promise.all(cases(list).map(([what, n]) => turn(async () => (await child(root, [`${what}:${n}`], '--seconds', '2', '--work'))[0])));
export const profileOf = (root, only = ['mixed:2'], seconds = 6) => child(root, only, '--seconds', String(seconds), '--profile');

// The runs as metrics. Of repeated times the fastest is taken: nothing makes a computer faster than it is, everything else makes it slower
export function simMetrics({ runs, work }, metric) {
  const M = {}, faults = []; for (const [i, first] of (runs[0] ?? work).entries()) {
    const id = `sim/${first.what}-${first.n}`, all = runs.map((r) => r[i]); if (all.some((r) => r.failed)) { faults.push(`${id}: ${all.find((r) => r.failed).failed}`); continue; } const w = work?.[i]?.work, bytes = w?.bytes ?? first.bytes; if (first.failed) { faults.push(`${id}: ${first.failed}`); continue; } if (bytes !== undefined) M[`${id}/bytes`] = metric(bytes, 'bytes', 'counted'); if (w) M[`${id}/work`] = metric(w.blocks, 'blocks a step', 'counted'); if (!runs.length) continue; const best = (k) => metric(Math.min(...all.map((r) => r[k])), 'ms', 'measured', all.map((r) => r[k]));
    M[`${id}/tick`] = best('tick'); M[`${id}/tick.p99`] = best('tick99'); M[`${id}/snapshots`] = best('snap'); M[`${id}/headroom`] = metric(Math.max(...all.map((r) => r.headroom)), 'times', 'measured', all.map((r) => r.headroom));
  } return { metrics: M, faults };
}
// How the cost grows with the number: 1 is in step, 2 is four times the cost for twice as many. Only what is above the empty match counts
export function growth(runs) {
  const out = {}, names = [...new Set(runs[0].map((r) => r.what))]; for (const what of names) { const q = runs[0].map((r, i) => ({ n: r.n, ms: Math.min(...runs.map((x) => x[i].tick)), what: r.what })).filter((r) => r.what === what); if (q.length < 3) continue; const base = q[0].n === 0 ? q[0].ms : 0, l = q.filter((r) => r.n > 0 && r.ms > base).slice(-3); if (l.length < 2) continue; const a = l[0], b = l.at(-1); out[what] = { exponent: Math.round((100 * Math.log((b.ms - base) / (a.ms - base))) / Math.log(b.n / a.n)) / 100, from: a.n, to: b.n, each: (b.ms - base) / b.n }; } return out;
}
