// The waves that nuclear blasts send across the sea, all of them at once: they run round islands and into one another. How they get round islands
// comes from src/sim/waves.js, as in the rules. Every frame they are all drawn into one map of the sea, seen from above, which says how high the
// water stands at each place and how far it has been carried. The sea and everything that lies on it is then laid out from that map, so it
// costs the same however many waves there are.
import * as THREE from 'three';
import { TIDE, WORLD, tideAt } from '../sim/constants.js';
import { CELLS, CHOP, ECHO, ECHOES, MERGE, echoStep, merged, readyCoast, shoreAt, waveField, wayTo } from '../sim/waves.js';
import { shared, closeNet } from './water.js';

const BLASTS = 16, WAVES = BLASTS + ECHOES, BEYOND = 1300; // how many at once, with places kept for what the shores throw back, and how far past the edge of the terrain the map goes
const N = (v) => v.toFixed(1);

// As tideAt in constants.js. env: how much foam it has, on the crest and lying behind it
const TIDAL = /* glsl */ `
  float tideTall(float R, float age, float size) { float left = 1.0 - R / (${N(TIDE.reach)} * size); return left <= 0.0 ? 0.0 : pow(clamp(age / (size > 1.0 ? 5.0 : 1.5), 0.0, 1.0), size) * exp(-R / (1100.0 * size)) * min(1.0, left * 4.0); }
  float tide(float r, float age, float size) {
    float R = ${N(TIDE.from)} + ${N(TIDE.speed)} * age, u = (r - R) / (${N(TIDE.width)} * size); if (u > 3.0 || u < -7.0) return 0.0;
    float f = u > 0.0 ? u * 1.7 : u, b = (u + 2.3) / 1.4;
    return ${N(TIDE.high)} * size * tideTall(R, age, size) * (exp(-pow(abs(f), 2.0)) - 0.35 * exp(-pow(abs(b), 2.0)));
  }`;

// The great wave from a deep blast. It is not a thing of its own: the sea itself is lifted and pushed outwards by it, so the waves
// that were already there ride up over it and its foam lies on the water. A steep front, a long back, a trough and lower waves behind.
export const GREAT = { from: 30, speed: 27, high: 66, front: 112, back: 160, reach: 2000 };
const G = Object.fromEntries(Object.entries(GREAT).map(([k, v]) => [k, N(v)]));
export const GREAT_GLSL = /* glsl */ `
  float greatTall(float age) { float R = ${G.from} + ${G.speed} * age; return ${G.high} * smoothstep(0.0, 5.5, age) * exp(-max(0.0, R - 230.0) / 1000.0) * smoothstep(${G.reach}, ${G.reach} * 0.75, R); }
  float greatCrest(float a, float age) { float R = ${G.from} + ${G.speed} * age; return R + min(R, 600.0) * (0.030 * sin(a * 3.0 + 0.7) + 0.022 * sin(a * 7.0 + 2.0) + 0.012 * sin(a * 17.0 + 4.0)); } // never a perfect ring
  float greatBreak(float a, float age) { return smoothstep(0.34, 0.72, 0.5 + 0.24 * sin(a * 5.0 + 0.4) + 0.17 * sin(a * 12.0 + 2.0) * cos(age * 0.21) + 0.15 * sin(a * 27.0 + 1.0) * cos(age * 0.33 + 1.0)) * smoothstep(1.5, 5.0, age); } // where it is steep enough to break
  // Height, how far the water is pushed outwards, and metres ahead of the crest
  vec3 great(vec2 o, float age) {
    float r = max(length(o), 1.0), a = atan(o.y, o.x), H = greatTall(age) * (1.0 + 0.13 * sin(a * 4.0 + 1.0) + 0.09 * sin(a * 9.0 + 4.1) + 0.05 * sin(a * 21.0 + 0.6)), u = r - greatCrest(a, age), q = u > 0.0 ? u / ${G.front} : u / ${G.back};
    float f = exp(-pow(abs(q), 2.0)), in_ = smoothstep(20.0, 320.0, r), b = u / ${G.back}, x1 = (u / ${G.front} - 2.0) / 0.9, x2 = (b + 2.0) / 0.85, x3 = (b + 3.7) / 0.95, x4 = (b + 5.4) / 0.9, x5 = (b + 7.0) / 0.95;
    return vec3(H * (f - 0.10 * exp(-pow(abs(x1), 2.0)) + in_ * (-0.26 * exp(-pow(abs(x2), 2.0)) + 0.32 * exp(-pow(abs(x3), 2.0)) - 0.10 * exp(-pow(abs(x4), 2.0)) + 0.14 * exp(-pow(abs(x5), 2.0)))), H * f * (0.52 + 0.42 * greatBreak(a, age)), u); }`;
