// The performance checks (tools/perf): that the arithmetic is right, that a slowdown is found and noise is not, and that nothing of it reaches the players
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { frameStats, quantile, median, spread, slope, boundBy } from '../tools/perf/lib/stats.mjs';
import { checkAllowances, compare, ruleFor, special } from '../tools/perf/lib/compare.mjs';
import { approve, approved, sealed, DIR } from '../tools/perf/lib/baseline.mjs';
import { apart, classOf, digest } from '../tools/perf/lib/env.mjs';
import { auditAssets, pictureSize } from '../tools/perf/lib/assets.mjs';
import { growing } from '../tools/perf/lib/leak.mjs';
import { markdown, html } from '../tools/perf/lib/report.mjs';
import { choose, SCENARIOS, WORK } from '../tools/perf/scenarios.mjs';
import { digestLive, merge, metric, spreadOf } from '../tools/perf/lib/render.mjs';

const budgets = JSON.parse(fs.readFileSync('tools/perf/budgets.json', 'utf8')), exceptions = JSON.parse(fs.readFileSync('tools/perf/exceptions.json', 'utf8'));
const machine = { cpu: 'Some processor', platform: 'linux', node: 'v22.1.0', os: 'x' }, page = { renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti Direct3D11)', drawn: [3440, 1440], screen: [3440, 1440], quality: 'high', browser: 'Chrome/1' };
const result = (metrics, more = {}) => ({ at: '2026-12-29T00:00:00Z', suite: 'x', version: { commit: 'abc' }, set: 's', env: { machine, page, class: 'hardware' }, detail: { sea: { title: 'The sea', kind: 'usual' } }, metrics, failed: [], problems: [], ...more });
const counted = (v, unit = 'calls') => metric(v, unit, 'counted'), timed = (runs, unit = 'ms') => metric(median(runs), unit, 'measured', runs), against = (now, was, o = {}) => compare(result(now, o.now), [{ name: 'main', kind: 'main', result: result(was, o.was) }], budgets, o.exceptions ?? [], { today: '2026-12-29' }), level = (v, k) => v.rows.find((r) => r.name === k)?.level;

test('numbers about frames mean what they say', () => {
  const even = frameStats(Array(1000).fill(10)); assert.equal(even.fps, 100); assert.equal(even.low1, 100); assert.equal(even.pacing, 0); assert.equal(even.stutters, 0);
  const l = Array(1000).fill(10); for (let i = 100; i < 1000; i += 100) l[i] = 60; const s = frameStats(l); assert.equal(s.stutters, 9); assert.ok(Math.abs(s.low1 - 1000 / 55) < 0.01); assert.equal(s.worst, 60); assert.equal(s.over['50'], 9); assert.equal(s.median, 10); assert.equal(s.low01, undefined); // too few frames for one in a thousand
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2); assert.equal(median([4, 1, 3, 2]), 2.5); assert.equal(spread([5, 5, 5]), 0); assert.equal(slope([0, 1, 2], [1, 3, 5]), 2); assert.equal(frameStats([]), null); assert.deepEqual(spreadOf([2.1, 2.9, 17, 400]), { 2: 2, 17: 1, 100: 1 });
  assert.equal(boundBy({ work: 9, gpu: 3, frame: 10 }), 'processor'); assert.equal(boundBy({ work: 3, gpu: 9, frame: 10 }), 'graphics card'); assert.equal(boundBy({ work: 2, gpu: 2, frame: 10 }), 'neither'); assert.equal(boundBy({ work: 2, gpu: null, frame: 10 }), 'unknown');
});

test('counts that grow are found, in the right degree', () => {
  const v = against({ 'sea/draws.mean': counted(1400), 'land/draws.mean': counted(1130), 'air/draws.mean': counted(1060), 'night/draws.mean': counted(1005), 'day/draws.mean': counted(800), 'sea/programs.new': counted(1), 'net/usual/join.player': counted(20000, 'bytes') }, { 'sea/draws.mean': counted(1000), 'land/draws.mean': counted(1000), 'air/draws.mean': counted(1000), 'night/draws.mean': counted(1000), 'day/draws.mean': counted(1000), 'sea/programs.new': counted(0), 'net/usual/join.player': counted(10000, 'bytes') });
  assert.equal(level(v, 'sea/draws.mean'), 'critical'); assert.equal(level(v, 'land/draws.mean'), 'warning'); assert.equal(level(v, 'air/draws.mean'), 'info'); assert.equal(level(v, 'night/draws.mean'), 'same'); assert.equal(level(v, 'day/draws.mean'), 'better'); assert.equal(level(v, 'sea/programs.new'), 'critical'); assert.equal(level(v, 'net/usual/join.player'), 'critical'); assert.equal(v.status, 'critical');
});
test('a small number may double without an alarm', () => { assert.equal(level(against({ 'sea/draws.mean': counted(8) }, { 'sea/draws.mean': counted(4) }), 'sea/draws.mean'), 'same'); });

