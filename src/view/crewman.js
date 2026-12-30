// The detailed people: one body with a real face and hands, dressed in pieces that can be put on and left off, in four levels of detail. crewmotion.js moves them.
// The shapes, the bones and the movements are in assets/people/crewman.glb and the finest shape in crewman-near.glb; tools/people in this repository makes both, and the pictures.
// Everybody is drawn together: six materials for each level, whatever anybody wears. Bones and colours lie in the picture of the crew (peoplefigure.js), so the shadows work for them too
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { throughWater } from './seabed.js';
import { BEND_HEAD, footSpot } from './peoplefigure.js';
import { crewBook, places, clear, bookData, BOOKWIDE } from './crewbook.js';
import { rigFrom } from './crewrig.js';
import farShape from '../assets/people/crewman.glb?url';
import nearShape from '../assets/people/crewman-near.glb?url';
const PICTURES = import.meta.glob('../assets/people/*.webp', { query: '?url', import: 'default', eager: true }), url = (name) => PICTURES[`../assets/people/${name}.webp`];

const LEVELS = [3, 10, 35], DYES = 5, FIRST = 64 * 3, LINES = Math.ceil((FIRST + DYES) / BOOKWIDE); // metres through a lens of 50 degrees; lines of the picture for each person
// For slower computers, should they need it one day: the finest level that is drawn (1 also leaves the large pictures away), how far each level reaches, and how often the bones move at a distance
export const DETAIL = { finest: 0, reach: 1, pace: 1 };
// What can be worn. face is always there
export const WEAR = ['hands', 'arms', 'hair', 'hair_low', 'jersey', 'trousers', 'shirt', 'vest', 'helmet', 'goggles_up', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', 'tool'];
export const DRESSED = { // who wears what. More of these make more people
  'flight deck, green': { wear: ['hair_low', 'jersey', 'trousers', 'vest', 'helmet', 'goggles_up', 'belt', 'radio', 'boots', 'gloves'], jersey: 0x2b5f3c, vest: 0x2a5238, helmet: 0x1f6a38 },
  'uniform only': { wear: ['hands', 'hair', 'hair_low', 'jersey', 'trousers', 'belt', 'boots'], jersey: 0x2b5f3c },
  'shirt and trousers': { wear: ['hands', 'arms', 'hair', 'hair_low', 'shirt', 'trousers', 'boots'] },
};
const dye = (hex, k = 2) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }; // cloth is painted in middle grey, so a colour counts twice
// o: { wear: [names], jersey, vest, helmet, skin, hair } -> what the drawing needs
export function dressed(o) {
  const has = kit.parts; let mask = 1; for (const w of o.wear) { const i = has.indexOf(w); if (i < 0) throw new Error(`Nothing called ${w} to wear`); mask += 2 ** i; }
  return { mask, dyes: [dye(o.jersey ?? 0x2f7f45), dye(o.vest ?? 0x2c6b3e), dye(o.helmet ?? 0x1f7a3c), o.skin ?? [1, 1, 1], dye(o.hair ?? 0x5b4632, 1)] };
}

