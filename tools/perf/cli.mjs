#!/usr/bin/env node
// npm run perf -- <what> [...]     What the game costs, what changed, and whether that is all right. `npm run perf` alone explains it. Manual: tools/perf/README.md
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import * as env from './lib/env.mjs';
import { auditAssets, auditBuild } from './lib/assets.mjs';
import { approve, approved, keep, kept, previous } from './lib/baseline.mjs';
import { noCard } from './lib/chrome.mjs';
import { buildOf, HOME, versionOf } from './lib/build.mjs';
import { checkAllowances, compare, grouped } from './lib/compare.mjs';
import { CYCLES, leak, soak } from './lib/leak.mjs';
import { copies, KIND_OF, look } from './lib/models.mjs';
import { netMetrics, netRun } from './lib/net.mjs';
import { merge, metric, render } from './lib/render.mjs';
import { headline, html, markdown, num } from './lib/report.mjs';
import { growth, profileOf, run as runSim, SETS, simMetrics } from './lib/sim.mjs';
import { profile, startup } from './lib/startup.mjs';
import { choose, GROUPS, SCENARIOS, WORK } from './scenarios.mjs';

const HELP = `npm run perf -- <what> [options]

Needs no graphics card (the same numbers on every computer)
  quick              what most changes need: files, code, simulation, messages, draw calls of the main scenes   about 3 minutes
                     On a computer with a graphics card it also times those scenes                              and 5 more
  assets             files of the game: models, pictures, and what a visitor fetches                            seconds
  model <id>         one model: levels of detail, memory, what each further copy costs                          1 to 2 minutes
  models             the same for all of them                                                                   3 minutes
  sim [--full]       the rules of the game: time and work of a step, also with many more ships and weapons      1 minute, full 5
  net                messages: sizes and kbit/s, worked out without a connection                                20 seconds
  leak               what stays behind after each match, map and guide page                                     8 minutes
  plan [kinds]       which checks the present changes need. Kinds: ${WORK.join(' ')}

Needs the graphics card, and a computer that does nothing else
  render             frames a second of the scenes: --group ${GROUPS.join('|')}, --only <ids>, --work <kind>
                     --passes shows the parts of each picture instead                                           25 seconds a scene
  startup            loading, first and second visit, matches and maps (--salted: nothing known to the driver)  4 minutes
  net --line         a hosted match between real browsers, with a slow and lossy line between them              3 minutes
  soak               battle after battle: --minutes 30
  full               all of it but soak                                                                         about 45 minutes

Comparing and approving
  compare [ref]      this version against main (or a branch, a commit, a folder), timed in turns                twice as long
  report [file]      the last result again, as a page. report <a.json> <b.json> compares two results
  baseline --reason "..."   makes the last result the approved state. Only for changes the owner agreed to
  live               the game with a panel that shows what each frame costs (F9)

Options
  --with <ref>       also compare with this version (main, a branch, a commit, a folder)
  --of <ref>         measure that version instead of the files as they are here
  --size 2560x1440   --dpr 1   --quality low|medium|high   --repeat 3   --stress (also scenes beyond the game's limits)   --long (also whole fights)
  --trace <folder>   with render: what the browser did in every frame above 16.67 ms (cleaning up memory, uploads, programs), one file for each run. Only for finding causes
  --raw <folder>     with render: every single frame of every run, without recording anything else
  --address <word>   with startup and render: a build for developers, opened with this word in its address (or none), e.g. --address unpacked for the crews with their pictures as they are in the files
  --counts           only what needs no graphics card      --profile  also: which files the time goes to
  --open             opens the page when it is done        --json <file>  --md <file>  --html <file>  also writes them there`;

