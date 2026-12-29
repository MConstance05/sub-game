// Runs in the page (drive.mjs). Quiet and busy scenes held still, one after another: time on the processor and on the graphics card for each frame, and what is drawn.
const { stage } = game, R = stage.renderer, gl = R.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), S = (k) => (q) => { const s = [...q].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * k))]; }, mean = (q) => q.reduce((a, b) => a + b, 0) / q.length, real = performance.now.bind(performance);
stage.setQuality(opts.quality ?? 'high'); R.info.autoReset = false; const rows = [];
async function time(name, step, frames = +(opts.frames ?? 150)) {
  const cpu = [], gpu = [], whole = []; let calls = 0, tris = 0, pts = 0;
  for (let i = 0; i < frames + 20; i++) {
    R.info.reset(); const q = gl.createQuery(), a = real(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); step(i); gl.endQuery(T.TIME_ELAPSED_EXT); const b = real(); gl.flush();
    while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await bench.breathe(); const g = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (i < 20) continue;
    cpu.push(b - a); gpu.push(g); whole.push(real() - a); calls += R.info.render.calls; tris += R.info.render.triangles; pts += R.info.render.points;
  }
  let seen = 0; const mats = new Set(); stage.scene.traverseVisible((o) => { if (o.material) { seen++; for (const m of [].concat(o.material)) mats.add(m.uuid); } }); const f = (v) => +v.toFixed(2), n = frames;
  const r = { name, cpu: f(mean(cpu)), cpu99: f(S(0.99)(cpu)), gpu: f(mean(gpu)), gpu99: f(S(0.99)(gpu)), calls: Math.round(calls / n), mtris: f(tris / n / 1e6), points: Math.round(pts / n), meshes: seen, materials: mats.size, geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs.length, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) }; rows.push(r); log(JSON.stringify(r));
}
if (!opts.only || opts.only === 'menu') { game.pauseLoop(); let t = real(); const was = performance.now; await time('menu', () => { game.frame((t += 1000 / 60)); }); performance.now = was; }
const places = [['near the surface, seen from below', -14, { side: -1 }], ['on the surface, seen from above', -4, { side: 1, pitch: -0.12 }], ['at 60 m', -60, {}], ['at 120 m', -120, {}], ['close over the sea floor', 'floor', { pitch: -0.25 }]];
// One match, nothing going on: the boat is put at another depth for each scene
for (const [name, y, view] of places) {
  const b = bench.takeOver(game, { show: 'hyper', until: 2 }); for (let i = 0; i < 60; i++) b.next();
  const old = game.interp.sample; game.interp.sample = (t) => { const s = old.call(game.interp, t); if (s?.me) { const h = game.stage.terrain.heightAt(s.me.x, s.me.z); s.me = { ...s.me, y: y === 'floor' ? h + 25 : Math.max(y, h + 20), v: 5 }; s.ml = []; s.tp = []; s.tr = []; s.ac = []; } return s; };
  Object.assign(b.view, { yaw: 0.6, pitch: -0.05, dist: 135 }, view); const upd = stage.update; stage.update = function (dt, s, t) { Object.assign(stage.view, b.view); upd.call(stage, dt, s, t); };
  for (let i = 0; i < 90; i++) b.next(); b.view.yaw = 0; let k = 0; await time(name, () => { b.view.yaw = (k++) * 0.02; b.next(undefined, 1000 / 240); }); game.interp.sample = old; stage.update = upd; b.stop();
}
return { rows, text: '| Scene | CPU ms | CPU 99% | GPU ms | GPU 99% | Draw calls | Million triangles | Points | Meshes | Materials | Geometries | Textures | Programs | JS heap MB |\n' + '|---'.repeat(14) + '|\n' + rows.map((r) => `| ${Object.values(r).join(' | ')} |`).join('\n') };
