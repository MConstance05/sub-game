// A smaller missile hits the lamps under the orbital ship, and its light goes out: a flash, a shower of burning sparks that falls away towards the sea, short
// circuits that go on crackling for a while, and a thread of smoke until it works again. All of it is worked out on the graphics card from the seconds
// since the hit, in three draws, and a few bursts of fire that turn into smoke (fireballs.js). What goes on on the ship itself, its windows going dark and the current running over its plates, is in orbitalship.js.
import * as THREE from 'three';
import { shared } from './water.js';
import { createBurst } from './fireballs.js';

const SPARKS = 170, POPS = 13, PUFFS = 18, STEPS = 5;
const u = { uHit: { value: new THREE.Vector4(-1, 0, 0, 0) }, uAt: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uTime: shared.uTime, uPx: shared.uScale, uUnder: shared.uUnder, uNoise: shared.uNoise, uDim: { value: 0 } }; // uHit: seconds since, seconds left, a number that tells it apart. uAt: the point between the lamps. uSide: from there to one of them. uDim: how far the evening has come

const ODD = /* glsl */ `uniform vec4 uHit; uniform vec3 uAt, uSide; uniform float uPx, uTime;
  vec3 odd(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(91.35, 47.45, 73.16)) * 4753.54); }
  // The short circuits come at uneven moments, fewer and fewer: when the last one was, and a number for it
  vec2 lastArc(float i) { float gap = 3.1 + 2.3 * i, r = odd(i * 7.0 + uHit.z).x, k = floor((uHit.x - 0.7) / gap + r), at = (k - r + 0.6 * odd(k * 3.0 + i + uHit.z).y) * gap + 0.7; if (at > uHit.x) { k -= 1.0; at = (k - r + 0.6 * odd(k * 3.0 + i + uHit.z).y) * gap + 0.7; } return at < 0.5 || at > uHit.x + uHit.y - 2.5 ? vec2(-1.0) : vec2(uHit.x - at, k + 1.0 + i * 31.0); }`;
const LOOK = { transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide };
const instanced = (at, idx, n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); g.instanceCount = n; return g; };
const SQUARE = [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]];

