// The scanning light of the orbital ship: tall, see-through walls of blue light that stand on the sea, a bright line where they meet water or
// land, their reflection in the waves, and the dusk that comes with them (blue light would not show against a bright sky).
import * as THREE from 'three';
import { shared, SURFACE_GLSL } from './water.js';
import { SHIP, CLOUD } from './orbitalship.js';
import { ORBITAL } from '../sim/constants.js';

export const BEAMS = 8, SCAN_DEPTH = ORBITAL.sees; // walls at once, and metres down that the light reaches

const u = {
  uBeamA: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) }, // middle x, z, and the way the wall runs: x, z
  uBeamB: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4(1, 0, 0, 0)) }, // half its length, brightness, seed, how far it has dropped into place (0 to 1)
  uCount: { value: 0 }, uShip: { value: new THREE.Vector3() }, uArm: { value: new THREE.Vector2(16, 0) }, // the point between the two lamps under the ship, and from there to one of them: x, z
  uBang: { value: new THREE.Vector2(0, 0) }, // the shock front in the water: how far it has come, how bright
  uFireSeen: { value: 1 }, // how much of it the hills leave free: none of what they hide is mirrored in the sea before them
  uFire: { value: new THREE.Vector4(0, 0, 0, 1) }, uFireCol: { value: new THREE.Vector4(1, 0.7, 0.3, 0) }, // the fireball: where, its radius; its colour and how much light it gives
};
export const lightUniforms = u;

// Every wall hangs between the two lamps under the ship and opens out to its line on the sea, so both its edges start in a lamp and leave it at their own angle.
// Which way it runs k of the way up, from its middle to its edge, in metres
const SPAN = 'vec2 span(vec4 a, float H, float k) { return mix(a.zw * H, uArm * (dot(a.zw, uArm) < 0.0 ? -1.0 : 1.0), k); }';

// x: the light between the lines, y: the lines themselves. a: metres along the wall from its middle, m: metres to a pixel
const WALL = /* glsl */ `
  uniform vec4 uBeamA[${BEAMS}], uBeamB[${BEAMS}]; uniform int uCount;
  float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float gauss(float d, float w) { d /= w; return exp(-pow(abs(d), 2.0)); }
  // One wall is a few bright lines, each in a soft halo, with panes of different brightness between them and thin dark streaks
  vec2 wall(float a, vec4 b, float m, float t) {
    float H = b.x, s = b.z; if (abs(a) > H + 60.0) return vec2(0.0); float inside = smoothstep(m, -m, abs(a) - H), few = smoothstep(60.0, 330.0, H), w = max(0.8 + H * 0.0022, m * 0.95), hw = H * 0.016 + 3.0, lines = 0.0, halo = 0.0, body = 0.62, e = abs(a) - H;
    lines += (gauss(e, w * 1.15) + 0.20 * gauss(e, w * 4.0)) * mix(0.62, 1.15, few); halo += exp(-abs(e) / hw) * 0.95 + exp(-abs(e) / (hw * 3.2)) * 0.38; // both edges
    for (int i = 0; i < 2; i++) { float k = float(i), x = H * (0.965 - 0.045 * k - 0.03 * h1(s + k)); lines += gauss(abs(a) - x, w * 0.8) * (0.42 - 0.20 * k) * few; halo += exp(-abs(abs(a) - x) / hw) * 0.22 * few; } // and the fainter ones that crowd against them
    for (int i = 0; i < 4; i++) { // lines inside it that stand still, slide, or come and go
      float k = float(i), r = h1(s + k * 3.7), q = h1(s * 1.7 + k * 5.1), x = H * (-0.66 + 0.44 * k + 0.30 * (r - 0.5) + 0.12 * sin(t * (0.25 + 0.4 * q) + r * 6.3)), on = smoothstep(0.12, 0.45, h1(k + s * 2.3 + floor(t * 0.45 + r * 3.0))) * mix(0.35, 1.0, few), p = 0.22 + 0.62 * q;
      lines += (gauss(a - x, w * (0.7 + 0.4 * q)) + 0.17 * gauss(a - x, w * 3.6)) * p * on; halo += (exp(-abs(a - x) / (hw * (0.6 + q))) * 0.80 + exp(-abs(a - x) / (hw * 3.0)) * 0.30) * p * on; body += (step(x, a) - 0.5) * (h1(s + k * 7.9) - 0.5) * 0.95; }
    float f = a / H * 7.0 + s * 9.0, streak = sin(f * 3.1 + 1.6 * sin(f * 1.3 + t * 0.25)) * sin(f * 7.7 - t * 0.4) * 0.6 + sin(f * 23.0 + sin(f * 5.0) * 2.0) * sin(f * 9.1 + t * 0.2) * 0.4; float broad = sin(f * 1.7 + 2.0 * sin(f * 0.6 - t * 0.18)); body *= 0.92 + 0.16 * broad + 0.10 * streak - 0.26 * smoothstep(0.5, 0.85, streak);
    body *= mix(0.62, 1.12, few); return vec2(max(body, 0.12) * inside + halo * (0.30 + 0.70 * inside), lines);
  }
  vec3 glow(vec2 k) { return vec3(0.006, 0.086, 0.350) * k.x + vec3(0.035, 0.135, 0.130) * k.x * k.x + vec3(0.36, 0.72, 0.90) * k.y + vec3(0.24, 0.18, 0.10) * k.y * k.y; }`;