const { values: O, positionals: [what = 'help', ...rest] } = parseArgs({ allowPositionals: true, options: { with: { type: 'string' }, of: { type: 'string' }, size: { type: 'string' }, dpr: { type: 'string', default: '1' }, quality: { type: 'string', default: 'high' }, repeat: { type: 'string', default: '3' }, group: { type: 'string' }, only: { type: 'string' }, work: { type: 'string' }, stress: { type: 'boolean' }, long: { type: 'boolean' }, counts: { type: 'boolean' }, passes: { type: 'boolean' }, profile: { type: 'boolean' }, trace: { type: 'string' }, raw: { type: 'string' }, full: { type: 'boolean' }, line: { type: 'boolean' }, salted: { type: 'boolean' }, address: { type: 'string' }, minutes: { type: 'string', default: '30' }, rounds: { type: 'string', default: '8' }, reason: { type: 'string' }, file: { type: 'string' }, open: { type: 'boolean' }, json: { type: 'string' }, md: { type: 'string' }, html: { type: 'string' }, pictures: { type: 'string' }, help: { type: 'boolean' } } });
const say = (...a) => console.error(...a), [w, h] = (O.size ?? '1920x1080').split('x').map(Number), dpr = Number(O.dpr), repeat = Number(O.repeat); if (!(w > 0 && h > 0)) throw new Error('--size is written like 2560x1440');
const budgets = env.read(path.join(env.ROOT, 'tools/perf/budgets.json')), allowed = checkAllowances(env.read(path.join(env.ROOT, 'tools/perf/exceptions.json')));
const cardHere = () => !noCard(), MB = 1048576;

