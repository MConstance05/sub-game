// The light under water. The sun's rays are sent through the sea as it is at this moment, with all its waves and ripples; each is bent where it goes in (Snell's law), and
// where they crowd together it is bright. How crowded they are is caught at several depths, in pictures laid out over the real sea: small and sharp round the boat, wide
// round the camera. All that is lit under water looks the light up there (seaSun in sealightshader.js), and so do the shafts of light in the water itself, so that
// the net on a hull, the one on the sea floor and the shafts between them all belong to the same waves.
import * as THREE from 'three';
import { shared, SUN, SLOPE_GLSL, daylight } from './water.js';
import { WATER, WIDE, FINE, REACH, FIELD_GLSL } from './sealightshader.js';
import { SHADE_GLSL } from './nearshader.js';

// fine, wide: dots along the side of each picture; rays: along each side of the sheet; steps: along each line of sight through the shafts; share: the size of their picture against the screen
const LEVELS = { low: { fine: 640, wide: 512, rays: 256, steps: 12, share: 0.125 }, medium: { fine: 768, wide: 768, rays: 420, steps: 20, share: 0.2 }, high: { fine: 1024, wide: 1024, rays: 512, steps: 32, share: 0.25 } };
const SPAN = { fine: 172, wide: 520 }, OVER = 0.12; // metres across; how far the sheet of rays hangs over each edge
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const film = (name) => { const t = new THREE.WebGLArrayRenderTarget(8, 8, name === 'fine' ? FINE : WIDE.length, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 4; return t; };
const sheets = { fine: film('fine'), wide: film('wide') }, slopes = {}, eye = new THREE.Camera(), scene = new THREE.Scene(), scene2 = new THREE.Scene(), scene3 = new THREE.Scene(), scene4 = new THREE.Scene(), scene5 = new THREE.Scene(), drafts = {};
for (const k of ['fine', 'wide']) slopes[k] = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });

for (const [k, samples] of [['fine', 4], ['wide', 0]]) drafts[k] = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples }); // the sheet is drawn here first: where it folds, its triangles are thinner than a dot and would leave a string of beads

const full = 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', plain = { depthTest: false, depthWrite: false, toneMapped: false, fog: false };
// The sea from above: its slopes, its height, and how much light gets in through the foam
const at = { value: new THREE.Vector4() }, sea = new THREE.ShaderMaterial({ ...plain, uniforms: { ...shared, uAt: at }, vertexShader: full, fragmentShader: /* glsl */ `varying vec2 vAt; uniform vec4 uAt; uniform float uTime; uniform sampler2D uRipple, uNoise; ${SLOPE_GLSL}
  void main() { vec2 p = uAt.xy + vAt * uAt.z * 0.5; float crest; vec2 g = slopesAt(p, crest);
    float grain = texture2D(uNoise, p / 46.0 + uTime * 0.004).g * 0.55 + texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p / 21.0).b * 0.45, patchy = texture2D(uNoise, p / 260.0 + uTime * 0.003).r, cap = smoothstep(1.02, 1.5, crest + (patchy - 0.5) * 1.5) * smoothstep(0.42, 0.68, grain + (crest - 1.1) * 0.18); // the whitecaps of water.js
    float loose = smoothstep(0.35, 0.7, texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * p / 64.0 + uTime * 0.0027).b); /* the finest ripples, which blur the light, come in patches too */ gl_FragColor = vec4(g, loose, 1.0 - 0.7 * cap); }` });
const page = new THREE.PlaneGeometry(2, 2), add = (s, m, g = page) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; s.add(o); return o; }; add(scene, sea);

