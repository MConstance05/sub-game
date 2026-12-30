// Runs in the page (tools/perf/lib/render.mjs), as the body of a function. Plays one scenario of tools/perf/scenarios.mjs and gives back what every frame cost.
//   opts.scenario   the scenario            opts.told   address of a match worked out beforehand (lib/matches.mjs), if it uses one
//   opts.how        'live': at its real pace, each frame timed, the graphics card asked without waiting for it. The numbers that count.
//                   'count': fixed steps, only what is drawn is counted. The same on every computer, with or without a graphics card
//                   'passes': each pass timed apart. The browser and the card wait for each other here, so it is for finding out, not for a frame rate
const S = opts.scenario, P = window.__perf, { stage } = game, R = stage.renderer, gl = R.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const real = window.__realNow ??= performance.now.bind(performance), rad = Math.PI / 180;
stage.setQuality(opts.quality ?? 'high'); R.info.autoReset = false;

// ---- real things to copy, out of the fight that has everything in it: for more of one kind than a match would have
async function copies() {
  if (window.__kinds) return window.__kinds; const kinds = {}, pick = (k, q) => { if (q && !kinds[k]) kinds[k] = structuredClone(q); };
  const look = (show, until, f) => { const b = bench.takeOver(game, { show }), old = game.interp.sample, draw = stage.render; stage.render = () => {}; game.interp.sample = (t) => { const s = old.call(game.interp, t); if (s) f(s, b.time); return s; }; while (b.time < until) b.next(undefined, 33); game.interp.sample = old; stage.render = draw; b.stop(); };
  look('all', 9.4, (s, t) => {
    pick('subs', s.c?.find((q) => q.l === 2)); pick('destroyers', s.tr?.find((q) => q.w && !q.ht?.length)); pick('cargo', s.tr?.find((q) => q.k && !q.w && !q.ht?.length)); if (t > 6.5) pick('burning', s.tr?.find((q) => q.w && (q.ht?.length || q.fs?.length)));
    pick('jets', s.ac?.find((q) => q.ak === 2)); pick('helicopters', s.ac?.find((q) => q.ak === 1)); pick('planes', s.ac?.find((q) => !q.ak)); pick('missiles', s.ml?.find((q) => q.f === 3 && !q.hy)); pick('torpedoes', s.tp?.[0]); pick('whales', s.tr?.find((q) => !q.k));
  });
  look('carrier1', 1, (s) => pick('carriers', s.tr?.find((q) => q.cl))); kinds.torpedoes ??= { i: 1, o: 0, x: 0, y: -40, z: 0, h: 0, p: 0, hm: 0 }; kinds.missiles ??= { i: 1, o: 0, f: 3, x: 0, y: 40, z: 0, h: 0, p: 0 }; kinds.whales ??= { i: 1, k: 0, x: 0, y: -20, z: 0, h: 0, p: 0, v: 2.6 }; for (const k of Object.keys(LIST)) if (!kinds[k]) throw new Error(`Nothing of the kind ${k} was found to copy`); // or a scene would lack it without a word
 
  return (window.__kinds = kinds);
}
const LIST = { subs: 'c', destroyers: 'tr', cargo: 'tr', burning: 'tr', carriers: 'tr', whales: 'tr', jets: 'ac', helicopters: 'ac', planes: 'ac', missiles: 'ml', torpedoes: 'tp' };
const GAP = { carriers: 420, destroyers: 190, cargo: 190, burning: 190, subs: 190 }, NEAR = { carriers: 420, destroyers: 200, cargo: 200, burning: 200, subs: 160 };
const kinds = S.put || S.still ? await copies() : null; for (const [k] of S.put ?? []) if (!LIST[k]) throw new Error(`Nothing called ${k} can be put into a scene`);

