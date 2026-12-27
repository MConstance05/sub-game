// The orbital ship: two very long thin wings, an open ring between them, and two prongs hanging from the ring that the scanning light comes
// out of. It is always kilometres away, so it is one mesh with the finest plating worked out in the shader, and one for its lights.
// The large shapes are here, the fittings on them in orbitaldetail.js.
// Also the missile it drops. Local axes: x along the wings, y up, z towards the prongs. One unit is the radius of the ring.
import * as THREE from 'three';
import { shared } from './water.js';
import { billows } from './nuclear.js';
import { addDetail, bake } from './orbitaldetail.js';

export const SHIP = { scale: 105, height: 3000, exit: [0.92, -0.25, 0.35], prong: [0, -1.80, 1.36], lamp: 0.145 }; // metres to a unit, metres above the sea, where the missile leaves it, the point between the two lamps of the scanning light, and how far each is to the side of that (in units)

let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), mix = (a, b, t) => a + (b - a) * t;

function builder() {
  const pos = [], tone = [], tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); tone.push(k, k, k); }, quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  return {
    pos, tone, quad, tri,
    loft(rings, k = 1, caps = true) { // rings of points, one after another. Each has the same number, going round the same way
      const n = rings[0].length; for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) quad(rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j], k);
      if (caps) for (const [r, back] of [[rings[0], 1], [rings[rings.length - 1], 0]]) for (let j = 1; j + 1 < n; j++) (back ? tri(r[0], r[j + 1], r[j], k) : tri(r[0], r[j], r[j + 1], k));
    },
    box(x, y, z, w, h, d, k = 1, turn = 0) {
      const c = Math.cos(turn), s = Math.sin(turn), at = (a, b, e) => [x + (a * c - e * s) * 0.5, y + b * 0.5, z + (a * s + e * c) * 0.5];
      const r = (b) => [at(-w, b, -d), at(w, b, -d), at(w, b, d), at(-w, b, d)]; this.loft([r(-h), r(h)], k);
    },
    mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1)); g.computeVertexNormals(); return g; },
  };
}

// The front edge of a wing runs from the ring out to the tip, swept back and drooping a little. s: 0 at the ring, 1 at the tip
const EDGE = 8.6;
const wingAt = (s) => { const x = mix(0.62, EDGE, s), th = mix(0.46, 0.05, Math.min(1, s * 1.12) ** 0.8); return { x, z: 1.22 - 0.42 * s - 0.16 * s * s, y: -0.10 * s * s * 1.5, h: th, deep: mix(0.58, 0.14, s ** 0.7) }; };

