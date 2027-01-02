// What the port is made of: concrete and painted steel, both worked out by the shader in metres, so that the port needs no pictures of its own. The colour of each part comes with its shape.
// The light of its lamps at night is the same kind as on the aircraft carrier (shiplight.js), and falls on the boat in the dock as well
import * as THREE from 'three';
import { throughWater } from '../../view/seabed.js';
import { shared } from '../../view/water.js';
import { lampDark } from '../../view/lamps.js';
import { P } from './numbers.js';

const D = P.dock;
/** level: how high the water stands in the dock; wet: how high the walls are still wet from it; power: how well the lamps burn; new: 1 for the modern base: hardly any rust, moss or cracks, white lamps along the roads, clearer glass */
export const coat = { uLevel: { value: 0 }, uWet: { value: 0 }, uPower: { value: 1 }, uNew: { value: 0 } };
const PARTS = /* glsl */ `varying vec3 vPort, vPortN; uniform float uLevel, uWet, uNew; float cRough = 0.0, cDamp = 0.0, cRoom = 0.0;
  float line1(float d, float w, float px) { return (1.0 - smoothstep(w, w + px, abs(d))) * min(1.0, w * 2.0 / px + 0.15); }
  float every(float v, float n) { return (fract(v / n + 0.5) - 0.5) * n; } float chance(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  uniform float uAfter, uPower; // the lamps along the roads (town.js) are too many and too far apart for the light that is worked out beforehand: each lights the ground below it here
  float below(vec2 d, float up) { float h = 7.5 - up; if (h < 0.3) return 0.0; float r = dot(d, d) / (h * h); return 56.0 / (h * h) / pow(1.0 + r, 2.0) * (1.0 - smoothstep(9.0, 15.0, length(d))); }
  float street(vec3 p) { if (uAfter <= 0.0 || p.y < 2.6) return 0.0; float u = p.y - 3.5, l = 0.0; if (p.z > -60.0 && p.z < 180.0) l += below(vec2(abs(p.x) - 55.7, every(p.z, 24.0)), u); if (p.z > 178.0 && p.z < 212.0 && p.x > -84.0 && p.x < 132.0) l += below(vec2(every(p.x, 24.0), p.z - 194.7), u); return l; }`;