const sst = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const raw = { h: 0, push: 0 };
function greatRaw(r, a, age) { // as in the shader
  const s = Math.sin, R = GREAT.from + GREAT.speed * age, e = (v) => Math.exp(-v * v); raw.h = raw.push = 0; if (R > GREAT.reach || r > R + 460) return raw;
  const H = GREAT.high * sst(0, 5.5, age) * Math.exp(-Math.max(0, R - 230) / 1000) * (1 - sst(GREAT.reach * 0.75, GREAT.reach, R)) * (1 + 0.13 * s(a * 4 + 1) + 0.09 * s(a * 9 + 4.1) + 0.05 * s(a * 21 + 0.6));
  const u = r - R - Math.min(R, 600) * (0.03 * s(a * 3 + 0.7) + 0.022 * s(a * 7 + 2) + 0.012 * s(a * 17 + 4)), f = e(u > 0 ? u / GREAT.front : u / GREAT.back), k = sst(20, 320, r), b = u / GREAT.back;
  const breaking = sst(0.34, 0.72, 0.5 + 0.24 * s(a * 5 + 0.4) + 0.17 * s(a * 12 + 2) * Math.cos(age * 0.21) + 0.15 * s(a * 27 + 1) * Math.cos(age * 0.33 + 1)) * sst(1.5, 5, age);
  raw.h = H * (f - 0.1 * e((u / GREAT.front - 2) / 0.9) + k * (-0.26 * e((b + 2) / 0.85) + 0.32 * e((b + 3.7) / 0.95) - 0.1 * e((b + 5.4) / 0.9) + 0.14 * e((b + 7) / 0.95))); raw.push = H * f * (0.52 + 0.42 * breaking); return raw;
}

// ---- which waves there are ------------------------------------------------
const list = [], free = Array.from({ length: BLASTS }, (_, i) => i), spare = Array.from({ length: ECHOES }, (_, i) => BLASTS + i), layers = new Uint16Array(CELLS * CELLS * 4 * WAVES);
const fields = new THREE.DataArrayTexture(layers, CELLS, CELLS, WAVES); Object.assign(fields, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); fields.needsUpdate = true;
const target = new THREE.WebGLRenderTarget(8, 8, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); target.textures[1].type = THREE.UnsignedByteType;
export const waveUniforms = {
  uWaves: { value: 0 }, // how many
  uWaveAt: { value: Array.from({ length: WAVES }, () => new THREE.Vector4()) }, // where and when each began, and its size: 0 for a great wave
  uWaveTo: { value: Array.from({ length: WAVES }, () => new THREE.Vector3()) }, // its place in uFields, 1 if islands are in its way, 2 for what a shore threw back, and how strong it is: less than 1 from deep down
  uFields: { value: fields }, uSea: { value: target.textures[0] }, uCrests: { value: target.textures[1] },
  uSeaSpan: { value: new THREE.Vector4(9800, 7200, 6.4, 0) }, // width of the map and of the terrain, metres to a pixel
};
let terrain = null, greats = 0, order = 0;
// Also when the map in it has changed. The shores are looked for now, under the loading screen: it takes about 15 ms, and would otherwise hold up the frame in which the first wave comes in
export const useTerrain = (t) => { terrain = t; readyCoast(t); shoreOf(t); };
export const waves = () => list;
export const rolling = () => greats > 0; // whether a great wave is under way
export const crestOf = (w, t) => (w.size ? TIDE.from + TIDE.speed * (t - w.t0) : GREAT.from + GREAT.speed * (t - w.t0));
export const wayOf = (w, x, z) => { const o = wayTo(w.field, w.x, w.z, x, z); o.k *= w.much; return o; };
function start(x, z, size, age, much) {
  if (!free.length) drop(list.filter((w) => !w.of).reduce((a, b) => (b.end < a.end ? b : a))); // the one that is nearly over makes room
  const t0 = shared.uTime.value - age, field = terrain ? waveField(terrain, x, z) : null;
  list.push({ n: order++, x, z, size, much, t0, slot: free.pop(), field, sent: false, end: t0 + (size ? (TIDE.reach * size - TIDE.from) / TIDE.speed : (GREAT.reach - GREAT.from) / GREAT.speed) }); tell();
}
const drop = (w) => { list.splice(list.indexOf(w), 1); (w.of ? spare : free).push(w.slot); const back = list.find((q) => q.of === w); if (back) drop(back); };
function tell() {
  const u = waveUniforms; u.uWaves.value = list.length; greats = 0;
  list.forEach((w, i) => { u.uWaveAt.value[i].set(w.x, w.z, w.t0, w.size); u.uWaveTo.value[i].set(w.slot, w.sent ? (w.of ? 2 : 1) : 0, w.much); if (!w.size) greats++; });
}
export const startTide = (x, z, size = 1, age = 0, much = 1) => start(x, z, size, age, much);
export const startGreat = (x, z, age = 0, much = 1) => start(x, z, 0, age, much);
export function clearWaves() { while (list.length) drop(list[0]); tell(); }

