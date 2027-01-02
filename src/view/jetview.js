// The fighter jet: its model, moving parts, engines, the white vapour that tears off the wings in a hard turn, the cone of cloud near the speed of
// sound, and what it looks like when it has been shot at.
// Nose at -z, up +y, true size. Every jet shares its shapes, textures and programs with the others.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from './seabed.js';
import { glows } from './glow.js';
import { packAll } from './squeeze.js';
import { WOUNDS, measure, wounds, woundData, tatters, worst, spread, worn, fromHoles } from './jetwounds.js';
import file from '../assets/jet.glb?url';

let model = null, noise = null;
const LAMP_OUT = { redl: -0.32, grnl: 0.32 }; // metres
const clamp = THREE.MathUtils.clamp, X = new THREE.Vector3(1, 0, 0), Q = new THREE.Quaternion();
// renderer: how rough, how metallic and how shaded it is gets packed on its card (squeeze.js), a quarter of the memory, and so are the colours of its skin
export async function loadJet(url = file, renderer = null) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); model = scene.getObjectByName('jet') ?? scene;
  model.traverse((o) => { if (o.isMesh) for (const k of ['map', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = k === 'map' ? 16 : 4; });
  const mats = new Set(); model.traverse((o) => { if (o.isMesh) mats.add(o.material); }); const was = [...new Set([...mats].map((m) => m.roughnessMap).filter(Boolean))], now = packAll(renderer, was), small = (t) => now[was.indexOf(t)] ?? t;
  for (const m of mats) if (m.name === 'skin') [m.map] = packAll(renderer, [m.map], 'color'); // the picture on its skin; those of the bays and the cockpit are seen from very close
  for (const m of mats) { m.roughnessMap = small(m.roughnessMap); m.metalnessMap = small(m.metalnessMap); m.aoMap = small(m.aoMap); }
  // Where every point is while nothing has moved. The paint, the heat and the holes go by that, so that they stay on a part when it turns
  model.updateMatrixWorld(true); const M = new THREE.Matrix4(), v = new THREE.Vector3(), out = model.matrixWorld.clone().invert();
  model.traverse((o) => { if (o.isMesh && LAMP_OUT[o.material.name]) o.geometry.translate(LAMP_OUT[o.material.name], 0, 0); }); // the glass sits on the very tip, where the light is
  model.traverse((o) => { if (!o.isMesh) return; M.multiplyMatrices(out, o.matrixWorld); const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(a, i * 3); o.geometry.setAttribute('aIn', new THREE.BufferAttribute(a, 3)); }); measure(model);
  return model;
}
export const jetReady = () => !!model;
// The doors of the weapon bays while all of them are shut, which is nearly always: one shape in place of eight
const isDoor = (o) => { for (let p = o; p; p = p.parent) if (/^(door|side)[LR][io]$/.test(p.name)) return o.isMesh && o.material.name === 'skin'; return false; };
let shut = null;
function shutDoors() { if (shut) return shut; model.updateMatrixWorld(true); const back = model.matrixWorld.clone().invert(), l = []; model.traverse((o) => { if (isDoor(o)) l.push(o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld))); }); return (shut = mergeGeometries(l)); }
export const inBay = (o) => /^bay\b/.test(o.material.name); // the insides of the weapon bays and of their doors. Blender has called their material bay.001
export const jetPaint = () => { let map = null; model?.traverse((o) => { if (o.isMesh && o.material.name === 'skin') map ??= o.material.map; }); return map; }; // the picture on its skin, for those that stand on a deck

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

// Its parts that can be shot off, in the order of the bits in the snapshot. The way to its free edge, in its own axes, and how far the stump goes that stays
const PARTS = ['ailL', 'ailR', 'flapL', 'flapR', 'stabL', 'stabR', 'rudderL', 'rudderR'], STUMP = { a: [0, 1, 0, 0.2], f: [0, 1, 0, 0.24], r: [0, 0, 1, 0.2], sL: [-1, 0, 0, 0.62], sR: [1, 0, 0, 0.62] };
const HURT = `uniform vec4 uTorn; uniform vec3 uWing; uniform vec2 uSoot; ` + WOUNDS + `
  void hurt(inout vec3 c) {
    float soot = 0.0, bare = 0.0, n = texture(uNoise, vIn * vec3(0.9, 0.9, 0.35)).r, f = texture(uNoise, vIn * vec3(2.6, 2.6, 1.6)).r;
    if (uTorn.w > 0.0) { float a = dot(vPart, uTorn.xyz); vec3 w = vPart - uTorn.xyz * a; float l = a + (texture(uNoise, w * 0.45 + 0.37).r - 0.5) * 0.6 + (texture(uNoise, w * 1.6 + 0.71).r - 0.5) * 0.2; /* it changes along the tear alone, so nothing hangs loose beyond it */ if (l > uTorn.w) discard; bare = smoothstep(uTorn.w - 0.035, uTorn.w - 0.01, l) * 0.8; soot = smoothstep(uTorn.w - 0.45, uTorn.w, l) * 0.8; }
    if (uWing.x + uWing.y + abs(uWing.z) > 0.0) { // a wing has been torn off, or this is that wing: x, y the left and the right one are gone, z which one to keep, -1 or 1
      float l = abs(vIn.x) - 2.95 - 0.10 * vIn.z + (texture(uNoise, vec3(0.37, 0.61, vIn.z * 0.13)).r - 0.5) * 1.5 + (texture(uNoise, vec3(0.83, 0.19, vIn.z * 0.55)).r - 0.5) * 0.45; /* it runs along the jet alone, so that the edge is jagged and leaves no loose crumbs */ bool flat_ = abs(vIn.y) < 0.55 && vIn.z < 6.45, cut = (vIn.x < 0.0 ? uWing.x : uWing.y) > 0.5;
      if (uWing.z != 0.0) { if (!flat_ || vIn.x * uWing.z < 0.0 || l < 0.0) discard; } else if (flat_ && cut && l > 0.0) discard;
      if (flat_ && (cut || uWing.z != 0.0)) { bare = max(bare, smoothstep(0.09, 0.02, abs(l)) * (0.25 + 0.9 * f)); soot = max(soot, smoothstep(1.0, 0.0, abs(l)) * (0.35 + 0.9 * n)); } }
    if (wounds(c, soot, bare, n, f)) return;
    float side = vIn.x < 0.0 ? uSoot.x : uSoot.y; soot = max(soot, side * smoothstep(3.6, 6.4, vIn.z) * smoothstep(1.35, 0.35, abs(abs(vIn.x) - 0.7)) * clamp(0.25 + 1.5 * n, 0.0, 1.0));
    soot = clamp(soot, 0.0, 1.0); bare = clamp(bare, 0.0, 1.0) * (1.0 - gIn); c = mix(c, vec3(0.012, 0.011, 0.010), soot * 0.9); c = mix(c, vec3(0.42, 0.43, 0.42) * (1.0 - 0.6 * soot), bare); c = mix(c, vec3(0.004), gIn); if (!gl_FrontFacing) c = vec3(0.018, 0.020, 0.018); gBare = bare; gSoot = soot;
  }`;