function shape() {
  const b = builder(), L = []; // L: lights, as [x, y, z, along, high, kind]
  // The ring: a flat band, higher outside than in, with teeth round the inside of its lower lip
  { const N = 96, R = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), thick = 0.17 + 0.05 * Math.max(0, -s), p = (r, y) => [c * r, y, s * r]; R.push([p(1.0, 0.10), p(1.12, thick), p(1.30, thick * 0.8), p(1.36, 0.0), p(1.30, -0.17), p(1.08, -0.15), p(0.98, -0.04)]); }
    b.loft(R, 0.95, false);
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.box(c * 0.965, -0.035, s * 0.965, 0.10, 0.10, 0.045, 0.62, a); }
    for (let i = 0; i < 26; i++) { const a = i * 0.2417 + 0.1; b.box(Math.cos(a) * 1.21, 0.19, Math.sin(a) * 1.21, 0.10 + 0.06 * rnd(), 0.05 + 0.05 * rnd(), 0.14 + 0.12 * rnd(), 0.8 + 0.3 * rnd(), a); } }
  for (const m of [-1, 1]) {
    const flip = (r) => (m > 0 ? r : r.slice().reverse()), X = (x) => m * x;
    // Front beam of the wing, with a sunken gallery along its face where the lights are
    const cut = []; for (let i = 0; i <= 26; i++) { const s = i / 26, w = wingAt(s), h = w.h, step = s > 0.36 && s < 0.55 ? 0.86 : s >= 0.55 ? 0.68 : 1, u = h * step; const z0 = w.z, d = w.deep;
      cut.push(flip([[X(w.x), w.y + u * 0.34, z0 - 0.05], [X(w.x), w.y + u * 0.42, z0 - d * 0.55], [X(w.x), w.y + u * 0.30, z0 - d], [X(w.x), w.y - u * 0.36, z0 - d], [X(w.x), w.y - u * 0.52, z0 - d * 0.5], [X(w.x), w.y - u * 0.42, z0 - 0.03], [X(w.x), w.y - u * 0.18, z0 - 0.10], [X(w.x), w.y + u * 0.04, z0 - 0.10], [X(w.x), w.y + u * 0.10, z0]])); }
    b.loft(cut, 1);
    // Rear spar: from the back of the ring out to meet the front beam, which leaves a long three-cornered gap, with struts across it
    const spar = []; for (let i = 0; i <= 12; i++) { const s = i / 12, x = mix(0.72, 5.3, s), w = wingAt((x - 0.62) / (EDGE - 0.62)), z = mix(-1.16, w.z - w.deep * 0.6, s ** 0.92), h = mix(0.30, 0.16, s), d = mix(0.40, 0.22, s); spar.push(flip([[X(x), w.y + h * 0.35, z + d * 0.5], [X(x), w.y + h * 0.5, z], [X(x), w.y + h * 0.3, z - d * 0.5], [X(x), w.y - h * 0.45, z - d * 0.4], [X(x), w.y - h * 0.45, z + d * 0.45]])); }
    b.loft(spar, 0.9);
    b.loft([flip([[X(1.0), 0.12, 1.0], [X(1.0), 0.14, -1.05], [X(1.0), -0.17, -1.05], [X(1.0), -0.20, 1.0]]), flip([[X(1.62), 0.10, 0.62], [X(1.62), 0.11, -0.72], [X(1.62), -0.13, -0.72], [X(1.62), -0.16, 0.62]])], 0.86); // the root, a solid deck beside the ring
    for (const [x, t] of [[2.3, 0.3], [3.1, -0.35], [3.9, 0.3]]) { const s = (x - 0.62) / (EDGE - 0.62), w = wingAt(s), z2 = mix(-1.16, wingAt((5.3 - 0.62) / (EDGE - 0.62)).z - 0.2, ((x - 0.72) / 4.58) ** 0.92), z1 = w.z - w.deep; b.box(X(x), w.y - 0.02, (z1 + z2) / 2, 0.07, 0.07, Math.abs(z1 - z2) * 1.25 + 0.1, 0.8, m * t); }
    // The prong: in and down from the elbow, then straight down beside its twin
    const arm = (x, y, z, w, d, lean) => flip([[X(x - w), y + lean, z + d], [X(x + w), y - lean, z + d], [X(x + w), y - lean, z - d], [X(x - w), y + lean, z - d]]);
    b.loft([arm(0.86, 0.02, 1.12, 0.26, 0.26, 0.0), arm(0.66, -0.12, 1.20, 0.26, 0.24, 0.10), arm(0.24, -0.78, 1.33, 0.15, 0.17, 0.10), arm(0.17, -0.98, 1.36, 0.10, 0.15, 0.03), arm(0.155, -1.46, 1.36, 0.085, 0.13, 0.0), arm(0.145, -1.78, 1.36, 0.05, 0.10, 0.03)], 1.05);
    b.loft([arm(0.92, -0.10, 0.98, 0.10, 0.10, 0.0), arm(0.36, -0.86, 1.19, 0.06, 0.07, 0.03), arm(0.27, -1.18, 1.22, 0.04, 0.05, 0.0)], 0.75); // a brace behind it
    // Our own fittings: a stepped tower, domes, masts and an upright fin near the tip
    { const lump = (x, y, z, w, h, d, k, top = 0.62) => { const at = (f, yy, back) => flip([[X(x - w * f), yy, z - d * f + back], [X(x + w * f), yy, z - d * f + back], [X(x + w * f), yy, z + d * f + back], [X(x - w * f), yy, z + d * f + back]]).reverse(); b.loft([at(0.5, y, 0), at(0.47, y + h * 0.45, -d * 0.02), at(0.5 * top, y + h, -d * 0.12)], k); };
      lump(1.62, 0.10, 0.42, 0.62, 0.15, 0.52, 1.0); lump(1.60, 0.22, 0.38, 0.30, 0.10, 0.28, 1.1); lump(2.35, 0.07, 0.86, 0.44, 0.09, 0.26, 0.9); b.box(X(1.58), 0.42, 0.36, 0.022, 0.26, 0.022, 0.8); b.box(X(1.70), 0.36, 0.33, 0.014, 0.16, 0.014, 0.8); }
    { const w = wingAt(0.80); b.loft([flip([[X(w.x - 0.34), w.y, w.z - 0.02], [X(w.x + 0.30), w.y, w.z - 0.02], [X(w.x + 0.30), w.y, w.z - 0.09], [X(w.x - 0.34), w.y, w.z - 0.09]]).reverse(), flip([[X(w.x + 0.10), w.y + 0.36, w.z - 0.04], [X(w.x + 0.32), w.y + 0.36, w.z - 0.04], [X(w.x + 0.32), w.y + 0.36, w.z - 0.07], [X(w.x + 0.10), w.y + 0.36, w.z - 0.07]]).reverse()], 1.0); }
    for (let i = 0; i < 90; i++) { const s = rnd() ** 1.3 * 0.86, w = wingAt(s), under = rnd() < 0.5, h = 0.02 + 0.05 * rnd() * (1 - s); b.box(X(w.x + rnd() * 0.1), w.y + (under ? -w.h * 0.46 : w.h * 0.36) + (under ? -h : h) * 0.3, w.z - w.deep * (0.2 + 0.6 * rnd()), 0.06 + 0.22 * rnd(), h, 0.04 + 0.12 * rnd(), 0.65 + 0.55 * rnd()); }
    for (let i = 0; i < 16; i++) { const s = 0.05 + 0.05 * i, w = wingAt(s); b.box(X(w.x), w.y - w.h * 0.12, w.z - 0.06, 0.03, w.h * 0.34, 0.10, 0.8); } // ribs across the gallery
    // Rows of lit windows in the gallery, on the deck edge and on the back of the spar
    const row = (s0, s1, up, kind, gap = 0.013, z = 0.0) => { for (let s = s0; s < s1; s += gap * (0.6 + 0.9 * rnd())) { if (rnd() < 0.22) { s += gap * 2.4 * rnd(); continue; } const w = wingAt(s); L.push([X(w.x), w.y + w.h * up, w.z + 0.012 + z, 0.018 + 0.05 * rnd() ** 2, 0.016 + 0.012 * rnd(), kind]); } };
    row(0.045, 0.15, -0.02, 0); row(0.17, 0.30, -0.08, 0); row(0.31, 0.40, -0.02, 1); row(0.42, 0.46, -0.10, 0, 0.02); row(0.10, 0.27, 0.37, 1, 0.022, -0.05); row(0.05, 0.13, -0.44, 0, 0.012, -0.06); row(0.15, 0.34, -0.47, 1, 0.012, -0.10); row(0.55, 0.62, -0.05, 1, 0.03);
    for (let i = 0; i < 40; i++) { const s = 0.08 + 0.8 * rnd(), x = mix(0.72, 5.3, s); if (rnd() < 0.3) continue; const w = wingAt((x - 0.62) / (EDGE - 0.62)), z = mix(-1.16, wingAt(0.5865).z - 0.2, s ** 0.92); L.push([X(x), w.y - mix(0.15, 0.08, s), z + 0.02, 0.04, 0.03, i % 3 ? 1 : 0]); }
    { const w = wingAt(1); L.push([X(w.x), w.y, w.z, 0.05, 0.05, 2]); } L.push([X(1.58), 0.56, 0.36, 0.03, 0.03, 2]);
  }
  const plain = b.mesh(), windows = L.slice(), floods = addDetail(b, L, wingAt), hull = b.mesh(); hull.setAttribute('lit', new THREE.Float32BufferAttribute(bake(hull.attributes.position.array, hull.attributes.normal.array, floods, windows), 1));
  return { hull, plain, lights: L };
}

