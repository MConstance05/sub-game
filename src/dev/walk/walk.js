// The walk through the proposed submarine: a page of its own for development (npm run walk). The public game is built from index.html alone, so nothing of this can
// get into it. mover.js is the person, motion.js the boat, inside.js the rooms, outside.js the sea, screens.js the consoles; this file joins them.
//
// A program uses window.walk: await walk.ready; walk.film(); walk.step(1 / 30); walk.set({...}); walk.stats(). tools/boat/film.mjs makes the pictures and clips with it
import * as THREE from 'three';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import first from '../boats/proposed.js';
import closer from '../boats/closer.js';
import { dressing } from '../boats/dressing.js';
import { crewOf } from '../boats/blockout.js';
import { loadPeople, HEIGHTS } from '../boats/shapes.js';
import peopleFile from '../boats/people.bin?url';
import { buildTerrain } from '../../sim/terrain.js';
import { createMover } from './mover.js';
import { createMotion, ORDERS } from './motion.js';
import { createInside, roomsFrom } from './inside.js';
import { createOutside } from './outside.js';
import { createScreens } from './screens.js';

// Which layout, and whether pipes and cabinets are drawn: ?layout=2&bare. N changes the layout on the spot (`change`): each has a boat, a person's way through it and an outside of its own, made when it is first wanted
const asked = new URLSearchParams(location.search), LAYOUTS = { 1: first, 2: closer }, ready = {}; let layout = asked.get('layout') === '2' ? 2 : 1, boat, bare, fill, full = !asked.has('bare');
function furnish(n) { boat = { ...LAYOUTS[n] }; bare = boat.parts; fill = dressing(boat); if (full) boat.parts = [...bare, ...fill]; } furnish(layout);
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), figures = await loadPeople(peopleFile), eyes = (h, pose) => figures.find((f) => f.height === h && f.pose === pose).eye;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8; renderer.autoClear = false; renderer.info.autoReset = false;
const terrain = buildTerrain('medium'), b = createMotion({ x: 300, z: 420, h: 0.6, y: -70 }), screens = createScreens(terrain, boat), cam = new THREE.PerspectiveCamera(72, 1, 0.04, 300), far = new THREE.PerspectiveCamera(72, 1, 0.04, 4000);
screens.state.contacts = [{ k: 'a', name: 'Boat 1', x: 1300, z: -500, y: -90, h: 2.2, l: 2, err: 0 }, { k: 'b', name: 'Boat 2', x: -900, z: 1200, y: -60, h: 0.4, l: 1, err: 260 }, { k: 'c', name: 'Boat 3', x: -300, z: -1400, y: -120, h: 4, l: 2, err: 0 }];
const startOf = (n) => ({ at: [n === 2 ? 0.95 : 1.2, 2.9, -20.2], yaw: Math.PI * 0.94, pitch: -0.06 }); let START, who, out, inside = null, view = 'in', wet = 0, wetRoom = null, light = 0, comfort = false, hole = 0, t = 0, costs = false, clock = true, note = '', noteAt = -9, orbit = [2.4, 0.18, 95]; const bob = [0, 0], lean = [0, 0], LIGHTS = ['white', 'night', 'reserve'], HOLE = [3.3, 4.9, -17.9];
function people() { START = startOf(layout); who = createMover(boat, { height: 1.79, at: START.at }); who.yaw = START.yaw; who.pitch = START.pitch; out = createOutside(boat, terrain);
  boat.crew = crewOf(boat).filter((p) => !['Command table'].includes(p.post)).filter((p) => p.post !== 'Captain' && p.post !== 'Second helm seat' && p.post !== 'Helm' && !(Math.abs(p.at[0]) < 0.9 && p.at[2] < -6 && p.at[2] > -27)); } people(); // the ways and three seats stay free
const make = () => { inside = createInside(boat, screens); inside.roof = (x, y, z) => who.space.roof(x, y, z); inside.light(LIGHTS[light]); }; make();

// ---- the frame of the boat: which way is up in it
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), QI = new THREE.Quaternion(), UP = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
function frame() { const s = b.show; Q.setFromEuler(E.set(s.p, 0, -s.r)); QI.copy(Q).invert(); UP.set(0, 1, 0).applyQuaternion(QI); }
const floorOf = () => { const r = who.room(); return r ? Math.min(...boat.floors.filter((f) => f.from >= r.from - 0.1 && f.to <= r.to + 0.1).map((f) => f.y)) : -2.2; };
const waterAt = (x, z) => (wetRoom && wet > 0 ? wet - (UP.x * x + UP.z * (z - (wetRoom.from + wetRoom.to) / 2)) / UP.y : -99); // height of the water at a place, in the boat's metres
const say = (s) => { note = s; noteAt = t; };