// What lies in the bays or under the glass is shaded in its own picture. No shadows are drawn on a jet, so the sun is dimmed here instead: `open` says how
// far it can shine in from the side that is open
const sheltered = (m, open) => { const deep = m.name === 'bay'; m.aoMap = m.roughnessMap; if (deep) m.aoMapIntensity = 0.75; const water = m.onBeforeCompile; m.onBeforeCompile = (s) => { water(s); s.uniforms.uSunIn = open;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSunIn;').replace('#include <map_fragment>', '#include <map_fragment>' + (deep ? '\ndiffuseColor.rgb *= 1.25 / (0.45 + texture2D(aoMap, vAoMapUv).r);' : '') /* the picture is shaded already: a deep bay would be black */).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= uSunIn; reflectedLight.directSpecular *= uSunIn;'); }; m.customProgramCacheKey = () => 'jetinside' + deep; };
// The canopy: a thin film of gold on clear glass. Looked at straight on it only tints what is behind it; towards its edges it turns into a mirror
const glass = (m, u) => { m.transparent = true; m.opacity = 1; m.depthWrite = false; m.color.setRGB(0.30, 0.125, 0.045); m.metalness = 1; m.roughness = 0.05; m.envMapIntensity = 1.7; const water = m.onBeforeCompile; m.onBeforeCompile = (s) => { water(s); s.uniforms.uCrack = u.uCrack; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIn; varying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = aIn;');
  // Cracks run out from two places where it was struck, joined by short arcs, and turn the glass milky close by
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vIn; uniform float uCrack; float hk(float n) { return fract(sin(n * 91.7) * 4375.5); }
    float crack(vec2 p, float reach, float id) { float r = length(p), a = atan(p.y, p.x) / 6.28318 + 0.5, n = 11.0, k = a * n, i = floor(k), px = fwidth(r) * 0.8 + 0.0015, v = 0.0; for (int j = -1; j < 2; j++) { float q = mod(i + float(j), n), at = (i + float(j) + 0.2 + 0.6 * hk(q + id)) / n + 0.012 * sin(r * 23.0 + q * 5.0) + 0.006 * sin(r * 61.0 + q), d = abs(a - at) * 6.28318 * r, far = reach * (0.35 + 0.65 * hk(q * 3.1 + id)); v = max(v, 0.8 * smoothstep(px + 0.0015, 0.0, d) * smoothstep(far, far * 0.8, r)); }
      float ring = r / 0.075, w = floor(ring + 0.5), s = step(0.45, hk(w * 7.0 + i * 3.0 + id)) * step(0.5, w); v = max(v, s * 0.6 * smoothstep(px + 0.0015, 0.0, abs(ring + 0.25 * sin(k * 3.0 + w) - w) * 0.075) * smoothstep(reach * 0.6, reach * 0.35, r)); return max(v, 0.75 * smoothstep(0.055, 0.02, r)); }`).replace('#include <opaque_fragment>', 'float rim = 1.0 - abs(dot(normal, normalize(vViewPosition))); diffuseColor.a = clamp(0.42 + 0.52 * pow(rim, 2.2) + 0.5 * max(max(outgoingLight.r, outgoingLight.g) - 0.75, 0.0), 0.0, 0.95); if (uCrack > 0.0) { float k = max(crack(vec2(atan(vIn.x, vIn.y - 0.55) * 0.5 - 0.30, vIn.z + 4.75), 0.75 * uCrack, 1.0), uCrack > 0.6 ? crack(vec2(atan(vIn.x, vIn.y - 0.55) * 0.5 + 0.26, vIn.z + 5.55), 0.8 * uCrack, 4.0) : 0.0); outgoingLight = mix(outgoingLight, vec3(0.62, 0.64, 0.65) * (0.13 + 1.5 * length(outgoingLight)), k); diffuseColor.a = max(diffuseColor.a, k * 0.9); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'jetglass'; };
// The flames light up the tail from behind: a glow along both jets of fire, worked out for each point of the skin. tear: this part has been shot off, and
// only its stump is left
function skinned(src, u, hurt = false, tear = null) {
  const m = throughWater(new THREE.MeshStandardMaterial({ map: src.map, color: src.color, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, aoMap: src.aoMap ?? src.roughnessMap, roughness: src.roughness, metalness: src.metalness, side: hurt ? THREE.DoubleSide : THREE.FrontSide }));
  const water = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    water(s); Object.assign(s.uniforms, u);
    if (hurt) { s.uniforms.uNoise = { value: noise }; s.uniforms.uTorn = { value: new THREE.Vector4(...(tear ?? [0, 0, 0, 0])) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIn; varying vec3 vIn, vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = aIn; vPart = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler3D; varying vec3 vIn, vPart; uniform sampler3D uNoise;' + HURT).replace('#include <map_fragment>', '#include <map_fragment>\nhurt(diffuseColor.rgb);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (dot(gTilt, gTilt) > 0.0) normal = normalize(normal + mat3(viewMatrix) * (gTilt * mat3(uJet)));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.75, gBare) * (1.0 - max(gSoot, gIn)); roughnessFactor = mix(mix(roughnessFactor, 0.42, gBare), 0.92, max(gSoot, gIn));'); }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat4 uJet; uniform vec2 uBurn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uBurn.x + uBurn.y > 0.0) { vec3 p = (uJet * vec4(vSeaPos, 1.0)).xyz, n = normalize(mat3(uJet) * inverseTransformDirection(normal, viewMatrix)); float e = 0.0;
          for (int i = 0; i < 2; i++) { vec3 q = vec3(i == 0 ? -0.655 : 0.655, 0.02, clamp(p.z + 0.8, 7.5, 11.0)), d = q - p; float r = length(d); e += (i == 0 ? uBurn.x : uBurn.y) * max(dot(n, d) / r + 0.15, 0.0) / (0.5 + r * r) * smoothstep(5.2, 7.2, p.z); }
          totalEmissiveRadiance += e * (0.12 + diffuseColor.rgb) * vec3(3.4, 0.95, 0.16); }`);
  };
  m.customProgramCacheKey = () => (hurt ? 'jethurt' : 'jetskin'); return m;
}
// The engines from behind. Without afterburner there is no flame outside, but far down the pipe the fire behind the turbine shows: dull red at idle, orange
// at full power, never quite still, and it lights the walls less and less towards the open end. The pipe is not modelled: `deep` works out for each point
// of the plate at its mouth what would be seen through it, so it has real depth from every side. uHeat: how hot without the burner, uFire: the
// burner, left and right
const HOT = `precision highp sampler3D; varying vec3 vIn; uniform sampler3D uNoise; uniform mat4 uJet; uniform vec2 uHeat, uFire; uniform float uTime;
  vec3 glowing(float t) { t = max(t, 0.0); return vec3(2.6 * pow(t, 1.6), 1.18 * pow(t, 2.3), 0.42 * pow(t, 4.2)); }`;
const PIPE = `{ float L = step(vIn.x, 0.0), heat = mix(uHeat.y, uHeat.x, L), fire = mix(uFire.y, uFire.x, L); vec3 d = normalize(vIn - (uJet * vec4(cameraPosition, 1.0)).xyz), q = vec3(vIn.x - mix(0.655, -0.655, L), vIn.y - 0.04, 0.0);
    float D = 2.0, tx = ((d.x > 0.0 ? 0.48 : -0.48) - q.x) / d.x, ty = ((d.y > 0.0 ? 0.46 : -0.46) - q.y) / d.y, tz = D / max(-d.z, 1e-3), t = min(tz, min(tx, ty)); vec3 h = q + d * t; float down = clamp(-h.z / D, 0.0, 1.0), T;
    float lick = textureLod(uNoise, vec3(h.xy * 0.75 + L * 0.37, uTime * 0.9), 0.0).r * 0.6 + textureLod(uNoise, vec3(h.xy * 2.1 + 0.4, uTime * 2.3 + L), 0.0).r * 0.4; lick = smoothstep(0.30, 0.70, lick);
    if (t == tz) { float r = length(h.xy) / 0.46, a = atan(h.y, h.x), cone = smoothstep(0.36, 0.30, r), bars = max(smoothstep(0.045, 0.02, abs(r - 0.56)), smoothstep(0.045, 0.02, abs(r - 0.82))); bars = max(bars, smoothstep(0.10, 0.04, abs(sin(a * 6.0)) * r) * step(0.33, r) * step(r, 0.84)); // the cone behind the turbine, and the rings that hold the burner's flame
      T = heat * (0.42 + 0.85 * lick) * (1.0 - 0.55 * bars) * (1.0 - 0.50 * cone) * mix(1.0, 0.45, smoothstep(0.92, 1.1, r)) + fire * (0.85 + 0.5 * lick - 0.25 * bars); }
    else { float w = t == tx ? h.y : h.x, run = textureLod(uNoise, vec3(w * 0.8 + L, t == tx ? 0.2 : 0.7, h.z * 0.22 - uTime * 1.6), 0.0).r, seam = smoothstep(0.03, 0.0, abs(fract(-h.z * 2.5) - 0.5) - 0.44);
      T = (heat * (0.10 + 0.62 * down * down) + fire * (0.55 + 0.5 * down)) * (0.55 + 0.95 * smoothstep(0.3, 0.7, run)) * (0.75 + 0.25 * seam); }
    totalEmissiveRadiance = glowing(T); }`;
// The insides of the flaps: scorched metal that catches the light of the fire
const LIPS = `{ float L = step(vIn.x, 0.0), heat = mix(uHeat.y, uHeat.x, L), fire = mix(uFire.y, uFire.x, L), out_ = max(vIn.z - 6.0, 0.0), run = textureLod(uNoise, vec3(vIn.x * 0.9, vIn.y * 0.7 + L, vIn.z * 0.25 - uTime * 1.6), 0.0).r, mott = textureLod(uNoise, vIn * vec3(1.7, 1.7, 0.5), 0.0).r;
    totalEmissiveRadiance = glowing((heat * 0.46 * exp(-out_ * 1.9) + fire * (0.30 + 0.62 * exp(-out_ * 1.1))) * (0.62 + 0.80 * smoothstep(0.3, 0.7, run)) * (0.75 + 0.5 * mott)); }`;
const burning = (m, u) => { const water = m.onBeforeCompile, pipe = m.name === 'throat'; m.onBeforeCompile = (s) => { water(s); Object.assign(s.uniforms, u, { uNoise: { value: noise } });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIn; varying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = aIn;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HOT).replace('#include <map_fragment>', pipe ? '' : 'diffuseColor.rgb = vec3(0.085, 0.072, 0.062) * (0.35 + 1.2 * texture(uNoise, vec3(vIn.x * 1.8, 0.6, vIn.z * 0.16)).r);').replace('#include <emissivemap_fragment>', pipe ? PIPE : LIPS); }; m.customProgramCacheKey = () => (pipe ? 'jetpipe' : 'jetlips'); };
// The nozzle flaps: scorched copper where they leave the body, then streaked grey metal, near black underneath
const scorched = (m, u) => { const water = m.onBeforeCompile; m.onBeforeCompile = (s) => { water(s); Object.assign(s.uniforms, u, { uNoise: { value: noise } });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIn; varying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = aIn;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HOT).replace('#include <map_fragment>', `float zig = abs(fract(vIn.x * 2.6) - 0.5) * 0.16, along = vIn.z + zig, soot = texture(uNoise, vec3(vIn.x * 1.6, 0.3, vIn.z * 0.16)).r;
    float grain = texture(uNoise, vec3(vIn.x * 5.0, 0.8, vIn.z * 0.6)).r, seam = min(abs(along - 6.20), min(abs(along - 6.48), abs(along - 6.86))), side = abs(abs(vIn.x) - 0.655), rib = min(abs(side - 0.16), abs(side - 0.33));
    vec3 metal = mix(vec3(0.165, 0.140, 0.115), vec3(0.128, 0.088, 0.064), smoothstep(6.18, 6.22, along)); metal = mix(metal, vec3(0.132, 0.124, 0.114), smoothstep(6.46, 6.50, along)); metal = mix(metal, vec3(0.085, 0.080, 0.075), smoothstep(6.84, 6.88, along) * 0.6);
    metal *= (0.80 + 0.4 * grain) * (1.0 - 0.62 * smoothstep(0.014, 0.004, seam)) * (1.0 - 0.45 * smoothstep(0.010, 0.003, rib) * step(vIn.z, 7.1)); vec2 bolt = vec2(fract(vIn.x * 16.0) - 0.5, (seam - 0.035) * 16.0); metal *= 1.0 - 0.45 * smoothstep(0.17, 0.10, length(bolt));
    diffuseColor.rgb = metal * (0.45 + 1.1 * soot) * mix(1.0, 0.55, smoothstep(6.95, 7.35, vIn.z)) * (vIn.y < 0.0 ? 0.42 : 1.0);`).replace('#include <emissivemap_fragment>', `if (vIn.z > 5.9 && abs(abs(vIn.x) - 0.655) < 0.490 && abs(normalize(cross(dFdx(vIn), dFdy(vIn))).x) > 0.8) ${LIPS}`); }; m.customProgramCacheKey = () => 'jetburnt'; };