// ---- damage ----------------------------------------------------------------
// uHurt: how badly it is hit (0 whole, 1 torn open), seconds since, which piece (0 all of it, 1 the ship without its left wing, -1 that wing), how much of the piece has burnt away.
// uFlow: the way it falls, and how hot the air makes it
const HURT = /* glsl */ `
  uniform vec4 uHurt, uFlow; uniform sampler3D uLumps;
  float cutAt(vec3 p) { float c = -2.75 + 0.9 * (texture(uLumps, vec3(p.yz * 0.9, 0.3)).r - 0.6) + 0.25 * (texture(uLumps, vec3(p.yz * 3.1, 0.7)).r - 0.6); return uHurt.z < 0.0 ? min(c, -2.75) : max(c, -2.80); } // kept clear of the struts on either side, so that no piece of them is left hanging
  // How far a point is from the nearest hole: under 1 it is gone
  float wound(vec3 p) { // the wing's holes run straight along it, which leaves no loose chips
    vec3 f = uHurt.z < 0.0 ? vec3(0.37, p.yz) : p; float a = texture(uLumps, f * 0.55 + 0.2).r, b = texture(uLumps, p * 1.7 + 0.5).r, w = 9.0, g = 0.55 + 0.45 * smoothstep(0.0, 1.2, uHurt.y);
    w = min(w, length((p - vec3(-1.40, 0.0, 0.40)) * vec3(1.0, 1.3, 1.0)) / (0.72 * g)); w = min(w, length(p - vec3(0.72, 0.0, -1.0)) / (0.40 * g)); w = min(w, length(p - vec3(1.30, 0.1, 0.95)) / (0.27 * g)); w = min(w, length(p - vec3(3.55, 0.1, 0.62)) / (0.24 * g)); w = min(w, length(p - vec3(6.0, 0.05, 0.50)) / (0.15 * g));
    if (uHurt.z != 0.0) w = min(w, 1.0 + max((p.x - cutAt(p)) * uHurt.z, 0.0) * 3.2);
    if (uHurt.z > 0.0) { w = min(w, 1.0 + max((8.75 - 0.11 * uHurt.y) - p.x, 0.0) * 3.0); if (p.x < 0.0) w = min(w, 1.0 + max(p.y + 0.30 + 0.2 * (b - 0.6), 0.0) * 7.0); }
    if ((p.x < -1.45 && p.x > -1.95 && p.y > 0.26) || distance(p, vec3(0.36, -0.07, -0.86)) < 0.16 || distance(p, vec3(-0.83, -0.18, 0.71)) < 0.05) return 0.0; // the masts on the side that was hit, whose tower is gone, and two crumbs that would hang in the air
    return w - ((a - 0.62) * 0.5 + (b - 0.62) * 0.2) - uHurt.w * (1.0 + 2.6 * a);
  }
  bool away(vec3 p) { if (uHurt.z == 0.0) return false; if ((p.x - cutAt(p)) * uHurt.z < 0.0) return true; return uHurt.z > 0.0 && (p.x > 8.75 - 0.11 * uHurt.y || (p.x < 0.0 && p.y < -0.30 - 0.2 * (texture(uLumps, p * 1.7 + 0.5).r - 0.6))); }
  vec3 ember(float t) { return t < 0.5 ? mix(vec3(0.05, 0.004, 0.0), vec3(0.95, 0.22, 0.03), t * 2.0) : mix(vec3(0.95, 0.22, 0.03), vec3(1.0, 0.86, 0.55), t * 2.0 - 1.0); }`;
export { HURT };
export const unhurt = () => ({ uHurt: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlow: { value: new THREE.Vector4(0, -1, 0, 0) }, uCold: { value: 0 }, uLumps: { value: billows() } });