function step(dt, want = {}) {
  t += dt; b.step(dt); frame(); const s = b.show, r = who.room(), here = waterAt(who.at[0], who.at[2]), depth = wetRoom === r ? Math.max(0, here - who.at[1]) : 0;
  const push = [UP.x / UP.y - b.acc[0] / 9.81, UP.z / UP.y - b.acc[2] / 9.81]; // where "down" pulls to, of the slope and of the boat speeding up and turning together. UP leans the way the deck rises
  if (view === 'in') who.step(dt, want, { slope: [-push[0], -push[1]], wet: depth }); const k = 1 - Math.exp(-dt * 4); lean[0] += (push[0] - lean[0]) * k; lean[1] += (push[1] - lean[1]) * k; void s;
  if (who.speed > 0.15 && !who.climb) { bob[0] += dt * (who.speed * 1.15 + 1.1) * Math.PI; bob[1] += (Math.min(1, who.speed / 1.35) - bob[1]) * k; } else bob[1] -= bob[1] * k; if (wetRoom && inside) screens.state.wet = clamp((wet + 5.5) / 10.5, 0, 1);
}

function eye() { // in the boat's own metres
  const h = who.height, y = who.eye(eyes(h, 'stand'), eyes(h, 'sit')), size = h / 1.79; v1.set(who.at[0], y, who.at[2]); const c = Math.cos(who.yaw), n = Math.sin(who.yaw); let roll = 0, nod = 0;
  if (!comfort && !who.post) { v1.y += Math.sin(bob[0] * 2) * 0.018 * bob[1] * size; const sway = Math.cos(bob[0]) * 0.012 * bob[1]; v1.x += c * sway; v1.z += n * sway; const l = 0.55 * size; v1.x += clamp(lean[0], -0.45, 0.45) * l; v1.z += clamp(lean[1], -0.45, 0.45) * l; v1.y -= (lean[0] ** 2 + lean[1] ** 2) * 0.3; const across = lean[0] * c + lean[1] * n, along = lean[0] * n - lean[1] * c; roll = -across * 0.6; nod = -along * 0.6; }
  if (who.post?.use === 'table') { v1.z -= 0.62 * size; v1.y = Math.max(v1.y, who.at[1] + 1.62); }
  q1.setFromAxisAngle(Y, -who.yaw).multiply(q2.setFromAxisAngle(X, who.pitch + nod)).multiply(q2.setFromAxisAngle(Z, roll)); return v1;
}
function draw() {
  const w = innerWidth, h = innerHeight, i = renderer.info; i.reset(); for (const c of [cam, far]) if (c.aspect !== w / h) { c.aspect = w / h; c.updateProjectionMatrix(); } renderer.clear();
  if (view === 'in') {
    const p = eye(), { see, keep } = roomsFrom(boat, who.at, (d) => who.doors.get(d.id).open); inside.update(keep, see, who.at, (d) => who.doors.get(d.id).open, t); if (extra) for (const g of inside.rooms.values()) if (g.userData.thick !== extra) thicken(g); inside.flood(wet > -5.4 ? wetRoom : null, wet, UP); cam.position.copy(p); cam.quaternion.copy(q1); const under = wetRoom === who.room() && waterAt(p.x, p.z) > p.y; document.body.classList.toggle('under', under); inside.scene.fog = FOG; FOG.density = under ? 0.28 : 0; // always there, so that no shader is built when somebody goes under
    screens.update(b, t, { near: Math.abs(who.at[2] + 14.5) < 11 && who.at[1] > 2, using: who.post?.use === 'table', renderer }); for (const q of [inside, out]) q.cut.uHole.value.set(...HOLE, hole ? 0.75 : 0);
    if (hole && see.has('command')) { out.cut.uHole.value.w = 0; out.showHull(false); outward(p, q1); renderer.clearDepth(); } renderer.render(inside.scene, cam);
  } else if (view === 'out') { out.showHull(true); out.cut.uHole.value.set(HOLE[0] * 1.09, HOLE[1] * 1.09, HOLE[2], hole ? 1.0 : 0); far.position.set(Math.sin(orbit[0]) * Math.cos(orbit[1]), Math.sin(orbit[1]), Math.cos(orbit[0]) * Math.cos(orbit[1])).multiplyScalar(orbit[2]); far.lookAt(0, 0, 0); out.update(b, b.show.y + far.position.y); renderer.render(out.scene, far); }
  else { out.showHull(true); q1.setFromAxisAngle(Y, -who.yaw).multiply(q2.setFromAxisAngle(X, who.pitch)); outward(v1.set(0, boat.sail.top - 0.9 + eyes(who.height, 'stand'), -19.6), q1); } // on the sail
}
let extra = 0; const spare = []; function thicken(g) { for (const m of g.children.filter((q) => q.userData.again)) m.removeFromParent(); const l = g.children.filter((q) => q.isMesh); for (let i = 0; i < extra; i++) for (const m of l) { const c = m.clone(); c.material = spare[i % 24] ??= m.material.clone(); c.userData.again = true; g.add(c); } g.userData.thick = extra; }
const FOG = new THREE.FogExp2(0x0a3038, 0), qh = new THREE.Quaternion();
function outward(p, q) { qh.copy(out.hull.quaternion.setFromEuler(E.set(b.show.p, -b.h, -b.show.r))); far.position.copy(p).applyQuaternion(qh); far.quaternion.copy(q).premultiply(qh); out.update(b, b.show.y + far.position.y); renderer.render(out.scene, far); }
function words() {
  const o = view === 'in' ? who.near() : null; $('say').innerHTML = o ? `<b>E</b>${o.name}` : t - noteAt < 2.5 ? note : view === 'top' ? '<b>T</b>back down' : ''; if (who.post?.use === 'table') $('say').innerHTML = '<b>Click</b>set a course &nbsp; <b>Wheel</b>zoom &nbsp; <b>E</b>leave the table'; if (who.post?.use === 'helm') $('say').innerHTML = '<b>A D</b>rudder &nbsp; <b>W S</b>speed &nbsp; <b>Q Z</b>rise or sink &nbsp; <b>E</b>leave';
  const r = view === 'in' ? who.room() : null, i = renderer.info, m = i.memory; $('where').innerHTML = `${view === 'in' ? `Layout ${layout}   ${r?.name ?? ''}, deck ${[2.9, 0.35, -2.2].indexOf(who.at[1]) + 1 || '–'}` : view === 'out' ? 'Outside' : 'On the sail'}<small>${who.height.toFixed(2)} m tall   ${(b.v / 0.5144).toFixed(0)} kn   ${Math.max(0, -b.y).toFixed(0)} m deep   trim ${((b.p * 180) / Math.PI).toFixed(0)}°   leaning ${((b.r * 180) / Math.PI).toFixed(0)}°${costs ? `\n${i.render.calls} draws   ${(i.render.triangles / 1000).toFixed(0)} thousand triangles   ${m.geometries} shapes   ${m.textures} pictures   ${i.programs.length} shaders   ${inside ? `${inside.rooms.size} rooms ready` : 'no rooms loaded'}` : ''}</small>`;
}

