// What a missile leaves behind it in the air, and the fire it flies on.
//
// Its smoke is one long ribbon for each missile, that always faces the camera and is shaded as if it were round. Every piece of it knows when it
// was laid, so the graphics card can let it swell, tear and drift off by itself, and joins the next one without a seam however far away it is.
//   plumes.lay(owner, x, y, z, dx, dy, dz, kind, strength)   every frame, with the place of the nozzle and the way it flies
//   plumes.stop(owner)                                       the next piece starts a new trail
// Its fire is worked out ray by ray inside a box behind the nozzle (jet), so it looks right from the side and from right behind.
import * as THREE from 'three';
import { shared, SEEN } from './water.js';
import { glows } from './glow.js';

const MAX = 3072, SIZE = 24;
// from: metres across at the nozzle, half; wide: how far it swells; life: seconds; thick: how dense; dark: 0 white to 1 sooty, and 2 more for smoke that doesn't glow where it comes out; step: metres to a piece at least
export const SMOKE = {
  booster: { from: 0.85, wide: 4, life: 17, thick: 0.95, dark: 0.1, step: 5 }, // solid fuel, dense and white
  hyper: { from: 0.95, wide: 4.2, life: 21, thick: 0.97, dark: 0.06, step: 15, old: 0.035 }, scorch: { from: 0.22, wide: 0.95, life: 7, thick: 0.42, dark: 0, step: 22, old: 0.05 }, // the hypersonic's booster, and the thin line behind it after that. old: so fast that its smoke has cooled before the eye gets to it
  second: { from: 0.45, wide: 1.5, life: 9, thick: 0.6, dark: 0.05, step: 6 },
  turbine: { from: 0.3, wide: 0.7, life: 2.4, thick: 0.1, dark: 0.3, step: 9 }, // a jet engine leaves only a little haze
  dart: { from: 0.32, wide: 1.35, life: 11, thick: 0.85, dark: 0, step: 5 },
  slim: { from: 0.26, wide: 0.95, life: 7, thick: 0.75, dark: 0, step: 4 },
  shield: { from: 0.9, wide: 3.2, life: 15, thick: 0.95, dark: 0.05, step: 6 },
  hellfire: { from: 0.2, wide: 0.75, life: 6, thick: 0.5, dark: 0.12, step: 4 },
  lance: { from: 0.2, wide: 0.85, life: 7, thick: 0.62, dark: 0, step: 6 }, // the jet's missiles
  sting: { from: 0.14, wide: 0.6, life: 5, thick: 0.5, dark: 0, step: 5 },
  skimmer: { from: 0.26, wide: 1.25, life: 9, thick: 0.85, dark: 0.04, step: 5 }, // its anti-ship missile
  stricken: { from: 0.4, wide: 2.4, life: 7, thick: 0.95, dark: 2.8, step: 4 }, // a dead engine
  singed: { from: 0.18, wide: 2.0, life: 4.5, thick: 0.6, dark: 2.7, step: 4 }, ablaze: { from: 0.55, wide: 5.0, life: 8, thick: 0.97, dark: 3, step: 4 }, fuel: { from: 0.03, wide: 0.34, life: 1.8, thick: 0.3, dark: 2, step: 6 }, // a jet that has been hit: a hole that smokes, one that burns, and fuel that runs out
  tip: { from: 0.05, wide: 0.16, life: 1.5, thick: 0.4, dark: 0, step: 7 }, // vapour off the tips of its wings
  burnt: { from: 1.2, wide: 4.5, life: 9, thick: 0.97, dark: 2.95, step: 4 }, // an aircraft going down
  asroc: { from: 0.8, wide: 2.8, life: 14, thick: 0.95, dark: 0.12, step: 5 },
  salvo: { from: 0.2, wide: 0.75, life: 4.5, thick: 0.6, dark: 0.12, step: 3 },
  wreck: { from: 0.4, wide: 1.5, life: 3.6, thick: 0.5, dark: 0.7, step: 2 }, // burning pieces
  shard: { from: 0.12, wide: 0.6, life: 3.2, thick: 0.6, dark: 0.45, step: 3 },
  clod: { from: 0.5, wide: 1.6, life: 3.6, thick: 0.6, dark: 0.75, step: 3 }, // earth and rock
};

