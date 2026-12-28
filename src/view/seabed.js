// The visible sea floor and islands, using the same height data the simulation collides with.
import * as THREE from 'three';
import { WORLD } from '../sim/constants.js';
import { noise2 } from '../sim/noise.js';
import { shared, MURK } from './water.js';
import { NEAR_GLSL, CARRIED_GLSL, SHADE_GLSL } from './nearshader.js';

const LIT_NEAR = '\nif (uNear > 0 && uUnder < 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * nearLight(vSeaPos, transformDirectionByInverseViewMatrix(normal, viewMatrix)); // fires, flashes and lamps (nearlight.js)', LIT_CARRIED = '\nif (uCarried > 0 && uUnder < 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * carriedLight(vSeaPos, transformDirectionByInverseViewMatrix(normal, viewMatrix)); // the lamps of a carrier (shiplight.js)';

// Close to an explosion its light is hundreds of times that of the sun, and all became flat white: it stops at a few times the sun
const BLAST = 'getPointLightInfo( pointLight, geometryPosition, directLight );', FEW = '\n\t\tdirectLight.color /= 1.0 + max( directLight.color.r, directLight.color.g ) / 14.0;';
// The light of the sun, held back where a carrier stands in its way
const SUNLIT = 'getDirectionalLightInfo( directionalLight, directLight );', SHADED = THREE.ShaderChunk.lights_fragment_begin.replace(BLAST, BLAST + FEW).replace(SUNLIT, SUNLIT + '\n\t\tdirectLight.color *= sunShade( vSeaPos, transformDirectionByInverseViewMatrix( normal, viewMatrix ) );');

// Tints anything below the waterline when it is seen from above, as if through water
export const SEEN_THROUGH_WATER = /* glsl */ `
  if (uUnder < 0.5 && vSeaPos.y < 0.0) gl_FragColor.rgb = mix(vec3(0.012, 0.10, 0.17), gl_FragColor.rgb, exp(vSeaPos.y * 0.055));
  #include <fog_fragment>
  #ifdef USE_FOG
  if (uUnder < 0.5) { vec2 away = vSeaPos.xz - cameraPosition.xz; float a = dot(away, uSunAt.xz) / max(length(away) * length(uSunAt.xz), 0.001) * 0.5 + 0.5; gl_FragColor.rgb = max(gl_FragColor.rgb + uGlow * a * a * a * fogFactor, 0.0); } // distant hills fade into the colours of the evening
  #endif
  #ifndef OWN_LIGHT
  #define OWN_LIGHT 0.05
  #endif
  // How bright things stay with no daylight left: rock almost nothing, a hull just enough to steer by
  if (uUnder > 0.5) gl_FragColor.rgb = murk(gl_FragColor.rgb * mix(OWN_LIGHT, 1.0, max(pow(daylight(uEye.y), 0.6), lamp(vSeaPos))) * (1.0 + lamp(vSeaPos) * vec3(4.4, 1.9, 1.3)), vSeaPos, uFog);`;

// Land as it is drawn: the simulation's smooth hills broken up into ridges and gullies. Only well above
// the water, where no boat can touch it.
const craggy = (terrain) => (x, z) => {
  const h = terrain.heightAt(x, z), k = Math.min(1, Math.max(0, (h - 3) / 22));
  if (k <= 0) return h;
  const r = (f, s) => 1 - Math.abs(noise2(x / f, z / f, s)) * 2;
  return h + k * (r(74, 5) * 7.5 + r(33, 9) * 4 + r(14, 21) * 1.8 - 2.5);
};

