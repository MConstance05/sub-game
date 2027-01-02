// The visible sea floor and islands, using the same height data the simulation collides with.
import * as THREE from 'three';
import { WORLD } from '../sim/constants.js';
import { noise2 } from '../sim/noise.js';
import { shared, MURK } from './water.js';
import { NEAR_GLSL, CARRIED_GLSL, SHADE_GLSL } from './nearshader.js';
import { SEA_SUN_GLSL } from './sealightshader.js';
import { GROUND_GLSL, RELIEF_GLSL } from './groundshader.js';
import { mapGround, createPatch, WIDE } from './ground.js';
import { ROW } from './groundshader.js';
import { createHomes } from './homes.js';
import { wantLand } from './landshade.js';
import { createPlants, groves, woods } from './plants.js';
import { BLOCK, PARTS, SIDE, PADS, natureAt } from '../sim/isles.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const LIT_NEAR = '\nif (uNear > 0 && uUnder < 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * nearLight(vSeaPos, transformDirectionByInverseViewMatrix(normal, viewMatrix)); // fires, flashes and lamps (nearlight.js)', LIT_CARRIED = '\nif (uCarried > 0 && uUnder < 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * carriedLight(vSeaPos, transformDirectionByInverseViewMatrix(normal, viewMatrix)); // the lamps of a carrier (shiplight.js)';

// Close to an explosion its light is hundreds of times that of the sun, and all became flat white: it stops at a few times the sun
const BLAST = 'getPointLightInfo( pointLight, geometryPosition, directLight );', FEW = '\n\t\tdirectLight.color /= 1.0 + max( directLight.color.r, directLight.color.g ) / 14.0;';
// The light of the sun, held back where something stands in its way, and under water bent, coloured and gathered by the waves (sealight.js)
const SUNLIT = 'getDirectionalLightInfo( directionalLight, directLight );', SHADED = THREE.ShaderChunk.lights_fragment_begin.replace(BLAST, BLAST + FEW).replace(SUNLIT, SUNLIT + '\n\t\tseaSun( directLight, vSeaPos, transformDirectionByInverseViewMatrix( normal, viewMatrix ) );');

// Tints anything below the waterline when it is seen from above, as if through water
const HAZE = /* glsl */ `  #include <fog_fragment>
  #ifdef USE_FOG
  if (uUnder < 0.5) { vec2 away = vSeaPos.xz - cameraPosition.xz; float a = dot(away, uSunAt.xz) / max(length(away) * length(uSunAt.xz), 0.001) * 0.5 + 0.5; gl_FragColor.rgb = max(gl_FragColor.rgb + uGlow * a * a * a * fogFactor, 0.0); } // distant hills fade into the colours of the evening
  #endif
`;
export const SEEN_THROUGH_WATER = /* glsl */ `
  if (uUnder < 0.5 && vSeaPos.y < 0.0) gl_FragColor.rgb = mix(vec3(0.012, 0.10, 0.17), gl_FragColor.rgb, exp(vSeaPos.y * 0.055));
${HAZE}  #ifndef OWN_LIGHT
  #define OWN_LIGHT 0.05
  #endif
  // How bright things stay with no daylight left: rock almost nothing, a hull just enough to steer by
  if (uUnder > 0.5) gl_FragColor.rgb = murk(dimmed(gl_FragColor.rgb, distance(vSeaPos, cameraPosition)) * mix(OWN_LIGHT, 1.0, max(pow(daylight(uEye.y), 0.6), lamp(vSeaPos))) * (1.0 + lamp(vSeaPos) * vec3(4.4, 1.9, 1.3)), vSeaPos, uFog);`;

// What the deep floor looks like through the surface, where its own colour is lost: this one, whatever lies there. A plain sheet shows it in place of the floor
const DEEP = 70, REACH = 700, SHALLOW = -25; // metres: at `DEEP` 2% of the colour of a thing gets up to the surface, and at most an eighth of that through it. Further off than `REACH` the sea hides all that lies in it, but what comes up to `SHALLOW` is always drawn, for the trough of a great wave
const near = ({ center: c, radius }, p, range) => (c.x - p.x) ** 2 + (c.y - p.y) ** 2 + (c.z - p.z) ** 2 < (range + radius) ** 2;
const beyond = ({ min, max }, p) => Math.hypot(Math.max(min.x - p.x, 0, p.x - max.x), Math.max(min.z - p.z, 0, p.z - max.z)) > REACH;
function deepSheet() {
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, depthWrite: false }); mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uUnder: shared.uUnder, uGlow: shared.uGlow, uSunAt: shared.uSunAt }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvSeaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; uniform float uUnder; uniform vec3 uGlow, uSunAt;').replace('#include <fog_fragment>', 'gl_FragColor.rgb = vec3(0.012, 0.10, 0.17);\n' + HAZE);
  };
  const o = new THREE.Mesh(new THREE.CircleGeometry(REACH + 600, 24).rotateX(-Math.PI / 2).deleteAttribute('normal'), mat); o.frustumCulled = false; o.renderOrder = -1; o.position.y = -100; o.visible = false; return o; // drawn first and without depth, so that it hides nothing
}

// Stone and gravel (ground.js) laid on whatever faces any way: from above and from two sides, each as much as it faces there. G: the slopes, as a direction in the world
const STONE_GLSL = /* glsl */ `uniform sampler2D uRock, uGrit;
  vec4 laid(sampler2D t, vec3 p, vec3 w, inout vec3 G, float k) {
    vec4 a = texture2D(t, p.zy), b = texture2D(t, p.xz), c = texture2D(t, p.xy); vec2 x = (a.ba - 0.5) * w.x, y = (b.ba - 0.5) * w.y, z = (c.ba - 0.5) * w.z;
    G += k * (vec3(0.0, x.x, x.y) + vec3(y.y, 0.0, y.x) + vec3(z.y, z.x, 0.0)); return a * w.x + b * w.y + c * w.z; // blue is the slope along the first of the two, alpha along the second
  }
  vec3 facing3(vec3 n) { vec3 w = pow(abs(n), vec3(5.0)); return w / (w.x + w.y + w.z); }`;

