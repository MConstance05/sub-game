// What is built on the islands (sim/homes.js says where): villages, lighthouses, radio masts, jetties with boats, walled fields, lanes and power lines.
// The buildings come from homekit.js. From far away a whole village is one mesh without small parts, close by every building is drawn by itself and in full.
// One material for all of it: a number that travels with each corner says what it is made of, and the surface is worked out from that (STUFF)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './water.js';
import { throughWater } from './seabed.js';
import { lampDark, createLamps } from './lamps.js';
import { dark, shine } from './nearlight.js';
import { kit } from './shipkit.js';
import { make, MADE, BUILDINGS } from './homekit.js';
import { ROAD, PADS, QUAY, halfOf, wayOf } from '../sim/isles.js';
import { quay } from './quay.js';
import { noise2 } from '../sim/noise.js';

const NEAR = 520, SEEN = 7000, DECK = 1.75; // metres: where the full models begin, how far off a village shows, how high a jetty lies over the sea
const STUFF = /* glsl */ `
  { float made = floor(vColor.a * 16.0 + 0.5), fine = smoothstep(170.0, 25.0, length(vViewPosition)), mid_ = smoothstep(520.0, 120.0, length(vViewPosition)); vec3 p = vHome, n = normalize(vHomeN), a = abs(n); vec2 q = a.y > 0.8 ? p.xz : a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y); vec2 w = q + uSeat.xz * 0.37;
    vec4 t1 = texture2D(uNoise, w / 7.3), t2 = texture2D(uNoise, w / 1.9); float grime = texture2D(uNoise, vec2(w.x / 3.1, w.y / 19.0)).r, low = smoothstep(1.1, 0.0, p.y + (t1.r - 0.5) * 0.9) * step(a.y, 0.6); vec3 c = diffuseColor.rgb; hRough = 0.9;
    if (made < 0.5) { c *= 0.90 + 0.18 * t2.g; hRough = 0.55; if (vColor.a * 16.0 > 0.12) { c = diffuseColor.rgb * (0.94 + 0.08 * t2.g); c = mix(c, vec3(0.30, 0.27, 0.22), low * 0.25); hRough = 0.20; } }
    else if (made < 1.5) { c *= 0.84 + 0.26 * t1.r + 0.10 * (t2.r - 0.5) * fine; c *= mix(vec3(1.0), vec3(0.78, 0.77, 0.70), smoothstep(0.48, 0.72, grime) * 0.55); c = mix(c, c * vec3(0.55, 0.58, 0.46), low * 0.65); hBump = (t2.r - 0.5) * 0.010; }
    else if (made < 2.5) { float row = floor(q.y / 0.31), x = q.x / 0.62 + fract(row * 0.37) * 3.0 + texture2D(uNoise, vec2(row * 0.137, 0.3)).r, k = fract(sin(dot(vec2(floor(x), row), vec2(12.99, 78.23))) * 43758.5); vec2 f = vec2(fract(x), fract(q.y / 0.31)); float j = smoothstep(0.0, 0.09, min(f.x, 1.0 - f.x) + (t2.r - 0.5) * 0.10) * smoothstep(0.0, 0.17, min(f.y, 1.0 - f.y) + (t2.g - 0.5) * 0.16);
      c *= mix(1.0, mix(0.50, 0.72 + 0.56 * k, j), mid_) * (0.84 + 0.32 * t2.r); c *= mix(vec3(1.0), mix(vec3(1.08, 0.98, 0.84), vec3(0.90, 0.97, 1.05), fract(k * 7.3)), mid_ * 0.8); c = mix(c, c * vec3(0.60, 0.66, 0.44), max(low * 0.6, smoothstep(0.58, 0.72, t1.g) * 0.5)); hBump = j * 0.035 + (t2.r - 0.5) * 0.02; }
    else if (made < 3.5) { float up = p.y / max(0.25, sqrt(max(1.0 - n.y * n.y, 0.01))), row = floor(up / 0.20), al = a.x > a.z ? p.z : p.x, x = al / 0.27 + mod(row, 2.0) * 0.5, k = fract(sin(dot(vec2(floor(x), row), vec2(12.99, 78.23))) * 43758.5), f = fract(up / 0.20), e = fract(x);
      c *= mix(1.0, (0.74 + 0.50 * k) * mix(0.50, 1.0, smoothstep(0.0, 0.14, f)) * mix(0.66, 1.0, smoothstep(0.0, 0.07, min(e, 1.0 - e))), mid_) * (0.85 + 0.3 * t1.r); c = mix(c, vec3(0.19, 0.20, 0.085), smoothstep(0.58, 0.78, t1.g * 0.7 + t2.g * 0.3) * 0.55); hRough = 0.84; hBump = -f * 0.022; }
    else if (made < 4.5) { float x = (a.x > a.z ? p.z : p.x) / 0.15, k = fract(sin(floor(x) * 12.99) * 43758.5), e = fract(x); c *= mix(1.0, (0.80 + 0.36 * k) * mix(0.45, 1.0, smoothstep(0.0, 0.10, min(e, 1.0 - e))), fine) * (0.86 + 0.28 * texture2D(uNoise, vec2(q.x * 1.3, q.y / 5.0)).g); hRough = 0.75; hBump = smoothstep(0.0, 0.1, min(e, 1.0 - e)) * 0.01; }
    else if (made < 5.5) { float x = (a.x > a.z ? p.z : p.x) / 0.19, s = sin(x * 6.2832) * smoothstep(0.42, 0.12, fwidth(x)); c *= mix(1.0, 0.80 + 0.22 * s, fine) * (0.84 + 0.3 * t1.r); c = mix(c, vec3(0.21, 0.095, 0.045) * (0.7 + 0.6 * t2.r), smoothstep(0.52, 0.70, t1.g * 0.55 + grime * 0.45) * 0.75); hRough = 0.6; hBump = s * 0.020 * fine; }
    else if (made < 6.5) { c *= 0.82 + 0.22 * t1.r + 0.14 * t2.g; c = mix(c, c * vec3(0.62, 0.64, 0.52), smoothstep(0.5, 0.7, grime) * 0.5); hBump = (t2.g - 0.5) * 0.012; }
    else if (made < 7.5) { c *= 0.7 + 0.5 * t1.r; hRough = 0.10; float r = fract(vPane + fract((uSeat.x + uSeat.z) * 0.137)); hGlow = vec3(1.0, 0.62, 0.27) * step(0.52, r) * (0.35 + 0.75 * fract(r * 7.0)) * (0.75 + 0.4 * t2.r); }
    else if (made < 8.5) { c *= 0.84 + 0.26 * t2.r; c = mix(c, vec3(0.20, 0.10, 0.055), smoothstep(0.58, 0.76, t2.g * 0.6 + grime * 0.4) * 0.5); hRough = 0.5; }
    else if (made < 9.5) { float x = p.z / 0.24, k = fract(sin(floor(x) * 12.99) * 43758.5), e = fract(x); c *= mix(1.0, (0.78 + 0.4 * k) * mix(0.35, 1.0, smoothstep(0.0, 0.09, min(e, 1.0 - e))), fine) * (0.86 + 0.3 * t2.g); }
    else if (made < 10.5) hGlow = c * 5.0;
    else if (made > 15.5) { float row = floor(p.y / 0.125), f = fract(p.y / 0.125), al = a.x > a.z ? p.z : p.x, k = fract(sin(row * 12.99 + floor(al / 3.6 + fract(row * 0.37) * 3.0) * 4.1) * 43758.5), e = fract(al / 3.6 + fract(row * 0.37) * 3.0) * 3.6; // boards lying one over the next
      c *= mix(1.0, (0.93 + 0.10 * k) * mix(0.52, 1.0, smoothstep(0.0, 0.14, f)) * mix(0.80, 1.0, smoothstep(0.0, 0.012, min(e, 3.6 - e))), mix(0.25, 1.0, fine) * smoothstep(1.1, 0.35, fwidth(p.y / 0.125))) * (0.90 + 0.16 * t1.r); c *= mix(vec3(1.0), vec3(0.80, 0.80, 0.76), smoothstep(0.52, 0.76, grime) * 0.4); c = mix(c, c * vec3(0.62, 0.66, 0.54), low * 0.5); hRough = 0.72; hBump = (1.0 - f) * 0.020; }
    else if (made > 14.5) { // a room behind the glass: where the line of sight goes on to meets its back wall, a side, the floor or the ceiling
      vec3 dir = normalize(p - vEye); bool sideways = a.x > a.z; vec2 along = sideways ? vec2(p.z, dir.z) : vec2(p.x, dir.x); float into = abs(sideways ? dir.x : dir.z) + 0.02, W = 3.7, H = 3.05, cell = floor(along.x / W), storey = floor((p.y + 0.02) / H), fu = along.x - cell * W, fy = p.y + 0.02 - storey * H; float k = fract(sin(dot(vec3(cell, storey, floor(dot(n, vec3(3.1, 0.0, 7.7)) * 4.0 + 0.5) * 0.25 + floor(uSeat.x + uSeat.z * 1.3) * 0.013), vec3(12.99, 78.23, 37.7))) * 43758.5);
      float tu = (along.y > 0.0 ? W - fu : -fu) / (abs(along.y) < 1e-4 ? 1e-4 : along.y), ty = (dir.y > 0.0 ? H - fy : -fy) / (abs(dir.y) < 1e-4 ? 1e-4 : dir.y), tb = (2.6 + 1.6 * k) / into, tt = min(tb, min(tu, ty)); float hu = fu + along.y * tt, hy = fy + dir.y * tt, far_ = into * tt;
      vec3 paper = mix(vec3(0.62, 0.55, 0.43), mix(vec3(0.50, 0.56, 0.56), vec3(0.66, 0.60, 0.52), step(0.5, k)), fract(k * 5.3)), r; if (tt == tb) { r = paper; float shelf = step(fract(k * 3.7) * 1.9 + 0.25, hu) * step(hu, fract(k * 3.7) * 1.9 + 1.55), tall = mix(0.85, 2.0, step(0.55, fract(k * 9.1))); r = mix(r, mix(vec3(0.20, 0.13, 0.08), vec3(0.34, 0.25, 0.16), fract(floor(hy / 0.36) * 0.37 + k)), shelf * step(hy, tall)); vec2 art = abs(vec2(hu - 2.9, hy - 1.65)) - vec2(0.33, 0.26); r = mix(r, mix(vec3(0.12, 0.2, 0.26), vec3(0.5, 0.3, 0.16), fract(k * 17.0)), step(max(art.x, art.y), 0.0)); } else if (tt == ty) r = dir.y > 0.0 ? vec3(0.66, 0.64, 0.58) : mix(vec3(0.25, 0.16, 0.10), vec3(0.36, 0.24, 0.15), step(0.5, fract(hu / 0.22))); else r = paper * 0.82;
      float lit = step(0.42, fract(k * 7.9 + uSeat.x * 0.01)), fall = 1.0 / (1.0 + 0.16 * far_ * far_); vec3 near_ = c * (0.7 + 0.5 * t1.r); c = mix(near_, r * (0.10 + 0.34 * fall), 0.85 * fine); hRough = 0.08; hGlow = (fine > 0.01 ? mix(vec3(0.62), r, fine) : vec3(0.62)) * mix(vec3(1.0, 0.66, 0.34), vec3(1.0, 0.84, 0.62), fract(k * 3.3)) * lit * (0.75 + 0.6 * fall); }
    else if (made > 13.5) { float up = a.y > 0.15 ? p.y / max(0.25, sqrt(max(1.0 - n.y * n.y, 0.01))) : p.y, row = floor(up / 0.14), x = (a.x > a.z ? p.z : p.x) / 0.155 + fract(row * 0.37) * 3.0, k = fract(sin(dot(vec2(floor(x), row), vec2(12.99, 78.23))) * 43758.5), f = fract(up / 0.14), e = fract(x);
      c *= mix(1.0, (0.84 + 0.26 * k) * mix(0.60, 1.0, smoothstep(0.0, 0.16, f)) * mix(0.72, 1.0, smoothstep(0.0, 0.08, min(e, 1.0 - e))), mid_) * (0.84 + 0.3 * t1.r); c = mix(c, c * vec3(0.72, 0.74, 0.76), smoothstep(0.5, 0.7, grime) * 0.5); hRough = 0.9; hBump = -f * 0.014; }
    else if (made > 12.5) { float up = p.y / max(0.25, sqrt(max(1.0 - n.y * n.y, 0.01))), row = floor(up / 0.33), x = (a.x > a.z ? p.z : p.x) / 0.21, k = fract(sin(dot(vec2(floor(x), row), vec2(12.99, 78.23))) * 43758.5), f = fract(up / 0.33), s = sin(x * 6.2832); // round tiles, one row laid over the next
      c *= mix(1.0, (0.70 + 0.55 * k) * mix(0.42, 1.08, s * 0.5 + 0.5) * mix(0.55, 1.0, smoothstep(0.0, 0.13, f)), mid_ * smoothstep(0.5, 0.15, fwidth(x))) * (0.82 + 0.34 * t1.r); c = mix(c, c * vec3(1.15, 1.02, 0.82), step(0.72, k) * mid_ * 0.7); c = mix(c, vec3(0.20, 0.19, 0.13), smoothstep(0.60, 0.80, t1.g * 0.7 + t2.g * 0.3) * 0.4); hRough = 0.86; hBump = s * 0.030 - f * 0.018; }
    else { float g = texture2D(uNoise, a.y > 0.6 ? p.xz * vec2(0.35, 2.3) : q * vec2(2.3, 0.35)).g; c *= 0.72 + 0.5 * g; if (vSeaPos.y < 1.3) c = mix(c, vec3(0.05, 0.058, 0.03), smoothstep(1.2, 0.2, vSeaPos.y + (t2.r - 0.5) * 0.8) * 0.85); hRough = 0.85; }
    if (made > 1.5 || made < 0.5) c *= 1.0 - 0.18 * low; diffuseColor.rgb = c; }`;