// Burning bits: most from the blow itself, the last third from the short circuits after it
function sparkMesh() {
  const at = [], idx = []; for (let j = 0; j <= STEPS; j++) at.push(-1, j / STEPS, 0, 1, j / STEPS, 0); for (let j = 0; j < STEPS; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2);
  return new THREE.Mesh(instanced(at, idx, SPARKS), new THREE.ShaderMaterial({ ...LOOK, uniforms: u, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float which; varying vec2 vQ; varying vec4 vC; ${ODD}
      vec3 fly(vec3 v, float a, float drag) { a = max(a, 0.0); return v * (1.0 - exp(-a * drag)) / drag - vec3(0.0, 4.9 * a * a / (1.0 + 0.16 * a), 0.0); }
      void main() { vQ = position.xy; float late = step(${(SPARKS * 0.62).toFixed(1)}, which), group = mod(which, 2.0), t = uHit.x, id = uHit.z; if (late > 0.5) { vec2 arc = lastArc(group); t = arc.x; id = arc.y; }
        vec3 r = odd(which * 1.37 + id * 5.1), q = odd(which * 2.91 + id * 3.3); float up = r.x * 1.75 - 1.25, round_ = r.y * 6.2832, flat_ = sqrt(max(1.0 - up * up, 0.05)); vec3 v = vec3(cos(round_) * flat_, up, sin(round_) * flat_) * mix(mix(38.0, 190.0, q.x * q.x), mix(16.0, 70.0, q.x), late);
        float life = mix(mix(1.4, 6.2, q.y * q.y), mix(0.7, 2.6, q.y), late), a = t - 0.05 * q.z, back = position.y * (0.10 + 0.13 * q.z), on = step(0.0, a) * step(a, life) * step(0.0, t);
        vec3 from = uAt + uSide * (late > 0.5 ? group * 2.0 - 1.0 : r.z * 2.0 - 1.0), p = from + fly(v, a - back, 0.55), n = from + fly(v, a - back + 0.05, 0.55), e = p - cameraPosition; float far = length(e), real = mix(1.5, 0.9, late) * (1.0 - 0.6 * position.y), w = max(real, far / uPx * 1.15) * on, age = a / life;
        float dim = clamp(real / (far / uPx * 1.15), 0.30, 1.0), beat = 0.7 + 0.3 * sin(uTime * (30.0 + 40.0 * q.z) + which); vec3 hot = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.52, 0.15), smoothstep(0.0, 0.35, age)); hot = mix(hot, vec3(0.75, 0.14, 0.02), smoothstep(0.35, 1.0, age)); if (late > 0.5) hot = mix(vec3(0.62, 0.84, 1.0), hot, smoothstep(0.05, 0.5, age));
        vC = vec4(hot * (1.0 - smoothstep(0.55, 1.0, age)) * beat * dim * mix(3.0, 2.2, late), on); gl_Position = projectionMatrix * viewMatrix * vec4(p + normalize(cross(n - p + vec3(1e-3, 2e-3, 0.0), e)) * position.x * w, 1.0); }`,
    fragmentShader: 'varying vec2 vQ; varying vec4 vC; uniform float uUnder; void main() { if (uUnder > 0.5 || vC.a < 0.5) discard; float x = abs(vQ.x), k = exp(-x * x * 3.2) * pow(1.0 - vQ.y, 1.3) * smoothstep(0.0, 0.10 + 0.12 * x * x, vQ.y); gl_FragColor = vec4(vC.rgb * k, 1.0); }' }));
}
// The flash of the hit (0), the pops that follow it on the prongs and under the ring (1 to 8), and the short circuits (9 to 12, two sizes for each lamp)
function flashMesh() {
  return new THREE.Mesh(instanced(...SQUARE, POPS), new THREE.ShaderMaterial({ ...LOOK, uniforms: u, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float which; varying vec2 vQ; varying float vT, vKind, vO; ${ODD}
      void main() { vQ = position.xy; vec3 r = odd(which * 3.7 + uHit.z), p = uAt; float size = 430.0; vT = uHit.x; vKind = 0.0; vO = r.z; float lasts = 4.2;
        if (which > 8.5) { float i = mod(which - 9.0, 2.0); vec2 arc = lastArc(i); vT = arc.x; vKind = 2.0; vO = fract(arc.y * 0.37 + r.x); p += uSide * (i * 2.0 - 1.0) + vec3(0.0, which > 10.5 ? 30.0 : 0.0, 0.0); size = which > 10.5 ? 40.0 : 95.0; lasts = 0.5; }
        else if (which > 0.5) { vT -= 0.12 + 0.24 * which * (0.6 + 0.6 * r.x); vKind = 1.0; vec3 out_ = normalize(uSide) * (r.y * 2.0 - 1.0); p += out_ * 85.0 * r.z + vec3(0.0, 8.0 + 150.0 * r.z, 0.0); size = 45.0 + 55.0 * r.y; lasts = 1.1; }
        float on = step(0.0, vT) * step(vT, lasts); vec3 v = normalize(p - cameraPosition), a = normalize(cross(v, vec3(0.0, 1.0, 0.02))), b = cross(a, v); gl_Position = projectionMatrix * viewMatrix * vec4(p - v * mix(30.0, 140.0, step(0.5, which) * step(which, 8.5)) + (a * position.x + b * position.y) * size * on, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying float vT, vKind, vO; uniform float uUnder; uniform sampler2D uNoise; void main() { float r = length(vQ); if (uUnder > 0.5 || r > 1.0) discard; float edge = 1.0 - smoothstep(0.45, 1.0, r);
        if (vKind > 1.5) { float on = exp(-vT * 7.0) * step(0.35, fract(sin(floor(vT * 34.0) * 12.9 + vO * 78.0) * 43758.5)); gl_FragColor = vec4((vec3(0.80, 0.92, 1.0) * 0.010 / (r * r + 0.006) + vec3(0.10, 0.30, 0.75) * exp(-r * 5.0) * 0.8) * edge * on * 1.5, 1.0); return; }
        float big = 1.0 - vKind, a = atan(vQ.y, vQ.x), slow = mix(0.24, 0.62, big), n = texture2D(uNoise, vQ * 0.33 + vO).r * 0.55 + texture2D(uNoise, vQ * 0.95 + vO * 3.0 - vT * 0.02).r * 0.45, size = 0.34 * (1.0 - exp(-vT / (slow * 0.35))) + 0.05, age = vT / slow;
        float ball = (1.0 - big) * smoothstep(0.0, 0.26, size - r + (n - 0.5) * 0.62), glare = 0.013 / (r * r + 0.006) * edge * exp(-age * 1.7), spikes = pow(abs(cos(a * 3.0 + vO * 6.0)), 60.0) * exp(-r * 4.5) * edge * exp(-age * 2.2) * 0.8 * big, x = (r - min(0.95, 0.08 + vT * 1.05)) / 0.02, ring = exp(-pow(abs(x), 2.0)) * 0.30 * big * edge * exp(-vT * 2.6);
        vec3 fire = mix(vec3(1.0, 0.97, 0.90), mix(vec3(1.0, 0.50, 0.13), vec3(0.42, 0.06, 0.01), smoothstep(0.8, 3.2, age)), smoothstep(0.0, 1.0, age + (n - 0.5)));
        gl_FragColor = vec4(fire * ball * exp(-age * 0.72) * (0.45 + 1.0 * n) * 1.3 + vec3(0.92, 0.95, 1.0) * (glare + spikes) * 1.3 + vec3(0.45, 0.68, 1.0) * ring, 1.0); }` }));
}
// Smoke that leaks out of it: a thin thread that the wind takes along
function smokeMesh() {
  return new THREE.Mesh(instanced(...SQUARE, PUFFS), new THREE.ShaderMaterial({ ...LOOK, uniforms: u,
    vertexShader: /* glsl */ `attribute float which; varying vec2 vQ; varying vec3 vK; varying float vO; ${ODD}
      void main() { vQ = position.xy; vec3 r = odd(which * 2.3 + uHit.z); float life = 9.0, puff = 0.0, t = uHit.x - 0.10, end = uHit.x + uHit.y - 1.5, gap = life / ${PUFFS.toFixed(1)}, born = which * gap + life * floor((t - which * gap) / life);
        float a = t - born, on = step(0.0, a) * step(a, life) * step(0.0, born) * step(born, end) * step(0.0, uHit.x), k = a / life; float grow = 1.0 - exp(-a * 0.45), size = mix(16.0 + 62.0 * grow + 3.0 * a, 26.0 + 105.0 * grow + 4.0 * a, puff) * (0.75 + 0.5 * r.x);
        vec3 p = uAt + uSide * (r.z * 1.6 - 0.8) + vec3(0.0, 14.0, 0.0) + vec3(19.0, -2.5, 6.0) * a * (0.7 + 0.5 * r.y) + (r - 0.5) * vec3(60.0, 46.0, 60.0) * grow; vK = vec3(k, puff, a); vO = r.y;
        vec3 v = normalize(p - cameraPosition), e = normalize(cross(v, vec3(0.0, 1.0, 0.02))), f = cross(e, v); float c = cos(r.x * 6.28 + a * 0.05), s = sin(r.x * 6.28 + a * 0.05); vec2 q = mat2(c, -s, s, c) * position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p + (e * q.x + f * q.y) * size * on, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vK; varying float vO; uniform float uUnder, uDim; uniform sampler2D uNoise; void main() { float r = length(vQ); if (uUnder > 0.5 || r > 1.0) discard; float n = texture2D(uNoise, vQ * 0.23 + vO).r * 0.6 + texture2D(uNoise, vQ * 0.71 + vO * 4.0 + vK.z * 0.004).r * 0.4, a = smoothstep(0.0, 0.55, 1.0 - r + (n - 0.5) * 1.3 - 0.25 * vK.x) * (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(0.0, 0.05, vK.x) * pow(1.0 - vK.x, 1.5) * mix(0.34, 0.62, vK.y);
        float lit = 0.5 + 0.5 * n + 0.25 * vQ.y; vec3 day = mix(vec3(0.17, 0.18, 0.20), vec3(0.46, 0.49, 0.54), lit * (0.4 + 0.6 * vK.x)), dusk = mix(vec3(0.018, 0.023, 0.032), vec3(0.090, 0.105, 0.135), lit * (0.4 + 0.6 * vK.x)); vec3 c = mix(day, dusk, uDim) + vec3(1.0, 0.40, 0.10) * exp(-vK.z * 2.4) * vK.y * 0.7 * n; gl_FragColor = vec4(c, a); }` }));
}