// Torn strips, loose sheets and cables: they shake in the wind, the more the further from where they hold on
const loose = (u) => { const m = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, metalness: 0.35 })), water = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { water(s); s.uniforms.uBeat = u.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWave; uniform float uBeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aWave.z * aWave.x * aWave.x * (sin(uBeat * 47.0 + aWave.y - aWave.x * 3.4) + 0.5 * sin(uBeat * 81.0 + aWave.y * 2.3 - aWave.x * 5.0)); transformed.x += aWave.z * aWave.x * 0.35 * sin(uBeat * 38.0 + aWave.y * 3.1 - aWave.x * 2.0);'); };
  m.customProgramCacheKey = () => 'jetloose'; return m; };
const MARCH = `varying vec3 vP; varying vec3 vC; void main() { vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BOX = `precision highp sampler3D; varying vec3 vP; varying vec3 vC; uniform vec3 uA, uB; uniform sampler3D uNoise; uniform float uTime, uK, uSeed, uDim;
  float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec2 span(vec3 o, vec3 d) { vec3 a = (uA - o) / d, b = (uB - o) / d, l = min(a, b), h = max(a, b); return vec2(max(max(l.x, l.y), max(l.z, 0.0)), min(h.x, min(h.y, h.z))); }`;
// uDry: a short soft tongue inside the flaps at full power without the burner, with none of the bright knots
// uShield: from the flame's own directions into those of a raised blast deflector, uPlate: how far up that reaches, how far to each side, where its face is, and
// whether there is one (blastshield.js). Fire doesn't go through it, can't be seen through it, and spreads over it and up
const FLAME = BOX + `uniform float uDry, uOpen, uLip; uniform mat4 uShield; uniform vec4 uPlate;
  void main() {
    vec3 d = normalize(vP - vC), sum = vec3(0.0); vec2 s = span(vC, d); if (s.y <= s.x) discard;
    float L = min(uB.z, 11.5) * (0.45 + 0.55 * max(uK, uDry)), st = (s.y - s.x) / 26.0, t = s.x + st * hash(gl_FragCoord.xy);
    float lt = (uLip - vC.z) / d.z; vec2 way = abs(vC.xy + d.xy * lt); bool shut = way.x > 0.52 || way.y > 0.175 + (uOpen - 0.88) * 1.46; // what is still between the flaps shows only through their opening
    vec3 so = vec3(0.0, 1e3, 0.0), sd = vec3(0.0), hitAt = vec3(0.0); float behind = -1.0, left = 0.0; bool hid = false;
    if (uPlate.w > 0.5) {
      so = (uShield * vec4(vC, 1.0)).xyz; sd = (uShield * vec4(d, 0.0)).xyz; behind = (uPlate.z - so.y) / sd.y; vec3 w = so + sd * behind; hid = so.y < uPlate.z && behind > 0.0 && w.x < 0.0 && w.x > -uPlate.x && abs(w.z) < uPlate.y;
      vec3 ao = (uShield * vec4(0.0, 0.0, 0.0, 1.0)).xyz, ad = (uShield * vec4(0.0, 0.0, 1.0, 0.0)).xyz; float h = (uPlate.z - ao.y) / ad.y; hitAt = ao + ad * h; left = h > 0.0 ? smoothstep(14.5, 6.5, h) : 0.0;
    }
    float across = 1.0 - d.z * d.z; // from the side it swells up out of the nozzle, and doesn't start at a line
    for (int i = 0; i < 26; i++, t += st) {
      if (hid && t > behind) break; vec3 p = vC + d * t; if (p.z < uLip && (shut || lt > t)) continue;
      if (uPlate.w > 0.5 && so.y + sd.y * t < uPlate.z) continue;
      float z = p.z / L; if (z > 1.0 || z < 0.0) continue;
      float n = textureLod(uNoise, vec3(p.x * 0.55 + uSeed, p.y * 0.55, p.z * 0.16 - uTime * 3.1), 0.0).r - 0.5, n2 = textureLod(uNoise, vec3(p.x * 1.7, p.y * 1.7 + uSeed, p.z * 0.5 - uTime * 7.0), 0.0).r - 0.5;
      vec2 q = p.xy + vec2(n, n2) * mix(0.34, 0.22, uDry) * z; float w = mix(0.47, 0.34, smoothstep(0.0, 0.5, z)) + 0.10 * z, h = mix(0.25, 0.33, smoothstep(0.0, 0.3, z)) + 0.08 * z; h *= uOpen;
      float r = length(vec2(q.x / w, q.y / h)), cell = p.z / 1.32 - 0.12, k = mix(0.5 + 0.5 * cos(6.2832 * cell), 0.35, uDry), pinch = mix(1.0, 0.74, k * (1.0 - z));
      float body = exp(-pow(r / 0.92, 4.0) * 1.6), core = exp(-pow(r / (0.62 * pinch + 0.08), 2.0) * 1.4) * mix(0.30, 1.0, pow(k, 1.6)), fade = pow(1.0 - z, 1.5) * smoothstep(0.0, 0.015, z) * mix(1.0, smoothstep(uLip, uLip + 0.55, p.z - abs(n2) * 0.3), across);
      vec3 rim = mix(vec3(1.0, 0.36, 0.10), vec3(0.42, 0.20, 0.50), smoothstep(0.05, 0.62, z)), hot = mix(mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.80, 0.42), smoothstep(0.15, 0.8, uK)), vec3(1.0, 0.52, 0.56), smoothstep(0.08, 0.6, z));
      sum += st * fade * (rim * body * (0.85 + n2) * 0.95 + hot * core * (1.0 + n * 0.8) * 7.5 * exp(-z * 1.6));
    }
    if (uPlate.w > 0.5 && so.y > uPlate.z && behind > 0.0 && left > 0.0) { // what is left of it when it gets there lies thinly on the plates, and is driven up them
      vec3 w = so + sd * behind; float up = hitAt.x - w.x, side = w.z - hitAt.z, m = textureLod(uNoise, vec3(side * 0.42 + uSeed, up * 0.30 - uTime * 2.6, 0.3), 0.0).r - 0.5, m2 = textureLod(uNoise, vec3(side * 1.3, up * 0.8 - uTime * 5.0, uSeed), 0.0).r - 0.5;
      float a = pow(abs(side) / (0.75 + 0.42 * max(up, 0.0)), 2.0) + pow(up > 0.0 ? up / 2.3 : -up / 0.8, 2.0), sheet = smoothstep(1.5, 0.0, a + m * 1.5 + m2 * 0.9) * step(w.x, 0.0) * smoothstep(-uPlate.x, -uPlate.x + 0.6, w.x) * min(0.3 / max(abs(sd.y), 0.2), 1.0);
      sum += sheet * left * mix(vec3(0.95, 0.42, 0.20), vec3(1.0, 0.66, 0.42), exp(-a * 3.0)) * (0.9 + 1.2 * exp(-a * 2.5)); }
    gl_FragColor = vec4(sum * uK * uDim, 0.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// Fire out of a hole in flight: it fills the hole, is laid flat by the wind and drawn out into tongues that tear off
const TORCH = BOX + `uniform float uWide;
  float N(vec3 q) { return textureLod(uNoise, q, 0.0).r; }
  void main() { vec3 d = normalize(vP - vC), sum = vec3(0.0); vec2 s = span(vC, d); if (s.y <= s.x) discard; float L = uB.z * (0.55 + 0.45 * uK), st = (s.y - s.x) / 28.0, t = s.x + st * hash(gl_FragCoord.xy);
    for (int i = 0; i < 28; i++, t += st) { vec3 p = vC + d * t; float z = (p.z + 0.35 * uWide) / L; if (z <= 0.0 || z >= 1.0) continue; float n = N(vec3(p.x * 0.42 + uSeed, p.y * 0.42, p.z * 0.13 - uTime * 2.3)) - 0.5, m = N(vec3(p.x * 1.15, p.y * 1.15 + uSeed, p.z * 0.36 - uTime * 5.1)) - 0.5, f = N(vec3(p.x * 2.7 + uSeed, p.y * 2.7, p.z * 0.8 - uTime * 9.0)) - 0.5;
      vec2 q = vec2(p.x + (n * 1.6 + m * 0.5) * z * 1.4, p.y - 0.02 - 0.34 * z - m * 0.5 * z); vec2 w = vec2(uWide * mix(0.62, 0.42, z) + 0.05, mix(0.13, 0.36, smoothstep(0.0, 0.45, z)) * (0.6 + 0.5 * uWide)); float r = length(q / w), k = smoothstep(1.15, 0.10, r + (n * 1.6 + m * 1.6 + f * 0.9) * (0.35 + 1.5 * z)) * smoothstep(0.0, 0.05, z) * pow(1.0 - z, 0.9);
      sum += st * k * mix(vec3(1.0, 0.20, 0.018), vec3(1.0, 0.60, 0.17), smoothstep(0.25, 0.85, k)) * (0.6 + 2.2 * k); }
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
    for (int i = 0; i < 30; i++, t += st) { vec3 p = vC + d * t; float a = thick(p); if (a <= 0.004) continue; float sh = exp(-(thick(p + uSun * 0.25) + thick(p + uSun * 0.7)) * 1.9), o = 1.0 - exp(-a * st * 2.5); c += clear * o * mix(uShade, uLit, sh); clear *= 1.0 - o; if (clear < 0.03) break; }
    if (clear > 0.995) discard; gl_FragColor = vec4(c, 1.0 - clear);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// Near the speed of sound the damp air round the jet turns to cloud: a wide cone from the front of the wing to just behind it, cut off sharply there by the
// shock. The jet itself hides what is behind it: worked out for a round body and a flat wing, as the cloud is drawn over the whole jet
const CONE = BOX + `uniform vec3 uSun, uLit, uShade; const float W = 7.6;
  float N(vec3 q) { return textureLod(uNoise, q, 0.0).r; }
  float thick(vec3 p) {
    vec3 s = vec3(p.x * 0.86, p.y * 1.12 - 0.15, p.z - 1.7) / W; float r = length(s.xy), k = clamp((s.z + 0.60) / 1.10, 0.0, 1.0), edge = 0.09 + 0.86 * pow(k, 0.80); vec2 way = s.xy / max(r, 0.05);
    float streak = N(vec3(way * 0.55, p.z * 0.018 - uTime * 2.6) + uSeed) - 0.5, rag = N(vec3(way * 1.9, p.z * 0.05 - uTime * 5.0)) - 0.5, fine = N(vec3(p.xy * 0.22, p.z * 0.10 - uTime * 9.0)) - 0.5;
    float in_ = (edge - r + 0.12 * streak * k + 0.06 * fine) / 0.24, back = 0.46 + 0.10 * streak + 0.07 * rag - 0.10 * r;
    float skin = smoothstep(-0.02, 0.22, in_) * (0.10 + 0.90 * exp(-max(in_ - 0.2, 0.0) * 2.0)), cut = smoothstep(back + 0.05, back - 0.05, s.z) * smoothstep(0.02, 0.30, k);
    return skin * cut * (0.02 + 0.30 * k * k) * smoothstep(0.05, 0.95, 0.40 + 2.1 * streak + 1.3 * rag + 0.7 * fine + 0.10 * uK); }
  void main() {
    vec3 d = normalize(vP - vC); vec2 s = span(vC, d);
    vec2 R = vec2(1.0 / 1.75, 1.0 / 0.72), o2 = vC.xy * R, d2 = d.xy * R; float A = dot(d2, d2), B = dot(o2, d2), Q = B * B - A * (dot(o2, o2) - 1.0); if (Q > 0.0) { float h = (-B - sqrt(Q)) / A, z = vC.z + d.z * h; if (h > 0.0 && z > -5.5 && z < 7.2) s.y = min(s.y, h); }
    float h = (0.12 - vC.y) / d.y; vec3 w = vC + d * h; float o = max(abs(w.x) - 2.1, 0.0); if (h > 0.0 && o < 4.6 && w.z > o * 0.87 - 0.95 && w.z < 6.28 - 0.28 * o) s.y = min(s.y, h);
    if (s.y <= s.x) discard; float st = (s.y - s.x) / 26.0, t = s.x + st * hash(gl_FragCoord.xy), clear = 1.0; vec3 c = vec3(0.0);
    for (int i = 0; i < 26; i++, t += st) { vec3 p = vC + d * t; float a = thick(p); if (a <= 0.004) continue; float sh = exp(-(thick(p + uSun * 0.8) + thick(p + uSun * 2.0)) * 4.5), e = 1.0 - exp(-a * st * uK * 1.7); c += clear * e * mix(uShade, uLit, sh); clear *= 1.0 - e; if (clear < 0.03) break; }
    if (clear > 0.995) discard; float cover = 1.0 - clear; gl_FragColor = vec4(c / cover * 1.12, cover); // its own colour goes to the screen's scale first, or thin cloud comes out glaring white
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= cover;
  }`;
let boxes = null;
const box = (a, b) => { const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
const TAIL = [0, 0.1, 6.2, 0.8, 0]; // a jet that falls burns from its engines too
const TO = [[-1.1, -0.25, -0.9], [1.1, 1.35, 5.6]], FL = [[-1.0, -0.9, 0], [1.0, 0.9, 11.5]], SP = [[-2.6, -1.3, 0], [2.6, 3.2, 13.5]] /* where it spreads over a deflector */, VA = [[1.15, 0.10, -3.9], [6.5, 1.75, 8.2]], CO = [[-8.8, -6.6, -3.0], [8.8, 7.0, 6.6]];

export const jetLight = { sun: new THREE.Vector3(0.3, 0.8, 0.4), lit: new THREE.Color(0.60, 0.63, 0.69), shade: new THREE.Color(0.20, 0.25, 0.33) }; // the day's light on the vapour

// Where each weapon hangs, from the middle of its bay: [x, y, z]. They leave in this order, left and right by turns
const HANG = { radar: [[-0.21, -0.04, -0.28], [0.21, 0.02, 0.28]], ship: [[0, 0.02, 0]], bomb: [[0, 0.03, 0]], nuke: [[0, 0.03, 0]], sdb: [[-0.2, 0, -1.0], [0.2, 0, -1.0], [-0.2, 0, 1.0], [0.2, 0, 1.0]], heat: [[0, 0.02, 0]] };
const CARGO = { air: 'radar', ship: 'ship', bomb: 'bomb', sdb: 'sdb', nuke: 'nuke' };

// arm(kind): a new copy of a weapon at its true size, or nothing. Without it the bays are empty
export function jetView(arm = null) {
  if (!model) return null;
  noise ??= clouds(); boxes ??= { flame: box(...FL), spread: box(...SP), torch: box(...TO), cone: box(...CO), right: box(...VA), left: box([-VA[1][0], VA[0][1], VA[0][2]], [-VA[0][0], VA[1][1], VA[1][2]]) };
  const g = new THREE.Group(), o = model.clone(), part = {}, point = {}, details = [], within = [], doors = [], own = []; g.rotation.order = 'YXZ'; g.add(o);
  const u = { uJet: { value: new THREE.Matrix4() }, uBurn: { value: new THREE.Vector2() }, uHeat: { value: new THREE.Vector2() }, uFire: { value: new THREE.Vector2() }, uTime: { value: 0 }, uWounds: { value: null }, uRims: { value: null }, uWoundN: { value: 0 }, uWorn: { value: 0 }, uCrack: { value: 0 }, uWing: { value: new THREE.Vector3() }, uSoot: { value: new THREE.Vector2() }, uSunBelow: { value: 0.1 }, uSunAbove: { value: 1 } }, mats = new Map();
  const panes = []; // the canopy, seen from within and from outside
  const dress = (m) => {
    if (!mats.has(m)) { let n; if (m.name === 'skin') n = skinned(m, u); else { n = m.clone(); throughWater(n); if (m.name === 'glow' || m.name === 'throat') { n.color.setScalar(0.02); n.emissive.setRGB(0, 0, 0); n.roughness = 0.95; n.envMapIntensity = 0.3; n.name = m.name; burning(n, u); glows(n); } if (m.name === 'burnt' || m.name === 'tile') scorched(n, u); if (m.name === 'gold') glass(n, u); if (m.name === 'hudglass') { n.transparent = true; n.opacity = 0.16; n.depthWrite = false; n.forceSinglePass = true; } if (m.name === 'cabin' || m.name === 'bay') sheltered(n, m.name === 'bay' ? u.uSunBelow : u.uSunAbove); } n.name = m.name; mats.set(m, n); own.push(n); }
    return mats.get(m);
  };
  o.traverse((c) => {
    if (c.name.startsWith('p_')) point[c.name.slice(2)] = c; else if (c.name && c !== o) { part[c.name] = c; c.userData = { base: c.quaternion.clone() }; }
    if (c.isMesh) { if (isDoor(c)) doors.push(c); c.material = dress(c.material); if (inBay(c)) within.push(c); if (c.material.transparent) c.renderOrder = 5.5; /* after the sea (5), which would cover it */ if (c.material.name === 'gold') panes.push(c); if (c.name !== 'lids' && !inBay(c) && !['skin', 'gold', 'burnt', 'glow', 'throat', 'cabin'].includes(c.material.name)) details.push(c); }
  });
  const closed = new THREE.Mesh(shutDoors(), doors[0].material); o.add(closed);
  // Glass seen from both sides: the far side first, then the near one, each with a material of its own. three.js would do the same with one, but look up its program again both times
  if (panes.length && panes[0].material.side === THREE.DoubleSide) {
    const far = panes[0].material, near = far.clone(); near.onBeforeCompile = far.onBeforeCompile; near.customProgramCacheKey = far.customProgramCacheKey; near.name = far.name; far.side = THREE.BackSide; near.side = THREE.FrontSide; own.push(near);
    for (const c of panes) { const n = new THREE.Mesh(c.geometry, near); n.renderOrder = c.renderOrder; c.add(n); } // made later, so drawn later
  }
  const volume = (geo, [a, b], frag, more, blend, order) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: MARCH, fragmentShader: frag, uniforms: { uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uNoise: { value: noise }, uTime: { value: 0 }, uK: { value: 0 }, uDim: { value: 0.12 }, uSeed: { value: Math.random() }, ...more }, transparent: true, depthWrite: false, side: THREE.FrontSide, ...blend }));
    m.renderOrder = order; m.visible = false; own.push(m.material); g.add(m); return m;
  };
  const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, over = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const flames = ['L', 'R'].map((s) => { const f = volume(boxes.flame, FL, FLAME, { uDry: { value: 0 }, uOpen: { value: 1 }, uLip: { value: 0 }, uShield: { value: new THREE.Matrix4() }, uPlate: { value: new THREE.Vector4() } }, add, 6.2); f.position.copy(point['nozzle' + s].position); glows(f.material); return f; });
  const torches = [0, 1, 2].map(() => { const f = volume(boxes.torch, TO, TORCH, { uWide: { value: 0.5 } }, add, 6.21); glows(f.material); return f; });
  const sun = { value: new THREE.Vector3() }, sky = { uSun: sun, uLit: { value: jetLight.lit }, uShade: { value: jetLight.shade } };
  const mist = [volume(boxes.right, VA, VAPOUR, sky, over, 6.15), volume(boxes.left, [[-VA[1][0], VA[0][1], VA[0][2]], [-VA[0][0], VA[1][1], VA[1][2]]], VAPOUR, sky, over, 6.15)];
  const cone = volume(boxes.cone, CO, CONE, sky, over, 6.16);
  let sore = null; const skin = [...mats.keys()].find((m) => m.name === 'skin');
  const upright = ['L', 'R'].map((q) => (part['rudder' + q] && new THREE.Vector3(1, 0, 0).applyQuaternion(part['rudder' + q].userData.base).y < 0 ? -1 : 1)); // which way up the axis of each rudder is
  const turn = (n, a) => { const c = part[n]; if (c) c.quaternion.copy(c.userData.base).multiply(Q.setFromAxisAngle(X, a)); };
  const E = { night: 1, thrL: 3, thrR: 3, fireL: 5, fireR: 5, vecL: 7, vecR: 7, bays: 5, side: 7, pitch: 9, roll: 9, yaw: 9, brake: 6, loadL: 7, loadR: 7, cone: 6 }, now = Object.fromEntries(Object.keys(E).map((k) => [k, 0])); let time = Math.random() * 50, lost = 0, torn = 0, bad = '', hurt_ = 0;
  // night 0..1. thr, fire: engine power without the burner, and the burner, 0..1. vec: the nozzles, 1 is all the way up, which lifts the nose. pitch, roll, yaw: what
  // the control surfaces are asked for, -1..1: nose up, right wing down, nose right. brake: 0..1. load: vapour over the wings. cone: the cloud near the speed of sound.
  // dead: engines that have stopped, 1 left, 2 right. lost: bits, see PARTS. holes: how many, [left wing, right wing, body, tail]. Whatever has an L and an R can be given once for both falls: it is going down and burns all over
  function set(s = {}, dt = 0.016) {
    time += dt; for (const k in E) { const v = s[k] ?? (/[LR]$/.test(k) ? s[k.slice(0, -1)] : undefined); if (v !== undefined) now[k] += (v - now[k]) * Math.min(1, dt * E[k]); }
    const { bays, side, pitch, roll, yaw, brake } = now, dead = s.dead ?? 0, stir = 0.012 * Math.sin(time * 9.1) * Math.sin(time * 5.3); // the computer that flies it never leaves them quite still
    u.uTime.value = time % 1000;
    for (const [i, [q, k]] of [['L', 1], ['R', -1]].entries()) { const bad_ = clamp((harm[i] - 3) / 5, 0, 1), rattle = bad_ * 0.05 * Math.sin(time * 53 + i * 2) * (0.6 + 0.4 * Math.sin(time * 17)), limp = clamp((harm[3] - 4) / 4, 0, 1);
      turn('stab' + q, clamp(-0.40 * pitch + 0.20 * roll * k + stir, -0.5, 0.5)); turn('flap' + q, clamp(0.34 * roll * k + 0.16 * Math.max(0, pitch) + 0.42 * brake, -0.5, 0.6) * (1 - 0.6 * bad_) + bad_ * 0.22 + rattle); turn('ail' + q, clamp(0.46 * roll * k - 0.10 * Math.max(0, pitch) - 0.42 * brake, -0.55, 0.55) * (1 - 0.8 * bad_) + bad_ * (i ? 0.38 : 0.30) + rattle * 1.7); // it hangs
      turn('slat' + q, -0.06 - 0.34 * Math.max(0, pitch) - 0.08 * Math.abs(roll)); turn('rudder' + q, clamp(0.48 * yaw + 0.12 * roll - 0.42 * brake * k, -0.55, 0.55) * upright[i] + limp * 0.035 * Math.sin(time * 47 + i * 3));
      // The engine: its flaps are wide open at idle, close as the power comes up and open again for the burner, and both turn together to point the jet of gas
      const sick = +(s.scars?.[12 + i] ?? 0), gasp = sick === 1 ? 0.12 : sick === 2 ? 0.55 : 0, ebb = 1 - gasp * clamp(1.4 * Math.sin(time * 6.1 + i * 4) * Math.sin(time * 14.3) * Math.sin(time * 2.7 + i) + 0.55, 0, 1); const out = dead & (1 << i), thr = out ? 0 : now['thr' + q] * ebb, fire = out ? 0 : now['fire' + q] * ebb, vec = now['vec' + q], open = out ? 0.07 : 0.10 * (1 - thr) - 0.05 * thr + fire * 0.19, a = -0.31 * vec; turn('nozT' + q, a - open); turn('nozB' + q, a + open);
      const t = time + i * 7.3, live = 1 + 0.07 * Math.sin(t * 23) * Math.sin(t * 13.7) + 0.05 * Math.sin(t * 41 + 2 * Math.sin(t * 6.1)), flick = 0.93 + 0.07 * Math.sin(t * 71) * Math.sin(t * 43), c = i ? 'y' : 'x'; // the fire is never quite steady
      u.uHeat.value[c] = out ? 0 : (0.50 + 0.40 * thr) * live * Math.min(1, now['thr' + q] * 20 + 0.25); u.uFire.value[c] = fire * flick; u.uBurn.value[c] = fire * flick * (0.45 + 0.55 * now.night);
      const f = flames[i], U = f.material.uniforms, dry = fire < 0.02, tongue = clamp((thr - 0.25) / 0.75, 0, 1), far = dry ? 0.25 : 1.0; f.visible = !!out || fire > 0.02 || tongue > 0.02; f.rotation.x = a; f.position.set(point['nozzle' + q].position.x, 0.03 - Math.sin(a) * far, 6.0 + Math.cos(a) * far);
      U.uDry.value = dry ? 1 : 0; U.uLip.value = 1.46 - far; U.uOpen.value = 0.88 + open; U.uB.value.z = dry ? 1.7 + 0.5 * tongue : FL[1][2]; U.uK.value = out ? 0.42 * (0.72 + 0.28 * Math.sin(t * 17 + 3 * Math.sin(t * 5.3))) : dry ? 0.30 * tongue * live : fire * flick; U.uTime.value = time; if (out) U.uB.value.z = 4.4; U.uDim.value = out ? 0.13 + 0.10 * now.night : dry ? 0.11 + 0.09 * now.night : (0.19 + 0.29 * now.night) * (0.12 + 0.88 * fire * fire);
    }
    for (const [n, k] of [['door', bays], ['side', side]]) for (const q of ['L', 'R']) for (const w of ['i', 'o']) turn(n + q + w, 1.62 * k * ((q === 'L') === (w === 'i') ? 1 : -1));
    const open = bays > 0.01 || side > 0.01; for (const c of within) c.visible = open; for (const c of doors) c.visible = open; closed.visible = !open; if (part.lids) part.lids.visible = !open; // nothing of the bays shows past the shut doors: a black sheet lies behind them
    cone.visible = now.cone > 0.02; cone.material.uniforms.uK.value = now.cone; cone.material.uniforms.uTime.value = time;
    if (s.lost !== undefined || s.holes || s.scars || dead) damage(s.lost ?? 0, s.scars ?? (s.holes && fromHoles(s.holes)), dead, s.id); if (s.torn) rip(s.torn);
    torches.forEach((f, i) => { const at = i === 2 ? TAIL : sores[i], falls = !!s.falls, k = falls ? 1 : i === 2 ? 0 : clamp((hurt_ - 0.70 - 0.1 * i) / 0.14, 0, 1); f.visible = !!at && k > 0.02; if (!f.visible) return; const U = f.material.uniforms; f.position.set(at[0], at[1], at[2]); f.rotation.z = at[4]; f.scale.setScalar(i === 2 ? 1.9 : falls ? 1.4 : 1); U.uWide.value = clamp(at[3], 0.3, 0.85); U.uK.value = k; U.uTime.value = time + i * 11; U.uDim.value = (1.5 + 1.1 * now.night) * (i === 2 ? 0.4 : falls ? 0.7 : 1); });
    const wet = Math.max(now.loadL, now.loadR); mist.forEach((m, i) => { const k = torn & (i ? 1 : 2) ? 0 : i ? now.loadL : now.loadR; m.visible = k > 0.04; m.material.uniforms.uK.value = k; m.material.uniforms.uTime.value = time; });
    if (s.stores !== undefined) carry(s.stores, bays > 0.02, side > 0.02);
    g.updateWorldMatrix(true, false); u.uJet.value.copy(g.matrixWorld).invert(); sun.value.copy(jetLight.sun).transformDirection(u.uJet.value);
    u.uSunBelow.value = clamp(0.12 - 1.5 * sun.value.y, 0.12, 1); u.uSunAbove.value = clamp(0.35 + 1.6 * sun.value.y, 0.12, 1); // is the sun below it, and above it?
  }
  // A raised blast deflector behind it: panel, its part, and plate, how large it is and how far it is up, 0..1. Or nothing
  function shield(panel = null, { long, half, face } = {}) {
    for (const f of flames) { const U = f.material.uniforms, on = !!panel && f.visible && U.uDry.value < 0.5; f.geometry = on ? boxes.spread : boxes.flame; U.uA.value.set(...(on ? SP : FL)[0]); U.uB.value.x = (on ? SP : FL)[1][0]; U.uB.value.y = (on ? SP : FL)[1][1]; if (on) U.uB.value.z = SP[1][2]; U.uPlate.value.set(long ?? 0, half ?? 0, face ?? 0, on ? 1 : 0); if (on) U.uShield.value.copy(panel.matrixWorld).invert().multiply(f.matrixWorld); }
  }
  // From the first hit on, its skin is drawn with a costlier program that knows holes, soot and torn edges
  let data = null, rags = null, ragged = null, marks = '', list = [], sores = []; const harm = [0, 0, 0, 0]; own.push({ dispose() { data?.dispose(); rags?.geometry.dispose(); } });
  function damage(bits, scars, dead, id = 1) {
    const key = `${bits} ${scars ?? ''} ${dead} ${torn}`; if (key === bad || key === '0  0 0') return; bad = key;
    if (!sore) { sore = skinned(skin, u, true); sore.name = 'skin'; own.push(sore); o.traverse((c) => { if (c.isMesh && c.material.name === 'skin') c.material = sore; }); }
    if (!data) { data = woundData(); u.uWounds.value = data.at; u.uRims.value = data.rim; ragged = loose(u); own.push(ragged); }
    const now_ = (scars ?? '').slice(0, 12) + (scars?.[15] ?? ''); u.uSoot.value.set(dead & 1 ? 1 : 0, dead & 2 ? 1 : 0); if (marks !== now_ + torn) { marks = now_ + torn; list = wounds(spread(scars ?? '', id), id); data.fill(list); u.uWoundN.value = list.length; hurt_ = worn(scars ?? ''); u.uWorn.value = clamp((hurt_ - 0.25) / 0.6, 0, 1) + clamp((hurt_ - 0.8) * 2.5, 0, 0.25);
      sores = worst(list).filter((w) => !(torn & (w[0] < 0 ? 1 : 2)) || Math.abs(w[0]) < 2.4); for (let i = 0; i < 4; i++) harm[i] = +(now_[i] || 0) + +(now_[i + 4] || 0) + +(now_[i + 8] || 0); u.uCrack.value = clamp(Math.max((harm[2] - 4) / 6, (hurt_ - 0.7) / 0.25), 0, 1); /* the canopy cracks */
      if (!rags) { rags = new THREE.Mesh(new THREE.BufferGeometry(), ragged); g.add(rags); details.push(rags); } rags.geometry.dispose(); rags.geometry = (tatters(list, (w) => (torn & (w.x < 0 ? 1 : 2) && w.area < 2 && Math.abs(w.x) > 2.6))); }
    for (const [i, name] of PARTS.entries()) if (bits & (1 << i) && !(lost & (1 << i)) && part[name]) { const m = skinned(skin, u, true, STUMP[name.startsWith('stab') ? 's' + name[4] : name[0]]); own.push(m); part[name].traverse((c) => { if (c.isMesh) c.material = m; }); }
    lost |= bits;
  }
  // A wing is gone, 1 the left one, 2 the right one: a ragged stump stays
  const ofWing = (q) => ['ail', 'flap', 'slat'].map((n) => part[n + q]).filter(Boolean);
  // Whatever is fixed to a wing outside the tear and is not its skin, such as the lamp glass at the tip, goes with it
  const gone = new Set(); // what went with a wing stays out of sight, also when the details are switched on again
  const fixed = (side) => { const list = []; part.hull?.traverse((c) => { const a = c.isMesh && c.material !== sore && c.material.name !== 'skin' && c.geometry.attributes.aIn; if (!a) return; for (let i = 0; i < a.count; i++) if (a.getX(i) * (side ? 1 : -1) < 4.2) return; list.push(c); }); return list; };
  function rip(bits) { if (torn === bits) return; torn = bits; if (!sore) damage(0, '', 4); u.uWing.value.set(bits & 1, bits & 2 ? 1 : 0, 0); for (const [i, q] of ['L', 'R'].entries()) if (bits & (1 << i)) for (const c of [...ofWing(q), ...fixed(i)]) { c.visible = false; gone.add(c); } }
  // That wing by itself, to fall into the sea. Ask before set() is told that it is gone. side: 0 left, 1 right
  function wing(side) {
    if (torn & (1 << side) || !part.hull) return null; const k = side ? 1 : -1, w = new THREE.Group(), in_ = new THREE.Group(), m = skinned(skin, { ...u, uWing: { value: new THREE.Vector3(0, 0, k) }, uBurn: { value: new THREE.Vector2() } }, true), to = new THREE.Matrix4(); own.push(m); in_.position.set(-4.4 * k, -0.05, -2.6); w.add(in_); g.updateMatrixWorld(true); to.copy(g.matrixWorld).invert();
    for (const p of [part.hull, ...ofWing(side ? 'R' : 'L')]) p.traverse((c) => { if (!c.isMesh || c.material.name !== 'skin' && c.material !== sore && !own.includes(c.material)) return; if (p === part.hull && c.material !== sore && c.material.name !== 'skin') return; const n = new THREE.Mesh(c.geometry, m); n.matrixAutoUpdate = false; n.matrix.multiplyMatrices(to, c.matrixWorld); in_.add(n); });
    for (const c of fixed(side)) { const m = c.material.clone(); m.color.multiplyScalar(0.3); m.emissive?.setScalar(0); m.onBeforeCompile = c.material.onBeforeCompile; m.customProgramCacheKey = c.material.customProgramCacheKey; own.push(m); const n = new THREE.Mesh(c.geometry, m); n.matrixAutoUpdate = false; n.matrix.multiplyMatrices(to, c.matrixWorld); in_.add(n); } // its lamp, out
    return { o: w, at: g.localToWorld(new THREE.Vector3(4.4 * k, 0.05, 2.6)) };
  }
  // A part as it was, to be thrown clear when it is shot off. Ask before set() is told that it is gone
  function shed(i) { const c = part[PARTS[i]]; if (!c || lost & (1 << i)) return null; const p = c.clone(); p.position.set(0, 0, 0); return { o: p, from: c }; }
  // What is still in the bays is hung there the first time a door opens, and goes one by one
  const racks = {}; let hung = null;
  function rack(kind) {
    if (racks[kind] || !arm) return racks[kind]; const list = (racks[kind] = []);
    for (const at of HANG[kind]) for (const q of ['L', 'R']) { const w = arm(kind); if (!w) continue; w.position.copy(point[(kind === 'heat' ? 'side' : 'bay') + q].position).add({ x: at[0] * (q === 'L' ? 1 : -1), y: at[1], z: at[2] }); w.visible = false; g.add(w); list.push(w); }
    return list;
  }
  function carry(stores, open, side) {
    const kind = stores && CARGO[stores.kind]; if (hung !== kind) { for (const w of racks[hung] ?? []) w.visible = false; hung = kind; }
    if (kind && (open || racks[kind])) rack(kind)?.forEach((w, i, l) => { w.visible = open && i >= l.length - stores.left; });
    if (stores && (side || racks.heat)) rack('heat')?.forEach((w, i, l) => { w.visible = side && i >= l.length - stores.heat; });
  }
  set({}, 0);
  return { g, part, point, set, shield, shed, wing, get sores() { return sores; }, details: { get visible() { return details[0].visible; }, set visible(v) { for (const d of details) d.visible = v && !gone.has(d); } }, dispose() { g.removeFromParent(); for (const m of own) m.dispose(); } };
}
