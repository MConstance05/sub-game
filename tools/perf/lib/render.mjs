// Plays the scenarios in a hidden Chrome and turns what the frames say into metrics.
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, serve } from './chrome.mjs';
import { askPage, classOf, ROOT } from './env.mjs';
import { play } from './matches.mjs';
import { frameStats, mean, median, quantile, boundBy } from './stats.mjs';
import { record, keep } from './trace.mjs';

export const pageScript = (name) => fs.readFileSync(path.join(ROOT, 'tools/perf/page', name), 'utf8');
export const LOADED = 'window.bench && window.game';

// The game, loaded and ready to be measured. count: nothing is drawn, only counted
export async function openGame({ dist = 'dist', w = 1920, h = 1080, dpr = 1, count = false, uncapped = true, hash = 'benchx', query = '', profile, say } = {}) {
  const site = await serve(dist), browser = await openBrowser({ w, h, uncapped, profile }).catch((e) => { site.close(); throw e; });
  const page = await browser.page({ dpr, opts: { count }, init: [pageScript('probe.js')], ...(say && { say }) });
  const close = async () => { await browser.close(); site.close(); };
  try { const ms = await page.go(`${site.url}${query}#${hash}`, LOADED); const seen = await page.ev(askPage); return { page, browser, site, ms, seen, class: classOf(seen.renderer), close }; } catch (e) { await close(); throw e; }
}

// One number of a result. how: measured, counted or estimated. runs: the same again, for how much it varies
export const metric = (v, unit, how, runs) => ({ v: Math.round(v * 1e4) / 1e4, unit, how, ...(runs?.length > 1 && { runs: runs.map((r) => Math.round(r * 1e4) / 1e4) }) });
const MB = 1048576;
// Several results of the same version as one with several runs
export function merge(list) {
  if (list.length === 1) return list[0]; const M = {}; for (const k of new Set(list.flatMap((r) => Object.keys(r.metrics)))) { const q = list.map((r) => r.metrics[k]).filter(Boolean), runs = q.flatMap((m) => m.runs ?? [m.v]); M[k] = q[0].how === 'measured' ? metric(median(runs), q[0].unit, 'measured', runs) : q[0]; }
  return { ...list[0], metrics: M, failed: list.flatMap((r) => r.failed ?? []), problems: [...new Set(list.flatMap((r) => r.problems ?? []))] };
}

