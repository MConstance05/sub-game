// One model at a time, in the plain scene or in the sea, at an exact moment, from an exact place. No page here: panel.js is the page, inspect.js the doors to it.
import * as THREE from 'three';
import { catalogue } from './catalogue.js';
import { defaults } from './params.js';
import { findShot } from './presets.js';
import { towards, fit, fitBall, fitClear, axes } from './lens.js';
import { shared } from '../view/water.js';
import { dress, undress, edges, isGlow } from './modes.js';
import { tune, plainLight, createGround } from './studio.js';

const HIGH = 400, STEP = 1 / 60, EMPTY = { c: [], tp: [], ml: [], dc: [], mn: [] }, HOOKS = ['onBlast', 'onSplash', 'onPod', 'onCross', 'onDeep', 'onTide', 'onBang', 'onIgnite'], RAD = Math.PI / 180;
const V = () => new THREE.Vector3(), arr = (v) => [v.x, v.y, v.z];
// The same numbers every time, so that two pictures of the same moment are the same
const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function createRig(game) {
  const { stage, shows } = game, { scene, renderer } = stage, cam = stage.camera, flat = new THREE.OrthographicCamera(), list = catalogue(stage), ground = createGround(); let S = null;
  shows.open({ half: [1, 1, 1], az: 0, el: 0, at: 'over', state: (s) => { S = { ...s }; return {}; } }); shows.frame(0.001); shows.close(); // a place with deep water all round
  for (const k of HOOKS) stage[k] = () => {}; // nothing of this is heard
  const p = defaults(), view = { heading: 0 }; let entry = null, def = null, state = 0, thing = null, t = 0, random = null, box = null, warnings = [], main = null, eyeNow = null, lastDist = 50;
  const unTune = tune(stage, () => ({ ...p, heading: p.scene === 'plain' ? 0 : view.heading }));
  const opt = () => ({ ...p.set, ...(p.depth !== null ? { depth_: p.depth } : {}) }), ctx = { stage, S, THREE, camera: cam, get opt() { return opt(); }, get state() { return entry?.states[state]?.[0]; }, get lod() { return p.lod; }, get dist() { return p.dist; } };

  function root() {
    if (!entry || entry.place) return null; if (entry.fish) return stage.fish.view; if (thing) return thing.o;
    if (p.scene === 'plain' && def.model) return def.model(stage); const key = typeof def.key === 'function' ? def.key(t, S) : def.key; return (key && stage.objects.get(key)) || def.model?.(stage) || null;
  }
  // What the whole of it is called in the scene, and which way it points
  const top = (o) => { while (o?.parent && o.parent !== scene) o = o.parent; return o; }, e1 = new THREE.Euler(0, 0, 0, 'YXZ'), q1 = new THREE.Quaternion();
  function pose(o) { // place, and turn about the upright only
    if (!o) { const f = def?.focus?.(S, t, stage) ?? S; return { at: new THREE.Vector3(f.x, f.y ?? 0, f.z), h: (typeof def?.h === 'number' ? def.h : 0) }; }
    const at = o.getWorldPosition(V()); if (entry.fish) return { at, h: stage.fish.shown?.n === 1 ? stage.fish.shown.yaw[0] : 0 }; e1.setFromQuaternion(o.getWorldQuaternion(q1), 'YXZ'); return { at, h: -e1.y };
  }

  // ---- time
  function reset() {
    if (thing && !thing.own) { scene.remove(thing.o); thing.o.userData.dispose?.(); } thing = null; stage.clear(); if (stage.orbital?.view.ship.userData.haze) stage.orbital.view.ship.userData.haze.visible = true; random = dice(7); t = 0; stage.time = 100; stage.shake = 0;
    chance(() => { if (def) { try { def.state(S, -100, 0, stage, 900); } catch { /* it had nothing to forget */ } stage.clear(); } else if (entry?.make) { thing = entry.make(ctx); if (!thing) { warnings.push(`${entry.name} is not in this version`); return; } if (!thing.own) { scene.add(thing.o); thing.o.rotation.order = 'YXZ'; } } });
  }
  const chance = (f) => { const was = Math.random; Math.random = random; try { return f(); } finally { Math.random = was; } };
  function step(dt) { chance(() => {
    t += dt; stage.shake = 0; let all = { ...EMPTY, now: 1000 + t }; const o0 = root(), far = p.dist ?? (p.lod !== null && entry.lods && !entry.fish ? lodAt(p.lod) : lastDist);
    if (def) {
      const s = def.state(S, t, dt, stage, 1000 + t); main = [s.me, s.tr, s.tp, s.ml, s.an, s.sa, s.ac, s.jm, s.jb, s.hf, s.rk, s.sd, s.by, s.mn, s.bt].flat().find(Boolean) ?? null;
      if (main) { for (const c of entry.opts) if (p.set[c.k] !== undefined) c.put?.(main, p.set[c.k], { opt: p.set, t }); if (p.depth !== null) main.y = -p.depth; if (p.raw) Object.assign(main, p.raw); } all = { ...EMPTY, ...s, now: 1000 + t };
    } else if (thing) { if (!thing.own) thing.o.position.set(S.x, p.depth !== null ? -p.depth : entry.kind === 'marine' ? -20 : 30, S.z); thing.tick?.(dt, t, opt(), far); }
    // The detail of a model follows the camera, so it stands where it would be: in the plain scene the camera is somewhere else altogether
    if (o0 && (p.scene === 'plain' || p.lod !== null || p.dist !== null)) { const at = o0.getWorldPosition(V()), d = towards(p.az ?? 40, 0), h = view.heading, c = Math.cos(h), s = Math.sin(h); cam.position.set(at.x + (d[0] * c - d[2] * s) * far, at.y < -8 ? at.y : Math.max(at.y, 8), at.z + (d[0] * s + d[2] * c) * far); cam.lookAt(at); cam.updateMatrixWorld(); }
    const f = def?.focus?.(S, t, stage) ?? (entry.place ? new THREE.Vector3(...frame().at) : null) ?? main ?? thing?.o.position ?? S; stage.show = () => { if (p.scene !== 'plain') aim(); }; stage.update(dt, all, new THREE.Vector3(f.x, f.y ?? 0, f.z)); if (def?.then) def.then(stage); if (entry.fish && p.lod) coarser(p.lod);
  }); }
  const lodAt = (n) => { const l = entry.lods; return n <= 0 ? l[0] * 0.5 : l[Math.min(n, l.length - 1)]; };
  function coarser(n) { // the fish of the plain scene and of the guide are always the finest: hand the same one to another shape
    const set = stage.fish.sets[entry.fish], a = set?.[0], b = set?.[Math.min(n, set.length - 1)]; if (!b || a === b || !a.count) return; const m = new THREE.Matrix4(); a.getMatrixAt(0, m); b.setMatrixAt(0, m); for (const [k, v] of Object.entries(a.geometry.attributes)) if (v.isInstancedBufferAttribute && b.geometry.attributes[k]) { const to = b.geometry.attributes[k]; for (let i = 0; i < v.itemSize; i++) to.array[i] = v.array[i]; to.needsUpdate = true; }
    a.count = 0; a.visible = false; b.count = 1; b.visible = true; b.instanceMatrix.needsUpdate = true;
  }
  function goTo(at) { if (at < t - 1e-6) reset(); let n = 0; if (t === 0) step(1e-4); while (t < at - 1e-6 && n++ < 60 * 120) step(Math.min(STEP * 2, at - t)); }

  // ---- its size, in metres along its own axes
  const shown = (c) => { for (let o = c; o; o = o.parent) if (!o.visible) return false; return true; };
  function measure(o) {
    const out = new THREE.Box3(), pts = [], v = V(), n4 = new THREE.Matrix4(), one = new THREE.Box3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(); o.updateWorldMatrix(true, true); const { at, h } = pose(o); const quat = entry.fish ? q1.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -h) : o.getWorldQuaternion(q1); inv.compose(at, quat, new THREE.Vector3(1, 1, 1)).invert();
    const some = (c) => { // places on it, enough of them for the camera to stand as near as it can
      m.multiplyMatrices(inv, c.matrixWorld); if (c.isInstancedMesh) { if (c.count > 1) return; c.getMatrixAt(0, n4); m.multiply(n4); } const P = c.geometry.attributes.position, I = c.geometry.index, all = Math.min(I ? I.count : P.count, c.geometry.drawRange.count), go = Math.max(1, Math.floor(all / 1500));
      for (let i = 0; i < all; i += go) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m); if (Number.isFinite(v.x)) pts.push([v.x, v.y, v.z]); } };
    o.traverse((c) => { if (!c.isMesh || !shown(c) || [c.material].flat().every(isGlow) || hidden(c)) return; if (c.isInstancedMesh) { if (!c.count) return; c.computeBoundingBox(); one.copy(c.boundingBox); } else { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); one.copy(c.geometry.boundingBox); } if (one.isEmpty() || !Number.isFinite(one.max.x + one.min.x)) return; out.union(one.applyMatrix4(m.multiplyMatrices(inv, c.matrixWorld))); some(c); });
    out.points = pts; return out;
  }
  function frame(again = false) {
    if (p.box) return (box = { c: p.box.slice(0, 3), h: p.box.slice(3) }); if (box && !again) return box; const o = root();
    if (entry.place) { const f = entry.find(ctx); return (box = { c: [0, 0, 0], h: [f.r, f.r * 0.4, f.r], at: f.p, turn: f.turn ?? 0 }); }
    if (thing?.reach) return (box = { c: thing.middle, h: thing.reach }); if (def?.near && def.off) return (box = { c: def.off, h: def.half }); if (!o) return { c: [0, 0, 0], h: def?.half ?? [10, 10, 10] }; // not there yet
    const b = measure(o); if (b.isEmpty()) return { c: def?.off ?? [0, 0, 0], h: def?.half ?? [1, 1, 1] }; return (box = { c: arr(b.getCenter(V())), h: arr(b.getSize(V())).map((v) => Math.max(v / 2, 0.01)), points: b.points.length > 60 ? b.points : null });
  }
  const joints = () => { const l = thing?.joints?.() ?? entry?.joints?.(root(), ctx); if (l?.length) return l; const o = root(); if (!o || !p.joints) return []; // for machines: whatever is a part by itself, with a turning point of its own
    const out = [], names = new Set(); o.updateWorldMatrix(true, true); const inv = o.matrixWorld.clone().invert(); o.traverse((c) => { if (c === o || !c.name || names.has(c.name) || (!c.children.length && !c.isMesh)) return; const w = c.getWorldPosition(V()).applyMatrix4(inv); if (w.length() < 1e-3) return; names.add(c.name); out.push({ name: c.name, p: arr(w), from: -1 }); }); return out; };

  // ---- the camera, in metres of the model: { eye, to, roll, fov, flat }
  // The panel lies over the edges of the picture, so the model is put in the middle of what is left
  const edge = () => (p.ui && innerWidth > 900 ? { l: 220, r: 290, b: 50 } : { l: 0, r: 0, b: 0 });
  // From the side it is meant to be seen from, unless something of the model stands in the way: then the nearest side that is free
  const seen = new Map(); function open(shot, to, r, el, d) {
    const key = [entry.id, state, shot.name, JSON.stringify(p.set)].join(), o = root(); if (seen.has(key)) return seen.get(key); if (!o || o.children.length + (o.isMesh ? 1 : 0) === 0) return shot.az; o.updateWorldMatrix(true, true); const l = [], at = o.getWorldPosition(V()), quat = o.getWorldQuaternion(new THREE.Quaternion()), end = new THREE.Vector3(...to).applyQuaternion(quat).add(at), ray = new THREE.Raycaster(); o.traverse((c) => { if (c.isMesh && shown(c) && ![c.material].flat().every(isGlow)) l.push(c); });
    let best = shot.az, far = -1; for (const more of [0, 30, -30, 60, -60, 90, -90, 130, -130, 180]) { const dir = new THREE.Vector3(...towards(shot.az + more, el)).applyQuaternion(quat); const side = V().crossVectors(Y, dir).normalize(), up = V().crossVectors(dir, side); let free = 0; // the middle and four places round it: a part half hidden behind something looks cut off
      for (const [a, b] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) { ray.set(end.clone().addScaledVector(dir, d).addScaledVector(side, a * r).addScaledVector(up, b * r), dir.clone().negate()); const hit = []; for (const c of l) c.raycast(ray, hit); if (Math.min(d, ...hit.map((q) => q.distance)) > d - r * 1.3) free += a || b ? 1 : 2; }
      if (free > far) { far = free; best = shot.az + more; } if (free === 6) break; }
    seen.set(key, best); return best;
  }
  function lens() {
    const e = edge(), wide = (innerWidth - e.l - e.r) / (innerHeight - e.b), part = 1 - e.b / innerHeight, F0 = (Math.atan(Math.tan((p.fov * RAD) / 2) * part) * 2) / RAD;
    const shot = p.az === null || p.el === null ? findShot(entry, p.view) : null, b = frame(), long = Math.max(...b.h); if (p.cam) return { eye: p.cam.slice(0, 3), to: p.cam.slice(3, 6), roll: p.cam[6] ?? 0, fov: p.fov, flat: null };
    let az = (p.az ?? shot?.az ?? 42) + spun + (b.turn ?? 0); const el = p.el ?? shot?.el ?? 14; let dir = towards(az, el); let F = p.fov, to = b.c, r = null; if (p.at) { to = p.at.slice(0, 3); r = p.at[3]; }
    else if (shot && focus !== 'all') { if (shot.spot) { to = shot.spot; r = shot.r < 1 && shot.at ? shot.r * long : shot.r; if (shot.at) to = [b.c[0], shot.spot[1], b.c[2] + shot.at[2] * b.h[2]]; } else if (shot.at) { to = shot.at.map((v, i) => b.c[i] + v * b.h[i]); r = shot.r * long; } else if (shot.joint) { const j = joints().find((q) => q.name === shot.joint); if (j) { to = j.p; r = shot.r; } } }
    if (shot?.spot && !p.at && p.az === null) { az = open(shot, to, r, el, fitBall(r, F0, wide).d) + spun; dir = towards(az, el); }
    const near = r ? fitBall(r, F0, wide) : b.points ? fitClear(b.points, b.c, dir, F0, wide, p.ortho, entry.kind === 'marine' ? 1.16 : 1.07) : fit(b.h, dir, F0, wide), { d, flat: f } = near; if (near.to) to = near.to; if (near.fov) F = near.fov === F0 ? F : (Math.atan(Math.tan((near.fov * RAD) / 2) / part) * 2) / RAD;
    const D = p.dist ?? d * p.zoom; return { eye: to.map((v, i) => v + dir[i] * D), to: [...to], roll: 0, fov: F, flat: p.ortho ? (p.dist ? D * Math.tan((F * RAD) / 2)   : (f * p.zoom) / part) : null, dist: D, az, el, reach: Math.hypot(...b.h) };
  }
  let spun = 0, focus = 'shot'; const q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  function put(c, l, at, turned) { // stands a camera there. at: where the middle of the model is, turned: the way it points
    const a = axes(l.eye, l.to, l.roll), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...a.right), new THREE.Vector3(...a.up), new THREE.Vector3(...a.back)); c.quaternion.setFromRotationMatrix(m).premultiply(q2.setFromAxisAngle(Y, -turned)); c.position.set(...l.eye).applyQuaternion(q2).add(at); const D = l.dist ?? Math.hypot(...l.eye.map((v, i) => v - l.to[i])); lastDist = D;
    if (c.isPerspectiveCamera) { c.fov = l.fov; c.near = p.scene === 'plain' ? Math.max(0.01, D - (l.reach ?? D) * 1.2, D * 0.03) : Math.min(1, Math.max(0.05, D * 0.04)); c.far = p.scene === 'plain' ? D + 60 * (l.reach ?? D) : 12000; } else { c.top = l.flat; c.bottom = -l.flat; c.right = l.flat * cam.aspect; c.left = -c.right; c.near = -20 * D; c.far = 60 * D; } const e = edge(); if (e.l) c.setViewOffset(innerWidth, innerHeight, (e.r - e.l) / 2, e.b / 2, innerWidth, innerHeight); else if (c.view) c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(); eyeNow = l;
  }
  function aim() {
    const b = frame(), o = root(), { at, h } = b.at ? { at: new THREE.Vector3(...b.at), h: 0 } : pose(o); view.heading = h; const l = lens(); put(cam, l, at, h);
    if (o && !b.at) { // a boat that noses down takes the places on it along
      const w = new THREE.Vector3(...l.to).applyQuaternion(entry.fish ? q2.setFromAxisAngle(Y, -h) : o.getWorldQuaternion(q2)).add(at), v = new THREE.Vector3(...l.to).applyQuaternion(q2.setFromAxisAngle(Y, -h)).add(at); cam.position.add(w.sub(v)); }
    const floor = stage.terrain.heightAt(cam.position.x, cam.position.z) + 1; if (cam.position.y < floor) cam.position.y = floor; if (def?.at === 'under' || entry.kind === 'marine') cam.position.y = Math.min(cam.position.y, -1.2); cam.updateMatrixWorld();
  }

  // ---- drawing
  const hidden = (c) => { if (!p.hide) return false; const l = p.hide.split(','); for (let o = c; o; o = o.parent) if (o.name && l.includes(o.name)) return true; return false; };
  function alone(o, f) { // only the model and the light
    const was = [], set = (q, k, v) => { was.push([q, k, q[k]]); q[k] = v; }, up = top(o), hasLight = (q) => { let any = false; q.traverse((c) => { any ||= !!c.isLight; }); return any; };
    for (const q of scene.children) { if (q === up || q === stage.sun || q === stage.sky || q === ground.plane) continue; if (!hasLight(q)) set(q, 'visible', false); else q.traverse((c) => { if (c.isLight) set(c, 'intensity', 0); else if (c.isMesh || c.isPoints || c.isLine || c.isSprite) set(c, 'visible', false); }); }
    if (up !== o) up.traverse((c) => { if (c !== o && !isIn(c, o) && !isIn(o, c) && (c.isMesh || c.isPoints || c.isSprite)) set(c, 'visible', false); }); let q = o; while (q && q !== scene) { set(q, 'visible', true); q = q.parent; }
    o.traverse((c) => { if (c.isLight) { if (p.light === 'studio' || p.light === 'rake') set(c, 'intensity', 0); } else if (c.isSprite || c.isPoints || (c.isLine && !entry.id.startsWith('tow'))) set(c, 'visible', false); else if (c.isMesh && ([c.material].flat().some(isGlow) || hidden(c))) { set(c, 'layers', new THREE.Layers()); c.layers.disableAll(); } });
    try { return f(); } finally { for (const [q, k, v] of was.reverse()) q[k] = v; }
  }
  const isIn = (c, o) => { for (; c; c = c.parent) if (c === o) return true; return false; };
  function inPlain(f) { // stands the model straight in an empty place, for as long as f runs
    const o = root(); if (!o) return f(null, cam); const at = o.position.clone(), quat = o.quaternion.clone(), par = o.parent, idx = par?.children.indexOf(o), eye = cam.clone(), bg = scene.background, h = entry.fish ? pose(o).h : 0; if (par !== scene) scene.add(o);
    o.position.set(0, HIGH, 0); if (!entry.fish) o.quaternion.identity(); o.updateMatrixWorld(true); const b = frame(), c = p.ortho ? flat : cam; put(cam, lens(), new THREE.Vector3(0, HIGH, 0), h); if (p.ortho) put(flat, lens(), new THREE.Vector3(0, HIGH, 0), h); const wet = o.userData.water?.uWetOn, w = wet?.value; if (wet) wet.value = 0;
    try { scene.background = new THREE.Color(`#${p.bg}`); return alone(o, () => { const back = plainLight(stage, p, c); try { return f(o, c, b, h); } finally { back(); } }); }
    finally { scene.background = bg; if (wet) wet.value = w; if (par && par !== scene) { par.add(o); par.children.splice(par.children.indexOf(o), 1); par.children.splice(idx, 0, o); } o.position.copy(at); o.quaternion.copy(quat); o.updateMatrixWorld(true); cam.position.copy(eye.position); cam.quaternion.copy(eye.quaternion); cam.fov = eye.fov; cam.near = eye.near; cam.far = eye.far; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  }
  let count = null;
  function draw() {
    const o = root(), began = performance.now(); if (p.scene === 'plain' && o) inPlain((o, c, b, h) => {
      dress(o, p.mode); if (p.mode === 'silhouette' || p.mode === 'wire') scene.background = new THREE.Color(0xe9ecee);
      if (p.ground) { const w = new THREE.Box3(new THREE.Vector3(...b.c.map((v, i) => v - b.h[i])), new THREE.Vector3(...b.c.map((v, i) => v + b.h[i]))).translate(new THREE.Vector3(0, HIGH, 0)); scene.add(ground.plane); ground.show(stage, o, w, stage.sun.position, scene.background); }
      renderer.render(scene, c); count = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; if (p.mode === 'edges' || p.mode === 'wire') second(o, c); scene.remove(ground.plane); grab(c);
    }); else {
      dress(o, p.mode); stage.bare = null; const i = renderer.info; i.autoReset = false; i.reset(); stage.render(); count = { calls: i.render.calls, triangles: i.render.triangles }; i.autoReset = true; if ((p.mode === 'edges' || p.mode === 'wire') && o) alone(o, () => second(o, cam)); grab(cam);
    }
    return performance.now() - began;
  }
  const second = (o, c) => { const a = renderer.autoClear, bg = scene.background; renderer.autoClear = false; scene.background = null; edges(o, () => renderer.render(scene, c)); scene.background = bg; renderer.autoClear = a; };
  // Where things are in the picture just drawn, for what is written over it (overlay.js)
  let marks = null; function grab(c) {
    const o = root(), to = (v) => { const q = v.project(c); return [q.x * 0.5 + 0.5, 0.5 - q.y * 0.5, q.z < 1 && q.z > -1]; }; o?.updateWorldMatrix(true, true);
    const turn = (l) => l.map((j) => ({ name: j.name, from: j.from, at: to(j.node ? j.node.getWorldPosition(V()) : new THREE.Vector3(...j.p).applyMatrix4(o.matrixWorld)) })); const l = eyeNow, tall = l ? (l.flat ?? Math.tan((l.fov * RAD) / 2) * (l.dist ?? Math.hypot(...l.eye.map((v, i) => v - l.to[i])))) * 2 : 1;
    marks = { joints: p.joints && o ? turn(joints()) : [], points: p.points && o ? turn(entry.points?.(o, ctx) ?? thing?.points?.() ?? []) : [], tall }; // tall: metres from the top to the bottom of the picture, at the model
  }
  // What lies at a place of the picture, from 0 to 1 across and down: the part, its material, and the place in metres of the model
  function pick(x, y) {
    const look = (o, c) => { if (!o) return null; const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), c); const l = [], raw = []; o.traverse((m) => { if (m.isMesh && shown(m) && m.layers.mask) raw.push(m); }); for (const m of raw) { if (m.isInstancedMesh) m.computeBoundingSphere(); m.raycast(r, l); } l.sort((a, b) => a.distance - b.distance); const hit = l.find((q) => q.distance > c.near); if (!hit) return null;
      const { at, h } = pose(o), quat = entry.fish ? new THREE.Quaternion().setFromAxisAngle(Y, -h) : o.getWorldQuaternion(new THREE.Quaternion()), path = []; for (let q = hit.object; q && q !== o; q = q.parent) if (q.name) path.unshift(q.name); return { part: path.join(' / ') || hit.object.type, material: [hit.object.material].flat()[hit.face?.materialIndex ?? 0]?.name || [hit.object.material].flat()[0].type, at: arr(hit.point.clone().sub(at).applyQuaternion(quat.invert())).map((v) => Math.round(v * 1000) / 1000), face: hit.faceIndex, uv: hit.uv ? [hit.uv.x, hit.uv.y] : null }; };
    return p.scene === 'plain' && root() ? inPlain((o, c) => look(o, c)) : look(root(), cam);
  }

  function stats() {
    const o = root(), out = { meshes: 0, triangles: 0, vertices: 0, materials: 0, bones: 0, morphs: 0, textures: [], memory: 0, picture: count, programs: renderer.info.programs?.length ?? 0, detail: null }, mats = new Set(), maps = new Map(), geos = new Set(); if (!o) return out;
    const bytes = (x) => { const w = x.image?.width ?? 0, h = x.image?.height ?? 0; if (x.userData.size) return x.userData.size[0] * x.userData.size[1] * 4 / 3; /* packed on the card: a byte a pixel */ return x.isCompressedTexture ? x.mipmaps.reduce((s, m) => s + m.data.byteLength, 0) : w * h * (x.image?.depth ?? 1) * ({ [THREE.RedFormat]: 1, [THREE.RGFormat]: 2 }[x.format] ?? 4) * ({ [THREE.FloatType]: 4, [THREE.HalfFloatType]: 2 }[x.type] ?? 1) * (x.generateMipmaps ? 4 / 3 : 1); };
    o.traverse((c) => { if (c.isBone) out.bones++; if (!c.isMesh || !shown(c) || (c.isInstancedMesh && !c.count) || [c.material].flat().every(isGlow)) return; const g = c.geometry, n = c.isInstancedMesh ? c.count : 1, P = g.attributes.position, I = g.index; out.meshes++; const all = Math.min(I ? I.count : P.count, g.drawRange.count); out.triangles += (all / 3) * n; if (!geos.has(P)) { geos.add(P); out.vertices += P.count; } out.morphs = Math.max(out.morphs, g.morphAttributes.position?.length ?? 0); for (const m of [c.material].flat()) mats.add(m); });
    for (const m of mats) { for (const [k, v] of Object.entries(m)) if (v?.isTexture) maps.set(v, k); for (const [k, v] of Object.entries(renderer.properties.get(m).uniforms ?? {})) if (v?.value?.isTexture && !maps.has(v.value) && shared[k]?.value !== v.value && k !== 'envMap' && k !== 'dfgLUT' && !/^(shadow|spot|point|dir|ltc)/i.test(k)) maps.set(v.value, k); }
    out.triangles = Math.round(out.triangles); out.materials = mats.size; for (const [x, k] of maps) { const b = bytes(x); out.memory += b; out.textures.push({ what: k, name: x.name || '', width: x.image?.width ?? 0, height: x.image?.height ?? 0, bytes: Math.round(b) }); } out.memory = Math.round(out.memory); const n = thing?.joints?.().length; if (n && !out.bones) out.bones = n;
    out.detail = p.lod ?? (entry.fish ? 0 : entry.lods ? entry.lods.findIndex((d) => (p.dist ?? lastDist) <= d) : null); if (out.detail === -1) out.detail = entry.lods.length; out.distance = Math.round((p.dist ?? lastDist) * 100) / 100; out.size = box ? box.h.map((v) => Math.round(v * 200) / 100) : null; return out;
  }

  return {
    p, list, stage, S, get entry() { return entry; }, get state() { return state; }, get t() { return t; }, get marks() { return marks; }, get lens() { return eyeNow; }, get warnings() { return warnings; }, get box() { return box; }, root, stats, pick, draw, joints, measure: () => frame(true),
    spin(a) { spun = a; }, get spun() { return spun; },
    // Takes new settings and brings everything to the moment asked for. fresh: from the very start, as it has to be for a picture that can be repeated
    apply(next, fresh = false) {
      warnings = []; const was = { ...p, set: { ...p.set } }; Object.assign(p, next); if ('model' in next || !entry) { const e = list.find((q) => q.id === p.model) ?? list.find((q) => q.name.toLowerCase().startsWith(String(p.model).toLowerCase())); if (!e) throw new Error(`No model called ${p.model}`); p.model = e.id; if (e !== entry) { undress(); entry = e; fresh = true; box = null; spun = 0; } }
      let n = entry.states.findIndex(([q]) => q === String(p.state).toLowerCase()); if (n < 0 && p.state !== '' && entry.states[+p.state]) n = +p.state; if (n < 0 && p.state !== '') n = entry.states.findIndex(([q]) => q.startsWith(String(p.state).toLowerCase())); if (n < 0) { if (p.state !== '') warnings.push(`${entry.name} has no state called ${p.state}`); n = 0; p.state = ''; }
      if (n !== state || fresh) { state = n; def = entry.states[n][1] ?? null; fresh = true; } for (const k of Object.keys(p.set)) if (!entry.opts.some((c) => c.k === k)) warnings.push(`${entry.name} has no setting called ${k}. It has: ${entry.opts.map((c) => c.k).join(' ') || 'none'}`); else if (p.set[k] && ['list', 'sink'].includes(k) && p.scene === 'plain') warnings.push(`${k} shows only with scene=sea, because the plain scene stands the ship upright`);
      if (entry.place && p.scene === 'plain') p.scene = 'sea'; if (p.quality !== was.quality) stage.setQuality(p.quality); if (p.az === null && p.view && !findShot(entry, p.view)) { warnings.push(`No view called ${p.view}`); p.view = 'bow34'; }
      const changed = fresh || JSON.stringify([was.set, was.raw, was.depth, was.scene, was.lod]) !== JSON.stringify([p.set, p.raw, p.depth, p.scene, p.lod]); if (changed) { reset(); box = null; goTo(p.t); } else goTo(p.t);
      if (!entry.place) { const l = lens(), D = l.dist ?? Math.hypot(...l.eye.map((v, i) => v - l.to[i])); if (Math.abs(D / lastDist - 1) > 0.05) { lastDist = D; step(1e-5); } } // the detail that belongs to this distance
      if (p.scene !== 'plain') aim(); return warnings;
    },
    step(dt) { step(dt); p.t = t; }, goTo(at) { goTo(at); p.t = t; }, close() { undress(); unTune(); reset(); stage.show = null; },
  };
}
