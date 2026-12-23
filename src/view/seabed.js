// The visible sea floor and islands, using the same height data the simulation collides with.
import * as THREE from 'three';
import { WORLD } from '../sim/constants.js';
import { shared, MURK } from './water.js';

// Tints anything below the waterline when it is seen from above, as if through water
export const SEEN_THROUGH_WATER = /* glsl */ `
  if (uUnder < 0.5 && vSeaPos.y < 0.0) gl_FragColor.rgb = mix(vec3(0.012, 0.10, 0.17), gl_FragColor.rgb, exp(vSeaPos.y * 0.055));
  #include <fog_fragment>
  #ifndef OWN_LIGHT
  #define OWN_LIGHT 0.05
  #endif
  // How bright things stay with no daylight left: rock almost nothing, a hull just enough to steer by
  if (uUnder > 0.5) gl_FragColor.rgb = murk(gl_FragColor.rgb * mix(OWN_LIGHT, 1.0, pow(daylight(uEye.y), 0.6)), vSeaPos, uFog);`;

export function createSeabed(terrain) { // group.userData.rocks lists every boulder as [x, y, z, size]
  const { n, size, data } = terrain;
  const group = new THREE.Group();
  const at = (i, j) => data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaPos = position; vSeaN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; varying vec3 vSeaN; uniform sampler2D uNormals; uniform float uTime, uUnder; uniform vec3 uSun, uFog;' + MURK)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 wp = vSeaPos; vec3 wn = normalize(vSeaN);
        float n1 = texture2D(uNormals, wp.xz / 310.0).b, n2 = texture2D(uNormals, wp.xz / 71.0).b;
        float n3 = texture2D(uNormals, wp.xz / 13.0).b;
        float far = smoothstep(150.0, 900.0, length(vViewPosition));
        float n4 = mix(texture2D(uNormals, vec2(wp.x + wp.z, wp.y * 2.2) / 47.0).b, n2, far); // strata on cliffs
        float mixn = n1 * 0.4 + n2 * 0.35 + n3 * 0.25;
        float steep = smoothstep(0.88, 0.70, wn.y + (n2 - 0.5) * 0.12);
        vec3 sand = mix(vec3(0.25, 0.23, 0.17), vec3(0.56, 0.51, 0.38), smoothstep(0.25, 0.75, mixn));
        vec3 rock = mix(vec3(0.085, 0.09, 0.085), vec3(0.27, 0.26, 0.23), n4 * 0.6 + n3 * 0.4);
        vec3 weed = mix(vec3(0.07, 0.12, 0.06), vec3(0.17, 0.20, 0.09), n3);
        vec3 c = mix(sand, rock, steep);
        float growth = smoothstep(-150.0, -40.0, wp.y) * smoothstep(-3.0, -14.0, wp.y) * smoothstep(0.42, 0.6, n1 * 0.5 + n2 * 0.5);
        c = mix(c, weed, growth * 0.75);
        if (wp.y > -4.0) {
          vec3 beach = mix(vec3(0.62, 0.54, 0.40), vec3(0.74, 0.67, 0.52), n3);
          vec3 grass = mix(vec3(0.07, 0.13, 0.04), vec3(0.19, 0.25, 0.09), mixn);
          vec3 land = mix(beach, grass, smoothstep(4.0, 11.0, wp.y + n2 * 6.0));
          land = mix(land, mix(vec3(0.16, 0.15, 0.13), vec3(0.42, 0.39, 0.34), n4 * 0.5 + n3 * 0.5), steep);
          land *= mix(0.55, 1.0, smoothstep(0.2, 2.0, wp.y));
          c = mix(c, land, smoothstep(-4.0, 0.5, wp.y));
        }
        diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 b = (texture2D(uNormals, wp.xz / 19.0).xy + texture2D(uNormals, wp.xz / 83.0).xy + texture2D(uNormals, wp.zx / 6.0).xy * 0.6) - 1.3;
        float bk = smoothstep(500.0, 60.0, length(vViewPosition));
        normal = normalize(normal + mat3(viewMatrix) * vec3(b.x, 0.0, b.y) * (1.1 + steep * 1.2) * bk);`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if (wp.y < 0.0) { // light rippling through the surface
          vec2 cp = wp.xz + wp.y * uSun.xz / uSun.y;
          float c1 = texture2D(uNormals, cp / 34.0 + uTime * 0.012).b, c2 = texture2D(uNormals, cp.yx / 27.0 - uTime * 0.015).b;
          float ca = pow(1.0 - abs(c1 - c2) * 1.7, 9.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * ca * 2.4 * exp(wp.y * 0.018) * max(wn.y, 0.0) * vec3(0.7, 1.0, 0.95);
        }`)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  };

  const chunk = 45;
  for (let cj = 0; cj < n - 1; cj += chunk) {
    for (let ci = 0; ci < n - 1; ci += chunk) {
      const w = chunk + 1, pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), idx = [];
      for (let j = 0; j < w; j++) {
        for (let i = 0; i < w; i++) {
          const gi = ci + i, gj = cj + j, k = (j * w + i) * 3;
          pos[k] = gi * size - WORLD.half; pos[k + 1] = at(gi, gj); pos[k + 2] = gj * size - WORLD.half;
          const dx = at(gi - 1, gj) - at(gi + 1, gj), dz = at(gi, gj - 1) - at(gi, gj + 1), len = Math.hypot(dx, 2 * size, dz);
          nor[k] = dx / len; nor[k + 1] = (2 * size) / len; nor[k + 2] = dz / len;
          if (i < chunk && j < chunk) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setIndex(idx);
      group.add(new THREE.Mesh(g, mat));
    }
  }
  const rocks = scatterRocks(terrain);
  group.userData.rocks = rocks.userData.list;
  group.add(rocks, ...scatterTrees(terrain));
  return group;
}