// ---- the parts of a check. Each one takes the versions to measure and gives one result for each of them
const each = async (V, f) => { const out = []; for (const v of V) out.push(await f(v)); return out; };
// Counts do not mind company: two versions at once where there is memory for two browsers
const side = (V, f) => (V.length > 1 && os.totalmem() > 12e9 ? Promise.all(V.map(f)) : each(V, f));
const turns = async (V, n, f) => { const out = V.map(() => []); for (let i = 0; i < n; i++) for (const k of i % 2 ? [...V.keys()].reverse() : V.keys()) out[k].push(await f(V[k])); return out.map(merge); }; // in turns, so that a warm card or a slow minute touches all alike
const tell = (s, r, e) => say(`  ${s.title}: ${e ? `failed, ${e.message.split('\n')[0]}` : r.metrics[`${s.id}/fps.mean`] ? `${num(r.metrics[`${s.id}/fps.mean`].v)} frames a second at ${w} x ${h}, ${O.quality}` : r.metrics[`${s.id}/draws.mean`] ? `${num(r.metrics[`${s.id}/draws.mean`].v)} draw calls` : 'done'}`);
const worded = (v) => (O.address === undefined ? {} : { dist: buildOf(v, 'dev'), dev: buildOf(v, 'dev'), word: O.address === 'none' ? '' : O.address }); // a build for developers with a word in its address
const PARTS = {
  assets: (V) => each(V, (v) => {
    const a = auditAssets(v.root), b = auditBuild(buildOf(v)), M = {}; for (const f of a.files) { if (!f.card && !f.triangles) continue; const p = `asset/${f.file}`; M[`${p}/bytes`] = metric(f.bytes / MB, 'MB', 'counted'); M[`${p}/card`] = metric(f.card / MB, 'MB', 'estimated'); if (f.triangles) { M[`${p}/triangles`] = metric(f.triangles, 'triangles', 'counted'); M[`${p}/draws`] = metric(f.draws, 'calls', 'counted'); } }
    const size = (files) => { const once = new Map(); for (const f of files) { for (const p of f.pictures ?? []) once.set(p.hash, p.card); if (f.shapeBytes) once.set(f.hash, f.shapeBytes); } return { card: [...once.values()].reduce((x, y) => x + y, 0) / MB, bytes: files.reduce((n, f) => n + f.bytes, 0) / MB }; }; // a picture in two files counts once
    // What is being built and not public yet is counted by itself, so that it hides nothing of the public game, and all together beside it, because one day it is public. As soon as one of its files is in the public build it counts there
    const sent = new Set(b.files.map((f) => path.basename(f.plain))), hidden = (f) => (budgets.unpublished ?? []).some((d) => f.file.startsWith(d)) && !sent.has(path.basename(f.file)), open = size(a.files.filter((f) => !hidden(f))), own = size(a.files.filter(hidden)), all = size(a.files);
    M['assets/card'] = metric(open.card, 'MB', 'estimated'); M['assets/bytes'] = metric(open.bytes, 'MB', 'counted'); if (own.bytes) { M['unpublished/bytes'] = metric(own.bytes, 'MB', 'counted'); M['unpublished/card'] = metric(own.card, 'MB', 'estimated'); M['together/bytes'] = metric(all.bytes, 'MB', 'counted'); M['together/card'] = metric(all.card, 'MB', 'estimated'); } M['assets/twice'] = metric(a.twice.length, 'files', 'counted');
    M['build/first.sent'] = metric(b.first.sent / MB, 'MB', 'counted'); M['build/first.bytes'] = metric(b.first.bytes / MB, 'MB', 'counted'); M['build/first.files'] = metric(b.first.files, 'files', 'counted'); M['build/code.sent'] = metric(b.by.code.sent / 1024, 'KB', 'counted'); for (const k of ['models', 'pictures', 'fonts', 'other']) if (b.by[k]) M[`build/${k}.sent`] = metric(b.by[k].sent / MB, 'MB', 'counted');
    return { metrics: M, files: a.files.map(({ file, bytes, card, triangles, draws, twice }) => ({ file, bytes, card, triangles, draws, twice })), twice: a.twice };
  }),
  sim: async (V, { full = O.full, counted = O.counts, set = full ? 'full' : 'quick' } = {}) => (await runSim(V.map((v) => v.root), { set, repeat: counted ? 0 : full ? 3 : Math.max(3, repeat), onRun: (i, k) => say(`  round ${i + 1}, ${V[k].name}`) })).map((r) => { const { metrics, faults } = simMetrics(r, metric); return { metrics, failed: faults.map((why) => ({ id: 'sim', why })), ...(set === 'full' && !counted && { growth: growth(r.runs) }) }; }),
  net: (V, { counted = O.counts } = {}) => each(V, async (v) => { const metrics = netMetrics(await netRun(v.root), metric); if (counted) for (const [k, m] of Object.entries(metrics)) if (m.how === 'measured') delete metrics[k]; return { metrics }; }),
  counts: (V, { list }) => side(V, async (v) => ({ counted: [1920, 1080], ...(await render(list, { dist: buildOf(v), dev: list.some((s) => s.dev) ? buildOf(v, 'dev') : null, root: v.root, how: 'count', w: 1920, h: 1080, onDone: tell, ...worded(v) })) })), // always the same size, or the memory would differ
  times: async (V, { list, n = repeat }) => { const one = (v, k) => render(list, { dist: buildOf(v), dev: list.some((s) => s.dev) ? buildOf(v, 'dev') : null, root: v.root, how: 'live', w, h, dpr, quality: O.quality, repeat: k, trace: O.trace ?? null, raw: O.raw ? path.join(O.raw, V.length > 1 ? (v === V[0] ? 'here' : 'other') : '') : null, onDone: tell, ...worded(v) }); for (const v of V) if (O.address === undefined) buildOf(v); return V.length > 1 ? turns(V, n, (v) => one(v, 1)) : [await one(V[0], n)]; },
  passes: (V, { list }) => each(V, (v) => render(list, { dist: buildOf(v), root: v.root, how: 'passes', w, h, dpr, quality: O.quality, onDone: tell, ...worded(v) })),
  look: (V, o = {}) => (o.time ? each : side)(V, async (v) => { const r = await look(v, o); return { metrics: r.metrics, models: r.models, env: r.env, failed: r.faults.map((why) => ({ id: 'model', why })) }; }),
  copies: (V, o = {}) => side(V, async (v) => { const r = await copies(v, o); return { metrics: r.metrics, copies: r.list, failed: r.faults.map((why) => ({ id: 'copies', why })) }; }),
  startup: async (V) => { const l = await turns(V, repeat, (v) => startup(v, { repeat: 1, w, h, quality: O.quality, salted: O.salted, address: O.address === undefined ? null : O.address === 'none' ? '' : O.address, onStep: (s, ms) => say(`  ${s} ${num(ms / 1000)} s`) })); return l.map((r) => ({ ...r, startup: r.detail, detail: undefined })); },
  leak: (V, o = {}) => each(V, async (v) => { const r = await leak(v, { rounds: Number(O.rounds), count: !cardHere(), ...o }); return { ...r, leak: r.detail, detail: undefined }; }),
  line: (V) => each(V, LINE),
  soak: (V) => each(V, async (v) => { const r = await soak(v, { minutes: Number(O.minutes), w, h, dpr, onSample: (s) => say(`  minute ${num(s.at)}: ${num(s.fps)} frames a second, ${num(s.heap / MB)} MB`) }); return { ...r, soak: r.detail, detail: undefined }; }),
};
const ABOUT = { assets: 'Files', sim: 'Rules of the game', net: 'Messages', counts: 'Draw calls and memory', times: 'Frame rates', passes: 'Parts of the picture', look: 'Models', copies: 'Copies', startup: 'Loading', leak: 'What stays behind', soak: 'Long session', line: 'Real connections' };

