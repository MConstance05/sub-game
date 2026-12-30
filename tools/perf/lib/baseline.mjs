// The approved state of things (tools/perf/baseline, kept in git) and what was measured before on this computer (.perf/results, not kept in git).
//
//   counts.json        numbers that are the same on every computer        <computer>.json   times, one file for each computer and setting
// They only change through `npm run perf -- baseline --reason "..."`. Each file carries a check over its numbers, so an edit by hand is noticed (test/perf.test.js, and every run).
import fs from 'node:fs';
import path from 'node:path';
import { HOME } from './build.mjs';
import { conditions } from './compare.mjs';
import { digest, placeOf, read, ROOT } from './env.mjs';

export const DIR = path.join(ROOT, 'tools/perf/baseline'), RESULTS = path.join(HOME, 'results');
const seal = ({ seal: _, ...b }) => digest(b);
export const sealed = (b) => b.seal === seal(b);
const file = (name, dir = DIR) => path.join(dir, `${name}.json`), open = (f) => (fs.existsSync(f) ? read(f) : null);
export function approved(result, dir = DIR) {
  const out = []; for (const name of ['counts', result.env.page ? placeOf(result.env) : null]) { const b = name && open(file(name, dir)); if (!b) continue; if (!sealed(b)) throw new Error(`tools/perf/baseline/${name}.json was changed by hand. Put it back from git, and use npm run perf -- baseline --reason "..." to change it`); out.push({ name: `the approved state (${b.approved.at.slice(0, 10)}, ${b.approved.commit})`, kind: 'approved', result: b }); } return out;
}
// Takes the numbers of a result into the approved state. What the result doesn't have stays as it was
export function approve(result, reason, { dir = DIR, only = null } = {}) {
  if (!reason || reason.trim().length < 10) throw new Error('Say why, in a sentence: --reason "The new carrier deck is approved and costs 60 draw calls more"'); if (result.failed?.length) throw new Error('Some checks of that result failed, so it cannot become the approved state'); const done = [];
  for (const [name, take] of [['counts', (m) => m.how !== 'measured'], ...(result.env.class === 'hardware' ? [[placeOf(result.env), (m) => m.how === 'measured']] : [])]) {
    const f = file(name, dir), was = open(f); if (was && !sealed(was)) throw new Error(`${f} was changed by hand. Put it back from git first`); const M = { ...was?.metrics }, changed = [], timed = Object.keys(result.metrics).some((k) => k.endsWith('/fps.mean')), conds = [...(was?.conditions ?? [])], own = conditions(result); let c0 = conds.findIndex((q) => JSON.stringify(q) === JSON.stringify(own)); if (c0 < 0) c0 = conds.push(own) - 1; // under which conditions each number was found: a later approval may only bring some of them
    for (const [k, m] of Object.entries(result.metrics)) { if (!take(m) || (only && !k.startsWith(only))) continue; if (name === 'counts' && timed && was?.metrics[k]) continue; /* a run for times counts other scenes in another order. It adds what is missing; `quick --counts` changes what is there */ if (was?.metrics[k] && was.metrics[k].v !== m.v) changed.push([k, was.metrics[k].v, m.v]); M[k] = { ...m, c: c0 }; } if (!Object.keys(M).length) continue;
    const metrics = Object.fromEntries(Object.entries(M).sort(([a], [b]) => (a < b ? -1 : 1))), approved = { at: new Date().toISOString(), commit: result.version.commit, reason: reason.trim() }, { class: c, machine, page } = result.env;
    const env = name === 'counts' ? { class: 'any', machine: { node: machine.node }, page: page && { drawn: page.drawn, quality: page.quality } } : { class: c, machine: { os: machine.os, platform: machine.platform, cpu: machine.cpu, cores: machine.cores, memoryGB: machine.memoryGB, node: machine.node, card: machine.card && { name: machine.card.name, driver: machine.card.driver } }, page };
    fs.mkdirSync(dir, { recursive: true }); const all = { about: 'Changed only by npm run perf -- baseline. Not by hand.', approved, history: [...(was?.history ?? []), ...(was ? [was.approved] : [])].slice(-30), env, conditions: conds, metrics }; fs.writeFileSync(f, `${JSON.stringify({ ...all, seal: seal(JSON.parse(JSON.stringify(all))) }, null, 1).replace(/\n {3}"(v|unit|how|runs|c)"/g, ' "$1"').replace(/\n {4}(-?[\d.]+)(,?)/g, ' $1$2').replace(/\n {3}\]/g, ']').replace(/\n {2}\}/g, ' }')}\n`); done.push({ file: path.relative(ROOT, f), changed, count: Object.keys(metrics).length });
  } return done;
}
export function keep(result, suite) { fs.mkdirSync(RESULTS, { recursive: true }); const f = path.join(RESULTS, `${result.at.slice(0, 19).replace(/[:T]/g, '-')}-${suite}-${result.version.commit}.json`); fs.writeFileSync(f, JSON.stringify(result)); return f; }
export const kept = () => (fs.existsSync(RESULTS) ? fs.readdirSync(RESULTS).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(RESULTS, f)) : []);
// The last one of the same check on the same computer with the same settings
export function previous(result) { const place = result.env.page ? placeOf(result.env) : ''; for (const f of kept().reverse()) { if (!f.includes(`-${result.suite}-`)) continue; const r = read(f); if (r.at < result.at && r.key === result.key && (r.env.page ? placeOf(r.env) : '') === place) return { name: `the last run (${r.version.commit})`, kind: 'previous', result: r }; } return null; }
