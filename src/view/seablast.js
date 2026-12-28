// A torpedo, mine or missile that goes off under water. A golden-white core lights the sea and the hull around it, thin see-through spheres
// spread from it and overlap, a cloud of fine glowing grains fills them, and in the middle the gas swells to a round bubble that the sea
// squeezes until it flares once more and comes apart into froth. All of it follows from the seconds since the blast, so a blast is five
// draws and nothing has to be worked out for each grain here. The big nuclear blasts are in nuclear.js and deepnuke.js.
import * as THREE from 'three';
import { shared, SEEN } from './water.js';
import { glows } from './glow.js';

const MANY = 10, BALLS = 7, GRAINS = 16000, LASTS = 7.5; // blasts at once, spheres in each, grains in each, seconds until the last froth is gone
const COLLAPSE = 0.72; // seconds until the sea has squeezed the bubble to its smallest
const rand = (a, b) => a + Math.random() * (b - a);

// How brightly it burns, from the seconds since it began: the flash, the afterglow, and the flare of the gas as it is squeezed
export const blastGlow = (t) => Math.exp(-t * 11) + 0.32 * Math.exp(-t * 1.35) + 0.16 * Math.exp(-(((t - COLLAPSE) / 0.08) ** 2));
// The radius of the bubble for its largest, from the seconds since it began
export const bubbleSize = (t) => (t < 0.26 ? 0.12 + 0.88 * Math.sin((t / 0.26) * 1.571) : t < COLLAPSE ? 0.73 + 0.27 * Math.cos(((t - 0.26) / (COLLAPSE - 0.26)) * 3.142) : 0.46 + 0.5 * Math.sin(Math.min(1, (t - COLLAPSE) / 0.7) * 1.571));

const COMMON = /* glsl */ `
  uniform vec3 uAt, uFog, uAir, uDusk; uniform float uShare, uT, uK, uGlow, uOwn, uFogDensity, uLight, uUnder; uniform sampler2D uNoise;
  vec3 dusk() { return uUnder > 0.5 ? mix(vec3(1.0), uDusk, 0.45) : uDusk; } // as orbitalscan.js dims the rest of the picture
  vec3 through(float d) { return exp(-d * vec3(0.0016, 0.0008, 0.0007)) * exp(-pow(d * uFogDensity, 2.0)); } // what the water leaves of a light that far away
  vec3 burn(float l, float d) { return 1.0 - exp(-l * uShare * vec3(2.2, 1.34, 0.62) * through(d)); } // light as a camera sees it: white where it is strongest, then gold, then amber
  float spread(float t) { return 1.0 - exp(-t * 5.2) + 0.10 * (1.0 - exp(-t * 0.9)); }`;
