// What do the longest frames of a scene contain? node tools/assess/slow.mjs [--only most] [--runs 3] [--over 14] [--size 3440x1440] [--quality high] [--json file]
// For each frame longer than --over ms: where its time went (messages, blending, view, display, drawing), what the game was told in it, what was made or sent to the card, and what
// (--card: also what the browser's graphics process did, which is where the card is spoken to)
// the browser did meanwhile (memory clean-ups, from its own trace). At the end: what frames with a new snapshot cost more than those without. Needs a real graphics card and a quiet computer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { openGame, pageScript } from '../perf/lib/render.mjs';
import { buildOf, versionOf } from '../perf/lib/build.mjs';
import { play } from '../perf/lib/matches.mjs';
import { ROOT } from '../perf/lib/env.mjs';
import * as scenes from '../perf/scenarios.mjs';

const { values: O } = parseArgs({ options: { only: { type: 'string', default: 'most' }, runs: { type: 'string', default: '3' }, over: { type: 'string', default: '14' }, size: { type: 'string', default: '3440x1440' }, quality: { type: 'string', default: 'high' }, trace: { type: 'boolean', default: true }, card: { type: 'boolean' }, keep: { type: 'boolean' }, json: { type: 'string' } } });
const all = Object.values(scenes).filter(Array.isArray).flat().filter((s) => s?.id), [w, h] = O.size.split('x').map(Number), out = [];
const dist = buildOf(versionOf(), 'public'), script = pageScript('scenario.js');

