// The inside of the carrier's hangar, seen through the great doors: the room (hangar.glb, made by carrier/source/hangar.py) with its worn paint and markings, which are worked out here,
// the aircraft that are below, whole or being mended, and the men who work on them. How much light of the lamps and of the day reaches each corner is in the file.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from './carriermodel.js';
import { shared } from './water.js';
import { ZONE_GLSL } from './nearshader.js';
import { shipMaterial } from './shipdamage.js';
import { createPeople, outfit } from './peoplefigure.js';
import { wearOf } from './deckcrew.js';
import { BAYS, HANGAR, STAND } from '../sim/carrierplan.js';
import { clamp, wrapAngle } from '../sim/constants.js';
import file from '../assets/hangar.glb?url';

const LAMP = [1.0, 0.96, 0.89], SEEN = 1700, CLOSE = 380, FOLK = 420, KINDS = ['jet', 'heli'];
export const hangarLamps = () => { const l = []; for (let z = -55; z <= 123; z += 12) for (const x of [14.2, 0.5, -13.2]) l.push([x, 13.9, z]); for (const z of [134, 146]) l.push([-8.4, 13.9, z]); return l; };

let kit = null;
export async function loadHangar() {
  if (kit) return; const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file); scene.updateMatrixWorld(true); const k = {};
  scene.traverse((o) => { if (!o.isMesh) return; const g = unpack(o.geometry); g.applyMatrix4(o.matrixWorld); g.setAttribute('_piece', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1)); k[o.name] = g; }); kit = k;
}

// Outside light only comes in through the doors, and the lamps are the ones of the model
const INDOORS = (sky, sun) => `#include <lights_fragment_end>
  { float d = ${sky}; reflectedLight.indirectDiffuse *= d; reflectedLight.indirectSpecular *= d; reflectedLight.directDiffuse *= ${sun}; reflectedLight.directSpecular *= ${sun}; }`;
