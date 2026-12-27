// Decoy flares: burning magnesium shot out of an aircraft in quick pairs. Each is a point too bright to look at with a warm haze round
// it, which falls in an arc, spits sparks, leaves a thick rope of white smoke that hangs in the air, and glitters on the sea below.
import * as THREE from 'three';
import { shared } from './water.js';
import { glows } from './glow.js';

const MAX = 48, rand = (a, b) => a + Math.random() * (b - a), soft = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
// How they leave each aircraft. `at` are the launchers, to the right, up and back from its middle; out, down and back are speeds in m/s
const KINDS = {
  heli: { count: 14, every: 0.16, at: [1.3, -0.4, 6.5], out: [15, 21], down: [2, 7], back: [3, 9], keep: 0.9, size: 1, burn: [3.4, 4.4] },
  jet: { count: 6, every: 0.07, at: [0.9, -0.6, 5], out: [9, 17], down: [8, 18], back: [2, 8], keep: 0.72, size: 1, burn: [2.6, 3.4] },
  plane: { count: 24, every: 0.12, at: [1.75, -0.45, 13.25], out: [16, 34], down: [9, 17], back: [2, 8], keep: 0.75, size: 1.35, burn: [4, 5.2] },
};

export function createFlares(scene, effects) {
  const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), info = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4); // brightness, size, seed, warmth
  const geo2 = new THREE.BufferGeometry(), at2 = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), info2 = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3); // glitter: brightness, height on the screen in metres, seed
  geo.setAttribute('position', at); geo.setAttribute('aInfo', info); geo2.setAttribute('position', at2); geo2.setAttribute('aInfo', info2); for (const a of [at, info, at2, info2]) a.setUsage(THREE.DynamicDrawUsage);
  const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: shared };
  const glare = new THREE.Points(geo, new THREE.ShaderMaterial({ ...common,
    vertexShader: /* glsl */ `
      attribute vec4 aInfo; uniform float uScale, uUnder, uFogDensity; varying vec4 vI; varying float vHaze;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0); float d = -mv.z; vI = aInfo; vHaze = 1.0 - exp(-pow(d * uFogDensity * 0.7, 2.0)); vI.x *= (1.0 - 0.75 * uUnder) * (1.0 - 0.6 * vHaze);
        mv.xyz *= 1.0 - min(0.5, 2.5 / max(d, 1.0)); // a little nearer, so that its own smoke does not hide it
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aInfo.y * 17.0 * uScale / max(d, 1.0), 22.0, 380.0) * (0.55 + 0.45 * min(1.0, aInfo.x));
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vI; varying float vHaze;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0; float d = length(q); if (d > 1.0) discard;
        float edge = 1.0 - smoothstep(0.55, 1.0, d), core = exp(-pow(abs(d), 2.0) * 520.0) * 2.6 + exp(-pow(abs(d), 2.0) * 120.0) * 0.9, haze = exp(-d * 9.0) * 0.50 + exp(-d * 3.6) * 0.055; // white-hot heart, bright skin, haze
        float rays = 0.0; for (int i = 0; i < 3; i++) { float a = vI.z * 6.28 + float(i) * 1.047; vec2 r = vec2(cos(a), sin(a)); rays += exp(-abs(dot(q, r)) * 95.0) * exp(-abs(dot(q, vec2(-r.y, r.x))) * 7.0); } // what the lens makes of it
        vec3 c = vec3(1.0, 0.97, 0.90) * core + mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.36, 0.10), vI.w) * (haze + rays * 0.24);
        gl_FragColor = vec4(c * vI.x * edge, 1.0);
      }` }));
  const glitter = new THREE.Points(geo2, new THREE.ShaderMaterial({ ...common,
    vertexShader: /* glsl */ `attribute vec3 aInfo; uniform float uScale; varying vec3 vI; void main() { vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vI = aInfo; gl_PointSize = min(aInfo.y * uScale / max(-mv.z, 1.0), 460.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vI; uniform float uTime; uniform sampler2D uNoise;
      void main() { // a broken path of light on the waves, towards whoever is looking
        vec2 q = (gl_PointCoord - 0.5) * 2.0; float n = texture2D(uNoise, vec2(gl_PointCoord.x * 0.30 + vI.z * 7.0, gl_PointCoord.y * 1.9 - uTime * 0.10)).r, n2 = texture2D(uNoise, vec2(gl_PointCoord.x * 0.8 - uTime * 0.05, gl_PointCoord.y * 4.6 + vI.z * 3.0)).r;
        float w = 0.10 + 0.10 * (q.y + 1.0) * 0.5 + (n - 0.5) * 0.22, a = exp(-pow(q.x / max(w, 0.04), 2.0)) * exp(-q.y * q.y * 3.2) * smoothstep(0.44, 0.66, n * 0.55 + n2 * 0.45) * (1.0 - smoothstep(0.7, 1.0, length(q)));
        gl_FragColor = vec4(vec3(1.0, 0.80, 0.52) * a * vI.x, 1.0);
      }` }));
  for (const o of [glare, glitter]) { glows(o.material); o.frustumCulled = false; scene.add(o); } glare.renderOrder = 6.5; glitter.renderOrder = 3; geo.setDrawRange(0, 0); geo2.setDrawRange(0, 0);

  let list = [];
  const wrap = (b, t) => 0.80 + 0.13 * Math.sin(t * 47 + b.seed * 90) + 0.07 * Math.sin(t * 121 + b.seed * 50); // it sputters
  function smoke(b, x, y, z, k) {
    const s = b.size; for (const [kind, size, alpha] of [['mist', 1.5, 0.75], ['smoke', 1.1, 0.34]]) effects.emit(kind, x + rand(-0.25, 0.25), y + rand(-0.25, 0.25), z + rand(-0.25, 0.25), b.vx * 0.10 + rand(-0.5, 0.5), b.vy * 0.06 + rand(-0.3, 0.4), b.vz * 0.10 + rand(-0.5, 0.5), size * rand(0.8, 1.25) * s, rand(5.5, 10), rand(3, 5), alpha * k);
    if (Math.random() < 0.5) effects.emit('fire', x, y, z, b.vx * 0.5, b.vy * 0.5, b.vz * 0.5, 0.75 * s, 0.16, 1.4, 0.8 * k); // the smoke nearest to it glows
  }
  return {
    // The order: one after another, from launchers on both sides. x, y, z, h is where the aircraft is now; `follow` gives its place later on
    start(e, follow) {
      const K = KINDS[e.k] ?? KINDS.heli;
      for (let i = 0; i < K.count; i++) list.push({ K, side: i % 2 ? 1 : -1, wait: Math.floor(i / 2) * K.every * 2 + (i % 2) * 0.03, n: i, e, follow, t: -1, seed: Math.random(), size: K.size * rand(0.9, 1.1), burn: rand(...K.burn) });
      list = list.slice(-MAX);
    },
    clear() { list = []; geo.setDrawRange(0, 0); geo2.setDrawRange(0, 0); },
    update(dt, camera, under, sea) {
      let n = 0, m = 0; const c = camera.position;
      list = list.filter((b) => {
        if (b.t < 0) { // still in its launcher
          if ((b.wait -= dt) > 0) return true; const K = b.K, a = b.follow?.() ?? b.e, s = Math.sin(a.h), q = Math.cos(a.h), [r, u, k] = K.at, v = a.v ?? 0, out = rand(...K.out) * b.side, back = rand(...K.back) - v * K.keep;
          b.t = 0; b.x = a.x + q * r * b.side - s * k; b.y = a.y + u; b.z = a.z + s * r * b.side + q * k; b.vx = q * out - s * back; b.vz = s * out + q * back; b.vy = -rand(...K.down) + (K === KINDS.heli ? 6 : 0); b.px = b.x; b.py = b.y; b.pz = b.z;
          effects.flash(b.x, b.y, b.z, 9000, 0.35, 0xffe2b4); for (let i = 0; i < 5; i++) effects.emit('smoke', b.x, b.y, b.z, b.vx * rand(0.1, 0.5) + rand(-2, 2), rand(-2, 1), b.vz * rand(0.1, 0.5) + rand(-2, 2), rand(0.7, 1.4), rand(1.2, 2.4), 2.6, 0.5); // the charge that throws it out
        }
        b.t += dt; const drag = Math.exp(-dt * 0.75); b.vx *= drag; b.vz *= drag; b.vy = b.vy * Math.exp(-dt * 0.35) - 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        const left = b.burn - b.t, k = soft(0, 0.10, b.t) * soft(0, 0.9, left), top = sea ? sea(b.x, b.z) : 0;
        if (left <= 0) return false;
        if (b.y < top) { for (let i = 0; i < 16; i++) effects.emit('mist', b.x, top + 0.4, b.z, rand(-3, 3), rand(1, 7), rand(-3, 3), rand(0.7, 1.6), rand(0.8, 2), 2, 0.4); return false; } // it goes out with a hiss of steam
        const d = Math.hypot(b.x - b.px, b.y - b.py, b.z - b.pz), step = 0.8 * b.size; if (d > step) { const parts = Math.min(8, Math.floor(d / step)); for (let i = 1; i <= parts; i++) smoke(b, b.px + ((b.x - b.px) * i) / parts, b.py + ((b.y - b.py) * i) / parts, b.pz + ((b.z - b.pz) * i) / parts, 0.35 + 0.65 * k); b.px = b.x; b.py = b.y; b.pz = b.z; }
        if (Math.random() < dt * 26 * k) effects.emit('tracer', b.x, b.y, b.z, b.vx * 0.8 + rand(-5, 5), b.vy * 0.8 + rand(-5, 4), b.vz * 0.8 + rand(-5, 5), rand(0.16, 0.34), rand(0.25, 0.7), 0, 1); // burning crumbs
        const bright = k * wrap(b, b.t) * 1.15; if (n >= MAX) return true;
        at.setXYZ(n, b.x, b.y, b.z); info.setXYZW(n, bright, b.size, b.seed, soft(0.9, 0.2, left)); n++;
        if (!under && b.y < 420 && c.y > 1) { // where its mirror image would be seen in the sea
          const q = c.y / (c.y + b.y), X = c.x + (b.x - c.x) * q, Z = c.z + (b.z - c.z) * q, far = Math.hypot(X - c.x, Z - c.z); at2.setXYZ(m, X, (sea ? Math.max(0, sea(X, Z)) : 0) + 0.8, Z); info2.setXYZ(m, bright * 0.8 * Math.exp(-b.y / 210) * Math.exp(-far / 1800), 8 + b.y * 0.55, b.seed); m++;
        }
        return true;
      });
      geo.setDrawRange(0, n); geo2.setDrawRange(0, m); if (n) for (const a of [at, info]) a.needsUpdate = true; if (m) for (const a of [at2, info2]) a.needsUpdate = true;
    },
  };
}