function put(into, r) { Object.assign(into.metrics, r.metrics); if (r.counted) into.counted = r.counted; for (const k of ['failed', 'problems']) into[k].push(...(r[k] ?? [])); Object.assign(into.detail, Object.fromEntries(Object.entries(r.detail ?? {}).map(([k, d]) => [k, { ...into.detail[k], ...d }]))); if (r.env && (!into.env.page || r.env.class !== 'none')) { into.env.page ??= r.env.page; into.env.class ??= r.env.class; if (r.how === 'live') Object.assign(into.env, { page: r.env.page, class: r.env.class }); } for (const k of ['files', 'twice', 'models', 'copies', 'growth', 'startup', 'leak', 'soak', 'line', 'profile']) if (r[k]) into[k] = r[k]; }
async function measure(V, suite, parts) {
  const machine = env.machine(), timed = parts.some(([p]) => ['times', 'startup', 'soak', 'passes'].includes(p)), quiet = timed || parts.some(([p, o]) => p === 'sim' && !(o?.counted ?? O.counts)) ? await env.quiet() : null; if (quiet && !quiet.ok) say(`The computer is busy (processor ${quiet.cpuBusy}%, graphics card ${quiet.cardBusy ?? '?'}%). Times will be worse than they should be: close what you can.`);
  const R = V.map((v) => ({ format: 1, at: new Date().toISOString(), suite, version: { ...env.version(v.root), ...(v.here ? {} : { commit: v.commit, branch: v.name, ...(v.root.startsWith(HOME) && { changed: false }) }) }, env: { machine, quiet, page: null, class: null }, set: env.digest(parts.find(([p]) => p === 'counts')?.[1].list.map((s) => s.id) ?? null), key: env.digest([parts.map(([p, o]) => [p, { ...o, list: o?.list?.map((s) => s.id) }]), w, h, dpr, O.quality, O.address, !!O.salted, !!O.full, !!O.counts]), metrics: {}, detail: {}, failed: [], problems: [] }));
  for (const [p, o] of parts) { const t = Date.now(); say(ABOUT[p]); try { (await PARTS[p](V, o)).forEach((r, i) => put(R[i], { ...r, how: p === 'times' || p === 'startup' ? 'live' : null })); } catch (e) { say(`  failed: ${e.message.split('\n')[0]}`); for (const r of R) r.failed.push({ id: ABOUT[p], why: e.message.split('\n')[0] }); } say(`  ${num((Date.now() - t) / 1000)} s`); }
  for (const r of R) r.env.class ??= 'none'; return R;
}

