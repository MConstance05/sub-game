// Runs in the page (drive.mjs). More and more of one thing in view, held still in a calm sea: what each one costs to draw. They are copies of real ones, put into what the
// drawing code is given each frame, so the match rules and the network have no part in it. --only subs,jets
const { stage } = game, R = stage.renderer, gl = R.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), real = performance.now.bind(performance), mean = (q) => q.reduce((a, b) => a + b, 0) / q.length, rows = [];
stage.setQuality(opts.quality ?? 'high'); R.info.autoReset = false;
// Real ones to copy, out of the fight with everything in it
const kinds = {}; { const b = bench.takeOver(game, { show: 'all' }), old = game.interp.sample; let s = null; game.interp.sample = (t) => (s = old.call(game.interp, t)); while (b.time < 9.4) { b.next(undefined, 33); const pick = (k, q) => { if (q && !kinds[k]) kinds[k] = structuredClone(q); }; if (!s) continue;
  pick('subs', s.c?.find((q) => q.l === 2)); pick('destroyers', s.tr?.find((q) => q.w && !q.ht?.length)); pick('cargo', s.tr?.find((q) => q.k && !q.w && !q.ht?.length)); if (b.time > 6.5) { pick('burning', s.tr?.find((q) => q.w && (q.ht?.length || q.fs?.length))); } pick('jets', s.ac?.find((q) => q.ak === 2)); pick('helicopters', s.ac?.find((q) => q.ak === 1)); pick('missiles', s.ml?.find((q) => q.f === 3 && !q.hy)); pick('torpedoes', s.tp?.[0]); pick('whales', s.tr?.find((q) => !q.k)); }
  game.interp.sample = old; b.stop(); }
kinds.torpedoes ??= { i: 1, o: 0, x: 0, y: -40, z: 0, h: 0, p: 0, hm: 0 }; kinds.missiles ??= { i: 1, o: 0, f: 3, x: 0, y: 40, z: 0, h: 0, p: 0 }; { const b = bench.takeOver(game, { show: 'carrier1' }), old = game.interp.sample; let s = null; game.interp.sample = (t) => (s = old.call(game.interp, t)); for (let i = 0; i < 30; i++) b.next(undefined, 33); kinds.carriers = structuredClone(s?.tr?.find((q) => q.cl)); game.interp.sample = old; b.stop(); }
const PLAN = { subs: [[0, 1, 4, 8, 16, 32], 'c', -4, 1], destroyers: [[1, 4, 8, 16], 'tr', null, 1], cargo: [[1, 4, 8, 16], 'tr', null, 1], burning: [[1, 4, 8], 'tr', null, 1], carriers: [[1, 2, 4], 'tr', null, 1], jets: [[1, 8, 16, 32], 'ac', 60, 1], helicopters: [[1, 8, 16, 32], 'ac', 40, 1], missiles: [[10, 40, 100], 'ml', 50, 1], torpedoes: [[10, 40, 100], 'tp', -30, -1], whales: [[4, 16], 'tr', -20, -1] };
for (const [kind, [counts, list, y, side]] of Object.entries(PLAN)) {
  if (opts.only && !opts.only.split(',').includes(kind)) continue; const like = kinds[kind]; if (!like) { log(`no ${kind} to copy`); continue; }
  for (const n of counts) {
    const b = bench.takeOver(game, { show: 'hyper' }), old = game.interp.sample, upd = stage.update; let move = 0;
    game.interp.sample = (t) => { const s = old.call(game.interp, t); if (!s?.me) return s; Object.assign(s, { ml: [], tp: [], tr: [], ac: [], c: [], an: [], sa: [] }); s.me = { ...s.me, y: side < 0 ? -30 : -4 }; const gap = kind === 'carriers' ? 420 : ['destroyers', 'cargo', 'burning', 'subs'].includes(kind) ? 190 : 45, wide = Math.ceil(Math.sqrt(n * 1.6)); move += 0.02;
      s[list] = Array.from({ length: n }, (_, i) => { const e = structuredClone(like); if (list === 'c') e.k = `copy${i}`; else e.i = 90000 + i; delete e.lk; e.o = 0; e.x = s.me.x + ((i % wide) - (wide - 1) / 2) * gap; e.z = s.me.z - (kind === 'carriers' ? 420 : 160) - Math.floor(i / wide) * gap - move; if (y !== null) e.y = y + (i % 3) * 4; e.h = 0.7; return e; }); return s; };
    stage.update = function (dt, s, t) { Object.assign(stage.view, { yaw: 0, pitch: side < 0 ? 0.02 : -0.16, dist: 150, side }); upd.call(stage, dt, s, t); };
    for (let i = 0; i < 70; i++) b.next(); const cpu = [], gpu = []; let calls = 0, tris = 0;
    for (let i = 0; i < 90; i++) { R.info.reset(); const q = gl.createQuery(), a = real(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); b.next(undefined, 1000 / 240); gl.endQuery(T.TIME_ELAPSED_EXT); cpu.push(real() - a); gl.flush(); while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await bench.breathe(); gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); calls += R.info.render.calls; tris += R.info.render.triangles; }
    if (opts.shots && n === counts.at(-1)) { const c = document.createElement('canvas'); c.width = 860; c.height = 360; b.next(); c.getContext('2d').drawImage(R.domElement, 0, 0, 860, 360); log(`PIC ${kind} ${c.toDataURL('image/jpeg', 0.7)}`); }
    const r = [kind, n, mean(cpu).toFixed(2), mean(gpu).toFixed(2), Math.round(calls / 90), (tris / 9e7).toFixed(2)]; rows.push(r); log(`| ${r.join(' | ')} |`); game.interp.sample = old; stage.update = upd; b.stop();
  }
}
return { rows, text: `programs ${R.info.programs.length}` };
