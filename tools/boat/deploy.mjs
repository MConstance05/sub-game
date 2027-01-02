// Every weapon and device of the new submarine as it leaves the boat, filmed from close by: each at normal speed and then in slow motion. The rules run beforehand (Node), so what is seen is
// what every player of a real match sees, the one who fires and those who look on.
//   node tools/boat/deploy.mjs <folder> [name ...] [--size 1280x720] [--slow 5] [--stills 6] [--site <address of a built page>] [--list]
// --angles: each from three places instead of one.  --stills: a strip of that many pictures instead of films. Without a graphics card a picture takes a second or two: use --stills there.
// --check: no pictures. Lines are drawn through the skin of whatever leaves, all round it from tail to nose, thirty times a second while it is near: each that meets a door, the rim or the hull is a clip. Says
//   what left, how long and wide it is, the least room it had, when it first moved and whether its door stood open by then. Works without a graphics card
import '../../src/dev/aboard/sailnext.js';
import { lose, placesUnder } from '../../src/sim/losses.js';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { seeded } from '../perf/lib/matches.mjs';
import { ROOT, launch, quietPage } from '../../.claude/skills/visual-design-and-quality/scripts/browser.mjs';
import { createServer } from 'vite';

// y: how deep the boat is. load: of the torpedo tubes, pod: of the launcher in the deck. go: what happens at second 1. from, to: what of it is shown, in seconds after that. cam: eye, what it looks at, field of view, in metres
// of the boat (x starboard, y up, z aft), or with near: in metres from the opening of that kind it leaves by, x outwards
const far = (g, me, d = 1500) => ({ x: me.x + Math.sin(me.hdg) * d, z: me.z - Math.cos(me.hdg) * d });
const torpedo = (load, title, cam, more) => ({ title, y: -30, load, go: (g, me, act) => act(load === 1 || load === 'tomahawk' ? { a: 'torpedo', ...far(g, me), depth: 30 } : { a: 'torpedo', hdg: me.hdg + 0.3, depth: 30 }), from: -0.15, to: 1.9, cam: cam ?? [[13, 1.6, -69], [4.6, -0.9, -60.5], 38], ...more });
const ballistic = (deep) => ({ title: deep ? 'Deep ballistic missile' : 'Ballistic missile', y: -25, go: (g, me, act) => { act({ a: 'icbm', ...far(g, me, 1500), ...(deep && { deep: true, burst: 60 }) }); me.bay.t = 31.8; /* the door opens 8 s before the launch, at 40 */ }, from: 0.1, to: 10.6, near: 'n', cam: [[6, 5.2, 7.2], [0, 2.4, 0], 62] });
export const SHOTS = {
  torpedo: torpedo('torpedo', 'Torpedo'), needle: torpedo('needle', 'Needle torpedo'), nuketorp: torpedo('nuketorp', 'Nuclear torpedo'), tomahawk: torpedo('tomahawk', 'Tomahawk in its capsule'),
  cruise: { title: 'Cruise missile', y: -12, go: (g, me, act) => act({ a: 'missile', ...far(g, me), depth: 5 }), from: -0.1, to: 2.4, near: 'c', cam: [[3.6, 3.2, 4.2], [-0.2, 1, 0], 52] },
  hyper: { title: 'Hypersonic missile', y: -12, go: (g, me, act) => Object.assign(me, g.arm(6)) && act({ a: 'hyper', ...far(g, me, 2600), depth: 5 }), from: -0.1, to: 2.4, near: 'c', cam: [[3.6, 3.2, 4.2], [-0.2, 1, 0], 52] },
  slbm: ballistic(false), deep: ballistic(true),
  sam: { title: 'Surface-to-air missile', y: -12, go: (g, me) => aircraft(g, me), from: -0.1, to: 1.8, near: 's', cam: [[5.5, 2.6, 4], [0.5, 0.6, 0], 48] },
  anti: { title: 'Anti-missile missile', y: -12, go: (g, me) => missile(g, me), from: -0.1, to: 1.6, near: 'a', cam: [[3.2, 3.2, 3.8], [0, 0.9, 0], 50] },
  mine: { title: 'Mine', y: -30, go: (g, me, act) => act({ a: 'mine' }), from: -0.1, to: 4, near: 'm', cam: [[7, 1.6, -4.8], [1.2, -0.2, 0], 42] },
  decoy: { title: 'Decoys', y: -30, go: (g, me, act) => act({ a: 'decoy' }), from: -0.1, to: 2, near: 'd', cam: [[4.5, 2.2, -3.5], [0.5, 0.5, 0], 46] },
  seascan: { title: 'SeaScan', y: -30, go: (g, me, act) => act({ a: 'scan' }), from: 0, to: 4.5, cam: [[19, 2, -45], [6.4, -1.3, -38], 40] },
  buoy: { title: 'Radio buoy', y: -25, go: (g, me, act) => act({ a: 'buoy' }), from: -0.1, to: 2.6, near: 'b', cam: [[3.6, 2.8, 3.4], [0, 1, 0], 52] },
  canisters: { title: 'Canister launcher', y: -4.7, pod: 0, go: (g, me, act) => act({ a: 'rockets', ...far(g, me, 900), depth: 30 }), from: -0.1, to: 9, cam: [[9, 11, 46], [0, 7.6, 35.5], 46] },
  podair: { title: 'Anti-air launcher', y: -4.7, pod: 1, go: (g, me, act) => { act({ a: 'rockets' }); plane(g, me); }, from: -0.1, to: 7, cam: [[9, 11, 46], [0, 7.8, 35.5], 46] },
  podshield: { title: 'Missile defence launcher', y: -4.7, pod: 2, go: (g, me, act) => { act({ a: 'rockets' }); missile(g, me, false); }, from: -0.1, to: 7, cam: [[9, 11, 46], [0, 7.8, 35.5], 46] },
  podgun: { title: 'Close-in gun', y: -4.7, pod: 3, go: (g, me, act) => { act({ a: 'rockets' }); missile(g, me, false); }, from: -0.1, to: 7, cam: [[9, 11, 46], [0, 7.8, 35.5], 46] },
};
// Each from two more places, by name or all together with --angles: over the opening, into which one looks, and low over the skin, where one sees what it passes and how near. Otherwise `name@over`, `name@low`
const ANGLES = { c: [[[1.2, 4.2, 1.6], [0, 0.2, 0], 46], [[2.3, 0.5, 3.1], [0, 0.9, 0], 52]], n: [[[2.2, 7.5, 2.8], [0, 0.2, 0], 50], [[3.6, 0.7, 5.6], [0, 1.9, 0], 60]], s: [[[3.6, 4.2, 1.0], [0.3, 0.1, 0], 44], [[2.4, 0.6, 4.0], [0.5, 0.7, 0], 50]], a: [[[0.9, 3.4, 1.2], [0, 0.1, 0], 44], [[1.8, 0.4, 2.4], [0, 0.7, 0], 52]], m: [[[5.2, 3.0, 1.2], [0.4, 0, 0], 40], [[2.6, 0.3, 4.6], [1.0, -0.1, 0], 44]], d: [[[3.4, 3.0, 1.0], [0.3, 0.1, 0], 42], [[1.9, 0.3, 2.8], [0.6, 0.3, 0], 46]], b: [[[0.8, 3.8, 1.2], [0, 0.1, 0], 44], [[1.6, 0.5, 2.6], [0, 0.8, 0], 54]] };
const TUBES = [[[9.5, 4.2, -63], [4.6, -0.9, -60.5], 40], [[6.6, -0.6, -52], [4.9, -1.0, -62], 46]], LID = [[[3.6, 13.5, 38.5], [0, 6.8, 35.6], 50], [[5.8, 7.7, 41.5], [0, 7.9, 35.5], 52]], DRONE = [[[11, 3.6, -36], [6.0, -1.2, -38.5], 42], [[9.0, -1.2, -47], [6.4, -1.4, -39], 44]];
for (const [n, s] of Object.entries({ ...SHOTS })) for (const [i, k] of ['over', 'low'].entries()) Object.defineProperty(SHOTS, `${n}@${k}`, { value: { ...s, title: `${s.title}, ${k}`, cam: (ANGLES[s.near] ?? (s.pod !== undefined ? LID : n === 'seascan' ? DRONE : TUBES))[i] }, enumerable: false });
// The boat under way at the surface, only when asked for by name
const sea = (title, cam, v = 11, y = -4.7, to = 10) => ({ title, y, v, go: () => {}, from: 2, to, cam });
// two hits on deck: what lies under a hole is destroyed with it, as in src/sim/hullmarks.js
const torn = (g, me) => { for (const [x, y, z] of [PLACES.n[4], PLACES.c[3]]) { const mark = [z + 0.6, Math.atan2(x, y), 5.2]; me.scars.push(mark); lose(g, me, placesUnder(mark, me)); } };
export const VIEWS = {
  hurt: { ...sea('Destroyed missile doors', [[9, 12.5, 7], [0.5, 6.4, -2], 46], 4), go: torn }, 'hurt-fore': { ...sea('Destroyed cruise missile doors', [[6, 10.5, -28], [0.5, 6.4, -34], 46], 4), go: torn },
  'sea-bow': sea('Bow wave', [[22, 11, -84], [0, 2, -52], 46]), 'sea-side': sea('Side under way', [[62, 14, -50], [0, 3, -6], 48]), 'sea-deck': sea('From the deck forward', [[0.8, 8.6, -24.5], [0, 6.6, -48], 62]), 'sea-aft': sea('From the deck aft', [[1.0, 8.6, 18], [0, 6.4, 45], 62]), 'sea-wake': sea('Wake', [[14, 16, 46], [0, 1, 90], 55]),
  'sea-line': sea('Water at the side', [[15, 7.5, -14], [5.5, 4.4, -22], 46]), 'sea-sail': sea('From the bridge', [[0, 14.1, -18.3], [0, 8, -60], 62]), 'sea-rise': sea('Coming up', [[20, 10, -38], [0, 6, -14], 52], 6, -18, 16), 'sea-slow': sea('Slow at the surface', [[22, 11, -84], [0, 2, -52], 46], 3), 'sea-pour': sea('Water running off', [[17, 7.5, -6], [3.8, 5.0, -18], 46], 6, -18, 14), 'under-far': sea('Under water', [[38, 4, -70], [0, 0, -5], 50], 8, -30), 'under-tail': sea('Propulsor', [[11, 5, 80], [0, 0, 58], 46], 8, -30),
};
let air, R, PLACES;
const other = (g, me) => [...g.subs.values()].find((s) => s !== me);
const plane = (g, me) => { const p = far(g, me, 1100); g.mastUp = () => true; g.aircraft.push({ id: g.nextId++, kind: 'plane', owner: other(g, me).id, ...p, y: 300, hdg: me.hdg, pitch: 0, roll: 0, v: 90, cx: p.x, cz: p.z, state: 'come', left: 90, look: 0, flares: 0 }); };
function aircraft(g, me) { plane(g, me); if (!air.fireSam(g, me)) throw new Error('no missile left the boat'); }
function missile(g, me, answer = true) { const o = other(g, me), was = { ...o }, p = far(g, me, 1500); Object.assign(o, { x: p.x, z: p.z, y: -12, orderY: -12, missileCd: 0, hcd: 0 }); o.hatches?.forEach((q) => Object.assign(q, { full: true, k: 'm' })); o.missiles = 8; g.fireMissile(o, { a: 'missile', x: me.x, z: me.z, depth: 5, lock: me.id }); const m = g.missiles.at(-1); if (!m || m.owner !== o.id) throw new Error('nobody shoots back'); for (let i = 0; i < 400 && m.phase === 0; i++) g.moveMissile(m, 1 / 30); for (let i = 0; i < 60; i++) g.moveMissile(m, 1 / 30); Object.assign(o, { x: was.x, z: was.z, y: was.y, orderY: was.orderY }); if (answer && !g.fireAnti(me)) throw new Error('no anti-missile missile left'); }