// The floor under water: sand that the current has laid in ripples, silt, gravel and shells, and layered rock where it is steep, with sediment left in its hollows. Sets c, and G, the slopes of it all
const FLOOR = /* glsl */ `
        float flatter = smoothstep(0.55, 0.88, wn.y), m2 = mix(aside(290.0, side).r, n2, flatter), m3 = mix(aside(61.0, side).r, n3, flatter), m5 = mix(aside(17.0, side).b, n5, flatter); // on a slope these too are laid on from the side, or they would smear down it
        vec3 G = vec3(0.0), W = facing3(wn), Q = wp; Q.xz += (textureLod(uNoise, wp.zx / 97.0, 4.0).rg - 0.5) * 5.0; /* a smooth bend: a finer one would pull the stone out into streaks */ float away = length(vViewPosition);
        vec4 r1 = laid(uRock, Q / 9.0, W, G, 1.0), r2 = laid(uRock, Q.zyx / 41.0 + 0.37, W, G, 0.0); vec3 rockG = G; { vec3 g2 = vec3(0.0); g2.xz = (r2.ab - 0.5) * W.y; g2.y = (r2.b - 0.5) * (1.0 - W.y); rockG += g2 * 1.3; }
        float rh = r1.r * 0.45 + r2.r * 0.55, open = r1.g * mix(0.6, 1.0, r2.g), outcrop = smoothstep(0.60, 0.72, m2 * 0.55 + n1 * 0.45) * 0.55;
        float bare = smoothstep(0.38, 0.62, smoothstep(0.95, 0.70, wn.y + (m2 - 0.5) * 0.10) * 1.05 + outcrop + (rh - 0.52) * 0.9);
        mat2 turn = mat2(0.8, 0.6, -0.6, 0.8); vec4 s1 = texture2D(uGrit, wp.xz / 4.7), s2 = texture2D(uGrit, turn * wp.xz / 17.0 + 0.4);
        float grav = smoothstep(0.50, 0.68, m3 * 0.6 + m2 * 0.4 + (1.0 - wn.y) * 1.2), fineS = smoothstep(0.35, 0.65, n1 * 0.6 + m3 * 0.4);
        vec3 bottom = mix(vec3(0.25, 0.235, 0.18), vec3(0.54, 0.49, 0.37), fineS) * (0.80 + 0.40 * m5), pebble = mix(vec3(0.10, 0.10, 0.095), vec3(0.62, 0.58, 0.49), smoothstep(0.55, 1.0, s1.g));
        float many = grav * 0.9 + 0.12, stones = smoothstep(0.50, 0.56, s1.g) * step(1.0 - many, fract(s1.g * 7.3)) , big = smoothstep(0.50, 0.56, s2.g) * grav;
        bottom = mix(bottom, mix(vec3(0.19, 0.18, 0.155), bottom, 0.45), grav); bottom = mix(bottom, pebble, stones * 0.8); bottom = mix(bottom, mix(vec3(0.12, 0.12, 0.11), vec3(0.44, 0.41, 0.35), fract(s2.g * 9.1)), big * 0.8); bottom *= mix(0.82, 1.12, s2.r);
        // Ripples, across the current, which break off, fork and lie at another angle further on
        float bend = texture2D(uNoise, wp.xz / 134.0).r * 26.0 + m3 * 5.0 + texture2D(uNoise, wp.zx / 23.0).r * 2.2, lay = smoothstep(0.46, 0.54, m2); vec2 D = lay > 0.5 ? vec2(0.86, 0.51) : vec2(0.35, 0.94);
        float q = dot(D, wp.xz) * 3.7 + bend, qw = max(fwidth(dot(D, wp.xz) * 3.7), 0.001), much = (1.0 - grav) * (1.0 - bare) * smoothstep(0.90, 0.97, wn.y) * abs(lay * 2.0 - 1.0) * smoothstep(0.30, 0.55, texture2D(uNoise, wp.zx / 181.0 + 0.6).r) * smoothstep(2.4, 0.7, qw);
        float qs = q + 0.55 * sin(q), crestS = 0.5 + 0.5 * cos(qs); bottom *= 1.0 + much * (crestS * 0.42 - 0.22);
        vec3 sandG = vec3(s1.a - 0.5, 0.0, s1.b - 0.5) * (0.35 + 0.9 * grav) + vec3(s2.a - 0.5, 0.0, s2.b - 0.5) * (0.3 + 0.7 * grav); sandG.xz -= D * sin(qs) * (1.0 + 0.55 * cos(q)) * 0.30 * much;
        vec3 crust = mix(vec3(0.085, 0.085, 0.08), vec3(0.33, 0.305, 0.26), clamp(r2.r * 0.7 + r1.r * 0.7 - 0.25 + (m3 - 0.5) * 0.5, 0.0, 1.0)); crust = mix(crust, crust * vec3(1.25, 0.95, 0.72), smoothstep(0.5, 0.7, m2) * 0.6);
        float lives = smoothstep(-150.0, -40.0, wp.y) * smoothstep(-3.0, -14.0, wp.y); crust = mix(crust, mix(vec3(0.07, 0.085, 0.045), vec3(0.20, 0.19, 0.10), m5), lives * smoothstep(0.45, 0.62, m3 * 0.5 + m2 * 0.3 + r1.r * 0.3) * 0.8); // weed and crusts of life, where there is light for it
        bottom = mix(bottom, mix(vec3(0.07, 0.08, 0.05), vec3(0.16, 0.16, 0.09), m5), lives * smoothstep(0.55, 0.70, n1 * 0.45 + m2 * 0.35 + m5 * 0.25) * 0.55);
        crust *= mix(0.42, 1.08, open); float dust = (1.0 - smoothstep(0.35, 0.62, rh)) * smoothstep(0.60, 0.90, wn.y) * 0.75; crust = mix(crust, bottom * 0.85, dust);
        vec3 c = mix(bottom * mix(1.0, 0.80, bare * 2.0 * (1.0 - bare)), crust, bare); G = mix(sandG, rockG * (1.0 - 0.6 * dust), bare) * smoothstep(420.0, 60.0, away);`;

