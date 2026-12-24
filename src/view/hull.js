// The hull's paint and plating, with everything that can happen to it: holes and dents where weapons
// hit, crumpling when the sea crushes it, and the clean break when it comes apart.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { SCAN, ICBM, ROCKETS } from '../sim/constants.js';

export const HULL_RADIUS = 5.6, MAX_SCARS = 6;

// Cross-section radius along the hull; z from -55 (bow) to 55 (stern)
export function radiusAt(z) {
  if (z < -39) { const t = (z + 39) / 16; return HULL_RADIUS * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.3)); }
  if (z < 17) return HULL_RADIUS;
  const t = (z - 17) / 38;
  return HULL_RADIUS * (1 - 0.82 * t ** 1.75);
}
// A point on the hull (angle 0 is the top, growing to starboard), lifted by `h`
export function hullPoint(z, a, h = 0, out = new THREE.Vector3()) {
  const r = radiusAt(z) + h;
  return out.set(Math.sin(a) * r, Math.cos(a) * r, z);
}

const COMMON = /* glsl */ `
  uniform vec4 uScars[${MAX_SCARS}]; uniform float uCrush, uBurn; uniform vec2 uCut, uBend;
  varying vec3 vHull; varying float vBent;
  float hash3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lumps(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Distance along the hull with the ragged line of a break worked in
  float ragged(vec3 p) { return p.z + (lumps(vec3(atan(p.x, p.y) * 2.2, p.xy * 0.8)) - 0.5) * 6.0 + (lumps(p * 1.9) - 0.5) * 1.6; }`;

// The SeaScan's door slides back under the skin: the front of the opening clears first. uPort: 0 shut, 1 open
const D = [Math.sin(SCAN.out), 0, -Math.cos(SCAN.out)], v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const PORT = /* glsl */ `
  if (uPort > 0.0 && vHull.x > 0.0 && vHull.z < -44.0) {
    vec3 q = vHull - ${v3([SCAN.tube.x, SCAN.tube.y, SCAN.tube.z])}; float s = dot(q, ${v3(D)});
    if (length(q - ${v3(D)} * s) < ${SCAN.bore.toFixed(3)} && s > 9.0 - 6.6 * uPort) discard;
  }`;

// The ballistic missile bays go through the skin, the casing on top and the rooms inside. The doors hide them.
const BAYS = /* glsl */ `if (vHull.y > 4.4 && min(${ICBM.bays.map((z) => `length(vHull.xz - vec2(0.0, ${z.toFixed(3)}))`).join(', ')}) < ${ICBM.bore.toFixed(3)}) discard; if (vHull.y > 2.75 && abs(vHull.x) < 1.4 && abs(vHull.z - ${ROCKETS.z.toFixed(2)}) < 2.75) discard;`;

export const WHOLE = [-99, 99];
export const bendAt = (z, z0, amount) => -amount * (Math.sqrt((z - z0) ** 2 + 9) - 3); // how far a breaking back moves up or down