// ---- the scene
if (opts.told && !/told/.test(String(bench.takeOver))) throw new Error('This version of the game cannot play a match that was worked out beforehand');
const setup = real(), told = opts.told ? await (await fetch(opts.told)).json() : null, own = Object.hasOwn(stage, 'update') ? stage.update : null, was = { sample: game.interp.sample, clock: stage.clock };
let b = null, menuAt = 0;
if (S.menu) { // the menu or the guide, as a player has them
  const now = performance.now; let clock = real(); if (game.round) throw new Error('The menu can only be measured before a match has been played in this page');
  b = { get time() { return menuAt; }, next(_, ms = 1000 / 60) { clock += ms; menuAt += ms / 1000; performance.now = () => clock; game.frame(clock); performance.now = now; }, stop() { performance.now = now; if (S.menu === 'guide') game.guide.close(); } }; game.pauseLoop();
} else b = bench.takeOver(game, { show: S.still || S.put ? 'hyper' : S.fight ?? null, map: S.map ?? null, night: false, ...(told && { told }) });
was.update = stage.update; const clockAt = S.clock ?? null; let moved = 0; // after takeOver, which has a say in it too
stage.update = function (dt, s, t) {
  if (S.view && !S.menu) { const v = S.view, k = b.time - (S.from ?? 0); Object.assign(stage.view, { yaw: (v.yaw ?? 0.6) + (v.spin ?? 0) * k, pitch: v.pitch ?? -0.05, dist: v.dist ?? 135, ...(v.side !== undefined && { side: v.side }) }); if (v.near) stage.view.dist = v.near + Math.abs(((k * (v.speed ?? 60)) % (2 * (v.far - v.near))) - (v.far - v.near)); }
  if (clockAt !== null) stage.clock = clockAt; was.update.call(stage, dt, s, t);
};
if (S.still || S.put) game.interp.sample = (t) => { // a calm sea with nothing in it but what is put there
  const s = was.sample.call(game.interp, t); if (!s?.me) return s; const h = stage.terrain.heightAt(s.me.x, s.me.z), y = S.still?.depth === 'floor' ? h + 25 : Math.max(-(S.still?.depth ?? 4), h + 20);
  Object.assign(s, { ml: [], tp: [], tr: [], ac: [], c: [], an: [], sa: [] }); s.me = { ...s.me, y, v: 5 }; moved += 0.02; let row = 0, id = 90000;
  for (const [kind, n, o = {}] of S.put ?? []) { const like = kinds[kind]; if (!like) continue; const list = LIST[kind], gap = o.gap ?? GAP[kind] ?? 45, first = o.near ?? NEAR[kind] ?? 160, wide = Math.ceil(Math.sqrt(n * 1.6));
    s[list].push(...Array.from({ length: n }, (_, i) => { const e = structuredClone(like); if (list === 'c') e.k = `copy${id++}`; else e.i = id++; delete e.lk; e.o = 0; const [col, line] = o.same ? [[0, -1, 1][i % 3], Math.floor(i / 3)] : [(i % wide) - (wide - 1) / 2, Math.floor(i / wide)]; /* `same`: each keeps its place however many follow */ e.x = s.me.x + (o.x ?? 0) + col * gap; e.z = s.me.z - first - line * gap - row - moved; if (o.y !== undefined) e.y = o.y + (i % 3) * 4; e.h = o.h ?? 0.7; return e; })); row += o.row ?? 0; }
  return s;
};
let moving = null, who = null, met = null;
// Who was drawn, asked after every picture that counts: fewer than there should be would make them look cheap
const check = () => { if (!who) return; const w = who(); if (w.drawn !== w.asked) throw new Error(`Only ${w.drawn} of ${w.asked} people were drawn`); met ??= { ...w, levelsMet: {} }; for (const [k, n] of Object.entries(w.levels)) met.levelsMet[k] = Math.max(met.levelsMet[k] ?? 0, n); met.drawn = w.drawn; met.trianglesMost = Math.max(met.trianglesMost ?? 0, w.triangles); met.trianglesLeast = Math.min(met.trianglesLeast ?? Infinity, w.triangles); };
if (S.people) { // people by themselves, high over the sea where nothing else is: only in a build for developers, with ?perf
  const { kind, n, act, wide } = S.people, held = P.memory().total, crowd = n ? await window.perfkit?.crowd(kind, n, { act, wide }) : { group: new perfkit.THREE.Group(), show() {}, seen: () => ({ kind, asked: 0, drawn: 0, levels: {}, triangles: 0, files: [] }) }; if (!crowd) { b.stop(); throw new Error(window.perfkit ? `This version has no people of the kind ${kind}` : 'People can only be measured in a build for developers'); }
  was.crowd = crowd.group; stage.scene.add(crowd.group); const put = stage.update; stage.update = function (dt, s, t) { crowd.group.position.set(t.x, 40, t.z); put.call(stage, dt, s, t); const at = real(); crowd.show(Math.max(dt, 1e-3), stage.camera); moving = real() - at; };
  who = () => ({ ...crowd.seen(), before: held }); for (let i = 0; i < 4; i++) b.next(undefined, 33.3); // drawn before it is measured, as warm.js does for what belongs to the game
}
if (S.crewtest !== undefined) { // the detailed crew at work on the deck beside the people who are there (src/dev/crewtest.js, with ?crewman in the address)
  const test = window.crewtest; if (!test) { b.stop(); throw new Error('This version has no people of the kind crewman'); } test.on = S.crewtest > 0; test.people(S.crewtest); const all = stage.update; stage.update = function (...a) { all.apply(this, a); for (const o of test.group?.children ?? []) if (!o.isInstancedMesh) o.visible = false; }; // without the carts they work at, which are only there to try movements
  who = () => { let n = 0; const levels = {}, tris = []; test.group?.traverse((m) => { if (!m.isInstancedMesh || m.userData.lod === undefined || !m.visible || !m.count) return; levels[m.userData.lod] = Math.max(levels[m.userData.lod] ?? 0, m.count); tris.push((m.geometry.index.count / 3) * m.count); }); for (const k in levels) n += levels[k]; return { kind: 'crewman', asked: S.crewtest, drawn: n, levels, triangles: tris.reduce((a, v) => a + v, 0), files: performance.getEntriesByType('resource').filter((r) => /crewman/.test(r.name)).map((r) => ({ name: r.name.split('/').pop(), bytes: r.decodedBodySize })) }; };
}
if (S.camera) stage.moveCamera = (dt, t) => { // from, to: places in the ship's own directions, or round the player if there is no ship
  const ship = game.interp.latest && stage.carriers?.[0]?.o, k = Math.min(1, Math.max(0, (b.time - (S.from ?? 0)) / Math.max(1, (S.to ?? 10) - (S.from ?? 0)))), mix = (p, q) => p.map((v, i) => v + ((q ?? p)[i] - v) * k), c = S.camera, f = mix(c.from, c.fromEnd), to = mix(c.to, c.toEnd), h = ship ? -ship.rotation.y : 0, x = ship?.position.x ?? t.x, z = ship?.position.z ?? t.z;
  const at = ([a, y, d]) => [x + a * Math.cos(h) - d * Math.sin(h), y, z + a * Math.sin(h) + d * Math.cos(h)], cam = stage.camera; cam.position.set(...at(f)); cam.up.set(0, 1, 0); cam.lookAt(...at(to)); const fov = c.fov ?? 55; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
};

