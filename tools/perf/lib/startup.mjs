// How long a player waits: from an empty browser to the menu, from a press of the button to a match that can be played, from one match to the next, and for each map.
//
//   cold    a browser that has never seen the game: every file is fetched, every graphics program is put together. The graphics driver may still know the programs from before
//           (it keeps a store of its own, which is not touched here), so a player's very first visit can take longer. `salted` leaves the driver nothing to remember
//   warm    the same browser, opened again
// Files come from this computer, so the internet is not in it: estimate() adds the time for a line of a given speed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SourceMap } from 'node:module';
import { openBrowser, serve } from './chrome.mjs';
import { buildOf } from './build.mjs';
import { askPage, classOf } from './env.mjs';
import { metric, pageScript } from './render.mjs';
import { tally } from './sim.mjs';
import { median } from './stats.mjs';

const MB = 1048576, ready = 'window.game && document.querySelector("#alone") && document.getElementById("load-text")?.textContent === "Ready"';
const click = (id) => `(() => { const b = document.querySelector('${id}'); if (!b) throw new Error('No button ${id}'); b.click(); })()`;
// A match can be played once its first moving pictures have been drawn: ten of them, after the host has sent where everything is
const PLAYS = `new Promise((ok, no) => { const t = performance.now(); let n = 0; const look = () => { if (window.game.round && window.game.interp.latest) n++; if (n >= 10) ok(performance.now() - t); else if (performance.now() - t > 120000) no(new Error('The match did not start')); else requestAnimationFrame(look); }; requestAnimationFrame(look); })`;

export async function visit(dist, profile, { w, h, quality = 'high', count = false, salted = false, address = '', matches = [], onStep = () => {} } = {}) {
  const site = await serve(dist), browser = await openBrowser({ w, h, profile, uncapped: false }); try {
    const page = await browser.page({ init: [`try { const s = JSON.parse(localStorage.getItem('sub-game.settings') ?? '{}'); localStorage.setItem('sub-game.settings', JSON.stringify({ ...s, quality: '${quality}' })); } catch { /* the empty page has no store */ }`, pageScript('probe.js')], opts: { count, ...(salted && { salt: `${Date.now()}${Math.random()}` }) } }), ms = await page.go(`${site.url}?benchx${address && `&${address}`}#benchx`, ready), seen = await page.ev(askPage);
    const load = await page.ev(`({ steps: __perf.steps, tasks: __perf.longTasks, compiles: __perf.book.programs, memory: __perf.memory(), files: performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').pop().split('?')[0], start: Math.round(r.startTime), end: Math.round(r.responseEnd), kept: r.transferSize === 0, bytes: r.encodedBodySize })), paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, heap: performance.memory.usedJSHeapSize })`), out = { ms, ...load, matches: [], class: classOf(seen.renderer), page: seen }; onStep('menu', ms);
    for (const [i, m] of matches.entries()) {
      if (i) { await page.ev("document.querySelector('#leave') || window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }))"); await page.until('document.querySelector("#leave")'); await page.ev(click('#leave')); await page.until('!window.game.round && document.querySelector("#alone")'); await page.ev('new Promise((r) => setTimeout(r, 300))'); } await page.ev('__perf.longTasks.length = 0');
      await page.ev(click('#alone')); await page.until('document.querySelector("#solo")'); if (m.map) { await page.ev(`(() => { const b = [...document.querySelectorAll('.mappick input')].find((q) => q.value === '${m.map}'); if (!b) throw new Error('No map ${m.map}'); b.click(); })()`); await page.ev('new Promise((r) => setTimeout(r, 200))'); }
      const t = await page.ev(`(() => { const p = ${PLAYS}; ${click('#solo')}; return p; })()`), tasks = await page.ev('__perf.longTasks.slice()'); out.matches.push({ map: m.map ?? 'usual', ms: t, longest: Math.max(0, ...tasks.map((q) => q[1])), programs: await page.ev('game.stage.renderer.info.programs.length') }); onStep(`match ${i + 1}`, t);
    } out.problems = page.problems; return out;
  } finally { await browser.close(); site.close(); }
}