// Every place on a shore, once, at the moment the wave runs into it: [metres the wave has come, x, z, how much of it is left, the way it runs there, 0 for a beach to 1 for a cliff]
const shores = new WeakMap(), NONE = [];
function shoreOf(t) {
  const key = t.data ?? t; if (shores.has(key)) return shores.get(key); const h = (WORLD.half * 2) / (CELLS - 1), all = [], at = (i, j) => t.heightAt(i * h - WORLD.half, j * h - WORLD.half);
  for (let j = 1; j < CELLS - 1; j++) for (let i = 1; i < CELLS - 1; i++) { if (at(i, j) > 0) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(i + a, j + b) > 0) { let lo = 0, hi = 1; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (at(i + a * m, j + b * m) > 0) hi = m; else lo = m; } const x = (i + a * lo) * h - WORLD.half, z = (j + b * lo) * h - WORLD.half; all.push([x, z, shoreAt(t, x, z)[0] / ECHO.most]); } }
  shores.set(key, all); return all;
}
export function landfalls(w, R) {
  if (!w.sent) return NONE; if (!w.shore) { w.shore = (w.of ? [] : shoreOf(terrain)).map(([x, z, steep]) => { const o = wayOf(w, x, z); return [o.r, x, z, o.k, o.x, o.z, steep]; }).sort((a, b) => a[0] - b[0]); w.met = 0; while (w.shore[w.met]?.[0] < R - 60) w.met++; }
  const from = w.met; while (w.shore[w.met]?.[0] <= R) w.met++; return from === w.met ? NONE : w.shore.slice(from, w.met);
}