// ---- what one can do
const act = {
  use() { if (view !== 'in') return; const o = who.use(); if (o?.kind === 'post' && o.post.use === 'table') { screens.hud.mapAt = { x: b.x, z: b.z }; } }, height() { who.height = HEIGHTS[(HEIGHTS.indexOf(who.height) + 1) % 3]; say(`You are ${who.height.toFixed(2)} m tall`); }, light() { light = (light + 1) % 3; inside?.light(LIGHTS[light]); say(`Lights: ${['white', 'red, for the night', 'emergency'][light]}`); }, order(n) { say(b.give(Object.keys(ORDERS)[n])); }, hole() { hole = hole ? 0 : 1; say(hole ? 'A hole beside the weapon desks' : 'Hole closed'); }, comfort() { comfort = !comfort; say(comfort ? 'Camera fixed to the deck' : 'Camera leans as a body does'); },
  equipment(on = !full) { full = on; boat.parts = full ? [...bare, ...fill] : bare; inside?.dispose(); say(full ? 'With pipes, ducts and cabinets' : 'Bare rooms'); },
  layout() { change(layout === 1 ? 2 : 1); },
  // Everything as it was at the beginning: dry, shut, whole, still, white light, standing in the control room
  reset() {
    Object.assign(b, createMotion({ x: 300, z: 420, h: 0.6, y: -70 }), { give: b.give, step: b.step }); b.step(1e-6); wet = -9; wetRoom = null; hole = 0; comfort = false; light = 0; lean[0] = lean[1] = bob[1] = 0; orbit = [2.4, 0.18, 95]; screens.state.wet = 0; screens.state.room = null; if (view !== 'in') act.view('in'); inside.light('white');
    who.post = who.climb = null; who.height = 1.79; for (const q of who.doors.values()) if (q.d.kind === 'hatch') q.want = q.open = 0; who.at = [...START.at]; who.yaw = START.yaw; who.pitch = START.pitch; say('Everything as at the beginning');
  },
  water(dt) { const r = who.room(); if (wetRoom !== r) { wetRoom = r; wet = floorOf() - 0.6; } wet = clamp(wet + dt, -5.5, 5); screens.state.room = r?.id; },
  // Going outside throws the rooms away; coming back makes them again
  view(to = view === 'in' ? 'out' : 'in') { const began = performance.now(); if (to === 'top' && b.y < -3) { say('The boat has to be on the surface'); return; } if (to !== 'in' && inside) { inside.dispose(); } if (to === 'in') { out.showHull(false); } view = to; if (to === 'top') { who.yaw = 0; who.pitch = -0.05; } if (to === 'in' && who.pitch < -0.6) who.pitch = 0; draw(); return performance.now() - began; },
  course() { b.course = { ...screens.hud.mapAt }; b.order.to = null; say('Course set. The boat turns to it'); },
};
// The other layout, at the same place if one can stand there, with the same height, doors, water and light
function change(n) {
  const was = who, wetId = wetRoom?.id; inside.dispose(); ready[layout] = { boat, bare, fill, START, who, out, inside }; layout = n;
  if (ready[n]) { ({ boat, bare, fill, START, who, out, inside } = ready[n]); boat.parts = full ? [...bare, ...fill] : bare; } else { furnish(n); people(); make(); }
  who.post = who.climb = null; who.height = was.height; who.yaw = was.yaw; who.pitch = was.pitch; who.at = was.climb || was.post || who.stops(...was.at) ? [...START.at] : [...was.at]; for (const [id, q] of who.doors) { const o = was.doors.get(id); if (o) { q.want = o.want; q.open = o.open; } }
  wetRoom = wetId ? boat.rooms.find((q) => q.id === wetId) : null; inside.light(LIGHTS[light]); frame(); say(`${NAMES[n]}`); $('which').textContent = NAMES[n];
}
const NAMES = { 1: 'Layout 1: the open one', 2: 'Layout 2: closer and fuller' };
const keys = new Set(), on = (k) => keys.has(k); let playing = false, last = 0;
const KEY = { KeyE: act.use, KeyH: act.height, KeyL: act.light, KeyB: act.hole, KeyV: () => act.view(view === 'in' ? 'out' : 'in'), KeyT: () => act.view(view === 'top' ? 'in' : 'top'), KeyK: act.comfort, KeyP: () => { costs = !costs; }, KeyF: () => { clock = !clock; }, KeyM: () => act.equipment(), KeyN: act.layout, KeyR: act.reset, KeyO: () => { const go = [...who.doors.values()].some((q) => q.d.kind === 'hatch' && !q.want); for (const q of who.doors.values()) if (q.d.kind === 'hatch') q.want = go ? 1 : 0; say(go ? 'All doors open' : 'All doors shut'); }, KeyG: () => { if (document.fullscreenElement) document.exitFullscreen(); else (document.documentElement.requestFullscreen?.() ?? Promise.reject()).catch(() => say('This browser allows no full screen here')); }, KeyX: () => { fine = (fine + 1) % FINE.length; fit(); say(`Drawn at ${Math.round(FINE[fine] * 100)}% of the resolution`); }, KeyC: () => open(true) }; for (let i = 0; i < 8; i++) KEY[`Digit${i + 1}`] = () => act.order(i);
// The mouse is taken where the browser allows it. Where it doesn't (some pages inside other pages), one looks by holding a button and dragging, and with the arrow keys anywhere
let drag = false, moved = 0; const held = () => document.pointerLockElement === $('view'), refused = () => { if (drag) return; drag = true; document.body.classList.add('drag'); say('Hold the mouse button and move to look'); };
function take() { if (held()) return; try { const p = $('view').requestPointerLock?.(); if (!p && !$('view').requestPointerLock) refused(); p?.catch?.((e) => { if (e.name !== 'InvalidStateError' && e.name !== 'SecurityError' || !lately()) refused(); }); } catch { refused(); } }
let left = -9e9; const lately = () => performance.now() - left < 2000; document.addEventListener('pointerlockerror', () => { if (!lately()) refused(); }); document.addEventListener('pointerlockchange', () => { if (held()) { drag = false; document.body.classList.remove('drag'); } else left = performance.now(); document.body.classList.toggle('held', held()); }); // right after Escape a browser refuses for a moment; the next click works
function open(on) { $('start').style.display = on ? '' : 'none'; document.body.classList.toggle('menu', on); playing = !on; keys.clear(); if (on && held()) document.exitPointerLock(); }
addEventListener('keydown', (e) => { if (!playing) { if (!e.repeat && (e.code === 'KeyC' || e.code === 'Enter')) { open(false); take(); } return; } if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; keys.add(e.code); KEY[e.code]?.(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
$('start').addEventListener('click', (e) => { if (e.target.closest?.('a')) return; open(false); take(); }); $('view').addEventListener('pointerdown', () => { moved = 0; }); $('view').addEventListener('click', () => { if (held() || drag) { if (who.post?.use === 'table' && moved < 6) act.course(); } if (!held() && moved < 6) take(); });
addEventListener('mousemove', (e) => { if (!playing) return; if (held()) look(e.movementX, e.movementY); else if (e.buttons & 1) { moved += Math.abs(e.movementX) + Math.abs(e.movementY); look(e.movementX * 1.6, e.movementY * 1.6); } }); addEventListener('wheel', (e) => { if (who.post?.use === 'table') screens.zoom(e.deltaY); else if (view === 'out') orbit[2] = clamp(orbit[2] * Math.exp(e.deltaY * 0.001), 25, 300); });
function look(x, y) { if (view === 'out') { orbit[0] -= x * 0.004; orbit[1] = clamp(orbit[1] + y * 0.004, -1.3, 1.4); return; } if (who.post?.use === 'table') { screens.point(x, y); return; } who.yaw += x * 0.0022; who.pitch = clamp(who.pitch - y * 0.0022, -1.45, 1.45); }
function hands(dt) { const ax = (on('ArrowRight') ? 1 : 0) - (on('ArrowLeft') ? 1 : 0), ay = (on('ArrowDown') ? 1 : 0) - (on('ArrowUp') ? 1 : 0); if (ax || ay) look(ax * dt * 700, ay * dt * 500); if (who.post?.use === 'helm') { b.order.rud = clamp((on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0), -1, 1); if (on('KeyW')) b.order.v = clamp(b.order.v + dt * 4, 0, 17); if (on('KeyS')) b.order.v = clamp(b.order.v - dt * 4, 0, 17); const d = (on('KeyQ') ? 1 : 0) - (on('KeyZ') ? 1 : 0); if (d) b.order.to = clamp((b.order.to ?? b.y) + d * dt * 12, -300, 0.6); } if (on('BracketRight')) act.water(dt * 0.6); if (on('BracketLeft')) act.water(-dt * 0.6); return { ahead: (on('KeyW') ? 1 : 0) - (on('KeyS') ? 1 : 0), side: (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0), run: on('ShiftLeft') }; }
// Frames a second and the time of each frame, with the size that is really drawn: the numbers of a test mean nothing without it
const times = new Float32Array(240), graph = $('graph').getContext('2d'); let at = 0, busy = 0, told = 0; const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(([^,]*, )?/, '').replace(/ (Direct3D|\(0x).*$/, '').slice(0, 60);
const size = () => { const p = renderer.getPixelRatio(); return { window: [innerWidth, innerHeight], drawn: [gl.drawingBufferWidth, gl.drawingBufferHeight], pixelRatio: devicePixelRatio, scaling: p / devicePixelRatio, screen: [Math.round(screen.width * devicePixelRatio), Math.round(screen.height * devicePixelRatio)], smoothing: gl.getContextAttributes().antialias ? gl.getParameter(gl.SAMPLES) : 0, card }; };
function tick(ms) {
  times[at++ % 240] = ms; $('clock').hidden = !clock; if (!clock || performance.now() - told < 250) return; told = performance.now(); const l = [...times.slice(0, Math.min(at, 240))].sort((x, y) => x - y), mean = l.reduce((x, y) => x + y, 0) / l.length, s = size();
  $('fps').textContent = `${(1000 / mean).toFixed(0)} frames a second   ${mean.toFixed(1)} ms each, slowest of the last ${l.length}: ${l.at(-1).toFixed(0)} ms   processor ${busy.toFixed(1)} ms\ndrawn at ${s.drawn.join(' × ')}   screen ${s.screen.join(' × ')}   ${s.card}`;
  graph.clearRect(0, 0, 240, 40); for (let i = 0; i < Math.min(at, 240); i++) { const v = times[(Math.max(0, at - 240) + i) % 240]; graph.fillStyle = v > 34 ? '#ff5a45' : v > 17.5 ? '#ffc452' : '#7fe3c4'; graph.fillRect(i, 40 - Math.min(40, v), 1, Math.min(40, v)); } graph.fillStyle = '#fff8'; graph.fillRect(0, 40 - 16.7, 240, 1);
}
const FINE = [1, 0.75, 0.5]; let fine = 0; const fit = () => { renderer.setPixelRatio(Math.min(2, devicePixelRatio) * FINE[fine]); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', fit); fit();
function loop(now) { if (!looping) return; requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); if (last) tick(now - last); last = now; const began = performance.now(); step(dt, hands(dt)); draw(); words(); busy += (performance.now() - began - busy) * 0.05; } let looping = !/[?&]film/.test(location.search); if (looping) requestAnimationFrame(loop); else { document.body.classList.add('film'); document.body.classList.remove('menu'); }

$('which').textContent = NAMES[layout]; $('go').textContent = 'Click to begin';
draw(); words(); let run = null;
window.walk = {
  get who() { return who; }, b, get boat() { return boat; }, size, get layout() { return layout; }, get held() { return held(); }, get full() { return full; }, fleet: (n) => out.fleet(n), act, draw, words, renderer, screens, get inside() { return inside; }, get view() { return view; }, set(o) { if (o.at) { who.post = who.climb = null; who.at = [...o.at]; } for (const k of ['yaw', 'pitch', 'height']) if (o[k] !== undefined) who[k] = o[k]; if (o.orbit) orbit = o.orbit; if (o.light !== undefined) { light = o.light; inside?.light(LIGHTS[light]); } if (o.wet !== undefined) { wetRoom = who.room(); wet = o.wet; screens.state.room = wetRoom?.id; } if (o.hole !== undefined) hole = o.hole; if (o.costs !== undefined) costs = o.costs; if (o.comfort !== undefined) comfort = o.comfort; if (o.doors !== undefined) for (const q of who.doors.values()) q.want = q.open = o.doors; if (o.motion) Object.assign(b, o.motion); frame(); },
  step, look, eyeAt: () => eye().toArray(), film() { looping = false; },
  // One moment of somebody who goes to a place and looks somewhere: { to: [x, z], look: [yaw, pitch], run }. Returns whether they are there
  go(dt, o) { run = o; let want = {}, there = true; if (o.to) { const x = o.to[0] - who.at[0], z = o.to[1] - who.at[2], d = Math.hypot(x, z); there = d < 0.12; if (!there) { const a = Math.atan2(x, -z) - who.yaw, k = Math.min(1, d / 0.35); want = { ahead: Math.cos(a) * k, side: Math.sin(a) * k, run: o.run }; } } const at = o.look ?? (o.to && !there ? [Math.atan2(o.to[0] - who.at[0], -(o.to[1] - who.at[2])), -0.06] : null); if (at) { const k = 1 - Math.exp(-dt * (o.quick ?? 3.2)); who.yaw += Math.atan2(Math.sin(at[0] - who.yaw), Math.cos(at[0] - who.yaw)) * k; who.pitch += (at[1] - who.pitch) * k; } step(dt, want); return there; },
  // For tools/boat/bench.mjs: stands in for the finished interior by drawing every room again, `n` times more, with materials of their own
  heavy(n) { extra = n; for (const g of inside.rooms.values()) thicken(g); },
  stats() { const i = renderer.info, bytes = (o) => { let n = 0; o?.traverse((m) => { const g = m.geometry; if (!g) return; for (const a of Object.values(g.attributes)) n += a.array.byteLength; n += g.index?.array.byteLength ?? 0; }); return n; }; return { calls: i.render.calls, triangles: i.render.triangles, shapes: i.memory.geometries, pictures: i.memory.textures, shaders: i.programs.length, rooms: inside ? [...inside.rooms.keys()] : [], insideMB: +(bytes(inside?.scene) / 1e6).toFixed(2), outsideMB: +(bytes(out.scene) / 1e6).toFixed(2), made: { ...inside?.made } }; }, ready: Promise.resolve(true),
};