function wallMesh() {
  const g = new THREE.InstancedBufferGeometry(); const at = [], idx = [], N = 28, X = [-2, ...Array.from({ length: 17 }, (_, i) => i / 8 - 1), 2], C = X.length; for (let r = -1; r <= N; r++) for (const x of X) at.push(x, r < 0 ? -1 : 1 - (1 - r / N) ** 2.6, 0); for (let r = 0; r <= N; r++) for (let c = 0; c < C - 1; c++) { const n = r * C + c; idx.push(n, n + 1, n + C + 1, n, n + C + 1, n + C); } // rows, closest together near the ship, where it turns from the line of the lamps to its own, and columns, one along each edge, so that its lines stay straight there. 2 is the soft rim outside the edge
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.instanceCount = 0;
  g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from({ length: BEAMS }, (_, i) => i), 1));
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared, ...u }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute float which; uniform vec4 uBeamA[${BEAMS}], uBeamB[${BEAMS}]; uniform vec3 uShip; uniform vec2 uArm; varying vec3 vW; flat varying int vI; ${SPAN}
      void main() { int i = int(which); vI = i; vec4 a = uBeamA[i], b = uBeamB[i]; float k = max(position.y, 0.0); vec2 p = mix(a.xy, uShip.xz, k) + span(a, b.x, k) * (abs(position.x) > 1.5 ? sign(position.x) * (1.0 + 50.0 / b.x) : position.x);
        vW = vec3(p.x, position.y < 0.0 ? -${SCAN_DEPTH}.0 : k * uShip.y, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec3 vW; flat varying int vI; uniform vec3 uShip, uEye; uniform vec2 uArm; uniform float uUnder, uSee, uScale; ${WALL} ${CLOUD} ${SPAN}
      void main() {
        vec4 b = uBeamB[vI], A = uBeamA[vI]; float k0 = clamp(vW.y / max(uShip.y, 1.0), 0.0, 1.0); vec2 S = span(A, b.x, k0); float wide = dot(S, S), a = dot(vW.xz - mix(A.xy, uShip.xz, k0), S) * b.x / wide, m = min(fwidth(a) * 0.75, 40.0 * b.x / sqrt(wide)), // worked out here, so that the lines stay straight
          far = distance(vW, cameraPosition); vec3 ray = (vW - cameraPosition) / far;
        vec2 k = wall(a, b, m, uTime); float up = clamp(vW.y / uShip.y, 0.0, 1.0);
        if (uUnder > 0.5) { // from below: shafts that fade to nothing at the depth the light reaches, with no edge there
          float d = clamp(-vW.y / ${SCAN_DEPTH}.0, 0.0, 1.0), rays = 0.55 + 0.9 * texture2D(uNoise, vec2(a / 47.0 + uTime * 0.02, vW.y / 900.0 + b.z)).r * texture2D(uNoise, vec2(a / 13.0 - uTime * 0.03, vW.y / 500.0)).r * 2.0;
          float in_ = smoothstep(m, -m, abs(a) - b.x), fade = pow(1.0 - d * d, 1.4); k = vec2(k.x * rays * 0.75 + 0.62 * in_, k.y * 0.8) * fade; // one sheet from edge to edge
          k *= exp(-pow(far / (uSee * 1.3), 1.5)); vec3 c = glow(k * 1.15) * b.y * vec3(0.8, 1.1, 1.0); gl_FragColor = vec4(c, min(0.55, k.x * 0.42) * b.y); return; }
        if (vW.y < -4.0) discard;
        float drop = smoothstep(-0.05, 0.0, b.w - (1.0 - up)); // it comes down from the ship
        float mist = 0.78 + 0.5 * texture2D(uNoise, vec2(a / 900.0 + b.z, vW.y / 1300.0 - uTime * 0.004)).r, low = exp(-vW.y / 34.0) * 0.45; // thin cloud in it, and brighter just above the water
        k.x *= mist * mix(1.0, 0.42, smoothstep(0.02, 0.9, up)) + low; float px = far / uScale, foot = gauss(vW.y - 1.2, 0.8 + px * 1.1); k.y = k.y * (mix(1.0, 0.75, up) + low + 0.9 * exp(-max(vW.y, 0.0) / (3.0 + px * 4.0))) + foot * (0.80 + 0.30 * k.y) * step(abs(a), b.x) + exp(-max(vW.y, 0.0) / (4.0 + px * 6.0)) * k.x * 0.10; // the foot of the wall burns brightest, most of all under each line
        k *= mix(1.0, 0.4, cloudAt(ray) * smoothstep(0.35, 1.0, up)) * mix(1.0, 0.50, smoothstep(0.25, 0.85, up)); k.x *= 1.0 - 0.35 * smoothstep(0.5, 1.0, up); k.y *= 1.0 + 1.1 * smoothstep(0.80, 1.0, up); // through the clouds in front of it, and paler with the height, but as bright as the lamps where it leaves them
        k *= exp(-pow(far * 0.000115, 2.0)) * drop;
        gl_FragColor = vec4(glow(k) * b.y, clamp(k.x * 0.40 + k.y * 0.5, 0.0, 0.66) * b.y); }`,
  }));
  o.frustumCulled = false; o.renderOrder = 8.2; return o;
}

// What the walls and the fireball do to anything they shine on. P: the place, N: its normal, wet: 1 on the sea
const SHINE = /* glsl */ `
  uniform vec4 uFire, uFireCol; uniform float uDuskUp, uFireSeen; uniform vec2 uBang;
  vec3 pulse(vec3 P) { return uBang.y < 0.004 ? vec3(0.0) : vec3(0.62, 0.82, 0.80) * uBang.y * gauss(length(vec3(P.x - uFire.x, P.y, P.z - uFire.z)) - uBang.x, 14.0 + uBang.x * 0.035); }
  vec3 shine(vec3 P, vec3 N, vec3 v, float dist, float m, float wet, float grain) {
    vec3 sum = vec3(0.0); m = min(m, 9.0);
    for (int i = 0; i < ${BEAMS}; i++) { if (i >= uCount) break; vec4 a = uBeamA[i], b = uBeamB[i]; if (b.y < 0.003) continue; vec2 o = P.xz - a.xy; float x = dot(o, a.zw), d = dot(o, vec2(-a.w, a.z)), end = max(abs(x) - b.x, 0.0), s = length(vec2(end, d)); if (s > 900.0 && wet < 0.5) continue;
      vec2 k = wall(x, b, m, uTime); float land = smoothstep(0.98, 1.0, b.w), thick = clamp(m * 0.9, 0.85, 7.0), line = gauss(s, thick) * (0.75 + 0.7 * grain), hot = gauss(d, thick * 1.8) * min(k.y, 1.3); // the line on the water, with a spark wherever a bright line of the wall comes down
      sum += (vec3(0.60, 0.92, 0.98) * line * 1.35 + vec3(0.75, 0.95, 1.0) * hot * 1.2 + vec3(0.16, 0.52, 1.0) * (exp(-s / (5.0 + m * 2.0)) * 0.55 * (0.5 + grain)) + vec3(0.015, 0.17, 0.46) * (exp(-s / 38.0) * 0.66 + exp(-s / (110.0 + b.x * 0.35)) * 0.46) * (0.55 + 0.9 * grain)) * b.y * land;
      if (wet > 0.5) { vec3 n2 = vec3(-a.w, 0.0, a.z), r = reflect(-v, N); r.y = abs(r.y) + 0.015; float c = dot(r, n2), t = -d / (abs(c) < 0.001 ? 0.001 : c); // the wall mirrored in every wave
        if (t > 0.0) { vec3 h = P + r * t; float x2 = dot(h.xz - a.xy, a.zw), f = 0.06 + 0.94 * pow(1.0 - max(dot(N, v), 0.0), 4.0); vec2 q = wall(x2, b, m * 2.5 + t * 0.012, uTime); sum += glow(vec2(q.x * 1.2, q.y * 0.55)) * f * 1.05 * exp(-h.y / 900.0) * exp(-t / 1600.0) * b.y * land; } } }
    if (uFireCol.w > 0.001) { vec3 L = uFire.xyz - P; float D = length(L); L /= D; float near = uFire.w / D, fall = min(near * near * 2.6, 1.4) + 0.20 * exp(-D / 2600.0);
      if (wet > 0.5) { vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.01; float c = dot(r, L), miss = sqrt(max(1.0 - c * c, 0.0)) * D / uFire.w, hit = c > 0.0 ? 1.0 - smoothstep(0.55, 1.45, miss) : 0.0, f = 0.10 + 0.90 * pow(1.0 - max(dot(N, v), 0.0), 3.0); sum += uFireCol.rgb * uFireCol.w * (hit * f * 1.05 * uFireSeen + fall * 0.10 * (0.6 + 0.8 * grain)) * exp(-dist / 5200.0); }
      else if (P.y < 5.0 && N.y < 0.0) { // the sea's ceiling, seen from below: the fire burns through it, brightest right under the ball
        float Q = length(P.xz - uFire.xz) / uFire.w, big = texture2D(uNoise, (P.xz - uFire.xz) / uFire.w * 0.42 + 0.3).r; sum += uFireCol.rgb * vec3(1.15, 0.78, 0.42) * uFireCol.w * ((exp(-pow(abs(Q), 2.0) * 0.75) * smoothstep(0.18, 0.75, big + 0.35 * exp(-pow(abs(Q), 2.0) * 3.0)) * 1.5 + min(fall, 0.8) * 0.20) * (0.60 + 0.7 * grain)); }
      else sum += uFireCol.rgb * uFireCol.w * fall * (0.06 + 0.60 * max(dot(N, L), 0.0)) * (0.6 + 0.7 * grain); }
    return sum;
  }`;
const add = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 };

// The sea again, on the same net, with only the light that falls on it
const seaMaterial = () => new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { ...shared, ...u },
  vertexShader: `varying vec3 vW; varying vec2 vP; ${SURFACE_GLSL} void main() { vec2 p = (modelMatrix * vec4(position, 1.0)).xz; vP = p; vW = surface(p, 1.0 - smoothstep(500.0, 2600.0, length(position.xz))); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vP; uniform sampler2D uNoise, uRipple, uNormals; uniform float uTime, uUnder, uSee; ${WALL} ${SHINE}
    vec2 chop(vec2 p, float size, float turn, float speed) { float c = cos(turn), s = sin(turn); mat2 m = mat2(c, -s, s, c); return ((texture2D(uRipple, (m * p) / size - vec2(uTime * speed / size, 0.0)).xy - 0.502) * 3.5) * m; }
    void main() { vec3 v = cameraPosition - vW; float dist = length(v); v /= dist; float m = length(vec2(length(dFdx(vP)), length(dFdy(vP)))) * 0.42; vec3 face = normalize(cross(dFdx(vW), dFdy(vW))); if (face.y < 0.0) face = -face;
      float far = smoothstep(60.0, 1400.0, dist); vec2 n = chop(vP, 13.0, 0.35, 1.5) * 0.13 * (1.0 - far) + chop(vP, 41.0, 0.75, 2.6) * 0.11 + chop(vP, 137.0, 0.1, 4.6) * 0.07; vec3 N = normalize(vec3(face.x - n.x, face.y, face.z - n.y));
      float grain = texture2D(uNoise, vP / 27.0 + uTime * 0.006).r * 0.6 + texture2D(uNoise, vP.yx / 7.0 - uTime * 0.01).b * 0.4; if (uUnder > 0.5) N = -N;
      vec3 c = shine(vW, N, v, dist, m, uUnder > 0.5 ? 0.0 : 1.0, grain); if (uUnder > 0.5) c *= 0.8 * mix(exp(-pow(dist / uSee, 1.5)), exp(-dist / (uSee * 3.0)), clamp(uFireCol.w, 0.0, 1.0)) ; if (uUnder > 0.5) c += pulse(vW) * exp(-dist / (uSee * 2.0)); gl_FragColor = vec4(c, 1.0); }` });
const landMaterial = () => new THREE.ShaderMaterial({ ...add, uniforms: { ...shared, ...u },
  vertexShader: 'varying vec3 vW, vN; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vW, vN; uniform sampler2D uNoise; uniform float uTime, uUnder, uSee; ${WALL} ${SHINE}
    void main() { if ((vW.y < -${SCAN_DEPTH}.0 && uBang.y < 0.004) || (uUnder < 0.5 && vW.y < -6.0)) discard; vec3 v = cameraPosition - vW; float dist = length(v); v /= dist; float m = length(vec3(length(dFdx(vW)), length(dFdy(vW)), 0.0)) * 0.42, grain = texture2D(uNoise, vW.xz / 17.0 + vW.y / 23.0).g;
      vec3 c = shine(vW, normalize(vN), v, dist, m, 0.0, grain) * (0.75 + 0.5 * grain); if (uUnder > 0.5) c *= smoothstep(-${SCAN_DEPTH}.0, -8.0, vW.y) * exp(-pow(dist / uSee, 1.5)); if (uUnder > 0.5) c += pulse(vW) * exp(-dist / (uSee * 2.0)); gl_FragColor = vec4(c, 1.0); }` });

// Turns day into dusk by darkening everything drawn so far. The light, the fire and the lamps of the ship are drawn after it
const duskMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { uTint: shared.uDusk, uUnder: shared.uUnder },
  vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vP; uniform vec3 uTint; uniform float uUnder; void main() { vec3 t = uUnder > 0.5 ? mix(vec3(1.0), uTint, 0.45) : uTint; gl_FragColor = vec4(t * mix(vec3(1.0), vec3(1.0 - 0.10 * dot(vP, vP)), 1.0 - min(t.g, 1.0)), 1.0); }' });

// The evening sky that comes with it: ragged dark banks of cloud, a little light on their undersides, and a violet band along the horizon.
// It is drawn at the far plane, so it shows only where there is nothing but sky, and before the sea and all smoke, which then stand in front of it.
// The dusk comes over it later, so it is drawn brighter by as much. What the fireball lights up in it is laid over that at the end
const gloomMaterial = (fire) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uNoise: shared.uNoise, uTime: shared.uTime, uGloom: { value: 0 }, uSun: shared.uSun, uBack: { value: new THREE.Vector4(0, 1, 0, 0) }, uWarm: { value: new THREE.Vector4(0, 0, 0, 0) }, uDusk: shared.uDusk },
  vertexShader: 'varying vec3 vR; varying vec2 vP; void main() { vP = position.xy; vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0); vR = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 0.99999, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vR; varying vec2 vP; uniform vec3 uDusk; uniform sampler2D uNoise; uniform float uTime, uGloom; uniform vec4 uWarm, uBack; uniform vec3 uSun;
    float bank(vec2 q) { return texture2D(uNoise, q).r * 0.50 + texture2D(uNoise, q * 2.3 + 0.37).r * 0.27 + texture2D(uNoise, q * 5.9 + 0.11).r * 0.15 + texture2D(uNoise, q * 14.0).r * 0.08; }
    void main() { vec3 d = normalize(vR); if (d.y < -0.01) discard; vec2 q = d.xz / (d.y + 0.16) * 0.115 * (1.0 + 2.2 * smoothstep(0.35, 0.85, d.y)) + vec2(uTime * 0.0006, 0.0); q.x *= 0.62; float n = bank(q), m = bank(q + vec2(-0.0080, -0.0114)), c = smoothstep(0.43, 0.62, n + 0.05 * smoothstep(0.5, 0.0, d.y) + (0.09 + 0.30 * (texture2D(uNoise, d.xz * 0.31 + 0.62).r - 0.42)) * smoothstep(0.25, 0.8, d.y)), rim = clamp((n - m) * 5.0 + 0.25, 0.0, 1.0) * c * (1.0 - c * 0.6);
      float low = exp(-max(d.y, 0.0) * 9.0), toFire = uWarm.w * exp(-(1.0 - dot(d, uWarm.xyz)) * 3.0);
      ${fire ? 'gl_FragColor = vec4(vec3(0.42, 0.20, 0.06) * toFire * (0.25 + rim * 1.6) * c * uGloom, 0.0); return;' : ''}
      vec3 lit = vec3(0.060, 0.066, 0.088) * rim + vec3(0.050, 0.036, 0.058) * low * smoothstep(0.0, 0.07, d.y) * (1.0 - c * 0.7);
      float toSun = acos(clamp(dot(d, normalize(uSun)), -1.0, 1.0)), veil = smoothstep(0.30, 0.06, toSun + (0.5 - n) * 0.34); // a bank of cloud stands in front of the sun
      lit += vec3(0.019, 0.044, 0.066) * uBack.w * exp(-(1.0 - dot(d, uBack.xyz)) * 11.0) * (1.0 - 0.75 * c) * (0.7 + 0.6 * n); // paler sky behind the ship, so that it stands out dark
      float a = max(c * 0.80, veil * 0.97); vec3 grey = mix(vec3(0.011, 0.016, 0.026) * c * 0.8, vec3(0.050, 0.086, 0.142) * (0.45 + 0.85 * m), veil);
      vec3 t = uDusk * mix(vec3(1.0), vec3(1.0 - 0.10 * dot(vP, vP)), 1.0 - min(uDusk.g, 1.0));
      gl_FragColor = vec4((lit + grey) * uGloom / t, a * uGloom * smoothstep(0.0, 0.06, d.y)); }` });

export function createScan(scene, ocean, seabed) {
  const walls = wallMesh(), sea = new THREE.Mesh(ocean.geometry, seaMaterial()), dusk = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), duskMaterial()), land = [];
  ocean.userData.over = sea; sea.renderOrder = 8.05; dusk.renderOrder = 8; dusk.frustumCulled = sea.frustumCulled = false;
  const lm = landMaterial(), cover = () => { scene.remove(...land); land.length = 0; seabed.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.aLand) { const c = new THREE.Mesh(o.geometry, lm); c.position.copy(o.position); c.renderOrder = 8.04; c.visible = false; c.userData.of = o; land.push(c); } }); scene.add(...land); };
  cover(); seabed.userData.changed.push(cover); // another map has other ground
  const gloom = new THREE.Mesh(dusk.geometry, gloomMaterial(false)), afire = new THREE.Mesh(dusk.geometry, gloomMaterial(true)); gloom.renderOrder = -9; afire.renderOrder = 8.01; gloom.frustumCulled = afire.frustumCulled = false; afire.material.uniforms.uWarm = gloom.material.uniforms.uWarm; afire.material.uniforms.uGloom = gloom.material.uniforms.uGloom;
  const all = [walls, sea, dusk, gloom, afire]; for (const o of all) { o.visible = false; scene.add(o); }
  const at = new THREE.Vector3();
  return {
    all,
    // beams: [{ x, z, a, l, p, s }]: middle, the way it runs (radians from x towards z), half its length in metres, brightness 0 to 1, any number that tells it apart, and optionally d: 0 to 1, how far down from the ship it has come
    set(beams, ship, tint, under, eye, evening = 0, hull = ship, shown = 0, arm = null) {
      const G = gloom.material.uniforms, F = u.uFire.value; G.uGloom.value = evening; at.set(F.x - eye.x, F.y - eye.y, F.z - eye.z).normalize(); G.uWarm.value.set(at.x, at.y, at.z, u.uFireCol.value.w); gloom.visible = evening > 0.01 && !under; afire.visible = gloom.visible && u.uFireCol.value.w > 0.005; at.copy(hull).sub(eye).normalize(); G.uBack.value.set(at.x, at.y, at.z, shown);
      const n = Math.min(BEAMS, beams.length); let on = 0; for (let i = 0; i < n; i++) { const b = beams[i]; u.uBeamA.value[i].set(b.x, b.z, Math.cos(b.a), Math.sin(b.a)); u.uBeamB.value[i].set(Math.max(1, b.l), b.p, (b.s ?? i) * 0.618 + 1.3, b.d ?? 1); on = Math.max(on, b.p); }
      u.uCount.value = n; u.uShip.value.copy(ship); if (arm) u.uArm.value.set(arm.x, arm.z); const fire = u.uFireCol.value.w > 0.001;
      walls.geometry.instanceCount = n; walls.visible = on > 0.002; sea.visible = walls.visible || fire; for (const o of land) { o.visible = o.userData.of.visible && (walls.visible || (fire && (!under || u.uBang.value.y > 0.004))); o.geometry = o.userData.of.geometry; } // as finely as the ground is drawn
      sea.position.set(eye.x, 0, eye.z); // where the sea will be in this frame
      shared.uDusk.value.copy(tint); dusk.visible = tint.r + tint.g + tint.b < 2.985;
    },
  };
}