// ---- up to the moment it is about, without drawing, then a second or more of drawing that isn't counted
const draw = stage.render, warm = S.warm ?? 1, lead = S.from === undefined && !S.menu ? warm : 0, from = (S.from ?? 0) + lead, to = S.to === undefined ? from + 12 : S.to + (S.fight || S.match || !(S.still || S.put) ? 0 : lead); // a scene that has no beginning of its own still gets its warm-up
stage.render = () => {}; while (b.time < from - warm) b.next(undefined, 33.3); stage.render = draw;
const guide = S.menu === 'guide' ? S.models ?? ['sub', 'carrier', 'destroyer', 'jet'] : null, switches = []; let shown = -1;
const page = (i) => { const a = real(); game.guide.open(guide[i]); switches.push([guide[i], real() - a]); }; // as a click on it does

// ---- what is there: counted by looking through the scene, for the kinds of thing in it
function census() {
  const out = { objects: 0, meshes: 0, skinned: 0, bones: 0, instanced: 0, instances: 0, batched: 0, points: 0, sprites: 0, lights: 0, casters: 0, morphs: 0, trianglesSeen: 0, entities: stage.objects.size, by: {} }, mats = new Set(), geos = new Set(), of = new Map();
  for (const [k, o] of stage.objects) of.set(o, { m: 'own submarine', s: 'submarines', q: 'ships and whales', A: 'aircraft', t: 'torpedoes' }[k === 'me' ? 'm' : k[0]] ?? 'weapons and equipment');
  const go = (o, name) => { if (!o.visible) return; name = of.get(o) ?? name; out.objects++; const g = o.geometry; if (o.isBone) out.bones++; if (o.isLight && o.intensity > 0) out.lights++;
    if (o.material && g) { const q = (out.by[name] ??= { meshes: 0, triangles: 0 }), n = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e6) : 1, all = Math.min(g.index ? g.index.count : g.attributes.position?.count ?? 0, g.drawRange.count), tri = o.isMesh ? (all / 3) * n : 0;
      if (o.isPoints) out.points += all; else if (o.isSprite) out.sprites++; else { out.meshes++; q.meshes++; q.triangles += Math.round(tri); out.trianglesSeen += tri; if (o.isInstancedMesh) { out.instanced++; out.instances += o.count; } if (o.isBatchedMesh) out.batched++; if (o.isSkinnedMesh) out.skinned++; if (o.castShadow) out.casters++; if (g.morphAttributes.position) out.morphs++; }
      for (const m of [].concat(o.material)) mats.add(m); geos.add(g); }
    for (const c of o.children) go(c, name); };
  for (const c of stage.scene.children) go(c, 'sea, land, sky and effects'); out.materials = mats.size; out.geometries = geos.size; out.trianglesSeen = Math.round(out.trianglesSeen); return out;
}
const now = () => ({ programs: R.info.programs.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures, heap: performance.memory?.usedJSHeapSize ?? 0, card: P.memory() });
const before = now(), took = real() - setup, frames = { t: [], ms: [], work: [], gpu: [], calls: [], tris: [], heap: [], people: [] }, counts = [], passes = {}, pictures = []; const long0 = P.longTasks.length, up0 = P.book.uploadBytes, pass0 = P.book.passes;
P.resetPeak(); let uploads = 0;

