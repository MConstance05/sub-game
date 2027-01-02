// Mirrors: what hangs as 'mirror.<name>' among the displays of a room (tools/boat/model/quarters.py) shows the room as it is at this moment, with the people in it. Only the mirror that
// fills most of the view is drawn again for each picture, with those that hang in one plane with it, and only while it can be seen: a place without mirrors costs nothing. The eye behind
// the glass looks through the mirror as through a window, so the glass itself is the nearest thing it sees and no point of the small picture is wasted beside it
import * as THREE from 'three';
import { windowOf as inPicture } from './zones.js';

export const ONLY = 1; // the layer of what only mirrors show: the player's own body
const FIRST = 16, SIZE = 640, MOST = 8, LEAST = 0.0012, isMirror = (s) => s.id.startsWith('mirror.'); // LEAST: part of the view (as seen from one metre) below which the blurred picture of the room will do
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Does a straight line from a to b meet the box [middle, size]?
export const meets = (a, b, [x, y, z, w, h, l]) => { let t0 = 0, t1 = 1; for (const [p, q, c, s] of [[a[0], b[0], x, w], [a[1], b[1], y, h], [a[2], b[2], z, l]]) { const d = q - p, lo = c - s / 2 - p, hi = c + s / 2 - p; if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return false; continue; } const u = lo / d, v = hi / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 > t1) return false; } return true; };
// The eye behind the glass and its window: for a rectangle in the plane of the glass, in the directions `side` and `up` of somebody who looks out of the mirror
export function windowOf(eye, quads) {
  const p = quads[0].p[0], n = quads[0].n, d = dot(sub(eye, p), n), at = eye.map((v, i) => v - 2 * d * n[i]), up = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : unit([-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]), side = cross(n, up), r = [1e9, -1e9, 1e9, -1e9];
  for (const q of quads) for (const c of q.p) { const v = sub(c, at), a = dot(v, side), b = dot(v, up); r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], a); r[2] = Math.min(r[2], b); r[3] = Math.max(r[3], b); }
  return { at, n, up, side, d, r };
}

