// A nuclear blast deep under water, and the implosion that follows it. There are two kinds to choose from: a dome of pale light, and
// a clear hollow of air behind a wall of rippled water.
//   Light comes first, enough to dazzle anyone near it. The hollow swells, and near the sea floor it is a dome that follows the
//   ground and drives a bank of silt ahead of it. The sea presses back, and it falls in on itself. There is no second flash, only a
//   faint glow. A plume of silt is left on the floor and one thick plume climbs to the surface, shrinking as it goes, where it breaks out in a huge
//   column of water and a wave that runs outwards.
// Everything here is worked out from one number, the seconds since it went off. Nothing is drawn when there is no blast.
// A nuclear torpedo makes a smaller one: the same thing drawn `size` times as big, and quicker by the root of that, as small things are. One that
// goes off so near the surface that the hollow would reach it blows straight out through it.
// The deeper it was, the less of it breaks the surface: everything seen from above is drawn `share` times as big, see surfaceShare in constants.js.
import * as THREE from 'three';
import { seenPast } from './insight.js';
import { SUN, shared, daylight, DEEPS, HIGH_AIR, GREAT, GREAT_GLSL, greatAt, startGreat, startTide, waveHeight, SWELL_GLSL, AFLOAT_GLSL, seaUniforms } from './water.js';
import { billows, soft, farFirst } from './nuclear.js';
import { coarse, coarseness, crowded } from './coarse.js';
import { createFront } from './shockfront.js';
import { DEEPPACE, NUKETORP, TIDE, VENT, plumeLeft, surfaceShare, vents } from '../sim/constants.js';

export const DEEP = { radius: 200, swell: 6.25, last: 82, blinding: 700, dazzle: 3000, reach: 600, plain: 900, faint: 1700, unseen: 2400 }; // metres the hollow reaches, seconds until it has fallen in, seconds in all, metres within which the screen goes white all over, metres beyond which it does not, metres within which it does harm. Under water: metres beyond which it is drawn more coarsely, begins to fade, and is not drawn at all
const K = DEEP.radius / 130, C = 5, PACE = C / DEEP.swell, SHOCK = 420, // it is all worked out for a hollow of 130 m that takes 5 s, then drawn K times bigger and PACE times as fast
  clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)); // SHOCK: metres a second, a quarter of the real thing, so that it can be seen

// How white the screen goes, by distance
export const dazzleAt = (d) => 1 - soft(DEEP.blinding, DEEP.dazzle, d) ** 0.8;

// The size of the cavity: the fifth-power law on the way out, and the same thing backwards on the way in
export const cavityAt = (t) => (t <= 0 || t >= C ? 0 : 130 * (1 - (2 * t / C - 1) ** 2) ** 0.42);
// The foam that is left: out fast, held back by the sea, then slowly wider
const frothAt = (s) => (s <= 0 ? 0 : 62 * (1 - Math.exp(-s / 0.3)) - 13 * Math.exp(-(((s - 1.5) / 0.55) ** 2)) + 34 * (1 - Math.exp(-s / 6)));
// What the water has been pushed aside by, for everything that drifts in it
const pushAt = (t) => (t < C ? cavityAt(t) : 0.55 * frothAt(t - C));
// How bright it is, 1 being enough to light the whole canyon
export function lightAt(t, kind) {
  if (t < 0) return 0; const s = t - C;
  const first = 5 * Math.exp(-t / 0.16) + 1.5 * Math.exp(-t / 0.75);
  const steam = (kind === 'clear' ? 1.0 * Math.exp(-t / 9) : 1.5 * Math.exp(-t / 3.4)) * (s > 0 ? Math.exp(-s / 1.6) : 1), ember = s > -0.4 ? 0.2 * soft(-0.4, 0.5, s) * Math.exp(-Math.max(0, s) / 2.6) : 0; // the last of the heat, and the faint glow of it being squeezed
  return first + steam + ember;
}

// How big this blast is drawn. K: metres to one metre of the script for what lies round the hollow, uF: the same for what is worked out in metres already
let scaleK = { value: K }, scaleF = { value: 1 }, scaleTop = { value: 1 }; // of the one that is being made, like groundMap
const SCALE = 'uniform float K;', SIZE = 'uniform float uF;';
const BOX = /* glsl */ `${SCALE} uniform vec3 uAt; uniform float uBound; out vec3 vRay;
  void main() { vec3 c = (viewMatrix * vec4(uAt, 1.0)).xyz; float r = uBound * K * 1.12;
    vec3 v = length(c) < r * 1.35 ? vec3(position.xy * 4.0, -2.0) : vec3(c.xy + position.xy * r * 1.45, c.z);
    vRay = transpose(mat3(viewMatrix)) * v; gl_Position = projectionMatrix * vec4(v, 1.0); }`;
const WATER = /* glsl */ `
  const vec3 SOAK = vec3(0.0042, 0.0011, 0.0007); // how fast sea water swallows red, green and blue, per metre
  // Seen from far off, metres away: the murk takes k of it a metre at first, but it is so bright and so big that it still shows a long way out
  float murk(float m, float k) { return exp(-k * (clamp(m - 90.0, 0.0, 510.0) + 0.28 * max(m - 600.0, 0.0))); }
  float inSight(float m) { return 1.0 - smoothstep(${DEEP.faint.toFixed(1)}, ${DEEP.unseen.toFixed(1)}, m); }
  vec3 through(float d) { return exp(-SOAK * d); }
  vec3 clip(vec3 c) { return 1.0 - exp(-c * 1.25); }
  vec3 heat(float h) { return vec3(0.42, 0.86, 1.0) * h + vec3(1.0, 0.95, 0.9) * h * h * 1.6; }`;
const DEPTH = /* glsl */ `void place(vec3 w) { vec4 c = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0); }`;

// The ground around the blast, as a small map of heights measured from the blast itself. Everything below stands on it.
const EXT = 800, CELLS = 160;
let groundMap = { value: null }; // of the one that is being made: each blast has its own
function surveyGround(terrain, at, groundMap) {
  const a = groundMap.value?.image.data ?? new Uint16Array(CELLS * CELLS);
  for (let j = 0, i = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++, i++) a[i] = THREE.DataUtils.toHalfFloat((terrain ? terrain.heightAt(at.x + ((k + 0.5) / CELLS * 2 - 1) * EXT, at.z + ((j + 0.5) / CELLS * 2 - 1) * EXT) : -2000) - at.y);
  if (!groundMap.value) { const t = (groundMap.value = new THREE.DataTexture(a, CELLS, CELLS, THREE.RedFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; }
  groundMap.value.needsUpdate = true;
}
const GROUND = /* glsl */ `${SCALE} uniform sampler2D uGround; float ground(vec2 p) { return texture(uGround, p * K / ${(2 * EXT).toFixed(1)} + 0.5).r / K; }`;
const grain = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';

// The hollow that the blast makes. In open water it is a sphere. Near the floor it is a dome: its height is measured from the
// ground under it, so it rides up over ridges and sinks into hollows, and its foot runs ahead along the floor.
const BODY = /* glsl */ `
  uniform sampler3D uLumps; uniform vec3 uAt, uFog; uniform float uR, uAge, uRough, uHug, uFoot, uL, uHeat; uniform mat4 projectionMatrix; ${GROUND}
  float bumps(vec3 d) { return texture(uLumps, d * 0.46 + 0.13).r * 0.62 + texture(uLumps, d * 1.25 + 0.4).r * 0.27 + texture(uLumps, d * 2.6 + 0.7).r * 0.11; }
  vec3 drape(vec3 p, float above) { return vec3(p.x, p.y - uHug * 0.85 * (ground(p.xz) - uFoot) * exp(-max(above, 0.0) / (uR * 0.7)), p.z); }
  float wall(vec3 p) { float above = p.y - ground(p.xz); vec3 q = drape(p, above); float r = max(length(q), 0.01);
    return r - uR * (1.0 + uRough * (bumps(q / r) - 0.6) * 1.9) - uHug * uR * 0.15 * exp(-max(above, 0.0) / (uR * 0.09)); }
  vec3 normal(vec3 p) { float e = uR * 0.02; vec2 h = vec2(e, -e); return normalize(h.xyy * wall(p + h.xyy) + h.yyx * wall(p + h.yyx) + h.yxy * wall(p + h.yxy) + h.xxx * wall(p + h.xxx)); }
  // Where the line of sight goes in, and the far side of it. False if it misses
  bool enter(vec3 eye, vec3 ray, out float t, out float to) {
    float top = uR * (1.16 + uRough) + uHug * 45.0, b = dot(eye, ray), q = b * b - dot(eye, eye) + top * top; if (q <= 0.0) return false; q = sqrt(q); t = max(-b - q, 0.0); to = -b + q; if (to <= 0.0) return false;
    for (int i = 0; i < 64; i++) { float d = wall(eye + ray * t); if (d < uR * 0.004) return true; t += max(d * 0.6, uR * 0.003); if (t > to) return false; }
    return false; }`;
const bodyUniforms = (more) => ({ K: scaleK, uAt: { value: new THREE.Vector3() }, uBound: { value: 1 }, uLumps: { value: billows() }, uFog: shared.uFog, uGround: groundMap, uR: { value: 1 }, uAge: { value: 0 }, uRough: { value: 0.1 }, uHug: { value: 0 }, uFoot: { value: -999 }, uL: { value: 0 }, uHeat: { value: 0 }, ...more });

// The first kind: a dome of pale light. A blinding heart low down, streaks raked outwards from it, and a thin bright shell.
const brightMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, premultipliedAlpha: true, glslVersion: THREE.GLSL3, uniforms: bodyUniforms({ uShell: { value: 1 }, uGlow: { value: 1 }, uThin: { value: 0 } }), vertexShader: BOX,
  fragmentShader: /* glsl */ `
    precision highp sampler3D; in vec3 vRay; out vec4 outColor; uniform float uShell, uGlow, uThin; ${BODY} ${WATER} ${DEPTH}
    vec3 tint(float h) { return mix(mix(vec3(0.10, 0.30, 0.46), vec3(0.66, 0.86, 0.96), smoothstep(0.0, 0.42, h)), vec3(1.0, 0.985, 0.955), smoothstep(0.32, 0.95, h)); }
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / K; float t, to; if (!enter(eye, ray, t, to)) discard; float t0 = t;
      const float N = 46.0; float ds = min(to - t, uR * 2.5) / N, left = 1.0; vec3 sum = vec3(0.0); t += ds * ${grain};
      for (float i = 0.0; i < N; i++) { vec3 p = eye + ray * t; float g = ground(p.xz), above = p.y - g; if (above < 0.0 || t > to) break;
        float d = wall(p) / uR; if (d < 0.0) {
          vec3 q = drape(p, above); q.y -= uHug * uR * 0.05; float r = length(q) / uR; vec3 dir = q / max(length(q), 0.01); 
          // Streaks: the same pattern all the way out along each line from the heart, so that everything rakes outwards
          float s = texture(uLumps, dir * 1.35 + vec3(0.0, r * 0.16 - uAge * 0.03, 0.0)).r * 0.55 + texture(uLumps, dir * 3.7 + r * 0.22 - uAge * 0.05).r * 0.30 + texture(uLumps, dir * 7.0 + r * 0.3).r * 0.15, st = smoothstep(0.46, 0.80, s);
          float edge = smoothstep(-0.13, -0.02, d) * (0.15 + 1.9 * st), low = uHug * exp(-above / (uR * 0.20)), heart = exp(-pow(abs(r), 2.0) * 7.5);
          float dark = low * smoothstep(0.60, 0.40, texture(uLumps, vec3(dir.x, 0.35 + r * 0.15, dir.z) * 1.9).r) * smoothstep(0.22, 0.5, r); // silt torn up between the streaks
          float e = heart * uHeat * 3.6 + uGlow * (0.03 + 1.75 * st * st) * exp(-r * 1.0) * 1.5 + edge * uShell * 1.5; e *= 1.0 - 0.92 * dark;
          float k = ds / uR; sum += left * tint(heart * uHeat * 1.1 + st * uGlow * 0.55 * (1.15 - r) + edge * uShell * 0.42) * e * k * 2.6 + left * dark * k * vec3(0.10, 0.13, 0.15) * (uGlow + 0.2);
          left *= exp(-k * ((0.35 + 1.5 * st) * (1.0 - uThin * 0.75) + edge * 2.2 + dark * 7.0 + heart * uHeat * 2.0));
        } t += ds; }
      vec3 col = (1.0 - exp(-sum * 0.95)) * through(max(t0 - 60.0, 0.0) * 0.4) * exp(-max(t0 - 350.0, 0.0) * 0.0014); place(cameraPosition + ray * max(t0, 1.5) * K);
      outColor = vec4(col + uFog * (1.0 - left) * (1.0 - exp(-t0 * 0.0022)), 1.0 - left) * exp(-pow(t0 / 900.0, 4.0));
    }`,
});

