// How fast the walk through the proposed submarine draws, in the size it will be played in. Needs a real graphics card and a computer that does nothing else.
//   node tools/boat/bench.mjs [--size 3440x1440] [--seconds 6] [--repeat 3] [--layout 2] [--only name,name] [--out .perf/walk.json]
// Before any time is taken it reads back how large the picture really is, and stops if that is not what was asked for. Chrome runs hidden, takes neither mouse nor focus, and draws as
// many frames as it can. The rooms are plain shapes: "finished" draws them many times over, as a stand-in for the finished ones. Counts are right on any computer, times only with a card.
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { card, openBrowser } from '../perf/lib/chrome.mjs';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; }, [W, H] = opt('size', '3440x1440').split('x').map(Number), SEC = +opt('seconds', 6), TIMES = +opt('repeat', 3), layout = opt('layout', '2'), only = opt('only', '')?.split(',').filter(Boolean), file = opt('out', '.perf/walk.json');
// before: runs once. each: runs before every frame, with dt and t (seconds since the scene began)
const IN = "w.act.reset(); w.act.view('in'); w.fleet(0); w.heavy(0);", doors = (n) => `w.set({ doors: ${n} });`, at = (x, y, z, yaw) => `w.set({ at: [${x}, ${y}, ${z}], yaw: ${yaw}, pitch: -0.05 });`;
export const SCENES = {
  'control room': [IN + at(0.95, 2.9, -20.2, 2.95)],
  'control room, all doors open': [IN + doors(1) + at(0, 2.9, -14.2, 3.14)],
  'looking through several open doors': [IN + doors(1) + at(0, 2.9, -8.6, 3.14)],
  'walking through four rooms': [IN + doors(1) + at(0, 0.35, -44, 3.14), 'const z = -44 + ((t * 3.5) % 62) ; w.who.at = [0, 0.35, Math.min(z, 18)]; w.who.yaw = 3.14 + Math.sin(t) * 0.6;'],
  'full speed, hard turn, diving': [IN + at(0.95, 2.9, -20.2, 2.95) + "w.act.order(3); w.b.order.to = -180;"],
  'flooded room': [IN + at(0, 2.9, -14.2, 0.2) + 'w.set({ wet: 3.9 });'],
  'hole in the hull, from inside': [IN + at(0.95, 2.9, -19, 1.2) + 'w.set({ hole: 1, pitch: 0.2 });'],
  'hole in the hull, from outside': ["w.act.reset(); w.set({ hole: 1, orbit: [1.2, 0.5, 45] }); w.act.view('out');"],
  'new boat from outside': ["w.act.reset(); w.act.view('out');"],
  'eight boats from outside': ["w.act.reset(); w.act.view('out'); w.fleet(7);"],
  'finished rooms, about 60 draws': [IN + doors(1) + at(0, 2.9, -14.2, 3.14) + 'w.heavy(2);'],
  'finished rooms, about 120 draws': [IN + doors(1) + at(0, 2.9, -14.2, 3.14) + 'w.heavy(5);'],
  'finished rooms, about 240 draws': [IN + doors(1) + at(0, 2.9, -14.2, 3.14) + 'w.heavy(11);'],
};
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const names = Object.keys(SCENES).filter((n) => !only.length || only.some((o) => n.includes(o))), server = await createServer({ logLevel: 'error', server: { port: 5900 + Math.floor(Math.random() * 90), hmr: false, watch: null } }); await server.listen(); const browser = await openBrowser({ w: W, h: H, uncapped: true }), p = await browser.page({ width: W, height: H, dpr: 1 }); let bad = 0; const out = { when: new Date().toISOString(), card: card(), chrome: browser.version, layout: +layout, scenes: {} };
  try {
    await p.go(`${server.resolvedUrls.local[0]}src/dev/walk/index.html?film&layout=${layout}`, 'window.walk'); out.size = await p.ev('({ ...walk.size(), shown: [document.getElementById("view").clientWidth, document.getElementById("view").clientHeight] })'); console.log('window', out.size.window.join(' × '), '  really drawn', out.size.drawn.join(' × '), '  pixel ratio', out.size.pixelRatio, '  scaling', out.size.scaling, '  smoothing', out.size.smoothing, '\ncard  ', out.size.card, browser.software ? '  NO GRAPHICS CARD: times mean nothing' : '');
    if (out.size.drawn[0] !== W || out.size.drawn[1] !== H) throw new Error(`Drawn at ${out.size.drawn.join(' × ')}, not at ${W} × ${H}: nothing measured`);
    await p.ev(`(() => { const gl = walk.renderer.getContext(), one = new Uint8Array(4); window.bench = async (before, each, seconds) => { const w = walk; new Function('w', before)(w); const move = new Function('w', 't', 'dt', each ?? ''); for (let i = 0; i < 4; i++) { w.step(1 / 60); w.draw(); await new Promise(requestAnimationFrame); } const l = [], work = [], start = performance.now(); let last = start, most = 0, tris = 0; while (performance.now() - start < seconds * 1000 || l.length < 5) { await new Promise(requestAnimationFrame); const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); l.push(now - last); last = now; move(w, (now - start) / 1000, dt); w.step(dt); w.draw(); work.push(performance.now() - now); const s = w.renderer.info.render; most = Math.max(most, s.calls); tris = Math.max(tris, s.triangles); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); l.shift(); const q = [...l].sort((a, b) => a - b), at = (k) => q[Math.min(q.length - 1, Math.floor(q.length * k))], worst = q.slice(Math.floor(q.length * 0.99)); return { fps: 1000 / (l.reduce((a, b) => a + b, 0) / l.length), middle: at(0.5), p99: at(0.99), low1: 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length), slowest: q.at(-1), over17: l.filter((v) => v > 16.7).length, frames: l.length, work: work.reduce((a, b) => a + b, 0) / work.length, calls: most, triangles: tris, ...((s) => ({ shaders: s.shaders, insideMB: s.insideMB, room: s.made.worst }))(w.stats()) }; }; })()`);
    for (let r = 0; r < TIMES; r++) for (const n of names) { const [before, each] = SCENES[n]; const v = await p.ev(`bench(${JSON.stringify(before)}, ${JSON.stringify(each ?? '')}, ${SEC})`); (out.scenes[n] ??= []).push(v); if (r === TIMES - 1) { const l = out.scenes[n], m = (k) => l.map((q) => q[k]).sort((a, b) => a - b)[l.length >> 1]; console.log(n.padEnd(38), browser.software ? '' : `${m('fps').toFixed(0).padStart(5)} fps  1% low ${m('low1').toFixed(0).padStart(4)}  slowest ${m('slowest').toFixed(1).padStart(6)} ms  processor ${m('work').toFixed(2)} ms `, `${String(v.calls).padStart(4)} draws ${(v.triangles / 1000).toFixed(0).padStart(6)}k triangles  ${v.shaders} shaders`); } }
    out.switch = await p.ev("(async () => { const l = []; for (let i = 0; i < 8; i++) { l.push(walk.act.view('out')); await new Promise(requestAnimationFrame); l.push(walk.act.view('in')); await new Promise(requestAnimationFrame); } return { out: l.filter((_, i) => i % 2 === 0), in: l.filter((_, i) => i % 2), left: walk.stats() }; })()"); console.log('going outside', out.switch.out.map((v) => v.toFixed(0)).join(' '), 'ms, coming in', out.switch.in.map((v) => v.toFixed(0)).join(' '), 'ms');
  } catch (e) { bad = 1; console.log(e.message); } for (const q of p.problems) { bad = 1; console.log(q); } fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(out, null, 1)); await browser.close(); await server.close(); process.exit(bad);
}