export function createPlumes(scene) {
  const geo = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * SIZE), SIZE); data.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]); // x: across, y: from its older end to its newer one
  ['aA', 'aB', 'aAway', 'aBway', 'aLook', 'aMore'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
  const D = data.array; for (let i = 0; i < MAX; i++) D[i * SIZE + 3] = D[i * SIZE + 7] = -1e6; geo.instanceCount = MAX;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aAway, aBway, aLook, aMore; // place and when it was laid, twice | which way it runs there and metres from its start, twice | from, wide, life, thick | strength at both ends, a number of its own, dark
      uniform float uTime, uScale, uUnder; varying vec4 vI, vL; varying vec3 vSide, vTo; varying float vD, vM, vR; ${SEEN}
      void main() {
        bool late = position.y > 0.5; vec4 a = late ? aB : aA, w = late ? aBway : aAway; float age = max(0.0, uTime - a.w), life = aLook.z, t = age / life, seed = aMore.z;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vI = vL = vec4(0.0); vSide = vTo = vec3(0.0); vD = vM = vR = 0.0;
        if (uTime - aB.w > life) return; // gone
        float swell = 1.0 - exp(-age * 1.5), r = aLook.x + aLook.y * (0.62 * swell + 0.085 * age), slack = aLook.y * (1.0 - exp(-age * 0.3));
        vec3 p = a.xyz + vec3(1.5, 0.45, 0.0) * age + slack * vec3(sin(w.w * 0.047 + seed) + 0.6 * sin(w.w * 0.131 + seed * 3.0), 0.7 * sin(w.w * 0.061 + seed * 2.0), cos(w.w * 0.053 + seed * 1.7)); // it drifts, and winds a little as it does
        vec3 to = cameraPosition - p; float d = length(to); to /= d; vec3 side = cross(w.xyz, to); float sine = length(side); side /= max(sine, 1e-3);
        vec4 mv = viewMatrix * vec4(p, 1.0); vD = -mv.z; float thin = max(r, 0.75 * max(vD, 1.0) / uScale); // never thinner than a pixel and a half
        p += side * position.x * thin;
        float on = (late ? aMore.y : aMore.x) * aLook.w * r / thin * smoothstep(0.0, aMore.w > 1.5 ? 0.030 : 0.13, age) * smoothstep(0.0, 5.0 * aLook.x + 1.0, w.w) * smoothstep(1.0, 0.35, t) * (0.45 + 0.55 * smoothstep(0.05, 0.35, sine)) * smoothstep(1.5, 9.0, vD) * smoothstep(0.6, 2.4, vD / r) /* nor when it is wider than the view: then one is inside it */ * smoothstep(-0.3, 1.2, a.y);
        vI = vec4(position.x, w.w, on, t); vL = vec4(aLook.y, seed, aMore.w, aMore.w > 1.5 ? smoothstep(0.08, 0.55, sine) : exp(-age * 9.0)); /* how much it glows still, or for smoke that does not, how much it is seen from the side */ vSide = side; vTo = to; vR = thin; vM = uUnder > 0.5 ? seen(p) : 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vI, vL; varying vec3 vSide, vTo; varying float vD, vM, vR; uniform vec3 uFog, uAir, uSun; uniform float uFogDensity, uScale; uniform sampler2D uNoise;
      void main() {
        float cold = step(1.5, vL.z), sooty = vL.z - 2.0 * cold;
        float x = vI.x, t = vI.w, s = vI.y / max(vL.x, 0.5), n = texture2D(uNoise, vec2(s * 0.034 + vL.y, x * 0.10 + vL.y * 1.7 + t * 0.10)).r, m = texture2D(uNoise, vec2(s * 0.115 - vL.y, x * 0.27 + vL.y - t * 0.16)).r, f = texture2D(uNoise, vec2(s * 0.37, x * 0.8 + vL.y * 5.0)).g;
        float edge = 1.0; if (cold > 0.5) { edge = smoothstep(0.0, 0.14, 1.0 - abs(x)); float h = texture2D(uNoise, vec2(vI.y * 0.013 + vL.y, 0.31 + 0.2 * t)).r, g = texture2D(uNoise, vec2(vI.y * 0.047, vL.y * 3.0)).r; // smoke of a fire boils from the start: measured in metres, not in its own width
          n = texture2D(uNoise, vec2(vI.y * 0.011 + vL.y, x * 0.10 + vL.y)).r; m = texture2D(uNoise, vec2(vI.y * 0.030 - vL.y, x * 0.24 - t * 0.2)).r; f = texture2D(uNoise, vec2(vI.y * 0.085, x * 0.55 + vL.y * 5.0)).g; x = x * 1.3 + ((h - 0.5) * 1.0 + (g - 0.5) * 0.5) * (0.5 + 0.5 * vL.w); edge *= mix(0.85 - 0.25 * vL.w, 1.0, smoothstep(0.38, 0.58, 0.5 * n + 0.5 * m)); }
        // Close by, the pictures above are stretched over so many pixels that nothing is left in them. Finer ones come in then, measured in metres both ways, each once it is big enough to be seen
        float wide = vR * uScale / max(vD, 1.0), close = smoothstep(60.0, 220.0, wide), curl = 0.0, unit = 0.3 + 0.42 * vL.x; // unit: metres to a cloud of this kind of trail
        vec2 cloud = vec2(vI.y, vI.x * vR) / unit, fine = fwidth(cloud); float level = log2(max(max(fine.x, fine.y), 1e-6) * float(textureSize(uNoise, 0).x)); // which size of picture to read is settled out here, so that the card really skips the rest for trails far away
        if (close > 0.0) {
          float px = unit * uScale / max(vD, 1.0);
          vec2 q = cloud + vL.y * 7.0; q += (textureLod(uNoise, q * 0.05 + 0.03 * t, level - 4.3).rg - 0.5) * 1.5;
          float a1 = textureLod(uNoise, q * 0.10 + vec2(0.0, 0.12 * t), level - 3.3).r - 0.5, a2 = textureLod(uNoise, q.yx * 0.27 + a1 * 0.10 - 0.14 * t, level - 1.9).r - 0.5, a3 = textureLod(uNoise, q * 0.71 + a2 * 0.10, level - 0.5).r - 0.5, a4 = textureLod(uNoise, q.yx * 1.9 + a3 * 0.08, level + 0.9).r - 0.5;
          curl = (a1 * 0.4 + a2 * 0.7 + a3 * 0.55 * smoothstep(20.0, 60.0, px) + a4 * 0.38 * smoothstep(60.0, 180.0, px)) * close; x += curl * 0.3; edge *= mix(1.0, smoothstep(0.0, 0.4, 1.0 - abs(vI.x) + curl * 0.35 * abs(vI.x)) * smoothstep(0.0, 0.1, 1.0 - abs(vI.x)), close); // and never a straight rim
        }
        float k = curl * 0.6 + ((n - 0.5) * 0.9 + (m - 0.5) * 0.9 + (f - 0.5) * 0.35) * mix(1.0, 0.45 + 0.55 * vL.w, cold), round_ = 1.0 - x * x, torn = 0.75 + 0.35 * cold + (1.7 - 0.9 * cold) * t; // it is torn more and more as it gets old
        float a = smoothstep(0.0, 0.62, round_ + k * torn - 0.25 * t) * smoothstep(0.0, 0.22, round_) * mix(1.0, round_ * round_, min(1.0, vL.w * 1.6 * (1.0 - cold))) * edge; a *= mix(1.0, smoothstep(-0.95, 0.25, curl * 1.5 + round_ * 0.7 - 0.45), close); if (a * vI.z < 0.003) discard;
        vec3 nrm = vSide * (x + (m - 0.5) * 1.5 + (f - 0.5) * 0.7) + vTo * sqrt(max(round_, 0.0)) + vec3(0.0, (n - 0.5) * 0.9, 0.0) + (vSide + vec3(0.0, 0.8, 0.0)) * curl * 2.4; float lit = smoothstep(-0.75, 0.85, dot(nrm, uSun)), through = pow(max(0.0, -dot(vTo, uSun)), 6.0) * (1.0 - 0.6 * a);
        vec3 c = mix(mix(vec3(0.60, 0.66, 0.73), vec3(1.0, 0.985, 0.955), lit) + 0.10 * through, mix(vec3(0.05, 0.047, 0.045), vec3(0.33, 0.31, 0.29) * (1.0 - 0.5 * cold), lit), sooty);
        c = mix(uFog, c * uAir, exp(-pow(vD * uFogDensity, 2.0))) * vM + vec3(1.0, 0.42, 0.08) * vL.w * 0.6 * (1.0 - cold);
        gl_FragColor = vec4(c, a * vI.z * min(1.0, vM * 1.6));
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5.9; mesh.visible = false; scene.add(mesh); // over the sea, under the loose puffs
  let next = 0, until = -1, seeds = 0; const dirty = new Set();
  function write(i, a, b, K, seed) {
    D.set([a.x, a.y, a.z, a.t, b.x, b.y, b.z, b.t, a.dx, a.dy, a.dz, a.s, b.dx, b.dy, b.dz, b.s, K.from, K.wide, K.life, K.thick, a.k, b.k, seed, K.dark], i * SIZE); dirty.add(i); until = Math.max(until, b.t + K.life);
  }
  return {
    mesh,
    lay(o, x, y, z, dx, dy, dz, kind, k = 1) {
      const K = SMOKE[kind], t = shared.uTime.value - (K.old ?? 0), p = o.plume, at = { x, y, z, dx, dy, dz, t, k, s: 0 };
      if (!p || p.kind !== kind) { o.plume = { kind, seed: (seeds = (seeds + 0.618) % 10), from: at, slot: -1 }; return; }
      const len = Math.hypot(x - p.from.x, y - p.from.y, z - p.from.z); if (len > 400) { o.plume = null; return; } if (len < 0.05) return;
      at.s = p.from.s + len; if (p.slot < 0) { p.slot = next; next = (next + 1) % MAX; p.mark = seeds; }
      write(p.slot, p.from, at, K, p.seed); if (len >= K.step) { p.from = at; p.slot = -1; } // the last piece is stretched until it is long enough
    },
    stop(o) { o.plume = null; },
    update() {
      mesh.visible = shared.uTime.value < until; if (!dirty.size) return;
      if (dirty.size > 200) data.addUpdateRange(0, MAX * SIZE); else for (const i of dirty) data.addUpdateRange(i * SIZE, SIZE);
      dirty.clear(); data.needsUpdate = true;
    },
    clear() { for (let i = 0; i < MAX; i++) D[i * SIZE + 3] = D[i * SIZE + 7] = -1e6; until = -1; mesh.visible = false; dirty.clear(); data.clearUpdateRanges(); data.needsUpdate = true; },
  };
}

// ---- fire ------------------------------------------------------------------
const box = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5);
const vertexShader = /* glsl */ `
  uniform vec3 uSize; varying vec3 vP, vEye; varying float vFar;
  void main() { vP = position * vec3(uSize.xx, uSize.y); vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vec4 mv = modelViewMatrix * vec4(vP, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`;
const fragmentShader = /* glsl */ `
  uniform vec3 uSize, uHot, uCool; uniform vec4 uForm; uniform float uTime, uFogDensity, uMouth; uniform sampler2D uNoise; varying vec3 vP, vEye; varying float vFar; // uSize: half its width, its length, the nozzle. uForm: how much sheath, how rough, shock diamonds, how bright
  void main() {
    vec3 rd = normalize(vP - vEye), inv = 1.0 / rd, a = (vec3(-uSize.xx, 0.0) - vEye) * inv, b = (vec3(uSize.xx, uSize.y) - vEye) * inv, lo = min(a, b); float t0 = max(max(max(lo.x, lo.y), lo.z), 0.0), t1 = length(vP - vEye), dt = (t1 - t0) / 18.0; if (dt <= 0.0) discard;
    float t = t0 + dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime * 7.0) * 43758.5453), core = 0.0, sheath = 0.0, R = uSize.z, L = uSize.y;
    for (int i = 0; i < 18; i++, t += dt) {
      vec3 p = vEye + rd * t; float k = clamp(p.z / L, 0.0, 1.0), z = p.z / R;
      float n = texture2D(uNoise, vec2(p.x * 0.07 + p.y * 0.045, z * 0.0105 * 1.6 - uTime * 1.9) / vec2(R, 1.0)).r - 0.5, m = texture2D(uNoise, vec2((p.y * 0.21 - p.x * 0.13) / R, z * 0.041 - uTime * 4.3)).r - 0.5, w = n * 0.8 + m * 0.9;
      vec2 q = p.xy + vec2(n, m) * R * 2.2 * k * uForm.y; float r = length(q);
      float inner = R * (0.80 + 0.75 * smoothstep(0.0, 0.16, k)) * (1.0 - 0.75 * smoothstep(0.10, 0.62, k)); inner = mix(max(inner, uMouth * 1.05), inner, smoothstep(0.03, 0.16, k)); /* it fills the opening it comes out of */ float outer = R * (0.95 + 2.6 * smoothstep(0.0, 0.55, k) + 0.6 * k);
      float shock = 1.0 + uForm.z * (0.5 + 0.5 * cos(z * 1.75)) * exp(-k * 5.0);
      core += exp(-r * r / (inner * inner)) * smoothstep(0.62, 0.16, k + w * 0.30 * uForm.y) * shock; sheath += exp(-r * r / (outer * outer) * 1.7) * smoothstep(1.0, 0.18, k + w * 0.75 * uForm.y) * (0.5 + 1.5 * clamp(0.5 + w * uForm.y, 0.0, 1.2));
    }
    float haze = exp(-pow(vFar * uFogDensity, 2.0)), c = 1.0 - exp(-core * dt / R * 1.5 * uForm.w), s = 1.0 - exp(-sheath * dt / R * 0.20 * uForm.x);
    vec3 e = mix(uCool, uHot, clamp(s * 0.75 + c, 0.0, 1.0)) * s + (uHot * 0.55 + 0.6) * c * c + uHot * c * 0.55; float cover = clamp(s * 0.62 + c, 0.0, 1.0);
    if (vP.z < uSize.y * 1e-3) { float plug = smoothstep(uMouth * 1.04, uMouth * 0.90, length(vP.xy)); e = mix(e, uHot * 0.55 + vec3(0.75, 0.70, 0.60), plug); cover = max(cover, plug); } // looking into the nozzle there is only glare, never the far wall
    gl_FragColor = vec4(e, cover) * haze;
  }`;
const jets = new Map();
// The fire of one kind of motor. wide: half the width of the flame where it leaves, mouth: of the opening it fills, long: how far it reaches, both in the model's own metres. The object turns back along +z
export function createJet(name, { wide, long, hot = [1, 0.80, 0.44], cool = [1, 0.36, 0.07], sheath = 1, rough = 1, shocks = 0, bright = 1, mouth = wide }) {
  if (!jets.has(name)) jets.set(name, glows(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uFogDensity: shared.uFogDensity, uMouth: { value: mouth }, uSize: { value: new THREE.Vector3(wide * 4.6, long, wide) }, uHot: { value: new THREE.Vector3(...hot) }, uCool: { value: new THREE.Vector3(...cool) }, uForm: { value: new THREE.Vector4(sheath, rough, shocks, bright) } },
  })));
  const o = new THREE.Mesh(box, jets.get(name)); o.renderOrder = 6.2; o.frustumCulled = false; return o; // after the sea (5) and the smoke it stands in (6). Drawn any earlier, the sea behind it would cover it
}
