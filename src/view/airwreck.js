// The large pieces an aircraft breaks into, cut out of its own model while the game loads: nose, middle, tail, wings, fins, rotor blades. Each keeps its paint.
// Where it has torn off, the skin ends raggedly (the shader bites it away), is scorched and bent, and behind it one sees frames, a closed
// bulkhead, stringers and loose cables. One shape and one draw for each piece. What they do is in aircrash.js.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { lumpy } from './tornplate.js';
import { airModel, airPaint } from './airmodels.js';
import { jetView, jetReady, jetPaint } from './jetview.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const dice = (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const FAR = 9; // metres from any cut: nothing is bitten away there

// Each piece is what lies on the good side of up to four cuts: metres inside each of them (x to the right, y up, z to the back). `ribs`: the flat cuts that show frames, as a side of x, y or z and where.
// `of`: only these parts of the model; `not`: never these
const wing = (s, from, to, back) => ({ in: [(x) => s * x - from, (x) => (to ? to - s * x : FAR), (x, y, z) => back - z], ribs: [[0, s, from], ...(to ? [[0, -s, to]] : [])] });
const PIECES = {
  jet: {
    nose: { in: [(x, y, z) => -4.2 - z], ribs: [[2, -1, -4.2]] },
    mid: { in: [(x, y, z) => z + 4.2, (x, y, z) => 2.6 - z, (x) => 2.3 - x, (x) => x + 2.3], ribs: [[2, 1, -4.2], [2, -1, 2.6]] },
    tail: { in: [(x, y, z) => z - 2.6, (x) => 2.3 - x, (x) => x + 2.3, (x, y, z) => (z > 3.4 ? 0.95 - y : FAR)], ribs: [[2, 1, 2.6]] },
    wingL: wing(-1, 2.3, 0, 6.35), wingR: wing(1, 2.3, 0, 6.35),
    finL: { in: [(x, y, z) => (z > 3.4 ? y - 0.95 : -1), (x) => -x - 0.5], ribs: [] }, finR: { in: [(x, y, z) => (z > 3.4 ? y - 0.95 : -1), (x) => x - 0.5], ribs: [] },
    stabL: { in: [(x) => -x - 2.2, (x, y, z) => z - 6.35], ribs: [] }, stabR: { in: [(x) => x - 2.2, (x, y, z) => z - 6.35], ribs: [] },
    // Nearly whole, after a slow or flat one: without its nose and its left (restL) or right wing
    restR: { in: [(x, y, z) => z + 4.2, (x, y, z) => Math.max(2.3 - x, z - 6.35)], ribs: [[2, 1, -4.2], [0, -1, 2.3]] }, restL: { in: [(x, y, z) => z + 4.2, (x, y, z) => Math.max(2.3 + x, z - 6.35)], ribs: [[2, 1, -4.2], [0, 1, -2.3]] },
  },
  heli: {
    nose: { in: [(x, y, z) => -1.7 - z], ribs: [[2, -1, -1.7]], not: /rotor/ }, cabin: { in: [(x, y, z) => z + 1.7, (x, y, z) => 4.1 - z], ribs: [[2, 1, -1.7], [2, -1, 4.1]], not: /rotor/ },
    boom: { in: [(x, y, z) => z - 4.1], ribs: [[2, 1, 4.1]], not: /main_rotor/ }, body: { in: [(x, y, z) => 4.1 - z], ribs: [[2, -1, 4.1]], not: /rotor/ }, blade: { in: [], ribs: [], of: /main_rotor/, blade: true },
  },
  plane: {
    nose: { in: [(x, y, z) => -9.5 - z], ribs: [[2, -1, -9.5]] }, mid: { in: [(x, y, z) => z + 9.5, (x, y, z) => 9 - z, (x) => 4.2 - x, (x) => x + 4.2], ribs: [[2, 1, -9.5], [2, -1, 9]], not: /rotodome/ },
    tail: { in: [(x, y, z) => z - 9, (x) => 9 - Math.abs(x), (x, y, z) => (z > 13.5 ? 3.4 - y : FAR)], ribs: [[2, 1, 9]], not: /rotodome/ }, fin: { in: [(x, y, z) => (z > 13.5 ? y - 3.4 : -1)], ribs: [] }, dome: { in: [], ribs: [], of: /rotodome/ },
    wingLi: wing(-1, 4.2, 12.6, 12), wingLo: wing(-1, 12.6, 0, 13), wingRi: wing(1, 4.2, 12.6, 12), wingRo: wing(1, 12.6, 0, 13),
    restL: { in: [(x) => x + 4.2], ribs: [[0, 1, -4.2]] }, // all of it but one wing, on its way down
  },
};
// How heavy each is for the sea, tonnes, and how long it stays afloat, seconds
const STAYS = { jet: { nose: [1.2, 6], mid: [5, 9], tail: [6, 3], wingL: [1.8, 26], wingR: [1.8, 26], finL: [0.3, 45], finR: [0.3, 45], stabL: [0.35, 40], stabR: [0.35, 40], restL: [10, 20], restR: [10, 20] }, heli: { nose: [1.4, 9], cabin: [4, 6], boom: [0.9, 16], body: [5.5, 17], blade: [0.1, 12] }, plane: { nose: [9, 20], mid: [22, 24], tail: [9, 34], fin: [1.2, 50], dome: [2, 40], wingLi: [9, 26], wingLo: [3, 42], wingRi: [9, 26], wingRo: [3, 42], restL: [55, 20] } };

