// What floats out of a boat that lies open to the sea: crates, mattresses, life jackets, bottles and papers rise slowly, turning, and drift at the surface for a while; tools and tins fall and lie on the sea floor.
// It comes out of the ends of a boat that broke and out of the holes of a lost one, for the first half minute, fewer and fewer
import * as THREE from 'three';
import { throughWater } from '../../view/seabed.js';
import { waveHeight } from '../../view/water.js';
import { seeded } from './chance.js';

export const ESC = { most: 90, each: 26, lasts: 30, floats: 100, near: 420 }; // pieces at once; from one opening; seconds it goes on; seconds at the surface; metres from the eye at which nothing is made any more
// size in metres, colour, metres a second upwards (below 0: it sinks), how many of them
const box = (w, h, d, c, x = 0, y = 0, z = 0) => ({ w, h, d, c, x, y, z });
const KINDS = [
  { rise: 0.95, share: 5, made: [box(0.52, 0.36, 0.38, [0.21, 0.14, 0.07]), ...[-0.2, 0.2].map((x) => box(0.05, 0.38, 0.40, [0.13, 0.085, 0.045], x)), box(0.54, 0.05, 0.40, [0.13, 0.085, 0.045], 0, 0.13)] }, // a crate with its battens
  { rise: 0.7, share: 3, made: [box(0.68, 0.10, 1.85, [0.14, 0.17, 0.22]), box(0.69, 0.02, 1.86, [0.30, 0.30, 0.28]), box(0.5, 0.09, 0.32, [0.40, 0.40, 0.38], 0, 0.09, -0.7)] }, // a mattress with its pillow
  { rise: 1.25, share: 5, made: [box(0.17, 0.52, 0.11, [0.62, 0.15, 0.02], -0.13), box(0.17, 0.52, 0.11, [0.62, 0.15, 0.02], 0.13), box(0.44, 0.15, 0.10, [0.62, 0.15, 0.02], 0, 0.24, -0.06), ...[-0.1, 0.1].map((y) => box(0.45, 0.035, 0.125, [0.03, 0.03, 0.035], 0, y)), ...[-0.13, 0.13].map((x) => box(0.12, 0.035, 0.118, [0.55, 0.56, 0.55], x, 0.17))] }, // a life jacket
  { rise: 0.35, share: 7, made: [box(0.21, 0.004, 0.297, [0.52, 0.51, 0.47]), box(0.15, 0.005, 0.2, [0.30, 0.30, 0.29])] }, // sheets of paper
  { rise: 1.1, share: 3, made: [box(0.24, 0.42, 0.24, [0.05, 0.10, 0.18]), box(0.25, 0.02, 0.25, [0.03, 0.06, 0.11], 0, 0.1), box(0.25, 0.02, 0.25, [0.03, 0.06, 0.11], 0, -0.1), box(0.07, 0.06, 0.07, [0.35, 0.35, 0.34], 0, 0.23)] }, // a canister
  { rise: -1.5, share: 4, made: [box(0.44, 0.2, 0.2, [0.30, 0.035, 0.025]), box(0.45, 0.02, 0.21, [0.10, 0.10, 0.10], 0, 0.05), box(0.2, 0.03, 0.03, [0.10, 0.10, 0.10], 0, 0.13)] }, // a toolbox
  { rise: -2.1, share: 4, made: [box(0.06, 0.06, 1.1, [0.24, 0.24, 0.23]), box(0.13, 0.13, 0.05, [0.20, 0.20, 0.19], 0, 0, 0.5)] }, // a length of pipe
], BAG = KINDS.flatMap((k, i) => Array(k.share).fill(i));
function geometryOf({ made }) { const pos = [], nor = [], col = []; for (const b of made) { const g = new THREE.BoxGeometry(b.w, b.h, b.d).toNonIndexed().translate(b.x, b.y, b.z); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < 36; i++) col.push(...b.c.map((v) => v * (0.88 + 0.05 * (i % 5)))); g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; }