let steel; // one material, also for everything that comes later
function material() {
  if (steel) return steel; const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.9 })), was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uLampsOn = lampDark; s.uniforms.uNoise = shared.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPane; varying float vPane; varying vec3 vHome, vHomeN; flat varying vec3 uSeat, vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane; vEye = transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz); vHome = position; vHomeN = normal; uSeat = modelMatrix[3].xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPane; varying vec3 vHome, vHomeN; flat varying vec3 uSeat, vEye; uniform float uLampsOn; ${/uniform[^;]*uNoise/.test(s.fragmentShader) ? '' : 'uniform sampler2D uNoise;'} float hRough = 0.9, hBump = 0.0; vec3 hGlow = vec3(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${STUFF}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;')
      .replace('#include <normal_fragment_maps>', '{ float k = smoothstep(70.0, 12.0, length(vViewPosition)); if (k > 0.0) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2); normal = normalize(abs(det) * normal - g * k); } }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hGlow * uLampsOn;');
  }; mat.customProgramCacheKey = () => 'homes'; return (steel = mat);
}
// As small as it goes: the colour and what it is made of in 8 bytes, the way it looks in 4. Windows get a number of their own, for which of them are lit
// Corners that are the same within one face are kept once
function lean(g) {
  const A = Object.values(g.attributes).map((a) => [a.array, a.itemSize]), n = g.attributes.position.count, keep = [], idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
  for (let i = 0; i < n; i++) { let is = -1; for (let j = Math.max(0, keep.length - 4); j < keep.length && is < 0; j++) { const o = keep[j]; if (A.every(([a, w]) => { for (let e = 0; e < w; e++) if (a[o * w + e] !== a[i * w + e]) return false; return true; })) is = j; } if (is < 0) { is = keep.length; keep.push(i); } idx[i] = is; }
  const out = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) { const w = a.itemSize, b = new a.array.constructor(keep.length * w); keep.forEach((o, i) => { for (let e = 0; e < w; e++) b[i * w + e] = a.array[o * w + e]; }); out.setAttribute(name, new THREE.BufferAttribute(b, w, a.normalized)); }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
