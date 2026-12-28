// A torpedo, mine or missile that goes off under water. A golden-white core lights the sea and the hull around it, a loose cloud of
// fine glowing grains spreads from it, and the gas swells to a round bubble that the sea squeezes until it flares once more and comes apart
// into bubbles of every size, which only ever rise. That bubble is the only sphere: one hit shows one. All of it follows from the seconds since the blast, so a blast is five
// draws and nothing has to be worked out for each grain here. The big nuclear blasts are in nuclear.js and deepnuke.js.
import * as THREE from 'three';
import { shared, SEEN } from './water.js';
import { glows } from './glow.js';

const MANY = 10, GRAINS = 16000, BUBBLES = 30000, KNOTS = 110, LASTS = 8.8; // blasts at once, grains in each, bubbles in each and the knots they hang together in, seconds until the last bubble is gone
const COLLAPSE = 0.72; // seconds until the sea has squeezed the bubble to its smallest
const rand = (a, b) => a + Math.random() * (b - a);

// How brightly it burns, from the seconds since it began: the flash, the afterglow, and the flare of the gas as it is squeezed
export const blastGlow = (t) => Math.exp(-t * 11) + 0.32 * Math.exp(-t * 1.35) + 0.16 * Math.exp(-(((t - COLLAPSE) / 0.08) ** 2));
// The radius of the bubble for its largest, from the seconds since it began
export const bubbleSize = (t) => (t < 0.26 ? 0.12 + 0.88 * Math.sin((t / 0.26) * 1.571) : t < COLLAPSE ? 0.73 + 0.27 * Math.cos(((t - 0.26) / (COLLAPSE - 0.26)) * 3.142) : 0.46 + 0.2 * Math.sin(Math.min(1, (t - COLLAPSE) / 0.7) * 1.571));

// How far the bubble has risen, in its own largest radius. Squeezed, it leaps up, so that it does not grow downwards when it swells again
export const bubbleLift = (t) => t * 0.2 + (t > COLLAPSE ? bubbleSize(t) - 0.46 : 0);
// The lower and upper edge of the haze of gas between the bubbles, from where the blast was, in metres. Both only climb
export const hazeSpan = (t) => [-10 + 2.2 * t + 0.38 * t * t, 7 + 5.6 * t];

const COMMON = /* glsl */ `
  uniform vec3 uAt, uFog, uAir, uDusk; uniform float uShare, uT, uK, uGlow, uOwn, uFogDensity, uLight, uUnder; uniform sampler2D uNoise;
  vec3 dusk() { return uUnder > 0.5 ? mix(vec3(1.0), uDusk, 0.45) : uDusk; } // as orbitalscan.js dims the rest of the picture
  vec3 through(float d) { return exp(-d * vec3(0.0016, 0.0008, 0.0007)) * exp(-pow(d * uFogDensity, 2.0)); } // what the water leaves of a light that far away
  vec3 burn(float l, float d) { return 1.0 - exp(-l * uShare * vec3(2.2, 1.34, 0.62) * through(d)); } // light as a camera sees it: white where it is strongest, then gold, then amber
  float spread(float t) { return 1.0 - exp(-t * 5.2) + 0.10 * (1.0 - exp(-t * 0.9)); }`;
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