// The messages of a match in which this one thing happens: [seconds, message], what happens is at second 1
export async function record(shot, C) {
  const chance = Math.random; Math.random = seeded(11);
  try {
    const { Room, START, Filler } = R, list = [], filler = new Filler(); let now = -1; const room = new Room('FILM', () => {});
    const conn = { open: true, close() {}, send(m) { m = structuredClone(m); const whole = m.t === 's' ? filler.fill(m) : m; if (now >= 0 || !['s', 'ev'].includes(m.t)) list.push([Math.max(now, 0), whole]); } };
    room.add(conn, 'Film'); const p = room.players[0]; room.handle(p, { t: 'map', map: 'medium' }); room.handle(p, { t: 'rules', rules: { ...START, ends: false, bots: ['ghost'], warships: 0, cargo: 0 } }); room.handle(p, { t: 'start' }); clearInterval(room.timer);
    const g = room.game, me = g.subs.get(p.id); g.time = 0; Object.assign(me, { y: shot.y, orderY: shot.y, v: shot.v ?? 3, thr: shot.v ? 5 : 1, podLoad: shot.pod ?? 0 }); if (shot.load) me.load = C.LOADS.indexOf(shot.load); Object.assign(other(g, me), { y: -60, orderY: -60 });
    let fired = false, door = null; const act = (o) => g.action(p.id, o);
    for (let i = -60; i < (shot.to + 1.6) * 30; i++) { now = i / 30; if (now < 1) me.y = me.orderY; if (shot.v) { me.v = shot.v; if (shot.y === -18 && now > 1) me.orderY = -4.7; } if (now >= 1 && !fired) { fired = true; for (const k of ['missileCd', 'mcd', 'icbmCd']) if (me[k]) me[k] = 0; me.tubes?.fill(0); shot.go(g, me, act); } g.over = null; me.hull = 100; room.step(1 / 30); if (fired && !door && shot.near) { const n = shot.near === 'n' ? me.bay?.n : [...(me.ports?.keys() ?? [])].find((k) => k[0] === shot.near)?.slice(1); if (n !== undefined && n !== null) door = PLACES[shot.near][n]; } room.sendSnapshots(); }
    room.game = null; if (shot.near && !door) throw new Error(`no opening of kind ${shot.near} was used`); const side = Math.sign(door?.[0] ?? 1) || 1, by = ([x, y, z]) => (door ? [door[0] + side * x, door[1] + y, door[2] + z] : [x, y, z]); return { list, cam: [by(shot.cam[0]), by(shot.cam[1]), shot.cam[2]] };
  } finally { Math.random = chance; }
}