const CLOUD = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime;
  float cloudAt(vec3 d) { if (d.y < 0.02) return 0.0; vec2 p = d.xz / (d.y + 0.16) * 0.085 + uTime * 0.0003, w = (texture2D(uNoise, p * 0.7 + 0.4).rg - 0.5) * 0.05, q = p + w; // the same clouds as the sky in water.js
    return smoothstep(0.455, 0.72, texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * 3.1 + 0.3).r * 0.26 + texture2D(uNoise, q * 8.3).r * 0.12) * smoothstep(0.02, 0.1, d.y); }`;
// The lamps under it have been hit. uZap: seconds since (-1: they are whole), seconds until all is well, 1 if it was dark before. d: how far a place is from the lamps, r: a number of its own.
// Its lights stutter and go out one after another from there outwards, and come back the same way
const ZAP = /* glsl */ `
  uniform vec4 uZap;
  float live(float d, float r) { if (uZap.x < 0.0) return 1.0; float off = 0.10 + 0.13 * d + 0.55 * r - uZap.x, on = 3.4 - 0.24 * d - 0.7 * r - uZap.y, f = step(0.45, fract(sin(floor(uTime * 17.0 + r * 9.0) * 12.9 + r * 78.0) * 43758.5)); // seconds until it goes, and since it came back
    float a = on > 0.0 ? (on > 0.6 ? 1.0 : f) : uZap.z > 0.5 || off < 0.0 ? 0.0 : off < 0.35 ? f : 1.0; return max(a, 0.035); }`;
// How much of a thing high up is lost in the air between it and the eye: more of it the higher it is, the flatter you look, and in drifting wisps
const AIR = /* glsl */ `
  float air(vec3 P) { vec3 d = P - cameraPosition; float up = max(d.y, 1.0), slant = min(length(d) / up, 2.6), k = clamp((P.y - 500.0) / 2500.0, 0.0, 1.3), n = texture2D(uNoise, P.xz / 5200.0 + uTime * 0.0011).r * 0.6 + texture2D(uNoise, P.xz / 1500.0 + vec2(uTime * 0.0023, 0.3)).r * 0.4; return 1.0 - exp(-k * sqrt(slant) * (0.26 + 0.85 * smoothstep(0.30, 0.72, n))); }`;
export { CLOUD, AIR };

let made = null; const model = () => (made ??= shape());

// The two lamps the scanning light comes out of, at the tips of the prongs: a small hot point in a soft glow. The walls of light in orbitalscan.js start in them
function rays(pick, own) {
  const g = new THREE.BufferGeometry(), at = [], q = [], idx = [], [px, py, pz] = SHIP.prong;
  for (const s of [-1, 1]) { const n = at.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(px + s * SHIP.lamp, py, pz); q.push(u, v); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(idx);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...pick, ...own, uPx: shared.uScale }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec2 q; varying vec2 vQ; varying vec3 vW; uniform float uPx; void main() { vQ = q; vec4 w = modelMatrix * vec4(position, 1.0); vec3 e = w.xyz - cameraPosition; float far = length(e); e /= far; vec3 r = normalize(cross(e, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), u = cross(r, e); w.xyz += (r * q.x + u * q.y) * max(30.0, far / uPx * 9.0) - e * 12.0; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vQ; varying vec3 vW; uniform float uShow, uPower, uUnder; ${CLOUD} void main() { float r = length(vQ); if (uUnder > 0.5 || r > 1.0) discard; float e = (1.0 - r) * (1.0 - r); vec3 c = vec3(0.70, 0.90, 1.0) * exp(-pow(abs(r), 2.0) * 90.0) * 1.1 + vec3(0.12, 0.38, 0.75) * exp(-r * 7.0) * e * 0.9; gl_FragColor = vec4(c * uShow * uPower * (1.0 - 0.6 * cloudAt(normalize(vW - cameraPosition))), 1.0); }` }));
  o.frustumCulled = false; o.renderOrder = 8.21; return o;
}