const none4 = (n) => new THREE.BufferAttribute(new Uint8Array(n * 4).fill(128), 4, true);
// Which corners make the triangles of a block that is drawn with every `step`th place, beside neighbours drawn with `edges` (north, south, west, east). All blocks share them
const cuts = new Map();
function corners(step, edges) {
  const key = step + edges.join(''); if (cuts.has(key)) return cuts.get(key); const last = SIDE - 1, idx = [], [N, S, W, E] = edges.map((e) => Math.max(e, step)), to = (v, e) => Math.round(v / e) * e;
  const p = (i, j) => { if (j === 0) i = to(i, N); else if (j === last) i = to(i, S); if (i === 0) j = to(j, W); else if (i === last) j = to(j, E); return j * SIDE + i; }, tri = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
  for (let j = 0; j < last; j += step) for (let i = 0; i < last; i += step) { const a = p(i, j), b = p(i + step, j), c = p(i, j + step), d = p(i + step, j + step); tri(a, c, b); tri(b, c, d); }
  const all = new THREE.BufferAttribute(new Uint16Array(idx), 1); cuts.set(key, all); return all;
}
function cut(o, edges) {
  const u = o.userData, key = u.step + edges.map((e) => Math.max(e, u.step)).join(''); if (u.cut === key) return; u.cut = key; let g = u.cuts.get(key);
  if (!g) { g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aLand', 'aShore']) g.setAttribute(k, u.first.attributes[k]); g.setIndex(corners(u.step, edges)); g.boundingBox = u.first.boundingBox; g.boundingSphere = u.first.boundingSphere; u.cuts.set(key, g); }
  o.geometry = g;
}
// A block of land on the fine net. aLand: how open a place lies (dark in hollows), how trodden it is round houses, shade of woods, how dry it is. aShore: how much
// of it is sand, and how much broken stone has come down from a cliff above it
function landBlock(terrain, heights, t, a, b, mat) {
  const across = ROW * WIDE, first = Math.floor(t / ROW) * WIDE * across + (t % ROW) * WIDE, H = (i, j) => heights[first + (j + 1) * across + i + 1], step = terrain.size / PARTS, x0 = a * BLOCK * terrain.size - WORLD.half, z0 = b * BLOCK * terrain.size - WORLD.half;
  const pos = new Float32Array(SIDE * SIDE * 3), nor = new Int16Array(SIDE * SIDE * 4), land = new Uint8Array(SIDE * SIDE * 4), shore = new Uint8Array(SIDE * SIDE * 4), grains = terrain.fine.sand, like = {}, last = SIDE - 1, in_ = (v) => Math.min(last + 1, Math.max(-1, v)), squares = terrain.homes.flatMap((h) => h.parts.filter((p) => p[0] === 'quay' && p[1] > x0 - 120 && p[1] < x0 + 420 && p[2] > z0 - 120 && p[2] < z0 + 420)), near = terrain.homes.flatMap((h) => h.parts.filter((p) => PADS[p[0]] && p[1] > x0 - 30 && p[1] < x0 + 330 && p[2] > z0 - 30 && p[2] < z0 + 330));
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const k = j * SIDE + i, x = x0 + i * step, z = z0 + j * step, y = H(i, j), dx = H(i - 1, j) - H(i + 1, j), dz = H(i, j - 1) - H(i, j + 1), l = Math.hypot(dx, 2 * step, dz);
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; nor[k * 4] = (dx / l) * 32767; nor[k * 4 + 1] = ((2 * step) / l) * 32767; nor[k * 4 + 2] = (dz / l) * 32767;
    const steep = l > 0 ? Math.hypot(dx, dz) / (2 * step) : 0; let fall = 0; if (y > 4 && steep > 0.28 && steep < 1.25) { const ux = -dx / (steep * 2 * step), uz = -dz / (steep * 2 * step), h = [6, 13, 21, 30].map((q) => terrain.heightAt(x + ux * q, z + uz * q)); for (let q = 0; q < 3; q++) fall = Math.max(fall, ((h[q + 1] - h[q]) / [7, 8, 9][q] - 0.95) * 2.2 * (1 - q * 0.22)); fall = Math.min(1, fall) * Math.min(1, (1.25 - steep) * 4); }
    let paved = 0; for (const [, qx, qz, deg, long, deep] of squares) { const e = (deg * Math.PI) / 180, fx = Math.sin(e), fz = -Math.cos(e), u = (qx - x) * fx + (qz - z) * fz, v = Math.abs((qz - z) * fx - (qx - x) * fz) - long / 2; paved = Math.max(paved, 1 - Math.max(0, v - 2, u - deep - 16, -6 - u) / 9); } // no sand of the beach lies about a town
    shore[k * 4] = grains[t * SIDE * SIDE + k] * (1 - Math.max(0, paved)); shore[k * 4 + 1] = 255 * Math.max(0, fall); if (y > 0) { natureAt(terrain.fine.isles, x, z, like); shore[k * 4 + 2] = 255 * like.bare; if (terrain.style === 'south') shore[k * 4 + 3] = 255 * groves(x, z, y, steep); }
    const round = (H(in_(i - 3), j) + H(in_(i + 3), j) + H(i, in_(j - 3)) + H(i, in_(j + 3))) / 4 - y; let trod = 0; for (const p of near) { const d = Math.hypot(p[1] - x, p[2] - z); trod = Math.max(trod, 1 - Math.max(0, d - PADS[p[0]][0] * 0.8) / 7); }
    land[k * 4] = 255 * Math.min(1, Math.max(0.25, 0.85 - round * 0.13)); land[k * 4 + 1] = 255 * Math.max(0, trod); land[k * 4 + 2] = 255 * (y > 3.5 ? woods(x, z, y, Math.hypot(dx, dz) / (2 * step), like.wood) : 0) * (1 - trod); land[k * 4 + 3] = 255 * Math.min(1, Math.max(0, 0.5 + 0.75 * noise2(x / 760, z / 760, 61) + 0.2 * noise2(x / 140, z / 140, 67)));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aLand', new THREE.BufferAttribute(land, 4, true)); g.setAttribute('aShore', new THREE.BufferAttribute(shore, 4, true)); g.setIndex(corners(1, [4, 4, 4, 4])); g.computeBoundingBox(); g.computeBoundingSphere();
  // How far the ground moves when only every second or fourth place is drawn: what nine in ten of them stay under
  const off = [2, 4].map((q) => { const all = []; for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { if (i % q === 0 && j % q === 0) continue; const p = Math.min(last - q, i - (i % q)), r = Math.min(last - q, j - (j % q)), u = (i - p) / q, v = (j - r) / q; all.push(Math.abs(H(i, j) - (u + v < 1 ? H(p, r) + (H(p + q, r) - H(p, r)) * u + (H(p, r + q) - H(p, r)) * v : H(p + q, r + q) + (H(p, r + q) - H(p + q, r + q)) * (1 - u) + (H(p + q, r) - H(p + q, r + q)) * (1 - v)))); } return all.sort((x, y) => x - y)[Math.floor(all.length * 0.96)]; });
  const o = new THREE.Mesh(g, mat); o.userData = { first: g, off, step: 1, cut: '', cuts: new Map() }; return o;
}

// Several blocks side by side as one thing to draw, with the places, corners and triangles each of them has at its coarsest. So the picture stays the same to the last dot
function joined(list, mat) {
  const W = BLOCK + 1, each = W * W, kinds = { position: [3, Float32Array, false], normal: [4, Int16Array, true], aLand: [4, Uint8Array, true], aShore: [4, Uint8Array, true] }, g = new THREE.BufferGeometry(), idx = [];
  for (const [name, [n, Type, whole]] of Object.entries(kinds)) { const out = new Type(list.length * each * n); list.forEach((from, q) => { const a = from.attributes[name].array, side = Math.round(Math.sqrt(a.length / n)), e = (side - 1) / BLOCK; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) for (let k = 0; k < n; k++) out[(q * each + j * W + i) * n + k] = a[(j * e * side + i * e) * n + k]; }); g.setAttribute(name, new THREE.BufferAttribute(out, n, whole)); }
  for (let q = 0; q < list.length; q++) for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) { const a = q * each + j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
}

// Rough ground hides its own glints: without this a low sun or moon behind an island paints white patches on sand and rock
const DULL = 'if (vSeaPos.y > -1.0) { material.specularF90 = 0.12 + 0.2 * wetLand; material.specularColor *= 0.45 + 0.35 * wetLand; material.specularColorBlended *= 0.45 + 0.35 * wetLand; }\n';