// The second kind: a clear hollow with nothing in it but air. Its wall is water, rippled like old glass, so what is behind and inside
// is seen bent. Patches of mist hang on the inside of the wall and take the light.
const clearMaterial = (behind) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: bodyUniforms({ uBehind: behind, uRipple: { value: 0 }, uMist: { value: 1 }, uDense: { value: 0 } }), vertexShader: BOX,
  fragmentShader: /* glsl */ `
    precision highp sampler3D; in vec3 vRay; out vec4 outColor; uniform sampler2D uBehind; uniform float uRipple, uMist, uDense; ${BODY} ${WATER} ${DEPTH}
    float fine(vec3 p) { return texture(uLumps, p * 1.9).r * 0.62 + texture(uLumps, p * 4.6 + 0.3).r * 0.38; }
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / K; float t, to; if (!enter(eye, ray, t, to)) discard; float t0 = t; bool within = t0 < 0.01;
      vec3 p0 = eye + ray * t, d0 = normalize(p0), N = normal(p0); float c = clamp(-dot(N, ray), 0.0, 1.0);
      vec2 rip = vec2(fine(d0 + vec3(0.0, uAge * 0.012, 0.0)) - fine(d0 + vec3(0.012, uAge * 0.012, 0.0)), fine(d0 + vec3(0.0, uAge * 0.012, 0.0)) - fine(d0 + vec3(0.0, 0.012 + uAge * 0.012, 0.0))) * (within ? 0.0 : uRipple);
      vec3 side = normalize(cross(ray, vec3(0.0, 1.0, 0.0))), up = cross(side, ray), bend = (side * rip.x + up * rip.y);
      vec3 in_ = normalize(ray + bend * 1.1 + (within ? vec3(0.0) : N * 0.10 * (1.0 - c)));
      const float M = 34.0; float ds = min(to - t0, uR * 2.4) / M, left = 1.0, chord = 0.0; vec3 sum = vec3(0.0); t = ds * ${grain};
      for (float i = 0.0; i < M; i++) { vec3 p = p0 + in_ * t; float above = p.y - ground(p.xz); if (above < 0.0 || t0 + t > to) break;
        float d = wall(p) / uR; if (d < 0.0) { chord += ds;
          vec3 s = p / uR, w = vec3(texture(uLumps, s * 0.5 + 0.2).r, texture(uLumps, s * 0.5 + 0.6).r, 0.3) * 0.22; // the mist is stirred, so that it does not look like balls
          float m = texture(uLumps, s * 0.36 + w + vec3(0.1, uAge * 0.012, 0.0)).r * 0.60 + texture(uLumps, s * 0.95 + w * 2.0 - uAge * 0.01).r * 0.27 + texture(uLumps, s * 2.9 + w * 3.0).r * 0.13;
          float skin = smoothstep(-0.52, -0.06, d), k = smoothstep(0.675 - 0.27 * uDense, 0.91 - 0.12 * uDense, m + 0.10 * skin) * (0.15 + 0.85 * skin) * uMist;
          float o = 1.0 - exp(-k * ds / uR * 7.5), light = uL * (0.32 + 1.0 * smoothstep(0.62, 0.92, m)) + 0.03;
          sum += left * o * mix(vec3(0.16, 0.58, 0.66), vec3(0.80, 0.93, 0.95), smoothstep(0.58, 0.90, m)) * light * 1.5; left *= 1.0 - o;
        } t += ds; if (left < 0.03) break; }
      float deep = chord / uR, soft_ = within ? 1.0 : smoothstep(0.0, 0.35, deep); vec2 size = vec2(textureSize(uBehind, 0)), uv = gl_FragCoord.xy / size;
      vec2 shift = (vec2(rip.x, rip.y) * 0.16 - (viewMatrix * vec4(N, 0.0)).xy * (within ? 0.0 : 0.035) * (1.0 - c * 0.5)) * soft_;
      vec3 back = texture(uBehind, clamp(uv + shift, 0.002, 0.998)).rgb;
      // Air is clear: what stands behind it or on the dry floor is only washed with the light inside
      vec3 air = vec3(0.05, 0.34, 0.43) * uL * (1.0 - exp(-deep * 0.75)) * (0.75 + 0.8 * exp(-dot(p0, p0) / (uR * uR) * 0.4) * (0.5 + 0.5 * clamp(0.6 - d0.y, 0.0, 1.0)));
      vec3 col = back * (0.90 + 0.5 * uL * soft_) + air; col = col * left + sum;
      if (!within) { float limb = pow(1.0 - c, 3.0) * smoothstep(0.0, 0.10, deep), glint = pow(max(0.0, 0.5 + 6.0 * rip.x + 5.0 * rip.y), 6.0) * uRipple; // the wall itself
        col += vec3(0.10, 0.42, 0.55) * uL * (limb * 0.55 + min(glint, 1.5) * 0.10 * (0.3 + deep)); col *= 1.0 - 0.35 * uRipple * smoothstep(0.75, 0.15, c) * smoothstep(0.0, 0.5, deep); }
      col += vec3(0.75, 0.95, 1.0) * uHeat * exp(-dot(p0 - ray * dot(p0, ray), p0 - ray * dot(p0, ray)) / (uR * uR) * 2.2);
      vec3 haze = through(max(t0 - 60.0, 0.0)); col = clip(col * 1.05) * mix(vec3(1.0), haze, 0.45) * exp(-clamp(t0 - 350.0, 0.0, 250.0) * 0.0014);
      col = mix(col, back * 1.1 + vec3(0.06, 0.24, 0.28) * (0.25 + min(uL, 1.0)) * (0.35 + 1.6 * dot(col, vec3(0.333))), 0.85 * smoothstep(550.0, 1300.0, t0 * K)); // from far off, a pale shape in the water, never darker than what is behind it
      col = mix(back, col, soft_ * inSight(t0 * K)); place(cameraPosition + ray * max(t0, 1.5) * K); outColor = vec4(col, 1.0);
    }`,
});

// Silt blown off the floor: a rolling bank that runs ahead of the blast, over the ground as it lies, is dragged back in, and is then
// drawn up in a plume by the water that rises from the middle. uPart: 0 what is behind the hollow, 1 what is in front, 2 all of it.
const siltMaterial = (part) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, premultipliedAlpha: true, glslVersion: THREE.GLSL3,
  uniforms: { K: scaleK, uAt: { value: new THREE.Vector3() }, uBound: { value: 1 }, uLumps: { value: billows() }, uFog: shared.uFog, uGround: groundMap, uFoot: { value: 0 }, uRing: { value: new THREE.Vector4(1, 1, 1, 0) }, uPlume: { value: new THREE.Vector4(1, 0, 1, 0) }, uTop: { value: new THREE.Vector2(0, 1) }, uL: { value: 0 }, uLampY: { value: 0 }, uHole: { value: 0 }, uCore: { value: new THREE.Vector2() }, uAmount: { value: 1 }, uPart: { value: part }, uFade: { value: 1 } },
  vertexShader: BOX,
  fragmentShader: /* glsl */ `
    precision highp sampler3D; in vec3 vRay; out vec4 outColor; uniform sampler3D uLumps; uniform vec3 uAt, uFog; uniform vec4 uRing, uPlume; uniform vec2 uTop, uCore; uniform float uBound, uFoot, uHole, uL, uLampY, uAmount, uPart, uFade; uniform mat4 projectionMatrix; ${GROUND} ${WATER} ${DEPTH}
    // uRing: radius, breadth, height, how far it has rolled. uPlume: width of the stem, height, radius of the head, how far it has risen
    vec2 silt(vec3 p, bool sharp) {
      float above = p.y - ground(p.xz), r = length(p.xz); if (above < -3.0) return vec2(1.0, 0.0); vec2 dir = p.xz / max(r, 0.01);
      vec3 q = (vec3(p.x, above * 0.95, p.z) - vec3(dir * uRing.w, 0.0).xzy) / 70.0; float n = texture(uLumps, q).r * 0.60 + texture(uLumps, q * 2.7 + 0.2).r * 0.27 + (sharp ? texture(uLumps, q * 7.0 + 0.5).r : 0.5) * 0.13;
      float side = (r - uRing.x) / uRing.y; side = side < 0.0 ? side * 0.42 : side; float bank = 1.0 - length(vec2(side, max(above, 0.0) / (uRing.z * (0.35 + 1.25 * texture(uLumps, vec3(dir * 0.55, 0.4 + uRing.x * 0.0012)).r)))) + (n - 0.62) * 1.9; if (uHole > 1.0) bank -= 3.0 * (1.0 - smoothstep(uHole * 0.94, uHole * 1.06, length(vec3(p.x, above, p.z)) + (n - 0.6) * uHole * 0.12)); float d = bank;
      if (uPlume.y > 0.0) { float y = p.y - uFoot; vec3 s = vec3(p.x, p.y - uPlume.w, p.z) / 62.0; float m = texture(uLumps, s).r * 0.62 + texture(uLumps, s * 2.6 + 0.1).r * 0.26 + (sharp ? texture(uLumps, s * 6.5).r : 0.5) * 0.12;
        float wide = uPlume.x * (0.72 + 1.5 * exp(-max(y, 0.0) / (uPlume.x * 0.9)) + 0.25 * y / uPlume.y), stem = min(1.0 - r / wide, (uPlume.y - y) / uPlume.x), head = 1.0 - length(vec3(p.x, (y - uPlume.y) * 1.35, p.z)) / uPlume.z, k = max(stem, head) + (m - 0.62) * 1.8 - 2.6 * (1.0 - smoothstep(0.0, 22.0, uPlume.y)); if (k > d) { d = k; n = m; } }
      if (uCore.y > 1.0) d -= 3.0 * (1.0 - smoothstep(0.72, 1.22, length(vec3(p.x, p.y - uCore.x, p.z)) / uCore.y + (n - 0.6) * 0.5)); // uCore: how high the plume is and how big. It stands inside the silt and pushes it aside
      return vec2(clamp(d * 1.9, 0.0, 1.0) * uAmount * smoothstep(uTop.y, uTop.y - 45.0, p.y + (n - 0.6) * 60.0), n); // thins out towards the top of the box it is drawn in
    }
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / K; float b = dot(eye.xz, ray.xz), a = dot(ray.xz, ray.xz), q = b * b - a * (dot(eye.xz, eye.xz) - uBound * uBound); if (q <= 0.0) discard; q = sqrt(q);
      float from = max((-b - q) / a, 0.0), to = (-b + q) / a, y0 = (uTop.x - eye.y) / ray.y, y1 = (uTop.y - eye.y) / ray.y; from = max(from, min(y0, y1)); to = min(to, max(y0, y1)); float mid = -b / a; if (uPart < 0.5) from = max(from, mid); else if (uPart < 1.5) to = min(to, mid); if (to <= from) discard;
      float N = length(eye) * K > ${DEEP.plain.toFixed(1)} ? 34.0 : 58.0, ds = max((to - from) / N, 1.6), t = from + ds * ${grain}, left = 1.0, front = -1.0; vec3 sum = vec3(0.0), lamp = vec3(0.0, uLampY, 0.0);
      for (float i = 0.0; i < N; i++) { if (t > to) break; vec3 p = eye + ray * t; if (p.y - ground(p.xz) < -2.0) break; vec2 f = silt(p, true);
        if (f.x > 0.01) { vec3 L = lamp - p; float r = length(L); L /= r; float shade = silt(p + L * 11.0, false).x * 0.6 + silt(p + L * 30.0, false).x * 0.4, near = uL * 1.5 / (1.0 + r * r / 24000.0);
          vec3 col = vec3(0.73, 0.60, 0.49) * (vec3(0.80, 0.94, 1.0) * near * exp(-shade * 2.4) * (0.45 + 0.9 * f.y) + vec3(0.17, 0.205, 0.215) * smoothstep(0.30, 0.95, f.y) * (0.18 + 0.82 * exp(-silt(p + vec3(-5.0, 11.0, 3.0), false).x * 1.3 - silt(p + vec3(-12.0, 27.0, 8.0), false).x * 1.5)) * 1.25 * (1.0 + 0.5 * clamp((p.y - uFoot) / 90.0, 0.0, 1.0)));
          float o = 1.0 - exp(-f.x * ds * 0.11); sum += col * o * left; left *= 1.0 - o; if (front < 0.0 && left < 0.7) front = t; if (left < 0.02) break; }
        t += ds; }
      float o = 1.0 - left; if (o < 0.004) discard; float d = front > 0.0 ? front : mix(from, to, 0.5); place(cameraPosition + ray * max(d - 1.0, 1.0) * K); float dim = exp(-(min(d, 390.0) + 0.28 * max(d - 390.0, 0.0)) * 0.0016);
      outColor = vec4(((1.0 - exp(-sum * 1.5)) * through(max(d - 60.0, 0.0) * 0.4) * dim + uFog * o * (1.0 - dim)) , o) * uFade * (1.0 - smoothstep(1050.0, 1700.0, d * K));
    }`,
});

