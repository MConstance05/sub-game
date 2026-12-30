// The walk through the proposed submarine: a page of its own for development (npm run walk). The public game is built from index.html alone, so nothing of this can
// get into it. mover.js is the person, motion.js the boat, inside.js the rooms, outside.js the sea, screens.js the consoles; this file joins them.
//
// A program uses window.walk: await walk.ready; walk.film(); walk.step(1 / 30); walk.set({...}); walk.stats(). tools/boat/film.mjs makes the pictures and clips with it
import * as THREE from 'three';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import boat from '../boats/proposed.js';
import { crewOf } from '../boats/blockout.js';
import { loadPeople, HEIGHTS } from '../boats/shapes.js';
import peopleFile from '../boats/people.bin?url';
import { buildTerrain } from '../../sim/terrain.js';
import { createMover } from './mover.js';
import { createMotion, ORDERS } from './motion.js';
import { createInside, roomsFrom } from './inside.js';
import { createOutside } from './outside.js';
import { createScreens } from './screens.js';

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), figures = await loadPeople(peopleFile), eyes = (h, pose) => figures.find((f) => f.height === h && f.pose === pose).eye;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8; renderer.autoClear = false; renderer.info.autoReset = false;
const terrain = buildTerrain('medium'), b = createMotion({ x: 300, z: 420, h: 0.6, y: -70 }), screens = createScreens(terrain, boat), out = createOutside(boat, terrain), cam = new THREE.PerspectiveCamera(72, 1, 0.04, 300), far = new THREE.PerspectiveCamera(72, 1, 0.04, 4000);
screens.state.contacts = [{ k: 'a', name: 'Boat 1', x: 1300, z: -500, y: -90, h: 2.2, l: 2, err: 0 }, { k: 'b', name: 'Boat 2', x: -900, z: 1200, y: -60, h: 0.4, l: 1, err: 260 }, { k: 'c', name: 'Boat 3', x: -300, z: -1400, y: -120, h: 4, l: 2, err: 0 }];
const who = createMover(boat, { height: 1.79, at: [0, 2.9, -19.9] }); who.yaw = Math.PI * 0.86; let inside = null, view = 'in', wet = 0, wetRoom = null, light = 0, comfort = false, hole = 0, t = 0, costs = false, note = '', noteAt = -9, orbit = [2.4, 0.18, 95]; const bob = [0, 0], lean = [0, 0], LIGHTS = ['white', 'night', 'reserve'], HOLE = [4.35, 3.75, -17.9];
boat.crew = crewOf(boat).filter((p) => !['Command table'].includes(p.post)).filter((p) => p.post !== 'Captain' && p.post !== 'Second helm seat' && p.post !== 'Helm' && !(Math.abs(p.at[0]) < 0.9 && p.at[1] === 2.9 && p.at[2] < -8 && p.at[2] > -24)); // the ways and three seats stay free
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
  if (!comfort && !who.post) { v1.y += Math.sin(bob[0] * 2) * 0.018 * bob[1] * size; const sway = Math.cos(bob[0]) * 0.012 * bob[1]; v1.x += c * sway; v1.z += n * sway; const l = 0.55 * size; v1.x += clamp(lean[0], -0.45, 0.45) * l; v1.z += clamp(lean[1], -0.45, 0.45) * l; v1.y -= (lean[0] ** 2 + lean[1] ** 2) * 0.3; const across = lean[0] * c + lean[1] * n, along = lean[0] * n - lean[1] * c; roll = -across * 0.35; nod = -along * 0.12; }
  if (who.post?.use === 'table') { v1.z -= 0.62 * size; v1.y = Math.max(v1.y, who.at[1] + 1.62); }
  q1.setFromAxisAngle(Y, -who.yaw).multiply(q2.setFromAxisAngle(X, who.pitch + nod)).multiply(q2.setFromAxisAngle(Z, roll)); return v1;
}
function draw() {
  const w = innerWidth, h = innerHeight, i = renderer.info; i.reset(); for (const c of [cam, far]) if (c.aspect !== w / h) { c.aspect = w / h; c.updateProjectionMatrix(); } renderer.clear();
  if (view === 'in') {
    const p = eye(), { see, keep } = roomsFrom(boat, who.at, (d) => who.doors.get(d.id).open); inside.update(keep, see, who.at, (d) => who.doors.get(d.id).open, t); inside.flood(wet > -5.4 ? wetRoom : null, wet, UP); cam.position.copy(p); cam.quaternion.copy(q1); const under = wetRoom === who.room() && waterAt(p.x, p.z) > p.y; document.body.classList.toggle('under', under); inside.scene.fog = FOG; FOG.density = under ? 0.28 : 0; // always there, so that no shader is built when somebody goes under
    screens.update(b, t, { near: Math.abs(who.at[2] + 14.5) < 11 && who.at[1] > 2, using: who.post?.use === 'table' }); inside.cut.uHole.value.set(...HOLE, hole ? 0.75 : 0);
    if (hole && see.has('command')) { out.showHull(false); outward(p, q1); renderer.clearDepth(); } renderer.render(inside.scene, cam);
  } else if (view === 'out') { out.showHull(true); far.position.set(Math.sin(orbit[0]) * Math.cos(orbit[1]), Math.sin(orbit[1]), Math.cos(orbit[0]) * Math.cos(orbit[1])).multiplyScalar(orbit[2]); far.lookAt(0, 0, 0); out.update(b, b.show.y + far.position.y); renderer.render(out.scene, far); }
  else { out.showHull(true); q1.setFromAxisAngle(Y, -who.yaw).multiply(q2.setFromAxisAngle(X, who.pitch)); outward(v1.set(0, boat.sail.top - 0.9 + eyes(who.height, 'stand'), -19.6), q1); } // on the sail
}
const FOG = new THREE.FogExp2(0x0a3038, 0), qh = new THREE.Quaternion();
function outward(p, q) { qh.copy(out.hull.quaternion.setFromEuler(E.set(b.show.p, -b.h, -b.show.r))); far.position.copy(p).applyQuaternion(qh); far.quaternion.copy(q).premultiply(qh); out.update(b, b.show.y + far.position.y); renderer.render(out.scene, far); }
function words() {
  const o = view === 'in' ? who.near() : null; $('say').innerHTML = o ? `<b>E</b>${o.name}` : t - noteAt < 2.5 ? note : view === 'top' ? '<b>T</b>back down' : ''; if (who.post?.use === 'table') $('say').innerHTML = '<b>Click</b>set a course &nbsp; <b>Wheel</b>zoom &nbsp; <b>E</b>leave the table'; if (who.post?.use === 'helm') $('say').innerHTML = '<b>A D</b>rudder &nbsp; <b>W S</b>speed &nbsp; <b>Q Z</b>rise or sink &nbsp; <b>E</b>leave';
  const r = view === 'in' ? who.room() : null, i = renderer.info, m = i.memory; $('where').innerHTML = `${view === 'in' ? `${r?.name ?? ''}, deck ${[2.9, 0.35, -2.2].indexOf(who.at[1]) + 1 || '–'}` : view === 'out' ? 'Outside' : 'On the sail'}<small>${who.height.toFixed(2)} m tall   ${(b.v / 0.5144).toFixed(0)} kn   ${Math.max(0, -b.y).toFixed(0)} m deep   trim ${((b.p * 180) / Math.PI).toFixed(0)}°   leaning ${((b.r * 180) / Math.PI).toFixed(0)}°${costs ? `\n${i.render.calls} draws   ${(i.render.triangles / 1000).toFixed(0)} thousand triangles   ${m.geometries} shapes   ${m.textures} pictures   ${i.programs.length} shaders   ${inside ? `${inside.rooms.size} rooms ready` : 'no rooms loaded'}` : ''}</small>`;
}

