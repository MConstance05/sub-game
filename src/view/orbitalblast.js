// The strike of the orbital missile. A white dome swells on the water, turns into a ball of rolling golden fire with a crown of water jets
// thrown out round its foot, climbs on a stem into a dark cloud, and blows away. It is worked out as a real volume, at a lower resolution
// than the screen, and laid over the picture with its own depth, so islands and ships stand in front of it or inside it.
import * as THREE from 'three';
import { buildFor, sameStrip } from './coarse.js';
import { shared } from './water.js';
import { swellAt, rolling } from './waves.js';
import { billows, soft } from './nuclear.js';
import { seenPast } from './insight.js';

export const BLAST = { last: 46 }; // seconds until the last of the smoke is gone
const K = { value: 1 };

// How far the shock has gone through the air. It does its harm as it passes, at the speed of ORBITAL.shock in src/sim/constants.js
export const frontAt = (s) => 60 + 650 * s;

// How big everything is, `s` seconds after it went off
export function blastAt(s) {
  const grown = 1 - Math.exp(-((s / 0.36) ** 0.74)), late = 1 - Math.exp(-s / 11), roll = soft(2.2, 13, s);
  const R = 455 * grown + 150 * late; // the ball of fire
  const rise = 1010 * (1 - Math.exp(-((Math.max(0, s - 1.2) / 13) ** 1.3)));
  return {
    R, H: R * (0.16 + 0.54 * soft(0.2, 2.2, s)) + rise, // its middle
    ring: R * 0.62 * roll, tube: R * (1 - 0.46 * roll), roll: 0.45 * roll,
    crown: 960 * (1 - Math.exp(-Math.max(0, s - 0.08) / 0.95)) + 150 * (1 - Math.exp(-s / 4)), sag: Math.max(0, s - 1.8) ** 2 * 9.5, crownOn: soft(0.15, 0.7, s) * (1 - soft(4.2, 10.5, s)),
    surge: Math.max(190 + 900 * (1 - Math.exp(-s / 10)), R * 1.42 * soft(0.05, 0.4, s)), mist: 46 + 80 * soft(1, 12, s) + 120 * soft(0.1, 0.5, s) * Math.exp(-s / 1.8), mistOn: soft(0.15, 0.9, s) * (1 - soft(17, 34, s)), // the mist always reaches past the foot of the ball
    stem: 70 + 95 * soft(1.5, 9, s), stemOn: soft(1.2, 4, s),
    heat: 1.0 * Math.exp(-((s / 0.80) ** 1.4)) + 1.0 * Math.exp(-((s / 13) ** 1.5)), // over 1 it is white all through
    gone: soft(21, BLAST.last, s),
  };
}