export function createSeabed(terrain) { // group.userData.rocks lists every boulder as [x, y, z, size]
  let n, size, data;
  const group = new THREE.Group(), ground = new THREE.Group();
  const at = (i, j) => data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaPos = position; vSeaN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN; uniform sampler2D uNormals, uNoise; uniform float uTime, uUnder; uniform vec3 uSun, uFog, uGlow, uSunAt;' + MURK + NEAR_GLSL)
      .replace('#include <clipping_planes_fragment>', 'if (uUnder > 0.5 && seen(vSeaPos) < 0.004) { gl_FragColor = vec4(murk(vec3(0.0), vSeaPos, uFog), 1.0); return; } // lost in the dark: most of the floor, so skip the work')
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 wp = vSeaPos; vec3 wn = normalize(vSeaN);
        float n1 = texture2D(uNoise, wp.xz / 1300.0).r, n2 = texture2D(uNoise, wp.zx / 290.0).r;
        float n3 = texture2D(uNoise, wp.xz / 61.0).r, n5 = texture2D(uNoise, wp.zx / 17.0).b;
        float far = smoothstep(150.0, 900.0, length(vViewPosition));
        vec2 wall = abs(wn.x) > abs(wn.z) ? wp.zy : wp.xy; // a cliff is drawn from the side, so its rock does not smear
        float n4 = mix(texture2D(uNoise, wall * vec2(1.0, 2.3) / 120.0).g, n2, far * 0.6), crack = texture2D(uNoise, wall * vec2(1.6, 1.0) / 38.0).g; // strata and cracks
        float mixn = n1 * 0.4 + n2 * 0.35 + n3 * 0.25;
        float steep = smoothstep(0.88, 0.70, wn.y + (n2 - 0.5) * 0.12);
        vec3 sand = mix(vec3(0.25, 0.23, 0.17), vec3(0.56, 0.51, 0.38), smoothstep(0.25, 0.75, mixn));
        sand *= 0.86 + 0.28 * n5;
        vec3 rock = mix(vec3(0.075, 0.078, 0.075), vec3(0.27, 0.255, 0.225), n4 * 0.6 + n3 * 0.4) * (0.65 + 0.6 * crack);
        vec3 weed = mix(vec3(0.055, 0.075, 0.045), vec3(0.15, 0.155, 0.085), n3);
        vec3 c = mix(sand, rock, steep);
        float growth = smoothstep(-150.0, -40.0, wp.y) * smoothstep(-3.0, -14.0, wp.y) * smoothstep(0.42, 0.6, n1 * 0.5 + n2 * 0.5);
        c = mix(c, weed, growth * 0.75);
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
        float bk = smoothstep(500.0, 60.0, length(vViewPosition));
        #define H(o) (texture2D(uNoise, (wp.xz + o) / 61.0).r * 3.0 + texture2D(uNoise, (wp.xz + o) / 290.0).r * 9.0 + (wp.y > -2.0 ? texture2D(uNoise, (wp.zx + o.yx) / 118.0).g * 5.0 : 0.0))
        float h0 = H(vec2(0.0)); vec2 dh = vec2(H(vec2(1.2, 0.0)), H(vec2(0.0, 1.2))) - h0;
        normal = normalize(normal - mat3(viewMatrix) * vec3(dh.x, 0.0, dh.y) * (0.45 + steep * 0.35) * smoothstep(2200.0, 200.0, length(vViewPosition)));
        normal = normalize(normal + mat3(viewMatrix) * vec3(b.x, 0.0, b.y) * (0.55 + steep * 0.5) * bk);`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if (wp.y < 0.0) { // light rippling through the surface
          vec2 cp = wp.xz + wp.y * uSun.xz / uSun.y;
          float c1 = texture2D(uNormals, cp / 34.0 + uTime * 0.012).b, c2 = texture2D(uNormals, cp.yx / 27.0 - uTime * 0.015).b;
          float ca = pow(1.0 - abs(c1 - c2) * 1.7, 9.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * ca * 1.25 * exp(wp.y * 0.018) * max(wn.y, 0.0) * vec3(0.7, 1.0, 0.95);
        }` + LIT_NEAR)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  };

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
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    ground.add(new THREE.Mesh(g, mat));
  };
  const dry = (ci, cj, cells) => { for (let j = cj; j <= cj + cells; j++) for (let i = ci; i <= ci + cells; i++) if (at(i, j) > 0) return true; return false; };
  const lay = () => { for (let cj = 0; cj < n - 1; cj += chunk * 3) for (let ci = 0; ci < n - 1; ci += chunk * 3) {
    if (!dry(ci, cj, chunk * 3)) { block(ci, cj, chunk * 3, 1); continue; }
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) block(ci + a * chunk, cj + b * chunk, chunk, dry(ci + a * chunk, cj + b * chunk, chunk) ? 3 : 1);
  } };
  const rocks = scatterRocks(terrain), trees = scatterTrees(terrain);
  group.userData.rocks = rocks.userData.list;
  group.add(ground, rocks, trees);
  // Makes it all again for the map the terrain has now, out of the same materials, so nothing has to be built for the graphics card. `changed` is told afterwards
  group.userData.changed = [];
  group.userData.remake = () => {
    for (const o of ground.children) o.geometry.dispose(); ground.clear();
    ({ n, size, data } = terrain); lay(); rocks.userData.fill(); trees.userData.fill();
    for (const f of group.userData.changed) f();
  };
  group.userData.remake();
  // Leave out what cannot be seen: trees from below the surface, and boulders lost in the dark. See Stage.light
  group.userData.show = (under) => {
    const { uEye, uSee, uFlare, uLamp } = shared, near = ({ center: c, radius }, p, range) => Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < range + radius;
    trees.visible = !under;
    for (const tile of rocks.children) {
      const s = tile.boundingSphere; // lit by daylight, by a blast or by a SeaScan's lamp
      tile.visible = !under || near(s, uEye.value, uSee.value * 1.8) || (uFlare.value.w > 0 && near(s, uFlare.value, 460)) || (uLamp.value.w > 0 && near(s, uLamp.value, 320));
    }
  };
  return group;
}

