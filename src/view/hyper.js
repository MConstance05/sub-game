// The hypersonic missile: a dark, sharp glide body on a big solid booster, and what it does to the air. As it comes up to the speed of sound the damp
// air round it turns to cloud, a cone that hangs on it for a moment. The shock then leaves the cone behind as a ring that spreads and thins out, strikes
// the sea and whips it white. Much faster still, its nose and the thin layer of air in front of it begin to glow.
// Everything here follows from how fast the missile is in the snapshot (v), so whoever joins late sees the same.
import * as THREE from 'three';
import { HYPER, ICBM, clamp } from '../sim/constants.js';
import { finGeometry } from './fittings.js';
import { gather } from './traffic.js';
import { createJet } from './plumes.js';
import { tools } from './missiles.js';
import { lights, streams, billows, wake } from './missileflight.js';
import { glows } from './glow.js';
import { shared, waveHeight } from './water.js';
import { SIZES } from '../sim/ports.js';

const { at, round, turned, body, nose, bell, sheet, std, kit, common, mesh, glare } = tools, HALF = Math.PI / 2, SIZE = SIZES?.hyper ?? 1.25, /* a little over life size, or the one size it has from its tube to its target */ SOUND = HYPER.sound;
const j = (k) => (Math.random() - 0.5) * k, rand = (a, b) => a + Math.random() * (b - a), ramp = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const heading = (m) => { const c = Math.cos(m.p); return [Math.sin(m.h) * c, Math.sin(m.p), -Math.cos(m.h) * c]; };

