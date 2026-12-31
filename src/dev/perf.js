// What the game costs while it is played: a small panel for the developers, and a recording of every frame to keep. `npm run perf -- live` opens the game with it (?perf in the
// address), F9 shows and hides it, and while it is hidden nothing is measured. It is only in builds made for development, like the model viewer: the public one has nothing of it.
//
// It also hands the measuring tools (tools/perf) what they cannot reach from outside: people by themselves, in any number.
import * as THREE from 'three';
import * as people from '../view/crewjobs.js';
import * as deckcrew from '../view/deckcrew.js';

const NEW = import.meta.glob(['../view/crewman.js', '../view/crewmotion.js', '../view/crewshape.js', '../view/crewpeople.js', '../view/crewwear.js']); // the detailed crew members, in versions of the game that have them
const KEEP = 600, STYLE = 'position:fixed;left:8px;top:8px;z-index:9999;font:12px/1.45 ui-monospace,Consolas,monospace;color:#dfe8ea;background:rgba(6,12,16,.82);padding:8px 10px;border-radius:6px;white-space:pre;user-select:none';

// What was really drawn, read from the drawing itself: how many people in each level of detail, how many of their triangles, and the files their shapes came from (the names carry a check of what is in them)
const seen = (group, mine, files) => { const levels = {}, triangles = {}; group.traverse((m) => { const n = m.userData.lod; if (!m.isInstancedMesh || n === undefined || m.userData.casts || !m.visible || !m.count) return; levels[n] = Math.max(levels[n] ?? 0, m.count); triangles[n] = (triangles[n] ?? 0) + (m.geometry.index.count / 3) * m.count; }); return { ...mine, drawn: Object.values(levels).reduce((a, b) => a + b, 0), levels, triangles: Object.values(triangles).reduce((a, b) => a + b, 0), files: files ?? [] }; };
const fetched = (from, word) => performance.getEntriesByType('resource').filter((r) => r.startTime >= from && word.test(r.name)).map((r) => ({ name: r.name.split('/').pop(), bytes: r.decodedBodySize }));
let detailed = null;
// People in a group of their own, standing in rows. kind: 'crew' (as the crew of a carrier), 'crewman' (all the same man) or 'different' (each with a face, build, skin and height of their own). act: the name of a movement. seen() says who was drawn
export async function crowd(kind, n, { act = 'idle', wide = 8, gap = 1.3 } = {}) {
  const spot = (i) => ({ x: ((i % wide) - (wide - 1) / 2) * gap, y: 0, z: -Math.floor(i / wide) * gap, h: Math.PI + ((i * 37) % 10) / 12 - 0.4, size: 0.96 + ((i * 7) % 9) / 100 });
  if (kind === 'crewman' || kind === 'different') {
    const get = (f) => NEW[`../view/${f}.js`]?.(), [figure, motion] = await Promise.all([get('crewman'), get('crewmotion')]); if (!figure || !motion) return null;
    const from = performance.now(), t0 = window.__realNow?.() ?? from; await figure.loadCrewman(); await figure.loadCrewmanClose?.(); detailed ??= { ms: (window.__realNow?.() ?? performance.now()) - t0, info: figure.crewmanInfo?.() ?? null }; let who = () => ({}); if (kind === 'different') { const [shape, one, clothes] = await Promise.all([get('crewshape'), get('crewpeople'), get('crewwear')]); if (!shape || !one) return null; await shape.loadShapes(); const faces = [null, 'broad', 'long'], base = clothes.OUTFITS['aircraft director']; who = (i) => { const p = one.personOf({ face: faces[i % 3], mix: i % 4 === 3 ? [faces[1 + (i % 2)], 0.35] : null, build: ((i * 0.618) % 1) * 1.6 - 0.6, tone: Object.keys(one.TONES)[(i * 5) % 7 % 3], height: 1.66 + ((i * 0.382) % 1) * 0.26 }); return { form: p.form, size: p.size, wear: figure.dressed({ ...base, ...p.wear }) }; }; }
    const files = fetched(0, /crewman|crewshapes|(skin|cloth|gear)-(color|normal|arm)|\/(hair|eye)-/), rig = figure.crewmanRig(), wear = figure.outfitOf('aircraft director'), group = figure.createCrewmen(Math.max(n, 1)), name = rig.clips[act] ? act : 'idle';
    const list = Array.from({ length: n }, (_, i) => { const w = who(i); return { ...spot(i), wear, ...w, body: motion.createBody(rig, { seed: (i * 0.618) % 1, name, form: w.form }).seek((i * 0.7) % 3) }; });
    return { group, show(dt, camera) { for (const p of list) { p.body.step(Math.min(dt, 0.1)); if (p.body.done) p.body.play(name, { over: 0.3 }); } group.userData.show(list, dt, camera); }, seen: () => seen(group, { kind, asked: n, act: name, loading: detailed }, files) };
  }
  const group = people.createPeople(n), dyes = Object.keys(deckcrew.JERSEY); if (!group) return null;
  const list = Array.from({ length: n }, (_, i) => ({ ...spot(i), n: i, look: [0, 0], wear: people.outfit(deckcrew.wearOf(dyes[i % dyes.length], i), i), act, v: { walk: 1.4, run: 4.4 }[act] ?? 0, holds: 'toolbag' }));
  return { group, show: (dt, camera) => group.userData.show(list, dt, camera), seen: () => seen(group, { kind, asked: n, act }, fetched(0, /crewman|crewshapes|(skin|cloth|gear)-(color|normal|arm)|\/(hair|eye|held)-/)) };
}

