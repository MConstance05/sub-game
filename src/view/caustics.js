// The net of light that the waves throw down into the sea. It is worked out as it happens in nature: a sheet of rays goes through a rippled
// surface, which bends each of them a little, and where they crowd together it is bright. One small square picture that repeats, drawn anew
// in every frame in which something under water is lit by the day. Smaller copies of it (its mipmaps) serve as the blur of deeper water.
import * as THREE from 'three';
import { shared } from './water.js';

const SIZE = 512, NET = 150, OVER = 0.22; // pixels, the rays along each side, and how far the sheet hangs over the edges, so that rays that cross them come in on the other side
export const TILE = 34; // metres
let seed = 91; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const WAVES = Array.from({ length: 14 }, (_, i) => { const r = 2 + i * 0.62, a = rnd() * 6.2832, x = Math.round(Math.cos(a) * r), y = Math.round(Math.sin(a) * r) || 1, k = Math.hypot(x, y); return [x, y, rnd() * 6.2832, 1 / k ** 1.25, Math.sqrt((9.81 * 6.2832 * k) / TILE) * 0.62]; }); // whole waves to each side, so that it repeats
const f = (v) => v.toFixed(4);

const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); target.texture.anisotropy = 4;
export const causticUniforms = { uCaustics: { value: target.texture }, uCausticLight: { value: 0 } }; // the light: how bright the day is, 0 when nothing near is within its reach
const scene = new THREE.Scene(), eye = new THREE.Camera(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(1 + 2 * OVER, 1 + 2 * OVER, NET, NET), new THREE.ShaderMaterial({
  uniforms: { uTime: shared.uTime }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `uniform float uTime; varying vec2 vWas;
    void main() { vec2 p = position.xy + 0.5, g = vec2(0.0); ${WAVES.map(([x, y, q, a, w]) => `g += vec2(${f(x * a)}, ${f(y * a)}) * cos(6.2831853 * dot(vec2(${x}.0, ${y}.0), p) + ${f(q)} + uTime * ${f(w)});`).join(' ')}
      vWas = p; gl_Position = vec4((p + g * 0.0062) * 2.0 - 1.0, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec2 vWas; void main() { vec2 a = dFdx(vWas), b = dFdy(vWas); float much = abs(a.x * b.y - a.y * b.x) * ${(SIZE * SIZE).toFixed(1)}; gl_FragColor = vec4(vec3(min(much, 5.0) * 0.2), 1.0); }`, // the whole sheet, spread evenly, comes to 0.2
})); mesh.frustumCulled = false; scene.add(mesh);

export function drawCaustics(renderer) {
  const was = renderer.getRenderTarget(), auto = renderer.autoClear, c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha(); renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 1); renderer.autoClear = true; renderer.render(scene, eye); renderer.setRenderTarget(was); renderer.setClearColor(c, a); renderer.autoClear = auto;
}
export async function warmCaustics(renderer) { await renderer.compileAsync(scene, eye); drawCaustics(renderer); }

// For a hull at w that faces n: how much brighter the net of light makes it there than plain daylight. By 200 m there is nothing left of it
export const CAUSTIC_GLSL = /* glsl */ `
  uniform sampler2D uCaustics; uniform float uCausticLight;
  float causticAt(vec3 w, vec3 n, vec3 sun) {
    float deep = max(-w.y, 0.0); vec3 l = normalize(vec3(sun.x * 0.75, max(sun.y, 0.15), sun.z * 0.75)); // bent steeper as it goes in
    float face = max(dot(n, l), 0.0); if (face <= 0.0 || deep > 230.0) return 0.0;
    vec2 p = w.xz + l.xz / l.y * deep; float blur = clamp((deep - 9.0) / 42.0, 0.0, 3.2);
    float a = textureLod(uCaustics, p / ${TILE.toFixed(1)}, blur + clamp(log2(length(fwidth(p)) * ${(SIZE / TILE).toFixed(2)}), 0.0, 6.0)).r, b = textureLod(uCaustics, vec2(p.y, -p.x) / ${(TILE * 1.73).toFixed(1)} + 0.37, blur + 0.4 + clamp(log2(length(fwidth(p)) * ${(SIZE / TILE / 1.73).toFixed(2)}), 0.0, 6.0)).r; // two of different sizes, so that no repeat shows
    float net = a * 5.0 * 0.62 + b * 5.0 * 0.38 - 0.62; return max(net, 0.0) * face * exp(-pow(deep / 92.0, 2.0) * 0.9) * smoothstep(0.0, 1.5, deep);
  }`;