// ---- how high the sea stands, for whatever floats on it ---------------------
// Short, steep peaks where waves cross: each wave has ripples running with it, and only where two sets of them meet does the water jump up. As in the map
const RIPPLE = (Math.PI * 2) / CHOP.long, PACE = Math.sqrt(9.8 * RIPPLE);
const chop = (c1, c2, most) => { const v = most > 0.2 ? (CHOP.high * (c1 * c1 - c2) * 0.5) / most : 0; return v / (1 + Math.abs(v) / CHOP.most); };
const steepness = (w, r, age) => { const gone = crestOf(w, w.t0 + age) - r; return (w.size ? TIDE.high * w.size * Math.max(0, tallAt(crestOf(w, w.t0 + age), age, w.size)) : GREAT.high * 0.45 * sst(0, 5.5, age) * Math.exp(-Math.max(0, r + gone - 230) / 1000)) * (gone > 0 ? Math.exp(-gone / 130) : Math.exp(-((gone / 45) ** 2))); };
const tallAt = (R, age, size) => { const left = 1 - R / (TIDE.reach * size); return left <= 0 ? 0 : Math.min(1, age / (size > 1 ? 5 : 1.5)) ** size * Math.exp(-R / (1100 * size)) * Math.min(1, left * 4); };
const sum = { h: 0, g: 0, x: 0, z: 0 };
function swellRaw(x, z, t) {
  let most = 0, up = 0, down = 0, gMost = 0, gUp = 0, gDown = 0, px = 0, pz = 0, pMost = 0, pUp = 0, c1 = 0, c2 = 0, cMost = 0;
  for (const w of list) {
    const age = t - w.t0; if (age <= 0 || t > w.end) continue; { const dx = x - w.x, dz = z - w.z, front = crestOf(w, t) + 460; if (dx * dx + dz * dz > front * front) continue; } /* it has not come this far, and the way round an island is only longer */ const o = wayOf(w, x, z); let h;
    if (w.size) h = tideAt(o.r, age, w.size) * o.k;
    else { const g = greatRaw(o.r, Math.atan2(z - w.z, x - w.x), age), p = g.push * o.k; h = g.h * o.k; gMost = Math.max(gMost, h); if (h > 0) gUp += h; else gDown += h; px += o.x * p; pz += o.z * p; pUp += p; pMost = Math.max(pMost, p); }
    most = Math.max(most, h); if (h > 0) up += h; else down += h;
    { const e = steepness(w, o.r, age) * o.k, c = e * Math.cos(o.r * RIPPLE - t * PACE); c1 += c; c2 += c * c; cMost = Math.max(cMost, e); }
  }
  const k = pUp > pMost ? merged(pMost, pUp) / pUp : 1; sum.h = merged(most, up) + down + chop(c1, c2, cMost); sum.g = merged(gMost, gUp) + gDown; sum.x = px * k; sum.z = pz * k; return sum;
}
const swell = { h: 0, g: 0, x: 0, z: 0 };
// h: how high all of them lift the sea at x, z, g: the great ones alone, x, z: how far they have carried the water that is there now
export function swellAt(x, z, t) {
  if (!list.length) { swell.h = swell.g = swell.x = swell.z = 0; return swell; }
  let s = swellRaw(x, z, t); if (greats) for (let i = 0, wx = 0, wz = 0; i < 4 && Math.abs(s.x - wx) + Math.abs(s.z - wz) > 0.005; i++) { wx = s.x; wz = s.z; s = swellRaw(x - wx, z - wz, t); } /* done once it no longer moves */ return Object.assign(swell, s); // the water that is there now came from nearer in
}
// The great waves alone. push: how far they have carried the water, along x, z; lift: 0 to 1
export function greatAt(x, z, t) {
  const s = greats ? swellAt(x, z, t) : null, push = s ? Math.hypot(s.x, s.z) : 0; return { h: s?.g ?? 0, push, x: push ? s.x / push : 0, z: push ? s.z / push : 0, lift: s ? Math.min(1, Math.max(0, s.g / GREAT.high)) : 0 };
}

// ---- the map ----------------------------------------------------------------
const LIST_GLSL = `const int WAVES = ${WAVES}; uniform int uWaves; uniform vec4 uWaveAt[WAVES], uSeaSpan; uniform vec3 uWaveTo[WAVES]; uniform highp sampler2DArray uFields;
  // How a wave gets to p: metres longer than the straight line, how much of it is left, and the way it runs there
  vec4 wayTo(int i, vec2 p) { vec2 o = p - uWaveAt[i].xy; vec4 F = vec4(0.0, 1.0, o / max(length(o), 1.0)); if (uWaveTo[i].y > 0.5) { vec4 T = textureLod(uFields, vec3((p / uSeaSpan.y + 0.5) * ${N(CELLS - 1)} / ${N(CELLS)} + ${(0.5 / CELLS).toFixed(6)}, uWaveTo[i].x), 0.0); F = vec4(T.xy, T.zw / max(length(T.zw), 0.05)); } F.y *= uWaveTo[i].z; return F; }`;