const VOLUME = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uLumps; uniform vec3 uAt, uSunDir, uAmbient, uSunCol; uniform vec4 uBall, uCrown, uSurge; uniform vec4 uStem; uniform vec2 uBound; uniform float uInside, uAge, uSteps, uFloor, uSize, uWall; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; in vec3 vRay;
  layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outFar;
  float lump(vec3 p) { return textureLod(uLumps, p, 0.0).r; } // from 0 to 1. Where even the most it can add makes no smoke, it is not looked up
  float sq(float a) { return a * a; }
  // uBall: height of its middle, radius of the ring it rolls round, thickness, how far it has rolled. uStem: width, heat, how much has blown away, how much stem there is
  // The ball: x thickness, y heat, z distance to it, w how far out on a billow
  vec4 ball(vec3 p, bool fine) {
    p.xz /= 1.14; float squash = p.y < uBall.x ? mix(0.68, 1.0, clamp(uBall.w / 0.45, 0.0, 1.0)) : 1.0; p.y = uBall.x + (p.y - uBall.x) * squash; float r = length(p.xz), B = uBall.z; // wide, and full right down to the sea
    vec2 dir = p.xz / max(r, 0.01), t = vec2(r - uBall.y, (p.y - uBall.x) * 1.06); float away = length(t), turn = uBall.w * (1.0 - smoothstep(0.3, 1.0, away / (uBall.y + B * 0.6))), c = cos(turn), s = sin(turn);
    vec2 q = mat2(c, -s, s, c) * t; vec3 at = vec3(dir * (uBall.y + q.x), q.y / squash).xzy / B + vec3(0.0, -(0.42 * (1.0 - exp(-uAge * 0.16)) + min(uAge, 14.0) * 0.006), 0.0);
    float ring = away - B, dome = length(vec3(p.x, (p.y - uBall.x - B * 0.05) * 1.32, p.z)) - uBall.y - B * 0.78, d = uBall.y < 1.0 ? length(vec3(p.x, p.y - uBall.x, p.z)) - B : min(ring, dome);
    if (d > B * 0.75) return vec4(0.0, 0.0, d - B * 0.45, 0.0);
    float a = lump(at * 0.30 + 0.11), b = lump(at * 0.80 + vec3(0.3, 0.7, 0.1) + a * 0.05), n = a * 0.52 + b * 0.34, e = 0.5; if (fine) { e = lump(at * 1.95 + b * 0.10 + 0.4); n += e * 0.15 + 0.07 * (lump(at * 4.7 + a * 0.2) - 0.35); } else n += 0.085;
    d -= (n - 0.50) * B * 0.92 * mix(0.35, 1.0, smoothstep(0.1, 1.2, uAge)); d += uStem.z * B * (0.10 + 1.5 * (1.0 - a) + 0.9 * (1.0 - b));
    float up = clamp((p.y - uBall.x) / B * 0.5 + 0.5, 0.0, 1.0), deep = clamp(-d / (B * 0.5), 0.0, 1.0);
    return vec4(clamp(-d / (B * (mix(0.13, 0.036, clamp(uStem.y * 1.6, 0.0, 1.0)) + 0.50 * uStem.z)), 0.0, 1.0), a * 0.55 + b * 0.35 + e * 0.30 + deep * 0.35, d, smoothstep(0.42, 0.86, b * 0.58 + e * 0.42));
  }
  // The crown: jets of water that all come from the point of impact. x thickness, y how far out along the jet, z how bright it is
  float even(float x) { return clamp((x - 0.44) * 2.25, 0.0, 1.0); } // the noise, spread over 0 to 1
  vec3 crown(vec3 p) {
    if (uCrown.z < 0.01) return vec3(0.0); float k0 = length(p) / uCrown.x; p.y += uCrown.y * min(k0 * k0, 1.4); float r = length(p), k = r / uCrown.x; if (k > 1.25 || p.y < -30.0 || p.y > 0.98 * r) return vec3(0.0);
    vec3 d = p / max(r, 1.0); float lift = d.y, a = even(lump(d * 0.62 + 0.21)), b = even(lump(d * 1.7 + vec3(0.1, 0.5, 0.3) + k * 0.03)), c = even(lump(d * 4.3 + vec3(k * 0.10)));
    float f = even(lump(d * 9.5 + vec3(0.7, 0.2, k * 0.12))), jet = b * 0.46 + c * 0.32 + f * 0.24, len = (0.40 + 0.22 * a + 0.55 * jet) * mix(1.08, 0.86, smoothstep(0.1, 0.85, lift)) * smoothstep(-0.05, 0.04, lift);
    float ray = smoothstep(0.34, 0.60, jet + 0.42 * (1.0 - k) - 0.06), soft_ = smoothstep(len * 1.04, len * 0.70, k); if (soft_ <= 0.0 || (ray <= 0.0 && k >= 0.38)) return vec3(0.0); float tip = even(lump(d * 6.0 + vec3(0.3, k * 0.9 - uAge * 0.13, 0.4))), puff = even(lump(p / 190.0 + vec3(0.0, -uAge * 0.03, 0.0)));
    float thick = soft_ * mix(1.0, tip, smoothstep(0.45, 1.0, k / max(len, 0.05))) * mix(ray, 1.0, 0.6 * smoothstep(0.38, 0.10, k)) * (0.80 + 0.35 * puff) * (1.0 - smoothstep(0.86, 0.98, lift));
    return vec3(clamp(thick, 0.0, 1.0) * uCrown.z, k / max(len, 0.05), jet * 0.88 + puff * 0.12);
  }
  // Mist rolling out over the sea, and the stem of steam
  float low(vec3 p) {
    float r = length(p.xz), h = uSurge.y, sum = 0.0;
    if (uSurge.z > 0.01 && p.y < h * 2.4 && abs(r - uSurge.x * 0.66) < uSurge.x * 0.55 + 60.0) { float w = uSurge.x * 0.55 + 60.0, ring = 1.0 - smoothstep(0.55, 1.0, abs(r - uSurge.x * 0.66) / w); if (0.48 + 0.35 * ring > max(p.y, 0.0) / (h * 1.9)) { float n = lump(vec3(p.xz / 520.0 - normalize(p.xz + 0.01) * uAge * 0.03, p.y / 300.0).xzy) * 0.6 + lump(p / 390.0 + vec3(0.2, -uAge * 0.01, 0.0)) * 0.4; sum = max(sum, smoothstep(0.0, 0.50, n + 0.35 * ring - 0.62 + 0.25 * (lump(vec3(p.xz / 700.0, 0.3)) - 0.6) - max(p.y, 0.0) / (h * 1.9)) * ring * uSurge.z * 0.55); } }
    float core = 120.0 + uCrown.x * 0.17; if (uCrown.z > 0.01 && r < core + 60.0 && p.y < core * 0.6 + 40.0 && length(vec3(p.x, max(p.y, 0.0) * 1.7, p.z)) < core + 51.0) { float n = lump(p / 105.0 + vec3(0.0, -uAge * 0.10, 0.0)) * 0.6 + lump(p / 46.0 - vec3(0.0, uAge * 0.16, 0.0)) * 0.4, w = core, d = length(vec3(p.x, max(p.y, 0.0) * 1.7, p.z)) - w - (n - 0.66) * 150.0; sum = max(sum, clamp(-d / 26.0, 0.0, 1.0) * uCrown.z * 1.25); } // the boiling mound of foam in the middle
    if (uStem.w > 0.01 && p.y < uBall.x && r < uStem.x * 4.0) { float y = clamp(p.y / max(uBall.x, 1.0), 0.0, 1.0), wide = uStem.x * (0.72 + 1.1 * exp(-max(p.y, 0.0) / 110.0) + 0.75 * smoothstep(0.55, 1.0, y)); if (r < wide * (1.85 - 0.5 * uStem.z)) { float n = lump(vec3(p.x, p.y - uAge * 34.0, p.z) / 760.0) * 0.6 + lump(vec3(p.x, p.y - uAge * 40.0, p.z) / 330.0 + 0.4) * 0.4, d = (r - wide) - (n - 0.5) * wide * 1.7 + uStem.z * wide * 0.5; sum = max(sum, smoothstep(0.0, 1.0, -d / (wide * 0.60)) * uStem.w * mix(1.0, 0.45, smoothstep(0.2, 0.9, uStem.z))); } }
    return sum;
  }
  // From soot through deep orange and gold to a pale cream, as in the references
  vec3 fire(float h) { vec3 c = mix(vec3(0.060, 0.026, 0.010), vec3(0.36, 0.145, 0.026), smoothstep(0.0, 0.28, h)); c = mix(c, vec3(0.80, 0.42, 0.085), smoothstep(0.24, 0.55, h)); c = mix(c, vec3(1.0, 0.75, 0.28), smoothstep(0.52, 0.86, h)); return mix(c, vec3(1.0, 0.92, 0.68), smoothstep(0.90, 1.35, h)); }
  void main() {
    vec3 ray = normalize(vRay), eye = (cameraPosition - uAt) / uSize, lo = vec3(-uBound.x, uFloor, -uBound.x), hi = vec3(uBound.x, uBound.y, uBound.x), a = (lo - eye) / ray, b = (hi - eye) / ray, n = min(a, b), f = max(a, b);
    float from = max(max(n.x, n.y), max(n.z, 0.0)), to = min(f.x, min(f.y, f.z)); if (to <= from) discard;
    float heat = uStem.y, near_ = uInside * 0.94, least = max(uBall.z * 2.6, (to - from) * 0.55) / uSteps, t = from + least * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), left = 1.0, front = -1.0, far = 0.0; vec3 sum = vec3(0.0);
    vec3 heart = vec3(0.0, uBall.x, 0.0); float glowing = min(heat, 1.0);
    for (float i = 0.0; i < uSteps * 1.7; i++) { if (t > to) break; vec3 p = eye + ray * t; vec4 c = ball(p, true); vec3 j = crown(p); float m = low(p), ds = least;
      if (c.x > 0.01) { // the fire. Its surface is dark where the billows are cold and glows from the creases and from inside
        float big = lump(vec3(p.x, p.y - uBall.x, p.z) / uBall.z * 0.13 + 0.37), up = clamp((p.y - uBall.x) / uBall.z * 0.5 + 0.5, 0.0, 1.0), shade = ball(p + uSunDir * uBall.z * 0.16, false).x;
        float mid = 1.0 - smoothstep(0.0, 0.85, length(p.xz - ray.xz * dot(p.xz, ray.xz)) / (uBall.y + uBall.z)), h = (c.y - 0.80) * 1.9 + (big - 0.50) * 1.15 + 0.08 + 0.26 * mid * mid * smoothstep(-0.75, 0.05, (p.y - uBall.x) / uBall.z) + 0.60 * exp(-uAge * 1.0); h = h * (0.40 + 0.60 * glowing) - 0.45 * (1.0 - glowing); float crust = 0.80 * smoothstep(0.9, 2.6, uAge); h = mix(h * (0.34 + 0.90 * c.w), h * 0.62 + glowing * (0.03 + 0.98 * (1.0 - smoothstep(0.16, 0.72, c.w)) * (0.62 + 0.55 * mid * smoothstep(-0.75, 0.05, (p.y - uBall.x) / uBall.z) + 1.7 * (big - 0.66))) - 0.05 + 0.16 * (c.w - 0.8), crust); // at first the billows glow, then they crust over and the fire shows in the gaps
        h += max(heat - 1.0, 0.0) * 1.3; // bright billows with dark seams between them
        vec3 smoke = (uAmbient * (0.40 + 0.95 * up) + uSunCol * exp(-shade * 2.4)) * mix(vec3(0.36, 0.32, 0.29), vec3(0.80, 0.75, 0.70), 1.0 - glowing) * mix(0.55 + 0.6 * c.w, 0.72 + 0.42 * smoothstep(0.35, 1.15, c.y), 1.0 - glowing); vec3 col = fire(clamp(h, 0.0, 1.3)) * smoothstep(-0.25, 0.25, h) + smoke * (1.0 - smoothstep(0.0, 0.5, h) * 0.8);
        float o = 1.0 - exp(-c.x * ds * mix(9.0, 26.0, glowing) * (1.0 - 0.72 * exp(-pow(abs(uAge), 2.0) * 1.6)) / uBall.z) * (1.0 - near_ * smoothstep(1100.0, 250.0, t)); sum += col * o * left; far += t * o * left; left *= 1.0 - o; }
      float w = max(j.x, m * 0.8);
      if (w > 0.01) { // spray and mist, lit by the fire above and behind them
        vec3 L = heart - p; float D = length(L), near = clamp(1.25 - (D - uBall.z) / (uBall.z * 1.5 + 200.0), 0.0, 1.25), tall = smoothstep(-0.05, 0.75, p.y / (uCrown.x * 0.55 + 60.0)), back = 0.5 + 0.5 * dot(normalize(L), ray); // light through it, when the fire is behind
        float spray = step(m * 0.8, j.x), reach = length(p) / uCrown.x, ahead = smoothstep(-0.35, 0.55, dot(p, -ray) / max(length(p), 1.0)), high = smoothstep(0.02, 0.42, p.y / uCrown.x), end = smoothstep(0.45, 1.0, j.y), jet = near * (0.10 + 0.95 * smoothstep(0.30, 0.85, j.z)) * mix(1.15, 0.55 + 0.75 * end, ahead) * (0.05 + 0.95 * max(high, end * 0.6)) * smoothstep(0.10, 0.60, reach + 0.20 * end), lit = mix(near * (0.10 + 0.8 * tall + 0.95 * exp(-uAge * 0.75)) * (0.45 + 0.6 * back), jet * 1.45, spray); // the jets on this side stand dark against the fire, and only their ends let it through
        vec3 col = mix(vec3(0.13, 0.052, 0.018), vec3(1.0, 0.60, 0.19), smoothstep(0.0, 1.0, lit)) * (0.42 + 0.63 * min(lit, 1.0)) * glowing + (uAmbient * 0.95 + uSunCol * 0.55) * pow(1.0 - glowing * 0.96, 1.4); if (spray < 0.5) { vec3 g = p / 560.0 - vec3(0.0, uAge * 0.065, 0.0); float q0 = lump(g) * 0.65 + lump(g * 2.17 + 0.31) * 0.35, q1 = lump(g + uSunDir * 0.07) * 0.65 + lump(g * 2.17 + 0.31 + uSunDir * 0.12) * 0.35, side = 0.5 + 0.5 * dot(normalize(p.xz + 0.01), normalize(uSunDir.xz)); col *= clamp(0.35 + 0.55 * side + (q0 - q1) * 3.0 + (q0 - 0.62) * 1.2, 0.18, 1.7); } col = mix(col, vec3(1.0, 0.92, 0.70), clamp(heat - 1.0, 0.0, 1.0));
        float o = 1.0 - exp(-w * ds * mix(0.011 * (1.0 + 7.0 * exp(-uAge * 0.8)), 0.034, spray) * (1.0 - near_ * smoothstep(1100.0, 250.0, t))); sum += col * o * left; far += t * o * left; left *= 1.0 - o; }
      if (front < 0.0 && left < 0.7) { front = t; if ((c.x <= 0.01 && (j.x <= m * 0.8 || p.y < uSurge.y * 1.3)) || (ray.y < 0.0 && eye.y < uSurge.y * 1.3) || ray.y < uWall * length(ray.xz)) front = max(front, length(eye.xz) / max(length(ray.xz), 0.2)); } /* low smoke counts as standing at the middle of the blast, so that the wave coming out of it is in front */ if (left < 0.015) break;
      bool empty = c.x <= 0.01 && w <= 0.01; t += empty ? max(ds * 0.8, min(c.z * 0.45, p.y < max(uCrown.z > 0.01 ? uCrown.x * 1.02 : 0.0, uSurge.y * 2.4) || (uStem.w > 0.01 && length(p.xz) < uStem.x * 5.0) ? 34.0 + ds : 1e4)) : c.x > 0.01 ? ds * 0.62 : ds; }
    float o = 1.0 - left; if (o < 0.004) discard; outColor = vec4(sum + uAmbient * 0.10 * o * uInside, o) * (1.0 - 0.38 * uInside); float mid_ = far / o; if (front < 0.0 && (eye.y + ray.y * mid_ < uSurge.y * 2.4 || ray.y < uWall * length(ray.xz))) mid_ = max(mid_, length(eye.xz) / max(length(ray.xz), 0.2)); outFar = vec4((front > 0.0 ? front : mid_) * uSize, 0.0, 0.0, 1.0);
  }`;

const FACE = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function createStrike(scene, terrain) {
  const square = new THREE.PlaneGeometry(2, 2), inner = new THREE.Scene(), size = new THREE.Vector2(), at = new THREE.Vector3(), sun = shared.uSun.value;
  const vol = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { uLumps: { value: billows() }, uAt: { value: at }, uSunDir: { value: sun }, uAmbient: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uBall: { value: new THREE.Vector4() }, uCrown: { value: new THREE.Vector4() }, uSurge: { value: new THREE.Vector4() }, uStem: { value: new THREE.Vector4() }, uBound: { value: new THREE.Vector2(1, 1) }, uAge: { value: 0 }, uInside: { value: 0 }, uSteps: { value: 64 }, uSize: { value: 1 }, uFloor: { value: -12 }, uWall: { value: -9 } },
    vertexShader: 'out vec3 vRay; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: VOLUME.replace('uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; ', '') });
  { const q = new THREE.Mesh(square, vol); q.frustumCulled = false; q.layers.enableAll(); inner.add(q); } // on every layer for warm.js, as in coarse.js
  const rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter;
  const show = new THREE.Mesh(square, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uCol: { value: rt.textures[0] }, uFar: { value: rt.textures[1] }, uTexel: { value: new THREE.Vector2() }, uFade: { value: 1 }, uFog: shared.uFog, uHaze: { value: new THREE.Color() }, uWarm: { value: 0 } },
    vertexShader: 'varying vec2 vU; varying vec3 vR; void main() { vU = position.xy * 0.5 + 0.5; vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vR = v.xyz / v.w; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vR; uniform sampler2D uCol, uFar; uniform vec2 uTexel; uniform float uFade; uniform vec3 uHaze;
      void main() { vec4 c = texture2D(uCol, vU) * 0.40; float d = texture2D(uFar, vU).r, e = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? 1.0 : -1.0, mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0) * uTexel * 0.75; c += texture2D(uCol, vU + o) * 0.15; e = texture2D(uFar, vU + o).r; if (e > 0.0 && (d <= 0.0 || e < d)) d = e; }
        if (c.a < 0.004) discard; vec3 v = normalize(vR) * d; vec4 clip = projectionMatrix * vec4(v, 1.0); gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0); float haze = 1.0 - exp(-pow(d * 0.000105, 2.0)); gl_FragColor = vec4(mix(c.rgb, uHaze * c.a, haze), c.a) * uFade; }`.replace('void main', 'uniform mat4 projectionMatrix; void main') }));
  show.renderOrder = 8.4; show.frustumCulled = false; show.visible = false; scene.add(show);
  let scale = 0.6; const state = { t: 0, on: false, inside: 0, size: 1 };
  show.onBeforeRender = (renderer, _, camera) => { // the volume itself, just before it is laid over the picture
    renderer.getDrawingBufferSize(size); const k = Math.min(scale, Math.sqrt(1.8e6 / (size.x * size.y))) /* a very large screen needs no more pixels than this for soft smoke */ * (state.t > 9 ? 0.7 : 1) /* its edges have gone soft by then */, w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k)); if (rt.width !== w || rt.height !== h) rt.setSize(w, h); show.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); sameStrip(renderer, rt); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.render(inner, camera); renderer.setClearColor(col, al); renderer.autoClear = auto; renderer.setRenderTarget(was);
  };
  // The flash: a glare round the ball, and over the whole picture a golden haze with the ghost of the lens in it
  const veil = new THREE.Mesh(square, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    uniforms: { uWhere: { value: new THREE.Vector4() }, uW: { value: new THREE.Vector3() }, uAspect: { value: 1 } }, vertexShader: FACE,
    fragmentShader: /* glsl */ `varying vec2 vP; uniform vec4 uWhere; uniform vec3 uW; uniform float uAspect;
      void main() { vec2 p = vP * vec2(uAspect, 1.0), o = p - uWhere.xy * vec2(uAspect, 1.0); float r = length(o) / max(uWhere.z, 0.05); vec3 c = vec3(1.0, 0.90, 0.66) * uW.x * exp(-pow(abs(r), 2.0) * 0.55) + vec3(0.98, 0.60, 0.31) * uW.y * (0.36 * exp(-r * 0.55) + 0.40 + 0.42 * exp(-max(r - 0.85, 0.0) * 3.2) * smoothstep(0.0, 0.9, r));
        vec2 l = p + uWhere.xy * vec2(uAspect, 1.0) * 0.55; float e = length(l * vec2(0.62, 1.15)); c += vec3(0.72, 0.46, 0.14) * uW.z * (0.18 * smoothstep(1.10, 1.24, e) * smoothstep(2.6, 1.3, e)); if (uWhere.w > 0.004) { float a = atan(o.y, o.x), q = length(o), ray = (0.5 + 0.5 * sin(a * 7.0 + 1.3 + 0.6 * sin(a * 3.0))) * (0.5 + 0.5 * sin(a * 17.0 - 0.8)) * 0.7 + pow(0.5 + 0.5 * sin(a * 29.0 + 2.0), 3.0) * 0.3; c += vec3(1.0, 0.66, 0.27) * uWhere.w * ray * exp(-q * 1.15) * smoothstep(0.02, 0.30, q) * smoothstep(0.25, -0.35, o.y); } // golden shafts, down through the water
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }` }));
  veil.renderOrder = 9.2; veil.frustumCulled = false; veil.visible = false; scene.add(veil);
  // The front of the shock. The air behind it is thin for a moment, and the moisture in it turns to vapour: a white skin that races outwards, thick
  // near the blast and only a breath further off, with a softer, torn layer behind it where it dries again. Seen edge on there is more of it, so its rim shows best
  const skin = new THREE.SphereGeometry(1, 128, 40, 0, Math.PI * 2, 0, Math.PI / 2), mist = (late) => new THREE.Mesh(skin, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uR: { value: 1 }, uThick: { value: 30 }, uWet: { value: 0 }, uLate: { value: late }, uAge: { value: 0 }, uTone: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uNoise: shared.uNoise },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 w = viewMatrix * modelMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = w.xyz; gl_Position = projectionMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vN, vV, vP; uniform float uR, uThick, uWet, uLate, uAge; uniform vec3 uTone, uGlow; uniform sampler2D uNoise;
      float n(vec2 p) { return texture2D(uNoise, p).r; }
      void main() {
        float far = length(vV), face = abs(dot(normalize(vN), vV / far)), y = vP.y * uR, path = uThick / max(face, sqrt(uThick / (2.0 * uR))); // metres of vapour looked through
        vec3 q = normalize(vP); vec2 a = q.xz / (1.0 + q.y), b = a * uR / 700.0; float up = q.y * uR / 520.0; // patches keep their size in metres as it grows
        float big = n(b * 0.55 + vec2(0.13, up * 0.25)), mid = n(b * 1.9 + vec2(up * 0.6, 0.37) + big * 0.12), fine = n(b * 6.3 - vec2(0.21, up * 1.7) + mid * 0.10), layer = n(vec2(0.31, y / 760.0) + b * 0.06);
        float damp = smoothstep(0.30, 0.72, big * 0.45 + mid * 0.35 + layer * 0.35 - 0.04 + 0.10 * uWet) * (0.55 + 0.9 * fine);
        damp = mix(damp, smoothstep(0.44, 0.78, mid * 0.6 + fine * 0.45) * 1.1, uLate); // torn to rags behind the front
        float low = exp(-max(y, 0.0) / 420.0), spray = exp(-max(y, 0.0) / 26.0) * (0.5 + 0.8 * fine); // damper air low down, and water whipped off the sea at its foot
        float thick = uWet * (damp * (0.30 + 0.70 * low) + spray * 1.3 * (1.0 - 0.5 * uLate)) * path * 0.011; thick *= mix(1.0, smoothstep(0.03, 0.42, face), uLate); // no second rim inside the first
        float o = (1.0 - exp(-thick)) * smoothstep(6.0, 90.0, far) * exp(-pow(far * 0.00016, 2.0));
        float rim = pow(1.0 - face, 9.0) * (1.0 - uLate) * uWet; // the front itself, a finer line
        gl_FragColor = vec4(uTone + uGlow * (0.55 + 0.45 * low), min(o * 0.86 + rim * 0.16 * low, 0.88)); if (gl_FragColor.a < 0.003) discard;
      }` })), shell = mist(0), rags = mist(1);
  rags.renderOrder = 8.37; rags.visible = false; scene.add(rags);
  shell.renderOrder = 8.38; shell.visible = false; scene.add(shell);
  const p = new THREE.Vector3(), all = [show, veil, shell, rags];
  // How steeply one looks up at the great wave between the camera and the blast. Everything below its crest counts as standing at the middle of the
  // blast: the smoke has only one depth at each place, so near the wave it would lie in ragged patches partly before it and partly behind it
  function wall(c) {
    if (!rolling()) return -9; const x = at.x - c.x, z = at.z - c.z, far = Math.hypot(x, z), sin = x / far, cos = z / far; let up = -9;
    for (const turn of [-0.5, 0, 0.5]) { const a = sin * Math.cos(turn) + cos * Math.sin(turn), b = cos * Math.cos(turn) - sin * Math.sin(turn); for (let d = 30; d < Math.min(far, 1500); d += 30) up = Math.max(up, (swellAt(c.x + a * d, c.z + b * d, shared.uTime.value).h - c.y + 6) / d); }
    return up;
  }
  return {
    all, at, state, warm: (renderer, camera) => buildFor(renderer, inner, camera, rt),
    // size: 1 is the missile's blast, less is a smaller one. from: seconds it has been going already
    start(x, y, z, size = 1, from = 0) { at.set(x, y, z); state.t = from; state.on = true; state.size = vol.uniforms.uSize.value = size; },
    stop() { state.on = false; for (const o of all) o.visible = false; },
    // How bright the fire is and what colour, for everything it shines on
    light(out) { const s = state.t, b = blastAt(s); out.at.set(at.x, at.y + b.H * 0.9 * state.size, at.z); out.r = b.R * state.size; const k = state.on ? Math.min(1, Math.max(b.heat, 0.95 * Math.exp(-((s / 17) ** 1.7)))) * (1 - soft(20, 38, s)) : 0; out.k = k * (1 + 0.6 * Math.exp(-s / 0.5)); out.col.setRGB(1, 0.80 - 0.26 * soft(0.3, 5, s), 0.50 - 0.34 * soft(0.2, 4, s), THREE.LinearSRGBColorSpace); return out; },
    update(dt, camera, under, dusk, detail = 1) {
      if (!state.on) return; state.t += dt; const s = state.t; if (s > BLAST.last) { this.stop(); return; }
      const b = blastAt(s), z = state.size, u = vol.uniforms, day = 1 - dusk; scale = 0.38 + 0.42 * detail; u.uSteps.value = (40 + 64 * detail) * (1 - 0.35 * soft(5, 9, s)); // the smoke is soft and needs fewer
      u.uBall.value.set(b.H, b.ring, b.tube, b.roll); u.uCrown.value.set(b.crown + 1, b.sag, b.crownOn, 0); u.uSurge.value.set(b.surge, b.mist, b.mistOn, 0); u.uStem.value.set(b.stem, b.heat, b.gone, b.stemOn * (1 - b.gone)); u.uAge.value = s; { const e = camera.position, far = Math.hypot(e.x - at.x, e.z - at.z) / z, wide = Math.max((b.ring + b.tube) * 1.14, b.crownOn > 0.05 ? b.crown * 0.85 : 0, b.mistOn > 0.05 ? b.surge : 0); state.inside = u.uInside.value = soft(2.5, 6, s) * (1 - soft(wide * 0.9, wide * 1.25, far)) * (1 - soft(b.H + b.tube, b.H + b.tube * 1.4, e.y / z)); } /* in the smoke itself: it thins round the eye, so that the horizon and your own boat stay readable */ u.uFloor.value = (-at.y - 14) / z;
      u.uBound.value.set(Math.max(b.ring + b.tube * 1.5, b.crownOn > 0.01 ? b.crown * 1.22 : 0, b.mistOn > 0.01 ? b.surge * 1.28 + 60 : 0), Math.max(b.H + b.tube * 1.55, 200));
      u.uAmbient.value.setRGB(0.105 + 0.39 * day, 0.105 + 0.43 * day, 0.120 + 0.46 * day, THREE.LinearSRGBColorSpace); u.uSunCol.value.setRGB(0.20 + 0.52 * day, 0.15 + 0.50 * day, 0.11 + 0.43 * day, THREE.LinearSRGBColorSpace);
      const sh = show.material.uniforms; sh.uFade.value = 1 - soft(36, BLAST.last, s); sh.uHaze.value.copy(shared.uFog.value).multiplyScalar(0.25 + 0.75 * day); show.visible = !under; if (!under) u.uWall.value = wall(camera.position);
      // the flash
      const c = camera.position, dist = p.copy(at).setY(at.y + b.H * z).distanceTo(c), close = Math.exp(-dist / 5200); p.project(camera); const ahead = p.z < 1, f = 1 / Math.tan((camera.fov * Math.PI) / 360), free = seenPast(terrain, c, { x: at.x, y: at.y + b.H * z, z: at.z }, b.R * z), hid = 0.35 + 0.65 * free, // behind an island the whole sky still flares up, but not the place where the ball is
         w = veil.material.uniforms, wet = under ? 0.95 * Math.exp(c.y / 120) : 1;
      w.uWhere.value.set(ahead ? p.x : 0, ahead ? p.y : 0, Math.max(0.62 * Math.exp(-s / 0.35) + 0.1, ahead ? (f * b.R * z) / Math.max(dist, 50) : 3) + 3 * (1 - free), 0); w.uAspect.value = camera.aspect;
      w.uW.value.set((1.35 * Math.exp(-((s / 0.30) ** 1.4)) + 0.40 * Math.exp(-((s / 1.5) ** 1.6))) * (0.35 + 0.65 * close) * (ahead ? 1 : 0.4) * free, (1.15 * Math.exp(-((s / 1.75) ** 1.5)) + (under ? 0.55 : 0.05) * Math.exp(-s / 3.2)) * (0.25 + 0.75 * close), 1.0 * Math.exp(-s / 1.0) * (ahead ? 1 : 0)).multiplyScalar(hid * wet); if (under) { const n = Math.exp(-dist / 900) * Math.exp(c.y / 130); w.uW.value.set(1.5 * n * (Math.exp(-s / 0.9) + 0.35 * Math.exp(-s / 5)) * (ahead ? 1 : 0.25), n * (0.55 * Math.exp(-s / 1.2) + 0.20 * Math.exp(-s / 5)), 0); w.uWhere.value.z = Math.max(0.35, (f * b.R * z * 0.8) / Math.max(dist, 60)); w.uWhere.value.w = ahead ? Math.exp(-dist / 1300) * Math.exp(c.y / 130) * 1.1 * Math.min(1, b.heat) * soft(0.1, 0.6, s) * (1 - soft(3, 9, s)) : 0; const gap = (dist - 60 - 620 * s) / 90; w.uW.value.y += 0.16 * Math.exp(-gap * gap) * Math.exp(-dist / 1500); } // under water: a burning patch above, swallowed by the distance
      veil.visible = w.uW.value.x + w.uW.value.y > 0.004;
      const go = frontAt(s), wetness = 1.5 * z * z * soft(0.06, 0.3, s) * Math.exp(-Math.max(0, go - 350) / 720) * (1 - soft(2300, 3300, go));
      for (const [o, r, k, thick] of [[shell, go, 1, 26 + go * 0.012], [rags, go - 20 - go * 0.045, 1.0, 40 + go * 0.03]]) {
        o.visible = !under && wetness > 0.004 && r > 60; o.position.copy(at); o.scale.set(r, r * 0.86, r); const m = o.material.uniforms; m.uR.value = r; m.uThick.value = thick; m.uWet.value = wetness * k; m.uAge.value = s;
        const fire = Math.exp(-s / 2.2); m.uTone.value.setRGB(0.30 + 0.48 * day, 0.34 + 0.46 * day, 0.40 + 0.42 * day, THREE.LinearSRGBColorSpace); m.uGlow.value.setRGB(0.62 * fire, 0.53 * fire, 0.40 * fire, THREE.LinearSRGBColorSpace);
      }
    },
  };
}