// Where it breaks the surface: a column of water flung up in ridged jets that spread like a fan, and round its foot a wall of sea that
// runs outwards with its crest toppling over. When the wall has fallen, the wave goes on (see startTide in water.js).
// ---- Above the water ----
// Water that is thrown up slows down in the air and then falls. Everything here follows the same rule: a drop that leaves the sea at
// V metres a second is V x reach(e) - fall metres up, e seconds later. So the lumps in the column, the jets and the spray all rise,
// hang and come down as water does.
const DRAG = 0.2, SINK = 49, TOP = 236, WIDE = 158; // how fast the air slows it, how fast it falls in the end, the fastest of the column, radius at the sea
const reachOf = (e) => (1 - Math.exp(-DRAG * e)) / DRAG;
// The column. A volume of torn water, sheets of rain falling out of it, and the mist that rolls out from its foot when that rain lands
const burstMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, glslVersion: THREE.GLSL3,
  uniforms: { uF: scaleTop, uAt: { value: new THREE.Vector3() }, uE: { value: 0 }, uDome: { value: new THREE.Vector3(0, 200, 1) }, uReach: { value: 0 }, uTall: { value: 1 }, uSide: { value: 1 }, uRoll: { value: new THREE.Vector4(1, 1, 0, 0) }, uTorn: { value: new THREE.Vector4() }, uCrest: { value: 1e5 }, uLumps: { value: billows() }, uFog: shared.uFog, uAir: shared.uAir, uFogDensity: shared.uFogDensity, uSun: { value: SUN }, uSteps: { value: 96 }, ...seaUniforms },
  vertexShader: /* glsl */ `uniform vec3 uAt; uniform float uSide, uTall; ${SIZE} out vec3 vRay;
    void main() { vec3 c = (viewMatrix * vec4(uAt + vec3(0.0, uTall * 0.5 * uF, 0.0), 1.0)).xyz; float r = (length(vec2(uSide, uTall * 0.5)) * 1.1 + 90.0) * uF; vec3 v = length(c) < r * 1.35 ? vec3(position.xy * 4.0, -2.0) : vec3(c.xy + position.xy * r * 1.45, c.z); vRay = transpose(mat3(viewMatrix)) * v; gl_Position = projectionMatrix * vec4(v, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp sampler3D; in vec3 vRay; out vec4 outColor; uniform sampler3D uLumps; uniform vec3 uAt, uSun, uFog, uAir, uDome; uniform vec4 uRoll, uTorn; uniform float uE, uReach, uTall, uSide, uSteps, uFogDensity, uCrest; uniform mat4 projectionMatrix; ${SIZE} ${HIGH_AIR} ${SWELL_GLSL} ${AFLOAT_GLSL} ${DEPTH}
    // uTorn: how far the column has come apart, how much of it is rain, how thin it all is, how thick the mist is. uRoll: the mist's radius, height, how far it has turned
    // x: how thick, y: bumps, z: how much of it is rain, w: about how far away it is
    float lump(vec3 p) { return textureLod(uLumps, p, 0.0).r; }
    vec4 water(vec3 p, bool sharp) {
      float r = length(p.xz); vec2 dir = p.xz / max(r, 0.01); { float k = r / uDome.y; p.y -= uDome.x * exp(-pow(abs(k), 3.0)); } // it stands on the dome it has broken through. uDome: height, radius, how wide the break is
      // Heavy water falls faster than fine, so the column tears into curtains on the way down
      float vary = lump(vec3(p.xz / 330.0, 0.37)), sink = ${SINK.toFixed(1)} * (0.72 + 0.50 * vary);
      float q = ((p.y + sink * uE) / uReach - sink) / ${TOP.toFixed(1)}, open_ = 1.0 + uReach * (0.040 + 0.25 * pow(clamp(q, 0.0, 1.2), 1.4)); vec2 x0 = p.xz / open_; float r0 = length(x0);
      float most = 1.08 + 1.292 * uTorn.x - uTorn.x * clamp(q, 0.0, 1.0) - step(q, 0.0) * 4.0; // the most that the lumps can add, whatever they are here. Where that is not enough for any water, they are not looked up
      bool rain = uTorn.y > 0.0 && r < ${WIDE.toFixed(1)} * open_ * 1.12 && q < 1.62, body = uTorn.z > 0.0 && min((1.4 - q) / 0.20, (${(WIDE * 1.14).toFixed(1)} - r0) / 38.0) + most > 0.0; float jets = 0.0, side = 0.0, n = 0.5, hair = 0.0, top = 0.0, wide = 0.0, a = 0.0; vec4 best = vec4(0.0);
      if (sharp || rain || body) {
      jets = lump(vec3(x0 / 330.0, 0.23)) * 0.52 + lump(vec3(x0 / 104.0, 0.6)) * 0.48; side = lump(vec3(dir * 0.8, 0.1 + q * 0.9));
      top = (0.10 + 1.24 * jets) * (1.04 - 0.38 * r0 * r0 / ${(WIDE * WIDE).toFixed(1)}); wide = ${WIDE.toFixed(1)} * (0.52 + 0.62 * side); a = min((top - q) / 0.20, (wide - r0) / 38.0); float gone = max(0.0, r0 - uDome.z * (0.6 + 0.9 * side)) / 34.0; body = body && a + most - gone > 0.0; rain = rain && q < top + 0.22;
      if (body || rain) hair = lump(vec3(p.x / 58.0, (p.y + 62.0 * uE) / 560.0, p.z / 58.0)) * 0.6 + lump(vec3(p.x / 21.0, (p.y + 74.0 * uE) / 330.0, p.z / 21.0)) * 0.4;
      if (body) { vec3 s = vec3(x0.x, q * 560.0 * pow(min(1.0, uReach / 2.37), 0.65), x0.y) / 150.0; n = lump(s) * 0.52 + lump(s * 2.7 + 0.3) * 0.30 + (sharp ? lump(s * 7.3) : 0.5) * 0.18;
        a += (n - 0.60) * 2.7; a -= uTorn.x * (0.9 + 1.0 * clamp(q, 0.0, 1.0) + 3.4 * (0.62 - hair)); a -= step(q, 0.0) * 4.0 + gone; } else a = 0.0;
      best = vec4(clamp(a * 1.7, 0.0, 1.0) * uTorn.z, n, 0.0, max(0.0, min(max((r0 - wide) * open_, (q - top) * ${TOP.toFixed(1)} * uReach) - 60.0, 1e4)));
      // Rain out of what has already come down
      if (uTorn.y > 0.0) { float w = ${WIDE.toFixed(1)} * open_ * 1.12, k = !rain ? 0.0 : smoothstep(w, w * 0.45, r) * smoothstep(top + 0.22, top - 0.10, q) * uTorn.y * smoothstep(0.52, 0.78, hair) * 0.42; if (k > best.x) best = vec4(k, 0.45 + 0.4 * hair, 1.0, best.w); best.w = min(best.w, max(0.0, r - w)); }
      }
      // Mist rolling outwards along the sea
      if (uTorn.w > 0.0) { vec2 c = vec2(r - uRoll.x, p.y - uRoll.y * 0.30), h = vec2(c.x / (c.x > 0.0 ? uRoll.y * 0.95 : max(uRoll.x * 0.72, uRoll.y)), max(c.y, 0.0)); if (r < uCrest - 35.0 && length(vec2(h.x, h.y / (uRoll.y * 1.45))) < 1.9) { vec3 m = vec3(p.x, p.y * 1.2, p.z) / 120.0 - vec3(dir * uRoll.z, 0.0).xzy; float o = lump(m) * 0.56 + lump(m * 2.6 + 0.2) * 0.28 + (sharp ? lump(m * 6.6) : 0.5) * 0.16, high = uRoll.y * (0.10 + 1.35 * lump(vec3(p.xz / 640.0, 0.8)));
        float k = 1.0 - length(vec2(h.x, h.y / high)) + (o - 0.64) * 2.5; k = clamp(k * 1.0, 0.0, 1.0) * uTorn.w * (1.0 - smoothstep(uCrest - 110.0, uCrest - 35.0, r)); /* it stays behind the great wave, instead of being cut off along the front of it */ if (k > best.x) best = vec4(k, o, 0.0, 0.0); }
        best.w = min(best.w, max(0.0, max(r - uRoll.x - uRoll.y * 1.5, p.y - uRoll.y * 1.9))); }
      return best;
    }
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / uF; float a = dot(ray.xz, ray.xz), b = dot(eye.xz, ray.xz), q = b * b - a * (dot(eye.xz, eye.xz) - uSide * uSide); if (q <= 0.0) discard; q = sqrt(q);
      float from = max((-b - q) / a, 0.0), to = (-b + q) / a, y0 = (-6.0 - eye.y) / ray.y, y1 = (uTall + uDome.x - eye.y) / ray.y; from = max(from, min(y0, y1)); to = min(to, max(y0, y1)); if (to <= from) discard;
      float least = max(864.0 / uSteps, (to - from) / (uSteps * 1.56)), t = from + least * ${grain}, left = 1.0, front = -1.0, far = 0.0; vec3 sum = vec3(0.0), sun = normalize(uSun);
      for (float i = 0.0; i < uSteps; i++) { if (t > to) break; vec3 p = eye + ray * t; vec4 f = water(p, true); if (f.x > 0.01) f.x *= afloat(p * uF + uAt); float ds = f.x > 0.01 ? least : max(least, f.w * 0.6);
        if (f.x > 0.01) { float shade = uSteps > 62.0 ? water(p + sun * 26.0, false).x * 0.55 + water(p + sun * 80.0, false).x * 0.65 : water(p + sun * 45.0, false).x * 1.2, lit = exp(-shade * 2.5) * (1.0 - 0.35 * f.z);
          vec3 col = mix(vec3(0.25, 0.34, 0.43) * (0.42 + 1.0 * f.y), vec3(1.0, 0.985, 0.95), lit * (0.50 + 0.62 * f.y)); col = mix(col, vec3(0.70, 0.78, 0.85), 0.45 * f.z);
          float o = 1.0 - exp(-f.x * ds * mix(0.060, 0.024, f.z)); sum += col * o * left; far += t * o * left; left *= 1.0 - o; if (front < 0.0 && left < 0.7) front = t; if (left < 0.02) break; }
        t += ds; }
      float o = 1.0 - left; if (o < 0.004) discard; float d = far / o * uF; place(cameraPosition + ray * (front > 0.0 ? front * uF : d));
      outColor = vec4(mix(uFog, sum / o * uAir, exp(-pow(d * uFogDensity * thinner(cameraPosition.y + ray.y * d), 2.0))), min(1.0, o * 1.03));
    }`,
});

