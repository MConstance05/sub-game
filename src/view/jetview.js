// The fighter jet: its model, moving parts, afterburners, and the white vapour that tears off the wings in a hard turn.
// Nose at -z, up +y, true size. Every jet shares its shapes, textures and programs with the others.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { throughWater } from './seabed.js';
import { glows } from './glow.js';
import file from '../assets/jet.glb?url';

let model = null, noise = null;
const X = new THREE.Vector3(1, 0, 0), Q = new THREE.Quaternion();
export async function loadJet(url = file) {
  const { scene } = await new GLTFLoader().loadAsync(url); model = scene.getObjectByName('jet') ?? scene;
  model.traverse((o) => { if (o.isMesh) for (const k of ['map', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = k === 'map' ? 16 : 4; });
  return model;
}
export const jetReady = () => !!model;

function clouds() { // a small block of soft noise that repeats, for the vapour and the flames
  const n = 32, d = new Uint8Array(n ** 3); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, f = new Float32Array(n ** 3);
  for (const [m, a] of [[4, 0.5], [8, 0.3], [16, 0.2]]) {
    const g = Float32Array.from({ length: m ** 3 }, rnd), at = (x, y, z) => g[((z % m) * m + (y % m)) * m + (x % m)], s = (t) => t * t * (3 - 2 * t);
    for (let i = 0, z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const [u, v, w] = [x, y, z].map((q) => q * m / n), [a0, b0, c0] = [u, v, w].map(Math.floor), [p, q, r] = [s(u - a0), s(v - b0), s(w - c0)], l = (e, h, t) => e + (h - e) * t;
      f[i] += a * l(l(l(at(a0, b0, c0), at(a0 + 1, b0, c0), p), l(at(a0, b0 + 1, c0), at(a0 + 1, b0 + 1, c0), p), q), l(l(at(a0, b0, c0 + 1), at(a0 + 1, b0, c0 + 1), p), l(at(a0, b0 + 1, c0 + 1), at(a0 + 1, b0 + 1, c0 + 1), p), q), r);
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = 255 * f[i];
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

// The flames light up the tail from behind: a glow along both jets of fire, worked out for each point of the skin
function skinned(src, u) {
  const m = throughWater(new THREE.MeshStandardMaterial({ map: src.map, color: src.color, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, aoMap: src.aoMap ?? src.roughnessMap, roughness: src.roughness, metalness: src.metalness }));
  const water = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    water(s); Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat4 uJet; uniform float uBurn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uBurn > 0.0) { vec3 p = (uJet * vec4(vSeaPos, 1.0)).xyz, n = normalize(mat3(uJet) * inverseTransformDirection(normal, viewMatrix)); float e = 0.0;
          for (int i = 0; i < 2; i++) { vec3 q = vec3(i == 0 ? -0.655 : 0.655, 0.02, clamp(p.z + 0.8, 7.5, 11.0)), d = q - p; float r = length(d); e += max(dot(n, d) / r + 0.15, 0.0) / (0.5 + r * r) * smoothstep(5.2, 7.2, p.z); }
          totalEmissiveRadiance += uBurn * e * (0.12 + diffuseColor.rgb) * vec3(3.4, 0.95, 0.16); }`);
  };
  m.customProgramCacheKey = () => 'jetskin'; return m;
}
// The inside of the nozzles: yellow-white deep in, orange and mottled out at the lips
const burning = (m) => { const water = m.onBeforeCompile; m.onBeforeCompile = (s) => { water(s); s.uniforms.uNoise = { value: noise };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler3D; varying vec3 vIn; uniform sampler3D uNoise;').replace('#include <emissivemap_fragment>', `float far = smoothstep(6.15, 7.35, vIn.z), mott = texture(uNoise, vIn * vec3(0.55, 0.55, 0.30)).r * 0.6 + texture(uNoise, vIn * vec3(1.7, 1.7, 0.9)).r * 0.4;
    totalEmissiveRadiance *= mix(vec3(1.0, 0.40, 0.045), vec3(0.95, 0.175, 0.0), clamp(far * 1.9 + (mott - 0.45) * 1.4, 0.0, 1.0)) * (0.35 + 1.3 * smoothstep(0.3, 0.7, mott));`); }; m.customProgramCacheKey = () => 'jetglow'; };
// The nozzle flaps: scorched copper where they leave the body, then streaked grey metal, near black underneath
const scorched = (m) => { const water = m.onBeforeCompile; m.onBeforeCompile = (s) => { water(s); s.uniforms.uNoise = { value: noise };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler3D; varying vec3 vIn; uniform sampler3D uNoise;').replace('#include <map_fragment>', `float zig = abs(fract(vIn.x * 2.6) - 0.5) * 0.16, along = vIn.z + zig, soot = texture(uNoise, vec3(vIn.x * 1.6, 0.3, vIn.z * 0.16)).r;
    vec3 metal = mix(vec3(0.105, 0.062, 0.042), vec3(0.125, 0.120, 0.112), smoothstep(6.46, 6.50, along)); metal = mix(metal, vec3(0.07, 0.066, 0.062), smoothstep(6.74, 6.78, along) * (1.0 - smoothstep(6.90, 6.94, along)) * 0.5);
    diffuseColor.rgb = metal * (0.45 + 1.1 * soot) * mix(1.0, 0.55, smoothstep(6.95, 7.35, vIn.z)) * (vIn.y < 0.0 ? 0.42 : 1.0);`); }; m.customProgramCacheKey = () => 'jetburnt'; };
const MARCH = `varying vec3 vP; varying vec3 vC; void main() { vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BOX = `precision highp sampler3D; varying vec3 vP; varying vec3 vC; uniform vec3 uA, uB; uniform sampler3D uNoise; uniform float uTime, uK, uSeed, uDim;
  float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec2 span(vec3 o, vec3 d) { vec3 a = (uA - o) / d, b = (uB - o) / d, l = min(a, b), h = max(a, b); return vec2(max(max(l.x, l.y), max(l.z, 0.0)), min(h.x, min(h.y, h.z))); }`;
const FLAME = BOX + `
  void main() {
    vec3 d = normalize(vP - vC), sum = vec3(0.0); vec2 s = span(vC, d); if (s.y <= s.x) discard;
    float L = uB.z * (0.45 + 0.55 * uK), st = (s.y - s.x) / 26.0, t = s.x + st * hash(gl_FragCoord.xy);
    for (int i = 0; i < 26; i++, t += st) {
      vec3 p = vC + d * t; float z = p.z / L; if (z > 1.0 || z < 0.0) continue;
      float n = textureLod(uNoise, vec3(p.x * 0.55 + uSeed, p.y * 0.55, p.z * 0.16 - uTime * 3.1), 0.0).r - 0.5, n2 = textureLod(uNoise, vec3(p.x * 1.7, p.y * 1.7 + uSeed, p.z * 0.5 - uTime * 7.0), 0.0).r - 0.5;
      vec2 q = p.xy + vec2(n, n2) * 0.34 * z; float w = mix(0.47, 0.34, smoothstep(0.0, 0.5, z)) + 0.10 * z, h = mix(0.25, 0.33, smoothstep(0.0, 0.3, z)) + 0.08 * z;
      float r = length(vec2(q.x / w, q.y / h)), cell = p.z / 1.32 - 0.12, k = 0.5 + 0.5 * cos(6.2832 * cell), pinch = mix(1.0, 0.74, k * (1.0 - z));
      float body = exp(-pow(r / 0.92, 4.0) * 1.6), core = exp(-pow(r / (0.62 * pinch + 0.08), 2.0) * 1.4) * mix(0.30, 1.0, pow(k, 1.6)), fade = pow(1.0 - z, 1.5) * smoothstep(0.0, 0.015, z);
      vec3 rim = mix(vec3(1.0, 0.36, 0.10), vec3(0.42, 0.20, 0.50), smoothstep(0.05, 0.62, z)), hot = mix(mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.80, 0.42), smoothstep(0.15, 0.8, uK)), vec3(1.0, 0.52, 0.56), smoothstep(0.08, 0.6, z));
      sum += st * fade * (rim * body * (0.85 + n2) * 0.95 + hot * core * (1.0 + n * 0.8) * 7.5 * exp(-z * 1.6));
    }
    gl_FragColor = vec4(sum * uK * uDim, 0.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// Damp air turns to cloud where the lift is strongest: first a thread off the shoulder of the intake and a wisp at the front of
// the wing root, then a thin sheet behind the leading edge, and at full pull a torn bank of cloud over the inner wing. All of it
// streams back and dissolves behind the wing
const VAPOUR = BOX + `uniform vec3 uSun, uLit, uShade;
  float N(vec3 q) { return textureLod(uNoise, q, 0.0).r; }
  float thick(vec3 p) {
    float s = abs(p.x), o = max(s - 2.1, 0.0), lead = o * 0.87 - 0.95, c = (p.z - lead) / (7.23 - 1.15 * o), y = p.y - 0.14, go = uTime * 24.0;  // c: 0 at the front of the wing, 1 at its back
    float slow = N(vec3(s * 0.11 + uSeed, uTime * 0.23, p.z * 0.03)) - 0.5, lump = N(vec3(p.x * 0.10, p.y * 0.12 + uSeed, p.z * 0.07 - go * 0.05)) - 0.5;
    float bank = smoothstep(0.35, 0.95, uK), from = c + lump * 0.75, high = mix(0.35, 1.6, smoothstep(0.14, 0.60, c)) * mix(1.0, 0.42, smoothstep(2.0, 4.6, s));
    float m = smoothstep(0.08, 0.40, from) * (1.0 - smoothstep(0.45, 1.15, c - lump * 0.7)) * (1.0 - smoothstep(1.9, 5.0, s + (slow + lump) * 3.2)) * (1.0 - smoothstep(0.15, 1.0, y / high)) * bank;
    float reach = mix(2.7, 6.3, smoothstep(0.2, 0.9, uK)), sheet = smoothstep(0.015, 0.09, c) * (1.0 - smoothstep(0.12, 0.72, c - lump * 0.6)) * (1.0 - smoothstep(reach - 1.5, reach, s)) * (1.0 - smoothstep(0.08, 0.55, y)) * smoothstep(0.05, 0.45, uK) * 0.72;
    vec2 q2 = vec2(s - 1.96 + 0.05 * (p.z + 3.0), p.y - 0.30 - 0.06 * (p.z + 3.0)) + vec2(lump, slow) * 0.30; float w = 0.13 + 0.055 * (p.z + 3.4), core = exp(-dot(q2, q2) / (w * w)) * smoothstep(-3.7, -2.7, p.z) * (1.0 - smoothstep(-0.8, 3.6, p.z)) * smoothstep(0.08, 0.5, uK) * 0.72;
    float shape = max(m, max(sheet, core)); if (shape < 0.02) return 0.0;
    vec3 f = vec3(p.x, p.y * 1.15, p.z - go); f += (N(f * 0.17 + 0.3) - 0.5) * vec3(1.5, 0.9, 2.2);
    float n = N(f * vec3(0.10, 0.13, 0.07) + uSeed) * 0.40 + N(f * vec3(0.27, 0.32, 0.17)) * 0.32 + N(f * vec3(0.72, 0.80, 0.36)) * 0.19 + N(f * vec3(1.9, 2.0, 0.8)) * 0.09;
    float d = shape * 0.86 + (n - 0.5) * 3.1 - 0.18; d = clamp(d, 0.0, 1.0); return d * (0.35 + 0.65 * d) * smoothstep(0.02, 0.35, shape); }
  void main() {
    vec3 d = normalize(vP - vC); vec2 s = span(vC, d); if (s.y <= s.x) discard; float st = (s.y - s.x) / 30.0, t = s.x + st * hash(gl_FragCoord.xy), clear = 1.0; vec3 c = vec3(0.0);
    for (int i = 0; i < 30; i++, t += st) { vec3 p = vC + d * t; float a = thick(p); if (a <= 0.004) continue; float sh = exp(-(thick(p + uSun * 0.25) + thick(p + uSun * 0.7)) * 1.9), o = 1.0 - exp(-a * st * 3.6); c += clear * o * mix(uShade, uLit, sh); clear *= 1.0 - o; if (clear < 0.03) break; }
    if (clear > 0.995) discard; gl_FragColor = vec4(c, 1.0 - clear);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
let boxes = null;
const box = (a, b) => { const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
const FL = [[-1.0, -0.9, 0], [1.0, 0.9, 11.5]], VA = [[1.15, 0.10, -3.9], [6.5, 1.75, 8.2]];

export const jetLight = { sun: new THREE.Vector3(0.3, 0.8, 0.4), lit: new THREE.Color(0.60, 0.63, 0.69), shade: new THREE.Color(0.20, 0.25, 0.33) }; // the day's light on the vapour

// Where each weapon hangs, from the middle of its bay: [x, y, z]. They leave in this order, left and right by turns
const HANG = { radar: [[-0.21, -0.04, -0.28], [0.21, 0.02, 0.28]], ship: [[0, 0.02, 0]], bomb: [[0, 0.03, 0]], nuke: [[0, 0.03, 0]], sdb: [[-0.2, 0, -1.0], [0.2, 0, -1.0], [-0.2, 0, 1.0], [0.2, 0, 1.0]], heat: [[0, 0.02, 0]] };
const CARGO = { air: 'radar', ship: 'ship', bomb: 'bomb', sdb: 'sdb', nuke: 'nuke' };

// arm(kind): a new copy of a weapon at its true size, or nothing. Without it the bays are empty
export function jetView(arm = null) {
  if (!model) return null;
  noise ??= clouds(); boxes ??= { flame: box(...FL), right: box(...VA), left: box([-VA[1][0], VA[0][1], VA[0][2]], [-VA[0][0], VA[1][1], VA[1][2]]) };
  const g = new THREE.Group(), o = model.clone(), part = {}, point = {}, details = [], own = []; g.rotation.order = 'YXZ'; g.add(o);
  const u = { uJet: { value: new THREE.Matrix4() }, uBurn: { value: 0 } }, mats = new Map();
  const dress = (m) => {
    if (!mats.has(m)) { let n; if (m.name === 'skin') n = skinned(m, u); else { n = m.clone(); throughWater(n); if (m.name === 'glow' || m.name === 'throat') { n.color.setScalar(0.02); n.emissive.setRGB(1, 1, 1); burning(n); glows(n); } if (m.name === 'burnt' || m.name === 'tile') scorched(n); if (m.name === 'gold') { n.transparent = true; n.opacity = 0.68; n.color.multiplyScalar(0.62); n.envMapIntensity = 2.4; } } n.name = m.name; mats.set(m, n); own.push(n); }
    return mats.get(m);
  };
  o.traverse((c) => {
    if (c.name.startsWith('p_')) point[c.name.slice(2)] = c; else if (c.name && c !== o) { part[c.name] = c; c.userData = { base: c.quaternion.clone() }; }
    if (c.isMesh) { c.material = dress(c.material); if (c.material.transparent) c.renderOrder = 5.5; /* after the sea (5), which would cover it */ if (!['skin', 'gold', 'burnt', 'glow', 'throat', 'tile'].includes(c.material.name)) details.push(c); }
  });
  const glow = own.find((m) => m.name === 'glow'), throat = own.find((m) => m.name === 'throat');
  const volume = (geo, [a, b], frag, more, blend, order) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: MARCH, fragmentShader: frag, uniforms: { uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uNoise: { value: noise }, uTime: { value: 0 }, uK: { value: 0 }, uDim: { value: 0.12 }, uSeed: { value: Math.random() }, ...more }, transparent: true, depthWrite: false, side: THREE.FrontSide, ...blend }));
    m.renderOrder = order; m.visible = false; own.push(m.material); g.add(m); return m;
  };
  const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, over = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const flames = ['L', 'R'].map((s) => { const f = volume(boxes.flame, FL, FLAME, {}, add, 6.2); f.position.copy(point['nozzle' + s].position); f.position.z = 7.0; glows(f.material); return f; });
  const sun = { value: new THREE.Vector3() }, sky = { uSun: sun, uLit: { value: jetLight.lit }, uShade: { value: jetLight.shade } };
  const mist = [volume(boxes.right, VA, VAPOUR, sky, over, 6.15), volume(boxes.left, [[-VA[1][0], VA[0][1], VA[0][2]], [-VA[0][0], VA[1][1], VA[1][2]]], VAPOUR, sky, over, 6.15)];
  const turn = (n, a) => { const c = part[n]; if (c) c.quaternion.copy(c.userData.base).multiply(Q.setFromAxisAngle(X, a)); };
  const now = { night: 0, burn: 0, bays: 0, side: 0, pitch: 0, roll: 0, yaw: 0, loadL: 0, loadR: 0 }; let time = Math.random() * 50;
  function set(s = {}, dt = 0.016) {
    time += dt; const ease = (k, v, rate) => { now[k] += (v - now[k]) * Math.min(1, dt * rate); return now[k]; };
    for (const [k, rate] of [['night', 1], ['burn', 5], ['bays', 5], ['side', 7], ['pitch', 9], ['roll', 9], ['yaw', 9], ['loadL', 7], ['loadR', 7]]) { const v = s[k] ?? (k[0] === 'l' ? s.load : undefined); if (v !== undefined) ease(k, v, rate); }
    const { burn, bays, side, pitch, roll, yaw } = now, fire = Math.max(0, (burn - 0.3) / 0.7);
    for (const [q, k] of [['L', 1], ['R', -1]]) { turn('stab' + q, -0.34 * pitch - 0.16 * roll * k); turn('flap' + q, -0.22 * roll * k + 0.10 * Math.max(0, pitch)); turn('ail' + q, 0.38 * roll * k); turn('rudder' + q, 0.4 * yaw); }
    for (const [n, k] of [['door', bays], ['side', side]]) for (const q of ['L', 'R']) for (const w of ['i', 'o']) turn(n + q + w, 1.62 * k * ((q === 'L') === (w === 'i') ? 1 : -1));
    const flick = 0.93 + 0.07 * Math.sin(time * 71) * Math.sin(time * 43); u.uBurn.value = fire * flick * (0.45 + 0.55 * now.night); glow.emissiveIntensity = 0.02 + 0.5 * burn + 1.5 * fire * flick; throat.emissiveIntensity = 0.05 + 1.2 * burn + 3.8 * fire * flick;
    for (const f of flames) { f.visible = fire > 0.01; f.material.uniforms.uK.value = fire * flick; f.material.uniforms.uTime.value = time; f.material.uniforms.uDim.value = (0.19 + 0.29 * now.night) * (0.12 + 0.88 * fire * fire); }
    const wet = Math.max(now.loadL, now.loadR); mist.forEach((m, i) => { const k = i ? now.loadL : now.loadR; m.visible = k > 0.04; m.material.uniforms.uK.value = k; m.material.uniforms.uTime.value = time; });
    if (s.stores !== undefined) carry(s.stores, bays > 0.02, side > 0.02);
    g.updateMatrixWorld(); u.uJet.value.copy(g.matrixWorld).invert(); if (wet > 0.04) sun.value.copy(jetLight.sun).transformDirection(u.uJet.value);
  }
  // What is still in the bays is hung there the first time a door opens, and goes one by one
  const racks = {}; let hung = null;
  function rack(kind) {
    if (racks[kind] || !arm) return racks[kind]; const list = (racks[kind] = []);
    for (const at of HANG[kind]) for (const q of ['L', 'R']) { const w = arm(kind); if (!w) continue; w.position.copy(point[(kind === 'heat' ? 'side' : 'bay') + q].position).add({ x: at[0] * (q === 'L' ? 1 : -1), y: at[1], z: at[2] }); w.rotation.z = kind === 'sdb' ? 0 : Math.PI / 4 * (kind === 'radar' || kind === 'heat'); w.visible = false; g.add(w); list.push(w); }
    return list;
  }
  function carry(stores, open, side) {
    const kind = stores && CARGO[stores.kind]; if (hung !== kind) { for (const w of racks[hung] ?? []) w.visible = false; hung = kind; }
    if (kind && (open || racks[kind])) rack(kind)?.forEach((w, i, l) => { w.visible = open && i >= l.length - stores.left; });
    if (stores && (side || racks.heat)) rack('heat')?.forEach((w, i, l) => { w.visible = side && i >= l.length - stores.heat; });
  }
  set({}, 0);
  return { g, part, point, set, details: { get visible() { return details[0].visible; }, set visible(v) { for (const d of details) d.visible = v; } }, dispose() { g.removeFromParent(); for (const m of own) m.dispose(); } };
}