const mats = {}; let sheet = null;
// The paint of one aircraft with its torn edges. `aCut`: metres inside each cut, a ninth of them; where no picture belongs, only the colour, uv is less than 0
export function wreckPaint(kind) {
  if (mats[kind]) return mats[kind]; if (!sheet) { sheet = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); sheet.needsUpdate = true; }
  const m = throughWater(new THREE.MeshStandardMaterial({ map: (kind === 'jet' ? jetPaint() : airPaint(kind === 'heli' ? 'helicopter' : 'awacs')) ?? sheet, vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 })), was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was(s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCut; varying vec4 vCut; varying vec3 vOwn; varying float vBare;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vCut = aCut * ${FAR.toFixed(1)}; vBare = step(uv.x, -0.5); vOwn = position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vCut; varying vec3 vOwn; varying float vBare;
      float torn1(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float torn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(torn1(i), torn1(i + vec3(1,0,0)), f.x), mix(torn1(i + vec3(0,1,0)), torn1(i + vec3(1,1,0)), f.x), f.y), mix(mix(torn1(i + vec3(0,0,1)), torn1(i + vec3(1,0,1)), f.x), mix(torn1(i + vec3(0,1,1)), torn1(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `float rag = torn(vOwn * 1.25) * 0.62 + torn(vOwn * 4.1) * 0.26 + torn(vOwn * 11.0) * 0.12, near = min(min(vCut.x, vCut.y), min(vCut.z, vCut.w)), edge = near - (rag - 0.38) * 1.5; if (edge < 0.0) discard;
        vec4 paint = texture2D(map, vMapUv); diffuseColor.rgb *= mix(paint.rgb, vec3(1.0), vBare);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = torn(vOwn * 0.7 + 5.0) * 0.6 + torn(vOwn * 2.6 + 3.0) * 0.4, soot = smoothstep(2.6, 0.1, near + (grime - 0.5) * 2.6) * 0.86 + smoothstep(0.45, 0.85, grime) * mix(0.10, 0.42, smoothstep(7.0, 2.0, near)); // smoke has drawn over it from where it tore, and in patches
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.02, 0.019), clamp(soot, 0.0, 0.93) * (1.0 - 0.7 * vBare));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.30, 0.29), smoothstep(0.07, 0.015, edge) * 0.8 * (1.0 - vBare)); // bare metal where it has just torn
        if (!gl_FrontFacing && vBare < 0.5) diffuseColor.rgb = vec3(0.075, 0.085, 0.06) * (0.35 + 0.8 * grime); // the primer inside`);
  };
  m.customProgramCacheKey = () => 'airwreck'; return (mats[kind] = m);
}

// Small details go: corners in the same little cube become one. A wreck is bent, sooty and seen for seconds, so nobody misses a rivet, and it takes half the memory
function coarser(p, cell) {
  const n = p.pos.length / 3, spot = new Map(), same = new Map(), to = new Int32Array(n), from = [], lead = [];
  for (let i = 0; i < n; i++) {
    const c = [0, 1, 2].map((k) => Math.round(p.pos[i * 3 + k] / cell)).join(); if (!spot.has(c)) { spot.set(c, i); same.set(c, []); } const near = same.get(c); // only where the picture and the way it faces are nearly the same too
    let to_ = near.find((m) => { const o = from[m]; return Math.abs(p.uv[o * 2] - p.uv[i * 2]) < 0.012 && Math.abs(p.uv[o * 2 + 1] - p.uv[i * 2 + 1]) < 0.012 && p.nor[o * 3] * p.nor[i * 3] + p.nor[o * 3 + 1] * p.nor[i * 3 + 1] + p.nor[o * 3 + 2] * p.nor[i * 3 + 2] > 0.75; });
    if (to_ === undefined) { to_ = from.length; near.push(to_); from.push(i); lead.push(spot.get(c)); } to[i] = to_;
  }
  const pick = (a, size, by) => { const o = new Float32Array(by.length * size); for (let i = 0; i < by.length; i++) for (let k = 0; k < size; k++) o[i * size + k] = a[by[i] * size + k]; return o; }, idx = [];
  for (let t = 0; t < p.idx.length; t += 3) { const a = to[p.idx[t]], b = to[p.idx[t + 1]], c = to[p.idx[t + 2]]; if (lead[a] !== lead[b] && lead[b] !== lead[c] && lead[a] !== lead[c]) idx.push(a, b, c); }
  return { pos: pick(p.pos, 3, lead), nor: pick(p.nor, 3, from), uv: pick(p.uv, 2, from), col: pick(p.col, 3, from), idx };
}

// ---- the whole aircraft as one list of parts ------------------------------------------------
function partsOf(kind) {
  let g; if (kind === 'jet') { if (!jetReady()) return null; const v = jetView(); g = v.g; v.set({ thr: 0 }, 0); } else { g = airModel(kind === 'heli' ? 'helicopter' : 'awacs')?.g; if (!g) return null; }
  g.updateMatrixWorld(true); const paint = kind === 'jet' ? jetPaint() : airPaint(kind === 'heli' ? 'helicopter' : 'awacs'), list = [], m = new THREE.Matrix4(), back = g.matrixWorld.clone().invert(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  g.traverse((o) => {
    if (!o.isMesh || [].concat(o.material)[0].isShaderMaterial) return; let p = o, name = ''; for (; p && p !== g; p = p.parent) { if (!p.visible) return; name += ' ' + p.name; } if (/sonar|cable|seeker|torpedo|hellfire/.test(name)) return;
    m.multiplyMatrices(back, o.matrixWorld); n3.getNormalMatrix(m); const A = o.geometry.attributes, n = A.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), skin = !!paint && o.material.map === paint, c = skin ? [1, 1, 1] : o.material.transparent ? [0.05, 0.055, 0.06] : o.material.map ? [0.11, 0.108, 0.1] : o.material.color.toArray();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(A.position, i).applyMatrix4(m).toArray(pos, i * 3); v.fromBufferAttribute(A.normal, i).applyMatrix3(n3).normalize().toArray(nor, i * 3); if (A.uv) { uv[i * 2] = A.uv.getX(i); uv[i * 2 + 1] = A.uv.getY(i); if (skin && o.material.map.matrix) { const t = o.material.map; uv[i * 2] = uv[i * 2] * t.repeat.x + t.offset.x; uv[i * 2 + 1] = uv[i * 2 + 1] * t.repeat.y + t.offset.y; } }
      for (let k = 0; k < 3; k++) col[i * 3 + k] = c[k] * (A.color && o.material.vertexColors ? A.color.getComponent(i, k) : 1);
    }
    const I = o.geometry.index, idx = I ? Array.from({ length: I.count }, (_, i) => I.getX(i)) : Array.from({ length: n }, (_, i) => i); list.push({ name, skin, ...coarser({ pos, nor, uv, col, idx }, (kind === 'plane' ? 0.15 : 0.08) * (skin ? 1 : 1.3)) });
  });
  return list;
}