test('times: noise is let go by, a real slowdown is not', () => {
  const was = { 'sea/frame.mean': timed([8.0, 8.2, 8.1]), 'sea/fps.mean': timed([125, 122, 123], 'fps') };
  for (const now of [[8.1, 8.3, 8.0], [8.6, 8.1, 8.3], [7.9, 8.2, 8.5]]) assert.equal(level(against({ 'sea/frame.mean': timed(now) }, was), 'sea/frame.mean'), 'same');
  assert.equal(level(against({ 'sea/frame.mean': timed([9.3, 9.5, 9.2]) }, was), 'sea/frame.mean'), 'warning'); assert.equal(level(against({ 'sea/frame.mean': timed([12, 12.4, 11.9]) }, was), 'sea/frame.mean'), 'critical');
  assert.equal(level(against({ 'sea/fps.mean': timed([80, 82, 79], 'fps') }, was), 'sea/fps.mean'), 'critical'); assert.equal(level(against({ 'sea/fps.mean': timed([160, 158, 161], 'fps') }, was), 'sea/fps.mean'), 'better');
  const v = against({ 'sea/frame.mean': timed([12, 12.4, 11.9]) }, was); assert.equal(v.blocking.length, 0); assert.equal(v.status, 'warning'); // times advise, they never block
  assert.notEqual(level(against({ 'sea/frame.mean': timed([12]) }, { 'sea/frame.mean': timed([8]) }), 'sea/frame.mean'), 'critical'); // one run proves nothing
});
test('times of different computers, or without a graphics card, are never compared', () => {
  const other = { env: { machine: { ...machine, cpu: 'Another' }, page, class: 'hardware' } }, v = against({ 'sea/frame.mean': timed([20, 20, 20]) }, { 'sea/frame.mean': timed([8, 8, 8]) }, { was: other }); assert.equal(level(v, 'sea/frame.mean'), 'same'); assert.equal(v.apart.length, 1);
  const soft = { env: { machine, page: { ...page, renderer: 'SwiftShader' }, class: 'software' } }, w = against({ 'sea/fps.mean': timed([2, 2, 2], 'fps') }, { 'sea/fps.mean': timed([4, 4, 4], 'fps') }, { now: soft, was: soft }); assert.equal(level(w, 'sea/fps.mean'), 'same'); assert.ok(w.rows[0].void);
  assert.equal(classOf('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))'), 'software'); assert.equal(classOf(page.renderer), 'hardware'); assert.equal(classOf(null), 'none'); assert.ok(apart({ machine, page, class: 'hardware' }, { machine, page: { ...page, drawn: [1, 1] }, class: 'hardware' }).length);
});
test('hard limits and frame rates to reach', () => {
  assert.equal(level(against({ 'net/usual/piece.largest': counted(16400, 'bytes') }, { 'net/usual/piece.largest': counted(12000, 'bytes') }), 'net/usual/piece.largest'), 'critical');
  const old = against({ 'net/usual/piece.largest': counted(16400, 'bytes') }, { 'net/usual/piece.largest': counted(16400, 'bytes') }); assert.equal(level(old, 'net/usual/piece.largest'), 'warning'); assert.equal(old.blocking.length, 0); // seen, but it is not this change that did it
  assert.equal(level(against({ 'leak/match/programs': counted(1, 'programs a round') }, {}), 'leak/match/programs'), 'critical');
  assert.equal(level(against({ 'sea/fps.mean': timed([90, 91, 90], 'fps') }, { 'sea/fps.mean': timed([90, 91, 90], 'fps') }), 'sea/fps.mean'), 'warning'); assert.equal(level(against({ 'sea/fps.mean': timed([110, 111, 110], 'fps') }, { 'sea/fps.mean': timed([110, 111, 110], 'fps') }), 'sea/fps.mean'), 'same');
});
test('something new is said once and weighed by its kind', () => {
  const v = against({ 'asset/new.glb/card': metric(300, 'MB', 'estimated') }, {}); assert.equal(level(v, 'asset/new.glb/card'), 'warning'); assert.match(v.rows[0].why.join(), /kind is not known/);
  assert.ok(special('asset/destroyer.glb/card', result({}), budgets).warn > 0); for (const f of fs.readdirSync('src/assets').filter((n) => n.endsWith('.glb'))) assert.ok(budgets.classes[budgets.which[f]], `${f} has no kind in tools/perf/budgets.json`);
});
test('an allowance holds up to its number, until its day, and for nothing else', () => {
  const now = { 'sea/draws.mean': counted(1400), 'land/draws.mean': counted(1400) }, was = { 'sea/draws.mean': counted(1000), 'land/draws.mean': counted(1000) }, e = { metric: 'sea/draws.mean', upTo: 1450, reason: 'The new harbour', until: '2027-01-31' }, look = (x) => level(against(now, was, { exceptions: [{ ...e, ...x }] }), 'sea/draws.mean');
  assert.equal(look({}), 'info'); assert.equal(look({ upTo: 1300 }), 'critical'); assert.equal(look({ until: '2026-12-01' }), 'critical'); assert.equal(level(against(now, was, { exceptions: [e] }), 'land/draws.mean'), 'critical');
  for (const x of exceptions) for (const k of ['metric', 'upTo', 'reason', 'benefit', 'feature', 'cost', 'review', 'until']) assert.ok(x[k], `an allowance needs "${k}"`);
});
test('what was there before is seen, but not blamed on this change', () => {
  const now = { 'sea/draws.mean': counted(1400) }, v = compare(result(now), [{ name: 'main', kind: 'main', result: result(now) }, { name: 'approved', kind: 'approved', result: result({ 'sea/draws.mean': counted(1000) }) }], budgets); assert.equal(level(v, 'sea/draws.mean'), 'warning'); assert.equal(v.blocking.length, 0);
});
test('a comparison that is missing is said, and never looks like a good result', () => {
  const r = result({ 'sea/draws.mean': counted(9000) }), v = compare(r, [{ name: 'main', kind: 'main', result: result({}, { failed: [{ id: 'sea', why: 'It broke' }] }) }], budgets); assert.equal(v.missing.length, 1); assert.match(markdown(r, v), /not everything could be compared/); assert.match(markdown(r, v), /It broke/);
});
test('the run before can advise, not block', () => {
  const now = { 'sea/draws.mean': counted(1400) }, v = compare(result(now), [{ name: 'main', kind: 'main', result: result(now) }, { name: 'before', kind: 'previous', result: result({ 'sea/draws.mean': counted(1000) }) }], budgets); assert.equal(level(v, 'sea/draws.mean'), 'info'); assert.equal(v.status, 'good');
});
test('an allowance with a mistake in it is refused', () => {
  assert.equal(checkAllowances(exceptions), exceptions); const [e] = exceptions; for (const bad of [{ upTo: undefined, upto: 5 }, { until: undefined }, { until: 'soon' }, { reason: '' }, { metric: 'asset/jet.glb/*' }]) assert.throws(() => checkAllowances([{ ...e, ...bad }]), /Allowance 1/);
  const now = { 'sea/draws.mean': counted(1400) }, was = { 'sea/draws.mean': counted(1000) }, a = { metric: 'sea/draws.mean', upTo: 1450, reason: 'x' }; assert.equal(level(against(now, was, { exceptions: [{ ...a, until: '2026-01-01' }, { ...a, until: '2027-01-01' }] }), 'sea/draws.mean'), 'info'); // the renewal counts, not the one that has ended
});
test('a graphics program that only the first run needed is not lost among the others', () => {
  const run = (n) => ({ frames: Object.fromEntries(['ms', 't', 'work', 'gpu', 'calls', 'tris', 'heap'].map((k) => [k, Array(50).fill(10)])), before: { programs: 100, card: { peak: 1 } }, after: { programs: 100 + n, card: { peak: 1 } }, counts: [{}], longTasks: [], uploadBytes: 0, setup: 1 }); assert.equal(digestLive('sea', [run(5), run(0), run(0)]).metrics['sea/live.programs.new'].v, 5); assert.equal(level(against({ 'sea/live.programs.new': counted(5, 'programs') }, {}), 'sea/live.programs.new'), 'critical');
});
test('numbers that depend on their surroundings are only held against the same ones', () => {
  assert.equal(level(against({ 'sea/memory.card': metric(1500, 'MB', 'estimated') }, { 'sea/memory.card': metric(900, 'MB', 'estimated') }, { was: { set: 'other' } }), 'sea/memory.card'), 'same'); assert.equal(level(against({ 'loaded/memory.total': metric(1500, 'MB', 'estimated') }, { 'loaded/memory.total': metric(900, 'MB', 'estimated') }, { now: { counted: [3440, 1440] }, was: { counted: [1920, 1080] } }), 'loaded/memory.total'), 'same'); assert.equal(level(against({ 'sim/usual-1/work': counted(9000) }, { 'sim/usual-1/work': counted(5000) }, { was: { env: { machine: { ...machine, node: 'v24.0.0' }, page, class: 'hardware' } } }), 'sim/usual-1/work'), 'same');
});
test('what a check no longer measures is said', () => { assert.deepEqual(against({}, { 'sea/draws.mean': counted(5) }).gone, ['sea/draws.mean']); });