// How often three.js works out in a frame which program a material needs. That is slow (it makes a long text of all its properties), and should only happen the first time: later it means that
// one material is shared by things which need different programs, or is see-through with two sides (then forceSinglePass helps)
let lookups = 0; const watched = new WeakSet(), watch = () => stage.scene.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) if (!watched.has(m)) { watched.add(m); const own = m.customProgramCacheKey; m.customProgramCacheKey = function () { lookups++; return own.call(this); }; } });
if (opts.how === 'count') {
  const samples = opts.samples ?? 8, gap = (to - from) / samples;
  for (let i = 0; i < samples; i++) { stage.render = () => {}; const until = from + gap * (i + 0.5); while (b.time < until - 0.2) { const look = opts.count && b.time > from - 1; for (let n = 0; n < 7 && b.time < until - 0.2; n++) b.next(undefined, 33.3); if (look && b.time < until - 0.2) { stage.render = draw; b.next(undefined, 33.3); stage.render = () => {}; } } stage.render = draw; /* four pictures a second between the counted ones, so that whatever comes and goes is met: it may need a new program */ if (guide) page(i % guide.length); b.next(undefined, 33.3); b.next(undefined, 33.3); /* the light in the water is drawn in two halves that take turns (sealight.js), so two pictures in a row are counted and halved */ watch(); R.info.reset(); lookups = 0; const p = P.book.passes; b.next(undefined, 33.3); b.next(undefined, 33.3); const again = lookups / 2; check(); if (opts.pictures === 'all') pictures.push(R.domElement.toDataURL('image/png')); else if (opts.pictures && i === samples >> 1) pictures.push(R.domElement.toDataURL('image/jpeg', 0.8)); counts.push({ t: b.time, lookups: again, calls: R.info.render.calls / 2, tris: R.info.render.triangles / 2, points: R.info.render.points / 2, binds: (P.book.passes - p) / 2, ...census() }); }
} else if (opts.how === 'passes') {
  // Each picture the renderer makes, timed by itself. The card is asked after every frame, so this is slower than play
  const inner = R.render; let list = [], nth = 0;
  const name = (scene, camera) => { const t = R.getRenderTarget(); return `${++nth}. ${t ? t.texture?.name || t.name || `${t.width}x${t.height}` : 'screen'}${scene === stage.scene ? ', the scene' : scene.name ? `, ${scene.name}` : `, ${scene.children?.length ?? 1} thing${scene.children?.length === 1 ? '' : 's'}`}${camera?.isOrthographicCamera ? ', flat' : ''}`; };
  R.render = (scene, camera) => { const q = T && gl.createQuery(), n = name(scene, camera), c = R.info.render.calls, k = R.info.render.triangles, a = real(); if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); inner.call(R, scene, camera); if (q) gl.endQuery(T.TIME_ELAPSED_EXT); list.push({ n, q, cpu: real() - a, calls: R.info.render.calls - c, tris: R.info.render.triangles - k }); };
  const N = opts.frames ?? 60; try { while (b.time < from) b.next(); for (let f = 0; f < N; f++) { list = []; nth = 0; R.info.reset(); b.next(undefined, 1000 / 60); gl.flush(); for (const q of list) { let ms = null; if (q.q) { while (!gl.getQueryParameter(q.q, gl.QUERY_RESULT_AVAILABLE)) await bench.breathe(); ms = gl.getQueryParameter(q.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q.q); } const r = (passes[q.n] ??= { cpu: 0, gpu: ms === null ? null : 0, calls: 0, tris: 0, times: 0 }); r.cpu += q.cpu / N; if (ms !== null) r.gpu += ms / N; r.calls += q.calls / N; r.tris += q.tris / N; r.times += 1 / N; } } } finally { R.render = inner; }
  // Then the scene without one kind of thing at a time: what that kind costs. Taken in turns with the whole, so that a warm card doesn't count for either
  const groups = opts.groups === false ? [] : [['shadows', () => { const l = []; stage.scene.traverse((o) => { if (o.castShadow) { o.castShadow = false; l.push(o); } }); return () => l.forEach((o) => { o.castShadow = true; }); }], ['the sea', () => { stage.ocean.visible = false; return () => { stage.ocean.visible = true; }; }], ['the sea floor', () => { const v = stage.seabed.visible; stage.seabed.visible = false; return () => { stage.seabed.visible = v; }; }],
    ['see-through things', () => { const l = []; stage.scene.traverseVisible((o) => { if (o.material && [].concat(o.material).some((m) => m.transparent) && o !== stage.ocean) l.push(o); }); const m = l.map((o) => o.layers.mask); l.forEach((o) => o.layers.disableAll()); return () => l.forEach((o, i) => { o.layers.mask = m[i]; }); }], ['ships, aircraft and weapons', () => { const l = [...stage.objects.values()].filter((o) => o.visible); l.forEach((o) => { o.visible = false; }); return () => l.forEach((o) => { o.visible = true; }); }]];
  const once = async () => { const q = T && gl.createQuery(), a = real(); R.info.reset(); if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); draw.call(stage); if (q) gl.endQuery(T.TIME_ELAPSED_EXT); const cpu = real() - a, calls = R.info.render.calls; gl.flush(); let gpu = null; if (q) { while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await bench.breathe(); gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } return { cpu, gpu, calls }; };
  const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]; for (const [n, hide] of groups) { const on = [], off = []; for (let i = 0; i < (opts.turns ?? 25); i++) { on.push(await once()); const back = hide(); off.push(await once()); back(); } passes[`without: ${n}`] = { cpu: mid(on.map((r) => r.cpu)) - mid(off.map((r) => r.cpu)), gpu: on[0].gpu === null ? null : mid(on.map((r) => r.gpu)) - mid(off.map((r) => r.gpu)), calls: mid(on.map((r) => r.calls)) - mid(off.map((r) => r.calls)), times: 1 }; }
} else {
  const asked = [], hand = () => { while (asked.length && gl.getQueryParameter(asked[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, i] = asked.shift(); frames.gpu[i] = gl.getParameter(T.GPU_DISJOINT_EXT) ? null : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } };
  // Never more than two pictures ahead of the card, as when a browser shows a page. Without that the page hands them in faster than the card can draw them, until the driver holds it up for 40 ms, which would look like a stutter of the game.
  // How: after each picture the card copies one point into a buffer, and reading it two pictures later waits until the card is that far. Asking (fenceSync, queries) isn't enough: the browser passes the answer on up to 17 ms late
  const point = gl.createFramebuffer(), dot = gl.createRenderbuffer(), shelf = [0, 1].map(() => gl.createBuffer()), into = new Uint8Array(4), bound = (f) => { const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING); f(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); }; let handed = 0;
  bound(() => { const was = gl.getParameter(gl.RENDERBUFFER_BINDING); gl.bindRenderbuffer(gl.RENDERBUFFER, dot); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1); gl.bindRenderbuffer(gl.RENDERBUFFER, was); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, point); gl.framebufferRenderbuffer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, dot); for (const x of shelf) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, x); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); } });
  const mark = () => bound(() => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, point); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shelf[handed++ % 2]); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0); }), wait = () => { if (handed >= 2) bound(() => { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shelf[handed % 2]); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, into); }); };
  let last = 0, taking = false, i = 0, next = 0;
  await new Promise((done, no) => { const step = () => { try {
    if (opts.pace !== 'free') wait(); const start = real(), ms = last ? start - last : 16; last = start; const count = b.time >= from; if (guide && b.time - from >= next) { next += S.each ?? 3; shown++; page(shown % guide.length); }
    if (count && !taking) { taking = true; uploads = P.book.uploadBytes; } else if (taking) { frames.ms.push(ms); } // from the start of a frame to the start of the next
    const q = taking && T && opts.gpu !== false ? gl.createQuery() : null; if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); R.info.reset(); b.next(undefined, Math.min(100, ms)); if (q) { gl.endQuery(T.TIME_ELAPSED_EXT); asked.push([q, i]); } if (opts.pace !== 'free') mark(); gl.flush();
    if (taking) { frames.t.push(b.time); frames.work.push(real() - start); frames.gpu.push(null); frames.calls.push(R.info.render.calls); frames.tris.push(R.info.render.triangles); frames.heap.push(performance.memory?.usedJSHeapSize ?? 0); if (moving !== null) frames.people.push(moving); if (i++ % 60 === 0) check(); } if (T) hand();
    if (b.time < to) requestAnimationFrame(step); else done(); } catch (e) { no(e); } }; requestAnimationFrame(step); }); gl.deleteFramebuffer(point); gl.deleteRenderbuffer(dot); shelf.forEach((x) => gl.deleteBuffer(x));
  for (let n = 0; asked.length && n < 400; n++) { hand(); await new Promise((r) => setTimeout(r, 5)); } for (const k of ['t', 'work', 'gpu', 'calls', 'tris', 'heap']) frames[k].length = frames.ms.length; // the last frame has no end
  counts.push({ t: b.time, calls: frames.calls.at(-1), tris: frames.tris.at(-1), ...census() });
}
const after = now(); b.stop(); if (was.crowd) { was.crowd.removeFromParent(); was.crowd.userData.dispose?.(); } if (own) stage.update = own; else delete stage.update; delete stage.moveCamera; delete game.interp.sample; stage.clock = was.clock; game.pauseLoop();
return { id: S.id, how: opts.how ?? 'live', timer: !!T, setup: took, who: met, frames, counts, passes, pictures, switches, before, after, uploadBytes: P.book.uploadBytes - (uploads || up0), binds: P.book.passes - pass0, longTasks: P.longTasks.slice(long0), screen: [gl.drawingBufferWidth, gl.drawingBufferHeight, R.getPixelRatio()] };
