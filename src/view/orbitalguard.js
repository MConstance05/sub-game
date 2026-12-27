// The interceptors the orbital ship fires at a nuke that comes for it: four small bright missiles a shot, which swing out from under its wings and
// close on one point. On a hit there is a flash and burning pieces fall from it, on a miss they go by and burst behind. All of it is worked out on the
// graphics card from a few numbers a shot, in two draws.
import * as THREE from 'three';
import { shared } from './water.js';

export const SHOTS = 6; // at once, as many as SALVOS in sim/orbital.js
const EACH = 14, STEPS = 18; // 4 missiles and 10 pieces a shot, and how finely their trails bend
const u = { uA: { value: Array.from({ length: SHOTS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uB: { value: Array.from({ length: SHOTS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uC: { value: Array.from({ length: SHOTS }, () => new THREE.Vector4()) }, uTime: shared.uTime, uPx: shared.uScale, uUnder: shared.uUnder };

const PATH = /* glsl */ `
  uniform vec4 uA[${SHOTS}], uB[${SHOTS}], uC[${SHOTS}]; // where it was fired from and seconds since; where they meet and seconds until; 1 for a hit, a number that tells it apart
  vec3 odd(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(91.35, 47.45, 73.16)) * 4753.54) * 2.0 - 1.0; }
  float ends(int s, float i) { return uB[s].w + (i < 0.5 ? 0.0 : 0.10 + 0.13 * i) ; } // the first one is the one that hits
  vec3 goal(int s, float i) { vec3 d = normalize(uB[s].xyz - uA[s].xyz), o = odd(uC[s].y * 3.1 + i * 7.0); o = normalize(o - d * dot(o, d) + 1e-3); return uB[s].xyz + (uC[s].x > 0.5 && i < 0.5 ? vec3(0.0) : o * (uC[s].x > 0.5 ? 60.0 : 95.0) + d * 40.0 * i); }
  vec3 dart(int s, float i, float t) { float T = ends(s, i), k = clamp((t - 0.09 * i) / (T - 0.09 * i), 0.0, 1.0), e = k * (0.62 + 0.38 * k); vec3 a = uA[s].xyz, b = goal(s, i), h = vec3(uC[s].z, 0.0, uC[s].w), p = a + h * (i < 1.5 ? -1.0 : 1.0) * (150.0 + 170.0 * mod(i, 2.0)) - vec3(0.0, 20.0, 0.0), m = p + h * (i < 1.5 ? -1.0 : 1.0) * 260.0 - vec3(0.0, 120.0, 0.0) + (b - a) * 0.42; return mix(mix(p, m, e), mix(m, b, e), e); }
  vec3 bit(int s, float i, float t) { float a = max(t, 0.0), d = (1.0 - exp(-a * 0.5)) / 0.5; vec3 v = odd(uC[s].y + i * 5.3) * vec3(95.0, 70.0, 95.0) + vec3(0.0, 25.0, 0.0); return uB[s].xyz + v * d - vec3(0.0, 11.0 * a * a, 0.0); }`;

export function createGuard(scene) {
  const at = [], idx = []; for (let j = 0; j <= STEPS; j++) at.push(-1, j / STEPS, 0, 1, j / STEPS, 0); for (let j = 0; j < STEPS; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2);
  const more = (g, n) => { g.setAttribute('which', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHOTS * n }, (_, i) => i), 1)); g.instanceCount = SHOTS * n; return g; };
  const ribbon = new THREE.InstancedBufferGeometry(); ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); ribbon.setIndex(idx); more(ribbon, EACH);
  const square = new THREE.InstancedBufferGeometry(); square.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); square.setIndex([0, 1, 2, 0, 2, 3]); more(square, 4);
  const look = { uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
  const trails = new THREE.Mesh(ribbon, new THREE.ShaderMaterial({ ...look, vertexShader: /* glsl */ `attribute float which; varying vec2 vQ; varying float vK, vHot; uniform float uPx; ${PATH}
      void main() { int s = int(which / ${EACH}.0 + 0.001); float i = which - float(s) * ${EACH}.0, t = uA[s].w, back = position.y; vQ = vec2(position.x, back); vec3 p, q; vHot = i < 3.5 ? 1.0 : 0.0; float r = fract(i * 0.37 + uC[s].y * 0.13), w;
        if (i < 3.5) { float T = ends(s, i), now = min(t, T), a = now - back * 1.15; p = dart(s, i, a); q = dart(s, i, a + 0.04); vK = step(0.0, t - 0.09 * i) * (1.0 - smoothstep(0.0, 0.7, t - T)); w = 5.0 + 9.0 * back; }
        else { float a = t - uB[s].w; p = bit(s, i, a - back * (0.25 + 0.5 * r)); q = bit(s, i, a - back * (0.25 + 0.5 * r) + 0.04); vK = uC[s].x * step(0.0, a) * (1.0 - smoothstep(1.6 + 2.0 * r, 2.6 + 2.2 * r, a)) * (0.6 + 0.5 * r); w = 3.4 * (1.0 - 0.6 * back); }
        vec3 e = p - cameraPosition; float far = length(e); w = max(w, far / uPx * 1.7) * step(0.001, vK); gl_Position = projectionMatrix * viewMatrix * vec4(p + normalize(cross(q - p + vec3(1e-3, 2e-3, 0.0), e)) * position.x * w, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vK, vHot; uniform float uUnder; void main() { if (uUnder > 0.5) discard; float x = vQ.x * vQ.x, k = exp(-x * 4.0) * (1.0 - x) * pow(1.0 - vQ.y, 1.6) * smoothstep(0.0, mix(0.10, 0.007, vHot) * (1.0 + 2.0 * x), vQ.y), head = exp(-vQ.y * 22.0); vec3 c = mix(mix(vec3(0.95, 0.30, 0.06), vec3(1.0, 0.75, 0.4), head), mix(vec3(0.30, 0.55, 1.0), vec3(1.0, 0.97, 0.9), head), vHot); gl_FragColor = vec4(c * k * vK * (0.8 + 1.6 * head), 1.0); }` }));
  const bursts = new THREE.Mesh(square, new THREE.ShaderMaterial({ ...look, vertexShader: /* glsl */ `attribute float which; varying vec2 vQ; varying float vT, vBig, vO; uniform float uPx; ${PATH}
      void main() { int s = int(which / 4.0 + 0.001); float i = which - float(s) * 4.0; vT = uA[s].w - ends(s, i); vQ = position.xy; vBig = uC[s].x > 0.5 && i < 0.5 ? 1.0 : 0.0; vO = fract(i * 0.37 + uC[s].y * 0.21); vec3 p = goal(s, i), v = normalize(p - cameraPosition), r = normalize(cross(v, vec3(0.0, 1.0, 0.02))), up = cross(r, v); float on = step(0.0, vT) * step(vT, vBig > 0.5 ? 3.5 : 1.6), size = mix(70.0, 330.0, vBig); gl_Position = projectionMatrix * viewMatrix * vec4(p + (r * position.x + up * position.y) * size * on, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying float vT, vBig, vO; uniform float uUnder; uniform sampler2D uNoise; void main() { float r = length(vQ); if (uUnder > 0.5 || r > 1.0) discard; float a = atan(vQ.y, vQ.x), slow = mix(0.28, 0.75, vBig), n = texture2D(uNoise, vQ * 0.35 + vO).r * 0.6 + texture2D(uNoise, vQ * 1.1 + vO * 3.0).r * 0.4, size = 0.42 * (1.0 - exp(-vT / (slow * 0.4))) + 0.06;
        float ball = smoothstep(0.0, 0.10, size - r + (n - 0.5) * 0.30), age = vT / slow, glare = 0.012 / (r * r + 0.008) * (1.0 - smoothstep(0.5, 1.0, r)) * exp(-age * 1.8), spikes = pow(abs(cos(a * 4.0 + vO * 6.0)), 40.0) * exp(-r * 5.0) * exp(-age * 2.5) * 0.7; float x = (r - min(0.95, 0.10 + vT * 0.9)) / 0.025, ring = exp(-pow(abs(x), 2.0)) * 0.35 * vBig * exp(-vT * 2.2);
        vec3 c = mix(vec3(1.0, 0.96, 0.88), mix(vec3(1.0, 0.55, 0.16), vec3(0.5, 0.07, 0.01), smoothstep(0.8, 3.0, age)), smoothstep(0.0, 1.0, age + (n - 0.5))) * ball * exp(-age * 0.75) * (0.6 + 0.8 * n) * 1.2 + vec3(1.0, 0.90, 0.75) * (glare + spikes) * 1.2 + vec3(0.5, 0.7, 1.0) * ring; gl_FragColor = vec4(c, 1.0); }`, uniforms: { ...u, uNoise: shared.uNoise } }));
  trails.renderOrder = 8.36; bursts.renderOrder = 8.365; for (const o of [trails, bursts]) { o.frustumCulled = false; o.visible = false; scene.add(o); }
  return {
    all: [trails, bursts],
    // shots: [{ id, s, T, sx, sy, sz, x, y, z, hit }], h: how the ship is turned
    set(shots, h = 0) {
      let on = false; for (let i = 0; i < SHOTS; i++) { const q = shots?.[i], A = u.uA.value[i], B = u.uB.value[i]; if (!q || q.s < 0 || q.s > q.T + 5) { A.w = -1; B.w = 1; u.uC.value[i].x = 0; continue; } on = true; A.set(q.sx, q.sy, q.sz, q.s); B.set(q.x, q.y, q.z, q.T); u.uC.value[i].set(q.hit ? 1 : 0, ((q.id ?? i) * 7.13) % 50, Math.cos(h), Math.sin(h)); }
      trails.visible = bursts.visible = on;
    },
  };
}
