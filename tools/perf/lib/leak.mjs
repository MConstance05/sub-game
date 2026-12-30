// Does anything stay behind? Rounds of the same thing are played, the memory is tidied up after each, and what is left is counted. Two rounds are let go by first: they fill what is meant to be kept.
import { openGame, metric, pageScript } from './render.mjs';
import { buildOf } from './build.mjs';
import { mean, slope, frameStats, quantile } from './stats.mjs';

export const CYCLES = ['match', 'weapons', 'carrier', 'blasts', 'maps', 'guide'], MB = 1048576;
const WHAT = { heap: ['MB', MB, 'script memory'], card: ['MB', MB, 'memory of the graphics card'], geometries: ['shapes', 1, 'shapes on the card'], pictures: ['textures', 1, 'textures on the card'], programs: ['programs', 1, 'graphics programs'], objects: ['objects', 1, 'objects in the scene'], nodes: ['elements', 1, 'elements of the page'], things: ['things', 1, 'ships, weapons and the like'] };
// Growth for each round over the second half and over all: only what climbs in both, and in most of the steps, keeps climbing
export function growing(rows, key, skip = 2) {
  const l = rows.slice(skip).map((r) => r[key]); if (l.length < 3) return { each: 0, steady: false }; const x = l.map((_, i) => i), all = slope(x, l), half = l.slice(l.length >> 1), late = half.length > 1 ? slope(half.map((_, i) => i), half) : all, up = l.slice(1).filter((v, i) => v > l[i]).length / (l.length - 1), down = l.slice(1).filter((v, i) => v < l[i]).length;
  return { each: all, steady: all > 0 && late > 0 && up >= 0.5 && down <= (l.length - 1) * 0.25 };
}
export function leakMetrics(cycle, rows) { const M = {}; for (const [k, [unit, by]] of Object.entries(WHAT)) { const g = growing(rows, k); M[`leak/${cycle}/${k}`] = metric(g.steady ? g.each / by : 0, `${unit} a round`, k === 'heap' ? 'measured' : k === 'card' ? 'estimated' : 'counted'); } return M; }
export async function leak(version, { cycles = CYCLES, rounds = 8, w = 1280, h = 720, count = false, say } = {}) {
  const metrics = {}, detail = {}, problems = []; let env = null; for (const c of cycles) { // a browser of its own for each, so that one doesn't hide behind another
    const g = await openGame({ dist: buildOf(version), w, h, count, ...(say && { say }) }); try { const rows = await g.page.run(pageScript('leak.js'), { cycle: c, rounds, say: !!say }); Object.assign(metrics, leakMetrics(c, rows)); detail[c] = rows; problems.push(...g.page.problems); env ??= { page: { ...g.seen, quality: 'high' }, class: g.class }; } finally { await g.close(); }
  } return { metrics, detail, env, problems };
}

// A long session as a player would have it, in real time: battle after battle. A sample every ten seconds
export async function soak(version, { minutes = 30, w = 1920, h = 1080, dpr = 1, fights = [null, 'carrierfight', 'torpedoes', 'salvo', 'carrier3'], onSample = () => {} } = {}) {
  const g = await openGame({ dist: buildOf(version), w, h, dpr }); try {
    await g.page.ev(`(() => { game.pauseLoop(); const fights = ${JSON.stringify(fights)}; const S = window.__soak = { ms: [], n: 0, stop: false }; const real = performance.now.bind(performance); /* a fight stops the clock of the page */ let b = null, last = 0, until = 0; const step = () => { if (S.stop) { b?.stop(); S.done = true; return; } try { const t = real(), ms = last ? t - last : 16; last = t; if (!b || b.time > until) { b?.stop(); const show = fights[S.n++ % fights.length]; b = bench.takeOver(game, { show }); until = show ? 60 : 130; last = 0; } else S.ms.push(ms); b.next(undefined, Math.min(100, ms)); } catch (e) { S.failed = e.stack; S.stop = true; } requestAnimationFrame(step); }; requestAnimationFrame(step); })()`);
    const rows = [], t0 = Date.now(); while (Date.now() - t0 < minutes * 60_000) { await new Promise((r) => setTimeout(r, 10_000)); const q = await g.page.ev(`(() => { const S = __soak, ms = S.ms.splice(0), R = game.stage.renderer; if (S.failed) throw new Error(S.failed); return { ms, fight: S.n, heap: performance.memory.usedJSHeapSize, card: __perf.memory().total, geometries: R.info.memory.geometries, pictures: R.info.memory.textures, programs: R.info.programs.length, objects: game.stage.objects.size }; })()`), f = frameStats(q.ms); rows.push({ at: (Date.now() - t0) / 60_000, fps: f?.fps ?? 0, low1: f?.low1 ?? null, worst: f?.worst ?? null, over50: q.ms.filter((v) => v > 50).length, frames: q.ms.length, ...q, ms: undefined }); onSample(rows.at(-1)); }
    await g.page.ev('__soak.stop = true'); const M = {}, x = rows.map((r) => r.at), tenth = Math.max(1, Math.floor(rows.length / 4)), low = (l, k) => quantile(l.map((r) => r[k]), 0.2); // the floor of each quarter: the memory goes up and down between two clean-ups
    M['soak/fps.first'] = metric(mean(rows.slice(0, tenth).map((r) => r.fps)), 'fps', 'measured'); M['soak/fps.last'] = metric(mean(rows.slice(-tenth).map((r) => r.fps)), 'fps', 'measured'); M['soak/slower'] = metric(Math.max(0, 100 * (1 - M['soak/fps.last'].v / M['soak/fps.first'].v)), '%', 'measured');
    if (minutes >= 20) /* it goes up and down by 100 MB and more, so a short session says nothing about an hour */ { M['soak/heap.hour'] = metric(Math.max(0, ((low(rows.slice(-tenth), 'heap') - low(rows.slice(tenth, 2 * tenth), 'heap')) / MB / Math.max(0.01, x.at(-1) - x[tenth])) * 60), 'MB an hour', 'measured'); M['soak/card.hour'] = metric(Math.max(0, ((low(rows.slice(-tenth), 'card') - low(rows.slice(tenth, 2 * tenth), 'card')) / MB / Math.max(0.01, x.at(-1) - x[tenth])) * 60), 'MB an hour', 'estimated'); } M['soak/programs'] = metric(rows.at(-1).programs - rows[0].programs, 'programs', 'counted'); M['soak/stutters'] = metric(rows.reduce((n, r) => n + r.over50, 0) / minutes, 'a minute', 'measured');
    return { metrics: M, detail: { rows, fights: rows.at(-1).fight, minutes }, env: { page: { ...g.seen, quality: 'high' }, class: g.class }, problems: g.page.problems };
  } finally { await g.close(); }
}