// ---- what one can do
const act = {
  use() { if (view !== 'in') return; const o = who.use(); if (o?.kind === 'post' && o.post.use === 'table') { screens.hud.mapAt = { x: b.x, z: b.z }; } }, height() { who.height = HEIGHTS[(HEIGHTS.indexOf(who.height) + 1) % 3]; say(`You are ${who.height.toFixed(2)} m tall`); }, light() { light = (light + 1) % 3; inside?.light(LIGHTS[light]); say(`Lights: ${['white', 'red, for the night', 'reserve'][light]}`); }, order(n) { say(b.give(Object.keys(ORDERS)[n])); }, hole() { hole = hole ? 0 : 1; say(hole ? 'A hole beside the weapon desks' : 'Hole closed'); }, comfort() { comfort = !comfort; say(comfort ? 'Camera fixed to the deck' : 'Camera leans as a body does'); },
  water(dt) { const r = who.room(); if (wetRoom !== r) { wetRoom = r; wet = floorOf() - 0.6; } wet = clamp(wet + dt, -5.5, 5); screens.state.room = r?.id; },
  // Going outside throws the rooms away; coming back makes them again
  view(to = view === 'in' ? 'out' : 'in') { const began = performance.now(); if (to === 'top' && b.y < -3) { say('The boat has to be on the surface'); return; } if (to !== 'in' && inside) { inside.dispose(); } if (to === 'in') { out.showHull(false); } view = to; if (to === 'top') { who.yaw = 0; who.pitch = -0.05; } if (to === 'in' && who.pitch < -0.6) who.pitch = 0; draw(); return performance.now() - began; },
  course() { b.course = { ...screens.hud.mapAt }; b.order.to = null; say('Course set. The boat turns to it'); },
};
const keys = new Set(), on = (k) => keys.has(k); let playing = false, last = 0;
const KEY = { KeyE: act.use, KeyH: act.height, KeyL: act.light, KeyB: act.hole, KeyV: () => act.view(), KeyT: () => act.view(view === 'top' ? 'in' : 'top'), KeyK: act.comfort, KeyP: () => { costs = !costs; } }; for (let i = 0; i < 8; i++) KEY[`Digit${i + 1}`] = () => act.order(i);
addEventListener('keydown', (e) => { if (!playing || e.repeat) return; keys.add(e.code); KEY[e.code]?.(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
$('start').addEventListener('click', () => { $('view').requestPointerLock?.(); $('start').hidden = true; $('start').style.display = 'none'; playing = true; }); $('view').addEventListener('click', () => { if (document.pointerLockElement !== $('view')) $('view').requestPointerLock?.(); else if (who.post?.use === 'table') act.course(); });
addEventListener('mousemove', (e) => { if (!playing || document.pointerLockElement !== $('view')) return; look(e.movementX, e.movementY); }); addEventListener('wheel', (e) => { if (who.post?.use === 'table') screens.zoom(e.deltaY); else if (view === 'out') orbit[2] = clamp(orbit[2] * Math.exp(e.deltaY * 0.001), 25, 300); });
function look(x, y) { if (view === 'out') { orbit[0] -= x * 0.004; orbit[1] = clamp(orbit[1] + y * 0.004, -1.3, 1.4); return; } if (who.post?.use === 'table') { screens.point(x, y); return; } who.yaw += x * 0.0022; who.pitch = clamp(who.pitch - y * 0.0022, -1.45, 1.45); }
function hands(dt) { if (who.post?.use === 'helm') { b.order.rud = clamp((on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0), -1, 1); if (on('KeyW')) b.order.v = clamp(b.order.v + dt * 4, 0, 17); if (on('KeyS')) b.order.v = clamp(b.order.v - dt * 4, 0, 17); const d = (on('KeyQ') ? 1 : 0) - (on('KeyZ') ? 1 : 0); if (d) b.order.to = clamp((b.order.to ?? b.y) + d * dt * 12, -300, 0.6); } if (on('BracketRight')) act.water(dt * 0.6); if (on('BracketLeft')) act.water(-dt * 0.6); return { ahead: (on('KeyW') ? 1 : 0) - (on('KeyS') ? 1 : 0), side: (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0), run: on('ShiftLeft') }; }
const fit = () => { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', fit); fit();
function loop(now) { if (!looping) return; requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt, hands(dt)); draw(); words(); } let looping = !/[?&]film/.test(location.search); if (looping) requestAnimationFrame(loop); else { document.body.classList.add('film'); }

draw(); words(); let run = null;
window.walk = {
  who, b, boat, act, draw, words, renderer, screens, get inside() { return inside; }, get view() { return view; }, set(o) { if (o.at) { who.post = who.climb = null; who.at = [...o.at]; } for (const k of ['yaw', 'pitch', 'height']) if (o[k] !== undefined) who[k] = o[k]; if (o.orbit) orbit = o.orbit; if (o.light !== undefined) { light = o.light; inside?.light(LIGHTS[light]); } if (o.wet !== undefined) { wetRoom = who.room(); wet = o.wet; screens.state.room = wetRoom?.id; } if (o.hole !== undefined) hole = o.hole; if (o.costs !== undefined) costs = o.costs; if (o.comfort !== undefined) comfort = o.comfort; if (o.doors) for (const q of who.doors.values()) q.want = q.open = o.doors; if (o.motion) Object.assign(b, o.motion); frame(); },
  step, look, eyeAt: () => eye().toArray(), film() { looping = false; },
  // One moment of somebody who goes to a place and looks somewhere: { to: [x, z], look: [yaw, pitch], run }. Returns whether they are there
  go(dt, o) { run = o; let want = {}, there = true; if (o.to) { const x = o.to[0] - who.at[0], z = o.to[1] - who.at[2], d = Math.hypot(x, z); there = d < 0.12; if (!there) { const a = Math.atan2(x, -z) - who.yaw, k = Math.min(1, d / 0.35); want = { ahead: Math.cos(a) * k, side: Math.sin(a) * k, run: o.run }; } } const at = o.look ?? (o.to && !there ? [Math.atan2(o.to[0] - who.at[0], -(o.to[1] - who.at[2])), -0.06] : null); if (at) { const k = 1 - Math.exp(-dt * (o.quick ?? 3.2)); who.yaw += Math.atan2(Math.sin(at[0] - who.yaw), Math.cos(at[0] - who.yaw)) * k; who.pitch += (at[1] - who.pitch) * k; } step(dt, want); return there; },
  stats() { const i = renderer.info, bytes = (o) => { let n = 0; o?.traverse((m) => { const g = m.geometry; if (!g) return; for (const a of Object.values(g.attributes)) n += a.array.byteLength; n += g.index?.array.byteLength ?? 0; }); return n; }; return { calls: i.render.calls, triangles: i.render.triangles, shapes: i.memory.geometries, pictures: i.memory.textures, shaders: i.programs.length, rooms: inside ? [...inside.rooms.keys()] : [], insideMB: +(bytes(inside?.scene) / 1e6).toFixed(2), outsideMB: +(bytes(out.scene) / 1e6).toFixed(2), made: { ...inside?.made } }; }, ready: Promise.resolve(true),
};