// Land: sand with shells and weed washed up on it, turf that is lush in hollows and dry on ridges, heather and moss, and the same rock as under water, with lichen, stains and ledges.
// What it is follows from how steep and how high the ground is, with ragged borders. Sets c, landG (slopes of the small things) and wetLand
const LAND = /* glsl */ `
        if (wp.y > -4.0) {
          float open2 = vLand.r, trod = vLand.g, wood = vLand.b, dryness = vLand.a, near1 = smoothstep(260.0, 40.0, away), rag = (n3 - 0.5) * 0.22 + (n5 - 0.5) * 0.14 + (r2.r - 0.5) * 0.16;
          // Sand
          float tide = wp.y + (n2 - 0.5) * 1.1 + (n3 - 0.5) * 0.7, shingle = smoothstep(0.56, 0.68, n2 * 0.5 + n3 * 0.5 + (1.0 - wn.y) * 1.3);
          vec3 sand = mix(vec3(0.47, 0.405, 0.30), vec3(0.66, 0.59, 0.455), n3 * 0.6 + n5 * 0.4); float south = step(0.5, uLand) * step(uLand, 1.5), west = step(1.5, uLand); sand = mix(sand, mix(vec3(0.56, 0.51, 0.42), vec3(0.78, 0.73, 0.62), n3 * 0.6 + n5 * 0.4), south); sand = mix(sand, mix(vec3(0.52, 0.47, 0.385), vec3(0.72, 0.665, 0.555), n3 * 0.6 + n5 * 0.4), west); sand *= 0.90 + 0.20 * s1.r + 0.10 * (s2.r - 0.5);
          sand = mix(sand, mix(vec3(0.20, 0.19, 0.17), vec3(0.50, 0.47, 0.41), fract(s2.g * 9.1)) * mix(0.7, 1.15, s2.r), shingle * (0.35 + 0.65 * smoothstep(0.48, 0.58, max(s1.g, s2.g))));
          float line1 = exp(-pow(abs((tide - 1.55) / 0.13), 2.0)), line2 = exp(-pow(abs((tide - 2.15) / 0.10), 2.0)) * 0.6; sand = mix(sand, vec3(0.085, 0.075, 0.045), (line1 + line2) * smoothstep(0.50, 0.66, m5 * 0.5 + n5 * 0.3 + s1.r * 0.3) * 0.8); // what the last tides left
          float wet = smoothstep(1.15, 0.35, tide); sand *= mix(vec3(1.0), vec3(0.56, 0.54, 0.53), wet);
          // Turf
          float tuft = s2.r * 0.55 + s1.r * 0.45, lush = clamp(0.80 - dryness * 0.72 + (1.0 - open2) * 0.9 + (n2 - 0.5) * 0.9 + (n3 - 0.5) * 0.5, 0.0, 1.0);
          vec3 green = mix(vec3(0.072, 0.120, 0.026), vec3(0.165, 0.232, 0.052), n5 * 0.5 + tuft * 0.5), straw = mix(vec3(0.195, 0.190, 0.072), vec3(0.315, 0.290, 0.125), n5 * 0.5 + tuft * 0.5);
          if (south > 0.5) { green = mix(vec3(0.105, 0.120, 0.042), vec3(0.205, 0.205, 0.082), n5 * 0.5 + tuft * 0.5); straw = mix(vec3(0.300, 0.245, 0.120), vec3(0.480, 0.400, 0.225), n5 * 0.5 + tuft * 0.5); lush = clamp(lush * 0.8 - 0.24, 0.0, 1.0); }
          if (west > 0.5) { green = mix(vec3(0.070, 0.112, 0.029), vec3(0.158, 0.222, 0.064), n5 * 0.5 + tuft * 0.5); lush = clamp(lush + 0.18, 0.0, 1.0); }
          vec3 turf = mix(straw, green, smoothstep(0.18, 0.72, lush + (tuft - 0.5) * 0.35));
          float heath = smoothstep(0.50, 0.60, n1 * 0.25 + m2 * 0.35 + n3 * 0.4 + dryness * 0.08 - 0.03 + 0.10 * smoothstep(40.0, 110.0, wp.y)) * smoothstep(12.0, 34.0, wp.y); turf = mix(turf, mix(mix(vec3(0.085, 0.070, 0.045), vec3(0.190, 0.135, 0.110), n5 * 0.6 + tuft * 0.4), mix(vec3(0.110, 0.115, 0.055), vec3(0.235, 0.225, 0.120), n5 * 0.6 + tuft * 0.4), south), heath * 0.8);
          turf = mix(turf, vec3(0.055, 0.060, 0.028) * (0.7 + 0.6 * n5), wood * 0.75); turf *= mix(0.72, 1.12, tuft);
          vec3 soil = mix(vec3(0.20, 0.165, 0.115), vec3(0.36, 0.31, 0.225), n5 * 0.6 + s1.r * 0.4); if (south > 0.5) soil = mix(vec3(0.290, 0.185, 0.115), vec3(0.480, 0.345, 0.225), n5 * 0.6 + s1.r * 0.4); float bed = smoothstep(0.35, 0.75, trod * 0.9 + (n5 - 0.5) * 0.9 + (n3 - 0.5) * 0.4) * 0.75; if (west > 0.5) { turf = mix(turf, mix(vec3(0.085, 0.160, 0.034), vec3(0.140, 0.235, 0.052), tuft), trod * 0.85); bed *= 1.0 - trod; } turf = mix(turf, soil, bed); // round American houses lies a lawn
          // Terraces: walls of dry stone that keep to one height along the slope, with red earth between them
          float grove = smoothstep(0.35, 0.6, vShore.w + (n5 - 0.5) * 0.25) * step(3.5, wp.y), tier = (wp.y + (n3 - 0.5) * 0.7) / 2.3, tf = fract(tier), slope_ = length(wn.xz) / max(wn.y, 0.2), wall_ = grove * smoothstep(0.34, 0.28, tf) * smoothstep(0.0, 0.04, tf) * smoothstep(0.07, 0.12, slope_) * mix(0.55, 1.0, smoothstep(0.9, 0.3, fwidth(tier)));
          turf = mix(turf, mix(soil, straw, smoothstep(0.35, 0.65, n5 * 0.5 + tuft * 0.5)) * 0.95, grove * 0.75);
          float scree = smoothstep(0.30, 0.62, vShore.y + (n3 - 0.5) * 0.7 + (n5 - 0.5) * 0.5 + (s2.r - 0.5) * 0.3) * smoothstep(0.02, 0.16, vShore.y); vec3 chips = mix(vec3(0.145, 0.130, 0.120), vec3(0.370, 0.335, 0.300), fract(s2.g * 9.1) * 0.6 + fract(s1.g * 7.3) * 0.4) * mix(0.6, 1.12, min(s2.r, s1.r) + 0.25);
          // Rock. Ledges lie almost level through the whole island
          float beds = wp.y * 0.55 + (n2 - 0.5) * 7.0 + (wp.x + wp.z) * 0.035, ledge = mix(1.0, smoothstep(0.0, 0.22, fract(beds)) * smoothstep(1.0, 0.72, fract(beds)), smoothstep(0.38, 0.62, n3 * 0.5 + m2 * 0.5) * 0.85), layer = fract(sin(floor(beds) * 12.9898) * 43758.5453);
          vec3 stone = mix(vec3(0.135, 0.128, 0.118), vec3(0.405, 0.375, 0.325), clamp(r2.r * 0.75 + r1.r * 0.65 - 0.22 + (layer - 0.5) * 0.22 + (n4 - 0.5) * 0.3, 0.0, 1.0)); stone = mix(stone, stone * vec3(1.18, 0.92, 0.72), smoothstep(0.48, 0.70, m2) * 0.55);
          stone *= mix(0.40, 1.06, open) * mix(0.72, 1.04, ledge) * mix(0.75, 1.08, crack); stone *= 1.0 - 0.28 * smoothstep(0.52, 0.72, mix(texture2D(uNoise, wp.xy * vec2(1.0, 0.09) / 15.0).r, texture2D(uNoise, wp.zy * vec2(1.0, 0.09) / 15.0).r, side)) * smoothstep(0.85, 0.55, wn.y); // what has run down it
          if (south > 0.5) { float beds2 = fract(wp.y * 0.9 + (n2 - 0.5) * 5.0 + (n3 - 0.5) * 1.2); stone = mix(vec3(0.435, 0.345, 0.240), vec3(0.830, 0.715, 0.545), clamp(r2.r * 0.7 + r1.r * 0.6 - 0.15 + (layer - 0.5) * 0.25, 0.0, 1.0)); stone = mix(stone, stone * vec3(1.12, 0.84, 0.60), smoothstep(0.50, 0.70, m2 * 0.6 + n4 * 0.4) * 0.6); stone *= mix(0.46, 1.04, open) * mix(0.84, 1.03, ledge) * mix(0.78, 1.05, crack) * mix(mix(1.0, 0.80, smoothstep(0.45, 0.62, n4)), 1.0, smoothstep(0.0, 0.16, beds2)); } // limestone
          if (west > 0.5) { stone = mix(vec3(0.235, 0.215, 0.205), vec3(0.560, 0.515, 0.480), clamp(r2.r * 0.6 + r1.r * 0.6 - 0.10 + (n4 - 0.5) * 0.3, 0.0, 1.0)); stone = mix(stone, stone * vec3(1.16, 0.93, 0.84), smoothstep(0.42, 0.66, m2) * 0.7); stone *= (0.88 + 0.24 * s2.r) * mix(0.55, 1.03, open) * mix(0.70, 1.04, crack); } // granite, pink and grey
          // Lava that has cracked into pillars as it cooled, where it stands steep
          float face_ = smoothstep(0.82, 0.62, wn.y), along = side > 0.5 ? wp.z : wp.x, pil = along / 2.1 + texture2D(uNoise, wp.zx / 37.0).r * 5.0 + texture2D(uNoise, vec2(along, wp.y * 0.3) / 19.0).g * 0.8, pw = fwidth(pil), pf = fract(pil), pid = fract(sin(floor(pil) * 78.233) * 43758.5453), sharp = face_ * smoothstep(0.45, 0.12, pw) * step(uLand, 0.5);
          float joint = smoothstep(0.0, 0.16, pf) * smoothstep(1.0, 0.84, pf), brk = smoothstep(0.03, 0.10, abs(fract(wp.y / 3.4 + pid * 5.0 + 0.15 * r1.r) - 0.5)); stone *= mix(1.0, mix(0.34, 1.0, joint) * mix(0.62, 1.0, brk) * (0.74 + 0.5 * pid), sharp * (0.55 + 0.45 * smoothstep(0.40, 0.55, n3 * 0.5 + m2 * 0.5)));
          stone *= mix(1.0, 0.70 + 0.62 * texture2D(uNoise, vec2(along / 26.0, wp.y / 210.0)).r, face_); rockG += mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), side) * (pf - 0.5) * 1.1 * sharp;
          stone = mix(stone, mix(vec3(0.30, 0.285, 0.10), vec3(0.42, 0.42, 0.36), n5), smoothstep(0.60, 0.74, m5 * 0.5 + r1.r * 0.35 + n3 * 0.2) * smoothstep(3.0, 7.0, wp.y) * 0.45); // lichen
          float splash = wp.y + (n3 - 0.5) * 2.2; stone = mix(stone, stone * 0.5 + vec3(0.20, 0.135, 0.025), smoothstep(0.50, 0.66, n5 * 0.6 + r1.r * 0.4) * smoothstep(1.9, 2.7, splash) * smoothstep(5.6, 3.4, splash) * 0.55); stone *= mix(vec3(0.34, 0.35, 0.34), vec3(1.0), smoothstep(0.7, 2.6, splash)); stone = mix(stone, mix(vec3(0.035, 0.040, 0.018), vec3(0.085, 0.085, 0.030), m5), 0.8 * smoothstep(1.3, 0.1, splash)); // dark where spray reaches, and weed at the water
          float beach = smoothstep(0.35, 0.65, vShore.x + (n3 - 0.5) * 0.5 + (n5 - 0.5) * 0.3), steepL = wn.y + rag * 0.42 + (rh - 0.52) * 0.14 - vShore.z * (0.10 + 0.55 * smoothstep(0.36, 0.56, n2 * 0.45 + n3 * 0.35 + n5 * 0.2)), rocky = smoothstep(0.775, 0.70, steepL), even = smoothstep(2.5, 3.2, wp.y) * smoothstep(0.975, 0.995, wn.y), edge_ = wp.y + ((n2 - 0.5) * 1.4 + (n3 - 0.5) * 1.4 + (n5 - 0.5) * 0.9 + (r1.r - 0.5) * 1.0) * (1.0 - 0.8 * even) + 0.5 * even, low = mix(smoothstep(1.9, 2.5, edge_), smoothstep(2.5, 3.5, edge_), beach);
          rocky = max(rocky, smoothstep(0.66, 0.74, m2 * 0.5 + n1 * 0.2 + rh * 0.4) * smoothstep(6.0, 14.0, wp.y) * 0.9); // and bare places in the turf
          // Off the beaches the sea has laid the rock bare, with shingle thrown up in its hollows and turf down to the edge
          float shelf = (1.0 - beach) * (1.0 - low); rocky = max(rocky, shelf * (1.0 - 0.9 * smoothstep(0.52, 0.66, n3 * 0.45 + n2 * 0.25 + (1.0 - rh) * 0.35) * smoothstep(0.90, 0.97, wn.y) * smoothstep(0.5, 1.1, wp.y)));
          sand = mix(mix(chips, chips * 0.5, wet), sand, beach); turf = mix(turf, chips, scree * (1.0 - 0.35 * lush));
          vec3 land = mix(sand, turf, low); landG = mix(vec3(s1.a - 0.5, 0.0, s1.b - 0.5) * (0.30 + 0.6 * shingle) + vec3(s2.a - 0.5, 0.0, s2.b - 0.5) * (0.25 + 0.7 * shingle), vec3(s2.a - 0.5, 0.0, s2.b - 0.5) * 0.9 + vec3(s1.a - 0.5, 0.0, s1.b - 0.5) * 0.5, low);
          rocky = max(rocky, south * smoothstep(0.57, 0.66, n5 * 0.35 + m5 * 0.35 + rh * 0.3 + 0.1 * slope_) * smoothstep(4.0, 8.0, wp.y) * (1.0 - grove) * (1.0 - trod) * (1.0 - wood) * 0.6); rocky *= 1.0 - grove * 0.8; // stones show everywhere in the scrub
          land = mix(land, stone, rocky); if (wall_ > 0.01) { vec2 q = vec2((abs(wn.x) > abs(wn.z) ? wp.z : wp.x) / 0.55, tf * 6.0); float row = floor(q.y), k = fract(sin(dot(vec2(floor(q.x + row * 0.5), row), vec2(12.99, 78.23))) * 43758.5); vec2 j = abs(fract(vec2(q.x + row * 0.5, q.y)) - 0.5); vec3 dry = mix(vec3(0.30, 0.265, 0.21), vec3(0.62, 0.565, 0.47), k) * mix(0.45, 1.0, smoothstep(0.5, 0.38, max(j.x, j.y))); land = mix(land, mix(vec3(0.43, 0.39, 0.315), dry, smoothstep(140.0, 30.0, away)), wall_ * 0.9); }
          landG = mix(landG, rockG * 1.25, rocky) * smoothstep(900.0, 60.0, away); wetLand = max(wet * (1.0 - low) * (1.0 - shingle * 0.5) * 0.75, rocky * smoothstep(1.6, 0.3, splash) * 0.6) * step(0.0, wp.y) * (1.0 - smoothstep(0.1, 0.9, rocky) * 0.3); landG.xz -= wn.xz / max(slope_, 0.05) * wall_ * 0.9;
          land *= mix(0.52, 1.0, smoothstep(0.30, 0.95, open2)) ;
          c = mix(c, land, smoothstep(-4.0, 0.5, wp.y));
        }`;