let kit = null, coming = null, finer = null, again = 0; export const crewmanReady = () => !!kit, crewmanRig = () => kit?.rig, hangers = () => kit?.hang ?? [], crewmanInfo = () => kit && { levels: kit.levels.map((l) => l && Object.fromEntries(Object.entries(l).map(([k, g]) => [k, g.index.count / 3]))), parts: kit.parts, close: !!finer?.done };
const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function picture(name, color) { const im = await createImageBitmap(await (await fetch(url(name))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
function shapesOf(gltf, into) { gltf.scene.traverse((m) => { if (!m.isMesh) return; let o = m; while (!/^crewman_lod/.test(o.name)) o = o.parent; const g = new THREE.BufferGeometry(), a = m.geometry.attributes; g.setIndex(m.geometry.index); for (const [to, from] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['aBone', 'skinIndex'], ['aWeight', 'skinWeight'], ['aPart', '_part']]) g.setAttribute(to, a[from]); (into[+o.name.match(/lod(\d)/)[1]] ??= {})[m.material.name] = g; }); }
export function loadCrewman() {
  return (coming ??= (async () => {
    const maps = {}, wait = []; for (const g of ['skin', 'cloth', 'gear']) for (const k of ['color', 'normal', 'arm']) wait.push(picture(`${g}-${k}-far`, k === 'color').then((t) => { (maps[g] ??= {})[k] = t; })); wait.push(picture('hair', true).then((t) => { maps.hair = { color: t }; }), picture('eye', true).then((t) => { maps.eye = { color: t }; }));
    const [gltf] = await Promise.all([loader().loadAsync(farShape), ...wait]), extras = gltf.parser.json.extras, levels = []; shapesOf(gltf, levels); const { rig, hang } = rigFrom(gltf);
    kit = { parts: extras.parts, rig, hang, levels, maps, mats: materials(maps, rig), lines: places(LINES) };
  })().catch((e) => { coming = null; throw e; }));
}
// The finest shape and pictures, for whoever is looked at from close by. Until they are there the next level does
export function loadCrewmanClose() {
  return (finer ??= (async () => { await loadCrewman(); const got = {}, wait = []; for (const g of ['skin', 'cloth', 'gear']) for (const k of ['color', 'normal', 'arm']) if (k !== 'arm' || g === 'skin') wait.push(picture(`${g}-${k}`, k === 'color').then((t) => { (got[g] ??= {})[k] = t; })); const [gltf] = await Promise.all([loader().loadAsync(nearShape), ...wait]); shapesOf(gltf, kit.levels); for (const g in got) for (const k in got[g]) { kit.maps[g][k].dispose(); kit.maps[g][k] = got[g][k]; } for (const g of ['skin', 'cloth', 'gear']) { const m = kit.mats[g], { color, normal, arm } = kit.maps[g]; m.map = color; m.normalMap = normal; m.aoMap = m.roughnessMap = arm; } finer.done = true; for (const g of alive) g.userData.finer(); })().catch((e) => { finer = null; again = performance.now() + 30000; throw e; })); // a missing file is asked for again after half a minute, not in every picture
}
// Only what somebody here wears is drawn: for every set of clothes that is seen together, its own list of triangles, made once (while loading, for the sets crewmanWarm is told)
function worn_(shape, mask) {
  const lists = (shape.userData.lists ??= new Map()); if (!lists.has(mask)) { const from = shape.index.array, part = shape.attributes.aPart, to = new Uint32Array(from.length); let n = 0; for (let i = 0; i < from.length; i += 3) if (Math.floor(mask / 2 ** part.getX(from[i])) % 2) { to[n++] = from[i]; to[n++] = from[i + 1]; to[n++] = from[i + 2]; } lists.set(mask, new THREE.BufferAttribute(to.slice(0, n), 1)); } return lists.get(mask);
}

// ---- how skin, cloth, hair and eyes take the light
const DYED = `varying vec3 vDye; varying float vKind;`, MOVED = /* glsl */ `#include <begin_vertex>
  transformed = crewHas(aPart.x) < 0.5 ? vec3(0.0) : (crewM * vec4(transformed, 1.0)).xyz; vDye = aPart.y < 0.5 ? vec3(1.0) : crewAt(${FIRST}.0 + aPart.y - 1.0).rgb; vKind = aPart.z;`;
const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`crewman: the shader has no ${from.slice(0, 40)}`); return text.replace(from, () => to); };
function moving(m, key, fragment, extra) {
  throughWater(m); const was = m.onBeforeCompile; m.name = `crewman ${key}`; m.onBeforeCompile = (s) => { was(s); s.uniforms.uCrew = crewBook; s.vertexShader = swap(swap(swap(s.vertexShader, '#include <common>', `#include <common>\n${BEND_HEAD}${DYED}`), '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n mat4 crewM = crewTurn(); objectNormal = mat3(crewM) * objectNormal;'), '#include <begin_vertex>', MOVED); s.fragmentShader = fragment(swap(s.fragmentShader, '#include <common>', `#include <common>\n${DYED}${extra ?? ''}`)); };
  m.customProgramCacheKey = () => `crewman ${key}`; return m;
}
// The green runs the other way in these pictures than three.js expects, and blue does not hold the third part of the slope: it says which weave or skin of the material repeats there
const RELIEF = /* glsl */ `vec4 relief = texture2D( normalMap, vNormalMapUv ); vec3 mapN = vec3(relief.xy * 2.0 - 1.0, 0.0); mapN.y = -mapN.y;`;
// What a smooth surface mirrors: the light of the sky as the scene has it at this hour, and under the horizon the darker sea and deck. The border between them is what one sees moving over a lens
const MIRROR = /* glsl */ `
  vec3 mirrored(vec3 n, vec3 v, float blur) {
    #ifdef USE_ENVMAP
      vec3 r = inverseTransformDirection(reflect(-v, n), viewMatrix); float low = smoothstep(0.03 + blur, -0.02 - blur, r.y); return getIBLRadiance(v, n, 0.08 + blur) * mix(1.0 + 0.35 * smoothstep(0.55, 0.0, r.y), 0.20 + 0.10 * smoothstep(-0.2, -0.9, r.y), low);
    #else
      return vec3(0.0);
    #endif
  }`;