// What the runs of one scenario come to
export function digestLive(id, runs) {
  const M = {}, put = (k, unit, how, f) => { const l = runs.map(f).filter((v) => v !== undefined && v !== null && Number.isFinite(v)); if (l.length) M[`${id}/${k}`] = metric(median(l), unit, how, l); };
  const S = runs.map((r) => frameStats(r.frames.ms)), gpu = runs.map((r) => r.frames.gpu.filter((v) => v !== null && v !== undefined));
  put('frame.mean', 'ms', 'measured', (r) => S[runs.indexOf(r)].mean); for (const k of ['median', 'p95', 'p99', 'p999', 'worst', 'pacing', 'deviation']) put(`frame.${k}`, 'ms', 'measured', (r) => S[runs.indexOf(r)][k]);
  for (const k of ['fps', 'medianFps', 'low1', 'low01']) put(`fps.${{ fps: 'mean', medianFps: 'median' }[k] ?? k}`, 'fps', 'measured', (r) => S[runs.indexOf(r)][k]);
  put('frames.below60', 'frames', 'measured', (r) => S[runs.indexOf(r)].over[16.67]); put('frames.below30', 'frames', 'measured', (r) => S[runs.indexOf(r)].over[33.33]); put('frame.below60.longest', 'ms', 'measured', (r) => S[runs.indexOf(r)].longestBelow60);
  const grown = (r) => r.frames.heap.reduce((a, v, i, q) => a + (i ? Math.max(0, v - q[i - 1]) : 0), 0) / MB, cleared = (r) => r.frames.heap.filter((v, i, q) => i && q[i - 1] - v > MB).length; // what the scripts ask for in memory, and how often it is cleared away
  put('garbage', 'MB/s', 'measured', (r) => grown(r) / S[runs.indexOf(r)].seconds); put('garbage.clearings', 'a minute', 'measured', (r) => (cleared(r) * 60) / S[runs.indexOf(r)].seconds);
  put('stutters', 'a minute', 'measured', (r) => S[runs.indexOf(r)].stuttersPerMinute); put('cpu.mean', 'ms', 'measured', (r) => mean(r.frames.work)); put('cpu.p99', 'ms', 'measured', (r) => quantile(r.frames.work, 0.99));
  put('gpu.mean', 'ms', 'measured', (r) => (gpu[runs.indexOf(r)].length ? mean(gpu[runs.indexOf(r)]) : null)); put('gpu.p99', 'ms', 'measured', (r) => (gpu[runs.indexOf(r)].length ? quantile(gpu[runs.indexOf(r)], 0.99) : null));
  put('live.draws.mean', 'calls', 'counted', (r) => mean(r.frames.calls)); put('live.draws.most', 'calls', 'counted', (r) => Math.max(...r.frames.calls)); put('live.triangles.mean', 'triangles', 'counted', (r) => mean(r.frames.tris)); put('live.upload', 'MB/s', 'counted', (r) => r.uploadBytes / MB / S[runs.indexOf(r)].seconds);
  put('people.ms', 'ms', 'measured', (r) => (r.frames.people?.length ? mean(r.frames.people) : null));
  const fresh = runs.map((r) => r.after.programs - r.before.programs); M[`${id}/live.programs.new`] = metric(Math.max(...fresh), 'programs', 'counted'); // the first run is the one that shows it: afterwards they are there
  put('live.memory.card', 'MB', 'estimated', (r) => r.after.card.peak / MB); put('memory.heap', 'MB', 'measured', (r) => quantile(r.frames.heap, 1) / MB); put('setup', 'ms', 'measured', (r) => r.setup);
  const gaps = runs.map((r) => r.switches?.map(([, ms]) => ms) ?? []); put('switch.worst', 'ms', 'measured', (r) => (gaps[runs.indexOf(r)].length ? Math.max(...gaps[runs.indexOf(r)]) : null));
  const mid = runs[S.map((s, i) => [s.mean, i]).sort((a, b) => a[0] - b[0])[runs.length >> 1][1]], m = frameStats(mid.frames.ms), g = mid.frames.gpu.filter((v) => v !== null); // the run in the middle stands for all of them in the pictures of the report
  const lost = mid.frames.heap.filter((v, i, q) => i && q[i - 1] - v > MB), detail = { spread: spreadOf(mid.frames.ms), over: m.over, frames: m.frames, seconds: m.seconds, stutterMs: m.stutterMs, bound: boundBy({ work: mean(mid.frames.work), gpu: g.length ? mean(g) : null, frame: m.mean }), collections: lost.length, census: mid.counts.at(-1), switches: mid.switches, ...(mid.who && { who: runs.find((r) => r.who?.loading)?.who ?? mid.who }), longTasks: mid.longTasks.length, series: series(mid.frames), ...(process.env.RAW && { raw: runs.map((r) => ({ t: r.frames.t, ms: r.frames.ms, work: r.frames.work, gpu: r.frames.gpu, heap: r.frames.heap })) }) }; return { metrics: M, detail };
}
// How many frames took 0 to 1 ms, 1 to 2 and so on: two heaps far apart are a fault of the test or a real hitch, never noise
export const spreadOf = (l) => { const out = {}; for (const v of l) { const k = Math.min(100, Math.floor(v)); out[k] = (out[k] ?? 0) + 1; } return out; };
// At most 240 points for a picture of the run: the worst of each stretch, because that is what one feels
function series(f, n = 240) { const step = Math.max(1, Math.ceil(f.ms.length / n)), out = []; for (let i = 0; i < f.ms.length; i += step) { const a = f.ms.slice(i, i + step), w = f.work.slice(i, i + step), g = f.gpu.slice(i, i + step).filter((v) => v !== null); out.push([f.t[i], mean(a), Math.max(...a), mean(w), g.length ? mean(g) : null].map((v) => (v === null ? null : Math.round(v * 100) / 100))); } return out; }

export function digestCount(id, r) {
  const M = {}, put = (k, unit, v, how = 'counted') => { M[`${id}/${k}`] = metric(v, unit, how); }, of = (k) => r.counts.map((c) => c[k]);
  if (r.counts[0]?.lookups !== undefined) put('lookups', 'a frame', mean(of('lookups'))); put('draws.mean', 'calls', mean(of('calls'))); put('draws.most', 'calls', Math.max(...of('calls'))); put('triangles.mean', 'triangles', mean(of('tris'))); put('meshes', 'meshes', mean(of('meshes'))); put('materials', 'materials', mean(of('materials'))); put('lights', 'lights', Math.max(...of('lights'))); put('programs.new', 'programs', r.after.programs - r.before.programs); put('memory.card', 'MB', r.after.card.peak / MB, 'estimated'); put('memory.now', 'MB', r.after.card.total / MB, 'estimated');
  return { metrics: M, detail: { ...(r.who && { who: { ...r.who, after: r.after.card.total } }), census: r.counts.at(-1), counts: r.counts.map(({ t, calls, tris, points, binds, meshes }) => ({ t, calls, tris, points, binds, meshes })) } };
}

