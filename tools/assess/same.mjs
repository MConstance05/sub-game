// Do two versions of the game look the same? node tools/assess/same.mjs <before: a branch, commit or folder> [--after <version>] [--only carrier,ships-ride] [--size 1920x1080] [--quality high] [--out folder]
// Both play the same moments: same match, same steps, same random numbers, same camera. Each pair of pictures is laid over each other: how many points differ, and by how much.
//   --left-out   one version against itself: the same moment with everything that is left out (small parts, the floor the sea hides) and without it. Exact, because nothing has moved in between
// Two runs are never quite the same: smoke and spray fall differently, also between a version and itself (try that first to know how much).
// The folder gets sheet.html, the pairs that differ most first, with the difference made twelve times stronger.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { openGame, pageScript } from '../perf/lib/render.mjs';
import { buildOf, versionOf } from '../perf/lib/build.mjs';
import { play } from '../perf/lib/matches.mjs';
import { ROOT } from '../perf/lib/env.mjs';
import { SCENARIOS } from '../perf/scenarios.mjs';

const { values: O, positionals: [before = 'main'] } = parseArgs({ allowPositionals: true, options: { after: { type: 'string' }, only: { type: 'string' }, size: { type: 'string', default: '1920x1080' }, quality: { type: 'string', default: 'high' }, out: { type: 'string', default: path.join(os.tmpdir(), 'visual/same') }, samples: { type: 'string' }, 'left-out': { type: 'boolean' } } });
const [w, h] = O.size.split('x').map(Number), of = (id, more = {}) => ({ ...SCENARIOS.find((s) => s.id === id), ...more }), one = (id, title, o) => ({ id, title, ...o }), sea = { still: { depth: 4 } }, ship = [['destroyers', 1, { near: 40 }]];
// Besides scenes of npm run perf: the places where something could go missing
const SHOTS = [
  of('ships-ride', { samples: 14 }), of('ships-far'), of('ships-near'), of('fleet'), of('carrier', { samples: 4 }), of('carrier-tower'), of('carrier-deck'), of('air', { samples: 4 }), of('burning'), of('sink-one', { samples: 5 }), of('most', { samples: 4 }), of('strike', { samples: 4 }), of('deep-blast', { samples: 4 }), of('night'), of('sunset'), of('night-carrier'), of('islands', { samples: 5 }), of('below-surface'), of('shallow'), of('sea-floor'), of('mid-depth'),
  one('above-low', 'Straight down on the sea from 60 metres', { ...sea, camera: { from: [0, 60, 12], fromEnd: [120, 60, 12], to: [0, 0, 0], toEnd: [120, 0, 0] } }), one('above-high', 'A spectator 900 metres up', { ...sea, put: ship, camera: { from: [0, 900, 700], to: [0, 0, 0] } }),
  one('coast', 'Shallow water along the islands, from above', { ...sea, map: 'large', view: { side: 1, pitch: -0.7, dist: 420, spin: 0.5 }, to: 12, samples: 6 }), one('coast-small', 'The same on the smallest map', { ...sea, map: 'small', view: { side: 1, pitch: -0.5, dist: 300, spin: 0.5 }, to: 12, samples: 6 }),
  one('waterline', 'Down through the surface and back', { ...sea, camera: { from: [60, 6, 60], fromEnd: [60, -6, 60], to: [0, 0, 0] }, to: 8, samples: 8 }), one('zoom', 'A destroyer 1,500 metres away through the periscope', { ...sea, put: [['destroyers', 1, { near: 1500 }]], camera: { from: [0, 6, 0], to: [0, 8, -1500], fov: 7 } }),
  one('zoom-out', 'The same without the zoom', { ...sea, put: [['destroyers', 1, { near: 1500 }]], camera: { from: [0, 6, 0], to: [0, 8, -1500], fov: 58 } }), one('jets-by', 'Jets and helicopters at 100 to 700 metres', { ...sea, put: [['jets', 6, { y: 60, near: 100, gap: 60 }], ['helicopters', 4, { y: 40, near: 250 }], ['planes', 1, { y: 120, near: 500 }]], view: { yaw: 0, side: 1, pitch: 0.06, dist: 60 } }),
  { ...of('carrier-launch', { samples: 10 }), id: 'launch-night', title: 'Aircraft leave at night, close behind the shields', clock: 220, camera: { from: [-14, 27, 4], to: [6, 20, -40] } },
];
const list = O.only ? O.only.split(',').map((id) => SHOTS.find((s) => s.id === id) ?? of(id)) : SHOTS; for (const s of list) if (!s.title) throw new Error('No scene called that');
const lone = O['left-out'], versions = (lone ? [null] : [before, O.after ?? null]).map(versionOf), taken = [], shot = "pictures.push(R.domElement.toDataURL('image/png'));", all = `{ const back = [], on = (o) => { if (!o.layers.isEnabled(0)) { o.layers.enable(0); back.push(() => o.layers.disable(0)); } }, show = (o, v) => { const was = o.visible; if (was !== v) { o.visible = v; back.push(() => { o.visible = was; }); } };
  for (const o of stage.objects.values()) o.traverse(on); const [ground, sheet, , rocks] = stage.seabed.children; ground.children.forEach(on); if (sheet.visible) { show(sheet, false); for (const t of rocks.children) show(t, !t.userData.small && t.boundingSphere.center.y + t.boundingSphere.radius > -70); }
  draw.call(stage); ${shot} back.forEach((f) => f()); draw.call(stage); ${shot} }`, whole = pageScript('scenario.js').replace('passes, pictures, switches', 'passes, pictures: (window.__pictures = pictures).length, switches'), script = lone ? whole.replace(shot, all) : whole; if ((lone && !script.includes('back.forEach')) || !script.includes('__pictures')) throw new Error('tools/perf/page/scenario.js has changed: same.mjs has to follow'); fs.rmSync(O.out, { recursive: true, force: true }); fs.mkdirSync(O.out, { recursive: true });