test('the approved state only changes with a reason, and never by hand', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-test-')); try {
    const r = result({ 'sea/draws.mean': counted(1000), 'sea/fps.mean': timed([90, 91, 92], 'fps') }); assert.throws(() => approve(r, '', { dir }), /Say why/); assert.throws(() => approve({ ...r, failed: [{ id: 'x', why: 'y' }] }, 'a good long reason', { dir }), /failed/); approve(r, 'The first approved state', { dir }); assert.equal(fs.readdirSync(dir).length, 2); assert.equal(approved(r, dir).length, 2);
    const [done] = approve(result({ 'sea/draws.mean': counted(1100), 'land/draws.mean': counted(7) }), 'The new harbour was approved', { dir }); assert.deepEqual(done.changed, [['sea/draws.mean', 1000, 1100]]); const f = path.join(dir, 'counts.json'), b = JSON.parse(fs.readFileSync(f)); assert.equal(b.history.length, 1); assert.ok(sealed(b)); assert.ok(!sealed({ ...b, approved: { ...b.approved, reason: 'Another one' } }));
    approve(result({ 'sim/x/work': counted(5) }, { env: { machine: { ...machine, node: 'v24.0.0' }, page, class: 'hardware' }, set: 'other' }), 'Only the simulation this time', { dir }); const c = JSON.parse(fs.readFileSync(f)), of = (k) => c.conditions[c.metrics[k].c]; assert.equal(of('sea/draws.mean').node, 'v22'); assert.equal(of('sea/draws.mean').set, 's'); assert.equal(of('sim/x/work').node, 'v24'); // each number keeps the conditions it was found under
    approve(result({ 'sea/draws.mean': counted(1300), 'sky/draws.mean': counted(3), 'sea/fps.mean': timed([90, 91, 92], 'fps') }), 'Times of the graphics card', { dir }); const d = JSON.parse(fs.readFileSync(f)).metrics; assert.equal(d['sea/draws.mean'].v, 1100); assert.equal(d['sky/draws.mean'].v, 3); // a run for times adds counts, and changes none
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('1100', '1900')); assert.throws(() => approved(r, dir), /by hand/); assert.throws(() => approve(r, 'Another good reason', { dir }), /by hand/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  if (fs.existsSync(DIR)) for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith('.json'))) assert.ok(sealed(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))), `${f} was changed by hand: npm run perf -- baseline --reason "..."`);
});
test('something left behind each round is told from ups and downs', () => {
  const rows = (l) => l.map((v) => ({ v })); assert.ok(growing(rows([5, 9, 10, 12, 14, 16, 18, 20]), 'v').steady); assert.equal(growing(rows([5, 9, 10, 10, 10, 10, 10, 10]), 'v').steady, false); assert.equal(growing(rows([5, 9, 10, 14, 9, 13, 10, 12]), 'v').steady, false); assert.equal(growing(rows([1, 5, 9, 10, 10, 10, 10, 10]), 'v').steady, false);
});
test('runs taken in turns come together', () => { const m = merge([1, 2, 3].map((v) => ({ metrics: { a: timed([v]), b: counted(4) } }))); assert.deepEqual(m.metrics.a.runs, [1, 2, 3]); assert.equal(m.metrics.a.v, 2); assert.equal(m.metrics.b.v, 4); });