function finish(result, refs, { suite = result.suite, store = true } = {}) {
  const before = store ? previous(result) : null, all = [...refs, ...approved(result), ...(before ? [before] : [])]; result.against = all.map((r) => r.name); const v = compare(result, all, budgets, allowed); result.verdict = { status: v.status, counts: v.counts };
  const md = markdown(result, v), page = html(result, v, budgets), base = store ? keep(result, suite).replace(/\.json$/, '') : path.join(HOME, 'compared'); fs.mkdirSync(HOME, { recursive: true }); fs.writeFileSync(`${base}.md`, md); fs.writeFileSync(`${base}.html`, page); fs.writeFileSync(path.join(HOME, 'report.html'), page); fs.writeFileSync(path.join(HOME, 'report.md'), md);
  for (const [k, t] of [['json', JSON.stringify({ ...result, others: refs.map((r) => ({ name: r.name, version: r.result.version, metrics: r.result.metrics })) }, null, 1)], ['md', md], ['html', page]]) if (O[k]) { fs.mkdirSync(path.dirname(path.resolve(O[k])), { recursive: true }); fs.writeFileSync(O[k], t); }
  console.log(`\n${headline(result, v)}\n`); for (const r of grouped(v.rows.filter((q) => ['critical', 'warning'].includes(q.level))).slice(0, 20)) console.log(`${r.level === 'critical' ? '✖' : '▲'} ${r.rule}: ${r.name}${r.more.length ? ` and ${r.more.length} more` : ''}\n    ${r.why.join('. ')}${r.hint ? `\n    ${r.hint}` : ''}`); for (const f of result.failed) console.log(`! ${f.id}: ${f.why}`); for (const p of result.problems) console.log(`! The page reported an error: ${p.split('\n')[0]}`);
  console.log(`\nPage: ${path.join(HOME, 'report.html')}\nNumbers: ${base}.json`); if (O.open) openPage(path.join(HOME, 'report.html')); process.exitCode = v.blocking.length ? 1 : result.failed.length ? 2 : 0; return v;
}
const openPage = (f) => spawn(process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [f], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();

// ---- what to run
const picked = (more = {}) => { const l = choose({ only: O.only, group: O.group, work: O.work, stress: O.stress, long: O.long, ...more }); if (!l.length) throw new Error('No scene fits that'); return l; };
const quickCounts = () => [['assets'], ['net', { counted: true }], ['counts', { list: choose({ quick: true }) }], ['copies'], ['look']];
// Counts of a version that cannot change any more are kept, as long as the tools are the same
const tools = () => { const l = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name === 'baseline') continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.m?js$/.test(f.name)) l.push(fs.readFileSync(p, 'utf8')); } }; walk(path.join(env.ROOT, 'tools/perf')); return env.digest(l); };
const isCount = ([p, o]) => ['assets', 'counts', 'copies', 'look'].includes(p) ? !o?.time : ['sim', 'net'].includes(p) && !!(o?.counted ?? O.counts);
async function go(suite, parts, ref = O.with) {
  const now = versionOf(O.of), was = ref ? versionOf(ref) : null; for (const v of [now, was]) if (v) buildOf(v); if (!was) return finish((await measure([now], suite, parts))[0], []);
  const f = path.join(HOME, 'counts', `${was.commit}-${env.digest([tools(), process.version, parts.filter(isCount).map(([p, o]) => [p, { ...o, list: o?.list?.map((s) => s.id) }])])}.json`), fixed = !was.here && was.root.startsWith(HOME) && parts.every(isCount); if (fixed && fs.existsSync(f)) { say(`${was.name} ${was.commit} was counted before`); return finish((await measure([now], suite, parts))[0], [{ name: was.name, kind: 'main', result: env.read(f) }]); }
  const [a, b] = await measure([now, was], suite, parts); if (fixed && !b.failed.some((q) => !/cannot play a match/.test(q.why))) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(b)); } return finish(a, [{ name: was.name, kind: 'main', result: b }]);
}
const needCard = () => { if (!cardHere()) say('There is no graphics card here. The pictures are drawn by the processor, and their times say nothing about a player\'s computer.'); };
const LINE = async (v) => { // the real thing: two browsers and a relay between them that loses packets (tools/assess/hosted.mjs)
  const { findChrome } = await import('./lib/chrome.mjs'), out = buildOf(v, 'net'), r = spawnSync(process.execPath, [path.join(env.ROOT, 'tools/assess/hosted.mjs'), out, '--guests', '2', '--line'], { cwd: env.ROOT, encoding: 'utf8', timeout: 400_000, env: { ...process.env, CHROME: findChrome(), CHROME_FLAGS: cardHere() ? '' : '--no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader' } }), text = (r.stdout ?? '').trim(); if (r.error || r.status || /^FAILED/m.test(text)) throw new Error(`The two browsers did not finish: ${r.error?.message ?? (text.match(/^FAILED.*/m)?.[0] || r.stderr?.slice(-300))}`);
  const metrics = {}, lines = text.split('\n'); for (const l of lines) { const m = l.match(/guest 1, (\d+) ms each way, up to (\d+) ms more, ([\d.]+)% lost/), n = l.match(/([\d.]+) snapshots a second.*?99% (\d+), worst (\d+); (\d+) gaps/); if (!m || !n) continue; const p = `line/${m[1]}ms-${m[2]}ms-${m[3]}%`; metrics[`${p}/rate`] = metric(+n[1], 'a second', 'measured'); metrics[`${p}/gap.p99`] = metric(+n[2], 'ms', 'measured'); metrics[`${p}/gap.worst`] = metric(+n[3], 'ms', 'measured'); metrics[`${p}/late`] = metric(+n[4], 'gaps', 'measured'); }
  if (!Object.keys(metrics).length) throw new Error(`Nothing could be read from what they said:\n${text.slice(0, 500)}`); return { metrics, line: lines }; };

