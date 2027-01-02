// The sea floor close by. The rules of the game know it as flat triangles twenty metres wide. Round the boat it is drawn again far more finely, with
// curves between the same points and small ups and downs, by a net that moves along with the boat and takes its heights from a picture of the map.
// Here too are the pictures of stone and of gravel that floor and boulders are covered with, drawn once by the graphics card while the game loads
import * as THREE from 'three';
import { shared } from './water.js';
import { ROW, LIST } from './groundshader.js';
import { BLOCK, PARTS, SIDE } from '../sim/isles.js';

const SIZES = { high: [1.25, 192, 5, 160], medium: [1.75, 136, 7, 114], low: [3, 80, 10, 80] }; // width of a square and how many in a row, close by and further off

const picture = (name, data, w, h) => { const old = shared[name].value, t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; if (old.type === THREE.FloatType) old.dispose(); shared[name].value = t; };
export const WIDE = SIDE + 2; // a tile with one more place all round
export function mapGround(terrain) { // for the map there is now. Returns the tiles, for the meshes
  const { data, n, size, fine: { index, tiles, m }, heightAt } = terrain, half = ((n - 1) * size) / 2, step = size / PARTS, many = tiles.length / SIDE ** 2, high = Math.max(1, Math.ceil(many / ROW)), all = new Float32Array(ROW * WIDE * (LIST + high * WIDE)), first = ROW * WIDE * LIST;
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) all[b * ROW * WIDE + a] = index[b * m + a];
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
    const t = index[b * m + a]; if (t < 0) continue; const o = first + Math.floor(t / ROW) * WIDE * ROW * WIDE + (t % ROW) * WIDE, x0 = a * BLOCK * size - half, z0 = b * BLOCK * size - half;
    for (let j = 0; j < SIDE; j++) all.set(tiles.subarray((t * SIDE + j) * SIDE, (t * SIDE + j + 1) * SIDE), o + (j + 1) * ROW * WIDE + 1);
    for (let k = -1; k <= SIDE; k++) for (const e of [-1, SIDE]) { all[o + (k + 1) * ROW * WIDE + e + 1] = heightAt(x0 + e * step, z0 + k * step); all[o + (e + 1) * ROW * WIDE + k + 1] = heightAt(x0 + k * step, z0 + e * step); }
  }
  picture('uLandNet', all, ROW * WIDE, LIST + high * WIDE);
  const old = shared.uGround.value, t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; if (old.type === THREE.FloatType) old.dispose();
  shared.uGround.value = t; shared.uGroundAt.value.set(half, size, n - 1, 1); return all.subarray(first);
}