// The bubble of gas
const gasShader = {
  vertexShader: /* glsl */ `varying vec3 vN, vV, vO; varying float vD, vY, vM; ${COMMON} ${SEEN} uniform float uSize, uRise;
    void main() {
      vec3 n = normalize(position); vO = n; float r = uSize, rough = 0.05 + 0.55 * smoothstep(0.45, 1.6, uT), k = (texture2D(uNoise, n.xz * 0.21 + uOwn).r - 0.5) * 1.1 + (texture2D(uNoise, n.xy * 0.55 + uOwn * 2.0 + uT * 0.05).r - 0.5) * 0.7; r *= 1.0 + k * rough; vec3 at = uAt + vec3(0.0, uRise, 0.0);
      vec3 p = at + n * r; vY = p.y; vec4 mv = viewMatrix * vec4(p, 1.0); vN = mat3(viewMatrix) * n; vV = -mv.xyz; vD = max(1.0, -mv.z); vM = seen(at); gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `varying vec3 vN, vV, vO; varying float vD, vY, vM; ${COMMON}
    float skin(vec3 o, float s, float off, int c) { vec3 w = o * o; vec3 a = texture2D(uNoise, o.yz * s + off).rgb, b = texture2D(uNoise, o.zx * s + off * 1.7).rgb, d = texture2D(uNoise, o.xy * s + off * 2.3).rgb; vec3 m = a * w.x + b * w.y + d * w.z; return c == 0 ? m.r : c == 1 ? m.g : m.b; }
    void main() {
      if (vY > -0.4) discard; vec3 o = normalize(vO); float face = abs(dot(normalize(vN), normalize(vV))), rim = 1.0 - face, edge = smoothstep(0.0, 0.30, face);
      float n = skin(o, 0.9, uOwn + uT * 0.04, 0), g = skin(o, 1.5, uOwn - uT * 0.05, 1), fine = skin(o, 3.4, uOwn, 2);
      float cells = smoothstep(0.25, 0.75, g * 0.6 + n * 0.55), up = 0.5 + 0.5 * o.y, foam = smoothstep(0.35, 0.85, cells * 0.6 + fine * 0.35 + rim * 0.35 + (uT - 0.4) * 0.35);
      vec3 water = mix(vec3(0.07, 0.22, 0.27), vec3(0.60, 0.80, 0.84), up * 0.6 + n * 0.4); water = mix(water, vec3(0.88, 0.96, 0.96), foam) * (0.10 + 0.90 * uLight) * uAir * dusk();
      float hot = uGlow * (0.22 + 1.9 * cells * cells + 0.9 * (fine - 0.3)) * (0.35 + 1.5 * face * face + 0.5 * pow(rim, 4.0)) * 1.25 + 1.1 * exp(-uT * 8.0) * face * face; // the fire inside shines through its skin, brightest where that is thin
      vec3 c = mix(uFog * dusk(), water, exp(-pow(vD * uFogDensity, 2.0))) * vM, l = burn(hot, vD);
      float gone = smoothstep(0.62, 1.10, uT + (n - 0.5) * 0.9 + (fine - 0.5) * 0.3), a = (0.42 + 0.35 * foam + 0.2 * rim) * edge * (1.0 - gone); a = clamp(a, 0.0, 0.92);
      gl_FragColor = vec4(c * a + l * edge * (1.0 - gone) * (1.0 - c * a), min(1.0, a + max(l.r, l.g) * 0.75 * (1.0 - gone) * edge));
    }`,
};

// The grains. Each is thrown out from the middle, glows and cools, and is a small bubble in the end
const grainShader = {
  vertexShader: /* glsl */ `attribute vec4 aSeed; varying vec4 vC; varying float vR; uniform float uScale; ${COMMON} ${SEEN}
    void main() {
      float e = uT - 0.02; gl_PointSize = 1.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec4(0.0); vR = 0.0; if (e <= 0.0) return;
      float s1 = fract(aSeed.w * 7.31), s2 = fract(aSeed.w * 23.7), s3 = fract(aSeed.w * 91.3), life = 0.7 + 1.1 * s1 + 1.7 * s2 * s2 * s2; if (e > life) return;
      vec3 p = uAt + aSeed.xyz * (0.55 + 0.9 * texture2D(uNoise, normalize(aSeed.xyz).xz * 0.23 + aSeed.y * 0.11 + uOwn).r) * 31.0 * uK * spread(e * (0.75 + 0.5 * s3)); // further to some sides than to others, so that the cloud has no edge of its own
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

// What the bubble falls apart into: bubbles from the size of a fist to that of a table, nearly all of them small. They hang together in knots with
// clear water between, the large ones hurry ahead as flattened caps and the smallest stay behind as a thin trail. None of them ever sinks
const bubbleShader = {
  vertexShader: /* glsl */ `attribute vec4 aSeed, aKnot; varying vec4 vC, vGlow; varying vec3 vB; uniform float uScale; ${COMMON} ${SEEN}
    void main() {
      float s1 = aSeed.w, s2 = fract(s1 * 17.31), s3 = fract(s1 * 71.7), s4 = fract(s1 * 233.1), big = pow(s2, 14.0), e = uT - 0.30 - 0.45 * s3 - 0.25 * aKnot.w, life = 3.4 + 3.8 * s4 + 0.6 * aKnot.w;
      gl_PointSize = 1.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vGlow = vec4(0.0); vB = vec3(0.0); if (e <= 0.0 || e > life || uUnder < 0.5) return;
      float c = cos(uOwn * 6.283), s = sin(uOwn * 6.283), slow = s4 < 0.09 ? 0.25 : 1.0, out_ = 1.0 - exp(-e * 1.6); vec3 k = aKnot.xyz, q = aSeed.xyz; k.xz = mat2(c, -s, s, c) * k.xz;
      float go = (2.6 + 8.5 * aKnot.w * (1.0 - 0.7 * dot(k.xz, k.xz)) + 2.2 * s1 * s3 + 4.0 * big) * slow, up = go * (e - (1.0 - exp(-e * 2.2)) / 2.2) + 3.0 * out_; // from rest, and then at its own speed
      vec3 p = k * 8.5 * uK + q * (1.5 + 3.4 * fract(aKnot.w * 9.7)) * uK * (0.7 + 0.5 * out_ + 0.22 * e); p.xz *= 1.0 + 0.62 * out_ + 0.07 * e;
      vec2 w = vec2(sin(p.y * 0.19 + up * 0.13 + aKnot.w * 40.0 + e * 0.9) + 0.6 * sin(p.x * 0.31 + e * 1.7), cos(p.y * 0.17 + up * 0.15 + aKnot.w * 70.0 + e * 0.8) + 0.6 * cos(p.z * 0.29 + e * 1.5)); p.xz += w * (0.5 + 0.9 * e) * min(1.0, e);
      p.y += up * (0.6 + 0.4 * uK); p.xz += vec2(sin(e * 7.0 + s1 * 60.0), cos(e * 6.0 + s3 * 60.0)) * 0.22 * smoothstep(0.0, 0.3, big); p += uAt;
      if (p.y > -0.5) return; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; if (d < 2.0) return;
      float wide = (0.09 + 0.20 * s2 * s2 + 0.62 * big) * (0.75 + 0.25 * uK) * smoothstep(0.0, 0.25, e) * (1.0 - 0.4 * smoothstep(0.5, 1.0, e / life)), size = wide * uScale / d, px = max(size, 1.6);
      float fade = min(1.0, size * size / 2.56) * (1.0 - smoothstep(0.75, 1.0, e / life)) * smoothstep(2.0, 10.0, d) * smoothstep(-0.5, -2.5, p.y);
      gl_PointSize = min(px, 60.0); gl_Position = projectionMatrix * mv; vB = vec3(smoothstep(3.0, 7.0, size), smoothstep(0.02, 0.5, big) * (0.45 + 0.75 * s3), s1);
      float lit = (0.55 + 0.45 * clamp(0.45 + 0.75 * q.y + 0.35 * k.y, 0.0, 1.0)) * (0.68 + 0.42 * fract(aKnot.w * 31.3)), // each knot has its own light side and shade, so that the cloud has depth
        fog = exp(-pow(d * uFogDensity, 2.0)); vec3 water = vec3(0.66, 0.97, 1.06) * lit * max(uLight, 0.03) * uAir * dusk();
      vC = vec4(mix(uFog * dusk(), water, fog) * seen(p), fade); vGlow = vec4(burn(uGlow * 3.0 * exp(-length(p - uAt) / (13.0 * uK)), d) * fade, 0.0);
    }`,
  fragmentShader: /* glsl */ `varying vec4 vC, vGlow; varying vec3 vB;
    void main() {
      vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y; float cap = vB.y; q.y = q.y * (1.0 + 0.7 * cap) + cap * 0.35 * q.x * q.x; q.x += 0.16 * cap * sin(q.y * 4.0 + vB.z * 90.0); q.y += 0.12 * cap * sin(q.x * 4.0 + vB.z * 170.0); // the large ones are flattened, with their edges hanging
      float r = length(q); if (r > 1.0) discard; float soft_ = smoothstep(1.0, 0.45, r);
      float rim = smoothstep(0.62, 0.90, r) * smoothstep(1.0, 0.93, r), top = 0.35 + 0.65 * smoothstep(-0.5, 0.8, q.y), spot = smoothstep(0.26, 0.10, length(q - vec2(-0.28, 0.42))), under = smoothstep(0.35, 0.8, r) * smoothstep(0.0, -0.9, q.y);
      float a = mix(soft_ * 0.75, smoothstep(1.0, 0.94, r) * (0.10 + 0.62 * rim * top + 0.22 * under) + 0.75 * spot, vB.x), shine = mix(1.0, 0.80 + 0.35 * rim * top + 0.45 * spot, vB.x); // a speck from afar; from close by a clear ball with a silver edge and the light above in it
      a = min(a, 1.0); gl_FragColor = vec4(vC.rgb * shine * a * vC.a + vGlow.rgb * a, a * vC.a);
    }`,
};

// The finest gas between them, too small to see one by one: a thin haze that climbs with them, worked out ray by ray in a box
const hazeShader = {
  vertexShader: /* glsl */ `uniform vec3 uBox; uniform float uLift; varying vec3 vP; varying float vD, vM; ${COMMON} ${SEEN}
    void main() {
      vec3 at = uAt + vec3(0.0, uLift, 0.0); vP = position * uBox; vec4 mv = viewMatrix * vec4(at + vP, 1.0), mid = viewMatrix * vec4(at, 1.0); vD = max(1.0, -mid.z); vM = seen(at); gl_Position = projectionMatrix * mv;
      vec4 c = projectionMatrix * vec4(0.0, 0.0, min(mid.z + uBox.x * 0.55, -1.2), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; // as deep as a little before its middle, so that a hull stands in it and does not cut it
      if (uUnder < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // from above the sea hides it, and that depth would lay it on top
    }`,
  fragmentShader: /* glsl */ `uniform vec3 uBox; uniform float uLift, uSteps, uSilt; varying vec3 vP; varying float vD, vM; ${COMMON}
    const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); float gSharp;
    float puffs(vec3 p, float s) { float l = gSharp + log2(s), z = p.z * 5.0, i = floor(z), f = z - i; f = f * f * (3.0 - 2.0 * f); return mix(textureLod(uNoise, p.xy + i * vec2(0.37, 0.61), l).r, textureLod(uNoise, p.xy + (i + 1.0) * vec2(0.37, 0.61), l).r, f); }
    float body(vec3 u) { vec3 q = TURN * (u * vec3(0.30, 0.27, 0.30) + vec3(0.0, -uT * 0.022, 0.0) + uOwn); float r = length(u); return min(0.62 - r * 0.95 + (puffs(q, 0.30) - 0.5) * 2.2, 0.9 * (0.97 - r)); }
    void main() {
      vec3 at = uAt + vec3(0.0, uLift, 0.0), eye = cameraPosition - at, rd = normalize(vP - eye), o = eye / uBox, d = rd / uBox; gSharp = log2(512.0 * max(0.04, length(fwidth(vP)) / uBox.x));
      float A = dot(d, d), B = dot(o, d), C = dot(o, o) - 1.0, D = B * B - A * C; if (D <= 0.0) discard; D = sqrt(D); float t0 = max((-B - D) / A, 0.0), t1 = (-B + D) / A, dt = (t1 - t0) / uSteps; if (dt <= 0.0) discard;
      float t = t0 + dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uOwn) * 43758.5453), left = 1.0, day = uLight; vec3 c = vec3(0.0);
      for (int i = 0; i < 40; i++, t += dt) { if (float(i) >= uSteps) break;
        vec3 p = eye + rd * t, u = p / uBox; float e = at.y + p.y > -0.4 ? 0.0 : body(u); if (e <= 0.0) continue;
        float k = 1.0 - exp(-smoothstep(0.0, 0.55, e) * dt / uBox.x * (2.2 + 5.0 * uSilt)), lit = exp(-2.6 * max(0.0, body(u + vec3(-0.08, 0.26, -0.08)))), far = length(p + vec3(0.0, uLift, 0.0)) / uK;
        vec3 water = mix(vec3(0.09, 0.30, 0.36), vec3(0.80, 0.94, 0.95), lit * 0.85 + 0.15 * (u.y * 0.5 + 0.5)) ; water = mix(water, mix(vec3(0.20, 0.18, 0.135), vec3(0.70, 0.64, 0.52), lit), uSilt * smoothstep(0.5, -0.5, u.y - 0.4 * (e - 0.2))) * day * uAir * dusk();
        c += left * k * (mix(uFog * dusk(), water, exp(-pow(vD * uFogDensity, 2.0))) * vM + burn(uGlow * 3.4 * exp(-far / 11.0) * (0.5 + 0.8 * lit), vD)); left *= 1.0 - k; if (left < 0.03) break;
      }
      if (left > 0.995) discard; 
      float show = smoothstep(0.35, 1.1, uT) * (1.0 - smoothstep(1.4, 4.2, uT)) * smoothstep(2.0, 16.0, vD) * (0.5 + 0.4 * uSilt); gl_FragColor = vec4(c, 1.0 - left) * show; if (gl_FragColor.a < 0.004) discard;
    }`,
};

const grainsShape = () => {
  const g = new THREE.BufferGeometry(), at = new Float32Array(GRAINS * 3), seed = new Float32Array(GRAINS * 4);
  for (let i = 0; i < GRAINS; i++) { const c = rand(-1, 1), s = Math.sqrt(1 - c * c), a = Math.random() * 6.2832, r = 1.15 * Math.random() ** 0.62; seed.set([Math.cos(a) * s * r, c * r, Math.sin(a) * s * r, Math.random()], i * 4); } // denser towards the middle, and thinning out
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); return g;
};

const bubblesShape = () => {
  const g = new THREE.BufferGeometry(), seed = new Float32Array(BUBBLES * 4), knot = new Float32Array(BUBBLES * 4), ball = (p) => { const c = rand(-1, 1), s = Math.sqrt(1 - c * c), a = Math.random() * 6.2832, r = Math.random() ** p; return [Math.cos(a) * s * r, c * r, Math.sin(a) * s * r]; };
  const knots = Array.from({ length: KNOTS }, () => [...ball(0.45), Math.random()]); for (let i = 0; i < BUBBLES; i++) { seed.set([...ball(0.7), Math.random()], i * 4); knot.set(knots[Math.floor(Math.random() ** 1.5 * KNOTS)], i * 4); } // some knots are far denser than others
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('aKnot', new THREE.BufferAttribute(knot, 4)); return g;
};

export function createSeaBlasts(scene) {
  const square = new THREE.PlaneGeometry(2, 2), sphere = new THREE.SphereGeometry(1, 72, 44), box = new THREE.BoxGeometry(2, 2, 2), grains = grainsShape(), bubbles = bubblesShape();
  const pool = Array.from({ length: MANY }, () => {
    const u = { ...shared, uAt: { value: new THREE.Vector3() }, uShare: { value: 1 }, uT: { value: 0 }, uK: { value: 1 }, uGlow: { value: 0 }, uOwn: { value: 0 }, uSize: { value: 1 }, uLift: { value: 0 }, uRise: { value: 0 }, uSteps: { value: 16 }, uSilt: { value: 0 }, uBox: { value: new THREE.Vector3(1, 1, 1) } };
    const make = (Kind, shape, shader, order, more) => { const o = new Kind(shape, glows(new THREE.ShaderMaterial({ ...shader, ...premultiplied, uniforms: u, ...more }))); o.frustumCulled = false; o.visible = false; o.renderOrder = order; scene.add(o); return o; };
    return { u, t: 1e9, core: make(THREE.Mesh, square, coreShader, 6.3), haze: make(THREE.Mesh, box, hazeShader, 5.5, { side: THREE.BackSide }), gas: make(THREE.Mesh, sphere, gasShader, 5.6), bubbles: make(THREE.Points, bubbles, bubbleShader, 5.8), grains: make(THREE.Points, grains, grainShader, 6.2) };
  });
  // Several that go off side by side share the light, or they melt into one flat glare
  const share = (b) => { let crowd = 0; for (const q of pool) if (q !== b && q.t < 2) crowd += Math.exp(-q.t * 1.5) * Math.max(0, 1 - q.u.uAt.value.distanceTo(b.u.uAt.value) / 70); return 1 / (1 + 0.9 * crowd); };
  const parts = (b) => [b.core, b.haze, b.gas, b.bubbles, b.grains];
  function put(b) {
    const { u, t, k } = b; if (t > LASTS) { for (const o of parts(b)) o.visible = false; return; }
    u.uT.value = t; u.uGlow.value = blastGlow(t); u.uShare.value = share(b); u.uSize.value = 14 * k * bubbleSize(t); u.uRise.value = 14 * k * bubbleLift(t);
    const [low, high] = hazeSpan(t), tall = k * (high - low) / 2, wide = k * (10 + 7 * (1 - Math.exp(-t * 0.9)) + 1.1 * t); u.uBox.value.set(wide, tall, wide); u.uLift.value = k * (high + low) / 2;
    b.core.visible = t < 2.4; b.gas.visible = t < 1.9; b.grains.visible = t < 3.7; b.haze.visible = t > 0.35 && t < 4.2; b.bubbles.visible = t > 0.3;
  }
  return {
    // k: how big, 1 for a torpedo. silt: 1 right on the sea floor, which is thrown up with the bubbles, 0 far from it
    start(x, y, z, k = 1, silt = 0) {
      const b = pool.reduce((a, q) => (q.t > a.t ? q : a)), { u } = b; Object.assign(b, { t: 0, k }); u.uAt.value.set(x, y, z); u.uK.value = k; u.uSilt.value = silt; u.uOwn.value = Math.random();
      put(b);
    },
    update(dt, eye, fine = 1) { for (const b of pool) { if (b.t > LASTS) continue; b.t += dt; put(b); const d = eye.distanceTo(b.u.uAt.value); b.u.uSteps.value = Math.round((d < 500 ? 14 : 9) * (0.6 + 0.4 * fine)); } },
    clear() { for (const b of pool) { b.t = 1e9; for (const o of parts(b)) o.visible = false; } },
  };
}
