// The visible sea floor and islands, using the same height data the simulation collides with.
import * as THREE from 'three';
import { WORLD } from '../sim/constants.js';
import { noise2 } from '../sim/noise.js';
import { shared, MURK } from './water.js';
import { NEAR_GLSL, CARRIED_GLSL, SHADE_GLSL } from './nearshader.js';
import { built } from './docked.js';
import { SEA_SUN_GLSL } from './sealightshader.js';
import { GROUND_GLSL, RELIEF_GLSL } from './groundshader.js';
import { mapGround, createPatch } from './ground.js';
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

// Land as it is drawn: the simulation's smooth hills broken up into ridges and gullies. Only well above
// the water, where no boat can touch it.
const craggy = (terrain) => (x, z) => {
  const h = terrain.heightAt(x, z), k = Math.min(1, Math.max(0, (h - 3) / 22));
  if (k <= 0) return h;
  const r = (f, s) => 1 - Math.abs(noise2(x / f, z / f, s)) * 2;
  return h + k * (r(74, 5) * 7.5 + r(33, 9) * 4 + r(14, 21) * 1.8 - 2.5);
};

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

export function createSeabed(terrain) { // group.userData.rocks lists every boulder as [x, y, z, size]
  let n, size, data;
  const group = new THREE.Group(), ground = new THREE.Group();
  const at = (i, j) => data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];

  const floorMaterial = (close) => { const mat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }); if (close) mat.defines.CLOSE = 1;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN;' + (close ? '\nvarying float vNet; varying vec2 vRel; uniform vec4 uPatchA, uPatchB; uniform sampler2D uNoise;' + GROUND_GLSL + RELIEF_GLSL : ''))
      .replace('#include <beginnormal_vertex>', close ? /* glsl */ `vNet = position.y; vec4 P = position.y > 0.5 ? uPatchB : uPatchA; vec2 at = P.xy + position.xz * P.z; vec3 g = groundSmooth(at); float flat_ = groundFlat(at), steepV = smoothstep(0.22, 0.75, length(g.yz));
        vec2 e = abs(at - uPatchB.xy) / uPatchB.w; float own = smoothstep(0.96, 0.84, max(e.x, e.y)) * smoothstep(-3.0, -8.0, flat_), lod = log2(mix(uPatchA.z, uPatchB.z, P.z == uPatchB.z ? 1.0 : smoothstep(0.6, 0.97, max(abs(at.x - P.x), abs(at.y - P.y)) / P.w))), h0 = relief(at, steepV, lod); vRel = (vec2(relief(at + vec2(1.0, 0.0), steepV, lod), relief(at + vec2(0.0, 1.0), steepV, lod)) - h0) * own; g.yz += vRel;
        vec3 lies = vec3(at.x, mix(flat_, g.x + h0, own), at.y), objectNormal = normalize(vec3(-g.y, 1.0, -g.z));` : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', close ? 'vec3 transformed = lies; vSeaPos = lies; vSeaN = objectNormal;' : '#include <begin_vertex>\nvSeaPos = position; vSeaN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN; uniform vec4 uPatchA, uPatchB; uniform sampler2D uNormals, uNoise;' + (close ? 'varying float vNet; varying vec2 vRel;' + GROUND_GLSL + RELIEF_GLSL : '') + ' uniform float uTime, uUnder; uniform vec3 uSun, uFog, uGlow, uSunAt;' + MURK + NEAR_GLSL + SHADE_GLSL + SEA_SUN_GLSL + STONE_GLSL)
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
        if (wp.y > -4.0) {
          vec3 beach = mix(vec3(0.40, 0.34, 0.25), vec3(0.56, 0.49, 0.37), n3) * (0.85 + 0.3 * n5);
          vec3 scrub = mix(vec3(0.055, 0.075, 0.032), vec3(0.17, 0.165, 0.085), n3 * 0.6 + n5 * 0.4), dry = mix(vec3(0.15, 0.13, 0.08), vec3(0.27, 0.235, 0.15), n5);
          vec3 grass = mix(scrub, dry, smoothstep(0.45, 0.72, n2 * 0.6 + n3 * 0.4));
          vec3 land = mix(beach, grass, smoothstep(4.0, 9.0, wp.y + (n2 + n3 - 1.0) * 9.0));
          vec3 stone = mix(vec3(0.10, 0.097, 0.09), vec3(0.34, 0.315, 0.275), n4 * 0.65 + n5 * 0.35) * (0.5 + 0.75 * crack);
          stone = mix(stone, vec3(0.20, 0.13, 0.085), 0.4 * smoothstep(0.55, 0.8, n2)); // iron stains
          land = mix(land, stone, smoothstep(0.93, 0.76, wn.y + (n3 - 0.5) * 0.3 + (n5 - 0.5) * 0.12));
          land = mix(land * mix(0.38, 1.0, smoothstep(0.6, 3.4, wp.y + n3 * 1.6)), vec3(0.03, 0.035, 0.025), 0.6 * smoothstep(1.6, 0.4, wp.y)); // wet and weedy at the waterline
          float surf = smoothstep(2.0 + 1.2 * sin(uTime * 0.6 + n2 * 25.0), 0.2, wp.y) * smoothstep(0.42, 0.62, texture2D(uNoise, wp.xz / 42.0 + uTime * 0.006).g);
          land = mix(land, vec3(0.80, 0.85, 0.86), surf * 0.85 * step(uUnder, 0.5));
          c = mix(c, land, smoothstep(-4.0, 0.5, wp.y));
        }
        diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 b = (texture2D(uNormals, wp.xz / 19.0).xy + texture2D(uNormals, wp.xz / 83.0).xy + texture2D(uNormals, wp.zx / 6.0).xy * 0.6) - 1.3;
        float bk = smoothstep(500.0, 60.0, length(vViewPosition)) * smoothstep(-4.0, 0.0, wp.y);
        #define H(o) (texture2D(uNoise, (wp.xz + o) / 61.0).r * 3.0 + texture2D(uNoise, (wp.xz + o) / 290.0).r * 9.0 + (wp.y > -2.0 ? texture2D(uNoise, (wp.zx + o.yx) / 118.0).g * 5.0 : 0.0))
        float h0 = H(vec2(0.0)); vec2 dh = vec2(H(vec2(1.2, 0.0)), H(vec2(0.0, 1.2))) - h0;
        #ifdef CLOSE
        normal = normalize(mat3(viewMatrix) * wn);
        #else
        normal = normalize(normal - mat3(viewMatrix) * vec3(dh.x, 0.0, dh.y) * (0.45 + steep * 0.35) * smoothstep(2200.0, 200.0, length(vViewPosition)));
        #endif
        G *= smoothstep(0.0, -4.0, wp.y); normal = normalize(normal - mat3(viewMatrix) * (G - wn * dot(G, wn)) * 1.25);
        normal = normalize(normal + mat3(viewMatrix) * vec3(b.x, 0.0, b.y) * (0.55 + steep * 0.5) * bk);`)
      .replace('#include <lights_fragment_begin>', SHADED).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>` + LIT_NEAR)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  }; return mat; };
  const sheet = deepSheet(), mat = floorMaterial(false), patch = createPatch(floorMaterial(true));

  // Blocks of 15 cells. Those with land in them are three times finer, so that islands get crags
  const chunk = 15, normalAt = (x, z, d, f) => { const dx = f(x - d, z) - f(x + d, z), dz = f(x, z - d) - f(x, z + d), l = Math.hypot(dx, 2 * d, dz); return [dx / l, (2 * d) / l, dz / l]; };
  const block = (ci, cj, cells, fine) => {
    const m = cells * fine, w = m + 1, step = size / fine, pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), idx = [], f = fine > 1 ? craggy(terrain) : terrain.heightAt;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const x = ci * size - WORLD.half + i * step, z = cj * size - WORLD.half + j * step, k = (j * w + i) * 3;
      pos[k] = x; pos[k + 1] = f(x, z); pos[k + 2] = z;
      nor.set(normalAt(x, z, pos[k + 1] > 2 ? step : size, f), k); // the same step on both sides of a seam
      if (i < m && j < m) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    ground.add(new THREE.Mesh(g, mat));
  };
  const dry = (ci, cj, cells) => { for (let j = cj; j <= cj + cells; j++) for (let i = ci; i <= ci + cells; i++) if (at(i, j) > 0) return true; return false; };
  const lay = () => { for (let cj = 0; cj < n - 1; cj += chunk * 3) for (let ci = 0; ci < n - 1; ci += chunk * 3) {
    if (!dry(ci, cj, chunk * 3)) { block(ci, cj, chunk * 3, 1); continue; }
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) block(ci + a * chunk, cj + b * chunk, chunk, dry(ci + a * chunk, cj + b * chunk, chunk) ? 3 : 1);
  } };
  const rocks = scatterRocks(terrain), trees = scatterTrees(terrain);
  group.userData.rocks = rocks.userData.list;
  group.add(ground, sheet, patch, rocks, trees);
  // Makes it all again for the map the terrain has now, out of the same materials, so nothing has to be built for the graphics card. `changed` is told afterwards
  group.userData.changed = [];
  group.userData.remake = () => {
    for (const o of ground.children) o.geometry.dispose(); ground.clear();
    ({ n, size, data } = terrain); mapGround(terrain); lay(); rocks.userData.fill(); trees.userData.fill();
    for (const f of group.userData.changed) f();
  };
  group.userData.remake();
  group.userData.sink = (by) => { ground.position.y = -by; ground.updateMatrixWorld(true); };
  // Leave out what cannot be seen: trees from below the surface, and boulders lost in the dark. See Stage.light
  group.userData.show = (under, camera, quality) => {
    if (camera) patch.userData.follow(under, camera, quality);
    const { uEye, uSee, uFlare, uLamp } = shared; trees.visible = !under;
    // From above, what lies deep has the one colour of the deep, and what is far off is behind the sea. Only the picture leaves it out: the shadows under water go by the whole floor
    sheet.visible = !under && !!camera; if (camera) sheet.position.set(camera.x, -100, camera.z);
    for (const o of ground.children) { const b = o.geometry.boundingBox; if (!under && camera && (b.max.y < -DEEP || (b.max.y < SHALLOW && beyond(b, camera)))) o.layers.disable(0); else o.layers.enable(0); }
    for (const tile of rocks.children) { // lit by daylight, by a blast or by a SeaScan's lamp
      const s = tile.boundingSphere, small = tile.userData.small, top = s.center.y + s.radius;
      if (!under) tile.visible = !small && top > -DEEP && (top > SHALLOW || !camera || Math.hypot(s.center.x - camera.x, s.center.z - camera.z) < REACH + s.radius);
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
    water(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockN; varying float vUp;' + GROUND_GLSL).replace('#include <fog_vertex>', '#include <fog_vertex>\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal); vUp = vSeaPos.y - groundFlat(vSeaPos.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockN; varying float vUp; uniform sampler2D uNoise;' + STONE_GLSL).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec3 wn = normalize(vRockN), W = facing3(wn), G = vec3(0.0), wp = vSeaPos; float own = diffuseColor.r; vec4 r1 = laid(uRock, wp / 6.1 + own * 7.0, W, G, 1.0); vec3 g2 = vec3(0.0); vec4 r2 = laid(uRock, wp.zyx / 23.0 + own * 3.0, W, g2, 1.0);
      float n5 = texture2D(uNoise, wp.zx / 17.0 + wp.y * 0.05).b, n3 = texture2D(uNoise, wp.xz / 61.0).r; vec3 crust = mix(vec3(0.085, 0.085, 0.08), vec3(0.33, 0.305, 0.26), clamp(r2.r * 0.6 + r1.r * 0.8 - 0.30 + (own - 0.9) * 0.4, 0.0, 1.0));
      float lives = smoothstep(-150.0, -40.0, wp.y) * smoothstep(-3.0, -14.0, wp.y); crust = mix(crust, mix(vec3(0.07, 0.085, 0.045), vec3(0.20, 0.19, 0.10), n5), lives * smoothstep(0.42, 0.62, n5 * 0.4 + r1.r * 0.4 + wn.y * 0.12) * 0.75);
      crust *= mix(0.42, 1.08, r1.g * mix(0.6, 1.0, r2.g)); vec3 bottom = mix(vec3(0.25, 0.235, 0.18), vec3(0.54, 0.49, 0.37), n3) * (0.8 + 0.4 * n5);
      float sandy = max(smoothstep(0.55, 0.95, wn.y + (0.5 - r1.r) * 0.7) * 0.7, smoothstep(0.55, 0.0, vUp + (r1.r - 0.5) * 0.9)); diffuseColor.rgb = mix(crust, bottom * 0.9, sandy) * mix(0.55, 1.0, smoothstep(-0.2, 1.6, vUp)); G = (G + g2 * 0.7) * (1.0 - sandy * 0.75);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal - mat3(viewMatrix) * (G - wn * dot(G, wn)) * 1.15 * smoothstep(420.0, 60.0, length(vViewPosition)));');
  };
  return mat;
}