const pick = { uNoise: shared.uNoise, uTime: shared.uTime, uFog: shared.uFog, uFogDensity: shared.uFogDensity, uSun: shared.uSun, uUnder: shared.uUnder };
export const plain = () => ({ uShow: { value: 1 }, uPower: { value: 0 }, uSpread: { value: 1 }, uDusk: { value: 0 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uZap: { value: new THREE.Vector4(-1, 0, 0, 0) }, ...unhurt() });
export const hullShape = () => model().plain; // without the fittings, for the glowing air round the wreck

// The hull, whole or damaged. All pieces use the same program
export function createHull(own, shape = model().hull) {
  const body = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms: { ...pick, ...own }, transparent: true, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'attribute float tone, lit; varying vec3 vP, vN, vW, vB; varying float vT, vL; void main() { vP = position; vT = tone; vL = lit; vB = mat3(modelMatrix) * (vec3(0.0, -1.80, 1.36) - position); vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vP, vN, vW, vB; varying float vT, vL; uniform vec3 uFog, uSun; uniform float uShow, uPower, uUnder, uDusk; uniform vec3 uGlow; uniform float uFogDensity, uCold; ${CLOUD} ${AIR} ${HURT} ${ZAP}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        if (uUnder > 0.5 && (uHurt.x < 0.01 || vW.y > 2.0)) discard;
        float W = 9.0; if (uHurt.x > 0.0) { if (away(vP)) discard; W = wound(vP); if (W < 1.0) { vec3 r = abs(fract(vP * vec3(6.0, 9.0, 7.0)) - 0.5); if (W < 0.90 || min(r.x, min(r.y, r.z)) > 0.07) discard; } } // a hole, with the frames of the ship still standing at its edge
        vec3 ray = vW - cameraPosition; float far = length(ray); ray /= far; vec3 n = normalize(vN); if (dot(n, ray) > 0.0) n = -n;
        vec2 q = abs(n.y) > 0.6 ? vP.xz : abs(n.x) > 0.7 ? vP.zy : vP.xy; vec2 cell = q * vec2(7.0, 11.0); cell.x += 0.5 * mod(floor(cell.y), 2.0); vec2 f = fract(cell), big = floor(q * vec2(1.7, 3.1));
        float wide = max(max(fwidth(vP.x), fwidth(vP.y)), fwidth(vP.z)), blur = smoothstep(0.004, 0.018, wide); // how much of the ship one dot of the screen covers. Seams and plates thinner than that would sparkle, so there they turn into their average
        float seam = mix(step(0.045, f.x) * step(0.06, f.y), 0.90, blur), tone = mix(vT, 0.90, 0.6 * blur), plate = 0.82 + 0.22 * mix(hash(floor(cell)), 0.5, 0.7 * blur) + 0.2 * (hash(big) - 0.5), stripe = step(0.93, hash(big + 7.0)) * 0.5;
        vec2 fine = q * vec2(23.0, 31.0); fine.x += 0.5 * mod(floor(fine.y), 2.0); vec2 ff = fract(fine); float close = 1.0 - smoothstep(0.10, 0.45, wide * 27.0); // small plates, only where they are large enough to be seen without shimmer
        plate *= mix(1.0, (0.90 + 0.20 * hash(floor(fine) + 3.0)) * (0.80 + 0.20 * step(0.07, ff.x) * step(0.09, ff.y)), close);
        vec3 base = mix(vec3(0.115, 0.125, 0.14), vec3(0.20, 0.205, 0.21), stripe) * mix(vec3(1.0), vec3(1.16, 1.0, 0.84), step(0.88, hash(big + 19.0))) * plate * tone * (0.72 + 0.28 * seam);
        float sun = max(dot(n, uSun), 0.0), sky = 0.5 + 0.5 * n.y; vec3 c = base * (vec3(0.55, 0.62, 0.75) + vec3(0.7, 0.75, 0.8) * sky + vec3(2.2, 2.0, 1.7) * sun);
        float d = length(vec2(abs(vP.x) - 0.15, vP.z - 1.36)); c += vec3(0.25, 0.6, 1.0) * uPower * exp(-d * 5.0) * smoothstep(0.4, -1.8, vP.y) * 1.4; // lit by its own beam
        float haze = 1.0 - exp(-pow(far * 0.000135, 2.0)); c = mix(c, uFog * vec3(0.78, 0.88, 1.0), haze * (1.0 - 0.8 * uDusk)) * mix(vec3(1.0), vec3(0.050, 0.066, 0.085), uDusk); c += base * uDusk * (vec3(0.16, 0.30, 0.46) * pow(1.0 - abs(dot(n, ray)), 3.0) * 1.3 + vec3(0.02, 0.035, 0.05)) + base * uGlow * (0.3 + 2.4 * max(-n.y, 0.0));
        if (uHurt.x < 0.5) { // lit by its own floods and windows, and from below by the two lamps while it scans
          c += base * vec3(1.0, 0.70, 0.40) * vL * live(length(vP - vec3(0.0, -1.80, 1.36)), hash(floor(vP.xz * 3.0))) * mix(0.6, 16.0, uDusk) + base * uDusk * vec3(0.17, 0.27, 0.39) * (0.45 + 0.9 * max(dot(n, vec3(-0.48, -0.36, 0.80)), 0.0) + 0.5 * max(dot(n, vec3(0.80, -0.10, -0.59)), 0.0)); // and a little light from the sea and the low sky, so that its shapes can be told apart
          vec3 low = normalize(vec3(uSun.x, -0.16, uSun.z)); c += base * uDusk * vec3(3.4, 1.60, 0.72) * (0.75 * max(dot(n, low), 0.0) + 0.05 * max(0.35 + dot(n, low), 0.0)); // so high up the sun is still on it, from under the horizon, as on the evening clouds
          vec3 l = vec3(0.0, -1.80, 1.36) - vP; float l2 = dot(l, l); c += base * vec3(0.22, 0.62, 1.15) * uPower * max(dot(n, normalize(vB)), 0.0) * 9.0 / (1.0 + 1.0 * l2 + 0.10 * l2 * l2) * mix(0.4, 1.0, uDusk);
          if (uZap.x >= 0.0 && uZap.x < 4.5) { // lit by the flash, and for a moment the current jumps over its plates in a few thin forks
            float t = uZap.x, dl = sqrt(l2), jump = floor(uTime * 15.0), a1 = texture(uLumps, vP * 0.31 + vec3(0.0, jump * 0.173, jump * 0.031)).r, a2 = texture(uLumps, vP * 1.9 + jump * 0.117).r, bolt = a1 * 0.80 + a2 * 0.20, th = abs(bolt - 0.52), w = max(fwidth(bolt), 0.0015), front = t * 7.5, some = smoothstep(0.60, 0.70, texture(uLumps, vP * 0.23 + vec3(jump * 0.271, 0.4, 0.0)).r);
            float arc = 2.2 * smoothstep(w * 1.4 + 0.0025, 0.0, th) + 0.16 * smoothstep(0.045, 0.0, th), here = some * smoothstep(front, front - 1.6, dl) * exp(-dl * 0.25) * exp(-t * 1.0) * step(0.42, hash(vec2(jump, 3.0)));
            c += vec3(0.45, 0.74, 1.0) * arc * here * 1.5 + base * vec3(1.0, 0.72, 0.42) * (0.30 + max(dot(n, normalize(vB)), 0.0)) * 60.0 * exp(-t * 4.2) / (1.0 + 0.8 * l2) + base * vec3(1.0, 0.45, 0.14) * 9.0 * exp(-t * 0.9) / (1.0 + 2.2 * l2); } }
        if (uHurt.x > 0.0) {
          float n1 = texture(uLumps, vP * 2.3 + vec3(0.0, uTime * 0.012, 0.0)).r, n2 = texture(uLumps, vP * 6.1 + 0.3).r, beat = 0.80 + 0.20 * sin(uTime * 9.0 + vP.x * 5.0) * sin(uTime * 23.0 + vP.z * 7.0);
          float near = 1.0 - smoothstep(1.0, 2.6, W), rim = 1.0 - smoothstep(0.98, 1.13, W), crack = smoothstep(0.62, 0.40, n1 * 0.55 + n2 * 0.45) * near, inside = gl_FrontFacing ? 0.0 : 1.0, front = max(dot(n, uFlow.xyz), 0.0);
          float burn = (1.0 - uCold) * (uUnder > 0.5 ? 0.75 : 1.0); c *= mix(1.0, 0.16 + 0.25 * n2, clamp(near * 1.5 + 0.35 * n1, 0.0, 1.0)); beat *= burn; // soot
          c += ember(clamp(0.40 + 0.55 * n1 - 0.25 * (W - 1.0), 0.0, 1.0)) * inside * near * beat * 0.9 + ember(0.62 + 0.38 * n2) * rim * beat + ember(0.30 + 0.30 * n2) * crack * crack * 0.9 * beat; // burning inside, along the torn edges and in the cracks
          c += base * (vec3(2.6, 1.1, 0.35) * near * beat * 1.5 + vec3(0.9, 0.42, 0.16) * exp(-(W - 1.0) * 0.55) * beat * 1.6 + vec3(0.10, 0.14, 0.20) * (0.6 - 0.4 * n.y)); // lit by its own fires
          float hot = uFlow.w * (0.10 + 0.95 * pow(front, 1.4)) * (0.65 + 0.6 * n1); c += ember(clamp(hot * 0.95, 0.0, 1.0)) * smoothstep(0.08, 0.5, hot); // and the edges that meet the air glow
          c *= uHurt.x > 0.99 ? 1.0 : 1.0 + 2.0 * uHurt.x;
          if (uUnder > 0.5) { // a dark hulk in the water, lit from above, with embers in it until they go cold
            float day = (0.14 + 0.86 * exp(min(vW.y, 0.0) / 260.0)) * mix(1.0, 0.62, uDusk); vec3 sunk = base * mix(1.0, 0.45, clamp(near, 0.0, 1.0)) * (0.35 + 0.9 * max(n.y, 0.0)) * vec3(1.5, 3.6, 4.0) * day + c * vec3(0.62, 0.40, 0.24) * burn; gl_FragColor = vec4(sunk, uShow * exp(-pow(far * uFogDensity * 0.45, 1.6))); return; }
        }
        float veil = air(vW); c = mix(c, mix(vec3(0.34, 0.46, 0.60), vec3(0.046, 0.092, 0.142), uDusk), min(0.95 * veil, 0.8) * (1.0 - uHurt.x * 0.6)); gl_FragColor = vec4(c, uShow * (1.0 - 0.62 * cloudAt(ray)) * (1.0 - veil * mix(0.62, 0.25, uHurt.x))); }`,
  }));
  body.renderOrder = 8.06; body.frustumCulled = false; return body;
}

// Windows and beacons. uHurt: they flicker and go out one by one
export function createLamps(own) {
  const { lights } = model();
  // Windows and beacons, as small upright squares that never get smaller than a pixel or so
  const n = lights.length, at = new Float32Array(n * 3), size = new Float32Array(n * 2), kind = new Float32Array(n), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  lights.forEach(([x, y, z, w, h, k], i) => { at.set([x, y, z], i * 3); size.set([w, h], i * 2); kind[i] = k + rnd() * 0.9; });
  geo.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3)); geo.setAttribute('size', new THREE.InstancedBufferAttribute(size, 2)); geo.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 1)); geo.instanceCount = n;
  const lamps = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...pick, ...own, uPx: shared.uScale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `attribute vec3 at; attribute vec2 size; attribute float kind; varying vec3 vC, vW; varying vec2 vQ; varying float vRound; uniform float uPx, uTime, uDusk; uniform vec4 uHurt; ${ZAP}
      void main() { float k = floor(kind), r = fract(kind) / 0.9; vRound = step(2.5, k); if (k > 2.5) { k = 0.0; r = 0.35 + 0.3 * r; } vec4 w = modelMatrix * vec4(at, 1.0); vW = w.xyz; vec4 v = viewMatrix * w; float s = length(modelMatrix[0].xyz), px = -v.z / uPx * 0.62; vec2 real = size * s * 0.5, big = max(real * 1.25, vec2(px * 1.75)); float dim = clamp(real.x * real.y / (big.x * big.y), 0.10, 1.0);
        vec3 right = mat3(viewMatrix) * normalize(modelMatrix[0].xyz); vQ = position.xy; v.xy += right.xy * position.x * big.x + vec2(-right.y, right.x) * position.y * big.y; v.z += s * 0.03;
        vC = k < 0.5 ? mix(vec3(0.95, 0.90, 0.86), vec3(1.0, 0.80, 0.55), r) : k < 1.5 ? vec3(1.0, 0.50 + 0.12 * r, 0.24) : vec3(1.0, 0.10, 0.06) * (0.15 + 2.2 * smoothstep(0.55, 1.0, sin(uTime * 2.4 + r * 6.0)));
        vC *= (0.55 + 0.7 * r) * pow(dim, 0.6) * mix(0.55, 2.9, uDusk) * (k > 1.5 ? 1.0 : live(length(at - vec3(0.0, -1.80, 1.36)), fract(kind * 7.31))); if (uHurt.x > 0.0) { float until = 0.4 + 11.0 * r * r; vC *= at.x < -2.4 || uHurt.y > until ? 0.0 : step(0.35 + 0.4 * smoothstep(until - 3.0, until, uHurt.y), fract(sin(floor(uTime * 14.0) * 12.9 + r * 78.0) * 43758.5)); } gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec3 vC, vW; varying vec2 vQ; varying float vRound; uniform float uShow, uUnder; ${CLOUD} ${AIR} void main() { if (uUnder > 0.5) discard; vec2 a = 1.0 - smoothstep(0.55, 1.0, abs(vQ)), w = fwidth(vQ), g = abs(fract(vQ * vec2(2.4, 1.2) + vec2(0.0, 0.5)) - 0.5); float r2 = dot(vQ, vQ), pane = mix(1.0, smoothstep(0.06, 0.16, g.x) * smoothstep(0.03, 0.10, g.y), 1.0 - smoothstep(0.12, 0.30, max(w.x, w.y))), k = vRound > 0.5 ? 1.5 * exp(-r2 * 7.0) * max(1.0 - r2, 0.0) + 0.6 * exp(-r2 * 40.0) : a.x * a.y * pane; gl_FragColor = vec4(vC * k * uShow * (1.0 - 0.8 * cloudAt(normalize(vW - cameraPosition))) * (1.0 - 0.65 * air(vW)), 1.0); }`,
  }));
  lamps.renderOrder = 8.1; lamps.frustumCulled = false; return lamps;
}

// The air itself: thin wisps of haze that drift between you and the ship, faintly lit
function hazeMesh(own) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...pick, ...own }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec2 vQ; varying vec3 vW; void main() { vQ = position.xy; vec3 o = modelMatrix[3].xyz, v = normalize(o - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), u = cross(r, v); o -= v * 260.0; vW = o + (r * position.x + u * position.y) * 1900.0; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vW; uniform float uShow, uUnder, uDusk, uPower; uniform sampler2D uNoise; uniform float uTime;
      void main() { float r = length(vQ); if (uUnder > 0.5 || r > 1.0 || vW.y < 60.0) discard; vec2 p = vW.xz / 2600.0 + vQ * 0.22; float a = texture2D(uNoise, p * vec2(0.42, 0.95) + uTime * 0.0012).r, b = texture2D(uNoise, p * vec2(1.1, 2.7) + a * 0.12 - uTime * 0.0021).r, c = texture2D(uNoise, p * vec2(3.1, 6.2) + b * 0.1).r, wisp = smoothstep(0.36, 0.74, a * 0.5 + b * 0.32 + c * 0.18), edge = pow(1.0 - smoothstep(0.15, 1.0, r), 1.3);
        vec3 col = mix(vec3(0.72, 0.80, 0.88), vec3(0.115, 0.180, 0.245), uDusk) + vec3(0.03, 0.10, 0.20) * uPower * exp(-r * 6.0); gl_FragColor = vec4(col, edge * (0.20 + 0.58 * wisp) * uShow * smoothstep(60.0, 700.0, vW.y)); }` }));
  o.frustumCulled = false; o.renderOrder = 8.13; return o;
}

