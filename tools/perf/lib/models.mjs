// What a model costs: by itself in the model viewer, level of detail by level of detail, and in the sea of the game, the first one and every further one.
//
//   look/<id>/<level>/...     in the viewer: triangles, draws, materials, textures and their memory. Lamps, glow and smoke are not in it
//   copy/<kind>/first.*       what the first one adds to a calm sea        copy/<kind>/each.*  what each further one adds. The difference is what they share
import { openBrowser, serve } from './chrome.mjs';
import { buildOf } from './build.mjs';
import { askPage, classOf } from './env.mjs';
import { metric, pageScript, render } from './render.mjs';

const MB = 1048576;
export async function look(version, { ids = null, time = false } = {}) {
  const site = await serve(buildOf(version, 'dev')), browser = await openBrowser({ w: 1280, h: 720, uncapped: true }); try {
    const page = await browser.page({ init: [pageScript('probe.js')], opts: { count: !time } }); await page.go(`${site.url}#inspect`, 'window.inspect'); const seen = await page.ev(askPage), l = await page.run(pageScript('viewer.js'), { ids, time }), metrics = {}, faults = []; if (ids) for (const id of ids) if (!l.some((q) => q.id === id)) throw new Error(`No model called ${id}. There are: ${(await page.ev('inspect.list().map((e) => e.id).join(" ")'))}`);
    for (const m of l) { m.asked = m.levels.length; m.levels = m.levels.filter((q, i) => !i || !same(q, m.levels[i - 1])); if (m.wrong) faults.push(`${m.name}: ${m.wrong}`); for (const [i, q] of m.levels.entries()) { const p = `look/${m.id}/${i}`; metrics[`${p}/triangles`] = metric(q.triangles, 'triangles', 'counted'); metrics[`${p}/draws`] = metric(q.draws, 'calls', 'counted'); metrics[`${p}/materials`] = metric(q.materials, 'materials', 'counted'); if (!i) metrics[`${p}/textures`] = metric(q.textureBytes / MB, 'MB', 'estimated'); if (q.cpu !== null && time) metrics[`${p}/cpu`] = metric(q.cpu, 'ms', 'measured'); if (q.gpu !== null) metrics[`${p}/gpu`] = metric(q.gpu, 'ms', 'measured'); } }
    return { metrics, models: l, env: { page: seen, class: classOf(seen.renderer) }, faults: [...faults, ...page.problems] };
  } finally { await browser.close(); site.close(); }
}
// The viewer asks for each model at several distances. Where nothing changes from one to the next there is no coarser level, so it is left out
const same = (a, b) => a.triangles === b.triangles && a.draws === b.draws && a.textureBytes === b.textureBytes;
// Large models without any coarser level, and levels that save little: under a fifth fewer triangles and no fewer draws than the one before
export const noLevels = (models, least = 20_000) => models.filter((m) => m.levels.length === 1 && m.levels[0].triangles >= least);
export const weakLevels = (models) => models.flatMap((m) => m.levels.slice(1).map((q, i) => ({ id: m.id, name: m.name, level: i + 1, before: m.levels[i], now: q })).filter(({ before: a, now: b }) => a.triangles > 2000 && b.triangles > a.triangles * 0.8 && b.draws >= a.draws));

const COPIES = { subs: {}, destroyers: {}, cargo: {}, burning: {}, carriers: {}, whales: { y: -20, near: 120, gap: 60 }, jets: { y: 30, near: 50, gap: 25 }, helicopters: { y: 30, near: 50, gap: 25 }, planes: { y: 40, near: 80, gap: 40 }, missiles: { y: 25, near: 50, gap: 12 }, torpedoes: { y: -14, near: 40, gap: 12 } }, ABOUT = { subs: 'Submarine of another player', destroyers: 'Destroyer', cargo: 'Cargo ship', burning: 'Destroyer on fire', carriers: 'Aircraft carrier with crew and aircraft on deck', whales: 'Whale', jets: 'Fighter jet', helicopters: 'Helicopter', planes: 'Radar plane', missiles: 'Cruise missile', torpedoes: 'Torpedo' };
export const KINDS = Object.keys(COPIES);
// Which kind in the sea goes with which model of the viewer
export const KIND_OF = { sub: 'subs', destroyer: 'destroyers', cargo: 'cargo', carrier: 'carriers', whale: 'whales', jet: 'jets', heli: 'helicopters', plane: 'planes', cruise: 'missiles', torpedo: 'torpedoes' };
export async function copies(version, { kinds = KINDS, how = 'count', repeat = 3, ...o } = {}) {
  const N = [0, 1, 4], S = (k, n) => ({ id: `${k}*${n}`, group: 'model', kind: 'usual', title: k, still: { depth: COPIES[k].y < 0 ? 14 : 4 }, put: [[k, n, { ...COPIES[k], same: true }]], view: { yaw: 0, side: COPIES[k].y < 0 ? -1 : 1, pitch: -0.05, dist: 60 }, from: 1, to: 5 });
  const deep = (k) => COPIES[k].y < 0, empty = (k) => kinds.find((q) => deep(q) === deep(k)); // an empty sea is the same for all that are seen from above, and for all from below
  const r = await render(kinds.flatMap((k) => N.filter((n) => n || empty(k) === k).map((n) => S(k, n))), { dist: buildOf(version), root: version.root, how, repeat, samples: 2, ...o }), metrics = {}, list = [];
  for (const k of kinds) {
    const v = (n, q) => r.metrics[`${n ? k : empty(k)}*${n}/${q}`]?.v, row = { kind: k, name: ABOUT[k] }; if (v(4, how === 'live' ? 'cpu.mean' : 'draws.mean') === undefined) continue;
    for (const [q, unit, kindOf] of how === 'live' ? [['cpu.mean', 'ms', 'measured'], ['gpu.mean', 'ms', 'measured']] : [['draws.mean', 'calls', 'counted'], ['triangles.mean', 'triangles', 'counted'], ['materials', 'materials', 'counted'], ['memory.now', 'MB', 'estimated']]) {
      const a = v(0, q), b = v(1, q), c = v(4, q); if (a === undefined || c === undefined) continue; const name = q.split('.')[0]; metrics[`copy/${k}/first.${name}`] = metric(Math.max(0, b - a), unit, kindOf); metrics[`copy/${k}/each.${name}`] = metric(Math.max(0, (c - b) / 3), unit, kindOf); row[name] = [Math.max(0, b - a), Math.max(0, (c - b) / 3)];
    } if (how === 'count' && !(row.draws?.[0] > 0)) throw new Error(`${ABOUT[k]}: nothing was drawn, so nothing was measured`); list.push(row);
  } return { metrics, list, env: r.env, faults: [...r.failed.map((f) => `${f.id}: ${f.why}`), ...r.problems] };
}