// Many copies of one thing, sorted into square tiles so that those outside the view are never drawn.
// `list` holds [matrix, color] for each. What was in the group before makes way.
function tiles(group, geo, mat, list, size = 700) {
  for (const o of group.children) o.dispose(); group.clear();
  const bins = new Map(), at = new THREE.Vector3();
  for (const item of list) {
    at.setFromMatrixPosition(item[0]);
    const key = `${Math.floor(at.x / size)},${Math.floor(at.z / size)}`;
    if (bins.has(key)) bins.get(key).push(item); else bins.set(key, [item]);
  }
  for (const bin of bins.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, bin.length);
    bin.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

function throughWater(mat) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 seaP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nseaP = instanceMatrix * seaP;\n#endif\nvSeaPos = (modelMatrix * seaP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; uniform float uUnder; uniform vec3 uFog, uGlow, uSunAt;' + MURK + NEAR_GLSL + CARRIED_GLSL + SHADE_GLSL)
      .replace('#include <lights_fragment_begin>', SHADED)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + LIT_NEAR + LIT_CARRIED)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  };
  return mat;
}
export { throughWater };

function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function scatterRocks(terrain) {
  const geo = new THREE.IcosahedronGeometry(1, 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.22 * Math.sin(x * 3.1 + y * 2.3) + 0.16 * Math.sin(z * 4.7 + x * 2.1) + 0.1 * Math.sin(y * 7.3);
    p.setXYZ(i, x * k, y * k * 0.8, z * k);
  }
  geo.computeVertexNormals();
  const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0x4a4943, roughness: 1, flatShading: true }));
  const list = [], group = new THREE.Group(), q = new THREE.Quaternion(), e = new THREE.Euler();
  group.userData.list = list;
  group.userData.fill = () => {
  const rnd = seeded(4242), all = [], wide = WORLD.half * 2 - 1600, count = Math.round(2600 * (wide / 5600) ** 2); list.length = 0; // as close together on every map
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * wide, z = (rnd() - 0.5) * wide, s = 1.5 + rnd() ** 5 * 15;
    const y = terrain.heightAt(x, z);
    if (y > -12) continue;
    q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.5), s));
    if (s > 2.5) list.push([x, y, z, s]);
    all.push([m, new THREE.Color().setScalar(0.6 + rnd() * 0.7)]);
  }
  tiles(group, geo, mat, all);
  };
  return group;
}

function scatterTrees(terrain) {
  const group = new THREE.Group(), f = craggy(terrain);
  const find = () => {
  const rnd = seeded(777), spots = [], wide = WORLD.woods, tries = 400000 * (wide / 4600) ** 2;
  for (let i = 0; i < tries && spots.length < 9000 * Math.max(1, WORLD.wide); i++) {
    const x = (rnd() - 0.5) * wide, z = (rnd() - 0.5) * wide, low = terrain.heightAt(x, z);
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
  group.userData.fill = () => { const { rnd, spots } = find(); tiles(group, g, mat, spots.map(([x, y, z, s, a]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), q.setFromEuler(lean.set((rnd() - 0.5) * 0.12, a, (rnd() - 0.5) * 0.12)), new THREE.Vector3(s * (0.85 + rnd() * 0.4), s * (0.8 + rnd() * 0.45), s * (0.85 + rnd() * 0.4)));
    const v = 0.65 + rnd() * 0.6;
    return [m, new THREE.Color().setRGB(v * (0.9 + rnd() * 0.45), v, v * (0.7 + rnd() * 0.35))];
  })); };
  return group;
}
