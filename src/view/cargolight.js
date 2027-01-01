// The container ship at night: what her lamps light on herself. How bright each place round the ship is gets worked out once, while loading, into a
// coarse picture of the room round her, as for the aircraft carrier (shiplight.js), but read in the ship's own metres by her own materials only. So it
// costs one look-up however many lamps there are, any number of ships can have it, and it breaks and sinks with them. By day it does nothing
import * as THREE from 'three';
import { shared } from './water.js';
import { dark, shine } from './nearlight.js';
import { lampDark } from './lamps.js';

const ROOM = { x: -21, y: 5, z: -100, w: 42, h: 42, l: 202, cell: 2, most: 4 }, NX = 21, NY = 21, NZ = 101, CELLS = NX * NY * NZ, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const CUTS = [-60, 0, 47]; // where one part of the ship's wiring ends and the next begins, from the bow to the stern
const hash = (v) => { const s = Math.sin(v * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// Does something large stand between a lamp and this place? `solid`: boxes as [x0, x1, y0, y1, z0, z1]
function hidden(a, b, solid) {
  for (const s of solid) {
    let from = 0, to = 1; for (let i = 0; i < 3 && from < to; i++) { const d = b[i] - a[i], lo = s[i * 2] + 0.9, hi = s[i * 2 + 1] - 0.9; if (Math.abs(d) < 1e-6) { if (a[i] < lo || a[i] > hi) to = -1; continue; } const p = (lo - a[i]) / d, q = (hi - a[i]) / d; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)); }
    if (from < to) return true;
  }
  return false;
}
// The colour of the light in the first half of the picture, the way it comes from in the second
export function bakeCargo(pools, solid) {
  const sum = new Float32Array(CELLS * 7), data = new Uint8Array(CELLS * 8), low = [ROOM.x, ROOM.y, ROOM.z], n = [NX, NY, NZ];
  for (const { at, aim, reach: r, k, c, tight = 1 } of pools) {
    const lo = low.map((v, i) => Math.max(0, Math.floor((at[i] - r - v) / ROOM.cell))), hi = low.map((v, i) => Math.min(n[i] - 1, Math.ceil((at[i] + r - v) / ROOM.cell)));
    for (let l = lo[2]; l <= hi[2]; l++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const p = [ROOM.x + (i + 0.5) * ROOM.cell, ROOM.y + (j + 0.5) * ROOM.cell, ROOM.z + (l + 0.5) * ROOM.cell], dx = at[0] - p[0], dy = at[1] - p[1], dz = at[2] - p[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > r * r) continue; const d = Math.sqrt(d2) + 0.01, face = aim ? -(dx * aim[0] + dy * aim[1] + dz * aim[2]) / d : 1; if (face <= 0 || hidden(at, p, solid)) continue;
      const q = d2 / (r * r), w = (k * (1 - q) ** 2 * (aim ? face ** tight : 1)) / (1 + 5 * q), o = ((l * NY + j) * NX + i) * 7, lum = w * (c[0] + c[1] + c[2]); sum[o] += w * c[0]; sum[o + 1] += w * c[1]; sum[o + 2] += w * c[2]; sum[o + 3] += (lum * dx) / d; sum[o + 4] += (lum * dy) / d; sum[o + 5] += (lum * dz) / d; sum[o + 6] += lum;
    }
  }
  for (let i = 0; i < CELLS; i++) { const o = i * 7, l = Math.max(sum[o + 6], 1e-5); for (let e = 0; e < 3; e++) { data[i * 4 + e] = 255 * Math.sqrt(clamp(sum[o + e] / ROOM.most, 0, 1)); data[(CELLS + i) * 4 + e] = 127.5 + 127.5 * clamp(sum[o + 3 + e] / l, -1, 1); } }
  const t = new THREE.Data3DTexture(data, NX, NY, NZ * 2); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const FED = /* glsl */ `uniform vec4 uFeed; uniform float uGlowK; float fed(float z) { return mix(mix(mix(uFeed.x, uFeed.y, smoothstep(${CUTS[0] - 2}.0, ${CUTS[0] + 2}.0, z)), uFeed.z, smoothstep(${CUTS[1] - 2}.0, ${CUTS[1] + 2}.0, z)), uFeed.w, smoothstep(${CUTS[2] - 2}.0, ${CUTS[2] + 2}.0, z)); }`;
const LIT = /* glsl */ `if (uGlowK > 0.0) { vec3 n_ = normalize(vShipN) * (gl_FrontFacing ? 1.0 : -1.0), q_ = (vShip + n_ - vec3(${ROOM.x}.0, ${ROOM.y}.0, ${ROOM.z}.0)) / vec3(${ROOM.w}.0, ${ROOM.h}.0, ${ROOM.l}.0); if (all(greaterThan(q_, vec3(0.0))) && all(lessThan(q_, vec3(1.0)))) {
      float z_ = clamp(q_.z, ${(1 / NZ).toFixed(5)}, ${(1 - 1 / NZ).toFixed(5)}) * 0.5; vec3 c_ = texture(uGlow3, vec3(q_.xy, z_)).rgb; if (c_.r + c_.g + c_.b > 0.01) { vec3 d_ = texture(uGlow3, vec3(q_.xy, z_ + 0.5)).rgb * 2.0 - 1.0;
      totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4, 0.4, 0.2))), 0.4) * c_ * c_ * ${ROOM.most.toFixed(1)} * fed(vShip.z) * uGlowK * smoothstep(0.0, 0.12, q_.y) * (0.35 * (1.0 - min(length(d_), 1.0)) + max(dot(n_, d_), 0.0) + 0.06) * (1.0 - 0.9 * dDark); } }
    diffuseColor.rgb *= 1.0 - 0.52 * min(uGlowK, 1.0) * smoothstep(0.12, 0.5, dot(diffuseColor.rgb, vec3(0.333))); }`; // white paint under the moon: dim enough for the lamps on it to show
// Soot on walls that are white shows every spot of a coarse pattern: here it is finer, and drawn out upwards
const SOOT = 'soot = lumpy(vShip * vec3(0.42, 0.16, 0.42)) * 0.38 + lumpy(vShip * vec3(1.7, 0.6, 1.7)) * 0.26 + lumpy(vShip * vec3(5.0, 2.2, 5.0)) * 0.20 + lumpy(vShip * 13.0) * 0.16';
// `coat`: what is painted on it, worked out for each point (GLSL, with `diffuseColor`, `vShip` and `vShipN` to hand), and `rough` for how it shines
export function cargoMaterial(mat, key, { light, coat = '', rough = '', panes = false }) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uFeed = light.power; s.uniforms.uGlowK = light.lamp; s.uniforms.uGlow3 = light.tex; s.uniforms.uNoise = shared.uNoise; if (panes) s.uniforms.uAfter = lampDark;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vShipN;${panes ? ' attribute float aPane; varying float vPane;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvShipN = normal;${panes ? ' vPane = aPane;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vShipN; uniform highp sampler3D uGlow3; ${/uniform[^;]*uNoise/.test(s.fragmentShader) ? '' : 'uniform sampler2D uNoise;'} ${FED} ${panes ? 'varying float vPane; uniform float uAfter;' : ''}\nfloat cRough = 0.0;`).replace('#include <color_fragment>', `#include <color_fragment>\n${coat}`)
      .replace('torn = 0.0, scorch = 0.0', SOOT + ', torn = 0.0, scorch = 0.0').replace('+ rough * 1.2, d)) * (under', '+ soot * 1.2, d)) * (under').replace('smoothstep(0.25, 0.75, rough) * 0.6);', 'smoothstep(0.25, 0.75, soot) * 0.6);').replace('scorch * (0.6 + 0.6 * rough)', 'scorch * (0.6 + 0.6 * soot)')
      .replace('smoothstep(0.45, 0.9, vScorch)), clamp', 'smoothstep(0.45, 0.9, vScorch)) * (0.35 + 1.1 * smoothstep(0.35, 0.95, sampledDiffuseColor.g)), clamp')
      .replace('vec3(0.13, 0.12, 0.11), torn * 0.75', 'vec3(0.045, 0.04, 0.036), torn * 0.6')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + cRough, 0.05, 1.0); ${rough}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LIT}${panes ? `\n{ vec3 warm = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.86, 0.62), step(2.0, vPane)); totalEmissiveRadiance += warm * vPane * (vPane > 2.5 ? 1.0 : 0.45 + 0.9 * texture2D(uNoise, vec2(vShip.x + vShip.z, vShip.y * 0.6) / 4.7).r) * fed(vShip.z) * uAfter * (1.0 - 0.94 * dDark); }` : ''}`);
  }; mat.customProgramCacheKey = () => 'cargo-' + key; return mat;
}

// One ship's wiring, in four parts from the bow to the stern. They flicker when something goes off, and fail one after another when she breaks or sinks
export function createPower(lamps) {
  const power = new THREE.Vector4(1, 1, 1, 1), v = new THREE.Vector3(), charge = [1, 1, 1, 1], sets = [[lamps, () => true]], MID = [-78, -30, 24, 66]; let t = 0, hits = -1, jolt = 0, sunk = 0, seed = null, mark = '';
  return { power: { value: power }, lamp: { value: 0 },
    split(more, cut) { sets[0][1] = (z) => z <= cut; sets.push([more, (z) => z > cut]); mark = ''; }, // she is in two: each half carries its own lamps
    update(o, q, dt, far) {
      const n = q.ht?.length ?? 0, dying = q.lo || q.br !== undefined; if (seed === null) { seed = ((q.i ?? 0) % 97) * 9.7; t = seed; hits = n; if (dying && q.y < -3) sunk = 60; } t += dt; if (dying) sunk += dt; if (n > hits && dt > 0) jolt = 1.8; hits = n; jolt = Math.max(0, jolt - dt); const night = dark(); this.lamp.value = night / Math.max(0.25, shared.uDusk.value.g);
      const key = `${n}|${q.ht?.at(-1)?.[2] ?? 0}|${q.br ?? ''}`; if (key !== mark) { mark = key; for (const [l, here] of sets) l.userData.keep(([x, y, z]) => here(z) && !(q.ht ?? []).some(([a, b, c, r]) => Math.hypot(x - a, (y - b) * 0.8, z - c) < r * 1.5 + 2)); }
      for (let i = 0; i < 4; i++) {
        const near = (q.ht ?? []).filter((h) => Math.abs(h[2] - MID[i]) < 26).length; let sound = 1 - 0.16 * near; if (dying) sound *= clamp(1.15 - sunk / (7 + 9 * hash(seed + i) + (q.br === undefined ? 4 : clamp(Math.abs(MID[i] - q.br) / 12, 0, 9))), 0, 1); if (jolt > 0) sound = Math.min(sound, 0.45 + 0.35 * hash(i + n)); if (q.y < -14) sound = 0; sound = clamp(sound, 0, 1);
        const bout = Math.sin(t * 0.9 + i * 2.3 + seed) + Math.sin(t * 0.37 + i * 5.1) * 0.7, off = sound > 0.97 ? 0 : hash(Math.floor(t * 13) + i * 31) < (1 - sound) * (bout > 0.2 || jolt > 0 ? 0.85 : 0.12) ? 1 : 0, want = sound <= 0.02 ? 0 : (0.3 + 0.7 * sound) * (off ? 0.12 : 1);
        charge[i] += (want - charge[i]) * Math.min(1, dt * (want < charge[i] ? 30 : 14)); power.setComponent(i, charge[i] < 0.004 ? 0 : charge[i]);
      }
      for (const [l] of sets) { l.visible = far < 3500 && q.y > -20; l.userData.power(power, CUTS); }
      if (far < 1100 && night > 0.02 && q.y > -8) { o.updateWorldMatrix(true, false); const sea = (x, y, z, hex, reach, k, p) => { if (p < 0.02) return; v.set(x, y, z).applyMatrix4(o.matrixWorld); if (v.y > 0.5) shine(v.x, v.y, v.z, hex, reach, k * p, true); }; for (const s of [-1, 1]) { sea(s * 17, 22, 55, 0xffc98a, 40, 3.4, power.w); sea(s * 16, 11, -8, 0xffc98a, 30, 1.7, power.y); } sea(0, 13, 98, 0xffd9a8, 32, 2.6, power.w); }
    } };
}