// In small numbers: half of what plain ones would take on the graphics card
function pack(g, pos, nor, uv, col, cuts, bare) {
  const n = pos.length / 3, four = (A, list, size, k, last = 0) => { const a = new A(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < size; c++) a[i * 4 + c] = k(list[i * size + c]); if (size === 3) a[i * 4 + 3] = last; } return a; };
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(four(Int8Array, nor, 3, (v) => Math.round(v * 127)), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col, (v) => Math.round(clamp(v, 0, 1) * 255)), 3, true));
  g.setAttribute('aCut', new THREE.BufferAttribute(four(Int8Array, cuts, 4, (v) => Math.round((v / FAR) * 127)), 4, true)); const u = new Int16Array(n * 2); for (let i = 0; i < n; i++) { const b = bare[i] > 0.5; u[i * 2] = b ? -32767 : Math.round(clamp(uv[i * 2], 0, 1) * 32767); u[i * 2 + 1] = b ? 0 : Math.round(clamp(uv[i * 2 + 1], 0, 1) * 32767); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2, true));
}
const V = () => new THREE.Vector3();
function cut(kind, spec, parts, seed) {
  const r = dice(seed), pos = [], nor = [], uv = [], col = [], cuts = [], bare = [], index = [], d = [0, 0, 0, 0], own = parts.filter((p) => (!spec.of || spec.of.test(p.name)) && !(spec.not && spec.not.test(p.name))); let inside = spec.in;
  if (spec.blade) { // one of the blades: the way the farthest point of the rotor lies
    let far = 0, a = 0, cx = 0, cz = 0, n = 0; for (const p of own) for (let i = 0; i < p.pos.length; i += 3) { cx += p.pos[i]; cz += p.pos[i + 2]; n++; } cx /= n; cz /= n; for (const p of own) for (let i = 0; i < p.pos.length; i += 3) { const x = p.pos[i] - cx, z = p.pos[i + 2] - cz, l = Math.hypot(x, z); if (l > far) { far = l; a = Math.atan2(z, x); } }
    const s = Math.sin(a), c = Math.cos(a); inside = [(x, y, z) => (x - cx) * c + (z - cz) * s - 1, (x, y, z) => 1.2 - Math.abs((z - cz) * c - (x - cx) * s)];
  }
  const at = (p, i) => { const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; for (let k = 0; k < 4; k++) d[k] = inside[k] ? clamp(inside[k](x, y, z), -FAR, FAR) : FAR; return d; };
  const add = (x, y, z, n, c, b) => { pos.push(x, y, z); nor.push(...n); uv.push(0, 0); col.push(...c); cuts.push(FAR, FAR, FAR, FAR); bare.push(b); return pos.length / 3 - 1; };
  const rims = spec.ribs.map(() => []);
  for (const p of own) {
    const n = p.pos.length / 3, D = new Float32Array(n * 4), map = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) D.set(at(p, i), i * 4);
    for (let t = 0; t < p.idx.length; t += 3) {
      const T = [p.idx[t], p.idx[t + 1], p.idx[t + 2]]; let ok = true; for (let k = 0; k < 4 && ok; k++) ok = Math.max(D[T[0] * 4 + k], D[T[1] * 4 + k], D[T[2] * 4 + k]) > -0.6; if (!ok) continue;
      for (const i of T) {
        if (map[i] < 0) { // near a cut the metal is bent
          map[i] = pos.length / 3; let { 0: x, 1: y, 2: z } = p.pos.subarray(i * 3, i * 3 + 3); const near = Math.min(D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]), much = 0.1 + 0.9 * soft(1.7, -0.2, near), w = spec.blade ? 0.15 : kind === 'plane' ? 1.5 : 0.85;
          const a = lumpy(x * 0.9 + 3, y * 0.9, z * 0.9) - 0.5, b = lumpy(x * 0.9, y * 0.9 + 11, z * 0.9) - 0.5, e = lumpy(x * 0.9 + 7, y * 0.9 + 5, z * 0.9 + 9) - 0.5; x += a * much * w * 0.7; y += b * much * w * 0.8; z += e * much * w * 0.5;
          pos.push(x, y, z); nor.push(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]); uv.push(p.uv[i * 2], p.uv[i * 2 + 1]); col.push(p.col[i * 3], p.col[i * 3 + 1], p.col[i * 3 + 2]); cuts.push(D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]); bare.push(p.skin ? 0 : 0.99);
        }
        index.push(map[i]);
      }
      if (p.skin) for (const [k, [axis, side, where]] of spec.ribs.entries()) for (const [j, deep] of RIBS.entries()) { // where the skin crosses each frame
        const to = where + side * deep * (kind === 'plane' ? 1.5 : 1), e = []; for (let q = 0; q < 3; q++) { const a = T[q] * 3, b = T[(q + 1) % 3] * 3, da = p.pos[a + axis] - to, db = p.pos[b + axis] - to; if (da * db < 0) { const f = da / (da - db); e.push([0, 1, 2].map((i) => p.pos[a + i] + (p.pos[b + i] - p.pos[a + i]) * f)); } }
        if (e.length === 2) { const [x, y, z] = e[0]; for (let q = 0; q < 4; q++) d[q] = inside[q] && !isCut(spec, q, x, y, z, inside) ? inside[q](x, y, z) : FAR; if (Math.min(...d) > -0.1) (rims[k][j] ??= []).push(e); }
      }
    }
  }
  // Frames as deep as a hand, the last one closed: a bulkhead, so that one cannot look right through
  for (const [k, [axis, side]] of spec.ribs.entries()) {
    const n = [0, 0, 0]; n[axis] = -side; let heart = null;
    for (let j = RIBS.length - 1; j >= 0; j--) {
      const rim = rims[k][j]; if (!rim?.length) continue; const c = [0, 0, 0]; for (const e of rim) for (const p of e) for (let i = 0; i < 3; i++) c[i] += p[i] / (rim.length * 2); heart ??= c; const wall = j === RIBS.length - 1, tone = wall ? [0.035, 0.037, 0.03] : [0.1, 0.105, 0.08], from = 0.985, to = wall ? 0 : axis === 0 ? 0.9 : 0.84;
      for (const [a, b] of rim) { if (!wall && lumpy(a[0] * 1.3 + j * 9, a[1] * 1.3 + k * 5, a[2] * 1.3) > 0.66) continue; const P = (p, f) => p.map((v, i) => c[i] + (v - c[i]) * f), A = add(...P(a, from), n, tone, 1), B = add(...P(b, from), n, tone, 1), C = add(...P(b, to), n, tone.map((v) => v * 0.55), 1), D = add(...P(a, to), n, tone.map((v) => v * 0.55), 1); index.push(A, B, C, A, C, D); }
    }
    // Stringers, pipes and cables that stick out of the break
    const rim = rims[k][0]; if (!rim?.length || !heart) continue; const many = axis === 0 ? 7 : kind === 'plane' ? 22 : 13;
    for (let i = 0; i < many; i++) {
      const p = rim[Math.floor(r() * rim.length)][0], f = 0.25 + 0.7 * Math.sqrt(r()), deep = 1.3, long = 0.25 + 0.9 * r() * r(), thick = 0.016 + 0.03 * r() * (kind === 'plane' ? 1.8 : 1), cable = r() < 0.4, tone = cable ? [0.02, 0.02, 0.022] : r() < 0.3 ? [0.19, 0.19, 0.18] : [0.08, 0.085, 0.065]; let q = p.map((v, a) => heart[a] + (v - heart[a]) * f), way = V().set(...n); q[axis] = p[axis] + side * deep; let last = null;
      for (let s = 0; s <= 4; s++) { // four short lengths, a cable hangs, a pipe is only bent
        const ring = []; const u = V().crossVectors(way, V().set(0.3, 1, 0.2)).normalize(), w = V().crossVectors(way, u); for (let a = 0; a < 4; a++) { const g = u.clone().multiplyScalar(Math.cos(a * 1.571)).addScaledVector(w, Math.sin(a * 1.571)); ring.push(add(q[0] + g.x * thick, q[1] + g.y * thick, q[2] + g.z * thick, g.toArray(), tone, 1)); }
        if (last) for (let a = 0; a < 4; a++) index.push(last[a], ring[a], ring[(a + 1) % 4], last[a], ring[(a + 1) % 4], last[(a + 1) % 4]); last = ring;
        const step = (deep + long) / 4; q = [q[0] + way.x * step, q[1] + way.y * step, q[2] + way.z * step]; if (s > 1) way.add(V().set((r() - 0.5) * (cable ? 0.9 : 0.5), cable ? -0.55 : (r() - 0.5) * 0.5, (r() - 0.5) * (cable ? 0.9 : 0.5))).normalize();
      }
    }
  }
  if (!index.length) return null;
  // About its own middle, so that it tumbles round that
  const box = new THREE.Box3(), v = V(); for (let i = 0; i < index.length; i++) { const k = index[i]; if (Math.min(cuts[k * 4], cuts[k * 4 + 1], cuts[k * 4 + 2], cuts[k * 4 + 3]) > 0) box.expandByPoint(v.fromArray(pos, k * 3)); } const mid = box.getCenter(V()), size = box.getSize(V());
  for (let i = 0; i < pos.length; i += 3) { pos[i] -= mid.x; pos[i + 1] -= mid.y; pos[i + 2] -= mid.z; }
  const g = new THREE.BufferGeometry(); pack(g, pos, nor, uv, col, cuts, bare); g.setIndex(index); g.computeBoundingSphere();
  const flat = size.x < size.y && size.x < size.z ? 0 : size.y < size.z ? 1 : 2; return { geo: g, mid, size, flat, r: Math.cbrt(size.x * size.y * size.z) / 2 + Math.max(size.x, size.y, size.z) / 8 };
}
const RIBS = [0.55, 0.95, 1.4]; // metres behind a cut
// Whether that limit is the cut whose frames are being made
const isCut = (spec, q, x, y, z, inside) => spec.ribs.some(([axis, side, where]) => { const p = [x, y, z]; p[axis] = where + side * 0.5; return Math.abs(inside[q](...p) - 0.5) < 1e-6; });