test('files are weighed as they are, and the same one twice is noticed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-test-')), src = fs.readdirSync('src/assets').find((f) => f === 'buoy.glb'); try {
    fs.mkdirSync(path.join(dir, 'src/assets'), { recursive: true }); fs.copyFileSync(`src/assets/${src}`, path.join(dir, 'src/assets/a.glb')); const one = auditAssets(dir); assert.equal(one.twice.length, 0); assert.ok(one.files[0].triangles > 1000 && one.files[0].card > 1e6); fs.copyFileSync(`src/assets/${src}`, path.join(dir, 'src/assets/b.glb')); assert.ok(auditAssets(dir).twice.length >= 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); } assert.equal(pictureSize(Buffer.from('nothing at all')), null); assert.equal(auditAssets('.').twice.length, 0);
});
test('every scene has a name of its own, and every number a budget', () => {
  assert.equal(new Set(SCENARIOS.map((s) => s.id)).size, SCENARIOS.length); for (const s of SCENARIOS) { assert.ok(s.title && ['usual', 'heavy', 'stress'].includes(s.kind) && s.when.length, s.id); assert.ok(s.when.every((w) => WORK.includes(w)), s.id); } for (const w of WORK) assert.ok(choose({ work: w }).length, w);
  assert.throws(() => choose({ only: 'nothing' })); assert.ok(choose({ quick: true }).every((s) => !s.dev && s.kind !== 'stress'));
  for (const k of ['sea/draws.mean', 'sea/fps.low1', 'loaded/programs', 'sim/usual-1/tick', 'net/usual/kbit.host', 'asset/x/y.glb/card', 'copy/jets/each.draws', 'look/jet/0/triangles', 'sea/lookups', 'sea/frames.below60', 'sea/frame.below60.longest', 'sea/garbage', 'leak/match/heap', 'asset/x.glb/draws', 'startup/cold.menu', 'build/first.sent']) assert.ok(ruleFor(budgets, k) && !ruleFor(budgets, k).skip, k);
});
test('the plans name only scenes that exist, and give each step a limit', () => {
  for (const f of fs.readdirSync('tools/perf/plans')) for (const s of JSON.parse(fs.readFileSync(`tools/perf/plans/${f}`, 'utf8'))) { assert.ok(s.name && s.minutes > 0 && s.args.length, f); const i = s.args.indexOf('--only'); if (i >= 0) { const l = s.args[i + 1]; assert.equal(choose({ only: l }).length, l.split(',').length, `${f}, ${s.name}`); } }
});
test('the reports can be written, and names in them do no harm', () => {
  const r = result({ 'sea/draws.mean': counted(1400), 'sea/fps.mean': timed([80, 81, 82], 'fps') }, { detail: { sea: { title: '<b>The sea</b>', kind: 'usual', bound: 'processor' } }, suite: 'test' }); r.version = { commit: 'abc', branch: '<script>', changed: false }; const v = compare(r, [{ name: 'main', kind: 'main', result: result({ 'sea/draws.mean': counted(1000) }) }], budgets), page = html(r, v, budgets); assert.ok(!page.includes('<script>') && !page.includes('<b>The sea')); assert.match(markdown(r, v), /Critical/);
});
test('nothing of the checks is in the game that players get', () => {
  const src = fs.readdirSync('src', { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.js')); for (const f of src.filter((n) => !n.startsWith('dev/'))) assert.ok(!/__perf|perfkit/.test(fs.readFileSync(`src/${f}`, 'utf8')), f); const asks = src.filter((f) => !f.startsWith('dev/') && fs.readFileSync(`src/${f}`, 'utf8').includes('dev/perf')); assert.deepEqual(asks, ['main.js']);
  if (fs.existsSync('dist/assets')) for (const f of fs.readdirSync('dist/assets').filter((n) => n.endsWith('.js'))) assert.ok(!fs.readFileSync(`dist/assets/${f}`, 'utf8').includes('perfkit'), f); assert.match(fs.readFileSync('.gitignore', 'utf8'), /^\.perf$/m); assert.equal(digest({ a: 1 }), digest({ a: 1 }));
});