// Jets and spray: clots of water, each drawn where its own flight has taken it. A jet is a string of clots that left together at
// different speeds, so it stretches into a trail, arches over and rains down along its whole length.
const JETS = 96, CLOTS = 110, TORN = 9000, FOOT = 0;
const sprayShape = () => {
  const geo = new THREE.InstancedBufferGeometry(), N = JETS * CLOTS + TORN + FOOT, a = new Float32Array(N * 4), b = new Float32Array(N * 4), R = Math.random; let i = 0;
  for (let j = 0; j < JETS; j++) { // aA: heading, lean, speed, when. aB: kind, place along the trail, where from, chance
    const low = j % 4 === 0, head = R() * 6.2832, lean = low ? 0.72 + 0.45 * R() : 0.12 + 0.56 * R(), v = (low ? 120 + 150 * R() ** 1.6 : 165 + 175 * R() ** 1.7) * (1 - 0.2 * lean), when = R() ** 2 * 1.6, from = 50 + 95 * R(), q = R();
    for (let k = 0; k < CLOTS; k++, i++) { a.set([head, lean, v, when], i * 4); b.set([0, k / (CLOTS - 1), from, q + 0.0001 * k], i * 4); }
  }
  for (let j = 0; j < TORN + FOOT; j++, i++) { a.set([R() * 6.2832, R(), R(), R()], i * 4); b.set([j < TORN ? 1 : 2, R(), R(), R()], i * 4); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); geo.instanceCount = N; return geo;
};
function createSpray() {
  const geo = once('spray', sprayShape);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, glslVersion: THREE.GLSL3,
    uniforms: { uF: scaleTop, uFront: { value: 0 }, uAt: { value: new THREE.Vector3() }, uE: { value: 0 }, uDome: { value: new THREE.Vector3(0, 200, 1) }, uCol: { value: new THREE.Vector2(1, 1) }, uLumps: { value: billows() }, uFog: shared.uFog, uAir: shared.uAir, uFogDensity: shared.uFogDensity, uSun: { value: SUN } },
    vertexShader: /* glsl */ `in vec4 aA, aB; uniform vec3 uAt, uSun, uDome; uniform float uE, uFront; ${SIZE} uniform vec2 uCol; out vec2 vQ; out vec4 vC; out vec3 vL; out float vD, vF; ${HIGH_AIR} ${GREAT_GLSL}
      void main() {
        vec3 p, v; float size, see, age; vec2 way = vec2(cos(aA.x), sin(aA.x)); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vC = vec4(0.0); vL = vec3(0.0); vD = vF = 0.0;
        if (aB.x < 0.5) { age = uE - aA.w - (aB.z - 50.0) / 95.0 * 0.75; if (age <= 0.02) return; float k = 0.17 + 0.05 * fract(aB.w * 7.0), sink = mix(46.0, 72.0, fract(aB.w * 13.0)) * (1.0 - 0.26 * aB.y), E = (1.0 - exp(-k * age)) / k, V = aA.z * (1.0 - 0.60 * pow(aB.y, 0.85));
          float out_ = sin(aA.y) * V, up = cos(aA.y) * V; p = vec3(way.x, 0.0, way.y) * (aB.z + out_ * E); p.y = (up + sink) * E - sink * age; v = vec3(way.x * out_, up + sink, way.y * out_) * exp(-k * age) - vec3(0.0, sink, 0.0);
          float w = aB.y * 9.0 + aB.w * 50.0; p += vec3(sin(w * 2.1) + 0.5 * sin(w * 5.3), 0.7 * sin(w * 3.7 + 1.0), cos(w * 2.6) + 0.5 * cos(w * 4.7)) * min(age, 9.0) * 1.15; // the air pulls the trail about
          float odd = fract(aB.w * 9173.0), stout = 0.45 + 0.9 * fract(aB.w * 29.0); p += (vec3(fract(odd * 17.0), fract(odd * 43.0), fract(odd * 71.0)) - 0.5) * (2.0 + 2.6 * age) * stout; size = (1.6 + 5.0 * aB.y + 0.95 * min(age, 12.0) * (0.35 + aB.y)) * (0.45 + 1.1 * odd * odd) * stout * 1.5; see = smoothstep(0.0, 0.5, age) * (0.80 - 0.35 * aB.y) * (1.0 - 0.80 * smoothstep(4.0, 15.0, age)) * (1.0 - smoothstep(16.0, 24.0, uE)); if (p.y < 0.0) return; { float k = length(p.xz) / uDome.y; p.y += uDome.x * exp(-pow(abs(k), 3.0)); } { float Rj = length(p.xz), front = uFront; see *= mix(1.0, smoothstep(20.0, 130.0, p.y), smoothstep(-90.0, -10.0, Rj - front) * smoothstep(2.0, 5.0, uE)); } }
        else { float life = aB.x < 1.5 ? 2.4 + 2.6 * aA.y : 1.6 + 1.8 * aA.y, n = floor(uE / life + aA.z), born = (n - aA.z) * life; age = uE - born; if (born < 0.7) return; float h = fract(sin(n * 12.98 + aA.w * 78.2) * 43758.5), h2 = fract(h * 57.3), ang = aA.x + h * 6.2832; way = vec2(cos(ang), sin(ang));
          float Rc = greatCrest(ang, born), brk = greatBreak(ang, born); vec3 G = great(way * Rc, born); if (G.x < 9.0 || brk < 0.15 + 0.5 * aB.y) return; float m = sqrt(G.x / 80.0); // torn off the crest where it breaks, and blown back over it
          p = vec3(way.x, 0.0, way.y) * (Rc + G.y + 26.0 * (aB.y - 0.7)); p.y = G.x * (1.0 - 0.10 * aB.y); v = vec3(way.x, 0.0, way.y) * mix(4.0, 30.0, aB.z) + vec3(0.0, (2.0 + 15.0 * h2 * h2) * m, 0.0); size = ((1.0 + 3.0 * aB.w * aB.w) + 2.4 * age) * m; see = 0.34;
          p += v * age; p.y -= 6.5 * age * age; v.y -= 13.0 * age; if (p.y < -2.0) return; see *= smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(life * 0.5, life, age)); }
        vec3 w = uAt + p * uF; vec4 c = viewMatrix * vec4(w, 1.0); if (c.z > -4.0) return;
        { vec2 e = (cameraPosition.xz - uAt.xz) / uF, d = p.xz - e; float L = length(d); d /= L; float s = clamp(-dot(e, d), 0.0, L); vec2 near = e + d * s; see *= 1.0 - smoothstep(uCol.x, uCol.x * 0.7, length(near)) * step(s, L - 25.0) * smoothstep(uCol.y, uCol.y * 0.8, mix(cameraPosition.y / uF, p.y, s / L)); } // hidden behind the column
        vec2 fall = (mat3(viewMatrix) * v).xy; float speed = length(fall); fall = speed > 0.1 ? fall / speed : vec2(0.0, 1.0); float long_ = 1.0 + (aB.x < 0.5 ? min(speed / 60.0, 1.0) + 3.2 * smoothstep(5.0, 13.0, age) : min(speed / 60.0, 1.0) * 0.6); // drawn out into rain as it comes down
        c.xy += (vec2(fall.y, -fall.x) * position.x + fall * position.y * long_) * size * uF; vQ = position.xy; vC = vec4(aB.w * 31.7, aB.y + aA.w * 3.0, see * smoothstep(30.0, 220.0, -c.z), long_); vD = length(c.xyz); vF = aB.x < 0.5 ? 0.75 * smoothstep(1.5, 7.0, age) : 1.0;
        vD *= thinner(w.y); vL = vec3(dot((viewMatrix * vec4(uSun, 0.0)).xy, vec2(fall.y, -fall.x)), dot((viewMatrix * vec4(uSun, 0.0)).xy, fall), (viewMatrix * vec4(uSun, 0.0)).z); gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `precision highp sampler3D; in vec2 vQ; in vec4 vC; in vec3 vL; in float vD, vF; out vec4 outColor; uniform sampler3D uLumps; uniform vec3 uFog, uAir; uniform float uFogDensity;
      void main() { float r = dot(vQ, vQ); if (r > 1.0 || vC.z < 0.01) discard; vec3 s = vec3(vQ * vec2(0.42, 0.42 * vC.w) + vC.x, vC.y); float n = texture(uLumps, s).r * 0.55 + texture(uLumps, s * 2.7).r * 0.45;
        float a = smoothstep(0.0, 0.55, (1.0 - sqrt(r)) * 1.25 + (n - 0.66) * 1.8); { float d = 1.0 - r, g = texture(uLumps, s * 5.3 + 0.4).r * 0.6 + texture(uLumps, s * 11.0).r * 0.4; a = mix(a, d * d * smoothstep(0.50, 0.86, g + 0.22 * d), vF); } // it frays into drops as it flies
        vec3 N = normalize(vec3(vQ + (n - 0.6) * 0.8, sqrt(max(0.05, 1.0 - r)))); float lit = clamp(dot(N, normalize(vL)) * 0.6 + 0.5, 0.0, 1.0);
        vec3 col = mix(vec3(0.44, 0.54, 0.64), vec3(1.0, 0.99, 0.965), lit * (0.55 + 0.6 * n)); a *= vC.z; if (a < 0.01) discard; outColor = vec4(mix(uFog, col * uAir, exp(-pow(vD * uFogDensity, 2.0))), a); }`,
  });
  const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; return o;
}

// The plume that is left when the hollow has fallen in: hot steam and torn water, thick enough that nothing shows through it. It goes up as
// one mass that turns over inside as it climbs, up the middle, over the top and down the sides, the way any cloud does that rises through
// something heavier. The sea pushes in from below, squeezes and stretches it, and pulls pieces off its flanks. It gives up its heat and its
// steam on the way, so it shrinks and slows, and reaches the surface at well under half its size.
const PLUME = { size: 77, speed: 35, step: 0.1, count: 400, bits: 7 }; // metres across the middle at its largest, metres a second at first. What is left of it at the surface: plumeLeft in constants.js
const plumePath = () => { const x = new THREE.DataTexture(new Float32Array(PLUME.count * 4), PLUME.count, 1, THREE.RGBAFormat, THREE.FloatType); x.minFilter = x.magFilter = THREE.LinearFilter; return x; };
// Works out the way up once, for a blast this far below the sea: how far it has risen, and its radius, every tenth of a second
// The dome that the plume pushes up, in metres, e seconds before or after the water breaks open. The plume strikes the underside PUSH
// seconds before that, when the dome has only just begun to swell, and drives it up from there.
const PUSH = 1.1, domeAt = (e) => (e < -4.2 ? 0 : e < 0 ? 74 * ((e + 4.2) / 4.2) ** 3 : Math.max(0, 74 + 53 * e - 26 * e * e) * (1 - soft(0.5, 3.0, e)));
// From very deep it never gets there: `spent` (0 to 1) of it slows to a halt on the way, and is mixed into the sea. The burst keeps the time
// that surfacesAfter in constants.js works out, which goes by the way up that is not slowed.
const spentAt = (share) => soft(0.24, 0.16, share);
function planPlume(path, depth, share) {
  const spent = spentAt(share), high = Math.max(30, depth);
  const d = path.image.data; let y = 0, climb = 0; for (let i = 0; i < PLUME.count; i++) { const q = i * PLUME.step, done = clamp(y / Math.max(30, depth - 24), 0, 1), R = PLUME.size * (1 - Math.exp(-(q + 0.1) / 0.5)) * (1 + 0.12 * Math.exp(-q / 2.4) * Math.cos(q * 2.3)) * (1 - (1 - plumeLeft(share)) * done);
    const k = y / high; d[i * 4] = y * (1 - spent + spent / (1 + (k / 0.8) ** 4) ** 0.25); d[i * 4 + 1] = R * (1 + spent * ((1 - 0.5 * done) / (1 - (1 - plumeLeft(share)) * done) - 1)); d[i * 4 + 2] = done; if (!climb && y + R * 1.50 > depth + domeAt(-PUSH) * share) climb = q; y += PLUME.speed * (1 - Math.exp(-q / 1.1)) * (1 - 0.40 * done + 1.7 * soft(0.72, 1, done)) * PLUME.step; }
  path.needsUpdate = true; return climb || PLUME.count * PLUME.step;
}
const along = (path, q, n) => { const f = clamp(q / PLUME.step, 0, PLUME.count - 1.001), i = Math.floor(f), d = path.image.data; return d[i * 4 + n] + (d[i * 4 + 4 + n] - d[i * 4 + n]) * (f - i); };
const steamMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, premultipliedAlpha: true, glslVersion: THREE.GLSL3,
  uniforms: { K: scaleK, uF: scaleF, uAt: { value: new THREE.Vector3() }, uBound: { value: 1 }, uFog: shared.uFog, uLumps: { value: billows() }, uR: { value: 1 }, uAge: { value: 0 }, uForm: { value: new THREE.Vector4(1, 1, 0, 0) }, uTail: { value: new THREE.Vector2(1, 1) }, uBits: { value: Array.from({ length: PLUME.bits }, () => new THREE.Vector4()) }, uLow: { value: 0 }, uSky: { value: new THREE.Vector2(200, 200) }, uGlow: { value: 0 }, uLit: { value: 1 }, uThin: { value: 0 }, uFray: { value: 0 } }, vertexShader: BOX,
  fragmentShader: /* glsl */ `precision highp sampler3D; in vec3 vRay; out vec4 outColor; uniform sampler3D uLumps; uniform float uFray; uniform vec3 uAt, uFog; uniform vec4 uForm, uBits[${PLUME.bits}]; uniform vec2 uTail, uSky; uniform float uR, uAge, uLow, uGlow, uThin, uLit; uniform mat4 projectionMatrix; ${SIZE} ${WATER} ${DEPTH}
    // uForm: how far it is stretched sideways and upwards, how deep it is pushed in from below, how far it leans. uTail: length and breadth of
    // what trails under it. uSky: height of the sea over it, heaved up and at rest. All in metres from its middle
    float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
    vec3 lean(vec3 p) { float y = p.y / uR; return p - vec3(sin(y * 1.1 + uAge * 0.55), 0.0, cos(y * 0.9 + uAge * 0.42)) * uForm.w * uR; }
    float body(vec3 p) { vec3 e = p / vec3(uForm.x, uForm.y, uForm.x); float d = length(e) - uR, under = uForm.z * uR - length(p + vec3(0.0, uR * uForm.y * 1.02, 0.0)), k = uR * 0.35, h = clamp(0.5 + 0.5 * (under - d) / k, 0.0, 1.0); d = mix(d, under, h) + k * h * (1.0 - h);
      float s = clamp(-p.y / uTail.x, 0.0, 1.0), w = uTail.y * (1.0 - s) * (1.0 - 0.45 * s), t = max(length(p.xz) - w, max(p.y, -p.y - uTail.x)); return melt(d, t * 0.8, uR * 0.45); }
    vec2 lumps(vec3 x) { vec3 w = vec3(texture(uLumps, x * 0.5 + 0.2).r, texture(uLumps, x * 0.5 + 0.6).r, texture(uLumps, x * 0.5 + 0.85).r) - 0.6; x += w * 0.55; // stirred, so that it is drawn out into swirls instead of balls
      float a = texture(uLumps, x * 0.36).r, b = texture(uLumps, x * 1.0 + w * 0.8 + 0.31).r; return vec2(a * 0.62 + b * 0.38, a * 0.46 + b * 0.32 + texture(uLumps, x * 2.6 + w * 1.6 + 0.63).r * 0.22); }
    // The lumps are carried round by the turning over. They would be wound up without end, so two sets take turns, each fading out before it is
    vec2 turned(vec3 p) { vec3 e = p / uR; float r = dot(e.xz, e.xz), far = exp(-max(length(e) - 1.0, 0.0) * 1.6); vec3 go = vec3(e.x * e.y, 1.0 - 2.0 * r - e.y * e.y, e.z * e.y) * far; go.y = max(go.y, -1.3); float f = uAge / 3.4, a = fract(f), b = fract(f + 0.5);
      return mix(lumps(e - go * (a - 0.5) * 1.0 + floor(f) * 0.37), lumps(e - go * (b - 0.5) * 1.0 + floor(f + 0.5) * 0.37 + 0.19), abs(a * 2.0 - 1.0)); }
    float sag(vec3 e, float t) { e += 0.7 * sin(e.yzx * 1.7 + vec3(t * 0.9, 2.0 - t * 0.7, 4.0 + t * 0.5)); return sin(e.x * 2.1 + t * 0.6) * cos(e.y * 1.8 - t * 0.8) + 0.7 * sin(e.z * 2.6 - e.x + 1.3 + t * 0.5) * cos(e.y * 2.9 + 0.5); } // great slow bulges, no two sides alike
    vec2 steam(vec3 p) { vec3 l = lean(p); vec2 m = turned(l); float n = m.x, d = body(l) - (n - 0.60) * uR * mix(0.44, 1.5, smoothstep(-0.7, -1.7, l.y / uR)) + uR * 0.22 * smoothstep(-0.9, -2.2, l.y / uR) + sag(l / uR, uAge) * uR * 0.15 * smoothstep(0.6, 3.0, uAge); for (int i = 0; i < ${PLUME.bits}; i++) { float r = uBits[i].w; if (r > 0.5) { vec3 b = (p - uBits[i].xyz) / vec3(1.0, 1.35, 1.0); b.x += sin(b.y / r * 1.3 + float(i)) * r * 0.35; d = melt(d, length(b) - r * (1.0 + (n - 0.62) * 3.2 + 0.35 * sag(b / r * 0.7 + float(i), uAge)), r * 1.4); } } d += uFray * uR * (0.55 - 2.6 * (n - 0.60)); // it comes apart into wisps
      return vec2(max(d, p.y - uSky.x + uR * 0.5 * clamp(0.75 - n, 0.0, 0.5)), m.y); } // no flat lid under the sea, but a ragged top
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / uF, side = vec3(uR * (0.8 + 1.35 * uForm.x) + 14.0), lo = vec3(-side.x, uLow, -side.z), hi = vec3(side.x, min(uR * 1.9, uSky.x), side.z), a = (lo - eye) / ray, b = (hi - eye) / ray, n0 = min(a, b), f0 = max(a, b); float t = max(max(n0.x, n0.y), max(n0.z, 0.0)), to = min(f0.x, min(f0.y, f0.z)); if (to <= t) discard;
      float left = 1.0, front = -1.0, ds = uR * 0.036 * (1.0 + smoothstep(${DEEP.plain.toFixed(1)}, ${DEEP.faint.toFixed(1)}, length(eye) * uF)); vec3 sum = vec3(0.0); t += ds * 0.5 * ${grain};
      for (int i = 0; i < 100; i++) { if (t > to || left < 0.02) break; vec3 p = eye + ray * t; vec2 f = steam(p);
        if (f.x < 0.0) { float thick = smoothstep(0.0, -mix(0.17, 0.42, uThin) * uR, f.x) * mix(1.0, 0.22, smoothstep(-0.6, -1.7, p.y / uR)), o = 1.0 - exp(-thick * ds / uR * mix(15.0, 8.0, uThin) * pow(1.0 - uFray, 1.5) * smoothstep(0.0, 0.30, (uSky.x - p.y) / uR));
          vec3 up = lean(p + vec3(0.18, 0.42, 0.10) * uR); float shade = smoothstep(-0.55, 0.40, body(up) / uR), day = exp(-pow(max(uSky.y - p.y, 0.0) * uF / 270.0, 2.0)), m = smoothstep(0.46, 0.80, f.y);
          vec3 col = mix(vec3(0.10, 0.50, 0.60), vec3(0.58, 0.90, 0.97), 0.06 + 0.86 * m * m) * (0.26 + 0.38 * day) * (0.62 + 0.62 * min(shade, 0.85)) * (0.85 + 0.35 * m) * uLit; // lit from above, darker in the creases
          float r = length(p) / uR; col += mix(vec3(0.30, 0.78, 1.0), vec3(0.85, 0.97, 1.0), exp(-pow(abs(r), 2.0) * 2.0)) * uGlow * (0.25 + 1.2 * exp(-pow(abs(r), 2.0) * 1.6)) * (0.4 + m); // what is left of the heat
          sum += left * o * col; left *= 1.0 - o; if (front < 0.0 && left < 0.75) front = t; t += ds; }
        else t += max(ds * 0.3, f.x * 0.5); }
      float o = 1.0 - left; if (o < 0.004) discard; float d = front > 0.0 ? front : t, see = murk(d * uF, 0.0012); place(cameraPosition + ray * max(d - 1.0, 1.0) * uF);
      outColor = vec4(mix(uFog * 0.8 * o, sum, see), o) * inSight(d * uF);
    }`,
});

// The fizz: steam that has cooled into bubbles far too small to pick out, about a pixel each. A speck comes off the flanks or the underside,
// is left behind, and hangs in the water
const FIZZ = 22000, LIFE = 8;
const fizzShape = () => {
  const geo = new THREE.InstancedBufferGeometry(), a = new Float32Array(FIZZ * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]); geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); geo.instanceCount = FIZZ; return geo;
};
function createFizz(path) {
  const geo = once('fizz', fizzShape);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, glslVersion: THREE.GLSL3, uniforms: { uF: scaleF, uAt: { value: new THREE.Vector3() }, uPath: { value: path }, uLumps: { value: billows() }, uFog: shared.uFog, uNow: { value: new THREE.Vector2() }, uHeat: { value: 0 }, uGone: { value: 0 }, uSilt: { value: -999 }, uScale: shared.uScale },
    vertexShader: /* glsl */ `precision highp sampler3D; in vec4 aA; uniform sampler3D uLumps; uniform sampler2D uPath; uniform vec3 uAt, uFog; uniform vec2 uNow; uniform float uHeat, uGone, uSilt, uScale; ${SIZE} out vec2 vQ; out vec4 vC; // uNow: seconds since the collapse, height of the sea
      ${WATER}
      vec2 way(float q) { return texture(uPath, vec2((q / ${PLUME.step.toFixed(2)} + 0.5) / ${PLUME.count.toFixed(1)}, 0.5)).rg; }
      vec3 stir(vec3 p) { return vec3(textureLod(uLumps, p, 0.0).r, textureLod(uLumps, p + vec3(0.37, 0.11, 0.73), 0.0).r, textureLod(uLumps, p + vec3(0.71, 0.53, 0.19), 0.0).r) - 0.6; }
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vC = vec4(0.0); float q = uNow.x, n = floor(q / ${LIFE.toFixed(1)} + aA.x), born = (n - aA.x) * ${LIFE.toFixed(1)}, age = q - born; if (born < 0.4) return;
        vec3 h = fract(sin(vec3(n * 12.98 + aA.y * 311.7, n * 39.35 + aA.z * 269.5, n * 73.16 + aA.w * 183.3)) * 43758.5453); vec2 was = way(born); float up = mix(-1.0, 0.15, h.y), turn = h.z * 6.2832, r = sqrt(1.0 - up * up) * mix(0.75, 1.05, h.x);
        vec3 p = vec3(cos(turn) * r * was.y, was.x + up * was.y, sin(turn) * r * was.y); p.y += (way(q).x - was.x) * (0.05 + 0.16 * fract(aA.w * 7.3)) + 1.2 * age; p += stir(p / 90.0 + 0.3) * (8.0 + 3.0 * age) + stir(p / 27.0) * (2.0 + 1.2 * age); if (p.y > uNow.y - 1.0) return;
        float clump = textureLod(uLumps, p / 58.0, 0.0).r * 0.6 + textureLod(uLumps, p / 19.0 + 0.4, 0.0).r * 0.4, see = (smoothstep(0.50, 0.80, clump) * 1.4 + 0.05) * smoothstep(0.0, 0.9, age) * smoothstep(${LIFE.toFixed(1)}, 3.5, age) * mix(0.25, 1.0, smoothstep(uSilt - 40.0, uSilt + 10.0, p.y)) * (1.0 - uGone);
        vec4 c = viewMatrix * vec4(uAt + p * uF, 1.0); if (c.z > -4.0) return; float size = 0.14 + 0.45 * pow(aA.y, 3.0), px = -c.z / uScale, least = px * 0.55; see *= min(1.0, size * size / (least * least) + 0.20); c.xy += position.xy * max(size, least); vQ = position.xy; gl_Position = projectionMatrix * c; // never smaller than a pixel, only fainter
        float far = length(c.xyz), day = exp(-pow((uNow.y - p.y) * uF / 260.0, 2.0)); vC = vec4(mix(uFog, vec3(0.76, 0.93, 0.96) * (0.20 + 0.78 * day) * (0.55 + 0.8 * aA.z) + vec3(0.4, 0.86, 1.0) * uHeat * 0.35, murk(far + 30.0, 0.00124)), clamp(see * inSight(far) * 0.36, 0.0, 1.0)); }`,
    fragmentShader: /* glsl */ `in vec2 vQ; in vec4 vC; out vec4 outColor; void main() { float a = vC.a * smoothstep(1.0, 0.25, dot(vQ, vQ)); if (a < 0.004) discard; outColor = vec4(vC.rgb, a); }`,
  });
  const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; return o;
}

// Light scattered by the water itself, worked out along each line of sight from a lamp in a sea that swallows red first. One
// layer hangs at the blast, so that a hull or a cliff in front of it stands out black; a thinner one lies over everything.
const glareMaterial = (veil) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: !veil, glslVersion: THREE.GLSL3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
  uniforms: { K: scaleK, uAt: { value: new THREE.Vector3() }, uL: { value: 0 }, uR: { value: 1 }, uNoise: shared.uNoise },
  vertexShader: `uniform vec3 uAt; out vec3 vRay; void main() { vec3 c = (viewMatrix * vec4(uAt, 1.0)).xyz, v = vec3(position.xy * 4.0, -2.0); vRay = transpose(mat3(viewMatrix)) * v; vec4 p = projectionMatrix * vec4(v, 1.0), q = projectionMatrix * vec4(0.0, 0.0, min(c.z, -1.5), 1.0); gl_Position = vec4(p.xy / p.w, q.z / q.w, 1.0); }`,
  fragmentShader: /* glsl */ `in vec3 vRay; out vec4 outColor; uniform vec3 uAt; uniform float uL, uR; uniform sampler2D uNoise; ${SCALE}
    void main() {
      vec3 ray = normalize(vRay), to = (uAt - cameraPosition) / K; float tc = dot(to, ray), d2 = dot(to, to), b = sqrt(max(d2 - tc * tc, 0.0) + uR * uR * 0.64 + 30.0), s = tc * ${veil ? '0.7' : '1.0'};
      float sum = max(0.0, atan((s - tc) / b) - atan(-tc / b)) / b ${veil ? '' : '+ 0.6 / b'}; if (tc < 0.0) sum *= 0.4; if (ray.y > 0.0) sum *= smoothstep(0.35, 3.2, -cameraPosition.y / K / ray.y / sqrt(d2)); // the surface is in the way
      vec3 k = vec3(0.0088, 0.0047, 0.0034), c = vec3(0.95, 1.0, 1.05) * sum * exp(-k * (b + 0.42 * max(tc, 0.0))) * uL * ${veil ? '17.0' : '40.0'};
      float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      outColor = vec4(max(vec3(0.0), 1.0 - exp(-c) + g / 160.0 * min(1.0, uL * 4.0)), 1.0);
    }`,
});

// Specks and small bubbles that go with the water. Water can't be squeezed, so whatever was r metres away is moved to the
// cube root of r cubed plus the cavity cubed: thrown out with the blast, and dragged back in when it falls in. Each is drawn
// from where it was a moment ago to where it is, so the speed can be seen.
const SPECKS = 9000;
// The same drops and bubbles serve every blast: they are on the graphics card once
const made = {}, once = (name, make) => { const g = (made[name] ??= make()), o = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.instanceCount = g.instanceCount; return o; };
const speckShape = () => {
  const geo = new THREE.InstancedBufferGeometry(), at = new Float32Array(SPECKS * 4), kind = new Float32Array(SPECKS * 2);
  for (let i = 0; i < SPECKS; i++) {
    const a = Math.random() * 6.2832, y = Math.random() * 2 - 1, s = Math.sqrt(1 - y * y), r = i % 3 ? 6 + 150 * Math.random() ** 0.7 : 40 + 390 * Math.random();
    at.set([Math.cos(a) * s, y, Math.sin(a) * s, r], i * 4); kind.set([0.10 + 0.55 * Math.random() ** 4, Math.random()], i * 2);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); geo.setIndex([0, 2, 1, 1, 2, 3]);
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 2)); geo.instanceCount = SPECKS; return geo;
};
function createSpecks() {
  const geo = once('specks', speckShape);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { K: scaleK, uAt: { value: new THREE.Vector3() }, uNow: { value: 0 }, uWas: { value: 0 }, uL: { value: 0 }, uAge: { value: 0 }, uView: { value: new THREE.Vector2(1920, 1080) }, uFade: { value: 1 }, uSpin: { value: 0 } },
    vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec2 aKind; uniform vec3 uAt; uniform vec2 uView; uniform float uNow, uWas, uL, uAge, uFade, uSpin; varying float vA; varying vec2 vQ; ${SCALE}
      vec3 place(float R, float back) { float r = pow(aAt.w * aAt.w * aAt.w + R * R * R, 1.0 / 3.0); vec3 p = aAt.xyz * r; float a = uSpin * exp(-aAt.w / 60.0) * 1.4; p += vec3(sin(uAge * 0.8 + aAt.w), 1.2 * a * (1.0 - aAt.y), cos(uAge * 0.7 + aAt.w * 1.3)) * (0.5 + 9.0 * a); return uAt + p * K; }
      void main() {
        vec3 w = place(uNow, 0.0); vec4 a = projectionMatrix * viewMatrix * vec4(w, 1.0), b = projectionMatrix * viewMatrix * vec4(place(uWas, 1.0), 1.0);
        if (a.w < 3.0 || b.w < 3.0 || w.y > -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 s = a.xy / a.w * uView, e = b.xy / b.w * uView, d = e - s; float len = length(d), wide = max(aKind.x * uView.y * projectionMatrix[1][1] / a.w, 0.75), thin = min(1.0, aKind.x * uView.y * projectionMatrix[1][1] / a.w / 0.75); d = len > 0.01 ? d / len : vec2(1.0, 0.0);
        vec2 n = vec2(-d.y, d.x), p = mix(s - d * wide, e + d * wide, position.x) + n * position.y * wide; vQ = vec2(position.x, position.y);
        float r = distance(w, uAt) / K, far = distance(w, cameraPosition) / K, lit = uL * 16000.0 / (r * r + 2600.0) * exp(-r * 0.0050) * exp(-far * 0.0032);
        vA = (1.0 - exp(-lit * 0.9)) * thin * (0.35 + 0.65 * aKind.y) * min(1.0, 3.0 * wide / (len * 0.35 + wide)) * uFade * smoothstep(3.0, 14.0, a.w);
        gl_Position = vec4(p / uView * a.w, a.z, a.w);
      }`,
    fragmentShader: 'varying float vA; varying vec2 vQ; void main() { float a = (1.0 - vQ.y * vQ.y) * smoothstep(0.0, 0.12, vQ.x) * (1.0 - 0.75 * vQ.x); gl_FragColor = vec4(vec3(0.62, 0.92, 1.0) * vA * a, 1.0); }',
  });
  const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.renderOrder = 6.5; geo.instanceCount = SPECKS; return o;
}