// The sheet of rays, as it lies uDeep metres down
const rays = new THREE.ShaderMaterial({ ...plain, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
  uniforms: { uSlopes: { value: null }, uSunUp: { value: new THREE.Vector3() }, uDeep: { value: 1 }, uSize: { value: new THREE.Vector4() }, uSoft: { value: 0 } },
  vertexShader: /* glsl */ `uniform sampler2D uSlopes; uniform vec3 uSunUp; uniform float uDeep, uSoft; uniform vec4 uSize; varying vec2 vWas; varying float vIn;
    float through(float c) { float t = sqrt(1.0 - (1.0 - c * c) / ${(WATER.index ** 2).toFixed(4)}), a = (c - ${WATER.index} * t) / (c + ${WATER.index} * t), b = (t - ${WATER.index} * c) / (t + ${WATER.index} * c); return 1.0 - 0.5 * (a * a + b * b); } // Fresnel: what is not mirrored
    void main() {
      float soft = uSoft + 0.9 * textureLod(uSlopes, uv, 4.0).z; vec2 o = exp2(soft) / vec2(textureSize(uSlopes, 0)) * 0.5; vec4 s = 0.25 * (textureLod(uSlopes, uv + o, soft) + textureLod(uSlopes, uv - o, soft) + textureLod(uSlopes, uv + vec2(o.x, -o.y), soft) + textureLod(uSlopes, uv + vec2(-o.x, o.y), soft)); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float c = dot(n, uSunUp);
      vec3 r = refract(-uSunUp, normalize(n + uSunUp * max(0.02 - c, 0.0)), ${(1 / WATER.index).toFixed(5)}), m = refract(-uSunUp, vec3(0.0, 1.0, 0.0), ${(1 / WATER.index).toFixed(5)});
      vec2 p = (uv - 0.5) * uSize.x; vWas = p; vIn = clamp(c / (n.y * uSunUp.y), 0.0, 3.0) * through(max(c, 0.02)) / through(uSunUp.y) * s.w; // a wave that leans towards the sun takes in more of it
      gl_Position = vec4((p + (r.xz / -r.y - m.xz / -m.y) * uDeep) / uSize.y * 2.0, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec2 vWas; varying float vIn; uniform vec4 uSize; void main() { vec2 a = dFdx(vWas), b = dFdy(vWas); gl_FragColor = vec4(min(abs(a.x * b.y - a.y * b.x) * uSize.z, 14.0) * clamp(vIn, 0.0, 3.0)); }` });
const softly = new THREE.ShaderMaterial({ ...plain, uniforms: { uPic: { value: null }, uStep: { value: 1 } }, vertexShader: full, fragmentShader: 'varying vec2 vAt; uniform sampler2D uPic; uniform float uStep; void main() { vec2 p = vAt * 0.5 + 0.5; float a = uStep; gl_FragColor = vec4(0.25 * (texture2D(uPic, p + a * vec2(0.4, 1.0)).r + texture2D(uPic, p + a * vec2(-1.0, 0.4)).r + texture2D(uPic, p + a * vec2(-0.4, -1.0)).r + texture2D(uPic, p + a * vec2(1.0, -0.4)).r)); }' }); add(scene5, softly);
let grid = null, level = null; const sheet = add(scene2, rays, new THREE.PlaneGeometry(1, 1, 2, 2));

