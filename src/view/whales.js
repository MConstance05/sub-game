// Humpback whales, from the model file, and the way they move. The body bends along a spine of eighteen joints: a slow wave runs down it to the
// tail, it curves into a turn, a climb or a dive, and the flippers steer. The curve is worked out here for each animal, and the graphics card lays
// the skin along it. Snout at -z. The model is 14 m long.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { throughWater } from './seabed.js';
import { waveHeight } from './water.js';
import { clamp, wrapAngle } from '../sim/constants.js';
import file from '../assets/whale.glb?url';

const { sin, cos, exp, abs, min, max, hypot } = Math;
const JOINTS = 18, Z0 = -7, GAP = 14.6 / (JOINTS - 1), CHEST = 6; // the joint that everything else bends away from
const SHOULDER = [1.12, -0.8, -2.15], OUT = new THREE.Vector3(0.732, -0.4937, 0.4695), BACK = new THREE.Vector3(-0.3892, 0.2625, 0.8829), UP = new THREE.Vector3(0.5592, 0.829, 0); // a flipper as it stands in the file: along it, across it and through it
const BLOWHOLE = new THREE.Vector3(0, 0.75, -4.02), FAR = 130;
const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// Lays a point of the model, and the way its skin faces, along the bent body. aLimb: how far out along a flipper it is, less than nothing to port
export const BEND = /* glsl */ `
  attribute float aLimb; uniform vec4 uSpineAt[${JOINTS}], uSpineTurn[${JOINTS}], uFlipper[4]; uniform float uFlex;
  vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void bend(inout vec3 p, inout vec3 n) {
    float w = abs(aLimb), z = p.z;
    if (w > 0.001) {
      int k = aLimb > 0.0 ? 0 : 2; vec3 s = vec3(aLimb > 0.0 ? ${SHOULDER[0]} : -${SHOULDER[0]}, ${SHOULDER[1]}, ${SHOULDER[2]});
      vec4 q = normalize(mix(mix(vec4(0.0, 0.0, 0.0, 1.0), uFlipper[k], smoothstep(0.0, 0.22, w)), uFlipper[k + 1], w * w));
      p = s + turned(q, p - s); n = turned(q, n); z = mix(z, s.z, smoothstep(0.0, 0.2, w));
    }
    float tail = smoothstep(5.6, 6.4, z); p.y += uFlex * p.x * p.x * tail; n.x -= 2.0 * uFlex * p.x * tail * n.y;
    float f = clamp((z - ${Z0.toFixed(1)}) / ${GAP.toFixed(5)}, 0.0, ${(JOINTS - 1).toFixed(1)} - 0.001); int i = int(f); float t = f - float(i);
    vec4 q = normalize(mix(uSpineTurn[i], uSpineTurn[i + 1], t));
    p = mix(uSpineAt[i].xyz, uSpineAt[i + 1].xyz, t) + turned(q, vec3(p.xy, p.z - (${Z0.toFixed(1)} + f * ${GAP.toFixed(5)})));
    n = turned(q, n);
  }`;

let kit = null;
export const whalesReady = () => !!kit;
export async function loadWhales() {
  if (kit) return;
  const { scene } = await new GLTFLoader().loadAsync(file), geo = {}; let paint;
  scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry; g.setAttribute('aLimb', g.attributes._limb); g.deleteAttribute('_limb'); g.computeBoundingSphere(); g.boundingSphere.radius += 2.5; geo[o.name] = g; paint = o.material; });
  for (const t of [paint.map, paint.normalMap]) t.anisotropy = 8;
  kit = { near: geo.whale, far: geo.whale_far, map: paint.map, bumps: paint.normalMap };
}

const steady = () => Array.from({ length: JOINTS }, (_, i) => new THREE.Vector4(0, 0, Z0 + i * GAP, 1)), straight = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 1));
export const stance = () => ({ uSpineAt: { value: steady() }, uSpineTurn: { value: straight(JOINTS) }, uFlipper: { value: straight(4) }, uFlex: { value: 0 } });