const STONE = /* glsl */ `{
  vec3 p = vPort, n = normalize(vPortN), c = diffuseColor.rgb; bool up = n.y > 0.5, chamber = abs(p.x) < ${(D.wide + 1.7).toFixed(1)} && p.z > ${(-D.half - D.gate).toFixed(1)} && p.z < ${(D.half + 1.7).toFixed(1)}; vec2 s = up ? p.xz : vec2(abs(n.x) > 0.5 ? p.z : p.x, p.y);
  vec4 wide = texture2D(uNoise, s / 47.0), mid = texture2D(uNoise, s / 11.3 + 0.37), fine = texture2D(uNoise, s / 2.1 + 0.11); float px = max(length(fwidth(s)), 0.002), close = 1.0 - smoothstep(0.03, 0.2, px);
  c *= 0.80 + 0.26 * wide.r + 0.20 * (mid.r - 0.5) + 0.20 * (fine.g - 0.5) * close;
  bool soil = c.g > c.r * 1.12 && c.g > c.b * 1.4, tar = !soil && max(c.r, c.b) < 0.05;
  if (soil) { // cut grass, thin where people walk, gravel and bare earth between
    vec4 blade = texture2D(uNoise, s / 0.63 + 0.2), patch_ = texture2D(uNoise, s / 23.0 + 0.6); float bare = smoothstep(0.50, 0.66, patch_.r * 0.55 + mid.g * 0.30 + fine.b * 0.15), dry = smoothstep(0.35, 0.68, wide.b * 0.6 + mid.r * 0.4);
    vec3 grass = mix(vec3(0.115, 0.165, 0.045), vec3(0.235, 0.225, 0.090), dry) * (0.72 + 0.34 * fine.r + 0.34 * (blade.g - 0.5) * close * 2.0), earth = mix(vec3(0.215, 0.185, 0.135), vec3(0.33, 0.30, 0.24), fine.g) * (0.82 + 0.5 * (blade.b - 0.5) * close + 0.2 * mid.b); c = mix(grass, earth, bare); cRough = 0.06;
  } else if (up && tar) { // asphalt: stones in it, lanes polished by wheels, patches put in later, cracks filled with pitch
    vec4 grit = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * s / 0.47), grit2 = texture2D(uNoise, mat2(0.28, 0.96, -0.96, 0.28) * s / 0.73); vec2 cell = floor(s / vec2(7.3, 9.1)), in_ = fract(s / vec2(7.3, 9.1)); float mend = (1.0 - uNew) * step(0.80, chance(cell)) * step(0.15, in_.x) * step(in_.x, 0.25 + 0.55 * chance(cell + 3.0)) * step(0.2, in_.y) * step(in_.y, 0.35 + 0.5 * chance(cell + 9.0));
    c = vec3(0.060, 0.060, 0.058) * (0.72 + 0.5 * wide.g + 0.35 * (mid.r - 0.5) + 0.45 * (grit.g + grit2.r - 1.0) * close * (1.0 - smoothstep(0.006, 0.03, px))); c = mix(c, c * 0.62, mend); float seam = smoothstep(0.016, 0.004, abs(wide.b * 0.7 + mid.b * 0.3 - 0.5)) * step(0.35, wide.r) * (1.0 - uNew); c = mix(c, vec3(0.014), seam * 0.8 * (0.3 + 0.7 * close)); c = mix(c, vec3(0.16, 0.14, 0.11), (0.35 - 0.17 * uNew) * smoothstep(0.58, 0.8, mid.g * 0.6 + fine.g * 0.4)); c = mix(c, c * 0.55, 0.5 * uNew * smoothstep(0.60, 0.74, mid.b * 0.5 + fine.r * 0.5)); cRough = -0.12 * mend - 0.05 + 0.1 * (mid.r - 0.5); // well kept: dust, and spots where engines drip
  } else if (up) {
    vec2 slab = vec2(every(p.x - 2.1, 5.2), every(p.z, 6.0)), id = floor(vec2((p.x - 2.1) / 5.2 + 0.5, p.z / 6.0 + 0.5)); c *= 0.90 + 0.16 * chance(id); float joint = max(line1(slab.x - 2.6, 0.02, px), max(line1(slab.x + 2.6, 0.02, px), max(line1(slab.y - 3.0, 0.02, px), line1(slab.y + 3.0, 0.02, px)))); c *= 1.0 - 0.45 * joint;
    float way = (wide.b - 0.5) + 0.10 * (mid.b - 0.5) + 0.02 * (fine.r - 0.5), crack = (1.0 - uNew) * smoothstep(0.0045, 0.001, abs(way)) * smoothstep(0.44, 0.56, mid.r) * close; c *= 1.0 - 0.42 * crack; float chip = smoothstep(0.10, 0.02, min(abs(abs(slab.x) - 2.6), abs(abs(slab.y) - 3.0))) * smoothstep(0.62, 0.72, fine.b * 0.6 + mid.g * 0.4); c *= 1.0 - 0.35 * chip * close; c = mix(c, vec3(0.085, 0.095, 0.045), (1.0 - uNew) * 0.45 * close * smoothstep(0.07, 0.015, min(abs(abs(slab.x) - 2.6), abs(abs(slab.y) - 3.0))) * smoothstep(0.56, 0.70, wide.g * 0.5 + fine.r * 0.5)); // moss in the joints
    if (chamber) { // the floor of the dock: silt in the corners, water that stays standing, rust from what lies on it
      float pool = smoothstep(0.52, 0.62, wide.g * 0.55 + mid.g * 0.45 + 0.10 * smoothstep(11.0, 14.5, abs(p.x))); c = mix(c, vec3(0.085, 0.08, 0.062), 0.42 * smoothstep(0.42, 0.7, mid.r) + 0.2); cDamp = max(pool, 0.35); c = mix(c, vec3(0.16, 0.075, 0.03), 0.35 * smoothstep(0.62, 0.75, mid.b) * smoothstep(0.45, 0.6, fine.r)); }
    else if (p.y > 2.0) { // the quay: oil and tyre marks on the road, and lines worn by wheels
      float road = smoothstep(27.9, 28.6, abs(p.x)) * (1.0 - smoothstep(32.3, 33.0, abs(p.x))), tyre = (smoothstep(0.55, 0.1, abs(abs(abs(p.x) - 30.5) - 0.95))) * road * step(-104.0, p.z); c *= 1.0 - 0.30 * tyre * (0.4 + 0.9 * texture2D(uNoise, vec2(p.x / 1.3, p.z / 40.0)).r); c = mix(c, vec3(0.10, 0.095, 0.085), 0.42 * smoothstep(0.66, 0.84, mid.b * 0.6 + fine.b * 0.25 + wide.r * 0.15));
      float wear = smoothstep(0.30, 0.52, fine.r * 0.5 + mid.g * 0.5), edge = max(line1(abs(p.x) - 18.9, 0.07, px), line1(abs(p.x) - 28.3, 0.07, px)) * step(abs(p.z), 97.0); c = mix(c, vec3(0.52, 0.36, 0.045), edge * wear * 0.85); }
  } else if (tar) c *= 0.8 + 0.4 * mid.r;
  else {
    float joint = max(line1(every(s.x, 6.0), 0.025, px), line1(every(s.y - 1.1, 2.4), 0.022, px)); vec2 id = floor(vec2(s.x / 6.0 + 0.5, (s.y - 1.1) / 2.4 + 0.5)); c *= (0.88 + 0.2 * chance(id)) * (1.0 - 0.38 * joint); // as it was poured: one frame beside and above another, and the holes of the bolts that held them
    vec2 hole = vec2(every(s.x - 1.5, 3.0), every(s.y - 2.3, 1.2)); c *= 1.0 - 0.5 * close * (1.0 - smoothstep(0.035, 0.055, length(hole)));
    float run = texture2D(uNoise, vec2(s.x / 3.1, s.y / 34.0)).r, thin = texture2D(uNoise, vec2(s.x / 0.9 + 0.3, s.y / 21.0)).g, pale = texture2D(uNoise, vec2(s.x / 5.3 + 0.7, s.y / 27.0)).b; float old = 1.0 - 0.75 * uNew * step(1.5, p.y); c *= 1.0 - 0.42 * old * smoothstep(0.46, 0.72, run * 0.6 + thin * 0.4); c = mix(c, vec3(0.40, 0.385, 0.35), 0.28 * smoothstep(0.60, 0.78, pale) * smoothstep(-13.0, -4.0, s.y)); c = mix(c, vec3(0.17, 0.085, 0.036), old * 0.5 * smoothstep(0.66, 0.80, thin * 0.5 + pale * 0.5) * smoothstep(0.35, 0.6, mid.r));
    float ragged = (mid.g - 0.5) * 1.3 + (run - 0.5) * 1.6; float tide = smoothstep(0.5, -0.5, s.y + ragged * 0.4) * smoothstep(-5.5, -0.8, s.y + ragged * 2.0); c = mix(c, mix(vec3(0.042, 0.052, 0.024), vec3(0.085, 0.075, 0.05), fine.b), tide * 0.80); c = mix(c, c * vec3(0.66, 0.70, 0.58), smoothstep(-0.5, -4.0, s.y) * 0.8); c = mix(c, vec3(0.30, 0.29, 0.25), close * 0.5 * smoothstep(0.60, 0.72, fine.r) * smoothstep(-0.4, -1.4, s.y) * smoothstep(-4.5, -2.0, s.y)); // weed where the tide stands, shells below it
    if (chamber) cDamp = max(smoothstep(0.25, -0.35, s.y - uWet + ragged * 0.35), 0.45 * smoothstep(0.55, 0.75, run));
    else cDamp = smoothstep(0.7, 0.0, s.y + ragged * 0.4);
  }
  c *= 1.0 - 0.42 * cDamp; cRough = -0.45 * cDamp - 0.1 * (fine.g - 0.5); diffuseColor.rgb = c;
}`;
const STEEL = /* glsl */ `{
  vec3 p = vPort, n = normalize(vPortN), c = diffuseColor.rgb; vec2 s = abs(n.y) > 0.6 ? p.xz : vec2(abs(n.x) > abs(n.z) ? p.z + 3.7 : p.x, p.y); float px = max(length(fwidth(s)), 0.002), close = 1.0 - smoothstep(0.02, 0.15, px);
  vec4 wide = texture2D(uNoise, s / 13.0), mid = texture2D(uNoise, s / 3.1 + 0.3), fine = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * s / 0.83), patch_ = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * s / 7.7 + 0.4); float run = texture2D(uNoise, vec2(s.x / 1.1, s.y / 12.0)).g, light_ = dot(c, vec3(0.333)), paint = (1.0 - 0.88 * uNew) * smoothstep(0.03, 0.10, light_) * (1.0 - 0.75 * smoothstep(0.50, 0.58, light_)); // what is white is kept clean: tanks, tubes for missiles
  c *= mix(0.86 + 0.22 * wide.r + 0.12 * (mid.g - 0.5) + 0.08 * (fine.r - 0.5) * close, 0.94 + 0.08 * wide.r, uNew * 0.8); if (abs(n.y) < 0.6) c *= 1.0 - 0.22 * smoothstep(0.5, 0.72, run) * paint;
  float foot = vSeaPos.y > 3.0 ? smoothstep(1.6, 0.0, vSeaPos.y - 3.5) : 0.0, rust = smoothstep(0.665, 0.71, mid.b * 0.36 + patch_.r * 0.38 + fine.b * 0.26 + 0.05 * foot) * paint, weep = smoothstep(0.56, 0.76, run) * smoothstep(0.54, 0.68, patch_.r) * paint * step(abs(n.y), 0.6); c = mix(c, c * vec3(0.80, 0.66, 0.52), 0.55 * weep); c = mix(c, c * vec3(0.74, 0.72, 0.66), 0.5 * foot * (0.4 + mid.r)); c = mix(c, mix(vec3(0.13, 0.055, 0.022), vec3(0.21, 0.10, 0.045), fine.g), rust * 0.75); cRough = 0.3 * rust + 0.12 * (wide.g - 0.5);
  if (vSeaPos.y < 1.0) { float d = smoothstep(0.3, -0.3, vSeaPos.y - uWet); cDamp = d; c *= 1.0 - 0.35 * d; c = mix(c, vec3(0.05, 0.055, 0.03), 0.45 * smoothstep(0.2, -0.8, vSeaPos.y) * smoothstep(0.4, 0.65, mid.r)); cRough -= 0.3 * d; }
  bool lacquer = vPane > 2.4 && vPane < 2.5; if (lacquer) { c = mix(diffuseColor.rgb, c, 0.35); cRough = -0.36; } // the paint of cars and machines
  else if (vPane > 1.6 && vPane < 2.5) cRough = -0.28; // panels that let light through
  else if (vPane > 0.0 && vPane < 2.5) { float blind_ = smoothstep(0.35, 0.65, texture2D(uNoise, floor(vec2(s.x / 3.3, s.y / 3.1)) * 0.173).r); c = mix(vec3(0.020, 0.030, 0.036), vec3(0.16, 0.155, 0.135) * (0.8 + 0.2 * step(0.5, fract(s.y * 9.0))), blind_ * 0.55); cRoom = step(0.03, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))); c = mix(c, mix(mix(vec3(0.030, 0.052, 0.064), c, 0.35), diffuseColor.rgb * 0.26, cRoom), uNew); cRough = -0.52; } // glass: blinds behind some of it, and the sky on all of it. In the modern base a pane that has a colour of its own shows what stands in the room behind it (facade.js)
  diffuseColor.rgb = c;
}`;
const STREET = /* glsl */ `if (uAfter > 0.0) { vec3 sn = normalize(vPortN); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.72, 0.42), vec3(0.80, 0.90, 1.0), uNew) * street(vPort) * (sn.y > 0.5 ? 1.0 : 0.3) * 1.5 * uAfter * uPower; }\n`;
const GLOW = /* glsl */ `bool gloss = vPane > 2.4 && vPane < 2.5; if (!gloss && vPane > 1.6 && vPane < 2.5) { float in_ = step(2.0, vPane); totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.80, 0.90, 1.0) * in_ * 1.1 * (1.0 - uAfter) + vec3(0.92, 0.97, 1.0) * (1.0 - in_) * uAfter * uPower * (0.45 + 0.5 * texture2D(uNoise, vec2(vPort.x + vPort.z, vPort.y * 1.7) / 31.0).r)); } // by day the sky shines in, by night the lamps of the hall shine out
  else if (gloss || (vPane > 0.0 && vPane < 1.6 && uNew > 0.5)) { // large panes mirror the sky, each a little askew, and so does lacquer, less
    vec3 pn = normalize(vPortN), eye = normalize(vViewPosition), tilt = vec3(chance(floor(vec2((vPort.x + vPort.z) / 1.5, vPort.y / 3.9))) - 0.5, chance(floor(vec2(vPort.y / 3.9, (vPort.x - vPort.z) / 1.5)) + 5.0) - 0.5, 0.0) * (gloss ? 0.0 : 0.035), vn = normalize(normal + tilt), r = normalize((vec4(reflect(-eye, vn), 0.0) * viewMatrix).xyz);
    float bare = 1.0 - clamp(dot(eye, vn), 0.0, 1.0), much = gloss ? 0.035 + 0.45 * bare * bare * bare * bare : (0.20 + 0.80 * bare * bare * bare) * (vPane < 0.05 && cRoom < 0.5 ? 0.42 : 1.0), cloud = smoothstep(0.45, 0.75, texture2D(uNoise, r.xz / (abs(r.y) + 0.35) * 0.16).r); vec3 sky = mix(mix(vec3(0.50, 0.60, 0.68), vec3(0.13, 0.27, 0.48), sqrt(clamp(r.y, 0.0, 1.0))), vec3(0.72, 0.76, 0.80), cloud * 0.55); sky = mix(vec3(0.085, 0.10, 0.085), sky, smoothstep(-0.04, 0.05, r.y)); totalEmissiveRadiance += sky * much * (1.0 - uAfter); }
  if (vPane > 0.0 && (vPane < 1.6 || vPane > 2.5)) totalEmissiveRadiance += (vPane > 2.5 ? vec3(1.0, 0.90, 0.72) : mix(vec3(1.0, 0.72, 0.40), mix(vec3(0.92, 0.80, 0.60), diffuseColor.rgb * 7.5, cRoom), uNew)) * vPane * (vPane > 2.5 ? 1.0 : mix(0.5, 0.72, uNew) + mix(0.8, 0.22, uNew) * texture2D(uNoise, vec2(vPort.x + vPort.z, vPort.y) / 5.3).r) * uAfter * uPower;`;