export function createOrbitalShip() {
  const g = new THREE.Group(), own = plain(); g.add(createHull(own), createLamps(own), rays(pick, own), hazeMesh(own)); g.scale.setScalar(SHIP.scale); g.userData = { haze: g.children[3], set(show, power, dusk, fire, spread = 1, blind = null, was = 0) { if (blind) own.uZap.value.set(blind.s, blind.left, was, 0); else own.uZap.value.x = -1; own.uSpread.value = spread; if (fire) own.uGlow.value.copy(fire.col).multiplyScalar(fire.k); own.uShow.value = show; own.uPower.value = power; own.uDusk.value = dusk; g.visible = show > 0.002; } };
  return g;
}

// The missile: a dark dart falling nose first, a white-hot spark at its tail, and a long flame standing above it
export function createOrbitalMissile() {
  const g = new THREE.Group(), u = { uK: { value: new THREE.Vector3(0, 1, 1) }, uTime: shared.uTime, uPx: shared.uScale }; // seconds burning, brightness, how far it has come down (0 to 1)
  const dart = new THREE.Mesh(new THREE.LatheGeometry([[0, -21], [1.1, -17], [2.1, -11], [2.4, -4], [2.4, 7], [3.0, 9.5], [2.3, 11], [0, 11]].map(([x, y]) => new THREE.Vector2(x, y)), 18), new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.55, metalness: 0.5 }));
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(5.4, 7, 0.4), dart.material); f.position.set(Math.cos(i * Math.PI / 2) * 4, 7, Math.sin(i * Math.PI / 2) * 4); f.rotation.y = -i * Math.PI / 2; g.add(f); }
  g.add(dart);
  const plane = new THREE.PlaneGeometry(2, 2), sheet = (vertex, fragment, order) => { const o = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, vertexShader: vertex, fragmentShader: fragment })); o.renderOrder = order; o.frustumCulled = false; g.add(o); return o; };
  sheet(/* glsl */ `varying vec2 vP; uniform float uPx; uniform vec3 uK; void main() { vP = position.xy; vec4 a = modelMatrix * vec4(0.0, 10.0, 0.0, 1.0); vec3 up = normalize(modelMatrix[1].xyz), side = normalize(cross(up, cameraPosition - a.xyz)); float px = distance(cameraPosition, a.xyz) / uPx, w = max(11.0, px * 2.4), l = max(210.0, px * 34.0) * (0.55 + 0.45 * smoothstep(0.0, 1.2, uK.x)); gl_Position = projectionMatrix * viewMatrix * vec4(a.xyz + side * position.x * w + up * (position.y * 0.5 + 0.47) * l, 1.0); }`,
    /* glsl */ `varying vec2 vP; uniform vec3 uK; uniform float uTime; void main() { float y = vP.y * 0.5 + 0.5, wob = 0.16 * sin(y * 24.0 - uTime * 41.0) * y + 0.10 * sin(y * 61.0 - uTime * 77.0) * y, x = abs(vP.x + wob), w = mix(0.62, 0.20, smoothstep(0.0, 1.0, y)) * smoothstep(-0.02, 0.05, y); float core = exp(-pow(x / (w * 0.42), 2.0)), body = exp(-pow(x / w, 2.0)), fade = pow(1.0 - y, 1.5);
      vec3 c = vec3(1.0, 0.86, 0.62) * core * exp(-y * 4.5) * 2.2 + mix(vec3(1.0, 0.55, 0.18), vec3(0.85, 0.20, 0.05), smoothstep(0.1, 0.8, y)) * body * fade * 1.35; gl_FragColor = vec4(c * uK.y, 1.0); }`, 8.3);
  sheet(/* glsl */ `varying vec2 vP; uniform float uPx; void main() { vP = position.xy; vec4 v = viewMatrix * modelMatrix * vec4(0.0, 11.0, 0.0, 1.0); float s = max(46.0, -v.z / uPx * 46.0); v.xy += position.xy * s; gl_Position = projectionMatrix * v; }`,
    /* glsl */ `varying vec2 vP; uniform vec3 uK; uniform float uTime; void main() { float r = length(vP), rim = 1.0 - smoothstep(0.5, 1.0, r), beat = 0.88 + 0.12 * sin(uTime * 53.0); vec3 c = vec3(1.0, 0.93, 0.85) * 0.010 / (r * r + 0.0035) + vec3(1.0, 0.45, 0.22) * exp(-r * 7.0) * 0.42 + vec3(0.62, 0.42, 0.95) * exp(-abs(vP.y) * 46.0) * exp(-abs(vP.x) * 3.4) * 0.55; gl_FragColor = vec4(c * rim * beat * uK.y, 1.0); }`, 8.35);
  // The glowing air that wraps round it: a thin cap pressed against the nose, and two skins that follow the hull and tear away behind it
  for (const [grow, long, order, hot] of [[0, 1, 8.28, 1], [1, 1.7, 8.27, 0]]) { const at = [], idx = [], A = 40, B = 46; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) at.push(i / A, j / B, 0); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const n = j * (A + 1) + i; idx.push(n, n + 1, n + A + 2, n, n + A + 2, n + A + 1); }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); e.setIndex(idx);
    const skin = new THREE.Mesh(e, new THREE.ShaderMaterial({ uniforms: { ...u, uNoise: shared.uNoise, uSkin: { value: new THREE.Vector3(grow, long, hot) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */ `uniform vec3 uSkin, uK; uniform float uTime; uniform sampler2D uNoise; varying vec2 vS; varying float vE, vN2;
        vec3 place(vec2 s) { float a = s.x * 6.28318, t = s.y, nose = clamp(t / 0.22, 0.0, 1.0), back = max(t - 0.22, 0.0) / 0.78, y = mix(-25.0 - uSkin.x * 3.0, -9.0, nose * nose) + back * 24.0 + back * back * 105.0 * uSkin.y, r = (3.7 + uSkin.x * 1.8) * sqrt(max(1.0 - (1.0 - nose) * (1.0 - nose), 0.0)) + 0.4 * nose;
          float fin = pow(abs(cos(a * 2.0)), 6.0) * smoothstep(0.32, 0.46, t) * 3.4, tear = texture2D(uNoise, vec2(floor(s.x * 40.0 + 0.5) / 40.0 * 3.0, t * 1.1 - uTime * 1.9)).r - 0.45; r += fin * (1.0 - back * 0.7) + tear * 9.0 * back + back * 1.8; r *= 1.0 - 0.45 * back * back; return vec3(cos(a) * r, y, sin(a) * r); }
        void main() { vec3 p = place(position.xy), q = place(position.xy + vec2(0.004, 0.0)) - p, w = place(position.xy + vec2(0.0, 0.01)) - p; vec3 n = normalize(mat3(modelMatrix) * cross(q, w) + 1e-5), W = (modelMatrix * vec4(p, 1.0)).xyz; vE = 1.0 - abs(dot(n, normalize(cameraPosition - W))); vS = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uSkin, uK; uniform float uTime; uniform sampler2D uNoise; varying vec2 vS; varying float vE; void main() { float t = vS.y, nose = 1.0 - smoothstep(0.0, 0.26, t), n = texture2D(uNoise, vec2(vS.x * 4.0, t * 0.8 - uTime * 2.3)).r * 0.6 + texture2D(uNoise, vec2(vS.x * 11.0, t * 1.7 - uTime * 4.1)).g * 0.4, streak = smoothstep(0.30, 0.72, n + 0.25 * nose);
        float air = (0.22 + 1.1 * pow(vE, 2.2)) * mix(streak, 1.0, nose * 0.7) * pow(1.0 - t, 1.3); vec3 c = mix(mix(vec3(1.0, 0.46, 0.13), vec3(0.95, 0.20, 0.10), t), vec3(1.0, 0.90, 0.72), nose * 0.8) * uSkin.z + vec3(0.62, 0.26, 0.62) * (1.0 - uSkin.z); gl_FragColor = vec4(c * air * mix(0.42, 1.15, uSkin.z) * uK.y * smoothstep(0.1, 0.9, uK.x), 1.0); }`.replace('varying float vE; void', 'varying float vE; void') }));
    skin.material.vertexShader = skin.material.vertexShader.replace(', vN2;', ';'); skin.renderOrder = order; skin.frustumCulled = false; g.add(skin); }
  g.userData = { set(age, bright) { u.uK.value.x = age; u.uK.value.y = bright; } };
  return g;
}