// One mesh for both nets. The place in the net, and as its height which of the two it is
function net([, a, , b]) {
  const pos = [], idx = [];
  for (const [m, which] of [[a, 0], [b, 1]]) {
    const from = pos.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) pos.push(i - m / 2, which, j - m / 2);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = from + j * (m + 1) + i; idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function createPatch(material) {
  const mesh = new THREE.Mesh(net(SIZES.high), material); mesh.frustumCulled = false; mesh.visible = false; let made = 'high';
  // For a spectator in clear water the outer net reaches twice as far, or the coarse ground behind it would show its corners
  // Once a frame. Whole squares at a time, so that the ground does not swim as the net moves over it
  mesh.userData.follow = (on, camera, quality) => {
    const { uPatchA: { value: A }, uPatchB: { value: B }, uEye: { value: e } } = shared; mesh.visible = on; if (!on) { A.w = B.w = 0; return; }
    if (made !== quality && SIZES[quality]) { made = quality; mesh.geometry.dispose(); mesh.geometry = net(SIZES[quality]); }
    const [s, a, S0, b] = SIZES[made], S = S0 * (shared.uClear.value > 0 ? 2 : 1), x = (e.x + camera.x) / 2, z = (e.z + camera.z) / 2, near = Math.hypot(e.x - camera.x, e.z - camera.z) < 400, X = near ? x : camera.x, Z = near ? z : camera.z;
    A.set(Math.round(X / s) * s, Math.round(Z / s) * s, s, (s * a) / 2); B.set(Math.round(X / S) * S, Math.round(Z / S) * S, S, (S * b) / 2);
  };
  return mesh;
}

const BAKE = /* glsl */ `
  varying vec2 vAt; uniform float uStone;
  vec3 hash(vec2 p, vec2 per) { p = mod(p, per); vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  float smoothed(vec2 p, vec2 per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(hash(i, per).x, hash(i + vec2(1, 0), per).x, f.x), mix(hash(i + vec2(0, 1), per).x, hash(i + vec2(1, 1), per).x, f.x), f.y); }
  float clouds(vec2 u, float per) { float s = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { s += k * smoothed(u * per, vec2(per)); per *= 2.0; k *= 0.5; u += 0.37; } return s; }
  float ridges(vec2 u, float per) { float s = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { s += k * (1.0 - abs(smoothed(u * per, vec2(per)) * 2.0 - 1.0)); per *= 2.0; k *= 0.52; u += 0.37; } return s; }
  // Broken stone: every piece lies a little askew, with a gap between it and the next. x: height, y: how far it is to the gap
  vec2 pieces(vec2 u, vec2 per) {
    vec2 p = u * per, i = floor(p), f = p - i, best = vec2(0.0); float a = 9.0, b = 9.0; vec3 id = vec3(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec3 h = hash(i + g, per); vec2 r = g + h.xy - f; float d = dot(r, r); if (d < a) { b = a; a = d; best = r; id = hash(i + g + 17.0, per); } else b = min(b, d); }
    return vec2(id.z * 0.55 + dot(best, id.xy - 0.5) * 0.9, sqrt(b) - sqrt(a));
  }
  vec2 stone(vec2 u) {
    vec2 w = u + (vec2(clouds(u, 3.0), clouds(u + 0.31, 3.0)) - 0.5) * 0.22 + (vec2(clouds(u + 0.6, 17.0), clouds(u + 0.8, 17.0)) - 0.5) * 0.035; vec2 a = pieces(w, vec2(3.0, 5.0)), b = pieces(w + 0.2, vec2(8.0, 14.0)), c = pieces(w + 0.7, vec2(23.0, 31.0));
    // the gaps are worn away in places, or the stone would look like paving
    float worn = smoothstep(0.42, 0.62, clouds(u + 0.15, 5.0)), worn2 = smoothstep(0.40, 0.60, clouds(u + 0.75, 9.0)), gap = mix(smoothstep(-0.02, 0.09 + 0.12 * worn, a.y), 1.0, worn * 0.8), chip = mix(smoothstep(-0.05, 0.20, b.y), 1.0, worn2 * 0.85);
    float bed = w.y * 7.0 + clouds(u, 3.0) * 2.0, beds = smoothstep(0.0, 0.25, fract(bed)) * smoothstep(1.0, 0.8, fract(bed)), rough = ridges(u, 5.0), fine = clouds(u, 28.0);
    float h = a.x * 0.42 * mix(0.6, 1.0, gap) + b.x * 0.20 * chip + c.x * 0.05 + rough * 0.42 + fine * 0.16 + beds * 0.07;
    return vec2(h, mix(0.45, 1.0, gap) * mix(0.75, 1.0, chip) * mix(0.8, 1.0, beds) * smoothstep(0.25, 0.70, rough * 0.75 + fine * 0.45));
  }
  vec2 grit(vec2 u) { // y: 0 to 0.5 plain sand, above that a pebble or a bit of shell
    float h = clouds(u, 7.0) * 0.30 + clouds(u, 90.0) * 0.10, kind = 0.45 * clouds(u + 0.5, 40.0);
    for (int k = 0; k < 3; k++) { float per = k == 0 ? 13.0 : k == 1 ? 31.0 : 67.0; vec2 p = u * per, i = floor(p), f = p - i;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec3 a = hash(i + g + 3.0, vec2(per)), b = hash(i + g + 29.0, vec2(per)); if (b.x < 0.62) continue;
        float t = b.y * 6.283, r = 0.16 + 0.26 * a.z; vec2 o = g + 0.2 + 0.6 * a.xy - f; o = vec2(o.x * cos(t) + o.y * sin(t), (o.y * cos(t) - o.x * sin(t)) * (1.0 + b.z * 0.9)) / r; o *= 1.0 + 0.16 * sin(atan(o.y, o.x) * 3.0 + b.z * 20.0); float d = dot(o, o);
        if (d < 1.0) { float top = sqrt(1.0 - d) * r * 5.2 / per; h = max(h, h * 0.6 + top + 0.12); kind = max(kind, 0.55 + 0.45 * hash(i + g + 41.0, vec2(per)).x); } } }
    return vec2(h, kind);
  }
  vec2 made(vec2 u) { return uStone > 0.5 ? stone(u) : grit(u); }
  void main() { float e = 1.0 / 1024.0; vec2 u = vAt * 0.5 + 0.5, m = made(u); vec2 s = vec2(made(u + vec2(e, 0.0)).x, made(u + vec2(0.0, e)).x) - m.x; gl_FragColor = vec4(m, clamp(s / e * (uStone > 0.5 ? 0.045 : 0.05) + 0.5, 0.0, 1.0)); }`;
export async function bakeGround(renderer) {
  const u = { uStone: { value: 1 } }, mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE });
  const scene = new THREE.Scene(), eye = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  const [rock, grit] = [0, 1].map(() => new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 }));
  // A picture needs another program than the screen does, so it is asked for with the picture in place. Otherwise the drawing below asks for it, and the page stands still until it is there
  let was = renderer.getRenderTarget(); renderer.setRenderTarget(rock); const ready = renderer.compileAsync(scene, eye); renderer.setRenderTarget(was); await ready;
  was = renderer.getRenderTarget(); for (const [name, stone, t] of [['uRock', 1, rock], ['uGrit', 0, grit]]) {
    u.uStone.value = stone; renderer.setRenderTarget(t); renderer.render(scene, eye); shared[name].value = t.texture;
  }
  renderer.setRenderTarget(was); quad.geometry.dispose(); mat.dispose();
}