const WHICH = { // which checks a kind of work needs, and why
  model: ['npm run perf -- model <id>', 'npm run perf -- assets'], ship: ['npm run perf -- model <id>', 'npm run perf -- quick', 'npm run perf -- compare --work ship  (needs the graphics card)'], people: ['npm run perf -- model person', 'npm run perf -- render --group people  (needs the graphics card)', 'npm run perf -- render --only carrier-deck'], crew: ['npm run perf -- render --group people  (needs the graphics card)', 'npm run perf -- render --only carrier-deck,carrier-launch'], animal: ['npm run perf -- model <id>', 'npm run perf -- compare --only sea-life  (needs the graphics card)'],
  effect: ['npm run perf -- quick', 'npm run perf -- compare --work effect  (needs the graphics card)', 'npm run perf -- leak'], light: ['npm run perf -- quick', 'npm run perf -- compare --work light  (needs the graphics card)'], water: ['npm run perf -- quick', 'npm run perf -- compare --work water  (needs the graphics card)'],
  map: ['npm run perf -- quick', 'npm run perf -- compare --work map  (needs the graphics card)', 'npm run perf -- startup  (needs the graphics card)', 'npm run perf -- leak'], gameplay: ['npm run perf -- sim --with main', 'npm run perf -- net --with main'], menu: ['npm run perf -- compare --group menu  (needs the graphics card)', 'npm run perf -- startup  (needs the graphics card)'],
};
function plan() {
  let kinds = rest.flatMap((k) => k.split(',')); for (const k of kinds) if (!WHICH[k]) throw new Error(`No kind of work called ${k}. There are: ${Object.keys(WHICH).join(' ')}`);
  if (!kinds.length) { spawnSync('git', ['fetch', '-q', 'origin', 'main'], { cwd: env.ROOT, timeout: 30_000 }); const base = env.git(env.ROOT, 'merge-base', 'HEAD', 'origin/main') ?? 'HEAD', files = `${env.git(env.ROOT, 'diff', '--name-only', base) ?? ''}\n${env.git(env.ROOT, 'ls-files', '--others', '--exclude-standard') ?? ''}`.split('\n').filter((f) => /^(src|index|vite|package)/.test(f)), has = (r) => files.some((f) => r.test(f)); if (!files.length) { console.log('Nothing of the game has changed against main, so nothing has to be measured.'); return; }
    kinds = [[/^src\/(sim|net)\/(?!terrain|maps|noise)/, 'gameplay'], [/people|crew/, 'people'], [/fish|whale|shark/, 'animal'], [/ship|carrier|deck|hangar|boat|submarine/, 'ship'], [/\.glb$|jet|helicopter|missile|torpedo|weapon|arms/, 'model'], [/fire|smoke|blast|nuclear|splash|trail|tracer|wreck|breakup|burn/, 'effect'], [/water|wave|ocean|caustic|mirror|waterline|wake/, 'water'], [/light|sky|sun|glow|stage|shade|night/, 'light'], [/terrain|maps|seabed|ground|noise|wood/, 'map'], [/^src\/ui\/|main\.js|\.css$/, 'menu']].filter(([r]) => has(r)).map(([, k]) => k); console.log(`${files.length} files of the game changed: ${kinds.join(', ') || 'nothing that is known to cost much'}`); }
  const l = [...new Set(kinds.flatMap((k) => WHICH[k]))]; console.log(l.length ? `Run these, in this order:\n${l.map((c) => `  ${c}`).join('\n')}\nBefore the pull request, npm run perf -- quick covers what the automatic check on GitHub looks at.` : 'npm run perf -- quick is enough.');
}