function scatterRocks(terrain) {
  const large = [11, 47, 83].map((k) => boulder(k * 71, 7)), little = [5, 29].map((k) => boulder(k * 53, 2)), mat = rockMaterial();
  const list = [], group = new THREE.Group(), q = new THREE.Quaternion(), e = new THREE.Euler();
  group.userData.list = list;
  group.userData.fill = () => {
  const rnd = seeded(4242), more = seeded(977), all = large.map(() => []), bits = little.map(() => []), wide = WORLD.half * 2 - 1600, count = Math.round(2600 * (wide / 5600) ** 2); list.length = 0; // as close together on every map
  const small = (x, z, s) => { const y = terrain.heightAt(x, z); if (y > -12 || built(x, z)) return; q.setFromEuler(e.set(more() * 6, more() * 6, more() * 6)); bits[Math.floor(more() * bits.length)].push([new THREE.Matrix4().compose(new THREE.Vector3(x, y + s * 0.12, z), q, new THREE.Vector3(s * (0.8 + more() * 0.5), s * (0.6 + more() * 0.5), s)), new THREE.Color().setScalar(0.6 + more() * 0.7)]); };
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * wide, z = (rnd() - 0.5) * wide, s = 1.5 + rnd() ** 5 * 15;
    const y = terrain.heightAt(x, z);
    if (y > -12 || built(x, z)) continue;
    q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.5), s));
    if (s > 2.5) list.push([x, y, z, s]);
    all[i % all.length].push([m, new THREE.Color().setScalar(0.6 + rnd() * 0.7)]);
    for (let k = 3 + Math.floor(more() * 7); k > 0; k--) { const a = more() * 6.283, d = s * (0.9 + more() ** 1.7 * 3.5); small(x + Math.cos(a) * d, z + Math.sin(a) * d, s * (0.07 + more() ** 2 * 0.28)); } // what has broken off it lies round it
  }
  // Fields of stones between them, too small for sonar to tell from the ground
  for (let i = Math.round(count * 22); i > 0; i--) { const x = (more() - 0.5) * wide, z = (more() - 0.5) * wide; if (noise2(x / 130, z / 130, 12) + noise2(x / 41, z / 41, 7) * 0.5 < 0.18 + more() * 0.5) continue; small(x, z, 0.3 + more() ** 4 * 2.1); }
  for (const o of group.children) o.dispose(); group.clear(); large.forEach((g, i) => tiles(group, g, mat, all[i])); little.forEach((g, i) => tiles(group, g, mat, bits[i], 350, true));
  };
  return group;
}