const WEAVE = /* glsl */ `
  // The threads themselves, too fine for the pictures: knitted, twilled, webbed or grained. They fade out before they would flicker
  vec3 weave(float kind, vec2 uv) { vec2 p = uv * 1750.0; float w = max(length(dFdx(p)), length(dFdy(p))); vec3 o = vec3(0.0); // x y: slope, z: light and shade; p in millimetres
    if (kind > 0.1 && kind < 0.3) { p *= 0.72; float f = smoothstep(0.38, 0.13, w * 0.72), a = p.x * 6.2832, b = p.y * 6.2832 + abs(fract(p.x) - 0.5) * 7.0; o = vec3(cos(a) * 0.34 + 0.12 * cos(b), 0.24 * cos(b), 0.10 * (sin(b) * 0.5 + cos(a))) * f; }
    else if (kind < 0.5 && kind >= 0.3) { p *= 1.1; float f = smoothstep(0.22, 0.09, w * 1.1), a = (p.x + p.y * 1.7) * 6.2832; o = vec3(0.20 * cos(a), 0.32 * cos(a), 0.10 * sin(a)) * f; }
    else if (kind < 0.7 && kind >= 0.5) { p *= 0.55; float f = smoothstep(0.38, 0.14, w * 0.55), a = p.x * 6.2832, b = p.y * 6.2832; o = vec3(0.35 * cos(a) * step(0.0, sin(b)), 0.35 * cos(b) * step(sin(b), 0.0), 0.10 * sin(a) * sin(b)) * f; }
    return o; }`;