const RUN = {
  help: () => console.log(HELP), plan,
  quick: () => go('quick', [...quickCounts(), ['sim', { set: 'quick', counted: O.counts || !cardHere() }], ...(cardHere() && !O.counts ? [['times', { list: choose({ quick: true }) }]] : [])]),
  // For GitHub: everything that is the same on every computer, against the version it is to go into
  ci: () => go('ci', [...quickCounts(), ['sim', { set: 'quick', counted: true }]], O.with ?? 'main'),
  assets: () => go('assets', [['assets']]), sim: async () => { if (O.profile) { const r = (await profileOf(versionOf().root, [O.only ?? 'mixed:2']))[0].profile; console.log(`Where the time of the rules goes (${O.only ?? 'mixed:2'}), in percent\n${r.files.slice(0, 20).map((f) => `${String(f.share).padStart(6)}  ${f.name}`).join('\n')}\n\nBy function\n${r.functions.map((f) => `${String(f.share).padStart(6)}  ${f.name}`).join('\n')}`); return; } await go('sim', [['sim']]); },
  net: async () => { if (O.line) { if (!cardHere()) throw new Error('This opens three real copies of the game at once, which takes too long without a graphics card. Run it on a computer that has one'); await go('line', [['line']]); return; } await go('net', [['net']]); },
  model: () => { if (!rest[0]) throw new Error('Which model? npm run perf -- model destroyer. The names are those of the model viewer (npm run inspect)'); const ids = rest[0].split(','), kinds = ids.map((i) => KIND_OF[i]).filter(Boolean); return go(`model-${ids.join('-')}`, [['look', { ids, time: cardHere() && !O.counts }], ...(kinds.length ? [['copies', { kinds }]] : [])]); },
  models: () => go('models', [['assets'], ['look'], ['copies']]),
  render: () => { needCard(); const list = picked(); return go(`render-${env.digest(list.map((s) => s.id)).slice(0, 6)}`, O.passes ? [['passes', { list }]] : O.counts ? [['counts', { list }]] : [['counts', { list }], ['times', { list }]]); },
  startup: async () => { needCard(); await go('startup', [['assets'], ['startup']]); if (O.profile) { const p = await profile(versionOf(), { w, h, count: !cardHere() }); console.log(`\nWhat the page's own thread does while loading, in percent\n${p.files.slice(0, 20).map((f) => `${String(f.share).padStart(6)}  ${f.name}`).join('\n')}`); } },
  leak: () => { const c = O.only?.split(','); for (const k of c ?? []) if (!CYCLES.includes(k)) throw new Error(`There are: ${CYCLES.join(' ')}`); return go('leak', [['leak', c ? { cycles: c } : {}]]); },
  soak: () => { needCard(); return go('soak', [['soak']]); },
  full: () => { needCard(); const list = SCENARIOS.filter((s) => O.stress || s.kind !== 'stress'); return go('full', [...quickCounts().filter(([p]) => p !== 'counts'), ['counts', { list }], ['sim', { set: 'full' }], ['times', { list }], ['startup'], ['leak']]); },
  compare: () => { const ref = rest[0] ?? O.with ?? 'main', some = O.only || O.group || O.work, list = some ? picked() : choose({ quick: true }); if (!some) return go('compare', [...quickCounts(), ['sim', { set: 'quick' }], ...(cardHere() && !O.counts ? [['times', { list }]] : [])], ref); needCard(); return go('compare', [['counts', { list }], ...(O.counts ? [] : [['times', { list }]])], ref); },
  report() { const files = rest.length ? rest : kept().slice(-1); if (!files.length) throw new Error('Nothing has been measured yet'); const r = env.read(files[0]); if (files[1]) { const q = env.read(files[1]), why = env.apart(r.env, q.env); if (why.length) console.log(`Their times cannot be compared: ${why.join(', ')}. Counts can.`); return void finish(r, [{ name: `${q.version.branch ?? ''} ${q.version.commit}`, kind: 'main', result: q }], { store: false }); } finish(r, [], { store: false }); },
  baseline() { const f = O.file ?? kept().at(-1); if (!f) throw new Error('Nothing has been measured yet'); const r = env.read(f); if (r.version.commit !== env.version(env.ROOT).commit) throw new Error(`The last result is of ${r.version.commit}, not of the version that is here. Measure this one first, or name a result with --file`); if (r.version.changed) throw new Error('That was measured with changes that are not committed. Commit them, measure again, then approve'); if (r.env.quiet && !r.env.quiet.ok && r.env.class === 'hardware') throw new Error('The computer was busy when that was measured. Measure again when it is quiet'); for (const b of approve(r, O.reason, { only: O.only })) { console.log(`${b.file}: ${b.count} numbers, ${b.changed.length} of them changed`); for (const [k, x, y] of b.changed.slice(0, 30)) console.log(`  ${k}: ${num(x)} to ${num(y)}`); } console.log('Commit the file. The pull request has to say what was approved.'); },
  live() { spawn(process.execPath, [path.join(env.ROOT, 'node_modules/vite/bin/vite.js'), '--port', '5181', '--open', '/?perf'], { cwd: env.ROOT, stdio: 'inherit' }); },
};
if (!RUN[what]) { console.error(`No check called ${what}.\n\n${HELP}`); process.exit(2); }
try { const t = Date.now(); await (O.help ? RUN.help() : RUN[what]()); if (!['help', 'plan', 'live', 'baseline', 'report'].includes(what)) say(`${num((Date.now() - t) / 60_000)} minutes on ${os.cpus()[0].model.trim()}`); } catch (e) { console.error(process.env.DEBUG ? e.stack : e.message); process.exit(2); }