// For anything that has to know where the sea is. swell: how high it stands where the water that belongs at p is, how far that has been carried, and how much of a great wave it is
export const SWELL_GLSL = `uniform sampler2D uSea; uniform vec4 uSeaSpan; uniform int uWaves; vec4 swell(vec2 p) { return textureLod(uSea, p / uSeaSpan.x + 0.5, 0.0); }`;
// For smoke and mist that stand on the sea, after SWELL_GLSL: 0 under water to 1 a little above it, so that they thin out where a wave runs through them instead of being cut
export const AFLOAT_GLSL = 'float afloat(vec3 w) { if (w.y > 95.0) return 1.0; float h = 0.0; if (uWaves > 0) { vec4 M = swell(w.xz); M = swell(w.xz - M.yz); h = swell(w.xz - M.yz).x; } return smoothstep(-2.0, 11.0, w.y - h); }';
export const seaUniforms = Object.fromEntries(['uWaves', 'uSea', 'uSeaSpan'].map((k) => [k, waveUniforms[k]]));
// For the sea itself, after SWELL_GLSL: what makes foam there. crests: which tidal wave rules there and how clearly, then the same for the great waves
export const CREST_GLSL = `${LIST_GLSL.replace(', uSeaSpan', '').replace('uniform int uWaves; ', '')} ${TIDAL} ${GREAT_GLSL} uniform sampler2D uCrests;
  vec4 crests(vec2 p) { vec2 at = clamp(p / uSeaSpan.x + 0.5, 0.0, 1.0); ivec2 s = textureSize(uCrests, 0); vec4 a = texelFetch(uCrests, min(ivec2(at * vec2(s)), s - 1), 0), b = textureLod(uCrests, at, 0.0); return vec4(floor(a.x * 255.0 + 0.5), b.y, floor(a.z * 255.0 + 0.5), b.w); }`;