export function createSeabed(terrain) { // group.userData.rocks lists every boulder as [x, y, z, size]
  let n, size, data;
  const group = new THREE.Group(), ground = new THREE.Group();
  const at = (i, j) => data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];

  const floorMaterial = (close) => { const mat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }); if (close) mat.defines.CLOSE = 1;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN; varying vec4 vLand; varying vec4 vShore; attribute vec4 aLand, aShore;' + (close ? '\nvarying float vNet; varying vec2 vRel; uniform vec4 uPatchA, uPatchB; uniform sampler2D uNoise;' + GROUND_GLSL + RELIEF_GLSL : ''))
      .replace('#include <beginnormal_vertex>', close ? /* glsl */ `vNet = position.y; vec4 P = position.y > 0.5 ? uPatchB : uPatchA; vec2 at = P.xy + position.xz * P.z; vec3 g = groundSmooth(at); float flat_ = groundFlat(at), steepV = smoothstep(0.22, 0.75, length(g.yz));
        vec2 e = abs(at - uPatchB.xy) / uPatchB.w; float own = smoothstep(0.96, 0.84, max(e.x, e.y)) * smoothstep(-3.0, -8.0, flat_), lod = log2(mix(uPatchA.z, uPatchB.z, P.z == uPatchB.z ? 1.0 : smoothstep(0.6, 0.97, max(abs(at.x - P.x), abs(at.y - P.y)) / P.w))), h0 = relief(at, steepV, lod); vRel = (vec2(relief(at + vec2(1.0, 0.0), steepV, lod), relief(at + vec2(0.0, 1.0), steepV, lod)) - h0) * own; g.yz += vRel;
        vec3 lies = vec3(at.x, mix(flat_, g.x + h0, own), at.y), objectNormal = normalize(vec3(-g.y, 1.0, -g.z));` : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', close ? 'vec3 transformed = lies; vSeaPos = lies; vSeaN = objectNormal; vLand = vec4(0.85, 0.0, 0.0, 0.5); vShore = vec4(0.5, 0.0, 0.0, 0.0);' : '#include <begin_vertex>\nvSeaPos = position; vSeaN = normal; vLand = aLand; vShore = aShore;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN; varying vec4 vLand; varying vec4 vShore; uniform float uLand; uniform vec4 uPatchA, uPatchB; uniform sampler2D uNormals, uNoise;' + (close ? 'varying float vNet; varying vec2 vRel;' + GROUND_GLSL + RELIEF_GLSL : '') + ' uniform float uTime, uUnder; uniform vec3 uSun, uFog, uGlow, uSunAt;' + MURK + NEAR_GLSL + SHADE_GLSL + SEA_SUN_GLSL + STONE_GLSL)
      .replace('#include <clipping_planes_fragment>', (close ? 'if (vSeaPos.y > -1.0) discard; { vec2 o = abs(vSeaPos.xz - uPatchA.xy); if (vNet > 0.5 && max(o.x, o.y) < uPatchA.w - 2.5) discard; }\n' : 'if (uPatchB.w > 0.0 && vSeaPos.y < -2.0) { vec2 o = abs(vSeaPos.xz - uPatchB.xy); if (max(o.x, o.y) < uPatchB.w * 0.985) discard; }\n') + 'if (uUnder > 0.5 && seen(vSeaPos) < 0.004) { gl_FragColor = vec4(murk(vec3(0.0), vSeaPos, uFog), 1.0); return; } // lost in the dark: most of the floor, so skip the work')
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 wp = vSeaPos; vec3 wn = normalize(vSeaN);${close ? ' { float k = smoothstep(0.94, 0.86, wn.y); if (k > 0.0) { vec2 g = groundSmooth(wp.xz).yz + vRel; wn = normalize(mix(wn, normalize(vec3(-g.x, 1.0, -g.y)), k)); } } // on a cliff the corners of the net are far apart, and their triangles would show' : ''} pushed = -wn * mix(0.5, 9.0, smoothstep(0.98, 0.70, wn.y)); // a slope would lie in the shadow of its own flat triangles, so it asks a little way out
        float n1 = texture2D(uNoise, wp.xz / 1300.0).r, n2 = texture2D(uNoise, wp.zx / 290.0).r;
        float n3 = texture2D(uNoise, wp.xz / 61.0).r, n5 = texture2D(uNoise, wp.zx / 17.0).b;
        float far = smoothstep(150.0, 900.0, length(vViewPosition));
        float side = smoothstep(0.35, 0.65, abs(wn.x) / (abs(wn.x) + abs(wn.z) + 1e-4)); // a cliff is drawn from the side, so its rock does not smear. Where it turns the one side fades into the other
        float n4 = mix(mix(texture2D(uNoise, wp.xy * vec2(1.0, 2.3) / 120.0).g, texture2D(uNoise, wp.zy * vec2(1.0, 2.3) / 120.0).g, side), n2, far * 0.6), crack = mix(texture2D(uNoise, wp.xy * vec2(1.6, 1.0) / 38.0).g, texture2D(uNoise, wp.zy * vec2(1.6, 1.0) / 38.0).g, side); // strata and cracks
        float mixn = n1 * 0.4 + n2 * 0.35 + n3 * 0.25;
        float steep = smoothstep(0.88, 0.70, wn.y + (n2 - 0.5) * 0.12);
        #define aside(w, k) mix(texture2D(uNoise, wp.xy / (w)), texture2D(uNoise, wp.zy / (w)), k)
        ${FLOOR}
        float wetLand = 0.0; vec3 landG = vec3(0.0);
        ${LAND}
        diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 b = (texture2D(uNormals, wp.xz / 19.0).xy + texture2D(uNormals, wp.xz / 83.0).xy + texture2D(uNormals, wp.zx / 6.0).xy * 0.6) - 1.3;
        float bk = smoothstep(500.0, 60.0, length(vViewPosition)) * smoothstep(-4.0, 0.0, wp.y);
        #define H(o) (texture2D(uNoise, (wp.xz + o) / 61.0).r * 3.0 + texture2D(uNoise, (wp.xz + o) / 290.0).r * 9.0 + 0.0)
        float h0 = H(vec2(0.0)); vec2 dh = vec2(H(vec2(1.2, 0.0)), H(vec2(0.0, 1.2))) - h0;
        #ifdef CLOSE
        normal = normalize(mat3(viewMatrix) * wn);
        #else
        normal = normalize(normal - mat3(viewMatrix) * vec3(dh.x, 0.0, dh.y) * (0.45 + steep * 0.35) * smoothstep(2200.0, 200.0, length(vViewPosition)));
        #endif
        G = mix(G, landG, smoothstep(-3.0, 0.0, wp.y)); normal = normalize(normal - mat3(viewMatrix) * (G - wn * dot(G, wn)) * 1.25);
        normal = normalize(normal + mat3(viewMatrix) * vec3(b.x, 0.0, b.y) * (0.22 + steep * 0.3) * bk);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.52, wetLand);')
      .replace('#include <lights_fragment_begin>', DULL + SHADED).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>` + LIT_NEAR)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  }; return mat; };
  const sheet = deepSheet(), mat = floorMaterial(false), patch = createPatch(floorMaterial(true));

  // The open sea floor in blocks of 45 cells. Where there is land or a shore: blocks of 15 cells on the fine net (isles.js), 5 m from place to place
  const chunk = BLOCK, normalAt = (x, z, d) => { const f = terrain.heightAt, dx = f(x - d, z) - f(x + d, z), dz = f(x, z - d) - f(x, z + d), l = Math.hypot(dx, 2 * d, dz); return [dx / l, (2 * d) / l, dz / l]; };
  const nothing = {}; // no land: the same zeros for every block of a size
  const block = (ci, cj, cells) => {
    const m = cells, w = m + 1, pos = new Float32Array(w * w * 3), nor = new Int16Array(w * w * 4), idx = [];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const x = ci * size - WORLD.half + i * size, z = cj * size - WORLD.half + j * size, k = (j * w + i) * 3;
      pos[k] = x; pos[k + 1] = at(ci + i, cj + j); pos[k + 2] = z; normalAt(x, z, size).forEach((v, e) => { nor[(j * w + i) * 4 + e] = v * 32767; });
      if (i < m && j < m) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); const no = (nothing[w] ??= none4(w * w)); g.setAttribute('aLand', no); g.setAttribute('aShore', no); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  };
  let lands = [], sets = [], across = 0;
  const lay = () => {
    const { index, m } = terrain.fine, heights = mapGround(terrain); lands = new Array(m * m).fill(null); sets = []; across = m;
    for (let b = 0; b < m; b += 3) for (let a = 0; a < m; a += 3) {
      let any = false; for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) if (index[(b + q) * m + a + p] >= 0) any = true;
      if (!any) { ground.add(new THREE.Mesh(block(a * chunk, b * chunk, chunk * 3), mat)); continue; }
      const fine = [], plain = [];
      for (let q = b; q < b + 3; q++) for (let p = a; p < a + 3; p++) { const t = index[q * m + p]; if (t < 0) plain.push(block(p * chunk, q * chunk, chunk)); else { const o = landBlock(terrain, heights, t, p, q, mat); lands[q * m + p] = o; fine.push(o); } }
      // From far off all nine are drawn as one. Closer by, those without land are still one
      const all = joined([...fine.map((o) => o.geometry), ...plain], mat), rest = plain.length ? joined(plain, mat) : null; all.userData.all = true; ground.add(all, ...fine); if (rest) ground.add(rest); sets.push({ all, fine, rest });
    }
    group.userData.far(null);
  };
  // How finely each of them is drawn: as coarsely as nobody can see. Where two meet, the finer one leaves out places along that edge, so there is never a gap
  // Worked out again only when the camera has gone three metres, or something else is asked for
  const seenFrom = new THREE.Vector3(); let seenAs = 0;
  group.userData.far = (camera, quality = 'high', pixels = 800) => {
    const as = camera ? Math.round(pixels / 20) * 4 + (quality === 'low' ? 1 : quality === 'medium' ? 2 : 3) : 0; if (camera && as === seenAs && seenFrom.distanceToSquared(camera) < 9) return; seenAs = as; if (camera) seenFrom.copy(camera);
    const most = { high: 1.1, medium: 2, low: 3.2 }[quality] ?? 1.1;
    for (const o of lands) if (o) { const u = o.userData, { min, max } = o.geometry.boundingBox, d = camera ? Math.max(20, Math.hypot(Math.max(min.x - camera.x, 0, camera.x - max.x), Math.max(min.y - camera.y, 0, camera.y - max.y), Math.max(min.z - camera.z, 0, camera.z - max.z))) : 1e5, k = pixels / d / most, was = u.step; let now = u.off[1] * k < 1 ? 4 : u.off[0] * k < 1 ? 2 : 1; if (now > was && u.off[now === 4 ? 1 : 0] * k > 0.8) now = was; u.step = now; }
    for (let b = 0; b < across; b++) for (let a = 0; a < across; a++) { const o = lands[b * across + a]; if (!o) continue; const of = (x, z) => (x < 0 || z < 0 || x >= across || z >= across ? 4 : lands[z * across + x]?.userData.step ?? 4); cut(o, [of(a, b - 1), of(a, b + 1), of(a - 1, b), of(a + 1, b)]); }
    for (const { all, fine, rest } of sets) { const far = fine.every((o) => o.userData.step === 4); all.visible = far; for (const o of fine) o.visible = !far; if (rest) rest.visible = !far; }
  };
  const stone = rockMaterial(), rocks = scatterRocks(terrain, stone), plants = createPlants(terrain, { throughWater, boulder, rockMaterial: stone }), homes = createHomes(terrain);
  group.userData.rocks = rocks.userData.list;
  group.add(ground, sheet, patch, rocks, plants.group, plants.stones, homes); group.userData.homes = homes; group.userData.plants = plants;
  // Makes it all again for the map the terrain has now, out of the same materials, so nothing has to be built for the graphics card. `changed` is told afterwards
  group.userData.changed = [];
  group.userData.remake = () => {
    for (const o of ground.children) { o.geometry.dispose(); for (const g of o.userData.cuts?.values() ?? []) g.dispose(); } ground.clear();
    ({ n, size, data } = terrain); shared.uLand.value = { south: 1, west: 2 }[terrain.style] ?? 0; lay(); rocks.userData.fill(); plants.fill(); homes.userData.fill();
    for (const f of group.userData.changed) f();
  };
  group.userData.remake();
  // Where the shadows of houses and trees are wanted: in front of the camera
  const ahead = new THREE.Vector3(); let round = 0; group.userData.looks = (v) => ahead.copy(v); group.userData.changed.push(() => round++);
  const shades = (c) => { const near = Math.max(0, Math.min(homes.userData.near(c), plants.near(c))); if (near > 700) return; const l = Math.hypot(ahead.x, ahead.z) || 1, x = Math.round((c.x + (ahead.x / l) * 120) / 30) * 30, z = Math.round((c.z + (ahead.z / l) * 120) / 30) * 30; wantLand({ near, x, y: 0, z, state: round, list: (a, b, r) => [...homes.userData.casters(a, b, r), ...plants.casters(a, b, r)] }); };
  group.userData.sink = (by) => { ground.position.y = -by; ground.updateMatrixWorld(true); };
  // Leave out what cannot be seen: trees from below the surface, and boulders lost in the dark. See Stage.light
  group.userData.show = (under, camera, quality) => {
    if (camera) { patch.userData.follow(under, camera, quality); group.userData.far(camera, quality, shared.uScale.value); } plants.show(under, camera, quality); homes.userData.show(under, camera, quality); if (camera && !under && camera.y < 600) shades(camera);
    const { uEye, uSee, uFlare, uLamp } = shared;
    // From above, what lies deep has the one colour of the deep, and what is far off is behind the sea. Only the picture leaves it out: the shadows under water go by the whole floor
    sheet.visible = !under && !!camera; if (camera) sheet.position.set(camera.x, -100, camera.z);
    for (const o of ground.children) { const b = o.geometry.boundingBox; if (!under && camera && (b.max.y < -DEEP || (b.max.y < SHALLOW && beyond(b, camera)))) o.layers.disable(0); else o.layers.enable(0); }
    for (const tile of rocks.children) { // lit by daylight, by a blast or by a SeaScan's lamp
      const s = tile.boundingSphere, small = tile.userData.small, top = s.center.y + s.radius;
      if (tile.userData.shallow) { tile.visible = !under; continue; }
      if (!under) tile.visible = !small && top > -DEEP && (!camera || Math.hypot(s.center.x - camera.x, s.center.z - camera.z) < REACH + s.radius);
      else tile.visible = near(s, uEye.value, small ? Math.min(uSee.value * 1.8, 260) : uSee.value * 1.8) || (uFlare.value.w > 0 && near(s, uFlare.value, 460)) || (uLamp.value.w > 0 && near(s, uLamp.value, 320));
    }
  };
  return group;
}

// Many copies of one thing, sorted into square tiles so that those outside the view are never drawn.
// `list` holds [matrix, color] for each. Whoever calls it empties the group first.
function tiles(group, geo, mat, list, size = 700, small = false) {
  const bins = new Map(), at = new THREE.Vector3();
  for (const item of list) {
    at.setFromMatrixPosition(item[0]);
    const key = `${Math.floor(at.x / size)},${Math.floor(at.z / size)}`;
    if (bins.has(key)) bins.get(key).push(item); else bins.set(key, [item]);
  }
  for (const bin of bins.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, bin.length);
    bin.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
    mesh.computeBoundingSphere(); mesh.userData.small = small;
    group.add(mesh);
  }
  return group;
}

function throughWater(mat) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 seaP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nseaP = instanceMatrix * seaP;\n#endif\nvSeaPos = (modelMatrix * seaP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; uniform float uUnder; uniform vec3 uFog, uGlow, uSunAt;' + MURK + NEAR_GLSL + CARRIED_GLSL + SHADE_GLSL + SEA_SUN_GLSL)
      .replace('#include <lights_fragment_begin>', SHADED)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + LIT_NEAR + LIT_CARRIED)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  };
  return mat;
}
export { throughWater };

function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// One boulder: a ball cut by planes, as stone breaks, worn round at the edges and rough all over
function boulder(seed, fine) {
  const rnd = seeded(seed), g = mergeVertices(new THREE.IcosahedronGeometry(1, fine).deleteAttribute('normal').deleteAttribute('uv'), 1e-4), p = g.attributes.position, v = new THREE.Vector3();
  const cuts = Array.from({ length: 13 }, () => { const n = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 1.3, rnd() - 0.5).normalize(); return [n, 0.62 + rnd() * 0.36]; }), o = rnd() * 50;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let far = 1.22; for (const [n, d] of cuts) { const c = v.dot(n); if (c > 0.05) { const k = d / c, h = Math.max(0, 0.09 - Math.abs(far - k)) / 0.09; far = Math.min(far, k) - h * h * 0.022; } }
    const w = (f, q) => noise2(v.x * f + o, v.z * f + v.y * f * 0.8 + q, 6) , bump = w(1.7, 3) * 0.16 + w(4.3, 9) * 0.07 + w(9.1, 5) * 0.03; v.multiplyScalar(far * (1 + bump)); p.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  g.computeVertexNormals(); return g;
}

// Boulders look like the rock under them: the same stone, with sand settled on top and drifted against the foot, and weed where there is light
function rockMaterial() {
  const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })), water = mat.onBeforeCompile; mat.defines = { ...mat.defines, BOULDER: 1 };
  mat.onBeforeCompile = (s) => {
    water(s); s.uniforms.uLand = shared.uLand; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockN; varying float vUp;' + GROUND_GLSL).replace('#include <fog_vertex>', '#include <fog_vertex>\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal); vUp = vSeaPos.y - groundFlat(vSeaPos.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockN; varying float vUp; uniform sampler2D uNoise; uniform float uLand;' + STONE_GLSL).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec3 wn = normalize(vRockN), W = facing3(wn), G = vec3(0.0), wp = vSeaPos; float own = diffuseColor.r; vec4 r1 = laid(uRock, wp / 6.1 + own * 7.0, W, G, 1.0); vec3 g2 = vec3(0.0); vec4 r2 = laid(uRock, wp.zyx / 23.0 + own * 3.0, W, g2, 1.0);
      float n5 = texture2D(uNoise, wp.zx / 17.0 + wp.y * 0.05).b, n3 = texture2D(uNoise, wp.xz / 61.0).r; vec3 crust = mix(vec3(0.085, 0.085, 0.08), vec3(0.33, 0.305, 0.26), clamp(r2.r * 0.6 + r1.r * 0.8 - 0.30 + (own - 0.9) * 0.4, 0.0, 1.0));
      float lives = smoothstep(-150.0, -40.0, wp.y) * smoothstep(-3.0, -14.0, wp.y); crust = mix(crust, mix(vec3(0.07, 0.085, 0.045), vec3(0.20, 0.19, 0.10), n5), lives * smoothstep(0.42, 0.62, n5 * 0.4 + r1.r * 0.4 + wn.y * 0.12) * 0.75);
      crust *= mix(0.42, 1.08, r1.g * mix(0.6, 1.0, r2.g)); vec3 bottom = mix(vec3(0.25, 0.235, 0.18), vec3(0.54, 0.49, 0.37), n3) * (0.8 + 0.4 * n5);
      float sandy = max(smoothstep(0.55, 0.95, wn.y + (0.5 - r1.r) * 0.7) * 0.7, smoothstep(0.55, 0.0, vUp + (r1.r - 0.5) * 0.9)); diffuseColor.rgb = mix(crust, bottom * 0.9, sandy) * mix(0.55, 1.0, smoothstep(-0.2, 1.6, vUp)); G = (G + g2 * 0.7) * (1.0 - sandy * 0.75);
      if (wp.y > -3.0) { float dry = smoothstep(-3.0, 0.0, wp.y), k = clamp(r2.r * 0.75 + r1.r * 0.65 - 0.20 + (own - 0.9) * 0.3, 0.0, 1.0); vec3 bare = mix(vec3(0.135, 0.128, 0.118), vec3(0.405, 0.375, 0.325), k) * mix(0.45, 1.06, r1.g * mix(0.6, 1.0, r2.g)); bare = mix(bare, mix(vec3(0.30, 0.285, 0.10), vec3(0.42, 0.42, 0.36), n5), smoothstep(0.50, 0.66, n5 * 0.5 + r1.r * 0.4) * smoothstep(3.0, 6.0, wp.y) * 0.4);
        if (uLand > 0.5) bare *= uLand < 1.5 ? vec3(2.0, 1.82, 1.50) : vec3(1.45, 1.36, 1.30); float splash = wp.y + (n3 - 0.5) * 2.2; bare *= mix(vec3(0.34, 0.35, 0.34), vec3(1.0), smoothstep(0.7, 3.4, splash)); bare = mix(bare, mix(vec3(0.035, 0.040, 0.018), vec3(0.085, 0.085, 0.030), n5), 0.8 * smoothstep(1.3, 0.1, splash)); float moss = smoothstep(0.62, 0.92, wn.y + (0.5 - r1.r) * 0.6) * smoothstep(4.0, 7.0, wp.y); bare = mix(bare, vec3(0.105, 0.125, 0.045) * (0.7 + 0.6 * n5), moss * 0.7);
        if (own < 0.64) bare *= mix(0.50, 0.95, smoothstep(0.40, 0.60, own)) * mix(1.0, 0.88, smoothstep(0.8, 0.3, wn.y)); /* pillars in a cliff lie in the shade of their neighbours */ diffuseColor.rgb = mix(diffuseColor.rgb, bare * mix(0.45, 1.0, smoothstep(-0.3, 0.9, vUp)), dry); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal - mat3(viewMatrix) * (G - wn * dot(G, wn)) * 1.15 * smoothstep(420.0, 60.0, length(vViewPosition)));');
  };
  return mat;
}

function scatterRocks(terrain, mat) {
  const large = [11, 47, 83].map((k) => boulder(k * 71, 7)), little = [5, 29].map((k) => boulder(k * 53, 2));
  const list = [], group = new THREE.Group(), q = new THREE.Quaternion(), e = new THREE.Euler();
  group.userData.list = list;
  group.userData.fill = () => {
  const rnd = seeded(4242), more = seeded(977), all = large.map(() => []), bits = little.map(() => []), wide = WORLD.half * 2 - 1600, count = Math.round(2600 * (wide / 5600) ** 2); list.length = 0; // as close together on every map
  const small = (x, z, s) => { const y = terrain.heightAt(x, z); if (y > -12) return; q.setFromEuler(e.set(more() * 6, more() * 6, more() * 6)); bits[Math.floor(more() * bits.length)].push([new THREE.Matrix4().compose(new THREE.Vector3(x, y + s * 0.12, z), q, new THREE.Vector3(s * (0.8 + more() * 0.5), s * (0.6 + more() * 0.5), s)), new THREE.Color().setScalar(0.6 + more() * 0.7)]); };
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * wide, z = (rnd() - 0.5) * wide, s = 1.5 + rnd() ** 5 * 15;
    const y = terrain.heightAt(x, z);
    if (y > -12) continue;
    q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.5), s));
    if (s > 2.5) list.push([x, y, z, s]);
    all[i % all.length].push([m, new THREE.Color().setScalar(0.6 + rnd() * 0.7)]);
    for (let k = 3 + Math.floor(more() * 7); k > 0; k--) { const a = more() * 6.283, d = s * (0.9 + more() ** 1.7 * 3.5); small(x + Math.cos(a) * d, z + Math.sin(a) * d, s * (0.07 + more() ** 2 * 0.28)); } // what has broken off it lies round it
  }
  // Fields of stones between them, too small for sonar to tell from the ground
  for (let i = Math.round(count * 22); i > 0; i--) { const x = (more() - 0.5) * wide, z = (more() - 0.5) * wide; if (noise2(x / 130, z / 130, 12) + noise2(x / 41, z / 41, 7) * 0.5 < 0.18 + more() * 0.5) continue; small(x, z, 0.3 + more() ** 4 * 2.1); }
  for (const o of group.children) o.dispose(); group.clear(); large.forEach((g, i) => tiles(group, g, mat, all[i]));
  // From above only these are seen from far away, and then all of a shape are drawn as one. Their tiles are for close by
  large.forEach((g, i) => { const list = all[i].filter(([m]) => { const e = m.elements; return e[13] + Math.hypot(e[0], e[1], e[2]) * 1.3 > SHALLOW; }); if (!list.length) return; const o = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([m, c], k) => { o.setMatrixAt(k, m); o.setColorAt(k, c); }); o.computeBoundingSphere(); o.userData.shallow = true; group.add(o); }); little.forEach((g, i) => tiles(group, g, mat, bits[i], 350, true));
  };
  return group;
}