/** One step of one piece. floor(x, z): the sea floor there; waves(x, z): the surface. false when it is gone */
export function driftPiece(b, dt, floor, waves) {
  b.t += dt; const drag = Math.exp(-dt * 1.1), to = KINDS[b.kind].rise * b.k; b.vx *= drag; b.vz *= drag; b.vy = to + (b.vy - to) * drag; if (b.lies) return b.t < 240;
  b.x += (b.vx + 0.22 * Math.sin(b.t * 0.7 + b.s)) * dt; b.z += (b.vz + 0.22 * Math.cos(b.t * 0.6 + b.s * 2)) * dt; b.y += b.vy * dt; const top = waves(b.x, b.z) - 0.06, low = floor(b.x, b.z) + 0.08;
  if (b.y > top) { b.y = top; b.up ??= b.t; } if (b.y < low) { b.y = low; b.lies = to < 0; } return b.up === undefined ? b.t < 200 : b.t - b.up < ESC.floats;
}
export function createEscape(stage) {
  const skin = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), group = new THREE.Group(), lots = KINDS.map((k) => { const m = new THREE.InstancedMesh(geometryOf(k), skin, ESC.most); m.count = 0; m.visible = false; m.frustumCulled = false; group.add(m); return m; }); stage.scene.add(group);
  const list = [], from = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), floor = (x, z) => stage.terrain.heightAt(x, z), waves = (x, z) => waveHeight(x, z, stage.time) * 0.8;
  const put = (o, at, r) => { P.set(at[0] + (r() - 0.5) * at[3], at[1] + (r() - 0.5) * at[3], at[2] + (r() - 0.5) * 2); o.localToWorld(P); if (P.y > 0.5) return; const j = () => (r() - 0.5) * 3.2; list.push({ kind: BAG[Math.floor(r() * BAG.length)], x: P.x, y: P.y, z: P.z, vx: j(), vy: j() * 0.5, vz: j(), k: 0.75 + r() * 0.5, s: r() * 6.28, a: r() * 6.28, t: 0, size: 0.9 + r() * 0.25 }); while (list.length > ESC.most) list.shift(); };
  return {
    list, group,
    // pieces: [{ key, o, at: [[x, y, z, width]…] }], o the object whose metres they are in
    step(dt, pieces) {
      const seen = new Set(); for (const p of pieces) p.at.forEach((at, i) => { const key = `${p.key}:${i}`; seen.add(key); let q = from.get(key); if (!q) from.set(key, q = { t: 0, n: 0, r: seeded(p.seed + i * 7919 + 1), far: p.o.getWorldPosition(P).distanceTo(stage.camera.position) > ESC.near }); q.t += dt; if (q.far) return; const due = Math.min(ESC.each, ESC.each * (1 - Math.exp(-q.t / (ESC.lasts / 3)))); for (; q.n < Math.floor(due); q.n++) put(p.o, at, q.r); });
      for (const k of from.keys()) if (!seen.has(k)) from.delete(k); if (!list.length && !group.visible) return; group.visible = list.length > 0; for (let i = list.length - 1; i >= 0; i--) if (!driftPiece(list[i], dt, floor, waves)) list.splice(i, 1);
      const n = KINDS.map(() => 0); for (const b of list) { const still = b.up !== undefined ? Math.exp(-(b.t - b.up)) : b.lies ? 0 : 1, paper = b.kind === 3 ? 1.6 : 1; if (still) b.a += dt * 0.5 * still * paper; E.set(b.a * 0.8 * still + 0.14 * Math.sin(b.t * 1.3 + b.s), b.s + b.t * 0.05, b.a * still + 0.12 * Math.sin(b.t * 1.7 + b.s * 2)); const gone = b.up !== undefined ? Math.min(1, (ESC.floats - (b.t - b.up)) / 4) : Math.min(1, b.t * 3); lots[b.kind].setMatrixAt(n[b.kind]++, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E), S.setScalar(Math.max(0.01, b.size * gone)))); }
      lots.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; if (n[i]) m.instanceMatrix.needsUpdate = true; });
    },
    clear() { list.length = 0; from.clear(); for (const m of lots) { m.count = 0; m.visible = false; } },
    /** Put before the camera once, so that the program is there before a boat breaks. Returns what takes it away again */
    warm(renderer) { const was = group.visible, m = lots[0], n = m.count; group.visible = m.visible = true; m.count = 1; m.setMatrixAt(0, M.makeTranslation(0, -9000, 0)); renderer.compile(group, stage.camera, stage.scene); m.count = n; m.visible = n > 0; group.visible = was; },
    dispose() { stage.scene.remove(group); for (const m of lots) { m.geometry.dispose(); m.dispose(); } skin.dispose(); },
  };
}