const PAINT = {
  room: /* glsl */ `
    { float px = max(length(fwidth(vShip)), 0.001), near = 1.0 - smoothstep(0.03, 0.16, px); vec3 q = vShip; bool floor_ = vFace.y > 0.5, top = vFace.y < -0.5; vec2 m = floor_ || top ? q.zx : vec2(abs(vFace.x) > 0.5 ? q.z : q.x, q.y);
      float wide = texture2D(uNoise, m / 31.0).r, mid = texture2D(uNoise, m / 6.3 + 0.37).g, fine = texture2D(uNoise, m * 0.71).r;
      if (floor_) {
        float worn = smoothstep(0.36, 0.70, wide * 0.55 + mid * 0.45), oil = smoothstep(0.60, 0.74, texture2D(uNoise, m / 9.7 + 0.13).r * 0.62 + mid * 0.38);
        diffuseColor.rgb = mix(vec3(0.088, 0.098, 0.103), vec3(0.128, 0.132, 0.130), worn) * (0.86 + 0.28 * fine);
        float tyre = 0.0; for (int i = 0; i < 4; i++) { float at = 4.4 + float(i) * 2.3 + sin(q.z * 0.05 + float(i) * 1.7) * 0.9; tyre = max(tyre, (1.0 - smoothstep(0.10, 0.17 + px, abs(q.x - at))) * smoothstep(0.42, 0.62, texture2D(uNoise, vec2(q.z / 23.0, float(i) * 0.31)).r)); } diffuseColor.rgb *= 1.0 - 0.45 * tyre;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020, 0.018, 0.015), oil * 0.5);
        float seam = line(q.z, 6.0, 0.02, px) + line(q.x + 1.0, 2.4, 0.02, px); diffuseColor.rgb *= 1.0 - 0.4 * min(seam, 1.0);
        vec2 g = (fract(q.zx / 1.83) - 0.5) * 1.83; float eye = length(g), pit = 1.0 - smoothstep(0.07, 0.085 + px, eye), rim = 1.0 - smoothstep(0.0, 0.02 + px, abs(eye - 0.10)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), pit * 0.85 * near); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.27), rim * 0.5 * near);
        // The way to the elevators, marked off in yellow, with red lines that keep the places before the fire posts free
        float chip = smoothstep(0.24, 0.40, fine * 0.5 + mid * 0.5), y_ = max(band(q.x - 3.1, 0.09, px), band(q.x - 15.2, 0.09, px)) * step(q.z, 126.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.29, 0.02), y_ * chip);
        float r_ = band(q.x + 15.6, 0.07, px) * step(q.z, 126.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.03, 0.02), r_ * chip);
        roughnessFactor = mix(0.62, 0.30, max(oil, tyre * 0.3)); roughnessFactor = mix(roughnessFactor, 0.85, worn * 0.6);
      } else if (top) { diffuseColor.rgb *= (0.86 + 0.24 * mid) * mix(vec3(1.0), vec3(0.82, 0.75, 0.66), smoothstep(0.50, 0.72, wide) * 0.5); }
      else {
        float h = q.y - ${HANGAR.toFixed(2)}; vec3 low = vec3(0.150, 0.190, 0.182); diffuseColor.rgb = mix(low, diffuseColor.rgb, smoothstep(1.52 - px, 1.52 + px, h)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), band(h - 1.52, 0.035, px));
        float seam = line(m.x + 0.4, 3.0, 0.014, px) + band(h - 3.05, 0.014, px); diffuseColor.rgb *= 1.0 - 0.32 * min(seam, 1.0);
        float run_ = smoothstep(0.52, 0.74, texture2D(uNoise, vec2(m.x * 0.42, m.y * 0.035)).r) * (0.45 + 0.55 * mid), foot = 1.0 - smoothstep(0.0, 0.9 + mid, h); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.070, 0.042), run_ * 0.50); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.042, 0.038), foot * 0.55);
        float scuff = smoothstep(0.63, 0.70, texture2D(uNoise, m * vec2(0.33, 1.4)).g) * (1.0 - smoothstep(0.9, 1.9, h)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.30, 0.28), scuff * 0.5); diffuseColor.rgb *= 0.86 + 0.26 * fine;
      } }`,
  things: /* glsl */ `
    { float grime = texture2D(uNoise, vShip.zy / 3.1 + vShip.x * 0.11).r * 0.6 + texture2D(uNoise, vShip.xz * 0.6 + vShip.y * 0.2).g * 0.4; diffuseColor.rgb *= 0.70 + 0.55 * grime; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.036, 0.024), smoothstep(0.56, 0.75, grime) * 0.4); roughnessFactor = 0.42 + 0.4 * grime; }`,
};
function walls(kind, own, power) {
  const mat = shipMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }, 'steel', own), was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uPower = power; s.uniforms.uNoise = shared.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _lamp, _sky; varying vec2 vGlow; varying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = vec2(_lamp * 2.0, _sky); vFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGlow; varying vec3 vFace; uniform vec4 uPower; ${s.fragmentShader.includes('sampler2D uNoise') ? '' : 'uniform sampler2D uNoise;'} ${ZONE_GLSL.replace('zoned', 'fed')}
      float line(float at, float every, float half_, float px) { float d = abs(fract(at / every) - 0.5) * every, e = every * 0.5 - d; return (1.0 - smoothstep(half_, half_ + px, e)) * min(1.0, half_ * 2.0 / px); }
      float band(float at, float half_, float px) { return (1.0 - smoothstep(half_, half_ + px, abs(at))) * min(1.0, half_ * 2.0 / px); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + PAINT[kind])
      .replace('#include <lights_fragment_end>', INDOORS('min(vGlow.y * 1.7, 1.0)', 'smoothstep(0.0, 0.22, vGlow.y)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float on = fed(uPower, vShip.z) * (1.0 - 0.94 * dDark); bool tube = vColor.r > 0.95 && vColor.b > 0.5; totalEmissiveRadiance += tube ? vec3(1.0, 0.95, 0.86) * 2.2 * on : diffuseColor.rgb * vec3(${LAMP.join(', ')}) * vGlow.x * 0.85 * on; }`);
  };
  mat.customProgramCacheKey = () => 'hangar-' + kind; return mat;
}
// An aircraft under the same lamps. `hurt`: scorched and holed, with panels taken off and patches of bare primer
function below(mat, hurt, power) {
  const m = mat.clone(), was = mat.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uPower = power; s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn; varying float vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position; vAlong = instanceMatrix[3].z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOwn; varying float vAlong; uniform vec4 uPower; ${s.fragmentShader.includes('sampler2D uNoise') ? '' : 'uniform sampler2D uNoise;'} ${ZONE_GLSL.replace('zoned', 'fed')}`)
      .replace('#include <lights_fragment_end>', INDOORS('0.22', '0.55')).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 up = transformDirectionByInverseViewMatrix(normal, viewMatrix); totalEmissiveRadiance += diffuseColor.rgb * vec3(${LAMP.join(', ')}) * (0.20 + 0.42 * max(up.y, 0.0) + 0.10 * (1.0 - abs(up.y))) * fed(uPower, vAlong); }`);
    if (hurt) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vOwn; float a = texture2D(uNoise, q.zx / 9.0 + floor(vAlong) * 0.137).r, b = texture2D(uNoise, q.zy / 2.7 + q.x * 0.21).g, burn = smoothstep(0.50, 0.66, a * 0.7 + b * 0.3) * smoothstep(-3.0, 3.0, q.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.020, 0.018), burn * 0.9); vec2 c = floor(vec2(q.z, q.x) / vec2(1.15, 0.8)), f = fract(vec2(q.z, q.x) / vec2(1.15, 0.8)); float h = fract(sin(dot(c, vec2(12.99, 78.23)) + floor(vAlong)) * 43758.5);
          vec2 e = min(f, 1.0 - f); float in_ = smoothstep(0.03, 0.05, min(e.x, e.y)); if (h > 0.90) diffuseColor.rgb = mix(diffuseColor.rgb, h > 0.95 ? vec3(0.035, 0.036, 0.038) * (0.5 + b) : vec3(0.17, 0.185, 0.075), in_);
          float hole = length((fract(q.zx * 1.7 + b * 0.2) - 0.5)); float g = fract(sin(dot(floor(q.zx * 1.7), vec2(41.3, 17.7)) + floor(vAlong)) * 9731.1); if (g > 0.93) diffuseColor.rgb = mix(mix(vec3(0.004), vec3(0.34), step(0.09, hole)), diffuseColor.rgb, smoothstep(0.12, 0.16, hole)); }`);
  };
  m.customProgramCacheKey = () => `below-${hurt ? 'hurt' : 'whole'}-${mat.customProgramCacheKey?.() ?? ''}`; return m;
}

const SMOOTH = (k) => k * k * (3 - 2 * k);
// The way between the elevator and a bay: along the open lane, then nose first or tail first into its place. k: 0 at the elevator, 1 in the bay
function way(from, bay, k, out) {
  const lane = Math.min(from.x, Math.max(9, bay[0])), a = Math.abs(from.z - bay[1]), b = Math.abs(lane - bay[0]) + 1, s = SMOOTH(k) * (a + b), turn = wrapAngle(bay[2] - from.h);
  if (s < a) { out.z = from.z + (bay[1] - from.z) * (s / a); out.x = from.x + (lane - from.x) * Math.min(1, s / 6); } else { out.z = bay[1]; out.x = lane + (bay[0] - lane) * Math.min(1, (s - a) / b); }
  out.h = from.h + turn * SMOOTH(clamp(s / Math.max(6, a + b), 0, 1)); return out;
}
// Men at work: mechanics at each aircraft that is being mended (places from its own middle: x to its right, z behind), and a few who are always there
const ROUND = { jet: [[2.5, 1.6, -1.3, 'reach'], [-2.3, 4.6, 1.2, 'fix'], [2.0, 6.4, -1.9, 'talk'], [1.6, -5.6, -0.8, 'reach']], heli: [[1.9, -1.2, -1.5, 'reach'], [-1.9, 0.8, 1.5, 'fix'], [2.2, 2.2, -1.9, 'hips']] };
const ALWAYS = [['green', 12.6, 53.2, -1.2, 'talk'], ['blue', 11.9, 52.6, 1.9, 'hips'], ['green', 16.4, 44.5, 0, 'sweep'], ['yellow', 14.6, 74.6, -0.6, 'ease'], ['green', 13.2, -24.3, -1.4, 'idle'], ['purple', 12.4, -1.2, 2.2, 'squat'], ['brown', 11.6, -1.0, -2.0, 'talk'], ['blue', 4.6, -46, 0.4, 'point']];

export function createHangar(air, own, power) {
  if (!kit) return null; const g = new THREE.Group(), made = [walls('room', own, power), walls('things', own, power)]; ['room', 'things'].forEach((n, i) => { const m = new THREE.Mesh(kit[n], made[i]); m.name = 'hangar_' + n; g.add(m); });
  const herd = []; for (const kind of KINDS) for (const how of ['near', 'far']) for (const hurt of [false, true]) for (const [geo, mat] of air[kind][how]) { const own_ = below(mat, hurt, power), m = new THREE.InstancedMesh(geo, own_, BAYS[kind].length + 2); made.push(own_); m.frustumCulled = false; m.count = 0; m.userData = { kind, how, hurt }; herd.push(m); g.add(m); }
  const stock = new Map(), seen = {}; let mark = null, fresh = true, people, men = [];
  const crew = () => {
    men = ALWAYS.map(([c, x, z, h, act], n) => ({ place: 100 + n, wear: outfit(wearOf(c, n), n + 70), x, z, h, act, y: HANGAR, v: 0, look: [0, 0], size: 0.96 + (n % 5) * 0.02 }));
    let n = 0; for (const s of stock.values()) if (s.hurt && !s.leaves) for (const [k, [x, z, h, act]] of ROUND[s.kind].entries()) { if (men.length >= 28) break; const [X, Z, a] = s.bay; men.push({ place: 110 + (KINDS.indexOf(s.kind) * 20 + BAYS[s.kind].indexOf(s.bay)) * 4 + k, s, wear: outfit(wearOf(['green', 'green', 'brown', 'white'][n % 4], n), n + 90), x: X + x * Math.cos(a) - z * Math.sin(a), z: Z + x * Math.sin(a) + z * Math.cos(a), h: h + a, act, y: HANGAR, v: 0, look: [0, 0], size: 0.95 + (n % 6) * 0.018 }); n++; }
  };
  const at = { x: 0, z: 0, h: 0 };
  // list: [bay, kind, how whole from 0 to 9] for each aircraft below. on: those that move on board, as deckops.js has them
  g.userData.show = (list, on, dt, far, camera, ship) => {
    g.visible = far < 4200; if (!g.visible) return; herd.forEach((m) => { m.visible = far < SEEN && (m.userData.how === 'near') === far < CLOSE; }); g.children[1].visible = far < 900;
    const key = JSON.stringify(list ?? []); if (key !== mark) {
      mark = key; const now = new Map((list ?? []).map(([bay, k, hp]) => [k * 100 + bay, { bay: BAYS[KINDS[k]][bay], kind: KINDS[k], hurt: hp < 9 }]));
      for (const [id, s] of stock) if (!now.has(id) && !s.leaves) { const a = on.find((e) => KINDS[e.ak === 2 ? 0 : 1] === s.kind && e.on.y < HANGAR + 4); if (a && !fresh) { s.leaves = a.i; s.from = { x: a.on.x, z: a.on.z, h: a.on.h }; s.k = 1; s.hurt = false; } else stock.delete(id); }
      for (const [id, s] of now) { const o = stock.get(id); if (o && !o.leaves) o.hurt = s.hurt; else { const from = !fresh && seen[s.kind]?.age < 1.5 ? { ...seen[s.kind] } : null; stock.set(id, { ...s, from, k: from ? 0 : 1 }); } } fresh = false; crew();
    }
    for (const n of KINDS) if (seen[n]) seen[n].age += dt; for (const a of on) if (a.on.y < HANGAR + 4) seen[a.ak === 2 ? 'jet' : 'heli'] = { x: a.on.x, z: a.on.z, h: a.on.h, age: 0 };
    for (const [id, s] of stock) {
      if (s.leaves) { const a = on.find((e) => e.i === s.leaves); s.k -= dt / 9; if (!a || s.k <= 0 || Math.hypot(a.on.x - s.from.x, a.on.z - s.from.z) > 0.3) { stock.delete(id); continue; } a.stays = true; } else if (s.k < 1) s.k = Math.min(1, s.k + dt / 16);
      if (s.k < 1) way(s.from, s.bay, s.k, at); else [at.x, at.z, at.h] = s.bay; s.m = (s.m ?? new THREE.Matrix4()).makeRotationY(-at.h).setPosition(at.x, HANGAR + STAND[s.kind], at.z);
    }
    for (const m of herd) { if (!m.visible) continue; let n = 0; for (const s of stock.values()) if (s.kind === m.userData.kind && s.hurt === m.userData.hurt && n < m.instanceMatrix.count) m.setMatrixAt(n++, s.m); if (m.count !== n || n) { m.count = n; m.instanceMatrix.needsUpdate = true; } }
    if (far < FOLK && people === undefined && (people = createPeople(28, { ship, kind: 'carrier' }))) g.add(people); if (people) { people.visible = far < FOLK ; if (people.visible) { for (const p of men) p.off = !!p.s && p.s.k < 1; people.userData.show(men, dt, camera); } }
  };
  g.userData.leave = () => { if (people) people.visible = false; }; // the ship is lost: nobody works on
  g.userData.dispose = () => { people?.userData.dispose(); for (const m of made) m.dispose(); for (const m of herd) m.dispose(); };
  g.userData.stock = stock; return g;
}