// The sea over it: a white dome when the shock arrives, and later the foam breaking out in plumes that fall back and roll outwards
const plumeMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, glslVersion: THREE.GLSL3,
  uniforms: { K: scaleK, uAt: { value: new THREE.Vector3() }, uBound: { value: 1 }, uLumps: { value: billows() }, uFog: shared.uFog, uAir: shared.uAir, uFogDensity: shared.uFogDensity, uSun: { value: SUN }, uTall: { value: new THREE.Vector3(1, 1, 0) }, uSurge: { value: new THREE.Vector3(1, 1, 0) }, uThin: { value: 0 }, uUp: { value: 0 }, uGlow: { value: 0 }, uSteps: { value: 56 } },
  vertexShader: BOX,
  fragmentShader: /* glsl */ `
    precision highp sampler3D; in vec3 vRay; out vec4 outColor;
    uniform sampler3D uLumps; uniform vec3 uAt, uSun, uFog, uAir, uTall, uSurge; uniform float uThin, uUp, uGlow, uSteps, uBound, uFogDensity; uniform mat4 projectionMatrix; ${SCALE} ${DEPTH}
    // uTall: width, height, 1 when it is torn into jets. uSurge: how far the mist has rolled out, how high it stands, how thick
    vec2 spray(vec3 p, bool fine) {
      float r = length(p.xz); vec2 dir = p.xz / max(r, 0.01);
      float n0 = texture(uLumps, vec3(dir * 0.62, 0.3)).r * 0.6 + texture(uLumps, vec3(dir * 1.5, 0.7)).r * 0.4, near = smoothstep(0.0, 0.22, r / uTall.x), u = r / (uTall.x * (1.0 + 0.35 * p.y / uTall.y * uTall.z));
      float high = uTall.y * (0.45 + 1.0 * mix(0.62, n0, uTall.z * near)) * max(0.0, 1.0 - u * u) ;
      vec3 q = vec3(p.x, (p.y - uUp) * 0.42, p.z) / (uTall.x * 0.95); float n = texture(uLumps, q * 0.7).r * 0.55 + texture(uLumps, q * 1.9 + 0.3).r * 0.28 + (fine ? texture(uLumps, q * 5.1).r : 0.5) * 0.17;
      float a = (high - p.y) / (uTall.y * 0.34) + (n - 0.66) * 2.7 - uThin * 1.6; a *= step(u, 1.0); if (uTall.y < 2.0) a = 0.0;
      vec3 s = vec3(p.x, p.y, p.z) / (uSurge.y * 2.1) - vec3(dir * uSurge.x / uSurge.y * 0.32, 0.0).xzy; float m = texture(uLumps, s * 0.6).r * 0.6 + texture(uLumps, s * 1.7).r * 0.27 + (fine ? texture(uLumps, s * 4.6).r : 0.5) * 0.13;
      vec2 k = vec2((r - uSurge.x) / (uSurge.y * 1.7), (p.y - uSurge.y * 0.28) / uSurge.y); float e = (1.0 - length(k) + (m - 0.62) * 1.9) * uSurge.z * 1.6 - uThin * 0.9 - 0.8 * smoothstep(9.0, -1.0, p.y);
      return vec2(clamp(max(a, e), 0.0, 1.0), smoothstep(0.35, 0.85, a > e ? n : m));
    }
    void main() {
      vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / K; float b = dot(eye, ray), q = b * b - dot(eye, eye) + uBound * uBound; if (q <= 0.0) discard; q = sqrt(q);
      float from = max(-b - q, 0.0), to = -b + q; if (ray.y < 0.0) to = min(to, (-eye.y - 3.0) / ray.y); if (ray.y > 0.0) to = min(to, (uBound * 0.98 - eye.y) / ray.y); if (to <= from) discard;
      float ds = max((to - from) / uSteps, uBound * 0.008), t = from + ds * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), left = 1.0, far = 0.0, front = -1.0; vec3 sum = vec3(0.0); float size = max(uTall.x, uSurge.y * 1.5);
      for (float i = 0.0; i < uSteps; i++) { if (t > to) break; vec3 p = eye + ray * t; vec2 f = spray(p, true);
        if (f.x > 0.01) { float shade = spray(p + uSun * size * 0.12, true).x * 0.55 + spray(p + uSun * size * 0.42, false).x * 0.45, lit = exp(-shade * 2.1);
          vec3 col = mix(vec3(0.42, 0.53, 0.62) * (0.62 + 0.6 * f.y), vec3(1.0, 0.985, 0.95), lit * 0.95) + vec3(0.1, 0.6, 0.7) * uGlow * exp(-p.y / 45.0);
          float o = 1.0 - exp(-f.x * ds * 8.0 / size); sum += col * o * left; far += t * o * left; left *= 1.0 - o; if (front < 0.0 && left < 0.7) front = t; if (left < 0.02) break; }
        t += ds; }
      float o = 1.0 - left; if (o < 0.004) discard; float d = far / o; place(cameraPosition + ray * (front > 0.0 ? front : d) * K);
      outColor = vec4(mix(uFog, sum / o * uAir, exp(-pow(d * uFogDensity, 2.0))), min(1.0, o * 1.03) * (1.0 - smoothstep(0.7, 1.0, uThin)));
    }`,
});