// Where the bursts are between the lamps (-1 to 1), how many metres higher, seconds later, how big, seconds they last, how long they burn, how dark
const BURSTS = [[0.05, 0, 0, 56, 7.5, 0.62, 1.4], [-1.1, 22, 0.10, 42, 8.5, 0.80, 1.5], [1.25, 34, 0.22, 36, 9, 0.70, 1.45], [0.5, 62, 0.42, 30, 8, 0.90, 1.5], [-1.9, -12, 0.55, 23, 6.5, 0.60, 1.35]];
export function createHit(scene) {
  const bursts = BURSTS.map(() => createBurst(8.34, true)), place = new THREE.Vector3(); for (const b of bursts) scene.add(b.o);
  const smoke = smokeMesh(), flash = flashMesh(), sparks = sparkMesh(), all = [smoke, flash, sparks]; [8.33, 8.36, 8.35].forEach((k, i) => { all[i].renderOrder = k; all[i].frustumCulled = false; all[i].visible = false; scene.add(all[i]); });
  return {
    all: [...all, ...bursts.map((b) => b.o)],
    // blind: { s, left, at } or null: seconds since the hit and until its light is back, and when it was. at, side: the lamps
    set(blind, at, side, dusk) {
      const on = !!blind && blind.s >= 0; for (const o of all) o.visible = on;
      BURSTS.forEach(([along, up, late, size, life, heat, dark], i) => { // they drift with the wind and rise a little, and the fire is over long before the smoke
        const b = bursts[i], t = on ? blind.s - late : -1; b.o.visible = t > 0 && t < life; if (!b.o.visible) return; const r = size * (0.25 + 0.75 * (1 - Math.exp(-t * 6)) + 0.45 * (1 - Math.exp(-t * 0.35)));
        b.u.uBox.value.set(r, r, r); b.u.uAt.value.copy(place.copy(at).addScaledVector(side, along)).add(place.set((10 + 2 * i) * t, up + (2 + i) * t, (3 + i) * t)); b.o.position.copy(b.u.uAt.value); b.u.uAge.value.set(t, t / life, (blind.at * 3.7 + i * 2.9) % 9, 2.5 * Math.exp(-t / heat)); b.u.uLook.value.set(dark, 1.05, 0.8, 0);
      }); if (!on) return; u.uHit.value.set(blind.s, blind.left, (blind.at * 7.13) % 50, 0); u.uAt.value.copy(at); u.uSide.value.copy(side); u.uDim.value = dusk;
    },
  };
}