const made = {};
// All pieces of one kind by name: { geo, mid: where its middle is on the aircraft, size, flat: its thinnest way, r, tonnes, afloat }
export function wreckPieces(kind) {
  if (made[kind]) return made[kind]; const parts = partsOf(kind); if (!parts) return null; const all = {}; let seed = 11;
  for (const [name, spec] of Object.entries(PIECES[kind])) { const p = cut(kind, spec, parts, seed++ * 7919); if (p) { const [tonnes, afloat] = STAYS[kind][name]; all[name] = Object.assign(p, { name, tonnes, afloat }); } }
  return (made[kind] = all);
}

// ---- the small ones ------------------------------------------------------------------------
// Bent scraps of skin with a broken edge, a piece of frame with its flange, a length of pipe, a block: four shapes that are drawn many at a time
export function bitShapes() {
  const r = dice(77), shape = (tris, tone) => { const g = new THREE.BufferGeometry(), n = tris.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(-1), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone ?? new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aCut', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(1), 4)); return g; };
  const scrap = (bend, nx = 5, nz = 4) => { const P = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = i / nx - 0.5, w = j / nz - 0.5, out = i === 0 || j === 0 || i === nx || j === nz ? 0.72 + 0.5 * r() : 1; P.push([u * 2 * out, bend * u * u * 2 + 0.5 * bend * w * u + (r() - 0.5) * 0.12, w * 1.5 * out]); } const t = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; if ((i === 0 || i === nx - 1) && r() < 0.4) { t.push(...P[a], ...P[a + 1], ...P[b]); continue; } t.push(...P[a], ...P[a + 1], ...P[b], ...P[b], ...P[a + 1], ...P[b + 1]); } return t; };
  const box = (w, h, l, tw = 0) => { const g = new THREE.BoxGeometry(w, h, l, 1, 1, 3).toNonIndexed(), p = g.attributes.position, o = []; for (let i = 0; i < p.count; i++) { const a = p.getZ(i) * tw, x = p.getX(i), y = p.getY(i) + p.getZ(i) ** 2 * tw * 0.3; o.push(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), p.getZ(i)); } return o; };
  return [shape(scrap(0.7)), shape([...scrap(-1.1, 4, 3), ...box(0.05, 0.14, 1.4)]), shape([...box(0.05, 0.26, 2, 0.6), ...box(0.24, 0.04, 2, 0.6)]), shape([...box(0.55, 0.4, 0.7, 0.3), ...box(0.1, 0.1, 1.5, 0.8)])];
}