// A ship on the sea. It has thousands of tonnes to get moving, so it answers slowly, goes past the point and comes back: `ship` keeps its
// own speeds from one call to the next. The hull feels the sea along its whole length, so small waves cancel out. x, z, h: where it is and
// its heading. Returns y, r, p, and dx, dz, how far the wave has carried it
export function rideSea(ship, x, z, h, dt, time) {
  const o = (ship.o ??= { y: 0, vy: 0, r: 0, vr: 0, p: 0, vp: 0, dx: 0, dz: 0, vx: 0, vz: 0, first: true }), fx = Math.sin(h), fz = -Math.cos(h), at_ = (a, b) => waveHeight(x + o.dx + fx * a - fz * b, z + o.dz + fz * a + fx * b, time);
  const bow = (at_(62, 0) + at_(36, 0)) / 2, stern = (at_(-62, 0) + at_(-36, 0)) / 2, mid = at_(0, 0), left = (at_(25, -16) + at_(-25, -16)) / 2, right = (at_(25, 16) + at_(-25, 16)) / 2, g = greatAt(x + o.dx, z + o.dz, time);
  const want = { y: (bow + stern + mid + left + right) / 5, r: clamp(Math.atan((left - right) / 32) * 0.85, -0.75, 0.75), p: clamp(Math.atan((bow - stern) / 98) * 0.8, -0.5, 0.5) };
  if (o.first) { Object.assign(o, want); o.first = false; }
  const lift = dt > 0 ? clamp((want.y - (o.was ?? want.y)) / dt, -30, 30) : 0; o.was = want.y; // how fast the sea itself is rising there
  for (let n = Math.max(1, Math.ceil(dt / 0.02)), q = dt / n; n > 0; n--) { // the water carries it up and down, no faster than it can fall. Roll takes 13 s to swing there and back, pitch 10 s
    o.vy += clamp(1.1 * (want.y - o.y) + 1.5 * (lift - o.vy), -9.8, 6) * q; o.y += o.vy * q; o.vr += (0.234 * (want.r - o.r) - 0.13 * o.vr) * q; o.r += o.vr * q; o.vp += (0.395 * (want.p - o.p) - 0.55 * o.vp) * q; o.p += o.vp * q;
    o.vx += (0.10 * (g.x * g.push * 0.8 - o.dx) - 0.5 * o.vx) * q; o.dx += o.vx * q; o.vz += (0.10 * (g.z * g.push * 0.8 - o.dz) - 0.5 * o.vz) * q; o.dz += o.vz * q;
  }
  return o;
}

