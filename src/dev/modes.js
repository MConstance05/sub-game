// Ways of looking at how a model is made. The model keeps its own shader, so whatever bends, cuts or hides parts of it still does. Only at the end
// something else than its colour is written. Back in the normal mode every material is exactly what the game made again.
import * as THREE from 'three';
import { MODES } from './params.js';

const NUMBER = Object.fromEntries(MODES.map((m, i) => [m, i])), LINE = 99, FILL = 97, shared = { uInspect: { value: 0 }, uInspectInk: { value: new THREE.Color(0x0a0d10) } };
const patched = new Map(); // material: what it was
export const isGlow = (m) => m.glows || m.blending === THREE.AdditiveBlending || ((m.isShaderMaterial || m.isMeshBasicMaterial) && m.transparent && !m.depthWrite) || m.isSpriteMaterial || m.isPointsMaterial;

const HEAD = 'uniform float uInspect; uniform vec3 uInspectInk; varying vec2 vInspectUv; vec4 inspectInk(vec3 c) { return sRGBTransferOETF(vec4(c, 1.0)); }\n';
const LIT = /* glsl */ `
  if (uInspect > 0.5 && uInspect < 2.5) { diffuseColor = vec4(vec3(0.42), 1.0); roughnessFactor = 0.62; metalnessFactor = 0.0; totalEmissiveRadiance = vec3(0.0); if (uInspect > 1.5) normal = nonPerturbedNormal; }
`;
NUMBER.fill = FILL; const is = (name) => `abs(uInspect - ${NUMBER[name]}.0) < 0.5`;
const COMMON = /* glsl */ `
  if (${is('fill')}) gl_FragColor = vec4(vec3(0.7 + 0.25 * shadeOf()), 1.0);
  else if (${is('silhouette')} || uInspect > 98.0) gl_FragColor = inspectInk(uInspectInk);
  else if (${is('uv')}) { vec2 q = floor(vInspectUv * 32.0), big = floor(vInspectUv * 4.0); float dark = mod(q.x + q.y, 2.0); vec3 hue = 0.5 + 0.5 * cos(6.2832 * (hashOf(big) + vec3(0.0, 0.33, 0.67))); gl_FragColor = vec4(mix(hue * 0.45, hue * 0.7 + 0.3, dark), 1.0); }
  else if (${is('faces')}) gl_FragColor = gl_FrontFacing ? vec4(vec3(0.42) + 0.3 * shadeOf(), 1.0) : vec4(0.95, 0.12, 0.1, 1.0);`;
const STANDARD = /* glsl */ `
  else if (${is('normals')}) gl_FragColor = vec4(transformDirectionByInverseViewMatrix(normal, viewMatrix) * 0.5 + 0.5, 1.0);
  else if (${is('colour')}) gl_FragColor = inspectInk(diffuseColor.rgb);
  else if (${is('roughness')}) gl_FragColor = vec4(vec3(roughnessFactor), 1.0);
  else if (${is('metalness')}) gl_FragColor = vec4(vec3(metalnessFactor), 1.0);
  else if (${is('relief')}) { vec3 d = normal - nonPerturbedNormal; gl_FragColor = vec4(vec3(0.5) + d * 1.5, 1.0); }
  else if (${is('glow')}) gl_FragColor = inspectInk(totalEmissiveRadiance);
  else if (${is('ao')}) {
    #ifdef USE_AOMAP
      gl_FragColor = vec4(vec3(ambientOcclusion), 1.0);
    #else
      gl_FragColor = vec4(1.0);
    #endif
  }`;
const PLAIN = '\n  else if (uInspect > 2.5 && uInspect != 4.0) gl_FragColor = vec4(vec3(0.5), 1.0);';
const TOOLS = 'float hashOf(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n#ifdef INSPECT_LIT\nfloat shadeOf() { return 0.5 + 0.5 * normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).z; }\n#else\nfloat shadeOf() { return 0.5; }\n#endif\n';
const beforeMain = (s, add) => s.replace(/void\s+main\s*\(\s*(void)?\s*\)/, (m) => `${add}\n${m}`), atEnd = (s, add) => { const i = s.lastIndexOf('}'); return `${s.slice(0, i)}${add}\n}`; };

function patch(m) {
  if (patched.has(m)) return; const old = { onBeforeCompile: m.onBeforeCompile, key: m.customProgramCacheKey, side: m.side, wireframe: m.wireframe, transparent: m.transparent, polygonOffset: m.polygonOffset, f: m.polygonOffsetFactor, u: m.polygonOffsetUnits }, name = m.customProgramCacheKey(), lit = !!m.isMeshStandardMaterial; patched.set(m, old);
  m.onBeforeCompile = function (s, r) {
    old.onBeforeCompile.call(this, s, r); Object.assign(s.uniforms, shared); s.vertexShader = atEnd(beforeMain(s.vertexShader, 'varying vec2 vInspectUv;'), m.isRawShaderMaterial ? '\n  vInspectUv = vec2(0.0);' : '\n  vInspectUv = uv;');
    let f = s.fragmentShader; if (lit) f = f.replace('#include <lights_physical_fragment>', `${LIT}\n#include <lights_physical_fragment>`); s.fragmentShader = atEnd(beforeMain(f, (lit ? '#define INSPECT_LIT\n' : '') + HEAD + TOOLS), COMMON + (lit ? STANDARD : PLAIN));
  };
  m.customProgramCacheKey = () => `${name}|inspect`; m.needsUpdate = true;
}
const free = (m, old) => { m.onBeforeCompile = old.onBeforeCompile; if (Object.hasOwn(m, 'customProgramCacheKey')) { delete m.customProgramCacheKey; if (m.customProgramCacheKey !== old.key) m.customProgramCacheKey = old.key; } Object.assign(m, { side: old.side, wireframe: old.wireframe, transparent: old.transparent, polygonOffset: old.polygonOffset, polygonOffsetFactor: old.f, polygonOffsetUnits: old.u }); m.needsUpdate = true; for (const k in shared) if (m.uniforms) delete m.uniforms[k]; };

const solid = (o, to) => o.traverse((c) => { if (c.isMesh) for (const m of [c.material].flat()) if (m && !isGlow(m)) to(m); });
let last = 'normal';
// Called before every picture, as a model may take other materials when it is hit
export function dress(o, mode) {
  if (mode !== last) { if (mode !== 'normal' && !['faces', 'wire', 'edges'].some((m) => m === last || m === mode)) last = mode; else undress(); last = mode; } if (mode === 'normal' || !o) return;
  shared.uInspect.value = mode === 'edges' ? 0 : mode === 'wire' ? FILL : NUMBER[mode];
  solid(o, (m) => { patch(m); if (mode === 'faces' && m.side !== THREE.DoubleSide) { m.side = THREE.DoubleSide; m.needsUpdate = true; } if (mode === 'edges' || mode === 'wire') { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; } });
}
export function undress() { for (const [m, old] of patched) free(m, old); patched.clear(); last = 'normal'; shared.uInspect.value = 0; }
// A second drawing over the first, of the edges only
export function edges(o, draw) { shared.uInspect.value = LINE; solid(o, (m) => { m.wireframe = true; }); try { draw(); } finally { solid(o, (m) => { m.wireframe = false; }); shared.uInspect.value = 0; } }