export function createMirrors(rooms, { walls = [] } = {}) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(), known = new WeakMap(), frustum = new THREE.Frustum(), M = new THREE.Matrix4(), B = new THREE.Matrix4(), V = (a) => new THREE.Vector3(...a); cam.matrixAutoUpdate = false; cam.layers.enable(ONLY);
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3), uv = new THREE.BufferAttribute(new Float32Array(MOST * 8), 2), own = new THREE.BufferAttribute(new Float32Array(MOST * 8), 2), idx = []; for (let i = 0; i < MOST; i++) { idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); own.array.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); } g.setAttribute('position', pos); g.setAttribute('uv', uv); g.setAttribute('aOwn', own); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSeen: { value: target.texture } }, vertexShader: 'attribute vec2 aOwn; varying vec2 vU, vO; void main() { vU = uv; vO = aOwn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // A little light is lost in the glass, more of the red than of the green; a cut edge all round
    fragmentShader: 'varying vec2 vU, vO; uniform sampler2D uSeen; void main() { vec2 w = min(vO, 1.0 - vO); float rim = 1.0 - smoothstep(0.012, 0.016, min(w.x, w.y * 1.3)); vec3 c = texture2D(uSeen, vU + rim * 0.012).rgb * vec3(0.84, 0.88, 0.86) * (1.0 - 0.18 * rim) + rim * 0.004; gl_FragColor = vec4(min(c, vec3(60.0)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false;
  const quads = (id, room) => { let l = known.get(room); if (!l) { l = room.data.screens.filter(isMirror).map((s) => { const n = unit(cross(sub(s.p[1], s.p[0]), sub(s.p[3], s.p[0]))), m = [0, 1, 2].map((i) => (s.p[0][i] + s.p[2][i]) / 2); return { id: s.id, room: id, p: s.p, n, m, size: s.size[0] * s.size[1] }; }); known.set(room, l); } return l; };
  const open = (eye, q) => [q.m, ...q.p.map((c) => c.map((v, i) => v + (q.m[i] - v) * 0.12))].some((c) => { const to = c.map((v, i) => v + q.n[i] * 0.03); return !walls.some((w) => meets(eye, to, w)); }); let drawn = 0, last = '', stood = false, before = 0, pace = 0;
  const me = { mesh, target, now: null,
    // Which mirrors are to be drawn, for an eye and what it has in view. m: its matrix. A room behind an open door or ladder shows only what lies within that opening: without asking, the
    // control room drew the washroom two decks below with everybody in it, two million triangles for a mirror nobody could see
    choose(eye, view, m = null) {
      let best = null, most = LEAST; const all = [], past = (q) => { const w = m && rooms.see.get(q.room); if (!w) return false; const a = inPicture(m, q.p), e = 0.08; return !a || a[0] > w[2] + e || a[2] < w[0] - e || a[1] > w[3] + e || a[3] < w[1] - e; }; for (const id of rooms.see.keys()) { const room = rooms.room(id); if (room) all.push(...quads(id, room)); }
      for (const q of all) { const v = sub(eye, q.m), far = Math.hypot(...v), front = dot(v, q.n); if (front < 0.02) continue; const part = (q.size * front) / far ** 3; if (part < most || !view.intersectsBox(new THREE.Box3().setFromPoints(q.p.map(V))) || past(q) || !open(eye, q)) continue; most = part; best = q; }
      return best ? all.filter((q) => q.room === best.room && dot(q.n, best.n) > 0.9999 && Math.abs(dot(sub(q.m, best.m), best.n)) < 0.004 && Math.hypot(...sub(q.m, best.m)) < 1.6).slice(0, MOST) : null;
    },
    // Before the picture itself is drawn
    draw(renderer, scene, eyeCam) {
      if (drawn < 2 && ++drawn === 2) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.compile(scene, eyeCam); renderer.setRenderTarget(was); renderer.compile(mesh, eyeCam, scene); } else if (drawn > 1 && drawn < FIRST) { drawn++; const was = renderer.getRenderTarget(), all = renderer.getViewport(new THREE.Vector4()); renderer.setRenderTarget(target); renderer.setViewport(0, 0, 1, 1); try { renderer.render(scene, eyeCam); } finally { renderer.setViewport(all); renderer.setRenderTarget(was); } /* the viewport is that of the page itself: left at one point, a page that never sets it again stays black */ } // every program once for a picture that is not the screen's, before anybody comes to a mirror, and then really drawn while the boat is being made (game.js draws it 16 times): the driver builds the last part only for a drawing, and the first mirror held the picture up for 0.3 s; after the first picture, when the lamps are there
      const eye = eyeCam.position.toArray(); frustum.setFromProjectionMatrix(M.multiplyMatrices(eyeCam.projectionMatrix, eyeCam.matrixWorldInverse)); const l = (me.now = me.choose(eye, frustum, M.elements)); mesh.visible = false; { const now = performance.now(); pace += (Math.min(now - before, 200) - pace) * 0.1; before = now; } if (!l) { last = ''; return false; }
      const key = l.map((q) => q.id).join(); if (pace > 31 && key === last && !stood) { stood = true; mesh.visible = true; return true; } last = key; stood = false; // below 32 pictures a second only every other time
      const w = windowOf(eye, l), near = Math.max(0.02, w.d), k = near / w.d, [a, b, c, d] = w.r; cam.position.set(...w.at); cam.matrix.copy(B.makeBasis(V(w.side), V(w.up), V(w.n).negate())).setPosition(cam.position); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.projectionMatrix.makePerspective(a * k, b * k, d * k, c * k, near * 1.001, 60, renderer.coordinateSystem); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      frustum.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const id of rooms.see.keys()) rooms.room(id)?.cull(frustum, eyeCam.position, 6);
      const was = [renderer.getRenderTarget(), renderer.autoClear]; renderer.setRenderTarget(target); renderer.autoClear = true; try { renderer.render(scene, cam); } finally { renderer.setRenderTarget(was[0]); renderer.autoClear = was[1]; }
      l.forEach((q, i) => q.p.forEach((p, j) => { const v = sub(p, w.at); pos.array.set(p.map((x, n) => x + q.n[n] * 0.0006), (i * 4 + j) * 3); uv.array.set([(dot(v, w.side) - a) / (b - a), (dot(v, w.up) - c) / (d - c)], (i * 4 + j) * 2); })); pos.needsUpdate = uv.needsUpdate = true; g.setDrawRange(0, l.length * 6); mesh.visible = true; return true;
    },
    dispose() { target.dispose(); g.dispose(); mesh.material.dispose(); } };
  return me;
}