function skin(pose, dark, pale) {
  const mat = throughWater(new THREE.MeshStandardMaterial({ map: kit.map, normalMap: kit.bumps, roughness: 0.5, metalness: 0 })), wet = mat.onBeforeCompile, look = { uDark: { value: dark }, uPale: { value: pale } };
  mat.onBeforeCompile = (s) => {
    wet(s); Object.assign(s.uniforms, pose, look);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, laid = position; bend(laid, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = laid;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uDark, uPale; uniform vec3 uSun; uniform sampler2D uNormals;')
      // No two are marked alike: the pale parts of one are bright, those of another nearly as dark as its back
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat white = smoothstep(0.10, 0.42, diffuseColor.g); diffuseColor.rgb *= mix(uDark, uPale, white);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uUnder > 0.5 ? roughness + 0.12 : mix(0.24, roughness, smoothstep(0.0, -1.0, vSeaPos.y));') // it shines when it is wet and in the air
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if (vSeaPos.y < 0.0 && vSeaPos.y > -90.0) { // light rippling down through the surface onto its back
          vec3 up = inverseTransformDirection(normal, viewMatrix); vec2 cp = vSeaPos.xz + vSeaPos.y * uSun.xz / uSun.y;
          float c1 = texture2D(uNormals, cp / 21.0 + uTime * 0.016).b, c2 = texture2D(uNormals, cp.yx / 17.0 - uTime * 0.02).b, ca = pow(max(0.0, 1.0 - abs(c1 - c2) * 1.7), 9.0);
          reflectedLight.directDiffuse += (diffuseColor.rgb + 0.02) * ca * 2.1 * exp(vSeaPos.y * 0.035) * smoothstep(-0.1, 0.8, up.y) * vec3(0.7, 1.0, 0.95);
        }`);
  };
  mat.customProgramCacheKey = () => 'whale'; return mat;
}

const rnd = (seed) => { const v = sin(seed * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), ASTERN = new THREE.Vector3(0, 0, 1), SIDE = new THREE.Vector3(1, 0, 0), HIGH = new THREE.Vector3(0, 1, 0);

// size: 1 is 14 m. seed: a number of its own, which gives each one its markings and its rhythm
export function createWhale(size = 1.2, seed = 1) {
  const g = new THREE.Group(), u = g.userData, pose = stance(); g.scale.setScalar(size); g.rotation.order = 'YXZ'; Object.assign(u, { whale: true, pose, size, seed });
  if (!kit) { u.animate = u.near = () => {}; return g; }
  const mat = skin(pose, 0.85 + 0.45 * rnd(seed), 0.62 + 0.42 * rnd(seed + 9)), near = new THREE.Mesh(kit.near, mat), far = new THREE.Mesh(kit.far, mat); far.visible = false; g.add(near, far);
  const s = { beat: rnd(seed + 4) * 6.28, drive: 1, yaw: 0, climb: 0, bank: 0, tuck: 0, flap: [0, 0], h: null, p: 0, t: rnd(seed + 2) * 50 }, at = pose.uSpineAt.value, turn = pose.uSpineTurn.value, bone = pose.uFlipper.value;
  const little = 1 / size ** 0.5; // a calf beats its tail faster

  // e: where it is and which way it goes (h, p, v), and lp: seconds since it left the water, when it jumps. far: metres from the camera
  u.animate = (dt, e, away = 0) => {
    far.visible = away > FAR; near.visible = !far.visible; s.t += dt;
    const v = max(0.5, abs(e.v ?? 2.8)), jump = e.lp ?? -1, air = jump >= 0;
    if (s.h === null || dt <= 0) { s.h = e.h; s.p = e.p ?? 0; }
    const rate = (a, b) => clamp(wrapAngle(a - b) / max(dt, 0.004), -1.2, 1.2), yaw = rate(e.h, s.h), climb = rate(e.p ?? 0, s.p), soft = (k) => 1 - exp(-dt * k); s.h = e.h; s.p = e.p ?? 0;
    s.yaw += (yaw - s.yaw) * soft(1.6); s.climb += (climb - s.climb) * soft(2.2);
    // A few beats of the tail, then it glides. When it hurries it does not rest
    const pace = 6.283 * (0.1 + 0.062 * v) * little, rest = (s.beat / 27 + rnd(seed)) % 1 > 0.8 && v < 4, want = air ? 0.35 : rest ? 0.18 : clamp(0.62 + v * 0.13, 0.7, 1.35) * (1 + 0.15 * sin(s.t * 0.21));
    s.drive += (want - s.drive) * soft(0.8); s.beat += dt * pace * (0.55 + 0.45 * min(1, s.drive));
    const bendY = clamp(-s.yaw / v, -0.085, 0.085) * -1, bendX = clamp(s.climb / v, -0.075, 0.075), arch = air ? -0.035 * ease(0.1, 0.9, jump) : 0;
    s.bank += ((air ? 0 : clamp(s.yaw * 2.6, -0.6, 0.6)) - s.bank) * soft(1);
    // The spine, worked out from the chest both ways
    const slope = (z, out) => {
      const from = z - (Z0 + CHEST * GAP), tail = clamp((z + 2.6) / 9.6, 0, 1), stroke = s.drive * (0.40 * tail ** 1.5 * sin(s.beat - z * 0.40) + 0.028 * sin(s.beat + 2.4) * (z < 0 ? 1 : 1 - z / 9)), fluke = ease(5.4, 6.6, z) * 0.26 * s.drive * sin(s.beat - 3.9);
      const back = from > 0 ? 1.15 : 0.55; // the neck is stiff
      out.x = -(bendX + arch) * from * back + stroke + fluke; out.y = bendY * from * back + 0.012 * sin(s.t * 0.4 + z * 0.3) * tail; return out;
    };
    const lay = (i) => { slope(Z0 + i * GAP, v0); q0.setFromAxisAngle(HIGH, v0.y).multiply(q1.setFromAxisAngle(SIDE, v0.x)); turn[i].set(q0.x, q0.y, q0.z, q0.w); };
    lay(CHEST); at[CHEST].set(0, 0.05 * s.drive * sin(s.beat + 0.6), Z0 + CHEST * GAP, 1);
    for (const d of [1, -1]) for (let i = CHEST + d; i >= 0 && i < JOINTS; i += d) {
      lay(i); const a = turn[i - d], b = turn[i]; q0.set(a.x + b.x, a.y + b.y, a.z + b.z, a.w + b.w).normalize(); v1.copy(ASTERN).applyQuaternion(q0); const p = at[i - d]; at[i].set(p.x + v1.x * GAP * d, p.y + v1.y * GAP * d, p.z + v1.z * GAP * d, 1);
    }
    pose.uFlex.value = -0.034 * s.drive * cos(s.beat - 2.6) * (air ? 0.5 : 1); // the tips of the flukes trail behind the stroke
    // Flippers: held out to glide, laid back to hurry, and one down and one up in a turn. Flung out in a jump
    s.tuck += ((air ? 0 : clamp((v - 3.2) / 4, 0, 1)) - s.tuck) * soft(1.2);
    for (let k = 0; k < 2; k++) {
      const m = k ? -1 : 1, slow = sin(s.t * 0.55 * little + k * 0.35 + seed), was = s.flap[k];
      let flap = 0.10 + 0.17 * slow + 0.10 * s.drive * sin(s.beat - 0.8) - m * s.yaw * 1.6, sweep = 0.12 * sin(s.t * 0.37 + k * 0.5) - 0.62 * s.tuck, feather = -0.16 * cos(s.t * 0.55 * little + k * 0.35 + seed) - 0.5 * clamp(s.climb, -0.6, 0.6) - m * s.yaw * 0.6;
      if (air) { const o = ease(0, 0.7, jump); flap = flap * (1 - o) + o * (k ? 0.95 : 0.6); sweep = sweep * (1 - o) + 0.35 * o; }
      s.flap[k] += (flap - was) * soft(air ? 5 : 2.5); s.sweep ??= [0, 0]; s.sweep[k] += (sweep - s.sweep[k]) * soft(air ? 4 : 2); s.feather ??= [0, 0]; s.feather[k] += (feather - s.feather[k]) * soft(2);
      const set = (to, a, b, c) => { q0.setFromAxisAngle(ASTERN, a).multiply(q1.setFromAxisAngle(UP, b)).multiply(q1.setFromAxisAngle(OUT, c)); if (k) to.set(q0.x, -q0.y, -q0.z, q0.w); else to.set(q0.x, q0.y, q0.z, q0.w); };
      const lag = clamp((s.flap[k] - was) / max(dt, 0.004), -1, 1) * -0.55; s.lag ??= [0, 0]; s.lag[k] += (lag - s.lag[k]) * soft(5);
      set(bone[k * 2], s.flap[k], s.sweep[k], s.feather[k]); set(bone[k * 2 + 1], s.flap[k] + s.lag[k] - 0.06, s.sweep[k] * 1.15 - 0.05, s.feather[k] * 1.5);
    }
    u.bank = s.bank;
  };
  // A place on its bent body, in the world. z: along it, up: above the spine
  u.spot = (z, up, out, side = 0) => { const f = clamp((z - Z0) / GAP, 0, JOINTS - 1.001), i = Math.floor(f), t = f - i, a = at[i], b = at[i + 1], q = turn[i]; q0.set(q.x, q.y, q.z, q.w); return out.set(side, up, 0).applyQuaternion(q0).add(v1.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)).applyMatrix4(g.matrixWorld); };
  u.blowhole = (out) => u.spot(BLOWHOLE.z, BLOWHOLE.y, out);
  u.dispose = () => mat.dispose();
  u.animate(0, { h: 0, p: 0, v: 2.8 }); return g;
}

// What the sea does round an animal that lies in the surface or comes out of it
const p0 = new THREE.Vector3();
export function wetWhale(fx, o, e, dt, time) {
  const u = o.userData, k = u.size, j = (n) => (Math.random() - 0.5) * n; if (e.y < -10 * k || !u.spot) return;
  const was = (u.dry ??= new Float32Array(8)), vx = sin(e.h) * (e.v ?? 0), vz = -cos(e.h) * (e.v ?? 0); o.updateMatrixWorld();
  for (let i = 0; i < 8; i++) {
    const z = -6.4 + i * 1.86, thick = i < 1 ? 0.3 : i < 5 ? 1.2 : i < 7 ? 0.5 : 0.1; u.spot(z, thick, p0); const sea = waveHeight(p0.x, p0.z, time), out = p0.y - sea, before = was[i]; was[i] = out;
    if (out < -0.25) continue;
    const low = out - thick * 2 * k, wide = (i > 6 ? 3.4 : 1.6) * k;
    if (low < 0.3) for (let n = dt * 9; Math.random() < n; n--) fx.emit('foam', p0.x + j(wide * 1.5), 0.3, p0.z + j(wide * 1.5), vx * 0.2 + j(0.8), 0, vz * 0.2 + j(0.8), (0.5 + Math.random()) * k, 2.5 + Math.random() * 3, 1.3, 0.3); // where it breaks the surface
    if (e.lp !== undefined && low < 0.3) for (let n = dt * 110; Math.random() < n; n--) { const a = Math.random() * 6.28; fx.emit('spray', p0.x + sin(a) * wide * 0.75, sea, p0.z + cos(a) * wide * 0.75, sin(a) * 2.2 + j(1), 1 + Math.random() * 3.4, cos(a) * 2.2 + j(1), 0.5 + Math.random() * 0.8, 0.9, 1, 0.55); fx.emit('foam', p0.x + sin(a) * wide * 0.8, 0.3, p0.z + cos(a) * wide * 0.8, sin(a), 0, cos(a), 0.8 + Math.random(), 3, 1.2, 0.4); } // the water boils round it as it leaves
    if (before < -0.25 && abs(out - before) < 5) { const hard = clamp((e.v ?? 2.8) / 5, 0.5, 2.4); for (let n = 0; n < 14 * hard * hard; n++) fx.emit('spray', p0.x + j(wide * 2), sea + 0.2, p0.z + j(wide * 2), vx * 0.5 + j(2.4 * hard), (0.8 + Math.random() * 2.6) * hard, vz * 0.5 + j(2.4 * hard), (0.25 + Math.random() * 0.45) * hard ** 0.5, 0.7 + 0.35 * hard, 1.2, 0.5); }
    if (low > -0.6) for (let n = dt * (e.lp === undefined ? 40 : 90) * clamp(1.5 - low * 0.16, 0.25, 1.5); Math.random() < n; n--) { const a = j(wide * 2.2), big = e.lp === undefined ? 1 : 1.5; fx.emit('sheet', p0.x + cos(e.h) * a + j(1), p0.y - (0.9 + Math.random() * 0.8) * thick * k, p0.z + sin(e.h) * a + j(1), vx * 0.5 + j(1.5), j(1), vz * 0.5 + j(1.5), (0.5 + Math.random() * 0.9) * big, 1.1, 0.6, 0.34); } // water runs off it
  }
}
// It breathes out: a bushy cloud, a little to either side, that hangs and drifts
export function blow(fx, p, k = 1) {
  for (let i = 0; i < 130; i++) { const h = Math.random(), s = i % 2 ? 1 : -1, r = () => Math.random() - 0.5; fx.emit('mist', p.x + r() * 0.35, max(0.4, p.y) + h * 0.6, p.z + r() * 0.35, r() * 1.5 + s * 0.45, h ** 0.8 * 5.6 * k ** 0.5, r() * 1.5, (0.55 + 0.9 * h * Math.random()) * k, 0.9 + h * 0.7 + Math.random() * 1.3, 1.5, 0.4); }
  for (let i = 0; i < 40; i++) { const r = () => Math.random() - 0.5; fx.emit('spray', p.x + r() * 0.4, max(0.4, p.y), p.z + r() * 0.4, r() * 3, 3 + Math.random() * 6, r() * 3, 0.12 + Math.random() * 0.25, 0.9 + Math.random() * 0.6, 1.1, 0.35); }
}
// The whole animal falls back on its side: two curtains of water along it, and foam that stays
export function crash(fx, x, z, h, k = 1.2) {
  const s = sin(h), c = cos(h), r = () => Math.random() - 0.5;
  for (let i = 0; i < 620; i++) { const a = r() * 13 * k, d = Math.random() < 0.5 ? 1 : -1, q = Math.random(), v = (2 + q * 6.5) * d, up = (4 + Math.random() * 12) * (1.15 - q * 0.6) * (1 - abs(a) / (13 * k)); fx.emit('spray', x + s * a + c * d * 1.8 * k, 0, z - c * a + s * d * 1.8 * k, c * v + r() * 2, up, s * v + r() * 2, 0.4 + Math.random() * 1.3, 1.5 + Math.random() * 1.5, 1.2, 0.45 + Math.random() * 0.45); }
  for (let i = 0; i < 60; i++) { const a = r() * 12 * k; fx.emit('mist', x + s * a + r() * 4, 1, z - c * a + r() * 4, r() * 8, Math.random() * 8, r() * 8, 1.4 + Math.random() * 2, 1.4 + Math.random() * 1.4, 1.8, 0.42); }
  for (let i = 0; i < 80; i++) { const a = r() * 15 * k, b = r() * 11; fx.emit('foam', x + s * a + c * b, 0.3, z - c * a + s * b, c * b * 0.25, 0, s * b * 0.25, 1.2 + Math.random() * 2.4, 5 + Math.random() * 9, 1.5, 0.3); }
  for (let i = 0; i < 160; i++) { const a = r() * 13 * k; fx.emit('bubble', x + s * a + r() * 4, -1 - Math.random() * 4, z - c * a + r() * 4, r() * 4, -2 - Math.random() * 4, r() * 4, 0.3 + Math.random() * 0.9, 2 + Math.random() * 3, 1, 0.7); }
}

// The rest of a pod. Each follows the one in front in a place of its own, swims there by itself, and comes up to breathe a little after it.
// The calf stays close by its mother's side, just above her
const PLACES = [[9, 10, -1.5], [-10, 14, -2.5], [4.6, 2, 2.3]];
const slotOf = (q, n, time) => { const [side, astern, up] = PLACES[n], a = time * 0.11 + n * 2.1 + q.i, b = side + (n < 2 ? 2.2 * sin(a * 0.8) : 0.5 * sin(a)), c = astern + (n < 2 ? 2.5 * cos(a) : 0.9 * cos(a * 1.3)); return { x: q.x - sin(q.h) * c + cos(q.h) * b, y: q.y + up + (n < 2 ? 1.5 * sin(a * 1.4) : 0.3 * sin(a * 1.7)), z: q.z + cos(q.h) * c + sin(q.h) * b }; };
export function follow(pod, q, n, dt, time, floorAt) {
  const to = slotOf(q, n, time), up = q.y > -7 || q.lp !== undefined; let m = pod[n];
  if (!m || hypot(m.x - to.x, m.z - to.z) > 45 || abs(m.y - to.y) > 60) m = pod[n] = { ...to, y: min(to.y, -2), h: q.h, p: 0, v: q.v ?? 2.8, breath: 4 + n * 3 }; // also when it was out of sight for a while
  const s = sin(m.h), c = cos(m.h), dx = to.x - m.x, dz = to.z - m.z, ahead = dx * s - dz * c, aside = dx * c + dz * s;
  const v = clamp((q.lp !== undefined ? 3 : q.v ?? 2.8) + ahead * 0.16, 0.8, 6), want = wrapAngle(q.h + clamp(aside * 0.07, -0.7, 0.7) - m.h);
  m.v += (v - m.v) * min(1, dt * 0.8); m.w = (m.w ?? 0) + (clamp(want * 0.5, -0.22, 0.22) - (m.w ?? 0)) * min(1, dt * 1.5); m.h += m.w * dt;
  // Its own breath, while the one in front is up too
  let y = min(to.y, -3), blew = false; m.breath -= dt;
  if (up) { y = -4; if (m.breath < 3.2) y = 0.6; if (m.breath <= 0) { m.breath = 8 + 2 * rnd(m.v + n); blew = m.y > -1.7; } } else m.breath = max(m.breath, 2 + n * 2.3);
  y = max(y, floorAt(m.x, m.z) + 4); const climb = clamp((y - m.y) * 0.11, -0.42, 0.42); m.p += (climb - m.p) * min(1, dt * 0.9);
  m.x += sin(m.h) * cos(m.p) * m.v * dt; m.z -= cos(m.h) * cos(m.p) * m.v * dt; m.y = min(-0.65, m.y + sin(m.p) * m.v * dt); return { m, blew };
}