export async function startup(version, { repeat = 3, w = 1920, h = 1080, quality = 'high', count = false, salted = false, address = null, maps = address === null ? ['small', 'large'] : [], onStep = () => {} } = {}) { // address: a word for the address of a build for developers, or '' for that build without one
  const dist = buildOf(version, address === null ? 'public' : 'dev'), cold = [], warm = []; for (let i = 0; i < repeat; i++) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'subperf-visit-')); try { cold.push(await visit(dist, home, { w, h, quality, count, address: address ?? '', salted, matches: [{}, {}, ...maps.map((map) => ({ map }))], onStep: (s, ms) => onStep(`cold ${i + 1}: ${s}`, ms) })); warm.push(await visit(dist, home, { w, h, quality, count, address: address ?? '', matches: [{}], onStep: (s, ms) => onStep(`warm ${i + 1}: ${s}`, ms) })); } finally { for (let n = 0; n < 5; n++) try { fs.rmSync(home, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 400)); } }
  }
  const M = {}, put = (k, l, unit = 'ms', how = 'measured') => { const q = l.filter((v) => Number.isFinite(v)); if (q.length) M[`startup/${k}`] = metric(median(q), unit, how, q); }, tasks = (r) => r.tasks.map((q) => q[1]);
  for (const [n, l] of [['cold', cold], ['warm', warm]]) { put(`${n}.menu`, l.map((r) => r.ms)); put(`${n}.paint`, l.map((r) => r.paint)); put(`${n}.files`, l.map((r) => Math.max(...r.files.map((f) => f.end)))); put(`${n}.longest`, l.map((r) => Math.max(0, ...tasks(r)))); put(`${n}.blocked`, l.map((r) => tasks(r).reduce((a, b) => a + b, 0))); put(`${n}.match`, l.map((r) => r.matches[0]?.ms)); }
  put('next.match', cold.map((r) => r.matches[1]?.ms)); for (const [i, m] of maps.entries()) put(`map.${m}`, cold.map((r) => r.matches[2 + i]?.ms)); put('compiled', cold.map((r) => r.compiles), 'programs', 'counted'); put('memory.heap', cold.map((r) => r.heap / MB), 'MB');
  return { metrics: M, env: { class: cold[0].class, page: cold[0].page }, detail: { cold: steps(cold), warm: steps(warm), files: cold[0].files.sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, 15), matches: cold[0].matches }, problems: [...new Set([...cold, ...warm].flatMap((r) => r.problems))] };
}
// How long each step of the loading screen stood there: the middle of the runs
function steps(runs) { const names = runs[0].steps.map(([, s]) => s); return names.map((name, i) => { const l = runs.map((r) => { const q = r.steps[i]; return q?.[1] === name ? (r.steps[i + 1]?.[0] ?? r.ms) - q[0] : null; }).filter((v) => v !== null); return { name: name || 'Before anything is shown', ms: Math.round(median(l)) }; }).filter((s) => s.name !== 'Ready'); }
// What the internet adds: megabits a second, and the time for one question and answer
export const estimate = (bytes, mbit, rtt = 40) => (bytes * 8) / (mbit * 1000) + rtt * 4;

// What the page's own thread does while it loads or plays, by file of the source. A build with names is used for it, so it is a little slower than the real one
export async function profile(version, { w = 1920, h = 1080, count = false, what = 'startup', scenario = null } = {}) {
  const dist = buildOf(version, 'read'), site = await serve(dist), browser = await openBrowser({ w, h, uncapped: true }); try {
    const page = await browser.page({ init: [pageScript('probe.js')], opts: { count } }), on = async () => { await page.send('Profiler.enable'); await page.send('Profiler.setSamplingInterval', { interval: 250 }); await page.send('Profiler.start'); }, maps = new Map();
    const where = (url, line, column) => { const f = url.split('/').pop().split('?')[0]; if (!f.endsWith('.js')) return null; if (!maps.has(f)) { const p = path.join(dist, 'assets', `${f}.map`); maps.set(f, fs.existsSync(p) ? new SourceMap(JSON.parse(fs.readFileSync(p, 'utf8'))) : null); } const e = maps.get(f)?.findEntry(line, column)?.originalSource; return e ? e.replace(/^(\.\.\/)+/, '').replace(/^.*?(node_modules\/|src\/)/, '$1').replace(/\?.*$/, '') : null; };
    if (what === 'startup') await on(); await page.go(`${site.url}#benchx`, 'window.bench && window.game'); if (what !== 'startup') { await on(); await page.run(pageScript('scenario.js'), { scenario, how: 'live', gpu: false }); }
    const { profile: p } = await page.send('Profiler.stop'); return tally(p, where);
  } finally { await browser.close(); site.close(); }
}