// ---- the missile -----------------------------------------------------------
const Z0 = -5.2, Z1 = -0.95, B0 = -2.6, B1 = 2.45, R = 0.5; // the glide body from its tip to its foot, and the booster about its own middle
const GLIDE = [[Z0 - 0.004, 0], [Z0, 0.012], [Z0 + 0.03, 0.03], [Z0 + 0.12, 0.052], [-3.3, 0.235], [-2.0, 0.345], [Z1 - 0.12, 0.425], [Z1, 0.41]];
function glideSkin() {
  const s = sheet(Z0, Z1, 0.42, 2048, 512, '#34383b', 57), { g, X } = s;
  for (let k = 0; k < 15; k++) { const z = -4.35 + k * 0.23, x = X(z); g.fillStyle = 'rgba(8,9,10,0.55)'; g.fillRect(x, 0, 2, 512); for (let i = 0; i < 16; i++) { g.fillRect(x, ((i + (k % 2) / 2) / 16) * 512, 0.23 * 482, 1.6); if ((i * 7 + k * 5) % 6 < 2) { g.fillStyle = `rgba(${(i + k) % 2 ? '150,158,160' : '0,0,0'},0.075)`; g.fillRect(x, ((i + (k % 2) / 2) / 16) * 512, 0.23 * 482, 32); g.fillStyle = 'rgba(8,9,10,0.55)'; } } } // heat tiles, laid like bricks
  const a = g.createLinearGradient(0, 0, X(-3.9), 0); a.addColorStop(0, '#6d6660'); a.addColorStop(0.5, 'rgba(92,82,74,0.75)'); a.addColorStop(1, 'rgba(60,56,53,0)'); g.fillStyle = a; g.fillRect(0, 0, X(-3.9), 512); // the bare nose, scorched on the test stand
  s.joint(-4.42, 14); s.joint(-1.22, 26); for (const v of [0.31, 0.69]) { s.words('HGB  0031', -1.75, v, 0.1, 'rgba(205,208,204,0.7)'); s.words('NO STEP', -2.75, v, 0.055, 'rgba(196,120,60,0.8)'); s.panel(-2.35, v - 0.1, 0.4, 0.22); }
  s.wear(0.8); return s.done();
}
function boosterSkin() {
  const s = sheet(B0, B1, R, 2048, 768, '#c6c9c5', 88); s.band(B0, 0.5, '#4a5053'); s.band(-2.02, 0.1, '#b98f2c'); s.band(-1.86, 0.04, '#7f2f22'); s.band(1.55, 0.9, '#8b9294');
  for (let i = 0; i < 12; i++) if (i % 2) s.slot(0.92, i / 12, 0.24, 0.13, 'rgba(30,34,36,0.85)'); // a chequered band, by which the cameras see it roll
  s.wear(1); for (const [z, n] of [[-2.1, 28], [-0.9, 30], [0.6, 30], [1.52, 24], [2.2, 0]]) s.joint(z, n);
  for (const v of [0.3, 0.7]) { s.words('HYPERSONIC  STRIKE', -0.15, v, 0.17, 'rgba(38,44,48,0.85)'); s.words('ROCKET MOTOR   HANDLE WITH CARE', 0.05, v - 0.09, 0.06, 'rgba(120,38,28,0.9)'); s.words('LIFT HERE', -1.35, v, 0.07); s.panel(-1.6, v, 0.4, 0.3); s.panel(1.75, v, 0.34, 0.26); }
  s.soot(1.7, B1, 0.8); return s.done();
}
const boosterKit = () => kit('hyper-booster', () => {
  const f = gather(), fin = gather(), EDGE = 0x3b4245, PALE = 0x9aa0a0, DARK = 0x17191a;
  f.add(turned([[B0 - 0.02, 0], [B0 - 0.02, R * 0.8], [B0, R * 0.95], [B0 + 0.01, R + 0.002]], 40), EDGE); // the ring the glide body stood on, seen once it has left
  for (const z of [-2.08, -0.9, 1.52]) f.add(turned([[z - 0.05, R - 0.01], [z - 0.045, R + 0.02], [z + 0.045, R + 0.02], [z + 0.05, R - 0.01]], 40), z < -2 ? PALE : EDGE);
  for (const a of [0, Math.PI]) f.add(new THREE.BoxGeometry(0.13, 0.08, 3.3), PALE, round(a, at(0, R + 0.02, -0.2))); for (let i = 0; i < 20; i++) f.add(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), EDGE, round((i / 20) * 6.2832, at(0, R + 0.028, -2.08)));
  for (let i = 0; i < 4; i++) f.add(new THREE.BoxGeometry(0.17, 0.09, 0.85), EDGE, round(Math.PI / 4 + i * HALF, at(0, R * 0.98, 1.98)));
  f.add(bell(2.35, 0.21, 0.42, 0.52), DARK);
  fin.add(finGeometry({ chord: 0.8, tip: 0.42, thick: 0.05, span: 0.72, sweep: 0.34 }), 0x5d6568); fin.add(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), EDGE, at(0, 0.02, 0));
  return { body: body([[B0, R * 0.98], [B0 + 0.04, R], [B1 - 0.25, R], [B1 - 0.03, R * 0.93], [B1, R * 0.86], [B1, 0]], B0, B1), skin: std({ map: boosterSkin(), roughness: 0.5, metalness: 0.12 }), fixed: f.done(), fin: fin.done(), parts: common().bare };
});
const glideKit = () => kit('hyper-glide', () => {
  const f = gather(), DARK = 0x24282a, EDGE = 0x4b5154;
  for (let i = 0; i < 4; i++) { f.add(finGeometry({ chord: 1.35, tip: 0.36, thick: 0.045, span: 0.42, sweep: 0.92 }), DARK, round(Math.PI / 4 + i * HALF, at(0, 0.33, -1.72))); f.add(new THREE.BoxGeometry(0.24, 0.045, 0.34), EDGE, round(i * HALF, at(0, 0.415, -1.13, 0.09))); } // sharp fins, and four flaps at its foot
  f.add(turned([[Z1 - 0.01, 0.41], [Z1 + 0.04, 0.38], [Z1 + 0.04, 0.12], [Z1 - 0.05, 0.08], [Z1 - 0.05, 0]], 32), 0x1b1d1e);
  return { body: body(GLIDE, Z0, Z1, 48), skin: std({ map: glideSkin(), roughness: 0.62, metalness: 0.2 }), fixed: f.done(), parts: common().parts };
});
export function createHyperBooster(fins = null) {
  const k = boosterKit(), g = new THREE.Group(); mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g);
  for (let i = 0; i < 4; i++) { const t = new THREE.Group(), fold = new THREE.Group(); t.rotation.z = Math.PI / 4 + i * HALF; fold.position.set(0, R * 0.99, 1.98); t.add(fold); g.add(t); mesh(k.fin, k.parts, fold); fins?.push(fold); }
  return g;
}

