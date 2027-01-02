// Fish, from the model file: mackerel and jacks in schools, tuna, a swordfish, and once in a while a great white shark. All of one kind are drawn at once.
// A wave runs down each body to the tail, it curves into its turns, the fins at its side open to brake, and the flanks are mirrors that flash when it
// leans over. Where they are and why is in shoal.js. Snout at -z, one unit long.
import * as THREE from 'three';
import { packSkin } from './squeeze.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { throughWater } from './seabed.js';
import { KINDS, createSchool, createSea, moveSchool } from './shoal.js';
import file from '../assets/fish.glb?url';

const { sin, cos, min, max, hypot, tan } = Math;
// wave: how far the tail swings, how much of that the head does, how much the swing gathers at the tail, and how many waves the body holds. root: of the fin at the side.
// dye: the light from all round takes on the colour of the water, this many metres of it and more with depth and distance; a grey animal looks brown without it. fins: how much those row with the beat, and how much they tilt against each other in a turn. The shark holds them out like wings; its jaw and gills move as it breathes
const SHAPE = {
  mackerel: { wave: [0.085, 0.16, 2.2, 6.2], root: [0.05, -0.002, -0.275] }, jack: { wave: [0.075, 0.12, 2.8, 5.6], root: [0.055, -0.022, -0.238] }, tuna: { wave: [0.07, 0.07, 4.2, 5.2], root: [0.086, -0.004, -0.215] },
  swordfish: { wave: [0.07, 0.09, 3.6, 5.4], root: [0.04, -0.058, 0.014] }, shark: { wave: [0.082, 0.035, 2.9, 4.7], root: [0.074, -0.06, -0.135], fins: [0.02, 0.22], dye: 2 },
};
const MOST_OF = [0.2, 0.7, 2], ROOM = 200, NEAR = 90, MIDDLE = 14; // how many of a kind at once, and how many dots long one is on the screen when its better models take over
const BEND = /* glsl */ `
  attribute float aLimb, aFin, aJaw; attribute vec4 aSwim; attribute vec4 aLook; uniform vec4 uWave; uniform vec3 uRoot; uniform vec2 uFins; varying float vFin; varying vec2 vLook;
  // aSwim: where the beat of its tail is, how hard it swims, how much it curves to starboard, how far the fins at its side are open. aLook: brightness, and how much it curves upwards
  // aJaw: above 0 what hangs on the lower jaw, below 0 the flaps of the gills. Only the shark has it, for the others it is 0
  void bend(inout vec3 p, inout vec3 n) {
    float breath = sin(aSwim.x * 0.5 + 1.0) * 0.5 + 0.5; p.y -= max(aJaw, 0.0) * max(0.0, -0.355 - p.z) * (0.03 * breath + 0.14 * max(0.0, aSwim.y - 0.95)); p.x += sign(p.x) * max(-aJaw, 0.0) * 0.0035 * breath;
    float w = abs(aLimb), s = p.z + 0.5; vFin = aFin; vLook = aLook.xy;
    if (w > 0.001) {
      float e = sign(aLimb), k = min(w * 1.6, 1.0) * (1.0 - 0.3 * min(w * 1.6, 1.0)), a = e * (aSwim.w * 0.75 * k + uFins.x * w * sin(aSwim.x * 0.5)) - aSwim.z * uFins.y * w, b = e * (0.16 - aSwim.w * 0.35) * k; vec3 r = vec3(uRoot.x * e, uRoot.yz);
      mat2 A = mat2(cos(a), -sin(a), sin(a), cos(a)), B = mat2(cos(b), sin(b), -sin(b), cos(b)); p -= r; p.xy = A * p.xy; n.xy = A * n.xy; p.xz = B * p.xz; n.xz = B * n.xz; p += r; s = mix(s, r.z + 0.5, smoothstep(0.0, 0.2, w));
    }
    float z = s - 0.5, late = smoothstep(0.93, 1.02, s) * aFin * abs(p.y) * 5.0, q = clamp(s, 0.0, 1.2), at = uWave.w * q - aSwim.x - late, big = uWave.x * aSwim.y, g = uWave.y * (1.0 - q * 0.75) * (1.0 - q * 0.75) + (1.0 - uWave.y) * pow(q, uWave.z);
    float dg = -1.5 * uWave.y * (1.0 - q * 0.75) + (1.0 - uWave.y) * uWave.z * pow(max(q, 0.001), uWave.z - 1.0), o = s - 0.36, c = aSwim.z;
    vec2 off = vec2(big * g * sin(at) + 0.5 * c * o * o, 0.5 * aLook.y * o * o), sl = vec2(big * (dg * sin(at) + g * uWave.w * cos(at)) + c * o, aLook.y * o); sl = clamp(sl, vec2(-1.1), vec2(1.1));
    float l = inversesqrt(1.0 + sl.x * sl.x), m = inversesqrt(1.0 + sl.y * sl.y); vec3 f = vec3(p.xy, p.z - z), h = vec3(f.x, (f.y + f.z * sl.y) * m, (f.z - f.y * sl.y) * m);
    p = vec3((h.x + h.z * sl.x) * l, h.y, (h.z - h.x * sl.x) * l) + vec3(off, z - c * c * o * o * o / 6.0); f = vec3(n.x, n.y * m + n.z * sl.y * m, n.z * m - n.y * sl.y * m); n = vec3(f.x * l + f.z * sl.x * l, f.y, f.z * l - f.x * sl.x * l);
  }`;