function materials(maps, rig) {
  const std = (g, o = {}) => { const { color, normal, arm } = maps[g]; return new THREE.MeshStandardMaterial({ map: color, normalMap: normal, roughnessMap: arm, aoMap: arm, roughness: 1, ...o }); };
  // The shade under the arms was painted with the arms down. When one is lifted, light comes in there
  const armpit = ['l', 'r'].map((k) => { const at = (n) => [0, 1, 2].map((c) => rig.rest[rig.B[`${n}_${k}`] * 3 + c]), a = at('upperarm'), b = at('lowerarm'), v = (p) => `vec3(${p.map((e) => e.toFixed(4)).join(', ')})`; return `vOpen = max(vOpen, smoothstep(0.30, 0.13, distance(position, ${v([a[0] * 0.92, a[1] - 0.085, a[2]])})) * smoothstep(-0.65, 0.1, normalize(mat3(crewBone(${rig.B[`upperarm_${k}`]}.0)) * ${v(b.map((e, i) => e - a[i]))}).y));`; }).join('\n');
  const open = (m) => { const was = m.onBeforeCompile; m.onBeforeCompile = (s) => { was(s); s.vertexShader = swap(swap(s.vertexShader, DYED, `${DYED} varying float vOpen;`), 'vKind = aPart.z;', `vKind = aPart.z; vOpen = 0.0;\n${armpit}`); s.fragmentShader = swap(swap(s.fragmentShader, DYED, `${DYED} varying float vOpen;`), '#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace(/float ambientOcclusion = [^;]*;/, (t) => `${t} ambientOcclusion = mix(ambientOcclusion, max(ambientOcclusion, 0.8), vOpen);`)); }; return m; };
  const worn = (g) => open(moving(std(g, { side: THREE.DoubleSide }), 'worn', (f) => { f = swap(f, '#include <map_fragment>', 'diffuseColor.rgb = texture2D( map, vMapUv ).rgb; float dyed = texture2D( aoMap, vAoMapUv ).b; if (vKind > 3.5) { diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.30)); dyed = max(dyed, 0.85); } else if (vKind > 2.5) diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.070, 0.064, 0.070)); /* pale and dark cloth lie side by side in one picture: from afar neither may run into the other */ diffuseColor.rgb *= mix(vec3(1.0), vDye, dyed);'); f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = smoothstep(0.92, 0.98, texture2D( normalMap, vNormalMapUv ).b);');
    return swap(f, '#include <normal_fragment_maps>', `${RELIEF} vec3 thread = weave(relief.z, vNormalMapUv); mapN.xy += thread.xy; mapN.z = sqrt(max(0.04, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize( tbn * mapN ); diffuseColor.rgb *= 1.0 + thread.z;`); }, WEAVE));
  // Light goes into skin a little way and comes out red: the border of the shade is soft and warm, and thin parts such as ears glow when the sun is behind them
  const FLESH = THREE.ShaderChunk.lights_physical_pars_fragment, DIRECT = /reflectedLight\.directDiffuse \+= ([^;]*);/, body = FLESH.slice(FLESH.indexOf('void RE_Direct_Physical')), line = body.match(DIRECT)?.[0]; if (!line) throw new Error('crewman: no direct light in the shader');
  const soft = FLESH.replace(body, () => body.replace(line, () => `{ float bare = dot( geometryNormal, directLight.direction ); vec3 wide = vec3(0.22, 0.10, 0.07), into = clamp((vec3(bare) + wide) / (1.0 + wide), 0.0, 1.0); into = into * mix(vec3(1.0), into, wide * 1.6); float through = pow(saturate(dot(geometryViewDir, -directLight.direction)), 3.0) * 0.45 + saturate(-bare) * 0.22; irradiance = (into + vec3(1.0, 0.22, 0.10) * through * fleshThin) * directLight.color; }\n\t${line}`));
  const PORES = /* glsl */ `
  // Pores and the fine creases between them, too small for the pictures; seen from less than a metre, and gone before they would flicker. x y: slope, z: how deep in a pore
  vec2 dice(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  vec3 pores(vec2 uv) { vec2 p = uv * 900.0; float w = max(length(dFdx(p)), length(dFdy(p))), f = smoothstep(0.55, 0.16, w); if (f <= 0.0) return vec3(0.0); vec2 c = floor(p), r = p - c, g = vec2(0.0); float a = 9.0, b = 9.0, deep = 0.0; vec2 na = vec2(0.0), nb = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), h = dice(c + o), d = o + 0.15 + h * 0.7 - r; float l = dot(d, d), size = 16.0 + 22.0 * h.x, e = exp(-l * size) * smoothstep(0.1, 1.0, h.y); g += d * size * e * 0.075; deep += e; if (l < a) { b = a; nb = na; a = l; na = d; } else if (l < b) { b = l; nb = d; } }
    float edge = sqrt(b) - sqrt(a); g += normalize(nb - na + 1e-4) * smoothstep(0.22, 0.0, edge) * 0.13; return vec3(g, deep) * f; }`;
  // The skin folded away above an open eye looks down. When the lid closes it comes to the front, so there it takes the light as the front of a ball does
  const lidShade = (s) => { const at = (n) => { const b = rig.B[n], p = [0, 1, 2].map((c) => rig.rest[b * 3 + c]); return `vec3(${p.map((v) => v.toFixed(5)).join(', ')})`; }, n = (k) => `${rig.B[k]}.0`; return swap(swap(s, 'objectNormal = mat3(crewM) * objectNormal;', `objectNormal = mat3(crewM) * objectNormal; objectNormal = lidFront(objectNormal, position, ${n('lid_upper_l')}, ${at('eye_l')}); objectNormal = lidFront(objectNormal, position, ${n('lid_upper_r')}, ${at('eye_r')});`), DYED, `${DYED}
  vec3 lidFront(vec3 n, vec3 p, float lid, vec3 at) { float w = dot(aWeight, vec4(lessThan(abs(aBone - lid), vec4(0.5)))); if (w < 0.05) return n; mat3 head = mat3(crewBone(${n('head')})), turned = mat3(crewBone(lid)); float shut = smoothstep(0.03, 0.17, 1.0 - dot(head[2], turned[2]));
    vec3 ball = normalize((crewTurn() * vec4(p, 1.0)).xyz - (crewBone(${n('head')}) * vec4(at, 1.0)).xyz); return normalize(mix(n, ball, shut * smoothstep(0.06, 0.45, w))); }`); };
  const skin = moving(std('skin'), 'skin', (f) => { f = swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = 0.4;'); f = swap(f, '#include <lights_physical_pars_fragment>', `float fleshThin = 0.0;\n${soft}`); f = swap(f, '#include <map_fragment>', 'vec3 fine = pores(vMapUv); diffuseColor.rgb = texture2D( map, vMapUv ).rgb * vDye * (1.0 - 0.07 * fine.z); fleshThin = texture2D( aoMap, vAoMapUv ).b;'); return swap(f, '#include <normal_fragment_maps>', `${RELIEF} mapN.xy += fine.xy; roughnessFactor = min(1.0, roughnessFactor + 0.22 * fine.z); mapN.z = sqrt(max(0.04, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize( tbn * mapN );`); }, PORES);
  const took = skin.onBeforeCompile; skin.onBeforeCompile = (s) => { took(s); s.vertexShader = lidShade(s.vertexShader); };
  const hair = moving(new THREE.MeshStandardMaterial({ map: maps.hair.color, roughness: 0.62, alphaTest: 0.38, side: THREE.DoubleSide, alphaToCoverage: true }), 'hair', (f) => { f = swap(f, '#include <map_fragment>', 'vec4 tuft = texture2D( map, vMapUv ); vec2 dots = fwidth(vMapUv) * 1024.0; diffuseColor = vec4(tuft.rgb * vDye, tuft.a * (1.0 + 0.22 * clamp(log2(max(dots.x, dots.y)), 0.0, 5.0))); if (vKind > 0.5) { float wide = 11.0 / max(dots.x, 1e-3), near = smoothstep(0.25, 2.2, wide); diffuseColor = vec4(mix(vMapUv.x > 0.984 ? vec3(0.055, 0.030, 0.022) : vec3(0.105, 0.062, 0.040), diffuseColor.rgb, 0.75 * near), smoothstep(0.10, 0.6, wide)); }'); f = swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = 0.18;'); return swap(f, '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;'); }); // tufts are lit as the head under them, whichever side one sees
  const eye = moving(new THREE.MeshStandardMaterial({ map: maps.eye.color, roughness: 0.07 }), 'eye', (f) => { f = swap(f, '#include <map_fragment>', 'bool wet = vMapUv.x > 0.875 && vMapUv.y > 0.875, flesh = vMapUv.x < 0.125 && vMapUv.y > 0.875 || wet; diffuseColor.rgb = wet ? texture2D( map, vMapUv ).rgb * 0.62 : flesh ? texture2D( map, vMapUv ).rgb * 0.60 : texture2D( map, vMapUv ).rgb * mix(0.30, 1.0, smoothstep(0.20, 0.47, vMapUv.y)) * mix(0.6, 1.0, smoothstep(0.92, 0.66, vMapUv.y));'); f = swap(f, '#include <opaque_fragment>', 'if (!flesh) { vec2 at = (vMapUv - 0.5) * 0.024; float white = smoothstep(0.0052, 0.0064, length(at)), roof = smoothstep(-0.0046, 0.0020, at.y); outgoingLight *= mix(1.0, (0.44 + 0.50 * roof) * (1.0 - 0.30 * smoothstep(0.0060, 0.0115, abs(at.x))), white) * mix(0.62, 1.0, smoothstep(-0.0050, -0.0018, at.y)); } else if (!wet) outgoingLight = (totalDiffuse + totalSpecular * 0.35) * 0.80; else { float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); outgoingLight = (totalDiffuse * vec3(1.0, 0.94, 0.88) + totalSpecular * 0.22) * mix(0.80, 0.34, smoothstep(-0.2, 0.7, up)); } vec2 sky = (vMapUv - 0.5) * 0.024 - vec2(0.0015, -0.0019); outgoingLight += flesh ? vec3(0.0) : totalDiffuse * 0.0 + (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + vec3(0.02)) * 2.1 * (1.0 - smoothstep(0.00065, 0.00110, length(sky * vec2(1.0, 0.8)))); // the bright sky mirrored in the wet eye\n#include <opaque_fragment>'); return swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = wet ? 0.22 : flesh ? 0.35 : 0.07;'); });
  // Polycarbonate: grey with a breath of blue, 2 mm thick. Both its faces mirror, a tenth from straight ahead and nearly all along the surface; its polished edge catches light, and dust and fine scratches show where light falls on them
  const lens = moving(new THREE.MeshStandardMaterial({ color: 0x9fb0b8, roughness: 0.05, transparent: true, opacity: 1, depthWrite: false }), 'lens', (f) => { f = swap(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${MIRROR}`); return swap(f, '#include <opaque_fragment>', `vec3 toEye = normalize(vViewPosition); float slant = 1.0 - abs(dot(toEye, normal)), both = 0.30 + 0.62 * pow(slant, 4.2), edge = smoothstep(0.925, 0.965, vMapUv2.x), grime = lensDust(vMapUv2);
    vec3 shine = mirrored(normal, toEye, 0.0) * both + reflectedLight.directSpecular * 1.6 + totalDiffuse * (0.05 * grime + 0.30 * edge); float tint = 0.15 + 0.16 * slant * slant + 0.30 * edge + 0.04 * grime;
    diffuseColor.a = clamp(tint + dot(shine, vec3(0.333)) * 0.8, 0.0, 0.94); outgoingLight = (shine + vec3(0.030, 0.038, 0.044) * totalDiffuse * tint) / diffuseColor.a;\n#include <opaque_fragment>`); }, 'varying vec2 vMapUv2;\n float lensDust(vec2 u) { vec2 p = vec2(cos(u.y * 6.2832), sin(u.y * 6.2832)) * u.x; float a = sin(p.x * 41.0 + 3.0 * sin(p.y * 23.0)) * sin(p.y * 37.0 + 2.0 * sin(p.x * 31.0)), b = smoothstep(0.985, 1.0, sin(p.x * 60.0 + p.y * 210.0 + 5.0 * sin(p.x * 7.0))); return smoothstep(0.1, 1.0, a) * smoothstep(0.3, 1.0, u.x) + 0.8 * b * smoothstep(0.2, 0.9, a + 0.5); }');
  const seen = lens.onBeforeCompile; lens.onBeforeCompile = (s) => { seen(s); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec2 vMapUv2;'), '#include <begin_vertex>', '#include <begin_vertex>\n vMapUv2 = uv;'); };
  return { skin, cloth: worn('cloth'), gear: worn('gear'), hair, eye, lens };
}

// ---- drawing
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), eyeAt = new THREE.Vector3(), inv = new THREE.Matrix4(), view = new THREE.Frustum(), ball = new THREE.Sphere(), alive = new Set();
// Room for `count` people, to hang on a ship. show(list, dt, camera): each of the list is { x, y, z, h, size, wear (from dressed), body (createBody), off }, in the ship's own directions.
// The bodies are moved by whoever owns them; here they are only posed, and those far away less often
// wears: what they may wear, if that is known: then the list of triangles for it is there from the beginning
export function createCrewmen(count, wears = []) {
  if (!kit) return null; const g = new THREE.Group(), men = [], rows = new Map(), both = (a, b) => { let o = 0; for (let k = 1; k <= a || k <= b; k *= 2) if (Math.floor(a / k) % 2 || Math.floor(b / k) % 2) o += k; return o; }; let last = 0, mask = wears.reduce((a, w) => both(a, w.mask), 0); g.name = 'crewmen'; kit.lines.room(count);
  const add = (lod) => { for (const [name, shape] of Object.entries(kit.levels[lod] ?? {})) { const geo = new THREE.InstancedBufferGeometry(); geo.index = mask ? worn_(shape, mask) : shape.index; for (const [k, a] of Object.entries(shape.attributes)) geo.setAttribute(k, a); const w = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); w.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWho', w); const m = new THREE.InstancedMesh(geo, kit.mats[name], count); m.name = `crewman ${name} ${lod}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.userData = { w, lod, shape }; g.add(m); men.push(m); } };
  [0, 1, 2, 3].forEach(add); g.userData.finer = () => { if (!men.some((m) => m.userData.lod === 0)) add(0); }; g.userData.level = null; alive.add(g);
  // Under each foot, and under a knee that rests on the deck, the light is less: without it they seem to float
  const { spot, dark } = footSpot(); let spots = new THREE.InstancedMesh(spot, dark, count * 4); spots.name = 'crewman shade'; spots.frustumCulled = false; spots.renderOrder = 0.5; spots.count = 0; g.add(spots); const at4 = (p, x, z, turned, wide, long) => { const c = Math.cos(p.h), s = Math.sin(p.h), k = p.size ?? 1; m4.compose(v3.set(p.x + (x * c - z * s) * k, p.y + 0.006, p.z + (x * s + z * c) * k), q4.setFromAxisAngle(UP, -p.h + turned), one.set(wide * k, 1, long * k)); spots.setMatrixAt(spots.count++, m4); };
  const shade = (p) => { const { P, rig: { B } } = p.body; for (const s of ['l', 'r']) { const f = B[`foot_${s}`] * 3, b = B[`ball_${s}`] * 3, n = B[`calf_${s}`] * 3, up = Math.max(0, Math.min(P[f + 1] - 0.115, P[b + 1] - 0.045)), k = 1 - Math.min(1, up / 0.10); if (k > 0.02) { const dx = P[b] - P[f], dz = P[b + 2] - P[f + 2]; at4(p, P[f] + dx * 0.55, P[f + 2] + dz * 0.55, Math.atan2(-dx, -dz), 0.21 * (0.6 + 0.4 * k) * k, 0.44 * k); } const low = 1 - Math.min(1, Math.max(0, P[n + 1] - 0.10) / 0.10); if (low > 0.02) at4(p, P[n], P[n + 2], 0, 0.26 * low, 0.26 * low); } };
  const drop = () => { for (const m of men.splice(0)) { m.removeFromParent(); m.dispose(); const e = m.geometry; e.index = null; for (const k of Object.keys(e.attributes)) if (k !== 'iWho') e.deleteAttribute(k); e.dispose(); } spots.removeFromParent(); spots.dispose(); }; // the shapes themselves belong to everybody and stay
  const fit = (n) => { drop(); kit.lines.room(n - count); count = n; [0, 1, 2, 3].forEach(add); spots = new THREE.InstancedMesh(spot, dark, count * 4); Object.assign(spots, { name: 'crewman shade', frustumCulled: false, renderOrder: 0.5, count: 0 }); g.add(spots); }; // more of them than was said
  const line = (p) => { let row = rows.get(p); if (row === undefined) { row = kit.lines.take(); if (row < 0) return -1; rows.set(p, row); p.shown = -1; p.worn = null; } return row; };
  g.userData.show = (list, dt, camera) => {
    if (list.length > count) fit(Math.ceil(list.length * 1.25)); g.updateWorldMatrix(true, false); eyeAt.copy(camera.position).applyMatrix4(inv.copy(g.matrixWorld).invert()); const lens = Math.tan(((camera.fov ?? 50) * Math.PI) / 360) / 0.466; let data = bookData(); for (const m of men) m.count = 0; spots.count = 0; let any = false; view.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix ?? m4.identity(), camera.matrixWorldInverse ?? inv).multiply(g.matrixWorld));
    for (const [i, p] of list.entries()) {
      if (p.off) continue; const row = line(p); if (row < 0) continue; data = bookData(); const at = row * BOOKWIDE * 4; if (p.worn !== p.wear) { p.worn = p.wear; p.wear.dyes.forEach((c, k) => { for (let j = 0; j < 3; j++) data[at + (FIRST + k) * 4 + j] = c[j]; }); any = true; }
      const d = Math.hypot(p.x - eyeAt.x, p.y + 1 - eyeAt.y, p.z - eyeAt.z) * lens; const beyond = (i) => i < DETAIL.finest || d >= LEVELS[i] * DETAIL.reach * (p.lod === undefined ? 1 : p.lod <= i ? 1.05 : 0.95); let lod = g.userData.level ?? (beyond(2) ? 3 : beyond(1) ? 2 : beyond(0) ? 1 : 0); p.lod = lod; if (g.userData.level === null && lod < 2 && camera.projectionMatrix && !view.intersectsSphere(ball.set(v3.set(p.x, p.y + 0.9, p.z), 1.6))) lod = 2; /* behind the camera only the shadow is left of them */ if (lod === 0 && !finer?.done) { if ((g.userData.level === null || g.userData.level === 0) && performance.now() >= again) loadCrewmanClose().catch(() => {}); lod = 1; }
      if (p.wear.mask !== last) { last = p.wear.mask; mask = both(mask, last); } const every = (d < 25 ? 0 : d < 70 ? 1 / 45 : d < 160 ? 1 / 30 : 1 / 15) * DETAIL.pace; p.owe = (p.owe ?? (i % 4) / 60) + dt; if (p.shown < 0 || p.owe >= every) { p.body.pose(d < 30).write(data, at); p.owe = every ? p.owe % every : 0; p.shown = 1; any = true; } if (d < 60) shade(p);
      m4.compose(v3.set(p.x, p.y, p.z), q4.setFromAxisAngle(UP, -p.h), one.setScalar(p.size ?? 1)); for (const m of men) if (m.userData.lod === lod) { const k = m.count++; m.setMatrixAt(k, m4); m.userData.w.setXY(k, row, p.wear.mask); }
    }
    clear(rows, list, kit.lines.give); spots.visible = spots.count > 0; if (spots.visible) spots.instanceMatrix.needsUpdate = true;
    for (const m of men) { m.visible = m.count > 0; if (m.visible) { const list = worn_(m.userData.shape, mask); if (m.geometry.index !== list) m.geometry.setIndex(list); } if (m.visible) m.userData.w.needsUpdate = m.instanceMatrix.needsUpdate = true; } if (any) crewBook.value.needsUpdate = true;
  };
  g.userData.leave = (p) => { const r = rows.get(p); if (r !== undefined) { rows.delete(p); kit.lines.give(r); } };
  g.userData.dispose = () => { for (const r of rows.values()) kit.lines.give(r); rows.clear(); kit.lines.room(-count); drop(); alive.delete(g); };
  g.userData.warm = () => { for (const m of men) { m.count = 1; m.visible = true; m.setMatrixAt(0, m4.identity()); m.userData.w.setXY(0, 0, 1); } spots.count = 1; spots.visible = true; spots.setMatrixAt(0, m4.identity()); return g; };
  return g;
}
export const freeLines = () => (kit ? kit.lines.free : 0), madeLines = () => (kit ? kit.lines.made : 0);
// For the warm-up: one of each shape and material, with the triangles for each set of clothes, so that nothing is left to build once somebody comes into sight. sets: lists of what is worn together
export const crewmanWarm = (sets) => sets.map((wears) => createCrewmen(1, wears).userData.warm());