const BALL = `uniform vec4 uBalls[${BALLS}], uWhen[${BALLS}]; /* place and radius | when it starts, how long it lasts, how bright, how round */`;
const premultiplied = { transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// The core and the light it throws into the water
const coreShader = {
  vertexShader: /* glsl */ `varying vec2 vN; varying float vD; ${COMMON}
    void main() {
      vN = position.xy; vec4 p = viewMatrix * vec4(uAt, 1.0); vD = max(1.0, -p.z); p.xy += position.xy * 78.0 * uK; gl_Position = projectionMatrix * p;
      vec4 q = projectionMatrix * vec4(p.xy, min(p.z + min(16.0 * uK, vD * 0.5), -1.2), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; // the light hangs in the water before the hull as well as behind it
      if (uUnder < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // and only there, not in the air over it
    }`,
  fragmentShader: /* glsl */ `varying vec2 vN; varying float vD; ${COMMON}
    void main() {
      float r = length(vN); if (r > 1.0 || uGlow < 0.003) discard; float m = r * 78.0;
      float n = texture2D(uNoise, vN * 1.1 + uOwn).r, fine = texture2D(uNoise, vN * 15.0 + uOwn).b, size = 4.0 + 6.0 * (1.0 - exp(-uT * 9.0));
      float core = 3.6 * exp(-pow(m / (size * (0.75 + 0.5 * n)), 2.0)), halo = 1.15 * exp(-m / 13.0) + 0.42 * exp(-m / 30.0);
      halo *= 0.70 + 0.6 * n + 0.22 * (fine - 0.5); // lit specks and swirls in the water, not a smooth lamp
      float l = (core * exp(-uT * 5.0) + halo) * uGlow * pow(1.0 - r, 1.2) * smoothstep(3.0, 30.0, vD + 12.0);
      vec3 c = burn(l * 1.5, vD); gl_FragColor = vec4(c, max(c.r, c.g) * 0.85);
    }`,
};

// The spheres. The gas itself is one of them, with a thicker skin (BUBBLE)
const ballShader = {
  vertexShader: /* glsl */ `varying vec3 vN, vV, vO; varying float vD, vY, vE, vSelf, vM, vB; ${COMMON} ${SEEN} ${BALL} uniform float uSize;
    #ifdef BUBBLE
      #define OWN 0
    #else
      attribute float aBall;
      #define OWN int(aBall + 0.5)
    #endif
    void main() {
      vec4 b = uBalls[OWN], w = uWhen[OWN]; vec3 n = normalize(position); vO = n; vB = w.z; vSelf = b.w + uOwn; float r, k = 0.0;
      #ifdef BUBBLE
        vE = uT; r = uSize; float rough = 0.05 + 0.55 * smoothstep(0.45, 1.6, uT); k = (texture2D(uNoise, n.xz * 0.21 + uOwn).r - 0.5) * 1.1 + (texture2D(uNoise, n.xy * 0.55 + uOwn * 2.0 + uT * 0.05).r - 0.5) * 0.7; r *= 1.0 + k * rough; vec3 at = uAt + vec3(0.0, uT * 3.2, 0.0);
      #else
        float e = uT - w.x; vE = e / w.y; if (e <= 0.0 || vE >= 1.0 || uUnder < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        r = b.w * spread(e); k = (texture2D(uNoise, n.xz * 0.16 + vSelf).r - 0.5) * w.w; r *= 1.0 + k * (0.25 + vE); vec3 at = uAt + b.xyz * (0.55 + 0.45 * spread(e));
      #endif
      vec3 p = at + n * r; vY = p.y; vec4 mv = viewMatrix * vec4(p, 1.0); vN = mat3(viewMatrix) * n; vV = -mv.xyz; vD = max(1.0, -mv.z); vM = seen(at); gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `varying vec3 vN, vV, vO; varying float vD, vY, vE, vSelf, vM, vB; ${COMMON}
    float skin(vec3 o, float s, float off, int c) { vec3 w = o * o; vec3 a = texture2D(uNoise, o.yz * s + off).rgb, b = texture2D(uNoise, o.zx * s + off * 1.7).rgb, d = texture2D(uNoise, o.xy * s + off * 2.3).rgb; vec3 m = a * w.x + b * w.y + d * w.z; return c == 0 ? m.r : c == 1 ? m.g : m.b; }
    void main() {
      if (vY > -0.4) discard; vec3 o = normalize(vO); float face = abs(dot(normalize(vN), normalize(vV))), rim = 1.0 - face, edge = smoothstep(0.0, 0.30, face);
      #ifdef BUBBLE
        if (!gl_FrontFacing) discard;
        float n = skin(o, 0.9, uOwn + uT * 0.04, 0), g = skin(o, 1.5, uOwn - uT * 0.05, 1), fine = skin(o, 3.4, uOwn, 2);
        float cells = smoothstep(0.25, 0.75, g * 0.6 + n * 0.55), up = 0.5 + 0.5 * o.y, foam = smoothstep(0.35, 0.85, cells * 0.6 + fine * 0.35 + rim * 0.35 + (uT - 0.4) * 0.35);
        vec3 water = mix(vec3(0.07, 0.22, 0.27), vec3(0.60, 0.80, 0.84), up * 0.6 + n * 0.4); water = mix(water, vec3(0.88, 0.96, 0.96), foam) * (0.10 + 0.90 * uLight) * uAir * dusk();
        float hot = uGlow * (0.22 + 1.9 * cells * cells + 0.9 * (fine - 0.3)) * (0.35 + 1.5 * face * face + 0.5 * pow(rim, 4.0)) * 1.25 + 1.1 * exp(-uT * 8.0) * face * face; // the fire inside shines through its skin, brightest where that is thin
        vec3 c = mix(uFog * dusk(), water, exp(-pow(vD * uFogDensity, 2.0))) * vM, l = burn(hot, vD);
        float gone = smoothstep(0.62, 1.25, uT + (n - 0.5) * 0.9 + (fine - 0.5) * 0.3), a = (0.42 + 0.35 * foam + 0.2 * rim) * edge * (1.0 - gone); a = clamp(a, 0.0, 0.92);
        gl_FragColor = vec4(c * a + l * edge * (1.0 - gone) * (1.0 - c * a), min(1.0, a + max(l.r, l.g) * 0.75 * (1.0 - gone) * edge));
      #else
        float n = skin(o, 0.8, vSelf, 0), fine = skin(o, 7.0, vSelf, 2), left = pow(1.0 - vE, 1.6) * smoothstep(0.0, 0.05, vE);
        float soft_ = smoothstep(0.0, 0.42, face), film = (0.62 * pow(rim, 2.4) + 0.07 + 0.30 * smoothstep(0.38, 0.85, fine) * (0.35 + 0.65 * rim)) * (0.15 + 1.7 * n * n + 0.35 * n) * left * soft_ * vB; // a soft bright edge, and a face as thin as breath with a grain in it
        vec3 l = burn(film * (0.35 + 1.5 * exp(-uT * 2.4)), vD), pale = vec3(0.55, 0.82, 0.86) * film * uLight * uAir * dusk() * vM * exp(-pow(vD * uFogDensity, 2.0)) * smoothstep(0.1, 0.9, uT) * 0.55;
        vec3 c = l * exp(-uT * 0.8) * mix(vec3(0.72, 0.95, 1.12), vec3(1.0), clamp(vB * 0.9, 0.0, 1.0)) + pale; gl_FragColor = vec4(c, max(c.r, c.g) * 0.60);
      #endif
    }`,
};

// The grains. Each belongs to one of the spheres or to the middle, is thrown out with it, glows and cools, and is a small bubble in the end
const grainShader = {
  vertexShader: /* glsl */ `attribute vec4 aSeed; attribute float aBall; varying vec4 vC; varying float vR; uniform float uScale; ${COMMON} ${SEEN} ${BALL}
    void main() {
      vec4 b = uBalls[int(aBall + 0.5)], w = uWhen[int(aBall + 0.5)]; float e = uT - w.x * 0.7; gl_PointSize = 1.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec4(0.0); vR = 0.0; if (e <= 0.0) return;
      float s1 = fract(aSeed.w * 7.31), s2 = fract(aSeed.w * 23.7), s3 = fract(aSeed.w * 91.3), life = 0.9 + 1.6 * s1 + 4.2 * s2 * s2 * s2; if (e > life) return;
      vec3 p = uAt + b.xyz * (0.3 + 0.7 * spread(e)) + aSeed.xyz * b.w * spread(e * (0.75 + 0.5 * s3)) * 1.02;
      float late = max(0.0, e - 0.25), bubble = smoothstep(0.35, 1.3, e); p.y += late * (0.8 + 4.2 * s3 * s3) * smoothstep(0.0, 1.2, late); // what is left of them rises
      p += vec3(sin(late * 1.1 + p.y * 0.21 + s1 * 3.0), 0.4 * sin(late * 0.9 + p.x * 0.17), cos(late * 1.0 + p.y * 0.18 + s2 * 3.0)) * 0.9 * late;
      if (p.y > -0.4) return; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; if (d < 2.0) return;
      float big = s1 * s1 * s1 * s1, size = (0.055 + 0.15 * big + 0.05 * bubble) * (0.6 + 0.4 * uK) * uScale / d, thin = min(1.0, size / 1.5); thin *= 0.35 + 0.65 * thin; gl_PointSize = clamp(size, 1.5, 16.0); vR = bubble * smoothstep(3.0, 6.0, size); gl_Position = projectionMatrix * mv;
      float fade = smoothstep(0.0, 0.03, e) * (1.0 - smoothstep(0.55, 1.0, e / life)) * thin * smoothstep(2.0, 12.0, d), heat = (0.25 + 1.6 * s2 * s2) * (1.35 * exp(-e * (1.3 + 1.4 * s3)) + uGlow);
      vec3 l = burn(heat * 0.95, d), white = mix(uFog * dusk(), vec3(0.72, 0.90, 0.92) * max(uLight, 0.04) * uAir * dusk(), exp(-pow(d * uFogDensity, 2.0))) * seen(p); float solid = bubble * 0.5;
      vC = vec4((l + white * solid) * fade, solid * fade + 0.25 * max(l.r, l.g) * fade);
    }`,
  fragmentShader: `varying vec4 vC; varying float vR; void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0, ball = smoothstep(1.0, 0.85, r) * (0.16 + 0.6 * pow(r, 4.0) + 0.9 * smoothstep(0.35, 0.0, length(q - vec2(-0.10, -0.20)) * 2.0)); gl_FragColor = vC * mix(smoothstep(1.0, 0.35, r), ball, vR); }`,
};

// The froth the bubble falls apart into: a cloud of tiny bubbles that rolls upwards, worked out ray by ray in a box
const frothShader = {
  vertexShader: /* glsl */ `uniform vec3 uBox; uniform float uLift; varying vec3 vP; varying float vD, vM; ${COMMON} ${SEEN}
    void main() {
      vec3 at = uAt + vec3(0.0, uLift, 0.0); vP = position * uBox; vec4 mv = viewMatrix * vec4(at + vP, 1.0), mid = viewMatrix * vec4(at, 1.0); vD = max(1.0, -mid.z); vM = seen(at); gl_Position = projectionMatrix * mv;
      vec4 c = projectionMatrix * vec4(0.0, 0.0, min(mid.z + uBox.x * 0.55, -1.2), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; // as deep as a little before its middle, so that a hull stands in it and does not cut it
      if (uUnder < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // from above the sea hides it, and that depth would lay it on top
    }`,
  fragmentShader: /* glsl */ `uniform vec3 uBox; uniform float uLift, uSteps, uSilt; varying vec3 vP; varying float vD, vM; ${COMMON}
    const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); float gSharp;
    float puffs(vec3 p, float s) { float l = gSharp + log2(s), z = p.z * 5.0, i = floor(z), f = z - i; f = f * f * (3.0 - 2.0 * f); return mix(textureLod(uNoise, p.xy + i * vec2(0.37, 0.61), l).r, textureLod(uNoise, p.xy + (i + 1.0) * vec2(0.37, 0.61), l).r, f); }
    float body(vec3 u, bool fine) {
      vec3 q = TURN * (u * vec3(0.30, 0.27, 0.30) + vec3(0.0, -uT * 0.022, 0.0) + uOwn); float n = puffs(q, 0.30) - 0.5, m = fine ? (puffs(q.zxy * 2.9 + 1.7, 0.87) - 0.5) + 0.22 * (puffs(q.yzx * 8.5 + 0.7, 2.5) - 0.5) : 0.0, old = smoothstep(1.2, 6.5, uT), r = length(u);
      return min(0.62 - r * 0.95 + n * (1.75 + 1.3 * old) + m * 0.95 - 0.70 * old, 1.7 * (0.97 - r));
    }
    void main() {
      vec3 at = uAt + vec3(0.0, uLift, 0.0), eye = cameraPosition - at, rd = normalize(vP - eye), o = eye / uBox, d = rd / uBox; gSharp = log2(512.0 * max(0.04, length(fwidth(vP)) / uBox.x));
      float A = dot(d, d), B = dot(o, d), C = dot(o, o) - 1.0, D = B * B - A * C; if (D <= 0.0) discard; D = sqrt(D); float t0 = max((-B - D) / A, 0.0), t1 = (-B + D) / A, dt = (t1 - t0) / uSteps; if (dt <= 0.0) discard;
      float t = t0 + dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uOwn) * 43758.5453), left = 1.0, day = uLight; vec3 c = vec3(0.0);
      for (int i = 0; i < 40; i++, t += dt) { if (float(i) >= uSteps) break;
        vec3 p = eye + rd * t, u = p / uBox; float e = at.y + p.y > -0.4 ? 0.0 : body(u, true); if (e <= 0.0) continue;
        float k = 1.0 - exp(-smoothstep(0.0, 0.16, e) * dt / uBox.x * 7.0), lit = exp(-2.6 * max(0.0, body(u + vec3(-0.08, 0.26, -0.08), false))), far = length(p + vec3(0.0, uLift, 0.0)) / uK;
        vec3 water = mix(vec3(0.09, 0.30, 0.36), vec3(0.80, 0.94, 0.95), lit * 0.85 + 0.15 * (u.y * 0.5 + 0.5)) ; water = mix(water, mix(vec3(0.20, 0.18, 0.135), vec3(0.70, 0.64, 0.52), lit), uSilt * smoothstep(0.5, -0.5, u.y - 0.4 * (e - 0.2))) * day * uAir * dusk();
        c += left * k * (mix(uFog * dusk(), water, exp(-pow(vD * uFogDensity, 2.0))) * vM + burn(uGlow * 3.4 * exp(-far / 11.0) * (0.5 + 0.8 * lit), vD)); left *= 1.0 - k; if (left < 0.03) break;
      }
      if (left > 0.995) discard; vec3 hit = eye - rd * dot(eye, rd); vec2 on = vec2(dot(hit, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), dot(hit, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) - uT * 1.5); float near = smoothstep(420.0, 60.0, vD); // it is made of bubbles, so there is a grain in it: single ones where it is thin
      float g = texture2D(uNoise, on / 27.0 + uOwn).b * 0.6 + texture2D(uNoise, on.yx / 12.0 - uOwn).b * 0.4; g = (g - 0.5) * near; c *= 1.0 + 1.1 * g; float thin = clamp(1.0 + 3.0 * g * left, 0.0, 1.3) * (1.0 - left);
      float show = smoothstep(0.10, 0.75, uT) * (1.0 - smoothstep(3.6, ${LASTS.toFixed(1)}, uT)) * smoothstep(2.0, 16.0, vD) * 0.72; gl_FragColor = vec4(c * thin / max(1.0 - left, 0.01), min(thin, 1.0)) * show; if (gl_FragColor.a < 0.004) discard;
    }`,
};

const ballsShape = () => { const g = new THREE.InstancedBufferGeometry(), s = new THREE.SphereGeometry(1, 72, 44); g.index = s.index; g.setAttribute('position', s.attributes.position); g.setAttribute('aBall', new THREE.InstancedBufferAttribute(Float32Array.from({ length: BALLS }, (_, i) => i), 1)); g.instanceCount = BALLS; return g; };
const grainsShape = () => {
  const g = new THREE.BufferGeometry(), at = new Float32Array(GRAINS * 3), seed = new Float32Array(GRAINS * 4), ball = new Float32Array(GRAINS);
  for (let i = 0; i < GRAINS; i++) { const c = rand(-1, 1), s = Math.sqrt(1 - c * c), a = Math.random() * 6.2832, r = Math.random() < 0.3 ? rand(0.93, 1) : Math.cbrt(Math.random()) * 0.97; seed.set([Math.cos(a) * s * r, c * r, Math.sin(a) * s * r, Math.random()], i * 4); ball[i] = Math.random() < 0.45 ? 0 : 1 + Math.floor(Math.random() * (BALLS - 1)); } // some lie on the skin of their sphere, so that its edge shows
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aBall', new THREE.BufferAttribute(ball, 1)); return g;
};

export function createSeaBlasts(scene) {
  const square = new THREE.PlaneGeometry(2, 2), sphere = new THREE.SphereGeometry(1, 72, 44), box = new THREE.BoxGeometry(2, 2, 2), balls = ballsShape(), grains = grainsShape();
  const pool = Array.from({ length: MANY }, () => {
    const u = { ...shared, uAt: { value: new THREE.Vector3() }, uShare: { value: 1 }, uT: { value: 0 }, uK: { value: 1 }, uGlow: { value: 0 }, uOwn: { value: 0 }, uSize: { value: 1 }, uLift: { value: 0 }, uSteps: { value: 24 }, uSilt: { value: 0 }, uBox: { value: new THREE.Vector3(1, 1, 1) }, uBalls: { value: Array.from({ length: BALLS }, () => new THREE.Vector4()) }, uWhen: { value: Array.from({ length: BALLS }, () => new THREE.Vector4(0, 1, 1, 0)) } };
    const make = (Kind, shape, shader, order, more) => { const o = new Kind(shape, glows(new THREE.ShaderMaterial({ ...shader, ...premultiplied, uniforms: u, ...more }))); o.frustumCulled = false; o.visible = false; o.renderOrder = order; scene.add(o); return o; };
    return { u, t: 1e9, core: make(THREE.Mesh, square, coreShader, 6.3), froth: make(THREE.Mesh, box, frothShader, 5.5, { side: THREE.BackSide }), gas: make(THREE.Mesh, sphere, ballShader, 5.6, { defines: { BUBBLE: 1 } }), balls: make(THREE.Mesh, balls, ballShader, 6.1, { side: THREE.DoubleSide }), grains: make(THREE.Points, grains, grainShader, 6.2) };
  });
  // Several that go off side by side share the light, or they melt into one flat glare
  const share = (b) => { let crowd = 0; for (const q of pool) if (q !== b && q.t < 2) crowd += Math.exp(-q.t * 1.5) * Math.max(0, 1 - q.u.uAt.value.distanceTo(b.u.uAt.value) / 70); return 1 / (1 + 0.9 * crowd); };
  const parts = (b) => [b.core, b.froth, b.gas, b.balls, b.grains];
  function put(b) {
    const { u, t, k, y } = b; if (t > LASTS) { for (const o of parts(b)) o.visible = false; return; }
    u.uT.value = t; u.uGlow.value = blastGlow(t); u.uShare.value = share(b); u.uSize.value = 14 * k * bubbleSize(t);
    const wide = k * (13 + 15 * (1 - Math.exp(-Math.max(0, t - 0.1) * 0.9)) + 1.2 * t); u.uBox.value.set(wide, wide * (1 + 0.06 * t), wide); u.uLift.value = 1.8 * t + 3.4 * t * t / (1.4 + t); // it climbs faster at first
    if (y + u.uLift.value > -wide * 0.45) u.uLift.value = Math.max(0, Math.min(u.uLift.value, -wide * 0.45 - y)); // and spreads out under the surface
    b.core.visible = t < 2.4; b.gas.visible = t < 1.9; b.balls.visible = t < 2.3; b.grains.visible = t < 6.8; b.froth.visible = t > 0.1;
  }
  return {
    // k: how big, 1 for a torpedo. silt: 1 right on the sea floor, which is thrown up with the froth, 0 far from it
    start(x, y, z, k = 1, silt = 0) {
      const b = pool.reduce((a, q) => (q.t > a.t ? q : a)), { u } = b; Object.assign(b, { t: 0, k, y }); u.uAt.value.set(x, y, z); u.uK.value = k; u.uSilt.value = silt; u.uOwn.value = Math.random();
      const turn = Math.random() * 6.28; u.uBalls.value.forEach((v, i) => { // a wide one round it all, and smaller ones that lean out of it on every side
        if (!i) { v.set(rand(-2, 2) * k, rand(0, 3) * k, rand(-2, 2) * k, 31 * k); u.uWhen.value[0].set(0.03, 1.9, 0.75, 0.10); return; }
        const a = turn + i * 2.4, up = rand(-0.6, 0.8), off = rand(5, 15) * k; v.set(Math.cos(a) * off, up * off, Math.sin(a) * off, (i < 3 ? rand(10, 13) : rand(14, 24)) * k); u.uWhen.value[i].set(rand(0, 0.16), rand(0.75, 1.6), i < 3 ? rand(1.0, 1.45) : rand(0.45, 1.0), 0.16);
      });
      put(b);
    },
    update(dt, eye, fine = 1) { for (const b of pool) { if (b.t > LASTS) continue; b.t += dt; put(b); const d = eye.distanceTo(b.u.uAt.value); b.u.uSteps.value = Math.round((d < 500 ? 26 : 16) * (0.6 + 0.4 * fine)); } },
    clear() { for (const b of pool) { b.t = 1e9; for (const o of parts(b)) o.visible = false; } },
  };
}