// One blast. `common`: what they all use. `sea`: what this one does to the water and the light, which createDeepNukes gathers up
function createDeepNuke(scene, effects, terrain, common) {
  const { square, copy, grab, over, blind, pass } = common, ground = (groundMap = { value: null }), kOf = (scaleK = { value: K }), fOf = (scaleF = { value: 1 }), topOf = (scaleTop = { value: 1 }), four = () => new THREE.Vector4(), sea = { shock: four(), torn: four(), mound: new THREE.Vector4(0, 0, 0, 200), glow: new THREE.Vector4(0, 0, 0, 300), slam: four(), flare: four(), lamp: four(), share: 1, crowd: 0 };
  const add = (m, order) => { const o = m.isMaterial ? new THREE.Mesh(square, m) : m; o.frustumCulled = false; o.renderOrder = order; o.visible = false; scene.add(o); return o; };
  const glare = add(glareMaterial(false), 5.5), siltFar = add(coarse(siltMaterial(0), square), 5.55), bright = add(brightMaterial(), 5.6), clear = add(clearMaterial(copy), 5.6), siltNear = add(coarse(siltMaterial(1), square), 5.65), path = plumePath(), gas = add(coarse(steamMaterial(), square), 5.7), plume = add(coarse(plumeMaterial(), square), 5.8), burst = add(coarse(burstMaterial(), square), 5.85), spray = add(createSpray(), 5.9), fizz = add(createFizz(path), 5.78), specks = add(createSpecks(), 6.5), veil = add(glareMaterial(true), 9);
  clear.onBeforeRender = (renderer) => grab(renderer);
  const front = createFront(square, once, grab); scene.add(...front.all);
  const all = [glare, siltFar, bright, clear, siltNear, gas, plume, burst, spray, fizz, specks, veil, ...front.all];
  const at = new THREE.Vector3(), rand = (a, b) => a + Math.random() * (b - a), ball = () => { const a = Math.random() * 6.2832, y = rand(-1, 1), s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; };
  let t = -1, real = -1, on = false, // t runs through the script at the pace of DEEPPACE, `real` is seconds, and the shock waves go by that
    kind = 'bright', hug = 0, foot = -999, waved = false,
    size = 1, quick = 1, share = 1, spent = 0, open = false; // quick: how many seconds one second of the script lasts. open: near enough to the surface to blow straight out through it
  const events = [
    [0, () => { effects.swallow(at.x, at.y, at.z, 130 * size); }],
    [C + 0.4, () => {
      for (let i = 0; i < 1500 * size; i++) { const [a, b, c] = ball(), v = rand(10, 130) * quick, r = 70 * size; effects.emit('bubble', at.x + a * r, Math.min(-1, at.y + 30 * size * hug + Math.abs(b) * r), at.z + c * r, a * v * 1.3, Math.abs(b) * v * 1.3 + 6, c * v * 1.3, rand(0.2, 0.9), rand(3, 8) * quick, 0.8, 0.7); }
      for (let i = 0; i < 90; i++) { const [a, b, c] = ball(), v = rand(20, 90) * quick, r = 68 * size; effects.emit('cloud', at.x + a * r, Math.min(-4, at.y + 30 * size * hug + Math.abs(b) * r), at.z + c * r, a * v * 1.3, Math.abs(b) * v * 1.3, c * v * 1.3, rand(20, 50) * size, rand(3, 7) * quick, 1.7, 0.16); }
    }],
  ];
  const FELL = DEEP.swell / DEEPPACE.fall; let climb = 0, bits = []; const strikeAt = () => (open ? 0 : C + climb * PACE), surfaceAt = () => (open ? VENT.after * PACE : strikeAt() + PUSH * PACE), from = () => at.y / size + 40 * hug, fell = () => (open ? DEEP.swell : FELL), realAt = (q) => (open ? q / PACE : FELL + (q - C) / PACE / DEEPPACE.climb), paceAt = (q) => (open ? 1 : q < C ? DEEPPACE.fall : q < surfaceAt() ? DEEPPACE.climb : 1 + (DEEPPACE.climb - 1) * Math.exp((surfaceAt() - q) / 0.25)); // fell: seconds of the script until it has fallen in. from: where the plume starts, in metres of the script
  return {
    at, sea, get size() { return size; }, get share() { return share; }, get spent() { return spent; }, get t() { return real * quick; }, get fallen() { return fell() * quick; }, get on() { return on; }, get R() { return on ? kOf.value * pushAt(t) : 0; }, get striking() { return realAt(strikeAt()) * quick; }, get surfacing() { return realAt(surfaceAt()) * quick; }, get dome() { return hug; },
    // Builds its programs ahead of time, so that the first blast does not freeze the picture
    async warm(renderer, camera) { surveyGround(terrain, at, ground); grab(renderer); await Promise.all([renderer.compileAsync(over.scene, over.cam), ...[siltFar, siltNear, gas, plume, burst].map((o) => o.compile(renderer, camera))]); }, // the rest is built and drawn once in warm.js
    // Where something that was at p before the blast has been carried to
    carry(p, out) { const d = out.copy(p).sub(at), r = d.length() || 1; return d.multiplyScalar(Math.cbrt(r ** 3 + this.R ** 3) / r).add(at); },
    // kind: 'bright' for the dome of pale light, 'clear' for the hollow of air
    // big: how big it is, 1 for a deep SLBM
    start(x, y, z, how = 'bright', big = 1) {
      size = fOf.value = big; share = surfaceShare(y); spent = spentAt(share); topOf.value = size * share; kOf.value = K * big; quick = Math.sqrt(big); open = vents(y, big);
      at.set(x, y, z); t = real = 0; on = true; kind = how; waved = false; events.forEach((e) => (e.done = false)); surveyGround(terrain, at, ground); for (const k in sea) if (sea[k].isVector4) sea[k].w = sea[k].z = 0; sea.mound.w = 200; sea.glow.w = 300;
      foot = terrain ? (terrain.heightAt(x, z) - y) / kOf.value : -999; hug = soft(1.1, 0.35, -foot / 130); climb = planPlume(path, -from(), share);
      bits = Array.from({ length: PLUME.bits }, (_, i) => ({ born: climb * (0.16 + 0.68 * (i + Math.random() * 0.7) / PLUME.bits), turn: i * 2.4 + Math.random(), size: rand(0.12, 0.22), lag: rand(0.35, 0.6), low: rand(-0.45, 0.15) }));
    },
    skip(age) { real = age / quick; for (let left = real * PACE; left > 1e-6;) { const k = paceAt(t), edge = t < C ? C : t < surfaceAt() ? surfaceAt() : 1e9, q = Math.min(left * k, edge - t + 1e-7); t += q; left -= q / k; } for (const e of events) e.done = t >= e[0]; },
    clear() { on = false; t = real = -1; for (const o of all) o.visible = false; waved = false; },
    update(dt, camera, under, steps = 56) {
      if (!on) return; over.eye.copy(camera.position); dt /= quick; real += dt; const away = Math.hypot(camera.position.x - at.x, camera.position.z - at.z), seen = under && away < DEEP.unseen; const slow = dt * PACE, t0 = t; for (let left = slow; left > 1e-6;) { const k = paceAt(t), edge = t < C ? C : t < surfaceAt() ? surfaceAt() : 1e9, q = Math.min(left * k, edge - t + 1e-7); t += q; left -= q / k; } dt = t - t0; if (t > DEEP.last * PACE) { this.clear(); return; }
      for (const e of events) if (!e.done && t >= e[0]) { e.done = true; e[1](); }
      const R = cavityAt(t), s = t - C, L = lightAt(t, kind), out = Math.min(1, t / C), f = frothAt(s), since = Math.max(0, s) / PACE, start = from(), swell = sea.mound.z / size;
      const mid = s <= 0 ? at.y / size : since < climb ? start + along(path, since, 0) : start + along(path, climb, 0) + (along(path, since, 0) - along(path, climb, 0)) * spent + ((domeAt(Math.min(since - climb - PUSH, 0.9)) - domeAt(-PUSH)) * share + 24 * share * soft(0, 1.3, since - climb)) * (1 - spent); // once it has struck, it goes up with the water it is pushing
      // the hollow
      const body = kind === 'clear' ? clear : bright; bright.visible = clear.visible = false; body.visible = seen && R > 0.5; let u = body.material.uniforms;
      if (body.visible) {
        u.uAt.value.copy(at); u.uR.value = R; u.uBound.value = R * 1.45 + 50 * hug; u.uAge.value = t; u.uHug.value = hug; u.uFoot.value = foot; u.uL.value = L; const fall = soft(0.60, 1, out);
        if (kind === 'clear') { u.uRough.value = 0.035 + 0.05 * soft(0, 0.4, out) + 0.24 * fall; u.uRipple.value = 0.25 + 0.75 * soft(0.25, 0.7, out); u.uMist.value = 0.72 * soft(0.04, 0.30, out); u.uDense.value = 0.10 * soft(0.1, 0.5, out) + 0.30 * fall; u.uHeat.value = 6 * Math.exp(-t / 0.18) + 0.5 * Math.exp(-t / 0.7); }
        else { u.uRough.value = 0.04 + 0.06 * soft(0, 0.5, out) + 0.24 * fall; u.uHeat.value = 5 * Math.exp(-t / 0.2) + 2.2 * Math.exp(-t / 1.7) + 0.45 * Math.exp(-t / 5); u.uGlow.value = 3 * Math.exp(-t / 0.35) + 1.7 * Math.exp(-t / 3.2) + 0.12; u.uShell.value = 2 * Math.exp(-t / 0.4) + 2.0 * Math.exp(-t / 3.6); u.uThin.value = soft(0.1, 0.6, out) * (1 - fall); }
      }
      // the silt
      const silty = hug * (1 - soft(20, 32, t)), ring = 1.13 * (t < C * 0.5 ? R : 130) * (1 - 0.30 * soft(C * 0.55, C + 3, t)) + 4 * Math.max(0, s - 2) * soft(2, 5, s), rolled = 0.9 * (t < C * 0.5 ? R : 130) - 40 * soft(C * 0.55, C + 3, t); siltFar.visible = seen && away < 1900 && silty > 0.01; siltNear.visible = siltFar.visible; siltNear.renderOrder = s > 0 ? 5.75 : 5.65;
      if (siltNear.visible) for (const o of [siltFar, siltNear]) { u = o.material.uniforms; u.uAt.value.copy(at); u.uFoot.value = foot; const high = 10 + 16 * soft(0, 1.8, t) - 6 * soft(C, C + 7, t), tall = s > 0 ? 56 * (1 - Math.exp(-((s / 3.4) ** 1.6))) : 0, head = 10 + 58 * (1 - Math.exp(-Math.max(0, s) / 4.0));
        u.uRing.value.set(ring, 26 + 26 * soft(0.2, 3, t) + 40 * soft(0, 8, s), high, rolled); u.uPlume.value.set(30 + 16 * soft(0, 6, s), tall, head, 60 * (1 - Math.exp(-Math.max(0, s) / 3))); u.uHole.value = R; u.uTop.value.set(foot - 110, foot + Math.max(high * 1.9 + 115, tall + head * 1.4)); u.uBound.value = ring + 26 + 90 * soft(0.2, 3, t) + 40 * soft(0, 8, s); u.uL.value = Math.min(L, 2.2); u.uLampY.value = foot + 12 + R * 0.35 + 38 * soft(-0.8, 2, s); u.uAmount.value = soft(0.02, 0.3, t); u.uFade.value = silty; u.uPart.value = o === siltFar ? 0 : 1; if (s > 0) u.uCore.value.set((mid - at.y / size) / K, along(path, since, 1) * 0.80 * soft(0, 0.9, s) * (1 - soft(climb, climb + 2, since)) / K); else u.uCore.value.set(0, 0); }
      // the gas that is left, on its way up, and the fizz torn off it
      const h = since - climb, met = 1 - spent, slam = soft(0, 1.3, h) * met, surge = soft(-1.3, 0, h) * (1 - soft(0.5, 2.4, h)) * met, gone = Math.max(soft(0.6, 4.6, h), Math.min(1, spent * 2) * soft(0.5, 1.5, since / climb)), size_ = along(path, since, 1) * (1 + 0.16 * soft(-1.4, 0, h) * met + 0.20 * slam), done = along(path, since, 2); gas.visible = seen && s > 0 && gone < 1 && !open; fizz.visible = seen && !open && since > 0.4 && since < climb + 9; fizz.geometry.instanceCount = FIZZ * (1 - 0.75 * soft(DEEP.reach, DEEP.faint, away));
      if (gas.visible) { u = gas.material.uniforms; u.uAt.value.set(at.x, mid * size, at.z); u.uR.value = size_; u.uAge.value = since; const beat = 0.13 * Math.exp(-since / 5) * Math.sin(since * 1.9), pull = soft(-2.2, -0.1, h) * met; u.uLit.value = 1 + 0.60 * surge; // it rocks between flat and tall, and is drawn up into the dome at the end
        u.uForm.value.set(1.05 + 0.10 * soft(0.8, 3, since) - beat - 0.16 * pull * (1 - slam) + 1.25 * slam, 0.95 - 0.10 * soft(0.8, 3, since) + beat * 1.2 + 0.42 * pull * (1 - slam) - 0.30 * slam, 0.62 * soft(0.5, 2.0, since) * (1 - 0.45 * soft(3, 6, since)), 0.17 * soft(0.8, 3, since)); u.uTail.value.set(size_ * (0.9 + 1.5 * soft(1.2, 5, since)), size_ * 0.85 * soft(0.8, 2.6, since) + 0.5);
        let low = -u.uTail.value.x - 10; bits.forEach((b, i) => { const g = since - b.born, v = u.uBits.value[i]; if (g <= 0 || g > 4.2) { v.w = 0; return; } const R0 = along(path, b.born, 1), y0 = along(path, b.born, 0), r = R0 * (0.80 + 0.55 * (1 - Math.exp(-g / 1.6))); v.set(Math.cos(b.turn) * r, y0 + b.low * R0 + (along(path, since, 0) - y0) * (1 - b.lag) - along(path, since, 0), Math.sin(b.turn) * r, R0 * b.size * soft(-0.4, 0.5, g) * (1 - soft(1.2, 4.2, g))); low = Math.min(low, v.y - v.w * 1.6); });
        u.uLow.value = Math.max(low, -size_ * 5); u.uSky.value.set(swell - mid, -mid); u.uThin.value = 0.35 * done + 0.65 * gone; u.uFray.value = gone; u.uGlow.value = 0.65 * Math.exp(-since / 0.8) + 0.18 * Math.exp(-since / 2.4) + 0.10 * surge; u.uBound.value = Math.max(size_ * (3.2 + 2.6 * slam) + 20, -u.uLow.value + 10) / K; }
      if (fizz.visible) { u = fizz.material.uniforms; u.uAt.value.set(at.x, start * size, at.z); u.uNow.value.set(since, -start); u.uSilt.value = hug > 0.3 ? 20 * (1 - Math.exp(-since / 4)) : -999; u.uHeat.value = Math.exp(-since / 1.8); u.uGone.value = Math.max(soft(climb + 4, climb + 9, since), spent * soft(climb, climb + 6, since)); }
      // the light
      const near = s > 0 ? Math.min(-4, open ? at.y : mid * size) : at.y + 30 * kOf.value * hug * Math.min(1, R / 60), dim = kind === 'clear' ? 0.62 : 1; for (const g of [glare, veil]) { g.visible = under && L > 0.004; g.material.uniforms.uAt.value.set(at.x, near, at.z); g.material.uniforms.uL.value = L * dim * (g === veil && g.visible ? 0.25 + 0.75 * seenPast(terrain, camera.position, veil.material.uniforms.uAt.value, 30) : 1); /* the water before a hill still shines, but not as if the hill were not there */ g.material.uniforms.uR.value = Math.max(s > 0 ? f * 0.8 : R, 42 * soft(0.5, 1, out)); } // never so narrow that it gathers into a spark
      sea.lamp.set(at.x, near + 45 * size * hug, at.z, under ? size * (t < C ? 80000 : 80000 - 54000 * soft(0, 1, s)) * 1.6 * Math.min(L, 3) : 0); sea.flare.set(at.x, near, at.z, under ? Math.min(1.15, L * 1.1) : 0);
      // the water that goes with it, and streaks as long as the shutter is open
      const push = pushAt(t), was = pushAt(Math.max(0, t - 0.045)); specks.visible = under && away < DEEP.faint; u = specks.material.uniforms; u.uAt.value.copy(at); u.uNow.value = push; u.uWas.value = was; u.uL.value = Math.max(L, 0.6) * (kind === 'clear' ? 1 : 2.2); u.uAge.value = t; u.uSpin.value = s > 0 ? 1 - Math.exp(-s / 3) : 0; u.uFade.value = 1 - soft(8, 16, s);
      { const h = since - climb, hit = (q) => h >= q && h - dt / PACE < q, sky = sea.mound.z; if (under && !open && hit(-0.05)) { // the blow itself: water and froth thrown out along the underside of the sea, and down
          for (let i = 0; i < 700 * size * (1 - spent); i++) { const a = Math.random() * 6.2832, v = rand(30, 150) * quick, c = Math.cos(a), z = Math.sin(a), r = rand(10, 45) * size; effects.emit('bubble', at.x + c * r, sky * 0.5 - rand(4, 26), at.z + z * r, c * v, rand(-34, 10), z * v, rand(0.2, 0.8), rand(2, 5), 1.1, 0.6); }
          for (let i = 0; i < 60 * (1 - spent); i++) { const a = Math.random() * 6.2832, v = rand(25, 85) * quick, c = Math.cos(a), z = Math.sin(a), r = 30 * size; effects.emit('cloud', at.x + c * r, -rand(6, 22) * size, at.z + z * r, c * v, rand(-16, 2), z * v, rand(14, 30) * size, rand(2.5, 5), 1.3, 0.16); } }
        // One that blows straight out: where the hollow cuts through the sea the sea is torn white round it
        if (open) { const now = real / Math.sqrt(size), cut = Math.sqrt(Math.max(0, (R * size * K) ** 2 - at.y * at.y)), wide = Math.max(cut * 1.55, size * (50 + 190 * (1 - Math.exp(-now / 1.3)))); sea.slam.set(wide, soft(0.1, 0.5, now) * (1 - soft(4.5, 10, now)), 0, 0); }
        else sea.slam.set(h > -0.12 ? size * (0.2 + 0.8 * share) * (30 + 310 * (1 - Math.exp(-(h + 0.12) / 1.2))) : 0, (1 - spent) * soft(-0.12, 0.18, h) * (1 - soft(2.5, 9, h)), 0, 0); }
      this.above(dt, L, s, under, slow); const run = (t0) => (real - t0) * quick * PACE * SHOCK; front.update(camera, under, at, 45 * size * hug, ground, [[run(0), size], [run(fell()), 0.35 * size], [open ? 0 : run(realAt(strikeAt())), 0.30 * size, true]], PACE * SHOCK, size);
    },
    // What is seen from above
    above(dt, L, s, under, slow) {
      const now = real * PACE, FAST = SHOCK * quick, first = -at.y / FAST, second = fell() * PACE + first, S = surfaceAt(), a = now - first, b = now - second, since = (t - S) / PACE, e = since > 0 ? since / Math.sqrt(share) : since, most = 0.2 + 0.8 * share, glow = sea.glow, mound = sea.mound; // e: small things rise and fall sooner. most: for what fades with depth, but not as fast
      sea.shock.set(at.x, at.z, -at.y, Math.max(0, now) * FAST); sea.torn.x = Math.max(0, now - fell() * PACE) * FAST; sea.torn.y = 0.38;
      glow.set(at.x, at.z, Math.min(1.5, L * 0.62) * most, size * (320 + 170 * Math.min(1, L)));
      const lift = (q, k) => (q > 0 && q < 5 ? k * Math.max(0, Math.sin((q / 5) * Math.PI)) * Math.exp(-q * 0.25) : 0), crack = soft(-2.4, 0.3, e) * (1 - soft(1.5, 5, e)), // the plume pushes the sea up ahead of it into a dome, faster and faster. The crown tears white, gives way, and the shoulders sink back round what comes out
        dome = domeAt(e) * (open ? soft(0, VENT.after, real) : 1), high = lift(a * 1.8, 24) + lift(b * 1.8, 5) + dome, broad = (290 - 120 * soft(-4.2, -2.4, e) + 60 * soft(-1.2, 1.0, e)) * most / share; // high, broad: the sea heaved up, in metres of the script, before it is made `share` times as big
      mound.set(at.x, at.z, high * size * share, broad * size * share); sea.torn.w = crack * (0.62 + 0.38 * share);
      if (e > 0 && !waved) { waved = true; common.wave(this); } // the wave that carries on across the sea
      sea.torn.z = (0.2 + 0.8 * share) * Math.max(a > 0 ? 0.42 * share * soft(0, 0.5, a) * (1 - soft(1.2, 5, a)) : 0, b > 0 ? 0.12 * share * soft(0, 0.5, b) * (1 - soft(1.0, 3, b)) : 0, 0.95 * soft(0.2, 3.0, e) * (1 - 0.6 * soft(8, 26, e)));
      for (const [o, k] of [[plume, 0], [burst, 0], [spray, 1e-4]]) o.renderOrder = farFirst(Math.hypot(over.eye.x - at.x, over.eye.z - at.z)) + k;
      plume.visible = !under && share > 0.2 && a > 0 && a < 4.6 && e < 0; let u = plume.material.uniforms;
      if (plume.visible) { const q = a / 4.6, h = 4 * 62 * q * (1 - q); u.uTall.value.set(170 + 60 * q, Math.max(2.1, h * share), 0.25); u.uSurge.value.set(120, 20, 0); u.uThin.value = 0.30 + 0.62 * q; u.uUp.value = h * share * 0.6; u.uGlow.value = Math.min(1, L); u.uAt.value.set(at.x, 0, at.z); u.uBound.value = Math.max(u.uTall.value.x * 1.35, u.uTall.value.y * 1.5); }
      // The burst: thrown up, hangs, comes apart from the top and rains down, and the mist rolls out from where it lands
      const crest = (size < 1 ? (TIDE.from + TIDE.speed * since * quick) / size : GREAT.from + GREAT.speed * since) / share, flung = reachOf(e), top = Math.max(20, (TOP * 1.12 + SINK * 0.8) * flung - SINK * 0.8 * e);
      burst.visible = !under && e > 0.03 && e < 40; for (const o of [burst, spray]) o.material.uniforms.uDome.value.set(high, broad, 18 + 420 * soft(0, 2.0, e) ** 1.1); u = burst.material.uniforms; const rolled = Math.max(0, e - 5), roll = 170 + 520 * (1 - Math.exp(-rolled / 13)), rise = 30 + 74 * soft(5, 15, e);
      sea.crowd = !burst.visible ? 0 : e < 14 ? 1 : 0.6; u.uSteps.value = Math.round(96 * (0.35 + 0.65 * crowded()) * (e < 14 ? 1 : 0.8) * (0.6 + 0.4 * share)); sea.share = !burst.visible || e < 8 ? 1 : e < 14 ? 0.7 : 0.45; // the falling column thins out and needs fewer pixels
      if (burst.visible) { u.uAt.value.set(at.x, 0, at.z); u.uE.value = e; u.uCrest.value = crest; u.uReach.value = flung; u.uTorn.value.set(1.05 * soft(7.5, 22, e), soft(6, 11, e) * (1 - soft(24, 34, e)), 1 - soft(21, 31, e), soft(4, 10, e) * 0.62 * (1 - soft(13, 25, e))); u.uRoll.value.set(roll, rise, 1.6 * (1 - Math.exp(-rolled / 12)), 0); u.uTall.value = Math.max(top * 1.05, rise * 1.9); u.uSide.value = Math.max(WIDE * 1.2 * (1 + flung * 0.36), roll + rise * 1.6); }
      spray.visible = !under && e > 0 && e < 34; u = spray.material.uniforms; if (spray.visible) { u.uAt.value.set(at.x, 0, at.z); u.uE.value = e; u.uFront.value = crest; spray.geometry.instanceCount = JETS * CLOTS + (size < 1 || share < 0.9 ? 0 : TORN + FOOT); u.uCol.value.set(WIDE * 0.8 * (1 + flung * 0.12) * (1 - soft(12, 20, e)) + 1, top * 0.62); }
      const hit = (q) => q > 0 && q <= slow; if (under) return;
      // Spurts through the crown before it goes, more and more of them
      if (e > -1.3 && e < 0.7) for (let n = dt / PACE * 1500 * most * soft(-1.3, 0.1, e) * (1 - soft(0.3, 0.7, e)); n > 0; n--) { if (n < 1 && Math.random() > n) break; const g = Math.random() * 6.2832, r = (30 + 95 * soft(-1.3, 0.5, e)) * size * share * Math.sqrt(Math.random()), k = 1 - r / size / share / 170, slow = quick * Math.sqrt(share), c = Math.cos(g), z = Math.sin(g); effects.emit('spray', at.x + c * r, mound.z * Math.exp(-((r / mound.w) ** 3)) - 2, at.z + z * r, c * rand(2, 16) * slow, ((rand(12, 34) + 60 * soft(-0.8, 0.4, e) * Math.random()) * k + 20) * slow, z * rand(2, 16) * slow, rand(4, 12) * size * share ** 0.7, rand(1.6, 3.2) * slow, 1.6, 0.5); }
      if (hit(a) || hit(b)) { const k = (hit(a) ? 1 : 0.55) * share; for (let i = 0; i < 1500 * k * size; i++) { const g = Math.random() * 6.2832, r = 250 * size * Math.sqrt(Math.random()); effects.emit('spray', at.x + Math.cos(g) * r, 1, at.z + Math.sin(g) * r, Math.cos(g) * rand(0, 6), rand(8, 44) * quick * (1 - (r / size / 270) ** 2) * k + 3, Math.sin(g) * rand(0, 6), rand(1.2, 5), rand(2.5, 6), 1.2, 0.4); } }
    },
    // The dazzle, drawn over the finished picture. `dazzle` turns it down
    post(renderer, camera, under, dazzle = 1) {
      if (!on) return; const p = over.v.copy(at); p.y += 45 * size * hug; const dist = camera.position.distanceTo(p) / size; p.project(camera); const ahead = p.z < 1;
      const W = dazzleAt(dist) * dazzle * (under ? 1 : 0.35 * (0.3 + 0.7 * share)), hold = 0.15 + 0.45 * W, w = W * Math.exp(-Math.max(0, t - hold) / (0.3 + 0.85 * W));
      if (w > 0.0001) { const u = blind.material.uniforms; u.uW.value = w; u.uAspect.value = camera.aspect; if (ahead) u.uAt.value.set(clamp(p.x, -1.6, 1.6), clamp(p.y, -1.6, 1.6)); else u.uAt.value.set(0, 0); pass(renderer, blind); }
    },
  };
}