const halfs = (g) => { const n = g.attributes.position.count, C = g.attributes.color.array, L = g.attributes.aPane.array, c = new Uint16Array(n * 4), pane = new Uint8Array(n); for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) c[i * 4 + e] = Math.round(Math.min(1, C[i * 3 + e]) * 65535); c[i * 4 + 3] = (L[i] / 16) * 65535; pane[i] = Math.floor((Math.floor(i / 6) * 0.618034 % 1) * 255); } g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aPane', new THREE.BufferAttribute(pane, 1, true)); g.computeBoundingSphere(); return g; };
const shapes = new Map(), shape = (name, fine) => { const k = name + fine; if (!shapes.has(k)) shapes.set(k, halfs(make(name, fine))); return shapes.get(k); };
const rad = (deg) => (-deg * Math.PI) / 180, heading = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
const hash = (v) => { const s = Math.sin(v * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// Everything of one place: [name, x, y, z, turn about y], and what follows the ground (walls of fields, poles and wires) as a mesh of its own
function plan(home, H, style) {
  const list = [], k = kit(), boats = [], lamps = [];
  const wallAlong = (ax, az, bx, bz, seed) => { // stones laid up without mortar, a metre high, falling down here and there
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 1.6)), ux = (bx - ax) / l, uz = (bz - az) / l, high = (i) => 0.85 + 0.35 * noise2((ax + i) / 3.1, seed, 5) - (noise2((ax + i * 1.6) / 9, (bz + seed) / 9, 9) > 0.52 ? 0.55 : 0); k.light = MADE.rubble;
    for (let i = 0; i < n; i++) { const P = (t, s, y, h) => [ax + (bx - ax) * t + uz * s, y + h, az + (bz - az) * t - ux * s], t0 = i / n, t1 = (i + 1) / n, p = P(t0, 0, 0, 0), q = P(t1, 0, 0, 0), y0 = H(p[0], p[2]), y1 = H(q[0], q[2]), h0 = high(i), h1 = high(i + 1), c = (style === 'south' ? [0xb5aa92, 0xc2b79f, 0xa89c84] : [0x8f887a, 0x9c9484, 0x857e70])[Math.floor(hash(seed + i) * 3)], A = [0.34, -0.5], B = [0.22, 1]; for (const s of [-1, 1]) { const a = P(t0, s * A[0], y0, A[1]), b = P(t1, s * A[0], y1, A[1]), d = P(t1, s * B[0], y1, h1), e = P(t0, s * B[0], y0, h0); if (s > 0) k.quad(c, b, a, e, d); else k.quad(c, a, b, d, e); } const a = P(t0, -B[0], y0, h0), b = P(t1, -B[0], y1, h1), d = P(t1, B[0], y1, h1), e = P(t0, B[0], y0, h0); k.quad(c, a, b, d, e); if (i === 0) k.quad(c, P(0, -A[0], y0, A[1]), P(0, -B[0], y0, h0), P(0, B[0], y0, h0), P(0, A[0], y0, A[1])); if (i === n - 1) k.quad(c, P(1, A[0], y1, A[1]), P(1, B[0], y1, h1), P(1, -B[0], y1, h1), P(1, -A[0], y1, A[1])); }
  };
  const fence = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.7)), at = (i, h) => { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; return [x, H(x, z) + h, z]; }; k.light = MADE.timber; for (let i = 0; i <= n; i++) { k.bar(0x8d877b, at(i, -0.4), at(i, 1.25), 0.07, 5, true); if (i < n) for (const h of [0.35, 0.72, 1.08]) k.bar(0x989286, at(i, h), at(i + 1, h), 0.045, 4); } };
  for (const [kind, x, z, deg, v = 0, w] of home.parts) {
    const [fx, fz] = heading(deg), y = H(x, z), turn = rad(deg);
    if (kind === 'quay') { quay(k, { x, z, fx, fz, long: v, deep: w }, { H, list, boats, lamps, turn, near: (px, pz) => roadsNear(px, pz, 2.2) }); continue; }
    if (kind === 'jetty') {
      const from = (() => { for (let d = 0; d < v - 12; d += 1) if (H(x + fx * d, z + fz * d) < DECK - 0.25) return Math.max(0, d - 2); return 0; })(), n = Math.max(1, Math.floor((v - from - 2) / 4)); for (let i = 0; i < n; i++) { const d = from + 2 + i * 4; list.push(['pier', x + fx * d, DECK, z + fz * d, turn]); } const e = from + n * 4 + 2; list.push(['pierEnd', x + fx * e, DECK, z + fz * e, turn]); lamps.push([x + fx * e, DECK + 3.1, z + fz * e, 1]);
      // Boats on both sides where there is water for them
      const at = (d, s, name, t) => { const bx = x + fx * d - fz * s, bz = z + fz * d + fx * s, deep = H(bx, bz); if (deep < (name === 'cutter' ? -1.6 : -0.8)) boats.push([style === 'west' && name === 'cutter' ? `a_boat${hash(x + d) > 0.5 ? 1 : 0}` : style === 'south' ? (name === 'cutter' ? 's_boat1' : 's_boat0') : name, bx, 0, bz, turn + t]); }; at(e - 3, 4.35, 'cutter', 0.03); if (v > 40) at(e - 1, -4.4, 'cutter', Math.PI - 0.02); for (let i = 0; i < 3; i++) at(e - 9 - i * 5.5, i % 2 ? 2.5 : -2.5, 'dinghy', (hash(x + i) - 0.5) * 0.5 + (i === 1 ? Math.PI : 0));
      for (let i = 0; i < 2; i++) { const s = (i ? 6 : -7), bx = x + fx * 2 - fz * s, bz = z + fz * 2 + fx * s, by = H(bx, bz); if (by > 0.7 && by < 4) list.push([style === 'south' ? 's_boat0' : 'dinghy', bx, by + 0.14, bz, turn + 0.5 - i * 1.4]); } // and some pulled up on the beach
      continue;
    }
    if (kind === 'field') { const sx = -fz, sz = fx, c = (a, b) => [x + sx * a + fx * b, z + sz * a + fz * b], P = [c(-v / 2, -w / 2), c(v / 2, -w / 2), c(v / 2, w / 2), c(-v / 2, w / 2)]; if (style === 'west') { for (let i = 0; i < 4; i++) fence(...P[i], ...P[(i + 1) % 4]); continue; } for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; if (i === 2) { const m = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], g = 1.7 / Math.hypot(b[0] - a[0], b[1] - a[1]); wallAlong(...a, ...m(0.5 - g), x); wallAlong(...m(0.5 + g), ...b, z); k.light = MADE.timber; const [p, q] = [m(0.5 - g), m(0.5 + g)]; for (const h of [0.35, 0.65, 0.95, 1.2]) k.bar(0x8a8375, [p[0], H(...p) + h, p[1]], [q[0], H(...q) + h, q[1]], 0.035, 4); } else wallAlong(...a, ...b, x + i * 31); } continue; }
    if (/^car/.test(kind)) { const paved_ = home.parts.some((p) => p[0] === 'quay' && Math.abs((x - p[1]) * -Math.cos((p[3] * Math.PI) / 180) - (z - p[2]) * Math.sin((p[3] * Math.PI) / 180)) < p[4] / 2 && Math.hypot(x - p[1], z - p[2]) < p[4]), a = H(x + fx * 1.4, z + fz * 1.4), b = H(x - fx * 1.4, z - fz * 1.4); list.push([kind, x, paved_ ? QUAY + 0.01 : (a + b) / 2 + 0.105, z, turn, paved_ ? 0 : Math.atan2(a - b, 2.8)]); continue; }
    const name = kind === 'house' ? `house${v % 5}` : kind, sink = kind === 'boathouse' ? 0.02 : 0.06; list.push([name, x, y + sink, z, turn]); if (kind !== 'mast' && kind !== 'light' && kind !== 'shed' && !/^car/.test(kind)) lamps.push([x + fx * 5, y + 2.2, z + fz * 5, 0]); if (kind === 'light') home.lantern = [x, y + 17.7, z]; if (kind === 'mast') home.beacon = [x, y + 42.3, z];
  }
  // What belongs to the people who live there: a walled garden behind the house, washing on the line, logs, rain barrels, creels and nets by the boats, and walls that hold the ground where it falls away
  const roadsNear = (x, z, r) => home.roads.some((q) => { for (let i = 0; i + 3 < q.length; i += 2) for (let t = 0; t <= 4; t++) if (Math.hypot(q[i] + ((q[i + 2] - q[i]) * t) / 4 - x, q[i + 1] + ((q[i + 3] - q[i + 1]) * t) / 4 - z) < r + halfOf(home, home.roads.indexOf(q))) return true; return false; }); home.beds = [];
  for (const p of home.parts) {
    const [kind, x, z, deg, v = 0] = p, [fx, fz] = heading(deg), P = (a, b) => [x - fz * a + fx * b, z + fx * a + fz * b], R0 = (i) => hash(x * 1.7 + z + i), free = (a, b, r) => { const [px, pz] = P(a, b); return !roadsNear(px, pz, r) && home.parts.every((o) => o === p || o[0] === 'jetty' || Math.hypot(o[1] - px, o[2] - pz) > r + (PADS[o[0]]?.[0] ?? 12)); };
    const post = (hex, a, b, h, r = 0.05) => { const [px, pz] = P(a, b), y = H(px, pz); k.light = MADE.timber; k.bar(hex, [px, y - 0.4, pz], [px, y + h, pz], r, 5, true); return [px, y + h, pz]; };
    if (kind === 'house' || kind === 'long') {
      const wide = kind === 'long' ? 9 : 6.5, back = kind === 'long' ? -6.2 : -5.2, deep = back - 7 - R0(1) * 4, corner = [P(-wide, back), P(-wide, deep), P(wide, deep), P(wide, back)], hs = corner.map((c) => H(...c));
      if (Math.max(...hs) - Math.min(...hs) < 5.5 && Math.min(...hs) > 2.2 && free(-wide * 0.6, deep + 2, 3) && free(wide * 0.6, deep + 2, 3)) {
        for (let i = 0; i < 3; i++) wallAlong(...corner[i], ...corner[i + 1], x + i * 17); home.beds.push([...P(wide * 0.38, (back + deep) / 2 - 0.3), deg, wide * 0.9, -(deep - back) - 2.2]);
        // The washing
        const A = post(0x6f6250, -wide + 1.3, back - 2, 2.1), B = post(0x6f6250, -wide + 1.3, deep + 1.4, 2.1); k.light = MADE.tarred; k.bar(0xcfcabd, A, B, 0.012, 3); const l = Math.hypot(B[0] - A[0], B[2] - A[2]); k.light = MADE.paint;
        for (let t = 0.14 + R0(3) * 0.1, i = 0; t < 0.84; i++) { const w = (0.5 + R0(i + 9) * 0.8) / l, h = 0.5 + R0(i + 21) * 0.7, c = [0xe8e6df, 0xd9dfe6, 0x7f94ab, 0xa85347, 0xe3d9bd][Math.floor(R0(i + 33) * 5)], q = (u, d) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - d, A[2] + (B[2] - A[2]) * u], a = q(t, 0.02), b = q(t + w, 0.02), e = q(t + w, h), g = q(t, h * 0.97); k.quad(c, a, b, e, g); k.quad(c, g, e, b, a); t += w + 0.05 + R0(i + 41) * 0.06; }
      }
      // Logs against the gable, a barrel under the gutter and a bench by the door
      const side = R0(5) > 0.5 ? 1 : -1, gable = (kind === 'long' ? 8 : 5.3) * side; k.light = MADE.timber; for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const [ax, az] = P(gable + side * 0.1, -1.6 + i * 0.27 + (r % 2) * 0.13), [bx, bz] = P(gable + side * 0.75, -1.6 + i * 0.27 + (r % 2) * 0.13), y = H(x, z) + 0.2 + r * 0.24; k.bar([0x8b7352, 0x75603f, 0x9a8361][(i + r) % 3], [ax, y, az], [bx, y, bz], 0.125, 6, true); }
      { const [bx, bz] = P(-gable * 0.92, 3.7), y = H(bx, bz); k.light = MADE.boards; k.turned(0x4f5b52, [bx, y, bz], [[0.27, 0], [0.33, 0.4], [0.27, 0.85], [0.25, 0.85], [0.25, 0.8], [0, 0.8]], 10); }
    }
    if (kind === 'boathouse' || kind === 'shed') for (let i = 0; i < 9; i++) { // creels stacked beside it, and buoys
      const [cx, cz] = P((kind === 'shed' ? 3.6 : 5.2) + (i % 3) * 0.05, -2.4 + Math.floor(i / 3) * 1.05), y = H(cx, cz) + (i % 3) * 0.42; k.light = MADE.timber; k.block([0x33403c, 0x3f4a35, 0x4a4238][i % 3], [cx, y + 0.2, cz], [-fz * 0.33, 0, fx * 0.33], [0, 0.19, 0], [fx * 0.45, 0, fz * 0.45]); if (i > 5) { k.light = MADE.paint; k.turned([0xd8641e, 0xdedac8, 0xc9b52a][i % 3], [cx - fz * 1.3, H(cx - fz * 1.3, cz + fx * 1.3) + 0.02, cz + fx * 1.3 + (i - 7) * 0.5], [[0, 0], [0.16, 0.06], [0.21, 0.2], [0.16, 0.34], [0.05, 0.42], [0, 0.42]], 9); }
    }
    // Where the level ground under a building ends above a fall, a wall holds it
    if (PADS[kind] && kind !== 'mast' && kind !== 'boathouse') { const r = PADS[kind][0] + 2.3; let from = null, last = null; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 6.2832, at = [x + Math.cos(a) * r, z + Math.sin(a) * r], out = [x + Math.cos(a) * (r + 4), z + Math.sin(a) * (r + 4)], hold = H(x, z) - H(...out) > 1.5 && !roadsNear(...at, 0.5); if (hold && last) wallAlong(...last, ...at, x + i); last = hold ? at : null; from ??= last; } }
  }
  // Poles along the lanes, with two wires, and one wire to each house near by
  k.light = MADE.timber; let poles = []; const along = home.k === 'village' && style !== 'south' ? home.roads[0] : [], beside = along.length ? Math.max(3, halfOf(home, 0) + 0.7) : 3; let left = 8, was = null;
  for (let i = 0; i + 3 < along.length; i += 2) { const [ax, az, bx, bz] = along.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (; left < l; left += 31) { const x = ax + ux * left - uz * beside, z = az + uz * left + ux * beside; if (home.parts.some((p) => p[0] !== 'jetty' && p[0] !== 'field' && Math.hypot(p[1] - x, p[2] - z) < 6.5)) continue; poles.push([x, H(x, z), z, -uz, ux]); } left -= l; }
  const wire = (a, b, sag) => { let p = a; k.light = MADE.tarred; for (let i = 1; i <= 6; i++) { const t = i / 6, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; k.bar(0x191a1b, p, q, 0.018, 3); p = q; } };
  for (const [x, y, z, sx, sz] of poles) { k.light = MADE.timber; k.bar(0x5b4c3b, [x, y - 0.8, z], [x, y + 7.4, z], 0.115, 7, true); if (style === 'west') { k.light = MADE.metal; const e = [x + sx * 1.9, y + 6.15, z + sz * 1.9]; k.bar(0x8e9496, [x, y + 5.5, z], e, 0.03, 5); k.turned(0x9ba1a3, [e[0], e[1] - 0.08, e[2]], [[0.21, 0], [0.17, 0.12], [0.05, 0.2], [0, 0.2]], 8); k.light = MADE.lamp; k.turned(0xffe2b0, [e[0], e[1] - 0.14, e[2]], [[0, 0], [0.12, 0.03], [0.15, 0.06]], 8); lamps.push([e[0], e[1] - 0.15, e[2], 1]); } /* a lamp on an arm */ k.bar(0x5b4c3b, [x - sx * 0.75, y + 7, z - sz * 0.75], [x + sx * 0.75, y + 7, z + sz * 0.75], 0.06, 4, true); k.light = MADE.paint; for (const s of [-0.65, 0.65]) k.turned(0xcfd6d2, [x + sx * s, y + 7.05, z + sz * s], [[0.05, 0], [0.06, 0.1], [0.03, 0.17], [0, 0.18]], 6); if (was) for (const s of [-0.65, 0.65]) wire([was[0] + was[3] * s, was[1] + 7.2, was[2] + was[4] * s], [x + sx * s, y + 7.2, z + sz * s], 0.7); was = [x, y, z, sx, sz]; }
  for (const [kind, x, z] of home.parts) if ((['house', 'long', 'boathouse', 'chapel'].includes(kind) || /^a_(cape|farm|store|diner)/.test(kind)) && poles.length) { const p = poles.reduce((a, b) => (Math.hypot(b[0] - x, b[2] - z) < Math.hypot(a[0] - x, a[2] - z) ? b : a)), l = Math.hypot(p[0] - x, p[2] - z); if (l < 30) wire([p[0], p[1] + 6.7, p[2]], [x + ((p[0] - x) / l) * 2.6, H(x, z) + (kind === 'long' ? 7.4 : 4.3), z + ((p[2] - z) / l) * 2.6], 0.35); }
  const own = k.done(true); return { list, boats, lamps, own: own.attributes.position.count ? halfs(own) : null };
}