function scatterTrees(terrain) {
  const group = new THREE.Group(), f = craggy(terrain);
  const find = () => {
  const rnd = seeded(777), spots = [], wide = WORLD.woods, tries = 400000 * (wide / 4600) ** 2;
  for (let i = 0; i < tries && spots.length < 9000 * Math.max(1, WORLD.wide); i++) {
    const x = (rnd() - 0.5) * wide, z = (rnd() - 0.5) * wide, low = built(x, z) ? -99 : terrain.heightAt(x, z);
    if (low < 7 || low > 118) continue;
    if (noise2(x / 95, z / 95, 3) + noise2(x / 31, z / 31, 8) * 0.6 < rnd() * 0.7 - 0.2) continue; // woods and clearings
    const y = f(x, z), slope = Math.hypot(f(x + 5, z) - y, f(x, z + 5) - y) / 5;
    if (slope < 1.05) spots.push([x, y, z, (0.42 + rnd() ** 2 * 0.62) * (1 - low / 260), rnd() * 6.28]);
  }
  return { rnd, spots };
  };
  // Conifers: ragged tiers, dark inside and underneath, over a bare trunk
  const pos = [], col = [], tri = (a, b, c, ka, kb, kc) => { pos.push(...a, ...b, ...c); for (const k of [ka, kb, kc]) col.push(k * 0.85, k, k * 0.72); };
  for (const [y0, y1, r, n] of [[2.4, 7.6, 2.5, 7], [5.6, 11, 1.8, 6], [8.8, 14.2, 1.05, 5]]) for (let i = 0; i < n; i++) {
    const at = (j) => { const a = ((j % n) / n) * 6.283 + y0, q = r * (0.72 + 0.5 * Math.abs(Math.sin((j % n) * 7.3 + y0))); return [Math.cos(a) * q, y0 - 0.5 * Math.sin((j % n) * 3.1 + y0), Math.sin(a) * q]; };
    tri([0, y1, 0], at(i + 1), at(i), 1.25, 0.55, 0.62); tri([0, y0 + 1.4, 0], at(i), at(i + 1), 0.12, 0.3, 0.3);
  }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283, b = ((i + 1) / 4) * 6.283, p = [Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3], q = [Math.cos(b) * 0.3, -1, Math.sin(b) * 0.3]; tri([0, 5, 0], q, p, 0.4, 0.4, 0.4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const q = new THREE.Quaternion(), lean = new THREE.Euler();
  const mat = new THREE.MeshStandardMaterial({ color: 0x33452a, vertexColors: true, roughness: 1, envMapIntensity: 0.5 });
  group.userData.fill = () => { const { rnd, spots } = find(); for (const o of group.children) o.dispose(); group.clear(); tiles(group, g, mat, spots.map(([x, y, z, s, a]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), q.setFromEuler(lean.set((rnd() - 0.5) * 0.12, a, (rnd() - 0.5) * 0.12)), new THREE.Vector3(s * (0.85 + rnd() * 0.4), s * (0.8 + rnd() * 0.45), s * (0.85 + rnd() * 0.4)));
    const v = 0.65 + rnd() * 0.6;
    return [m, new THREE.Color().setRGB(v * (0.9 + rnd() * 0.45), v, v * (0.7 + rnd() * 0.35))];
  })); };
  return group;
}