// All the deep blasts there are. Each is drawn in full: the first is made ready with the rest of the game, the others when they are needed
export function createDeepNukes(scene, effects, terrain) {
  const square = new THREE.PlaneGeometry(2, 2);
  const size = new THREE.Vector2(), copy = { value: null };
  const grab = (renderer) => { // what has been drawn so far, to be seen bent through water
    renderer.getDrawingBufferSize(size); if (!copy.value || copy.value.image.width !== size.x || copy.value.image.height !== size.y) { copy.value?.dispose(); copy.value = new THREE.FramebufferTexture(size.x, size.y); copy.value.minFilter = copy.value.magFilter = THREE.LinearFilter; }
    renderer.copyFramebufferToTexture(copy.value); return copy.value;
  };
  const over = { scene: new THREE.Scene(), cam: new THREE.Camera(), v: new THREE.Vector3(), eye: new THREE.Vector3() };
  const flat = (uniforms, fragmentShader, more) => { const o = new THREE.Mesh(square, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader, ...more })); o.frustumCulled = false; over.scene.add(o); return o; };
  const blind = flat({ uW: { value: 0 }, uAt: { value: new THREE.Vector2() }, uAspect: { value: 1 } }, /* glsl */ `varying vec2 vN; uniform float uW, uAspect; uniform vec2 uAt;
      void main() { // the eye is dazzled: white all over when it is close, and strongest towards the blast when it is not
        vec2 d = (vN - uAt) * vec2(uAspect, 1.0); float r = length(d), band = exp(-d.y * d.y * 26.0) * exp(-abs(d.x) * 0.55), a = pow(uW, 0.72) * (0.72 + 0.28 * exp(-pow(abs(r), 2.0) * 0.9) + 0.22 * band); a = mix(a, 1.0, smoothstep(0.80, 1.0, uW));
        gl_FragColor = vec4(clamp(a * mix(vec3(0.80, 0.93, 0.98), vec3(1.0), smoothstep(0.2, 0.8, a)), 0.0, 1.0), 1.0); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor });
  const pass = (renderer, o) => { const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(over.scene, over.cam); renderer.autoClear = auto; };
  const lamp = new THREE.PointLight(0x8fd2ff, 0, 1400, 1.1); scene.add(lamp); // only one, for the brightest: another light would make every material compile again
  const common = { square, copy, grab, over, blind, pass, wave: (n) => (n.size < 1 ? startTide(n.at.x, n.at.z, NUKETORP.wave, n.t - n.surfacing, n.share) : startGreat(n.at.x, n.at.z, n.t - n.surfacing, n.share)) };
  const all = [createDeepNuke(scene, effects, terrain, common)], live = () => all.filter((n) => n.on); let was = false;
  const gather = (eye) => {
    let i = 0, best = null, most = 0; coarseness.share = coarseness.crowd.deep = 0;
    for (const n of all) {
      if (!n.on) continue; const s = n.sea, k = s.lamp.w / (1 + (eye ? eye.distanceToSquared(n.at) : 0) / 2.5e5); shared.uShocks.value[i].copy(s.shock); shared.uTorn.value[i].copy(s.torn); shared.uMounds.value[i].copy(s.mound); shared.uDeepGlows.value[i].copy(s.glow); shared.uSlams.value[i].copy(s.slam); i++;
      coarseness.share = Math.max(coarseness.share, s.share); coarseness.crowd.deep += s.crowd; if (!best || k > most) { best = s; most = k; }
    }
    shared.uDeeps.value = i; coarseness.share ||= 1; if (!i && !was) return;
    if (best) { shared.uFlare.value.copy(best.flare); lamp.position.set(best.lamp.x, best.lamp.y, best.lamp.z); lamp.intensity = best.lamp.w; } else { shared.uFlare.value.w = 0; lamp.intensity = 0; }
    was = !!i; shared.uReach.value = was ? 500 : 190;
  };
  return {
    get live() { return live(); }, fallen: all[0].fallen,
    // The one that went off here, or null
    of: (q) => live().filter((n) => Math.hypot(n.at.x - q.x, n.at.z - q.z) < 40).sort((a, b) => a.t - b.t)[0] ?? null,
    warm: (renderer, camera) => all[0].warm(renderer, camera),
    // age: seconds since it went off, for somebody who comes back into a round that goes on
    start(x, y, z, age = 0, size = 1) {
      let n = all.find((q) => !q.on); if (!n && all.length < DEEPS) all.push((n = createDeepNuke(scene, effects, terrain, common)));
      if (!n) { n = all.reduce((a, b) => (b.t > a.t ? b : a)); n.clear(); } // sixteen already: the oldest makes way
      n.start(x, y, z, 'clear', size); if (age > 0) n.skip(age); return n;
    },
    clear() { for (const n of all) if (n.on) n.clear(); gather(null); },
    // told(what, at): the moment one strikes the surface from below, and the moment it breaks out
    update(dt, camera, under, told) {
      for (const n of all) { if (!n.on) continue; const from = n.t; n.update(dt, camera, under); if (n.on) for (const [what, at] of [['strike', n.striking], ['burst', n.surfacing]]) if (from < at && n.t >= at) told?.(what, n.at, n.size, n.share); }
      gather(camera.position);
    },
    post(renderer, camera, under, dazzle) { for (const n of all) n.post(renderer, camera, under, dazzle); },
  };
}