// Runs in the page
const passes = ([until, name]) => {
  const { stage: s, THREE: T } = window.game, known = new Set(s.objects.keys()), draw = s.render, out = [], b = window.film.b, boat = s.objects.get('me'), V = () => new T.Vector3(), into = new T.Matrix4(), seen = new Map(); s.render = () => {};
  const shapeOf = (o) => { o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), m = new T.Matrix4(), v = V(), P = []; o.traverse((q) => { const g = q.geometry?.attributes?.position; if (!q.visible || !g || !q.isMesh || q.isInstancedMesh || q.material?.transparent || q.material?.blending === T.AdditiveBlending) return; m.multiplyMatrices(inv, q.matrixWorld); for (let i = 0; i < g.count; i += Math.max(1, Math.floor(g.count / 4000))) P.push(v.fromBufferAttribute(g, i).applyMatrix4(m).clone()); }); if (!P.length) return null; let lo = 1e9, hi = -1e9; for (const q of P) { lo = Math.min(lo, q.z); hi = Math.max(hi, q.z); } const N = 10, prof = Array.from({ length: N + 1 }, () => Array(16).fill(0)); for (const q of P) { const k = Math.round(((q.z - lo) / (hi - lo)) * N), a = Math.round(((Math.atan2(q.y, q.x) / Math.PI / 2 + 1) % 1) * 16) % 16; prof[k][a] = Math.max(prof[k][a], Math.hypot(q.x, q.y)); } return { lo, hi, prof, N, wide: 2 * Math.max(...prof.flat()) }; };
  const trisNear = (c, far) => { const l = [], a = V(), q = V(), d = V(), m = new T.Matrix4(); const back = boat.matrixWorld.clone().invert(); boat.traverse((o) => { const g = o.geometry; if (!o.isMesh || !g?.attributes.position || o.isInstancedMesh) return; for (let p = o; p && p !== boat; p = p.parent) if (!p.visible) return; if (!o.material?.userData?.damage || o.material.colorWrite === false /* the lid that only keeps the sea out of a tube */) return; m.multiplyMatrices(back, o.matrixWorld); const ix = g.index, n = Math.min((ix ?? g.attributes.position).count, g.drawRange.start + g.drawRange.count), at = (i) => (ix ? ix.getX(i) : i); for (let i = g.drawRange.start; i < n; i += 3) { a.fromBufferAttribute(g.attributes.position, at(i)).applyMatrix4(m); if (Math.abs(a.x - c.x) > far || Math.abs(a.y - c.y) > far || Math.abs(a.z - c.z) > far) continue; q.fromBufferAttribute(g.attributes.position, at(i + 1)).applyMatrix4(m); d.fromBufferAttribute(g.attributes.position, at(i + 2)).applyMatrix4(m); l.push([a.clone(), q.clone(), d.clone(), o.name || o.userData.name || '']); } }); return l; };
  const ray = new T.Ray(), hit = V(); const bare = new Set();
  try { while (b.time < until) {
    b.next(); if (b.time < 1 - 0.2) continue; const u = boat.userData; for (const [k, o] of s.objects) {
      if (known.has(k) || !o.visible || seen.get(k) === 0) continue; let e = seen.get(k); if (!e) { const f = shapeOf(o); if (!f) { bare.add(k); continue; } e = { f, k, t: b.time - 1, hits: [], n: 0, from: null }; seen.set(k, e); }
      boat.updateMatrixWorld(true); o.updateMatrixWorld(true); into.copy(boat.matrixWorld).invert().multiply(o.matrixWorld); const c = V().set(0, 0, (e.f.lo + e.f.hi) / 2).applyMatrix4(into); if (Math.hypot(c.x / 1.0, c.y) > 17 || Math.abs(c.z) > 90) { seen.set(k, 0); if (e.n) out.push(e); continue; }
      e.from ??= c.clone(); const long = Math.hypot(...V().set(0, 0, e.f.hi - e.f.lo).transformDirection(into).toArray()) * (e.f.hi - e.f.lo) * V().setFromMatrixColumn(into, 2).length(); e.long = long; e.scale = V().setFromMatrixColumn(into, 0).length(); const T_ = trisNear(c, long / 2 + 1.5); e.n++; e.way ??= V().set(0, 0, -1).transformDirection(into);
      for (let a = 0; a < 16; a++) for (let j = 0; j < e.f.N; j++) { const q = (a / 16) * 2 * Math.PI, p = (i) => V().set(Math.cos(q) * e.f.prof[i][a], Math.sin(q) * e.f.prof[i][a], e.f.lo + ((e.f.hi - e.f.lo) * i) / e.f.N).applyMatrix4(into), A = p(j), B = p(j + 1), far = A.distanceTo(B); ray.origin.copy(A); ray.direction.copy(B).sub(A).normalize(); for (const t of T_) if (ray.intersectTriangle(t[0], t[1], t[2], false, hit) && hit.distanceTo(A) < far) { e.hits.push([b.time - 1, t[3] || 'skin', hit.x, hit.y, hit.z]); break; } }
    } } } finally { s.render = draw; }
  for (const e of seen.values()) if (e) out.push(e); const nr = (v) => v.toFixed(2), groups = (l) => { const m = new Map(); for (const h of l) { const k = h[1] + h.slice(2).map((v) => Math.round(v / 0.4)).join(), q = m.get(k); if (q) { q[1] = h[0]; q[2]++; } else m.set(k, [h[0], h[0], 1, h]); } return [...m.values()].sort((p, q) => q[2] - p[2]).map(([from, to, n, h]) => `${h[1]} ${nr(from)} to ${nr(to)} s (${n}) at ${h.slice(2).map(nr)}`); }, /* places 40 cm apart, the most often touched first */ all = out.map((e) => `\n   ${e.k} at ${nr(e.t)} s, ${nr(e.long)} m long, ${nr(e.f.wide * e.scale)} m wide, seen first at ${e.from.toArray().map(nr)}, goes ${e.way.toArray().map(nr)}, ${e.n} moments, ${e.hits.length ? `CLIPS ${e.hits.length}: ${groups(e.hits).slice(0, 12).join('; ')}` : 'free'}`); return (all.join('') || ' nothing left') + (bare.size ? `\n   without a solid shape: ${[...bare].join(' ')}` : '');
};
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args.splice(i, 2)[1]; }; if (args.includes('--list')) { for (const [k, s] of Object.entries({ ...SHOTS, ...VIEWS })) console.log(k.padEnd(12), s.title); process.exit(0); }
  const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 && !!args.splice(i, 1); }, all_ = flag('angles'), check = flag('check'), [W, H] = opt('size', '1280x720').split('x').map(Number), slow = +opt('slow', 5), stills = +opt('stills', 0), site = opt('site', ''), [out, ...names] = args; if (!out) { console.log('Say where to put the clips'); process.exit(1); } fs.mkdirSync(out, { recursive: true });
  const [room, rules, slim, C] = await Promise.all(['../../src/sim/room.js', '../../src/sim/rules.js', '../../src/net/slim.js', '../../src/sim/constants.js'].map((f) => import(f))); air = await import('../../src/sim/air.js'); ({ PLACES } = await import('../../src/sim/ports.js')); R = { Room: room.Room, START: rules.START, Filler: slim.Filler };
  const list = names.length ? names.flatMap((n) => (all_ && SHOTS[`${n}@over`] ? [n, `${n}@over`, `${n}@low`] : [n])) : Object.keys(SHOTS).flatMap((n) => (all_ ? [n, `${n}@over`, `${n}@low`] : [n])), told = {}; for (const n of list) { const s = SHOTS[n] ?? VIEWS[n]; if (!s) throw new Error(`No ${n}. There are: ${Object.keys({ ...SHOTS, ...VIEWS }).join(' ')}`); told[n] = await record(s, C); console.log(n, told[n].list.length, 'messages', [...new Set(told[n].list.filter(([, m]) => m.t === 'ev').map(([t, m]) => `${m.ev.e}@${(t - 1).toFixed(1)}`))].join(' ')); } if (args.includes('--dry') || out === '--dry') process.exit(0);
  const server = site ? null : await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, hmr: false, watch: null } }); await server?.listen(); const url = site || server.resolvedUrls.local[0], browser = await launch(), problems = [], page = await quietPage(browser, problems, { viewport: { width: W, height: H } });
  await page.goto(`${url}?nextboat#bench-film`, { timeout: 200000 }); await page.waitForFunction(() => window.game && window.bench && document.querySelector('#alone') && document.getElementById('load-text')?.textContent === 'Ready', null, { timeout: 600000, polling: 500 });
  console.log('the game stands'); await page.evaluate(([w, h]) => { const s = window.game.stage; window.game.shows.stop?.(); s.setQuality('high'); s.renderer.setSize(w, h, false); s.camera.aspect = w / h; s.camera.updateProjectionMatrix(); s.resize = () => {}; window.film = {}; }, [W, H]);
  for (const n of list) {
    const shot = SHOTS[n] ?? VIEWS[n]; await page.evaluate(([told, cam]) => {
      const s = window.game.stage, T = window.game.THREE.Vector3; window.film.b?.stop(); window.film.b = window.bench.takeOver(window.game, { told });
      window.film.cam ??= Object.getPrototypeOf(s).moveCamera; s.moveCamera = () => { const o = s.objects.get('me'), m = s.camera; if (!o) return; o.updateMatrixWorld(); const e = new T(...cam[0]).applyMatrix4(o.matrixWorld), a = new T(...cam[1]).applyMatrix4(o.matrixWorld); m.position.copy(e); m.up.set(0, 1, 0); m.lookAt(a); m.fov = cam[2]; m.updateProjectionMatrix(); m.updateMatrixWorld(); };
      const draw = s.render; s.render = () => {}; try { while (window.film.b.time < 0.9) window.film.b.next(); } finally { s.render = draw; }
    }, [told[n].list, told[n].cam]);
    const programs = () => page.evaluate(() => window.game.stage.renderer.info.programs.length), picture = (ms) => page.evaluate((ms) => { window.film.b.next(undefined, ms); return window.game.stage.renderer.domElement.toDataURL('image/jpeg', 0.92); }, ms).then((u) => Buffer.from(u.split(',')[1], 'base64')), skip = (to) => page.evaluate((to) => { const s = window.game.stage, draw = s.render; s.render = () => {}; try { while (window.film.b.time < to) window.film.b.next(); } finally { s.render = draw; } }, to);
    if (check) { console.log(`${n}: ${await page.evaluate(passes, [1 + shot.to + 1, n])}`); continue; }
    await skip(1 + shot.from);
    if (stills) { for (let i = 0; i < stills; i++) { const at = 1 + shot.from + ((shot.to - shot.from) * (i + 0.5)) / stills; await skip(at - 0.02); fs.writeFileSync(path.join(out, `${n}-${String(i).padStart(2, '0')}.jpg`), await picture(1000 / 60)); } console.log(n, 'done, shader programs', await programs()); continue; }
    // Every moment is drawn once, `slow` times as finely as the film needs; the film at normal speed takes every `slow`-th picture of it
    const dir = path.join(out, `.${n}`); fs.mkdirSync(dir, { recursive: true }); const all = Math.round((shot.to - shot.from) * 30 * slow); for (let i = 0; i < all; i++) fs.writeFileSync(path.join(dir, `${String(i).padStart(5, '0')}.jpg`), await picture(1000 / 30 / slow));
    const film = (file, filter) => new Promise((done) => spawn('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', path.join(dir, '%05d.jpg'), '-vf', filter, '-r', '30', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, file)], { stdio: 'inherit' }).on('close', done));
    await film(`${n}.mp4`, `select='not(mod(n\\,${slow}))',setpts=N/30/TB`); await film(`${n}-slow.mp4`, 'null'); fs.rmSync(dir, { recursive: true }); console.log(n, `${(shot.to - shot.from).toFixed(1)} s, ${all} pictures, shader programs`, await programs());
  }
  for (const p of problems) console.log('page:', p); await browser.close(); await server?.close(); process.exit(0);
}