// Lanes and fields lie on the ground as thin sheets with ragged borders. One material for both: aWay says how far across, how far along, and which of them
let gravel; function lanes() {
  if (gravel) return gravel; const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })), was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uNoise = shared.uNoise; s.uniforms.uGrit = shared.uGrit; s.uniforms.uLand = shared.uLand; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWay; varying vec3 vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWay; uniform sampler2D uGrit; ${/uniform[^;]*uLand/.test(s.fragmentShader) ? '' : 'uniform float uLand;'} ${/uniform[^;]*uNoise/.test(s.fragmentShader) ? '' : 'uniform sampler2D uNoise;'}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec2 w = vSeaPos.xz; vec4 g1 = texture2D(uGrit, w / 2.3), g2 = texture2D(uGrit, w.yx / 7.9); float n1 = texture2D(uNoise, w / 11.0).r, n2 = texture2D(uNoise, w / 3.7).g, e = abs(vWay.x), rag = (n1 - 0.5) * 0.7 + (n2 - 0.5) * 0.6 + (g1.r - 0.5) * 0.5;
        vec3 green = mix(vec3(0.115, 0.145, 0.050), vec3(0.235, 0.215, 0.105), n1 * 0.7 + g2.r * 0.3) * (0.75 + 0.5 * g1.r);
        if (vWay.z > 2.5) { float m = vWay.x, far_ = smoothstep(140.0, 30.0, length(vViewPosition)); vec3 tar = mix(vec3(0.085, 0.087, 0.090), vec3(0.150, 0.150, 0.148), g1.r * 0.6 + n1 * 0.4) * (0.88 + 0.22 * g2.r);
          if (vWay.z < 3.5) { // stone setts, worn smooth, with a gutter down the middle
            float row = floor(vWay.y / 0.27), col = vWay.x / 0.40 + fract(row * 0.37) * 3.0, kk = fract(sin(dot(vec2(floor(col), row), vec2(12.99, 78.23))) * 43758.5); vec2 j = min(fract(vec2(col, vWay.y / 0.27)), 1.0 - fract(vec2(col, vWay.y / 0.27))); float gap = smoothstep(0.0, 0.10, min(j.x, j.y) + (g1.r - 0.5) * 0.08);
            if (e + rag * 0.35 > 1.62) discard; vec3 sett = mix(vec3(0.42, 0.385, 0.32), vec3(0.66, 0.615, 0.53), kk) * (0.86 + 0.28 * g1.r); sett = mix(sett, vec3(0.50, 0.465, 0.395), 1.0 - far_); diffuseColor.rgb = sett * mix(0.9, mix(0.64, 1.0, gap), smoothstep(45.0, 8.0, length(vViewPosition))) * mix(0.80, 1.0, smoothstep(0.0, 0.22, e)); }
          else if (vWay.z > 5.5) { float slab = fract(vWay.y / 1.5); diffuseColor.rgb = mix(vec3(0.29, 0.285, 0.27), vec3(0.41, 0.40, 0.375), n1 * 0.6 + g1.r * 0.4) * mix(1.0, mix(0.5, 1.0, smoothstep(0.0, 0.022, min(slab, 1.0 - slab))), far_) * (0.90 + 0.18 * g2.r); } // pavement, its slabs poured one after the other
          else { float half_ = 2.85, lone = step(0.0, vWay.y), stall = lone * step(4.5, vWay.z) * step(3.05, e) * smoothstep(0.065, 0.05, abs(mod(vWay.y, 6.2) - 3.1)), yellow = lone * smoothstep(0.065, 0.05, abs(e - 0.11)), white = lone * step(vWay.z, 4.5) * smoothstep(0.065, 0.05, abs(e - 2.55)) + stall, worn = 0.35 + 0.65 * smoothstep(0.25, 0.50, g1.r * 0.6 + n2 * 0.5), crack = smoothstep(0.030, 0.012, abs(n1 - 0.5 + (g2.r - 0.5) * 0.05)) * 0.16 * far_; if (vWay.z < 4.5 && e + rag * 0.18 > half_) discard;
            tar *= 1.0 - crack; tar *= 1.0 - 0.14 * smoothstep(0.35, 0.1, abs(abs(e - 1.65) - 0.72)); tar = mix(tar, tar * 1.35 + 0.02, smoothstep(0.55, 0.62, texture2D(uNoise, w / 47.0).r) * 0.35); diffuseColor.rgb = mix(mix(tar, vec3(0.62, 0.43, 0.09), yellow * worn * 0.9), vec3(0.66, 0.66, 0.63), white * worn * 0.85); } }
        else if (vWay.z < 0.5) { float edge = smoothstep(1.0, 0.72, e + rag * 0.55 + 0.9 * smoothstep(5.0, 0.0, vWay.y)); if (edge < 0.5 || vSeaPos.y < 0.55) discard; vec3 stone = mix(vec3(0.150, 0.128, 0.095), vec3(0.380, 0.335, 0.255), g1.r * 0.75 + n2 * 0.25) * (0.85 + 0.3 * g2.r); float rut = smoothstep(0.20, 0.06, abs(e - 0.44)); stone *= 1.0 - 0.20 * rut * (0.6 + n1 * 0.6); if (uLand > 0.5 && uLand < 1.5) { stone *= vec3(1.55, 1.48, 1.38); green = mix(green, vec3(0.34, 0.29, 0.165), 0.75); } // pale dust of limestone, dry grass
          diffuseColor.rgb = mix(stone, green, max(smoothstep(0.32, 0.10, e + rag * 0.35) * smoothstep(0.30, 0.52, n1) * 0.9, smoothstep(0.58, 0.86, e + rag * 0.6) * 0.95)); }
        else { float f = vWay.z > 1.5 ? 1.0 : 0.0, rows = 0.5 + 0.5 * sin(vWay.x * 6.2832 / 1.1) * smoothstep(0.42, 0.12, fwidth(vWay.x / 1.1)); if (vWay.y + rag * 0.5 < 0.35) discard; vec3 grass = mix(vec3(0.125, 0.175, 0.050), vec3(0.205, 0.235, 0.085), n1 * 0.6 + g1.r * 0.4), earth = mix(vec3(0.145, 0.105, 0.070), vec3(0.265, 0.205, 0.140), g1.r), crop = mix(earth * mix(0.6, 1.0, rows), vec3(0.14, 0.20, 0.055), smoothstep(0.45, 0.75, rows + (n2 - 0.5) * 0.5) * 0.85); diffuseColor.rgb = mix(grass, crop, f) * (0.86 + 0.28 * g2.r); } }`);
  }; mat.customProgramCacheKey = () => 'lanes'; return (gravel = mat);
}
// A paved road, drawn across its line: [metres from the middle, height, surface]. Where another one of the same place crosses it, its pavement and its lines stop
const ACROSS = { 1: [[-1.75, 0.05, 3], [-0.6, 0.065, 3], [0.6, 0.065, 3], [1.75, 0.05, 3]], 2: [[-7.15, -0.25, 6], [-7.05, 0.13, 6], [-5.35, 0.15, 6], [-5.2, 0.14, 6], [-5.2, 0.0, 5], [-2.6, 0.03, 5], [0, 0.05, 5], [2.6, 0.03, 5], [5.2, 0.0, 5], [5.2, 0.14, 6], [5.35, 0.15, 6], [7.05, 0.13, 6], [7.15, -0.25, 6]], 3: [[-2.95, -0.02, 4], [-1.4, 0.02, 4], [0, 0.04, 4], [1.4, 0.02, 4], [2.95, -0.02, 4]] };
function paved(h, num, line, kind, put, idx, count) {
  const list = ACROSS[kind], first = count(), n = list.length, meets = (x, z, r) => h.roads.some((l, k) => { if (k === num || !wayOf(h, k)) return false; for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], t = Math.min(1, Math.max(0, ((x - l[i]) * dx + (z - l[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(l[i] + dx * t - x, l[i + 1] + dz * t - z) < r + Math.min(5.2, halfOf(h, k))) return true; } return false; });
  let gone = 0; line.forEach(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l; if (i) gone += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]); const cross = kind > 1 && meets(x, z, 1.2), side = { [-1]: kind === 2 && meets(x - sx * 6.2, z - sz * 6.2, 0.9), 1: kind === 2 && meets(x + sx * 6.2, z + sz * 6.2, 0.9) };
    for (const [u, y, sort] of list) { const low = sort === 6 && side[Math.sign(u)]; put(x + sx * u, z + sz * u, u, kind > 1 && sort < 6 && cross ? -1 - gone : gone, sort, low ? 0.01 : y + (kind === 2 ? 0.02 : 0)); }
    if (i) for (let e = 0; e < n - 1; e++) { const q = first + (i - 1) * n + e; idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); } });
}
function laneMesh(homes, H) {
  const pos = [], nor = [], way = [], idx = [], N = (x, z) => { const a = H(x - 1.5, z) - H(x + 1.5, z), b = H(x, z - 1.5) - H(x, z + 1.5), l = Math.hypot(a, 3, b); return [(a / l) * 127, (3 / l) * 127, (b / l) * 127]; }, put = (x, z, u, v, kind, up = 0) => { pos.push(x, H(x, z) + 0.07 + up, z); nor.push(...N(x, z)); way.push(u, v, kind); };
  for (const h of homes) {
    for (const [num, r] of h.roads.entries()) { const way_ = wayOf(h, num); // a curve through the places, looked at every 1.6 m
      const P = []; for (let i = 0; i < r.length; i += 2) P.push([r[i], r[i + 1]]); const at = (i) => P[Math.min(P.length - 1, Math.max(0, i))], line = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6)); for (let j = i ? 1 : 0; j <= n; j++) { const t = j / n, q = (e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3); line.push([q(0), q(1)]); } }
      if (way_) { paved(h, num, line, way_, put, idx, () => pos.length / 3); continue; }
      const first = pos.length / 3, half = ROAD * 1.06; line.forEach(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l; for (const u of [-1, -0.5, 0, 0.5, 1]) put(x + sx * u * half, z + sz * u * half, u, Math.min(i, line.length - 1 - i) * 1.6, 0); /* how far its closer end is */ if (i) for (let e = 0; e < 4; e++) { const q = first + (i - 1) * 5 + e; idx.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } });
    }
    // Worn paths from each door to the lane
    for (const [kind, x, z, deg] of h.parts) {
      if (!['house', 'long', 'chapel', 'barn', 'light'].includes(kind)) continue; const [fx, fz] = heading(deg), a = [x + fx * 4.2, z + fz * 4.2]; let b = null, best = 30; for (const r of h.roads) for (let i = 0; i + 3 < r.length; i += 2) for (let t = 0; t <= 6; t++) { const q = [r[i] + ((r[i + 2] - r[i]) * t) / 6, r[i + 1] + ((r[i + 3] - r[i + 1]) * t) / 6], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < best) { best = l; b = q; } }
      if (!b || best < 2.5) continue; const n = Math.ceil(best / 1.2), first = pos.length / 3, sx = -(b[1] - a[1]) / best, sz = (b[0] - a[0]) / best; for (let i = 0; i <= n; i++) { const t = i / n, bow = Math.sin(t * 3.1416) * best * 0.07 * (hash(x) - 0.5) * 2; for (const u of [-1, 0, 1]) put(a[0] + (b[0] - a[0]) * t + sx * (u * 0.8 + bow), a[1] + (b[1] - a[1]) * t + sz * (u * 0.8 + bow), u, Math.min(i * 1.2 + 3, (n - i) * 1.2 + 1.2), 0); if (i) for (let e = 0; e < 2; e++) { const q = first + (i - 1) * 3 + e; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } }
    }
    for (const [kind, x, z, deg, w, d] of [...h.parts, ...(h.beds ?? []).map((b) => ['field', ...b])]) if (kind === 'field') { const [fx, fz] = heading(deg), nx = Math.ceil(w / 2.4), nz = Math.ceil(d / 2.4), first = pos.length / 3, sort = hash(x + z) > 0.45 ? 2 : 1; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = (i / nx - 0.5) * w, b = (j / nz - 0.5) * d; put(x - fz * a + fx * b, z + fx * a + fz * b, a, Math.min(1, Math.min(w / 2 - Math.abs(a), d / 2 - Math.abs(b)) / 2.4), sort); if (i < nx && j < nz) { const q = first + j * (nx + 1) + i; idx.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1); } } }
  }
  // Both sides of a triangle would be wrong half of the time: each is turned so that it looks up
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true)); g.setAttribute('aWay', new THREE.BufferAttribute(new Float32Array(way), 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

// The light of a lighthouse: two beams that turn, seen after dark only
function beams() {
  const g = new THREE.CylinderGeometry(0.5, 11, 430, 14, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 215); const b = g.clone().rotateY(Math.PI), all = mergeGeometries([g, b]);
  return new THREE.Mesh(all, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uOn: lampDark, uUnder: shared.uUnder },
    vertexShader: 'varying float vFar; varying vec3 vN, vE; void main() { vFar = abs(position.z) / 430.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uOn, uUnder; varying float vFar; varying vec3 vN, vE; void main() { float k = abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(vec3(1.0, 0.90, 0.68) * 0.20 * uOn * (1.0 - uUnder) * k * k * pow(1.0 - vFar, 1.7) / (1.0 + 5.0 * vFar), 1.0); }' }));
}

// One building by itself, for the model viewer (src/dev)
export const building = (name, fine = true) => new THREE.Mesh(shape(name, fine), material());
export const buildingNames = () => Object.keys(BUILDINGS);
// One of everything, for the warm-up: another map has buildings that the first one lacks
export const homesWarm = () => [...Object.keys(BUILDINGS).map((name) => new THREE.Mesh(shape(name, true), material())), beams()];

export function createHomes(terrain) {
  const group = new THREE.Group(), mat = material(), road = new THREE.Mesh(new THREE.BufferGeometry(), lanes()); let places = []; group.userData.apart = true; // not part of the ground (orbitalscan.js)
  road.receiveShadow = true;
  const seat = (o, [, x, y, z, turn, pitch = 0]) => { o.position.set(x, y, z); o.rotation.set(pitch, turn, 0, 'YXZ'); o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
  group.userData.fill = () => {
    for (const p of places) { p.far.geometry.dispose(); p.own?.geometry.dispose(); for (const l of p.glow) l.geometry.dispose(); } group.clear(); places = []; const H = terrain.heightAt; const made = terrain.homes.map((h) => ({ ...h })), plans = made.map((h) => plan(h, H, terrain.style)); road.geometry.dispose(); road.geometry = laneMesh(made, H); road.visible = made.length > 0; group.add(road);
    for (const [i, h] of made.entries()) {
      const { list, boats, lamps, own } = plans[i], at = new THREE.Group(), near = new THREE.Group(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), lean_ = new THREE.Euler(), q = new THREE.Quaternion();
      const merged = lean(mergeGeometries([...list, ...boats].map(([name, x, y, z, turn, pitch = 0]) => { const g = shape(name, false).clone(), P = g.attributes.aPane, add = ((x + z) * 0.137 % 1 + 1) % 1; for (let i = 0; i < P.count; i++) P.array[i] = Math.round(((P.array[i] / 255 + add) % 1) * 255); return g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(lean_.set(pitch, turn, 0, 'YXZ')), one)); })));
      merged.computeBoundingSphere(); const far = new THREE.Mesh(merged, mat), walls = own && new THREE.Mesh(own, mat), afloat = []; at.add(far, near); if (walls) at.add(walls); for (const p of list) { const o = seat(new THREE.Mesh(shape(p[0], true), mat), p); near.add(o); } for (const p of boats) { const o = new THREE.Mesh(shape(p[0], true), mat); o.position.set(p[1], 0, p[3]); o.rotation.y = p[4]; o.userData.at = hash(p[1]) * 9; near.add(o); afloat.push(o); }
      const glow = []; if (h.lantern) { const l = createLamps([[h.lantern, 0xfff0c8, 9]]); l.geometry.computeBoundingSphere(); glow.push(l); } if (h.beacon) glow.push(createLamps([[h.beacon, 0xff2010, 4, [2.4, 0.5, hash(h.x)]]])); if (lamps.length) glow.push(createLamps(lamps.map(([x, y, z, end]) => [[x, y, z], end ? 0xffd9a0 : 0xffc080, end ? -2.4 : -1.5]))); if (glow.length) at.add(...glow);
      const turn = h.lantern ? beams() : null; if (turn) { turn.position.set(...h.lantern); turn.renderOrder = 5.95; turn.frustumCulled = false; at.add(turn); }
      near.visible = false; group.add(at); places.push({ h, at, near, far, own: walls, afloat, lamps, glow, turn, c: merged.boundingSphere.center, r: merged.boundingSphere.radius });
    }
  };
  group.userData.show = (under, camera, quality = 'high', time = shared.uTime.value) => {
    group.visible = !under; if (under || !camera) return; const reach = { high: 1, medium: 0.7, low: 0.45 }[quality] ?? 1, night = dark();
    for (const p of places) {
      const d = Math.hypot(p.c.x - camera.x, p.c.y - camera.y, p.c.z - camera.z) - p.r; p.at.visible = d < SEEN; const close = d < NEAR * reach * (p.near.visible ? 1.06 : 1); p.near.visible = close; p.far.visible = !close; if (p.own) p.own.visible = d < 1600 * reach;
      if (close) for (const o of p.afloat) { const t = time * 0.9 + o.userData.at; o.position.y = Math.sin(t) * 0.10 + Math.sin(t * 1.7) * 0.05; o.rotation.z = Math.sin(t * 1.3) * 0.045; o.rotation.x = Math.sin(t * 0.8 + 1) * 0.018; }
      if (p.turn) { p.turn.visible = night > 0.02 && d < SEEN; p.turn.rotation.y = time * 0.62 + hash(p.h.x) * 6; if (p.turn.visible) shine(p.h.lantern[0], p.h.lantern[1] + 2, p.h.lantern[2], 0xffe6b0, 60, 1.2); }
      if (night > 0.02 && d < 350) for (const [x, y, z, end] of p.lamps) shine(x, y, z, end ? 0xffd9a0 : 0xffb870, end ? 26 : 15, end ? 1.6 : 1);
    }
  };
  // For the shadows (sunshade.js): how near the closest place is, and what stands within r of x, z
  group.userData.near = (c) => { let least = Infinity; for (const p of places) { const x = p.c.x - c.x, y = p.c.y - c.y, z = p.c.z - c.z, d = Math.sqrt(x * x + y * y + z * z) - p.r; if (d < least) least = d; } return least; }; group.userData.casters = (x, z, r) => places.filter((p) => Math.hypot(p.c.x - x, p.c.z - z) < p.r + r).flatMap((p) => [p.near, ...(p.own ? [p.own] : [])]);
  return group;
}
