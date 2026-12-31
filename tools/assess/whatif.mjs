// What would leaving something out save? node tools/assess/whatif.mjs [--only carrier,fleet] [--size 3440x1440] [--quality high] [--turns 40]
//   --sends      what is sent to the graphics card in each frame, and by what
//   --again      materials for which three.js works out the program again in play
//   --differ     how much of the picture changes when each part is left out (nothing: it was drawn for nobody)
//   --split      how the processor's time divides over view, drawing and display
//   --profile    where the page's own thread spends its time in play, by file and by function
//   --garbage    what makes the memory that has to be cleared away
//   --plain      the same scene without smoothing of edges (multisampling), to compare the time of the card
// Needs a real graphics card for times, and a computer that does nothing else. Uses the scenes and the hidden browser of tools/perf. Changes nothing in the game.
import fs from 'node:fs';
import path from 'node:path';
import { findSourceMap, SourceMap } from 'node:module';
import { parseArgs } from 'node:util';
import { openGame, pageScript } from '../perf/lib/render.mjs';
import { buildOf, versionOf } from '../perf/lib/build.mjs';
import { play } from '../perf/lib/matches.mjs';
import { ROOT } from '../perf/lib/env.mjs';
import * as scenes from '../perf/scenarios.mjs';

const { values: O } = parseArgs({ options: { only: { type: 'string', default: 'typical,ships-near,carrier,fleet' }, size: { type: 'string', default: '3440x1440' }, quality: { type: 'string', default: 'high' }, turns: { type: 'string', default: '40' }, sends: { type: 'boolean' }, again: { type: 'boolean' }, split: { type: 'boolean' }, differ: { type: 'boolean' }, profile: { type: 'boolean' }, garbage: { type: 'boolean' }, plain: { type: 'boolean' }, json: { type: 'string' } } });
const all = Object.values(scenes).filter(Array.isArray).flat().filter((s) => s?.id), [w, h] = O.size.split('x').map(Number), out = {};
const read = O.profile || O.garbage, dist = buildOf(versionOf(), read ? 'read' : 'public'), maps = new Map();
const where = (url, line, column) => { const f = (url ?? '').split('/').pop().split('?')[0]; if (!f.endsWith('.js')) return url ? f : '(browser)'; if (!maps.has(f)) { const p = path.join(dist, 'assets', `${f}.map`); maps.set(f, fs.existsSync(p) ? new SourceMap(JSON.parse(fs.readFileSync(p, 'utf8'))) : null); } const e = maps.get(f)?.findEntry(line, column)?.originalSource; return e ? e.replace(/^.*?(node_modules\/|src\/)/, '$1') : f; };
const mid = `const mid = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length >> 2, m = s.slice(n, s.length - n); return m.reduce((a, b) => a + b, 0) / m.length; };`;
const script = pageScript('scenario.js').replace('const groups = opts.groups === false ? [] : [', 'const groups = window.__whatif ? window.__whatif({ stage, R, THREE: game.THREE }) : [').replace('const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];', mid);
if (!script.includes('__whatif({') || !script.includes(mid)) throw new Error('tools/perf/page/scenario.js has changed: whatif.mjs has to follow');
const what = fs.readFileSync(path.join(ROOT, 'tools/assess/whatif.js'), 'utf8');