// The shafts: along every line of sight, how much more or less light than usual the water throws back, up to four distances
const shaftU = { ...shared, uSteps: { value: 32 }, uInv: { value: new THREE.Matrix4() }, uFrom: { value: new THREE.Vector3() } }, march = new THREE.ShaderMaterial({ ...plain, uniforms: shaftU,
  vertexShader: 'varying vec3 vRay; uniform mat4 uInv; uniform vec3 uFrom; void main() { vec4 a = uInv * vec4(position.xy, 1.0, 1.0); vRay = a.xyz / a.w - uFrom; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `varying vec3 vRay; uniform vec3 uFrom; uniform int uSteps; uniform float uTime; uniform sampler2D uNoise; ${SHADE_GLSL} ${FIELD_GLSL}
    void main() {
      vec3 r = normalize(vRay); vec4 sum = vec4(0.0); float N = float(uSteps), last = r.y > 0.001 ? -uFrom.y / r.y : 1e4, end = min(${REACH[3].toFixed(1)}, last), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t0 = 0.0;
      float c = dot(r, uBent), phase = 0.55 + 1.7 * pow(max(c, 0.0), 6.0) + 0.35 * c * c; // water throws most of the light on nearly the way it was going
      float along = 1.0 - 0.85 * smoothstep(0.80, 0.99, c < 0.0 ? -c : c * 0.97); // looking straight along the shafts, one of them would lie on itself the whole way and burn a spot into the picture
      for (int i = 0; i < 64; i++) {
        if (i >= uSteps) break; float k = (float(i) + 1.0) / N, t1 = end * k * k * 0.75 + end * k * 0.25, dt = t1 - t0, t = t0 + dt * jit; vec3 p = uFrom + r * t; float d = max(-p.y, 0.05);
        vec2 way = (r.xz - uBent.xz / uBent.y * r.y) * max(dt * 0.5, 0.6), side = vec2(-way.y, way.x) / max(length(way), 0.01) * (0.9 + t * 0.006);
        float f = netWide(cameIn(p, d), d, way, side); vec2 e = abs(cameIn(p, d) - uWideAt[0].xy) / uWideAt[0].z; f = mix(1.0, f, smoothstep(0.48, 0.38, max(e.x, e.y)));
        float cloud = texture2D(uNoise, p.xz / 173.0 + vec2(p.y / 131.0, uTime * 0.0016)).g * 0.6 + texture2D(uNoise, p.zx / 61.0 + vec2(uTime * 0.003, p.y / 47.0)).r * 0.4; /* water is clearer here and thicker there */ f = (min(f, 3.0) * sunShade(p, vec3(0.0)) - 1.0) * along * mix(0.5, 1.75, smoothstep(0.34, 0.66, cloud)); f *= exp(-d / 48.0 - t / 170.0) * smoothstep(0.0, 4.0, d) * smoothstep(1.0, 14.0, t) * phase * dt / 60.0;
        sum += f * step(vec4(t), vec4(${REACH.map((v) => v.toFixed(1)).join(', ')})); t0 = t1;
      }
      gl_FragColor = sum; }` });
add(scene3, march);
const pics = [0, 1].map(() => new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
const smooth = new THREE.ShaderMaterial({ ...plain, uniforms: { uPic: { value: pics[0].texture } }, vertexShader: full, fragmentShader: /* glsl */ `uniform sampler2D uPic; void main() { ivec2 at = ivec2(gl_FragCoord.xy), most = textureSize(uPic, 0) - 1; vec4 s = vec4(0.0); for (int i = 0; i < 16; i++) s += texelFetch(uPic, clamp(at + ivec2(i % 4 - 1, i / 4 - 1), ivec2(0), most), 0); gl_FragColor = s / 16.0; }` }); add(scene4, smooth); // the grain of the steps repeats about every four dots

function fit(quality) {
  const L = LEVELS[quality] ?? LEVELS.high; if (level === L) return L; level = L; (grid ?? sheet.geometry).dispose(); sheet.geometry = grid = new THREE.PlaneGeometry(1, 1, L.rays, L.rays);
  for (const k of ['fine', 'wide']) { sheets[k].setSize(L[k], L[k], sheets[k].depth); slopes[k].setSize(L[k], L[k]); drafts[k].setSize(L[k], L[k]); } return L;
}
const sunIn = shared.uBent.value, black = new THREE.Color(0), was = new THREE.Color(), size = new THREE.Vector2();
export function bendSun() { const e = 1 / WATER.index, up = Math.sqrt(1 - e * e * (1 - SUN.y * SUN.y)); sunIn.set(SUN.x * e, up, SUN.z * e); } // SUN points to the light, and is one long

let turn = 0; const drawn = [], drew = { at: -9 }, fed = { at: -9, turn: 0 };
// Where pictures come slowly, all of this would fall into every one of them and make them slower still. So there the light round the boat and the wide one take turns, and of the wide
// one a third is made each time. By the clock of the game, so that it goes by the pictures that are shown and is the same in every test with fixed steps
const pace = { last: 0, mean: 0, slow: false, turn: 0 };
function slowly(now) {
  const dt = now - pace.last; pace.last = now; if (dt <= 0 || dt > 0.5) return pace.slow; // the same picture again, or a pause
  pace.mean += (dt - pace.mean) * 0.12; pace.slow = pace.mean > (pace.slow ? 0.02 : 0.026); return pace.slow;
}
function cast(renderer, k, x, z, depths, slow = false, only = null) { // only: for a camera screen, which of them
  const L = level[k], span = SPAN[k], dot = span / L, cx = Math.round(x / dot / 8) * dot * 8, cz = Math.round(z / dot / 8) * dot * 8, all = span * (1 + 2 * OVER); // whole dots, so that nothing crawls as it moves along
  at.value.set(cx, cz, all, 0); renderer.setRenderTarget(slopes[k]); renderer.render(scene, eye);
  const u = rays.uniforms; u.uSlopes.value = slopes[k].texture; u.uSunUp.value.copy(SUN); u.uSize.value.set(all, span, (L / span) ** 2, 0); const cell = all / level.rays, texture = sheets[k].texture, wide = k === 'wide', far = shared.uWideAt.value, now = shared.uTime.value;
  if (wide && !only) turn++; const list = depths.map((_, i) => i).filter((i) => only ? only(i, cx, cz) : !wide || (i + turn) % (slow ? 3 : 2) === 0 || drawn[i] !== level || Math.hypot(far[i].x - cx, far[i].y - cz) > (slow ? 40 : 10) || Math.abs(now - far[i].at) > (slow ? 1 : 0.1)); // the wide ones every other time
  list.forEach((i) => { const d = depths[i]; u.uDeep.value = d + 8 * Math.exp(-d / 15); /* the ripples too small for these pictures would gather the light sooner */ u.uSoft.value = Math.max(0, Math.log2(Math.max(cell * 1.25, d * WATER.blur * 1.5) / (all / L))); renderer.setRenderTarget(drafts[k]); renderer.render(scene2, eye); softly.uniforms.uPic.value = drafts[k].texture; softly.uniforms.uStep.value = 0.7 / L; texture.mipmapsAutoUpdate = i === list.at(-1); renderer.setRenderTarget(sheets[k], i); renderer.render(scene5, eye); });
  if (wide) for (const i of list) { far[i].set(cx, cz, span, 1); far[i].at = now; drawn[i] = only ? null : level; } else shared.uFineAt.value.set(cx, cz, span, 1); shared[k === 'fine' ? 'uFine' : 'uWide'].value = texture;
}

// For the screens of the outside cameras (aboard/cameras.js). Several take turns, and all cameras hang on one boat: so they share one light round the boat (at: its middle), made anew at most
// sixteen times a second, half of the wide ones in turn. Made for the place of each camera, all ten had to be drawn for each of their pictures, five million triangles. Fewer rays don't do: the net on the hull is gone then.
// slow: where pictures come slowly, the light round the boat and the wide one take turns here too, so that no single picture has to carry both
function castFor(renderer, at, under, floor, slow) {
  const now = shared.uTime.value, far = shared.uWideAt.value, d = Math.max(-at.y, 0), sharp = d < (under ? 130 : 30), fresh = Math.abs(now - fed.at) > 1 || fed.under !== under || fed.level !== level; drew.at = -9; // the game's own picture begins anew after it
  if (fresh || now - fed.at > 0.06) { const turns = slow && sharp && !fresh && fed.fine, both = !turns; fed.part = turns ? 1 - (fed.part ?? 0) : 0; if (both || fed.part) fed.turn++;
    if (both || fed.part) cast(renderer, 'wide', at.x, at.z, under ? WIDE : WIDE.slice(0, 3), false, (i, x, z) => fresh || (i + fed.turn) % 2 === 0 || Math.hypot(far[i].x - x, far[i].y - z) > 40 || Math.abs(now - far[i].at) > 1);
    if (sharp && (both || !fed.part)) { const fine = depthsAt(d, floor); cast(renderer, 'fine', at.x + (sunIn.x / sunIn.y) * d, at.z + (sunIn.z / sunIn.y) * d, fine, false, () => true); shared.uFineDeep.value.fromArray(fine); } Object.assign(fed, { at: now, under, level, fine: sharp }); }
  shared.uFineAt.value.w = sharp ? 1 : 0;
}
const depthsAt = (d, floor) => { const first = Math.max(0.8, d - 14), last = Math.max(d + 1, first + 7); return [first, (first + last) / 2, last, clamp(-floor, last + 5, last + 42)]; }; // the last of them on the sea floor, when that is near

// Before each picture. screen: the middle of the boat, for the picture of one of its cameras. clear: 1 for an open sky, 0 when it is overcast; sun: how strong the direct light is, against the sun high in the sky
export function drawSeaLight(renderer, camera, quality, { clear = 1, sun = 1, under = true, hue = null, floor = -400, screen = null, spread = false } = {}) {
  const e = shared.uEye.value, c = camera.position, near = under || c.y < 160, day = clear * sun; shared.uNet.value = shared.uFineAt.value.w = 0; shared.uShaftHue.value.setScalar(0);
  if (day <= 0.01 || !near || (under && e.y < -235)) return; const L = fit(quality), to = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(was); renderer.setClearColor(black, 0); renderer.autoClear = true;
  const d = Math.max(-e.y, 0), fine = depthsAt(d, floor);
  // From above only a little of it shows through the surface, and at a high frame rate it hardly changes from one picture to the next: then the last one is used again
  const now = shared.uTime.value, slow = !screen && slowly(now), still = drew.level === L && drew.under === under && Math.abs(now - drew.at) < (under ? 0.012 : 0.03) && Math.hypot(c.x - drew.x, c.z - drew.z) < 3 && Math.abs(d - drew.d) < 0.3;
  if (screen) castFor(renderer, screen, under, floor, spread); else if (still) shared.uFineAt.value.w = drew.fine; else {
    const close = d < (under ? 130 : 30), again = slow && close && drew.fine && drew.at !== -9 /* a camera screen came between */ && drew.level === L && drew.under === under && Math.hypot(c.x - drew.x, c.z - drew.z) < 12 && Math.abs(d - drew.d) < 3, mine = again ? (pace.turn = 1 - pace.turn) : -1; // 0: only the wide one this time, 1: only the one round the boat
    if (mine !== 1) cast(renderer, 'wide', c.x * 0.6 + e.x * 0.4, c.z * 0.6 + e.z * 0.4, under ? WIDE : WIDE.slice(0, 3), slow); /* from above the water hides whatever lies deeper than this */ if (mine === 0) shared.uFineAt.value.w = drew.fine; else if (close) { const lean = Math.min(0.4, 26 / Math.max(1, Math.hypot(c.x - e.x, c.z - e.z))); /* a little towards the camera, for the sea floor in front of it */ cast(renderer, 'fine', e.x + (c.x - e.x) * lean + (sunIn.x / sunIn.y) * d, e.z + (c.z - e.z) * lean + (sunIn.z / sunIn.y) * d, fine); shared.uFineDeep.value.fromArray(fine); }
    Object.assign(drew, { level: L, under, at: now, fine: shared.uFineAt.value.w }, mine !== 0 && { x: c.x, z: c.z, d });
  }
  shared.uNet.value = day; const strong = under ? day * daylight(e.y) ** 1.2 : 0;
  if (strong > 0.02) {
    renderer.getDrawingBufferSize(size); const w = Math.max(2, Math.round(size.x * L.share)), h = Math.max(2, Math.round(size.y * L.share)); for (const p of pics) if (p.width !== w || p.height !== h) p.setSize(w, h);
    camera.updateMatrixWorld(); shaftU.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); shaftU.uFrom.value.copy(c); shaftU.uSteps.value = L.steps;
    renderer.setRenderTarget(pics[0]); renderer.render(scene3, eye); renderer.setRenderTarget(pics[1]); renderer.render(scene4, eye);
    shared.uShafts.value = pics[1].texture; shared.uShaftStep.value.set(1 / size.x, 1 / size.y); const f = shared.uFog.value, u = shared.uUp.value; shared.uShaftHue.value.set(f.r + u.r, f.g + u.g, f.b + u.b).multiplyScalar(0.7 * strong); if (hue) { const h = shared.uShaftHue.value; h.x *= 0.45 + 0.55 * Math.sqrt(hue.r); h.y *= 0.45 + 0.55 * Math.sqrt(hue.g); h.z *= 0.45 + 0.55 * Math.sqrt(hue.b); h.x += 0.5 * strong * f.g * Math.max(0, hue.r - hue.b) * Math.exp(-d / 12); } const H = shared.uShaftHue.value; H.x *= Math.exp(-d * 0.03); H.y *= Math.exp(-d * 0.004); // the gold of a low sun is lost within a few metres
  }
  renderer.setRenderTarget(to); renderer.setClearColor(was, alpha); renderer.autoClear = auto;
}
export async function warmSeaLight(renderer, camera) {
  const to = renderer.getRenderTarget(); fit('high'); const jobs = []; for (const [s, t] of [[scene, slopes.fine], [scene2, drafts.fine], [scene5, sheets.fine], [scene3, pics[0]], [scene4, pics[1]]]) { renderer.setRenderTarget(t); jobs.push(renderer.compileAsync(s, eye)); } renderer.setRenderTarget(to);
  await Promise.all(jobs); bendSun(); drawSeaLight(renderer, camera, 'high'); shared.uNet.value = 0; shared.uShaftHue.value.setScalar(0);
}