export async function start(game) {
  const { stage } = game, R = stage.renderer, gl = R.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), box = Object.assign(document.createElement('div'), { hidden: true }), text = document.createElement('div'), graph = Object.assign(document.createElement('canvas'), { width: 300, height: 64 }), keys = document.createElement('div'); box.style.cssText = STYLE; graph.style.cssText = 'display:block;margin:6px 0'; box.append(text, graph, keys); document.body.append(box);
  const frames = [], asked = [], draw = stage.render, update = stage.update; let on = false, tape = null, last = 0, spent = null, told = 0, reset = R.info.autoReset;
  const button = (name, f) => { const b = Object.assign(document.createElement('button'), { textContent: name, tabIndex: -1 }); b.style.cssText = 'font:inherit;margin-right:6px;color:inherit;background:#1c2b33;border:1px solid #3a4d57;border-radius:4px;padding:1px 8px;cursor:pointer'; b.onclick = () => { f(b); b.blur(); }; keys.append(b); return b; };
  const save = (name, o) => { const a = Object.assign(document.createElement('a'), { download: name, href: URL.createObjectURL(new Blob([JSON.stringify(o)], { type: 'application/json' })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  button('Record', (b) => { if (!tape) { tape = []; b.textContent = 'Stop and save'; return; } save(`frames-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.json`, { about: 'ms from frame to frame; update and draw are the page\'s own thread, gpu the graphics card', screen: [gl.drawingBufferWidth, gl.drawingBufferHeight], quality: stage.quality, columns: ['at', 'ms', 'update', 'draw', 'gpu', 'calls', 'triangles', 'programs', 'heapMB'], frames: tape }); tape = null; b.textContent = 'Record'; }); button('Hide (F9)', () => toggle(false));
  const hand = () => { while (asked.length && gl.getQueryParameter(asked[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, row } = asked.shift(); row[4] = gl.getParameter(T.GPU_DISJOINT_EXT) ? null : Math.round(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e4) / 100; gl.deleteQuery(q); } };
  const own = { // in place of the two of the stage, only while the panel is up
    update(...a) { const s = performance.now(); try { return update.apply(this, a); } finally { spent = performance.now() - s; } },
    render(...a) {
      const s = performance.now(), row = [Math.round(s), last ? s - last : 0, spent, 0, null, 0, 0, 0, 0]; last = s; spent = null; R.info.reset(); const q = T && asked.length < 8 ? gl.createQuery() : null; if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); try { return draw.apply(this, a); } finally {
        if (q) { gl.endQuery(T.TIME_ELAPSED_EXT); asked.push({ q, row }); } if (T) hand(); row[3] = performance.now() - s; row[5] = R.info.render.calls; row[6] = R.info.render.triangles; row[7] = R.info.programs.length; row[8] = Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576); if (row[1]) { frames.push(row); if (frames.length > KEEP) frames.shift(); tape?.push(row); } if (s - told > 250) { told = s; write(); } }
    },
  };
  function write() {
    const l = frames.slice(-240), n = l.length; if (!n) return; const col = (i) => l.map((f) => f[i]).filter((v) => v !== null), mean = (q) => q.reduce((a, b) => a + b, 0) / (q.length || 1), f = (v, d = 1) => v.toFixed(d).padStart(6), ms = col(1), slow = [...ms].sort((a, b) => b - a), c = l.at(-1), g = col(4);
    text.textContent = `${f(1000 / mean(ms), 0)} frames a second   slowest 1%: ${f(1000 / mean(slow.slice(0, Math.max(1, Math.round(n / 100)))), 0)}\nframe ${f(mean(ms))} ms    worst ${f(slow[0])}\nmoving things ${f(mean(col(2)))} ms    drawing ${f(mean(col(3)))}\ngraphics card ${g.length ? f(mean(g)) + ' ms' : 'cannot be timed here'}\n${c[5]} draw calls   ${Math.round(c[6] / 1000)}k triangles   ${stage.objects.size} things\n${c[7]} programs   ${R.info.memory.geometries} shapes   ${R.info.memory.textures} textures   ${c[8]} MB of script memory${tape ? `\nrecording: ${tape.length} frames` : ''}`;
    const x = graph.getContext('2d'); x.clearRect(0, 0, 300, 64); x.fillStyle = '#54636b'; for (const line of [6.94, 16.67]) x.fillRect(0, 64 - line * 2, 300, 1); for (const [i, q] of frames.slice(-150).entries()) { const h = Math.min(64, q[1] * 2); x.fillStyle = q[1] > 16.7 ? '#e0a03c' : '#6fb7c9'; x.fillRect(i * 2, 64 - h, 2, h); }
  }
  function toggle(to = !on) { if (to === on) return; on = to; box.hidden = !on; last = 0; if (on) { reset = R.info.autoReset; R.info.autoReset = false; stage.render = own.render; stage.update = own.update; } else { R.info.autoReset = reset; stage.render = draw; stage.update = update; for (const { q } of asked.splice(0)) gl.deleteQuery(q); } }
  addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); toggle(); } }); if (!/^#bench/.test(location.hash)) toggle(true);
  return (window.perfkit = { crowd, toggle, frames, THREE });
}