for (const [i, v] of versions.entries()) {
  const dist = buildOf(v), g = await openGame({ dist, w, h }); try {
    for (const s of list) { let told = null; if (s.match) { told = `same-${s.match}.json`; fs.writeFileSync(path.join(dist, told), JSON.stringify(await play(v.root, s.match))); }
      const r = await g.page.run(script, { scenario: s, quality: O.quality, how: 'count', told, pictures: 'all', samples: +(O.samples ?? s.samples ?? 2) }); if (told) fs.rmSync(path.join(dist, told), { force: true }); const got = []; while (got.length < r.pictures) got.push(...await g.page.run('return window.__pictures.slice(opts.at, opts.at + 10);', { at: got.length })); r.pictures = got; // a few at a time: all in one message are too much for the browser
      r.pictures.forEach((p, k) => { const n = lone ? k >> 1 : k, last = lone ? k % 2 : i, f = `${s.id}-${n}-${last ? 'after' : 'before'}.png`; fs.writeFileSync(path.join(O.out, f), Buffer.from(p.split(',')[1], 'base64')); if (last) taken.push({ id: s.id, n, title: s.title, t: r.counts[n].t, calls: r.counts[n].calls }); else taken[`${s.id}-${n}`] = r.counts[n]; }); console.log(`${i ? 'after' : 'before'} ${s.id}: ${r.pictures.length} pictures`); }
    if (i || lone) { // laid over each other, in the same browser
      for (const q of taken) { const name = `${q.id}-${q.n}`, read = (k) => `data:image/png;base64,${fs.readFileSync(path.join(O.out, `${name}-${k}.png`)).toString('base64')}`;
        const d = await g.page.run(`const load = async (u) => { const m = new Image(); m.src = u; await m.decode(); const c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0); return x.getImageData(0, 0, m.width, m.height); };
          const a = await load(opts.a), b = await load(opts.b), n = a.width * a.height, out = { points: n, over3: 0, over12: 0, over40: 0, most: 0, sum: 0 }; const c = Object.assign(document.createElement('canvas'), { width: a.width, height: a.height }), e = new ImageData(a.width, a.height);
          for (let i = 0; i < n * 4; i += 4) { let m = 0; for (let k = 0; k < 3; k++) { const v = Math.abs(a.data[i + k] - b.data[i + k]); if (v > m) m = v; e.data[i + k] = v * 12; } e.data[i + 3] = 255; out.sum += m; if (m > 3) out.over3++; if (m > 12) out.over12++; if (m > 40) out.over40++; if (m > out.most) out.most = m; }
          c.getContext('2d').putImageData(e, 0, 0); opts.a = opts.b = null; return { ...out, picture: c.toDataURL('image/png') };`, { a: read('before'), b: read('after') });
        fs.writeFileSync(path.join(O.out, `${name}-difference.png`), Buffer.from(d.picture.split(',')[1], 'base64')); delete d.picture; Object.assign(q, d, { callsBefore: taken[name]?.calls }); }
    } if (g.page.problems.length) console.log('Problems:', g.page.problems.join('\n'));
  } finally { await g.close(); }
}
const pc = (v, n) => `${((100 * v) / n).toFixed(3)}%`; taken.sort((a, b) => b.over12 / b.points - a.over12 / a.points);
console.log(`\n${'moment'.padEnd(20)} ${'over 3'.padStart(9)} ${'over 12'.padStart(9)} ${'over 40'.padStart(9)} ${'largest'.padStart(8)} ${'draw calls'.padStart(16)}`); for (const q of taken) console.log(`${`${q.id}-${q.n}`.padEnd(20)} ${pc(q.over3, q.points).padStart(9)} ${pc(q.over12, q.points).padStart(9)} ${pc(q.over40, q.points).padStart(9)} ${String(q.most).padStart(8)} ${`${Math.round(q.callsBefore ?? 0)} to ${Math.round(q.calls)}`.padStart(16)}`);
fs.writeFileSync(path.join(O.out, 'result.json'), JSON.stringify(taken, null, 1)); fs.writeFileSync(path.join(O.out, 'sheet.html'), `<!doctype html><meta charset=utf-8><style>body{background:#0b1418;color:#dce8ec;font:15px system-ui;margin:16px}div{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0 18px}img{width:100%}</style>${taken.map((q) => `<b>${q.title}, second ${q.t.toFixed(1)}</b>: ${pc(q.over12, q.points)} of the points differ by more than 12 of 255${'<div>'}${['before', 'after', 'difference'].map((k) => `<img src="${q.id}-${q.n}-${k}.png">`).join('')}</div>`).join('')}`); console.log(`\n${path.join(O.out, 'sheet.html')}`);
