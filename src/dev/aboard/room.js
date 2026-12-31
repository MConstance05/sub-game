// A finished room of the new submarine, drawn from the file tools/boat/model writes: one mesh with one material for everything solid, and small ones for lettering, lamps, displays and
// signal lamps. The light was worked out beforehand and lies in the points, four numbers for four groups of lamps (white, displays, red, battery lanterns): `light` mixes them, so
// lamps can dim, flicker and fail for nothing. What shines back comes from a picture of the room taken in the room itself whenever the light changes.
import * as THREE from 'three';

export const SURFACES = ['paint', 'steel', 'plastic', 'vinyl', 'floor', 'lagging', 'rubber', 'gloss', 'grille', 'cloth', 'wood', 'tread'];
const PER_METRE = [2, 3.3, 4, 5, 1.64, 1.6, 5, 2, 20, 8, 2, 5]; // how often each tile fits into a metre
const TYPES = { float32: Float32Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array, uint16: Uint16Array };
export async function readRoom(url) { // see the end of tools/boat/model/build_room.py
  const b = new Uint8Array(await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), a = {};
  for (const [k, { type, at, rows, each, bytes, kind, lo, step }] of Object.entries(head.arrays)) {
    const array = new TYPES[type](rows * each), all = rows * each, from = 4 + n + at, whole = type !== 'float32', wide = bytes === 2 && !whole;
    if (kind === 'high') { let top = 0; for (let i = 0; i < all; i++) { const v = top - (b[from + i] | (b[from + all + i] << 8) | (b[from + 2 * all + i] << 16)); array[i] = v; if (v >= top) top = v + 1; } }
    else for (let c = 0; c < each; c++) { let v = 0; for (let r = 0; r < rows; r++) { const i = c * rows + r, z = b[from + i] | (b[from + all + i] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; if (wide) v &= 0xffff; array[r * each + c] = whole ? v : v * step[c] + lo[c]; } }
    a[k] = { array, each };
  }
  return { ...head, a };
}
export async function readSurfaces(url) { // two pictures side by side become the four channels of each layer
  const bits = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' }), S = bits.width / 2, n = bits.height / S, c = Object.assign(document.createElement('canvas'), { width: bits.width, height: bits.height }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bits, 0, 0);
  const p = g.getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(S * S * n * 4); for (let y = 0; y < S * n; y++) for (let x = 0; x < S; x++) { const i = (y * 2 * S + x) * 4, j = (y * S + x) * 4; d[j] = p[i]; d[j + 1] = p[i + 1]; d[j + 2] = p[i + S * 4]; d[j + 3] = p[i + S * 4 + 1]; }
  const t = new THREE.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// The three ways the room is lit, and what a power cut leaves. Colours of the four groups, already with their strength; `shine`: how bright the lamps themselves look
export const LIGHTS = {
  white: { white: [104, 106, 100], screen: [0.10, 0.16, 0.18], red: [0, 0, 0], lantern: [0, 0, 0], shine: [5.5, 5.6, 5.2], night: [0.05, 0.03, 0.03] },
  night: { white: [8, 11, 15], screen: [0.45, 0.8, 0.95], red: [62, 9, 5], lantern: [0, 0, 0], shine: [0.045, 0.055, 0.07], night: [3.4, 0.34, 0.16] },
  reserve: { white: [0, 0, 0], screen: [0.22, 0.36, 0.42], red: [205, 15, 7], lantern: [2100, 1650, 1000], shine: [0.03, 0.03, 0.03], night: [7.5, 0.55, 0.22] },
};
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const LIT = /* glsl */ `
  uniform vec3 uWhite, uScreen, uRed, uLantern; uniform vec4 uTop; uniform samplerCube uRoom; uniform vec3 uFrom, uLow, uHigh; uniform float uShine;
  vec3 falls(vec4 l) { l = l * l * uTop; return uWhite * l.x + uScreen * l.y + uRed * l.z + uLantern * l.w; }
  vec3 mirrored(vec3 p, vec3 r, float rough) { vec3 a = (uHigh - p) / r, b = (uLow - p) / r, m = max(a, b); float t = min(min(m.x, m.y), m.z); return textureLod(uRoom, (p + r * t - uFrom) * vec3(1.0, 1.0, 1.0), rough * 6.0).rgb * uShine; }
  vec2 sheen(float rough, float nv) { vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return vec2(-1.04, 1.04) * a + r.zw; }`;

export function createRoom(data, surfaces, words, { screens = null } = {}) {
  const g = new THREE.Group(), low = new THREE.Vector3(-4.2, 2.9, -23.9), high = new THREE.Vector3(4.2, 5.35, -12.95), from = new THREE.Vector3(0, 4.75, -19.4), target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const u = { uWhite: { value: new THREE.Vector3() }, uScreen: { value: new THREE.Vector3() }, uRed: { value: new THREE.Vector3() }, uLantern: { value: new THREE.Vector3() }, uTop: { value: new THREE.Vector4(...data.top) }, uRoom: { value: target.texture }, uFrom: { value: from }, uLow: { value: low }, uHigh: { value: high }, uShine: { value: 0 }, uLayers: { value: surfaces }, uPer: { value: PER_METRE }, uLamp: { value: new THREE.Vector3() }, uNight: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uWords: { value: words }, uScreens: { value: screens }, uBright: { value: 1 } };
  const at = (k, name, norm) => { const { array, each } = data.a[k]; return [name, new THREE.BufferAttribute(array, each, norm)]; }, geo = (l, index) => { const q = new THREE.BufferGeometry(); for (const [n, a] of l) q.setAttribute(n, a); if (index) q.setIndex(new THREE.BufferAttribute(index, 1)); return q; }, mesh = (q, o) => { const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: u, ...o })); m.frustumCulled = false; m.matrixAutoUpdate = false; g.add(m); return m; };
  const solid = mesh(geo([at('position', 'position'), at('normal', 'normal', true), at('uv', 'uv'), at('color', 'aColor', false), at('light', 'aLight', true)], data.a.index.array), {
    vertexShader: 'attribute vec4 aColor, aLight; varying vec3 vP, vN, vC; varying vec2 vU; varying vec4 vL; flat varying int vS; uniform float uPer[12]; void main() { vP = position; vN = normal; vC = pow(aColor.rgb / 255.0, vec3(2.2)); vS = int(aColor.a + 0.5); vU = uv * uPer[vS]; vL = aLight; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `precision highp sampler2DArray; varying vec3 vP, vN, vC; varying vec2 vU; varying vec4 vL; flat varying int vS; uniform sampler2DArray uLayers; ${LIT}
      void main() {
        vec4 s = texture(uLayers, vec3(vU, float(vS))); vec3 n = normalize(vN), v = normalize(cameraPosition - vP), px = dFdx(vP), py = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU);
        vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, w = a * ux.y + b * uy.y; float k = inversesqrt(max(max(dot(t, t), dot(w, w)), 1e-20)); vec2 e = s.xy * 2.0 - 1.0; vec3 m = normalize(n + (t * e.x + w * e.y) * k);
        vec3 dx = dFdx(m), dy = dFdy(m); float metal = vS == 1 || vS == 11 ? 0.6 : 0.0, rough = sqrt(min(1.0, s.z * s.z + min(0.5, 0.6 * (dot(dx, dx) + dot(dy, dy))))), nv = clamp(abs(dot(m, v)), 0.02, 1.0); vec3 own = vC * s.w * 2.0, light = falls(vL), way = normalize(vec3(-clamp(vP.x, -1.0, 1.0) * 0.5, 0.85, 0.0));
        light *= clamp(1.0 + 1.1 * dot(m - n, way), 0.35, 1.7); vec3 f0 = mix(vec3(0.04), own, metal); vec2 q = sheen(rough, nv); float seen = clamp(dot(light, vec3(0.33)) * 4.0 / (dot(uWhite, vec3(0.33)) * 0.006 + dot(uRed, vec3(0.33)) * 0.002 + 0.05), 0.0, 1.0);
        vec3 c = own * light * (1.0 - metal) + mirrored(vP, reflect(-v, m), rough) * (f0 * q.x + q.y) * seen; gl_FragColor = vec4(c, 1.0); ${OUT}
      }` });
  const flat = (l, more = () => ({})) => { const p = [], uv = [], idx = [], extra = {}; l.forEach((o, i) => { for (const q of o.p) p.push(...q); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); for (const [k, v] of Object.entries(more(o))) for (let j = 0; j < 4; j++) (extra[k] ??= []).push(...(Array.isArray(v[0]) ? v[j] : v)); }); const q = geo([['position', new THREE.Float32BufferAttribute(p, 3)], ['uv', new THREE.Float32BufferAttribute(uv, 2)]], new Uint16Array(idx)); for (const [k, v] of Object.entries(extra)) q.setAttribute(k, new THREE.Float32BufferAttribute(v, v.length / (l.length * 4))); return q; };
  const wi = new Uint16Array((data.a['word.position'].array.length / 12) * 6); for (let i = 0; i < wi.length / 6; i++) wi.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  mesh(geo([at('word.position', 'position'), at('word.uv', 'uv'), at('word.ink', 'aInk', true), at('word.back', 'aBack', true), at('word.light', 'aLight', true)], wi), { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec4 aInk, aBack, aLight; varying vec4 vI, vB, vL; varying vec2 vU; void main() { vI = aInk; vB = aBack; vL = aLight; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec4 vI, vB, vL; varying vec2 vU; uniform sampler2D uWords; ${LIT} void main() { float a = texture2D(uWords, vec2(vU.x, 1.0 - vU.y)).r; vec4 c = mix(vB, vI, a); if (c.a < 0.02) discard; gl_FragColor = vec4(pow(c.rgb, vec3(2.2)) * falls(vL), c.a); ${OUT} }` });
  mesh(flat(data.lamps, (o) => ({ aKind: [['white', 'screen', 'red', 'lantern'].indexOf(o.group)] })), { vertexShader: 'attribute float aKind; varying float vK; varying vec2 vU; varying vec3 vP; void main() { vK = aKind; vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float vK; varying vec2 vU; varying vec3 vP; uniform vec3 uLamp, uNight, uGlow; void main() { vec3 c = vK < 0.5 ? uLamp : vK < 2.5 ? uNight : uGlow; vec2 e = min(vU, 1.0 - vU); float r = 0.72 + 0.28 * smoothstep(0.0, 0.16, min(e.x, e.y * 3.0)), p = 0.94 + 0.06 * sin(vP.z * 700.0) * sin(vP.x * 700.0); gl_FragColor = vec4((c + 0.02) * r * p, 1.0); ${OUT} }` });
  const dots = mesh(flat(data.dots, (o) => { const c = new THREE.Color(o.c); return { aC: [c.r, c.g, c.b] }; }), { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute vec3 aC; varying vec3 vC; varying vec2 vU; void main() { vC = aC; vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vC; varying vec2 vU; uniform float uBright; void main() { float d = length(vU), a = smoothstep(1.0, 0.8, d); if (a < 0.02) discard; gl_FragColor = vec4(vC * uBright * (1.7 - 0.9 * d), a); ${OUT} }` });
  const me = { group: g, solid, dots, data, uniforms: u, target,
    // where: (id) => [x, y, w, h], the place of a display's picture, 0 to 1 from the upper left corner
    show(where, texture) { const l = data.screens.filter((s) => where(s.id)); mesh(flat(l, (o) => { const [x, y, w, h] = where(o.id); return { aAt: [[x, y + h], [x + w, y + h], [x + w, y], [x, y]] }; }), { uniforms: { ...u, uScreens: { value: texture } },
      vertexShader: 'attribute vec2 aAt; varying vec2 vA, vU; varying vec3 vP; void main() { vA = aAt; vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vA, vU; varying vec3 vP; uniform sampler2D uScreens; uniform float uBright; ${LIT} void main() { vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), v = normalize(cameraPosition - vP); float nv = clamp(abs(dot(n, v)), 0.02, 1.0); if (dot(n, v) < 0.0) n = -n; vec3 c = texture2D(uScreens, vA).rgb * uBright * (0.72 + 0.28 * nv); c += mirrored(vP, reflect(-v, n), 0.22) * (0.02 + 0.6 * pow(1.0 - nv, 5.0)); gl_FragColor = vec4(c, 1.0); ${OUT} }` }); return this; },
    light(name, k = 1) { const l = LIGHTS[name]; u.uWhite.value.set(...l.white).multiplyScalar(k); u.uScreen.value.set(...l.screen); u.uRed.value.set(...l.red); u.uLantern.value.set(...l.lantern); u.uLamp.value.set(...l.shine).multiplyScalar(k); u.uNight.value.set(...l.night); u.uGlow.value.set(...l.lantern).multiplyScalar(0.004); u.uBright.value = { white: 1.0, night: 0.62, reserve: 0.7 }[name]; this.stale = true; }, stale: true,
    mirror(renderer) { if (!this.stale) return; this.stale = false; const cube = new THREE.CubeCamera(0.05, 30, target), s = new THREE.Scene(), map = renderer.toneMapping, was = g.parent; renderer.toneMapping = THREE.NoToneMapping; u.uShine.value = 0; u.uRoom.value = null; s.add(g); cube.position.copy(from); cube.update(renderer, s); u.uRoom.value = target.texture; u.uShine.value = 1; renderer.toneMapping = map; was?.add(g); if (!was) s.remove(g); },
    dispose() { for (const m of g.children) { m.geometry.dispose(); m.material.dispose(); } target.dispose(); } };
  me.light('white'); return me;
}