function throughWater(mat) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 seaP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nseaP = instanceMatrix * seaP;\n#endif\nvSeaPos = (modelMatrix * seaP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos; uniform float uUnder; uniform vec3 uFog;' + MURK)
      .replace('#include <fog_fragment>', SEEN_THROUGH_WATER);
  };
  return mat;
}
export { throughWater };

function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function scatterRocks(terrain) {
  const rnd = seeded(4242), geo = new THREE.IcosahedronGeometry(1, 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.22 * Math.sin(x * 3.1 + y * 2.3) + 0.16 * Math.sin(z * 4.7 + x * 2.1) + 0.1 * Math.sin(y * 7.3);
    p.setXYZ(i, x * k, y * k * 0.8, z * k);
  }
  geo.computeVertexNormals();
  const mat = throughWater(new THREE.MeshStandardMaterial({ color: 0x4a4943, roughness: 1, flatShading: true }));
  const list = [], count = 2600, mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * 5600, z = (rnd() - 0.5) * 5600, s = 1.5 + rnd() ** 5 * 15;
    const y = terrain.heightAt(x, z);
    if (y > -12) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); mesh.setColorAt(i, c.setScalar(1)); continue; }
    q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.5), s));
    mesh.setMatrixAt(i, m);
    if (s > 2.5) list.push([x, y, z, s]);
    mesh.setColorAt(i, c.setScalar(0.6 + rnd() * 0.7));
  }
  mesh.frustumCulled = false;
  mesh.userData.list = list;
  return mesh;
}

function scatterTrees(terrain) {
  const rnd = seeded(777), spots = [];
  for (let i = 0; i < 140000 && spots.length < 3200; i++) {
    const x = (rnd() - 0.5) * 4600, z = (rnd() - 0.5) * 4600, y = terrain.heightAt(x, z);
    if (y < 9 || y > 135) continue;
    const slope = Math.hypot(terrain.heightAt(x + 8, z) - y, terrain.heightAt(x, z + 8) - y) / 8;
    if (slope < 0.95) spots.push([x, y, z, 0.7 + rnd() * 0.8, rnd() * 6.28]);
  }
  const crown = new THREE.ConeGeometry(2.7, 9.5, 7, 3); crown.translate(0, 7, 0);
  const trunk = new THREE.CylinderGeometry(0.28, 0.4, 3.4, 5); trunk.translate(0, 1.2, 0);
  const p = crown.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.28 * Math.sin(i * 12.9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  crown.computeVertexNormals();
  const parts = [[crown, 0x2c4a22], [trunk, 0x4a3a28]].map(([g, color]) => {
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }), spots.length);
    mesh.frustumCulled = false;
    return mesh;
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  spots.forEach(([x, y, z, s, a], i) => {
    m.compose(new THREE.Vector3(x, y - 0.5, z), q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s * (0.85 + (i % 7) * 0.06), s));
    for (const part of parts) part.setMatrixAt(i, m);
    parts[0].setColorAt(i, c.setRGB(0.8 + (i % 5) * 0.12, 0.85 + (i % 3) * 0.12, 0.8));
  });
  return parts;
}