// `share` gives a second material the damage of the first. `parts`: the merged fittings, with colours of their own,
// or 'inside' for the interior, which is lit by its own lamps and by whatever is burning
export function hullMaterial(options, share, parts = false) {
  const mat = throughWater(new THREE.MeshStandardMaterial({ ...options, side: THREE.DoubleSide }));
  const u = share ?? { uScars: { value: Array.from({ length: MAX_SCARS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCrush: { value: 0 }, uBurn: { value: 0 }, uCut: { value: new THREE.Vector2(...WHOLE) }, uBend: { value: new THREE.Vector2() }, uPort: { value: 0 } };
  mat.defines.OWN_LIGHT = parts === 'inside' ? '0.55' : '0.3';
  if (parts === 'inside') mat.defines.INSIDE = 1;
  const water = mat.onBeforeCompile;
  mat.userData.damage = u;
  mat.customProgramCacheKey = () => `hull ${parts}`;
  mat.onBeforeCompile = (s) => {
    water(s);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}`).replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vHull = position; vBent = 0.0;
      vec3 inward = -vec3(position.xy, 0.0) / max(length(position.xy), 0.01);
      for (int i = 0; i < ${MAX_SCARS}; i++) {
        vec4 s = uScars[i]; if (s.w <= 0.0) continue;
        float k = exp(-pow(distance(position, s.xyz) / (s.w * 1.05), 2.0));
        transformed += inward * s.w * 0.36 * k * (0.7 + 0.6 * lumps(position * 0.9)); vBent += k;
      }
      if (uCrush > 0.0) { // the hull folds in from amidships towards both ends
        float a = atan(position.x, position.y), here = clamp(uCrush * 2.0 - abs(position.z + 4.0) / 55.0, 0.0, 1.0);
        here = here * here * (3.0 - 2.0 * here);
        float fold = abs(sin(a * 2.5 + position.z * 0.16 + sin(position.z * 0.41) * 1.3)), ring = abs(sin(position.z * 0.55 + sin(a * 3.0) * 0.9));
        transformed.xy *= 1.0 - here * (0.2 + 0.38 * fold + 0.24 * ring * (0.5 + lumps(position * 0.5)));
        transformed.z *= 1.0 - 0.16 * uCrush; vBent += here;
      }
      if (uBend.y != 0.0) transformed.y -= uBend.y * (sqrt((position.z - uBend.x) * (position.z - uBend.x) + 9.0) - 3.0);`);
    if (parts) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShine; varying float vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vShine = aShine;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.34, min(1.0, vShine));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.8, vShine > 1.5 ? 0.0 : vShine);');
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\nuniform float uTime, uPort; float inside = 0.0, torn = 0.0, scorch = 0.0;`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        ${parts ? '' : PORT} ${BAYS}
        float broken = 0.0; if (uCut.x > -90.0 || uCut.y < 90.0) { float at = ragged(vHull), room = min(at - uCut.x, uCut.y - at); if (room < 0.0) discard; broken = 1.0 - smoothstep(0.0, 9.0, room); torn = 1.0 - smoothstep(0.1, 0.4, room); scorch = 0.9 * (1.0 - smoothstep(0.6, 4.5, room)); }
        float rough = lumps(vHull * 1.7) * 0.6 + lumps(vHull * 4.3) * 0.4, glow = 0.0, nearHole = 0.0;
        for (int i = 0; i < ${MAX_SCARS}; i++) {
          vec4 s = uScars[i]; if (s.w <= 0.0) continue;
          float d = distance(vHull, s.xyz) / s.w, edge = 0.34 + 0.34 * rough;
          if (d < edge) discard;
          nearHole = max(nearHole, 1.0 - smoothstep(edge, edge + 1.5, d));
          torn = max(torn, 1.0 - smoothstep(edge, edge + 0.07, d));
          scorch = max(scorch, (1.0 - smoothstep(0.5, 1.7 + rough * 1.3, d)));
          glow += exp(-d * 1.1) * (0.55 + 0.45 * sin(uTime * 23.0 + float(i) * 2.0) * sin(uTime * 7.3 + float(i)));
        }
        if (uCrush > 0.0) { scorch = max(scorch, uCrush * 0.35 * smoothstep(0.5, 0.75, rough)); torn = max(torn, uCrush * smoothstep(0.71, 0.76, rough) * 0.5); }
        #ifdef INSIDE
          // Daylight reaches in only as far as the opening lets it, over soot, oil and rust
          inside = 1.0; torn *= 0.25;
          float soot = lumps(vHull * vec3(0.9, 1.6, 0.9) + 7.0) * 0.6 + rough * 0.4, open = max(broken * broken, nearHole);
          diffuseColor.rgb *= vShine > 1.5 ? 1.0 : (0.1 + 0.62 * open) * mix(1.15, 0.3, smoothstep(0.35, 0.75, soot));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.r * vec3(0.75, 0.42, 0.24), 0.6 * smoothstep(0.62, 0.8, lumps(vHull * 2.6 + 3.0)) * (1.0 - vShine * 0.5));
          scorch = max(0.0, scorch * 1.25 - 0.45);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006, 0.0055, 0.005), scorch * (0.72 + 0.28 * rough));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.145, 0.135), torn * 0.8);
        if (!gl_FrontFacing && ${parts ? 'false' : 'true'}) { // looking in through a hole: frames, stringers and whatever is burning
          inside = 1.0;
          float frame = smoothstep(0.80, 0.88, abs(sin(vHull.z * 1.9))), beam = smoothstep(0.90, 0.96, abs(sin(atan(vHull.x, vHull.y) * 8.0)));
          diffuseColor.rgb = mix(vec3(0.018, 0.02, 0.021), vec3(0.11, 0.115, 0.11), max(frame, beam * 0.8));
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vBent > 0.02) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), clamp(vBent * 1.6, 0.0, 0.85)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.36, 0.09) * (glow * inside * 0.42 * (1.0 - uCrush) + uBurn * broken * (0.25 + 1.6 * inside) * (0.5 + 0.5 * lumps(vHull * 0.8 + uTime * 2.0)));'
        + (parts === 'inside' ? '\n { float on = step(1.5, vShine) * step(0.45, hash3(floor(vHull * 0.7))) * (1.0 - scorch); totalEmissiveRadiance = min(totalEmissiveRadiance, vec3(0.42, 0.15, 0.04)) * 0.4 + diffuseColor.rgb * (0.05 + 1.1 * on * (0.75 + 0.25 * sin(uTime * 31.0 + floor(vHull.z)))); }' : ''));
  };
  return mat;
}

// Plates peeled back around the hole of one hit
export function tornPlates([z, a, r], mat) {
  const pos = [], idx = [], p = new THREE.Vector3(), n = 24;
  const rnd = (i) => { const v = Math.sin(i * 91.7 + z * 12.9 + a * 78.2) * 43758.5; return v - Math.floor(v); };
  const R0 = Math.max(1, radiusAt(z)), at = (ang, rho, h) => { hullPoint(z + Math.cos(ang) * rho, a + (Math.sin(ang) * rho) / R0, h, p); pos.push(p.x, p.y, p.z); };
  for (let i = 0; i < n; i++) {
    const c = ((i + rnd(i) * 0.7) / n) * Math.PI * 2, w = 0.1 + rnd(i + 20) * 0.12, out = rnd(i + 40) < 0.4 ? 1 : -1, len = r * (0.07 + 0.17 * rnd(i + 60) ** 2), b = pos.length / 3;
    const sink = -r * 0.16; // the plating around the hole is dented in
    at(c - w, r * 0.62, sink + 0.06); at(c + w, r * 0.62, sink + 0.06);
    at(c - w * 0.8, r * (0.5 + 0.05 * rnd(i + 9)), sink + out * len * 0.35); at(c + w * 0.75, r * (0.49 + 0.06 * rnd(i + 11)), sink + out * len * 0.4);
    at(c - w * (0.5 * rnd(i + 80) - 0.1), r * (out > 0 ? 0.5 : 0.4), sink + out * len * (0.8 + 0.5 * rnd(i + 13))); at(c + w * (0.2 + 0.5 * rnd(i + 90)), r * (out > 0 ? 0.52 : 0.36), sink + out * len * (0.7 + 0.6 * rnd(i + 17)));
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
  return new THREE.Mesh(flat, mat);
}
