// The shader side of wetness.js. A file of its own, because the paint needs it before anything else is there
import * as THREE from 'three';
import { lapUniforms } from './lapshader.js';

export const W = 64, ROUND = 24, UP = 8, H = ROUND + UP; // columns along the hull; rows round it (the middle one is the top) and up the sail, port in the first half and starboard in the second
export const SAIL = { fore: -22.6, aft: -9.6, foot: 6, top: 12.6, half: (z) => 1.52 * Math.sqrt(Math.max(0, Math.min(1, (z + 23.4) / 3))) * Math.min(1, Math.max(0, (-9.4 - z) / 10)) ** 0.75 }; // along z, and half its width there

const dry = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dry.needsUpdate = true;
export const wetUniforms = () => ({ uWetMap: { value: dry }, uWetOn: { value: 0 }, uSeaAt: { value: 0 }, ...lapUniforms() });
const text = ({ long, over, from, to }) => /* glsl */ `uniform sampler2D uWetMap; uniform float uWetOn, uSeaAt; // uSeaAt: how high the sea stands round this boat, in a great wave or its trough

  vec4 wetAt(vec3 h) { // damp, running, how hard
    vec2 at = h.y > ${over.toFixed(2)} && h.z > ${from.toFixed(1)} && h.z < ${to.toFixed(1)} ? vec2((h.x > 0.0 ? ${W / 2}.5 : 0.5) + clamp((h.z - ${SAIL.fore.toFixed(1)}) / ${(SAIL.aft - SAIL.fore).toFixed(1)}, 0.0, 1.0) * ${W / 2 - 1}.0, ${ROUND}.5 + clamp((h.y - ${SAIL.foot.toFixed(1)}) / ${(SAIL.top - SAIL.foot).toFixed(1)}, 0.0, 1.0) * ${UP - 1}.0)
      : vec2((h.z + ${(long / 2).toFixed(1)}) / ${long.toFixed(1)} * ${W}.0, 0.5 + (atan(h.x, h.y) / 6.2831853 + 0.5) * ${ROUND - 1}.0);
    return textureLod(uWetMap, at / vec2(${W}.0, ${H}.0), 0.0); }`;
export const GRID = { long: 112, over: 6.04, from: -23.6, to: -9.0 }; export let WET_GLSL = text(GRID); // over, from, to: where the sail begins and the hull ends
export const takeWet = (grid, sail) => { Object.assign(GRID, grid); Object.assign(SAIL, sail); WET_GLSL = text(GRID); }; // for the model of the next submarine