const painter = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uTime: { value: 0 }, ...waveUniforms, uSea: { value: null }, uCrests: { value: null } },
  vertexShader: 'out vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `in vec2 vAt; layout(location = 0) out vec4 oSea; layout(location = 1) out vec4 oCrests; uniform float uTime; ${LIST_GLSL} ${TIDAL} ${GREAT_GLSL}
    float both(float most, float all) { return most <= 0.0 ? 0.0 : most * (1.0 + ${MERGE.toFixed(2)} * (1.0 - exp(-(all - most) / (${MERGE.toFixed(2)} * most)))); } // as merged() in the rules
    void main() {
      vec2 p = vAt * uSeaSpan.x * 0.5, push = vec2(0.0), best = vec2(0.0), next = vec2(0.0), id = vec2(0.0); vec3 H = vec3(0.0), L = vec3(0.0), P = vec3(0.0), C = vec3(0.0); // each the highest, the sum of what is up, the sum of what is down. C: the ripples, see chop()
      for (int i = 0; i < WAVES; i++) {
        if (i >= uWaves) break; vec4 A = uWaveAt[i]; vec2 o = p - A.xy; float r = max(length(o), 1.0), age = uTime - A.z, h, env; if (age <= 0.0) continue; bool isTide = A.w > 0.0;
        float R = isTide ? ${N(TIDE.from)} + ${N(TIDE.speed)} * age : ${G.from} + ${G.speed} * age; if (r > R + (isTide ? ${N(TIDE.width * 3)} * A.w : 460.0)) continue; // it has not got here yet
        vec4 F = wayTo(i, p); float w = r + F.x, gone = R - w;
        if (isTide) { h = tide(w, age, A.w) * F.y; env = tideTall(R, age, A.w) * F.y * (gone > 0.0 ? exp(-gone / 260.0) : exp(-pow(abs(gone / (30.0 * A.w)), 2.0))); if (env > best.x) { next.x = best.x; best.x = env; id.x = float(i + 1); } else next.x = max(next.x, env); }
        else { vec3 g = great(o * (w / r), age); h = g.x * F.y; float q = g.y * F.y; push += F.zw * q; P = vec3(max(P.x, q), P.y + q, 0.0); L = vec3(max(L.x, h), L.y + max(h, 0.0), L.z + min(h, 0.0)); env = greatTall(age) / ${G.high} * F.y * (g.z < 0.0 ? exp(g.z / 210.0) : exp(-pow(abs(g.z / 70.0), 2.0))); if (env > best.y) { next.y = best.y; best.y = env; id.y = float(i + 1); } else next.y = max(next.y, env); }
        H = vec3(max(H.x, h), H.y + max(h, 0.0), H.z + min(h, 0.0));
        float e = F.y * (isTide ? ${N(TIDE.high)} * A.w * tideTall(R, age, A.w) : ${N(GREAT.high * 0.45)} * smoothstep(0.0, 5.5, age) * exp(-max(0.0, R - 230.0) / 1000.0)) * (gone > 0.0 ? exp(-gone / 130.0) : exp(-pow(abs(gone / 45.0), 2.0))), c = e * cos(w * ${RIPPLE.toFixed(6)} - uTime * ${PACE.toFixed(6)}); C = vec3(C.x + c, C.y + c * c, max(C.z, e));
      }
      float edge = smoothstep(1.0, 0.94, max(abs(vAt.x), abs(vAt.y))); vec2 sure = (best - next) / max(best, 1e-4);
      float chop = C.z > 0.2 ? ${CHOP.high.toFixed(2)} * (C.x * C.x - C.y) * 0.5 / C.z : 0.0; chop /= 1.0 + abs(chop) / ${N(CHOP.most)};
      oSea = vec4(both(H.x, H.y) + H.z + chop, push * (P.y > P.x ? both(P.x, P.y) / P.y : 1.0), (both(L.x, L.y) + L.z) / ${G.high}) * edge; oCrests = vec4(id.x / 255.0, sure.x, id.y / 255.0, sure.y);
    }`,
});
const scene = new THREE.Scene(), eye = new THREE.Camera(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), painter); sheet.frustumCulled = false; scene.add(sheet);
function send(w) { // its field to the graphics card
  const from = CELLS * CELLS * 4 * w.slot, d = w.field.data; for (let i = 0; i < d.length; i++) layers[from + i] = THREE.DataUtils.toHalfFloat(d[i]); fields.addLayerUpdate(w.slot); fields.needsUpdate = true; w.sent = true;
}
function paint(renderer) { const was = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(was); renderer.autoClear = clear; }
// Once a frame. Works out a little more of how the newest wave gets round the islands
export function moveWaves(time) {
  const over = list.filter((w) => time > w.end); for (const w of over) drop(w);
  const wait = list.filter((w) => w.field && !w.sent), some = wait.slice(0, Math.ceil(wait.length / 3)); // more at a time when many went off together
  for (const w of some) if (w.field.done) send(w); else w.field.step(1500);
  // What the shores throw back comes last. It is a wave like the others, with the blast it came from in `of`
  const next = wait.length ? null : list.find((w) => w.field && !w.of && w.echo !== null && !w.back);
  if (next) { echoStep(terrain, next, list.filter((w) => w.echo).length, 1500); if (next.echo?.done && spare.length) { const { x, z, size, much, t0, end } = next, w = (next.back = { n: order++, x, z, size, much, t0, end, slot: spare.pop(), field: next.echo, sent: false, of: next, echo: null }); send(w); list.push(w); } }
  if (over.length || some.length || next?.back) tell();
}
// Before the sea is drawn. sharp: 1, or less on a slow computer
export function drawWaves(renderer, time, sharp = 1) {
  closeNet(greats > 0 || shared.uDeeps.value > 0); if (!list.length) return;
  const span = (WORLD.half + BEYOND) * 2, size = Math.min(2048, Math.round((span / 6.4) * sharp)); if (target.width !== size) target.setSize(size, size);
  waveUniforms.uSeaSpan.value.set(span, WORLD.half * 2, span / size, 0); painter.uniforms.uTime.value = time; paint(renderer);
}
export async function warmWaves(renderer) { await renderer.compileAsync(scene, eye); if (!list.length) { target.setSize(16, 16); paint(renderer); } }