for (const plain of O.plain ? [false, true, false, true] : [false]) {
  const g = await openGame({ dist, w, h }); try {
    if (plain) { // the page once more, this time asking for a picture without multisampling
      await g.page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return get.call(this, k, k === "webgl2" ? { ...o, antialias: false } : o); };' }); await g.page.send('Page.reload'); await new Promise((r) => setTimeout(r, 1500)); await g.page.until('window.bench && window.game', { timeout: 180000 });
    }
    console.log(`${g.seen.renderer}, ${w}x${h}, ${O.quality}${O.plain ? `, smoothing: ${await g.page.ev('game.stage.renderer.getContext().getParameter(game.stage.renderer.getContext().SAMPLES)')} samples` : ''}`);
    if (!read && !O.plain) await g.page.ev(`${what}; 1`);
    for (const id of O.only.split(',')) {
      const s = all.find((q) => q.id === id); if (!s) throw new Error(`No scene called ${id}`); let told = null; if (s.match) { told = `whatif-${s.match}.json`; fs.writeFileSync(path.join(dist, told), JSON.stringify(await play(ROOT, s.match))); }
      const o = { scenario: s, quality: O.quality, told, turns: +O.turns, frames: 4 };
      if (O.plain) { const r = await g.page.run(script, { ...o, how: 'live' }), m = (l) => { const q = l.filter((x) => x !== null); return q.reduce((a, b) => a + b, 0) / q.length; }; (out[id] ??= []).push({ plain, frame: m(r.frames.ms), work: m(r.frames.work), gpu: m(r.frames.gpu) }); console.log(id, JSON.stringify(out[id].at(-1))); } else if (O.differ) {
        await g.page.ev('window.__plainRender = game.stage.render; game.stage.render = function (...a) { const r = __plainRender.apply(this, a); window.__n = (window.__n ?? 0) + 1; if (__n === 400) { game.stage.render = __plainRender; window.__told = __differ({ stage: game.stage, R: game.stage.renderer, THREE: game.THREE }); } return r; }; window.__n = 0; 1');
        await g.page.run(script, { ...o, how: 'live', gpu: false }); out[id] = await g.page.ev('window.__told'); await g.page.ev('game.stage.render = __plainRender; 1'); console.log(`\n${id}   share of the picture that changes   largest change of 255`); for (const [k, n, m] of out[id] ?? []) console.log(`${k.padEnd(54)} ${n.toFixed(3).padStart(8)}% ${String(m).padStart(5)}`);
      } else if (O.split) {
        await g.page.ev('window.__cut ??= __split(game, window.__realNow ??= performance.now.bind(performance)); __cut.start(); 1');
        const r = await g.page.run(script, { ...o, how: 'live', gpu: false }), b = await g.page.ev('__cut.give()'), n = r.frames.work.length; out[id] = { ...b, work: r.frames.work.reduce((x, y) => x + y, 0) / n, frame: r.frames.ms.reduce((x, y) => x + y, 0) / n }; console.log(`\n${id}: ${out[id].work.toFixed(2)} ms of work in a frame of ${out[id].frame.toFixed(2)} ms (${b.frames} frames timed)\n${b.list.map(([k, v]) => `${v.toFixed(3).padStart(8)} ms  ${k}`).join('\n')}`);
      } else if (O.again) {
        await g.page.ev('window.__book = __again({ stage: game.stage }); window.__plainRender = game.stage.render; game.stage.render = function (...a) { __book.look(); return __plainRender.apply(this, a); }; 1');
        await g.page.run(script, { ...o, how: 'live', gpu: false }); const b = await g.page.ev('__book.give()'); out[id] = b; await g.page.ev('game.stage.render = __plainRender; 1'); console.log(`\n${id}: ${b.frames} frames, ${b.materials} materials, ${b.list.reduce((s, [, n]) => s + n, 0).toFixed(1)} times a frame\n${b.list.slice(0, 24).map(([k, n]) => `${n.toFixed(2).padStart(9)}  ${k}`).join('\n')}`);
      } else if (O.sends) {
        await g.page.ev('window.__book = __sends({ stage: game.stage }); if (!window.__plainRender) { window.__plainRender = game.stage.render; game.stage.render = function (...a) { __book.look(); return __plainRender.apply(this, a); }; } 1');
        const r = await g.page.run(script, { ...o, how: 'live', gpu: false }), b = await g.page.ev('__book.give()'); out[id] = { frames: r.frames.ms.length, uploadKB: r.uploadBytes / 1024 / r.frames.ms.length, list: b.list }; await g.page.ev('game.stage.render = __plainRender; delete window.__plainRender; 1');
        console.log(`\n${id}: ${out[id].uploadKB.toFixed(0)} KB a frame\n${b.list.slice(0, 16).map(([k, n]) => `${n.toFixed(1).padStart(9)} KB  ${k}`).join('\n')}`);
      } else if (read) {
        const P = g.page; if (O.profile) { await P.send('Profiler.enable'); await P.send('Profiler.setSamplingInterval', { interval: 200 }); await P.send('Profiler.start'); } else { await P.send('HeapProfiler.enable'); await P.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
        const r = await P.run(script, { ...o, how: 'live', gpu: false }), n = r.frames.ms.length, files = {}, fns = {}, note = (c, v) => { const f = where(c.url, c.lineNumber, c.columnNumber), k = `${c.functionName || '(unnamed)'}  ${f}`; files[f] = (files[f] ?? 0) + v; fns[k] = (fns[k] ?? 0) + v; }; let unit = 'ms';
        if (O.profile) { const { profile: p } = await P.send('Profiler.stop'), by = new Map(p.nodes.map((q) => [q.id, q])); let sum = 0; p.samples.forEach((q, i) => { const d = p.timeDeltas[i] / 1000; sum += d; note(by.get(q).callFrame, d); }); out[id] = { seconds: sum / 1000, frames: n }; } else { unit = 'KB'; const { profile: p } = await P.send('HeapProfiler.stopSampling'); (function go(q) { note(q.callFrame, q.selfSize / 1024); q.children.forEach(go); })(p.head); }
        const total = Object.values(files).reduce((a, b) => a + b, 0), list = (q, m) => Object.entries(q).sort((a, b) => b[1] - a[1]).slice(0, m).map(([k, v]) => [k, v / n, (v / total) * 100]); out[id] = { ...out[id], unit, frames: n, perFrame: total / n, files: list(files, 40), functions: list(fns, 60) };
        console.log(`\n${id}: ${n} frames, ${(total / n).toFixed(2)} ${unit} a frame (the seconds before the scene are in it too)\nBy file`); for (const [k, v, p] of out[id].files.slice(0, 26)) console.log(`${v.toFixed(3).padStart(9)} ${unit} ${p.toFixed(1).padStart(5)}%  ${k}`); console.log('By function'); for (const [k, v, p] of out[id].functions.slice(0, 34)) console.log(`${v.toFixed(3).padStart(9)} ${unit} ${p.toFixed(1).padStart(5)}%  ${k}`);
      } else {
        const r = await g.page.run(script, { ...o, how: 'passes' }), l = Object.entries(r.passes).filter(([k]) => k.startsWith('without')); out[id] = Object.fromEntries(l); console.log(`\n${id}   processor ms   card ms   draw calls`); for (const [k, q] of l) console.log(`${k.slice(9).padEnd(54)} ${q.cpu.toFixed(2).padStart(6)} ${(q.gpu ?? NaN).toFixed(2).padStart(8)} ${String(Math.round(q.calls)).padStart(7)}`);
      }
      if (told) fs.rmSync(path.join(dist, told), { force: true });
    }
    if (g.page.problems.length) console.log('Problems:', g.page.problems.join('\n'));
  } finally { await g.close(); }
}
if (O.json) fs.writeFileSync(O.json, JSON.stringify({ size: O.size, quality: O.quality, scenes: out }, null, 1));