// The glow: the skin itself, hottest at the tip and along the edges, the thin layer of air before it, and the wake that glows on behind it. One shell a
// little wider than the body, on which both are drawn
const glowing = () => kit('hyper-glow', () => {
  const line = [[Z0 - 0.10, 0.001], [Z0 - 0.07, 0.05], [Z0 + 0.06, 0.085], ...GLIDE.slice(4).map(([z, r]) => [z, r + 0.035 + 0.02 * (z - Z0)]), [0.5, 0.42], [3, 0.36], [7, 0.30], [12, 0.2]];
  return { geo: turned(line, 40), mat: glows(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uHeat: { value: 0 } },
    vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 w = modelViewMatrix * vec4(position, 1.0); vV = w.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vP, vN, vV; uniform float uTime, uHeat; uniform sampler2D uNoise;
      void main() {
        float s = vP.z + 5.2, face = abs(dot(normalize(vN), normalize(vV))), a = atan(vP.y, vP.x), on = step(s, 4.3), n = texture2D(uNoise, vec2(a * 0.32, s * 0.05 - uTime * 3.2)).r, m = texture2D(uNoise, vec2(a * 0.95 + 0.4, s * 0.13 - uTime * 6.1)).r;
        float hot = uHeat * (1.35 * exp(-s * 2.4) + 0.62 * exp(-s * 0.55)) * on; vec3 skin = mix(vec3(0.75, 0.09, 0.01), mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.62), smoothstep(0.75, 1.5, hot)), smoothstep(0.12, 0.8, hot)) * hot * (0.55 + 0.45 * face); // like iron in a forge
        float rim = pow(1.0 - face, 2.2) * (0.35 + 1.1 * n * m * 2.2) * exp(-s * 0.20); vec3 air = mix(vec3(1.0, 0.46, 0.26), vec3(0.85, 0.38, 0.62), smoothstep(0.5, 5.0, s)) * rim * uHeat * 1.1 * on;
        float back = (1.0 - on) * smoothstep(17.2, 4.3, s) * smoothstep(0.38, 0.85, n * 0.7 + m * 0.6) * pow(face, 0.7); vec3 trail = mix(vec3(0.70, 0.22, 0.34), vec3(1.0, 0.50, 0.20), smoothstep(12.0, 4.3, s)) * back * uHeat * 0.75;
        gl_FragColor = vec4(skin + air + trail, 0.0);
      }`,
  })) };
});

// stage: 0 rising under water, 1 clear of the sea, 2 booster burning, 3 on its own, 4 in the sea at its target. v: metres a second
export function createHyper() {
  const k = glideKit(), g = new THREE.Group(), fins = []; mesh(k.body, k.skin, g); mesh(k.fixed, k.parts, g);
  const booster = createHyperBooster(fins); booster.position.z = 1.72; g.add(booster);
  const jet = createJet('hyper', { wide: 0.44, long: 17, sheath: 1.25, rough: 0.9, shocks: 1.3, bright: 1.15, mouth: 0.42 }), shine = glare(g, 5.4, 9, 0.009), G = glowing(), hot = new THREE.Mesh(G.geo, G.mat.clone()), spark = glare(g, Z0 + 0.1, 1.7, 0.012); jet.position.z = 4.58; hot.renderOrder = 6.21; hot.frustumCulled = false; g.add(jet, hot);
  hot.material.glows = true; hot.material.uniforms.uTime = shared.uTime; hot.material.uniforms.uNoise = shared.uNoise; g.rotation.order = 'YXZ'; g.scale.setScalar(SIZE); let out = 0; g.userData.dispose = () => hot.material.dispose();
  g.userData.animate = (dt, stage, camera, v = 0) => {
    out = Math.min(1, out + (stage >= 1 && stage !== 4 ? dt * 5 : 0)); for (const f of fins) { f.rotation.x = (1 - out) * 1.5; f.visible = out > 0; }
    booster.visible = stage < 3; jet.visible = shine.visible = stage === 2; const heat = stage === 4 ? 0 : ramp(430, 1250, v); hot.material.uniforms.uHeat.value = heat; hot.visible = heat > 0.01; spark.visible = heat > 0.15;
    if (jet.visible) { const q = 0.94 + Math.random() * 0.12; jet.scale.set(q, q, (0.9 + Math.random() * 0.2) * (0.8 + 0.35 * ramp(0, 500, v))); shine.userData.flicker(camera, SIZE); } if (spark.visible) spark.userData.flicker(camera, SIZE, 0.5 + 0.7 * heat);
  };
  return g;
}

// ---- cloud in the air ------------------------------------------------------
// A box of cloud worked out ray by ray. uRing 0: the cone on the missile, which points at -z, wide open towards the back and cut off sharply there. 1: the ring that is left
let noise = null;
function lumps() { // a block of soft noise that repeats
  const n = 32, d = new Uint8Array(n ** 3), s = (t) => t * t * (3 - 2 * t); let seed = 19; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, f = new Float32Array(n ** 3);
  for (const [m, a] of [[4, 0.5], [8, 0.3], [16, 0.2]]) {
    const g = Float32Array.from({ length: m ** 3 }, rnd), G = (x, y, z) => g[((z % m) * m + (y % m)) * m + (x % m)], mix = (e, h, t) => e + (h - e) * t;
    for (let i = 0, z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const [u, v, w] = [x, y, z].map((q) => (q * m) / n), [a0, b0, c0] = [u, v, w].map(Math.floor), [p, q, r] = [s(u - a0), s(v - b0), s(w - c0)], row = (b, c) => mix(G(a0, b, c), G(a0 + 1, b, c), p); f[i] += a * mix(mix(row(b0, c0), row(b0 + 1, c0), q), mix(row(b0, c0 + 1), row(b0 + 1, c0 + 1), q), r); }
  }
  for (let i = 0; i < d.length; i++) d[i] = 255 * f[i];
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const cloudMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uNoise: { value: (noise ??= lumps()) }, uTime: shared.uTime, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uK: { value: 0 }, uRing: { value: 0 }, uWide: { value: 8 }, uBody: { value: new THREE.Vector3() }, uTip: { value: 0 }, uSeed: { value: Math.random() * 9 } },
  vertexShader: 'varying vec3 vP, vC; void main() { vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `precision highp sampler3D; varying vec3 vP, vC; uniform sampler3D uNoise; uniform vec3 uSun, uLit, uShade; uniform highp mat4 modelMatrix, projectionMatrix; uniform vec3 uBody; uniform float uTime, uK, uRing, uWide, uSeed, uTip;
    float N(vec3 q) { return textureLod(uNoise, q, 0.0).r; }
    float thick(vec3 p) { // everything in shares of the half width
      float r = length(p.xy), d = 0.0; vec3 q = p * uWide;
      if (uRing < 1.0) {
        float k = clamp((p.z + 0.56) / 1.14, 0.0, 1.0), edge = 0.06 + 0.86 * pow(k, 0.86); vec2 way = p.xy / max(r, 0.05);
        float streak = N(vec3(way * 0.55, q.z * 0.018 - uTime * 2.6) + uSeed) - 0.5, rag = N(vec3(way * 1.9, q.z * 0.05 - uTime * 5.0)) - 0.5, fine = N(vec3(q.xy * 0.22, q.z * 0.10 - uTime * 9.0)) - 0.5; // drawn out along the flow
        float in_ = (edge - r + 0.10 * streak * k + 0.05 * fine) / 0.24, back = 0.52 + 0.16 * streak + 0.09 * rag; // how far inside the skin of the cone, and where it ends
        float skin = smoothstep(-0.02, 0.22, in_) * (0.05 + 0.95 * exp(-max(in_ - 0.2, 0.0) * 2.7)), cut = smoothstep(back + 0.05, back - 0.05, p.z) * smoothstep(0.02, 0.30, k);
        d = skin * cut * (0.04 + 0.62 * k * k) * smoothstep(0.02, 0.75, 0.42 + 1.25 * streak + 0.85 * rag + 0.5 * fine + 0.12 * uK);
      }
      if (uRing > 0.0) {
        float slow = N(q * 0.030 + uSeed) - 0.5, lump = N(q * 0.085 - vec3(0.0, uTime * 0.10, 0.0)) - 0.5, fine = N(q * 0.24 + uSeed) - 0.5, a = (r - 0.82 + slow * 0.12) / 0.085, b = (p.z - 0.42 + slow * 0.12 - 0.07 * lump) / 0.095;
        d = mix(d, smoothstep(1.0, 0.0, a * a + b * b + 0.35 + lump * 3.4 + fine * 2.2) * smoothstep(1.0, 0.95, r) * 0.42, uRing);
      }
      return d;
    }
    void main() {
      vec3 d = normalize(vP - vC), a = (vec3(-1.0) - vC) / d, b = (vec3(1.0) - vC) / d, l = min(a, b), h = max(a, b); float t0 = max(max(l.x, l.y), max(l.z, 0.0)), t1 = min(h.x, min(h.y, h.z)); if (t1 <= t0) discard;
      vec4 e = projectionMatrix * viewMatrix * modelMatrix * vec4(vC + d * t0, 1.0); gl_FragDepth = t0 > 0.0 ? clamp(e.z / e.w * 0.5 + 0.5, 0.0, 1.0) : 0.0; // tested where the box begins, so that the missile inside does not cut a hole into the cloud before it
      if (uRing < 1.0) { // it ends at the missile: a round body, and a pointed nose before it
        float A = dot(d.xy, d.xy), B = dot(vC.xy, d.xy), D = B * B - A * (dot(vC.xy, vC.xy) - uBody.x * uBody.x); if (D > 0.0) { float hit = (-B - sqrt(D)) / A, z = vC.z + d.z * hit; if (hit > 0.0 && z > uBody.y && z < uBody.z) t1 = min(t1, hit); }
        float s = uBody.x / (uBody.y - uTip), Z = vC.z - uTip, a2 = A - s * s * d.z * d.z, b2 = B - s * s * Z * d.z, D2 = b2 * b2 - a2 * (dot(vC.xy, vC.xy) - s * s * Z * Z); if (D2 > 0.0) { float hit = (-b2 - sqrt(D2)) / a2, z = vC.z + d.z * hit; if (hit > 0.0 && z > uTip && z <= uBody.y) t1 = min(t1, hit); } if (t1 <= t0) discard; }
      float st = (t1 - t0) / 30.0, t = t0 + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), clear = 1.0; vec3 c = vec3(0.0);
      for (int i = 0; i < 30; i++, t += st) { vec3 p = vC + d * t; float k = thick(p); if (k < 0.004) continue; float sh = exp(-(thick(p + uSun * 0.10) + thick(p + uSun * 0.26)) * 1.1), o = 1.0 - exp(-k * st * uK * 6.8); c += clear * o * mix(uShade, uLit, sh); clear *= 1.0 - o; if (clear < 0.03) break; }
      if (clear > 0.996) discard; gl_FragColor = vec4(c, 1.0 - clear);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// Where the missile is inside its cloud. gone: how far ahead of it the missile has got
const dress = (u, wide, gone) => { u.uTip.value = (Z0 * SIZE + 0.6 - gone) / wide; u.uBody.value.set((0.46 * SIZE) / wide, (Z1 * SIZE + 0.6 - gone) / wide, (4.2 * SIZE + 0.6 - gone) / wide); };
const LIT = new THREE.Color(0.66, 0.69, 0.74), SHADE = new THREE.Color(0.32, 0.38, 0.47), CLOUDS = 6;
// The clouds, a few for the whole game, and the shocks on their way to the sea. `stage` is the 3D view
export function createShocks(scene) {
  const box = new THREE.BoxGeometry(2, 2, 2), sun = new THREE.Vector3(), M = new THREE.Matrix4(); let waves = [];
  const pool = Array.from({ length: CLOUDS }, () => { const o = new THREE.Mesh(box, cloudMaterial()); o.renderOrder = 6.15; o.frustumCulled = false; o.visible = false; o.rotation.order = 'YXZ'; scene.add(o); return { o, u: o.material.uniforms, id: null, t: -1 }; });
  const free = () => { const c = pool.find((q) => q.id === null && q.t < 0) ?? pool.reduce((a, b) => (b.t > a.t ? b : a)); c.id = null; c.t = -1; c.grow = 52; c.k = 1; return c; };
  return {
    // The cone on a missile going at v
    ride(m, d) {
      const k = ramp(268, 325, m.v) * (1 - ramp(395, 450, m.v)); let c = pool.find((q) => q.id === m.i && q.t < 0);
      if (m.f !== 2 && m.f !== 3) return; if (!c) { if (k <= 0.01 || m.v > 390) return; c = free(); c.id = m.i; }
      if (m.v > 385) { c.t = 0; c.id = null; c.d = d; c.from = [m.x, m.y, m.z]; c.speed = 210; c.wide0 = c.u.uWide.value; c.own = m.v; return; } // the shock goes its own way from here
      const wide = 5.2 + 5.6 * ramp(275, 350, m.v); c.u.uK.value = k * 1.15; c.u.uRing.value = 0; c.u.uWide.value = wide; dress(c.u, wide, 0); c.o.scale.setScalar(wide); c.o.rotation.set(m.p, -m.h, 0); c.o.position.set(m.x - d[0] * 0.6, m.y - d[1] * 0.6, m.z - d[2] * 0.6); c.o.visible = true; c.seen = true;
    },
    // The ring that something else leaves behind as it goes through the speed of sound, from there on along d. h, p: its heading and pitch, own: its speed
    leave(from, d, h, p, wide, own) { const c = free(); Object.assign(c, { t: 0.16, from, d, speed: own * 0.55, wide0: wide, own, grow: 15, k: 0.17 }); c.u.uWide.value = wide; c.o.rotation.set(p, -h, 0); c.o.visible = true; },
    // It has gone through the speed of sound here: the shock reaches the sea a moment later. h: how high it was. strong: 1 for the climb
    strike(x, y, z, strong = 1) { waves.push({ x, z, h: Math.max(4, y), t: 0, was: 0, k: strong }); if (waves.length > 8) waves.shift(); },
    // The shockwave of a nuclear blast on the surface, out to where it stops doing harm (ICBM.shock)
    front(x, z) { waves.push({ x, z, h: 1, t: 0, was: 0, k: 1, far: ICBM.shock.reach, speed: ICBM.shock.speed }); if (waves.length > 8) waves.shift(); },
    clear() { waves = []; for (const c of pool) { c.id = null; c.t = -1; c.o.visible = false; } },
    update(stage, dt) {
      const air = shared.uAir.value, fx = stage.effects, cam = stage.camera.position; sun.copy(stage.sun.position).normalize();
      for (const c of pool) {
        if (c.id !== null && !c.seen) { c.id = null; c.o.visible = false; } c.seen = false;
        if (c.t >= 0) { // the ring that is left: it spreads, slower and slower, and thins out
          c.t += dt; const t = c.t, wide = c.wide0 + c.grow * (1 - Math.exp(-t * 2.1)), on = c.speed * (1 - Math.exp(-t * 3)) / 3; if (t > 2.3) { c.t = -1; c.o.visible = false; continue; }
          dress(c.u, wide, c.own * t - on); c.u.uRing.value = clamp(t / 0.16, 0.001, 1); c.u.uWide.value = wide; c.u.uK.value = 1.15 * c.k * (1 - ramp(0.25, 2.3, t)) * (0.2 + 0.8 * Math.exp(-t * 1.3)); c.o.scale.setScalar(wide); c.o.position.set(c.from[0] + c.d[0] * on, c.from[1] + c.d[1] * on, c.from[2] + c.d[2] * on);
        }
        if (!c.o.visible) continue; c.o.visible = c.id !== null || c.t >= 0; c.u.uLit.value.setRGB(LIT.r * air.x, LIT.g * air.y, LIT.b * air.z); c.u.uShade.value.setRGB(SHADE.r * air.x, SHADE.g * air.y, SHADE.b * air.z); c.o.updateMatrixWorld(); c.u.uSun.value.copy(sun).transformDirection(M.copy(c.o.matrixWorld).invert());
      }
      let lit = 0; waves = waves.filter((w) => { // where the front meets the sea it whips it white: a ring that runs outwards, faster than anything on the water
        w.t += dt; const now = Math.sqrt(Math.max(0, ((w.speed ?? SOUND) * (w.t + (w.far ? ICBM.shock.from / w.speed : 0))) ** 2 - w.h * w.h)), was = w.was; w.was = now; if (now <= 0) return true; const reach = 170 + 1.1 * w.h; if (now > (w.far ?? reach * 1.6)) return false;
        const k = w.far ? (1 - now / w.far) ** 0.5 : w.k * Math.exp(-now / reach) * Math.min(1, 200 / Math.hypot(w.h, 60)), far = Math.hypot(cam.x - w.x, cam.z - w.z); if (far > 2600 || cam.y < -4) return true;
        const e = shared.uBooms.value[lit]; if (lit < 4) { e.set(w.x, w.z, now, Math.min(1, k * 1.6)); lit++; }
        if (far - now < 400) for (let n = Math.min(260, (now - was) * 16 * (0.3 + k)); Math.random() < (w.far ? n * 0.3 : n); n--) { const a = Math.random() * 6.2832, r = rand(was, now), x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r, o = rand(10, 40) * k; if (stage.terrain.heightAt(x, z) > 0) continue; fx.emit('spray', x, waveHeight(x, z, stage.time) + 0.3, z, Math.cos(a) * o, rand(2, 11) * (0.4 + k), Math.sin(a) * o, rand(0.12, 0.45), rand(0.35, 0.8), 1.2, 0.6); } // drops torn off the crests
        if (w.far) for (let n = Math.min(26, (now - was) * 3.2) * (1 - now / w.far); Math.random() < n; n--) { const a = Math.random() * 6.2832, r = rand(was, now), x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r, v = rand(60, 150); if (stage.terrain.heightAt(x, z) < 0) fx.emit('mist', x, rand(2, 9), z, Math.cos(a) * v, rand(1, 9), Math.sin(a) * v, rand(9, 20), rand(0.9, 2), 1.5, 0.2); } // and drives a low mist before it
        return true;
      });
      for (; lit < 4; lit++) shared.uBooms.value[lit].w = 0;
    },
  };
}

// ---- in flight ---------------------------------------------------------------
export function flyHyper(stage, m, dt, seen) {
  const fx = stage.effects, d = heading(m), [dx, dy, dz] = d, o = stage.place('m' + m.i, createHyper, m, seen), u = o.userData, v = m.v ?? 0, air = stage.shocks, cam = stage.camera.position;
  if (u.stage === undefined) { u.stage = m.f; u.last = { x: m.x, y: m.y, z: m.z }; u.v = v; if (m.f === 0) fx.eject(m.x, m.y, m.z); }
  if (m.f !== u.stage) {
    if (m.f === 2 && u.stage < 2) { lights(stage, m.x - dx * 7, m.y - dy * 7, m.z - dz * 7, d, 1.6); stage.onIgnite?.(m); }
    if (m.f === 3 && u.stage === 2) { // the booster is spent and drops behind
      stage.debris.push({ o: stage.scene.add(createHyperBooster()).children.at(-1), x: m.x - dx * 4, y: m.y - dy * 4, z: m.z - dz * 4, vx: dx * v * 0.55, vy: dy * v * 0.55, vz: dz * v * 0.55, h: m.h, p: m.p, t: 0, smokes: true, size: SIZE }); fx.flash(m.x - dx * 4, m.y - dy * 4, m.z - dz * 4, 2600, 0.2, 0xffd9b0);
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, q = rand(10, 34); fx.emit('mist', m.x - dx * 3, m.y - dy * 3, m.z - dz * 3, dx * v * 0.6 + Math.cos(a) * q, dy * v * 0.6 + j(24), dz * v * 0.6 + Math.sin(a) * q, rand(0.8, 2), rand(0.6, 1.5), 2.2, 0.4); }
    }
    if (m.f === 4) { stage.plumes.stop(o); air.strike(m.x, 6, m.z, 1.6); slam(stage, m, d); } u.stage = m.f;
  }
  u.size ??= m.f === 0 ? Math.min(0.8, SIZE) : SIZE; if (m.f > 0 || u.size > 0.8 || m.y > u.last.y) u.size = Math.min(SIZE, u.size + dt * 0.4); o.scale.setScalar(u.size); // it fits its hatch, and grows a little over life size on the way up
  u.animate(dt, m.f, stage.camera, v);
  if (m.f === 2 || m.f === 3) {
    air.ride(m, d); const back = ((m.f === 2 ? 14 : 7) * SIZE) / 1.25;
    if (m.y - dy * back > 0) stage.plumes.lay(o, m.x - dx * back, m.y - dy * back, m.z - dz * back, dx, dy, dz, m.f === 2 ? 'hyper' : 'scorch', m.f === 2 ? 1 : 0.35 + 0.65 * ramp(500, 1200, v));
    if (u.v < SOUND && v >= SOUND) { air.strike(m.x, m.y, m.z); if (cam.distanceTo(o.position) < 1500) bang(stage, u, m); }
    // Whoever it flies past or comes down on hears it once it has gone by
    const far = cam.distanceTo(o.position); if (v > SOUND && !u.banged && u.far !== undefined && far > u.far && u.far < 1500) bang(stage, u, m); u.far = far;
  }
  u.v = v;
  if (m.f === 2 && m.y < 110 && m.y > 0) for (let n = dt * 70 * (1 - m.y / 110); Math.random() < n; n--) billows(fx, m.x, m.y, m.z, d, 1, 1.15);
  if (m.f === 1) streams(stage, m, d, dt, 9);
  if (m.f === 0 || m.f === 4) {
    const q = { ...u.last }, len = wake(stage, u, m, d, m.f === 0 ? 0.16 : 0.1, 6, (f, x, y, z) => { if (y < -0.4) f.emit('bubble', x + j(4), y + j(4), z + j(4), j(5), 2, j(5), 0.7 + Math.random() * 1.3, 2.5, 0.6, 0.7); });
    if (m.f === 4) for (let i = len * 6; Math.random() < i; i--) { const k = Math.random(), big = Math.random() < 0.3; fx.emit(big ? 'cloud' : 'bubble', q.x + (m.x - q.x) * k + j(3), Math.min(-0.5, q.y + (m.y - q.y) * k + j(3)), q.z + (m.z - q.z) * k + j(3), dx * 14 + j(9), dy * 14 + j(6), dz * 14 + j(9), big ? 3.4 : 0.6 + Math.random() * 1.8, 3, 1.2, big ? 0.3 : 0.75); } // the tunnel of air and steam it tears into the sea
  }
  Object.assign(u.last, { x: m.x, y: m.y, z: m.z });
  if (m.f === 2 && !stage.rocketOn) { stage.rocket.position.set(m.x - dx * 16, m.y - dy * 16, m.z - dz * 16); stage.rocketOn = 0.42; }
}
function bang(stage, u, m) { u.banged = true; stage.onBang?.(m, stage.camera.position.distanceTo(m)); }
// It goes into the sea at several times the speed of sound: a sheet of white water thrown out flat, and a tall thin jet
function slam(stage, m, d) {
  const fx = stage.effects, { x, z } = m; fx.flash(x, 6, z, 26000, 0.22, 0xfff0dc); fx.foamPatch(x, z, 20, 70);
  for (let i = 0; i < 260; i++) { const a = Math.random() * 6.283, v = rand(20, 85), up = Math.random() ** 2; fx.emit('spray', x + Math.cos(a) * 2, 0.5, z + Math.sin(a) * 2, Math.cos(a) * v * (1 - up * 0.75) + d[0] * 14, 8 + up * 95, Math.sin(a) * v * (1 - up * 0.75) + d[2] * 14, rand(0.6, 2), rand(1, 2.6), 1.1, 0.5); }
  for (let i = 0; i < 80; i++) { const a = Math.random() * 6.283, v = rand(0, 9), up = rand(30, 78); fx.emit('spray', x, 0.5, z, Math.cos(a) * v - d[0] * up * 0.12, up, Math.sin(a) * v - d[2] * up * 0.12, rand(2, 4.4), rand(2, 4.2), 1.2, 0.5); } // the jet
  for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, v = rand(12, 46); fx.emit('mist', x + Math.cos(a) * 3, 1.5, z + Math.sin(a) * 3, Math.cos(a) * v, rand(2, 26), Math.sin(a) * v, rand(3, 7), rand(1.8, 4), 1.7, 0.4); }
}
// Riding along: beside it and a little behind, far enough off to see the cone and the ring, then over its shoulder on the way down. off: from the missile to the camera
export function hyperView(m, off, dt) {
  const s = Math.sin(m.h), c = Math.cos(m.h), cp = Math.cos(m.p), sp = Math.sin(m.p), down = ramp(0.05, -0.5, m.p), near = m.f === 3 ? 0.62 : 1, back = (24 + 4 * down) * near, side = (25 - 10 * down) * near, up = (5 + 5 * down) * near, X = -s * cp * back + c * side - s * -sp * up, Y = -sp * back + cp * up, Z = c * cp * back + s * side + c * -sp * up, k = 1 - Math.exp(-dt * 3.2);
  off.x += (X - off.x) * k; off.y += (Y - off.y) * k; off.z += (Z - off.z) * k;
}
