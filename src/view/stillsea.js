// Where ice lies on the sea, the sea lies still. How closed the ice is comes from a small picture of the whole map (sim/icecover.js); ice.js hands it over. Everything
// that asks how high the sea stands gets its answer from here as well, in the shaders and out of them
import * as THREE from 'three';

const empty = () => { const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; }, at = new THREE.Vector4(1, 1, 40, 0); let pack = null;
export const stillUniforms = () => ({ uStillMap: { value: empty() }, uStill: { value: at } }); // uStill: half the map, points along it, metres between them, 1 where there is ice
export const LEAST = 0.03; // what is left of the waves below the ice
export const STILL_GLSL = `uniform sampler2D uStillMap; uniform vec4 uStill; float still(vec2 p) { return mix(1.0, ${LEAST}, smoothstep(0.0, 0.16, textureLod(uStillMap, ((p + uStill.x) / uStill.z + 0.5) / uStill.y, 0.0).r)); }`;
// `ice`: the cover of the map, or null. Gives back the picture for the shaders
export function keepStill(ice) {
  pack = ice; at.set(ice?.half ?? 1, ice?.m ?? 1, 40, ice ? 1 : 0); if (!ice) return empty();
  const t = new THREE.DataTexture(ice.pack, ice.m, ice.m, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function stillAt(x, z) { if (!pack) return 1; const k = Math.min(1, Math.max(0, pack.packAt(x, z) / 0.16)); return 1 + (LEAST - 1) * k * k * (3 - 2 * k); }