function made(body, panes, rough) {
  const mat = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 })), was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    was(s); Object.assign(s.uniforms, coat, { uNoise: shared.uNoise, uAfter: lampDark });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPort, vPortN; ${panes ? 'attribute float aPane; varying float vPane;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvPort = position * length(modelMatrix[0].xyz); vPortN = normal; ${panes ? 'vPane = aPane * 3.1875;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${/uniform[^;]*uNoise/.test(s.fragmentShader) ? '' : 'uniform sampler2D uNoise;'} ${panes ? 'varying float vPane;' : ''}\n${PARTS}`).replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= vColor.rgb; // it comes as its root, so that two bytes less are enough\n${body}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + cRough, 0.08, 1.0);').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${STREET}${panes ? GLOW : ''}`);
  };
  mat.customProgramCacheKey = () => `port-${panes ? 'steel' : 'stone'}`; return mat;
}
let stone = null, steel = null;
export const stoneMat = () => (stone ??= made(STONE, false, 0.93)), steelMat = () => (steel ??= made(STEEL, true, 0.62));
/** A shape of the kit, as small as it can be kept on the card: colours in two bytes each, lamps and windows in one number */
export function packed(k, panes = true) {
  const g = k.done(panes), c = g.attributes.color, b = new Uint16Array(c.array.length); for (let i = 0; i < b.length; i++) b[i] = Math.round(Math.sqrt(Math.min(1, c.array[i])) * 65535); g.setAttribute('color', new THREE.BufferAttribute(b, 3, true)); if (panes) g.setAttribute('aPane', new THREE.BufferAttribute(Uint8Array.from(g.attributes.aPane.array, (v) => Math.round(Math.min(3.1, v) * 80)), 1, true)); g.computeBoundingSphere(); return g;
}
/** The same for the great shapes that stand still, at about a third of the size: places in two bytes each, corners that are alike kept once. The mesh has to be as large as `userData.size` says */
export function slim(k, panes = true) {
  const P = k.pos, n = P.length / 3, g = k.done(panes), N = g.attributes.normal.array, C = g.attributes.color.array, L = g.attributes.aPane?.array; let size = 1; for (let i = 0; i < P.length; i++) size = Math.max(size, Math.abs(P[i])); const s = 32767 / size;
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), col = new Uint8Array(n * 3), pane = new Uint8Array(panes ? n : 0), idx = new Uint32Array(n), bits = Math.ceil(Math.log2(n * 2 + 2)), mask = (1 << bits) - 1, table = new Int32Array(1 << bits).fill(-1); let m = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 3, q = m * 3; for (let j = 0; j < 3; j++) { pos[q + j] = Math.round(P[o + j] * s); nor[q + j] = N[o + j]; col[q + j] = Math.round(Math.sqrt(Math.min(1, C[o + j])) * 255); } if (panes) pane[m] = Math.round(Math.min(3.1, L[i]) * 80);
    let h = Math.imul(pos[q], 73856093) ^ Math.imul(pos[q + 1], 19349663) ^ Math.imul(pos[q + 2], 83492791) ^ Math.imul(nor[q] * 65536 + nor[q + 1] * 256 + nor[q + 2], 2654435761) ^ Math.imul(col[q] * 256 + col[q + 1], 97); h = (h ^ (h >>> 15)) & mask;
    for (;;) { const t = table[h]; if (t < 0) { table[h] = m; idx[i] = m++; break; } const r = t * 3; if (pos[r] === pos[q] && pos[r + 1] === pos[q + 1] && pos[r + 2] === pos[q + 2] && nor[r] === nor[q] && nor[r + 1] === nor[q + 1] && nor[r + 2] === nor[q + 2] && col[r] === col[q] && col[r + 1] === col[q + 1] && col[r + 2] === col[q + 2] && (!panes || pane[t] === pane[m])) { idx[i] = t; break; } h = (h + 1) & mask; }
  }
  const e = new THREE.BufferGeometry(), put = (name, a, w) => e.setAttribute(name, new THREE.BufferAttribute(a, w, true)); put('position', pos.slice(0, m * 3), 3); put('normal', nor.slice(0, m * 3), 3); put('color', col.slice(0, m * 3), 3); if (panes) put('aPane', pane.slice(0, m), 1); e.setIndex(new THREE.BufferAttribute(m < 65536 ? Uint16Array.from(idx) : idx, 1)); e.computeBoundingSphere(); e.userData.size = size; return e;
}
/** The small things of a whole base in fields of `field` metres, each a shape with its own list of corners out of the one store of places that all of them share: what lies behind the eye or far off is left out. userData.box: [x0, x1, z0, z1] */
export function fields(g, field) {
  const at = g.attributes.position.array, idx = g.index.array, s = g.userData.size / 32767, lists = new Map(); for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, key = Math.floor(((at[a] + at[b] + at[c]) / 3) * s / field) * 1000 + Math.floor(((at[a + 2] + at[b + 2] + at[c + 2]) / 3) * s / field); let l = lists.get(key); if (!l) lists.set(key, (l = [])); l.push(idx[i], idx[i + 1], idx[i + 2]); }
  return [...lists.values()].map((l) => { const e = new THREE.BufferGeometry(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const [n, a] of Object.entries(g.attributes)) e.setAttribute(n, a); e.setIndex(new THREE.BufferAttribute(at.length / 3 < 65536 ? Uint16Array.from(l) : Uint32Array.from(l), 1)); for (const i of l) for (let j = 0; j < 3; j++) { const v = at[i * 3 + j]; lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v); } const m = lo.map((v, j) => (v + hi[j]) / 2 / 32767); e.boundingSphere = new THREE.Sphere(new THREE.Vector3(...m), Math.hypot(...lo.map((v, j) => (hi[j] - v) / 2)) / 32767); e.userData = { size: g.userData.size, box: [lo[0] * s, hi[0] * s, lo[2] * s, hi[2] * s] }; return e; });
}