// In the page. `clock` is the real one: a scene stops the page's own
const watch = (game, clock) => {
  const st = game.stage, R = st.renderer, gl = R.getContext(), frames = []; let f = null, depth = 0;
  const timed = (o, k, name, note) => { const own = o[k]; if (typeof own !== 'function') throw new Error(`Nothing called ${k}`); o[k] = function (...a) { const s = clock(); try { return own.apply(this, a); } finally { if (f) { f.t[name] = (f.t[name] ?? 0) + clock() - s; note?.(a, clock() - s); } } }; };
  const proto = Object.getPrototypeOf;
  timed(game, 'onMessage', 'messages', ([m], ms) => { f.told.push(m.t === 's' ? 'snapshot' : m.t === 'ev' ? `${m.ev.e}${typeof m.ev.k === 'string' ? `:${m.ev.k}` : ''}${ms > 0.5 ? ` (${ms.toFixed(1)} ms)` : ''}` : m.t); });
  timed(proto(game.interp), 'sample', 'blending'); timed(proto(st), 'update', 'view'); timed(proto(st), 'render', 'drawing'); timed(proto(game.hud), 'update', 'display'); timed(proto(game.hud), 'drawOverlay', 'overlay'); timed(proto(game.hud), 'drawMap', 'map');
  timed(st.effects, 'update', ' view: effects'); timed(st.wakes, 'update', ' view: wakes'); timed(st.seabed.userData, 'show', ' view: sea floor');
  { const own = R.render; R.render = function (s, c) { const a = clock(), n = R.info.render.calls; depth++; try { return own.call(this, s, c); } finally { depth--; if (f && !depth) { const t = R.getRenderTarget(), k = ` drawing: ${s === st.scene ? 'the scene' : s.name || 'another'} to ${t ? t.texture?.name || `${t.width}x${t.height}` : 'the screen'}`; f.t[k] = (f.t[k] ?? 0) + clock() - a; f.calls = (f.calls ?? 0) + R.info.render.calls - n; } } }; }
  for (const k of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap', 'compileShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog', 'readPixels', 'getBufferSubData', 'clientWaitSync', 'createTexture', 'createBuffer', 'texSubImage3D']) { const own = gl[k]; if (own) gl[k] = function (...a) { const s = clock(); const r = own.apply(this, a); if (f) { const q = (f.gl[k] ??= [0, 0, 0]); q[0]++; q[1] += clock() - s; for (const v of a) if (ArrayBuffer.isView(v)) q[2] += v.byteLength; } return r; }; }
  // Whose shapes are made anew: the array of each new buffer over 100 kB, looked up among what is in the scene
  const born = {}, whose = (arr) => { let hit = null; const seek = (root, from) => root?.traverse?.((o) => { if (hit || !o.geometry) return; const g = o.geometry; for (const [k, a] of [...Object.entries(g.attributes), ['index', g.index], ['instanceMatrix', o.instanceMatrix], ['instanceColor', o.instanceColor]]) if (a && (a.array === arr || a.data?.array === arr)) { let p = o, n = []; for (let i = 0; p && i < 5; i++, p = p.parent) n.unshift(p.name || p.type); hit = `${n.join('/')} [${k}, ${o.material?.name || o.material?.type}, usage ${a.usage ?? a.data?.usage}]`; } }); seek(st.scene); return hit ?? 'not in the scene'; };
  { const own = gl.bufferData; gl.bufferData = function (t, d, ...a) { if (f && f.gl.bufferData?.[0] > 30) (f.many ??= {})[whose(d).replace(/ \[.*/, '')] = (f.many[whose(d).replace(/ \[.*/, '')] ?? 0) + 1; if (f && d?.byteLength > 1e5) { const k = `${whose(d)} ${(d.byteLength / 1048576).toFixed(2)} MB`; const q = (born[k] ??= { times: 0, first: f.at, last: 0 }); q.times++; q.last = f.at; (f.made ??= []).push(k); } return own.call(this, t, d, ...a); }; }
  const page = []; new MutationObserver((l) => { for (const m of l) if (m.target.className !== m.oldValue) page.push([clock(), `${m.target.dataset?.r ?? m.target.dataset?.s ?? m.target.tagName}: "${m.oldValue}" to "${m.attributeName === 'class' ? m.target.className : m.target.getAttribute(m.attributeName)}"`]); if (page.length > 60) page.splice(0, page.length - 60); }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden'] });
  // What each thing in the scene is told to do (its userData functions), if it takes over half a millisecond
  const met = new WeakSet(), meet = () => { for (const [key, o] of st.objects) if (!met.has(o)) { met.add(o); const u = o.userData; for (const k of Object.keys(u)) if (typeof u[k] === 'function' && !u[k].prototype?.isObject3D) { const own = u[k]; u[k] = Object.assign(function (...a) { const s = clock(); try { return own.apply(this, a); } finally { const ms = clock() - s; if (f && ms > 0.5) f.t[` view: ${key}.${k}`] = (f.t[` view: ${key}.${k}`] ?? 0) + ms; } }, own); } } };
  // The view's own steps and the update of everything it holds
  for (const k of Object.getOwnPropertyNames(proto(st))) if (!['constructor', 'update', 'render'].includes(k) && typeof Object.getOwnPropertyDescriptor(proto(st), k).value === 'function') { const own = proto(st)[k]; proto(st)[k] = function (...a) { const s = clock(); try { return own.apply(this, a); } finally { const ms = clock() - s; if (f && ms > 0.5) f.t[` view: .${k}()`] = (f.t[` view: .${k}()`] ?? 0) + ms; } }; }
  for (const k of ['breakup', 'debris', 'tracers', 'missiles', 'jets', 'sunshade', 'shade', 'orbital', 'deepNuke', 'water', 'seaLight', 'fires', 'blazes', 'plumes']) if (typeof st[k]?.update === 'function') timed(st[k], 'update', ` view: ${k}`);
  let last = null; const own = game.frame;
  return { frames, born, begin(now) { meet(); const s = clock(); if (f) { f.whole = s - f.s; if (f.whole > 14) f.page = page.filter(([t]) => t > f.s - 120 && t < s).map(([t, q]) => `${(t - f.s).toFixed(0)} ms ${q}`); frames.push(f); } f = { s, at: now, t: {}, gl: {}, told: [], calls: 0, heap: performance.memory.usedJSHeapSize, geo: R.info.memory.geometries, tex: R.info.memory.textures, prog: R.info.programs.length, objects: st.objects.size, keys: new Set(st.objects.keys()) }; if (last) { f.fresh = [...f.keys].filter((k) => !last.keys.has(k)); f.gone = [...last.keys].filter((k) => !f.keys.has(k)); delete last.keys; } last = f; }, end() { if (f) { delete f.keys; } f = null; } };
};
// The scene calls b.next() for each frame, and that is where a frame begins
const hooked = script.replace('const start = real(), ms = last', 'if (taking) __slow.begin(b.time); const start = real(), ms = last');
if (hooked === script) throw new Error('tools/perf/page/scenario.js has changed: slow.mjs has to follow');

const home = O.keep ? fs.mkdtempSync(path.join(os.tmpdir(), 'subslow-')) : null; // --keep: one browser profile for all runs, as a player has, with what the browser stored in the run before
for (let run = 0; run < +O.runs; run++) for (const id of O.only.split(',')) {
  const g = await openGame({ dist, w, h, ...(home && { profile: home }) }); try {
    const s = all.find((q) => q.id === id); if (!s) throw new Error(`No scene called ${id}`); let told = null; if (s.match) { told = `slow-${s.match}.json`; fs.writeFileSync(path.join(dist, told), JSON.stringify(await play(ROOT, s.match))); }
    await g.page.ev(`window.__realNow ??= performance.now.bind(performance); window.__slow = (${watch})(game, window.__realNow); 1`);
    const events = [], done = O.trace ? new Promise((yes) => { g.page.hear((m, p) => { if (m === 'Tracing.dataCollected') events.push(...p.value); if (m === 'Tracing.tracingComplete') yes(); }); }) : null, tracing = O.trace;
    if (tracing) await g.page.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['v8', 'devtools.timeline', 'disabled-by-default-v8.gc', 'blink.user_timing', ...(O.card ? ['gpu', 'gpu.angle', 'cc', 'viz', 'toplevel', 'disabled-by-default-gpu.service'] : [])], excludedCategories: ['*'] } });
    await g.page.ev('performance.mark("slow-zero", { startTime: 0 }); 1');
    const r = await g.page.run(hooked, { scenario: s, quality: O.quality, told, how: 'live' }); await g.page.ev('__slow.end(); 1');
    if (tracing) { await g.page.send('Tracing.end'); await done; }
    const frames = await g.page.ev('__slow.frames'), zero = events.find((e) => e.name === 'slow-zero')?.ts ?? null;
    const gc = zero === null ? [] : events.filter((e) => /GC|Scavenge|V8\.GC/i.test(e.name) && e.dur).map((e) => ({ name: e.name, at: (e.ts - zero) / 1000, ms: e.dur / 1000, tid: e.tid })), tasks = zero === null ? [] : events.filter((e) => e.dur > 1500 && !/GC/.test(e.name)).map((e) => ({ name: e.name, at: (e.ts - zero) / 1000, ms: e.dur / 1000 }));
    const during = (l, f) => l.filter((e) => e.at < f.s + f.whole && e.at + e.ms > f.s);
    const born = await g.page.ev('__slow.born'); const main = events.find((e) => e.name === 'slow-zero'), other = O.card ? events.filter((e) => e.pid !== main?.pid && e.dur > 1000).map((e) => ({ name: e.name, what: e.args, at: (e.ts - zero) / 1000, ms: e.dur / 1000 })) : [];
    const heaps = frames.map((f, i) => (frames[i + 1] ? frames[i + 1].heap - f.heap : 0) / 1048576), gpu = r.frames.gpu, slow = frames.map((f, i) => ({ ...f, i })).filter((f) => f.whole > +O.over);
    for (const q of frames) if (q.many) console.log(`\n${q.at.toFixed(2)} s, many new shapes: ${Object.entries(q.many).map(([k, n]) => `${n} ${k}`).join('; ')}`);
    console.log(`\n${id}, run ${run + 1}: ${frames.length} frames, ${slow.length} over ${O.over} ms, longest ${Math.max(...frames.map((f) => f.whole)).toFixed(1)} ms${tracing ? '' : ' (no trace of the browser)'}`);
    for (const f of slow.sort((a, b) => b.whole - a.whole).slice(0, 14)) {
      const parts = Object.entries(f.t).filter(([, v]) => v > 0.4).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.trim()} ${v.toFixed(1)}`).join(', '), known = ['messages', 'blending', 'view', 'drawing', 'display', 'overlay', 'map'].reduce((a, k) => a + (f.t[k] ?? 0), 0);
      console.log(` ${f.at.toFixed(2)} s: ${f.whole.toFixed(1)} ms (card ${gpu[f.i]?.toFixed(1) ?? '?'}, not in any part ${(f.whole - known).toFixed(1)}) | ${parts}\n    told: ${f.told.join(' ') || 'nothing'} | new: ${f.fresh?.join(' ') || '-'} gone: ${f.gone?.join(' ') || '-'} | shapes ${frames[f.i + 1] ? frames[f.i + 1].geo - f.geo : 0}, pictures ${frames[f.i + 1] ? frames[f.i + 1].tex - f.tex : 0}, programs ${frames[f.i + 1] ? frames[f.i + 1].prog - f.prog : 0} | script memory ${heaps[f.i].toFixed(1)} MB\n    card calls: ${Object.entries(f.gl).filter(([, q]) => q[1] > 0.2 || q[2] > 3e5).map(([k, q]) => `${k} ${q[0]}x ${q[1].toFixed(1)} ms ${(q[2] / 1048576).toFixed(1)} MB`).join(', ') || '-'}\n    browser: ${[...during(gc, f), ...during(tasks, f)].filter((e) => e.ms > 0.3).sort((a, b) => b.ms - a.ms).slice(0, 8).map((e) => `${e.name} ${e.ms.toFixed(1)}`).join(', ') || '-'}`);
    }
    if (O.card) for (const f of slow.slice(0, 6)) console.log(` ${f.at.toFixed(2)} s, changed on the page shortly before: ${f.page?.join('; ') || 'nothing'}\n   in the browser's graphics process: ${during(other, f).sort((a, b) => b.ms - a.ms).slice(0, 14).map((e) => `${e.name} ${e.ms.toFixed(1)} ${JSON.stringify(e.what ?? {}).slice(0, 110)} from ${(e.at - f.s).toFixed(1)}`).join(' | ') || 'nothing over 3 ms'}`);
    console.log(' large buffers made anew:'); for (const [k, q] of Object.entries(born).sort((a, b) => b[1].times - a[1].times).slice(0, 14)) console.log(`  ${q.times} times, ${q.first.toFixed(1)} to ${q.last.toFixed(1)} s: ${k}`);
    const avg = (l, k) => l.reduce((a, f) => a + (k ? f.t[k] ?? 0 : f.whole), 0) / (l.length || 1), withS = frames.filter((f) => f.told.includes('snapshot')), without = frames.filter((f) => !f.told.length);
    console.log(` frames with a snapshot: ${withS.length}, ${avg(withS).toFixed(2)} ms; without any message: ${without.length}, ${avg(without).toFixed(2)} ms. By part (with / without): ${['messages', 'blending', 'view', ' view: effects', ' view: wakes', 'display', 'overlay', 'map', 'drawing'].map((k) => `${k.trim()} ${avg(withS, k).toFixed(2)}/${avg(without, k).toFixed(2)}`).join(', ')}`);
    const long = (l) => `${l.filter((f) => f.whole > 8.33).length} of ${l.length}`; const drop = frames.filter((f, i) => heaps[i] < -1); console.log(` over 8.33 ms: with a snapshot ${long(withS)}, without ${long(without)}, with a memory clean-up ${long(drop)}, mean of those with a clean-up ${avg(drop).toFixed(2)} ms`);
    if (O.card) for (const f of slow) f.card = during(other, { s: f.s - 15, whole: f.whole + 15 }).map((e) => [+(e.at - f.s).toFixed(2), +e.ms.toFixed(2), e.name, JSON.stringify(e.what ?? {}).slice(0, 200)]);
    out.push({ id, run, frames: frames.length, slow, gc: gc.filter((e) => e.ms > 1).slice(0, 400), garbage: { cleared: drop.length, mean: avg(drop) }, snapshot: [avg(withS), avg(without)] });
    if (told) fs.rmSync(path.join(dist, told), { force: true }); if (g.page.problems.length) console.log('Problems:', g.page.problems.join('\n'));
  } finally { await g.close(); }
}
if (O.json) fs.writeFileSync(O.json, JSON.stringify(out, null, 1));
if (home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