let kit = null;
// renderer: the skins are packed on that card, a quarter of the memory. The two small kinds have pictures whose sides are no powers of two and stay as they are
export async function loadFish(renderer = null) {
  if (kit) return; const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file), all = {};
  scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, [, kind, lod] = o.name.match(/^([a-z]+)(\d)$/); g.setAttribute('aLimb', g.attributes._limb); g.setAttribute('aFin', g.attributes._fin); g.deleteAttribute('_limb'); g.deleteAttribute('_fin'); if (g.attributes._jaw) { g.setAttribute('aJaw', g.attributes._jaw); g.deleteAttribute('_jaw'); } (all[kind] ??= { geo: [] }).geo[lod] = g; all[kind].paint = o.material; });
  for (const q of Object.values(all)) for (const t of [q.paint.map, q.paint.normalMap, q.paint.roughnessMap]) { t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  for (const q of Object.values(all)) packSkin(renderer, q.paint);
  kit = all;
}

function skin(kind) {
  const { paint } = kit[kind], mat = throughWater(new THREE.MeshStandardMaterial({ map: paint.map, normalMap: paint.normalMap, roughnessMap: paint.roughnessMap, metalnessMap: paint.metalnessMap, roughness: 1, metalness: 1 })), wet = mat.onBeforeCompile, own = { uWave: { value: new THREE.Vector4(...SHAPE[kind].wave) }, uRoot: { value: new THREE.Vector3(...SHAPE[kind].root) }, uFins: { value: new THREE.Vector2(...(SHAPE[kind].fins ?? [0.1, 0])) }, uDye: { value: SHAPE[kind].dye ?? 0 } };
  mat.onBeforeCompile = (s, r) => {
    wet(s, r); Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, laid = position; bend(laid, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = laid;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFin; varying vec2 vLook; uniform float uDye;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vLook.x;')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= texelRoughness.r; reflectedLight.directSpecular *= texelRoughness.r; reflectedLight.indirectDiffuse *= texelRoughness.r; reflectedLight.indirectSpecular *= texelRoughness.r; // no light finds its way into a mouth or a gill
        #if NUM_DIR_LIGHTS > 0
        { // a silver flank is a mirror for the water it faces: bright above, blue ahead, dark below, and a flash where it catches the sun. Less light comes from below. Light comes through a fin from behind
          float silver = metalnessFactor, low = transformDirectionByInverseViewMatrix(normal, viewMatrix).y; vec3 back = reflect(-normalize(vViewPosition), normal), day = directionalLights[0].color; float up = transformDirectionByInverseViewMatrix(back, viewMatrix).y, flash = pow(max(0.0, dot(back, directionalLights[0].direction)), 10.0);
          if (uUnder > 0.5) {
            float dim = mix(0.34, 1.0, smoothstep(-0.75, 0.7, low)); reflectedLight.indirectDiffuse *= dim; if (uDye > 0.0) { vec3 dye = dyed(uDye + 0.3 * max(0.0, -vSeaPos.y) + 1.1 * length(vViewPosition)); reflectedLight.indirectDiffuse *= dye; reflectedLight.indirectSpecular *= dye; } reflectedLight.directDiffuse *= dim; reflectedLight.directSpecular *= mix(0.8, 0.22, silver); reflectedLight.indirectSpecular *= 1.0 - 0.8 * silver;
            vec3 water = mix(uFog * 0.45, uFog * 1.7 + day * vec3(0.03, 0.085, 0.11), smoothstep(-0.3, 0.95, up)) + day * vec3(0.5, 0.75, 0.8) * flash * 0.55; reflectedLight.indirectSpecular += water * silver * diffuseColor.rgb * 1.25;
          }
          reflectedLight.directDiffuse += diffuseColor.rgb * day * 0.16 * smoothstep(0.15, 0.5, vFin) * max(0.0, -dot(normal, directionalLights[0].direction));
          if (uUnder > 0.5 && uDye > 0.0) { vec3 dye = dyed(0.6 * length(vViewPosition)); reflectedLight.directDiffuse *= dye; reflectedLight.directSpecular *= dye; } // sunlight too turns blue on its way to the eye, or a grey back looks brown from afar
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => 'fish'; return mat;
}

export function createFish(stage) {
  const view = new THREE.Group(), sea = createSea(), sets = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), size = new THREE.Vector3(), ball = new THREE.Sphere(), frustum = new THREE.Frustum(), look = new THREE.Matrix4(); let shown = null; const floorAt = (x, z) => stage.terrain.heightAt(x, z); view.name = 'fish'; stage.scene.add(view); // one of each is there until the first picture, for the warm-up
  if (kit) for (const kind of Object.keys(SHAPE)) { const mat = skin(kind); sets[kind] = kit[kind].geo.map((geo, lod) => {
    const room = KINDS[kind].many[1] > 10 ? ROOM * MOST_OF[lod] : 16, g = geo.clone(), o = new THREE.InstancedMesh(g, mat, room); for (const k of ['aSwim', 'aLook']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); a.setUsage(THREE.DynamicDrawUsage); a.array.fill(k === 'aLook' ? 1 : 0); g.setAttribute(k, a); }
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < room; i++) o.setMatrixAt(i, m.identity()); o.count = 1; o.visible = false; o.frustumCulled = false; view.add(o); return o;
  }); }

  function draw(schools, from = null) {
    for (const s of Object.values(sets)) for (const o of s) o.count = 0;
    const c = stage.camera, dots = stage.renderer.domElement.height / (2 * tan((c.fov * Math.PI) / 360)); c.updateMatrixWorld(); frustum.setFromProjectionMatrix(look.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const ox = from?.x ?? 0, oy = from?.y ?? 0, oz = from?.z ?? 0; view.position.set(ox, oy, oz);
    for (const s of schools) {
      const set = sets[s.kind]; if (!set) continue; const grown = from ? 1 : min(1, s.age / 2.5) * max(0, 1 - s.gone / 2);
      for (let i = 0; i < s.n; i++) {
        const L = s.len[i] * grown; at.set(s.px[i], s.py[i], s.pz[i]); ball.center.copy(at); ball.radius = L * 0.8; if (!from && !frustum.intersectsSphere(ball)) continue;
        const px = (dots * L) / max(0.5, at.distanceTo(c.position)); if (px < 1) continue; let lod = from && s.n === 1 ? 0 : px > NEAR ? 0 : px > MIDDLE * 2 ? 1 : 2; while (lod < 2 && set[lod].count >= set[lod].instanceMatrix.count) lod++; const o = set[lod]; if (o.count >= o.instanceMatrix.count) continue; const n = o.count++;
        q.setFromEuler(e.set(s.pitch[i], -s.yaw[i], -s.roll[i])); at.x -= ox; at.y -= oy; at.z -= oz; o.setMatrixAt(n, m.compose(at, q, size.setScalar(L)));
        const a = o.geometry.attributes.aSwim.array, b = o.geometry.attributes.aLook.array, k = n * 4; a[k] = s.beat[i]; a[k + 1] = s.amp[i]; a[k + 2] = s.bend[i]; a[k + 3] = s.flare[i]; b[k] = 0.86 + 0.28 * s.seed[i]; b[k + 1] = s.lift[i];
      }
    }
    for (const set of Object.values(sets)) for (const o of set) { o.visible = o.count > 0; if (o.visible) { o.instanceMatrix.needsUpdate = o.geometry.attributes.aSwim.needsUpdate = o.geometry.attributes.aLook.needsUpdate = true; } }
  }

  // What frightens them: boats, whales, and whatever runs through the water
  const list = [];
  function threats() {
    list.length = 0; for (const [key, o] of stage.objects) {
      const k = key[0], p = o.position; if (p.y > 6 || hypot(p.x - stage.camera.position.x, p.z - stage.camera.position.z) > 420) continue; const t = { x: p.x, y: p.y, z: p.z, h: -o.rotation.y, p: o.rotation.x, half: 0, wide: 0.5, k: 1 };
      if (key === 'me' || k === 's') Object.assign(t, { half: 52, wide: 6.5 }); else if (k === 'q') Object.assign(t, o.userData.whale ? { half: 7, wide: 2, k: 0.7 } : { half: (o.userData.long ?? 1) * 90, wide: 14 }); else if (k !== 't' && k !== 'd') continue; list.push(t);
    }
    return list;
  }
  return {
    view, sea, sets, get shown() { return shown; }, get ready() { return !!kit; },
    make: (kind, n, at) => createSchool(kind, n, at), move: moveSchool, staged: false, // for test pictures
    clear() { sea.clear(); shown = null; draw([]); },
    scare(p, amount) { if (p.y < 25) sea.scare(p.x, p.y, p.z, 60 + 260 * min(2, amount)); },
    // For the guide: only these, n of one kind round a place. Called for every picture
    show(kind, n, { x, y, z, h = 0 }, dt) {
      const world = { x: x + 34, y, z, floorAt }; // they go round a place beside it
      if (!shown || shown.kind !== kind || shown.n !== n) { shown = createSchool(kind, n, { x, y, z, h }); shown.stay = 1e9; for (let i = 0; i < 240; i++) moveSchool(shown, 1 / 60, world); } moveSchool(shown, dt, world); shown.used = true; return shown;
    },
    pose(kind) { shown = createSchool(kind, 1, { x: 0, y: 0, z: 0, h: 0 }); shown.amp[0] = 0.35; shown.beat[0] = 1; shown.used = true; return shown; },
    update(dt) {
      if (!kit) return; if (shown) { if (shown.used) { shown.used = false; draw([shown], shown); return; } shown = null; draw([]); }
      const c = stage.camera.position; if (stage.show && !this.staged) { if (sea.schools.length) { sea.clear(); draw([]); } return; }
      if (c.y > 1.5) { for (const s of Object.values(sets)) for (const o of s) o.visible = false; return; }
      sea.update(dt, { x: c.x, y: min(c.y, -4), z: c.z, threats: threats(), floorAt }); draw(sea.schools);
    },
  };
}