// how: live, count or passes (see page/scenario.js). onDone gets each one as it is finished. pictures: a folder for one picture of each, to see that it shows what its title says
export async function render(list, { dist = 'dist', root = ROOT, w = 1920, h = 1080, dpr = 1, quality = 'high', how = 'live', repeat = 3, pictures = null, dev = null, word = '', trace = null, raw = null, onDone = () => {}, ...more } = {}) {
  if (dev && list.some((s) => s.dev) && list.some((s) => !s.dev)) { // people need a build of their own: two browsers, one after the other
    const o = { root, w, h, dpr, quality, how, repeat, pictures, word, trace, raw, onDone, ...more }, a = await render(list.filter((s) => !s.dev), { ...o, dist }), b = await render(list.filter((s) => s.dev), { ...o, dist: dev, dev }); return { env: a.env, metrics: { ...b.metrics, ...a.metrics }, detail: { ...b.detail, ...a.detail }, failed: [...a.failed, ...b.failed], problems: [...a.problems, ...b.problems] };
  }
  const people = list.some((s) => s.dev); if (people && dev) dist = dev;
  list = [...list].sort((a, b) => !!b.menu - !!a.menu); // the menu is only there before the first match
  const g = await openGame({ dist, w, h, dpr, count: how === 'count' && !pictures, query: people ? `?perf${word && `&${word}`}` : word && `?${word}` }), env = { page: { ...g.seen, quality }, class: g.class }, metrics = {}, detail = {}, failed = [];
  try {
    const m = await g.page.ev('({ programs: game.stage.renderer.info.programs.length, geometries: game.stage.renderer.info.memory.geometries, textures: game.stage.renderer.info.memory.textures, card: __perf.memory(), largest: __perf.largest("tex", 16), targets: __perf.largest("target", 12) })');
    if (how === 'count') { metrics['loaded/programs'] = metric(m.programs, 'programs', 'counted'); metrics['loaded/geometries'] = metric(m.geometries, 'shapes', 'counted'); metrics['loaded/textures'] = metric(m.textures, 'textures', 'counted'); for (const k of ['textures', 'targets', 'depth', 'buffers', 'renderbuffers', 'total']) metrics[`loaded/memory.${k}`] = metric(m.card[k] / MB, 'MB', 'estimated'); detail.loaded = m; }
    const told = new Map(); for (const s of list) {
      try {
        if (s.match && !told.has(s.match)) { const file = path.join(path.resolve(dist), `perf-${s.match}-${process.pid}.json`); fs.writeFileSync(file, JSON.stringify(await play(root, s.match))); told.set(s.match, file); }
        const runs = []; for (let i = 0; i < (how === 'live' ? repeat : 1); i++) { const stop = trace && how === 'live' ? await record(g.browser) : null; runs.push(await g.page.run(pageScript('scenario.js'), { marks: !!stop, scenario: s, how, quality, told: s.match ? path.basename(told.get(s.match)) : null, pictures: !!pictures, pace: process.env.PERF_PACE, ...more })); { const F = runs.at(-1).frames; F.since = (F.clock - g.browser.started) / 1000; } /* seconds since the browser was started: what it does by itself, it does by that clock */ if (stop) keep(trace, `${s.id}${word && `-${word.replace(/\W/g, '-')}`}-${Date.now()}`, await stop(), runs.at(-1)); else if (raw && how === 'live') keep(raw, `${s.id}${word && `-${word.replace(/\W/g, '-')}`}-${Date.now()}`, null, runs.at(-1)); }
        if (pictures) { fs.mkdirSync(pictures, { recursive: true }); runs[0].pictures.forEach((p) => fs.writeFileSync(path.join(pictures, `${s.id}.jpg`), Buffer.from(p.split(',')[1], 'base64'))); }
        const r = how === 'live' ? digestLive(s.id, runs) : how === 'count' ? digestCount(s.id, runs[0]) : { metrics: {}, detail: { passes: runs[0].passes, timer: runs[0].timer } }; Object.assign(metrics, r.metrics); detail[s.id] = { title: s.title, kind: s.kind, ...r.detail }; onDone(s, r);
      } catch (e) { if (s.optional && /has no people of the kind/.test(e.message)) continue; failed.push({ id: s.id, why: e.message.split('\n')[0] }); onDone(s, null, e); }
    } for (const f of told.values()) fs.rmSync(f, { force: true });
    const end = await g.page.ev('game.stage.renderer.info.programs.length'); if (how === 'count') metrics['played/programs'] = metric(end, 'programs', 'counted');
    return { env, metrics, detail, failed, problems: g.page.problems };
  } finally { await g.close(); }
}
