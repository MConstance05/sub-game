// Sky, ocean surface and everything that makes it look like you are under the sea.
// These shaders write display colours directly, matching how three.js applies fog.
import * as THREE from 'three';
import { MUFFLE, TIDE } from '../sim/constants.js';
import { DOCKS, DOCK_GLSL, calmAt, dock, dockUniforms, inDock } from './docked.js';
import { CLOSINGS, CLOSING_GLSL, closingUniforms } from './closingsea.js';
import { RISING_GLSL, risingUniforms } from './risingsea.js';
import { nearUniforms, carriedUniforms, shadeUniforms, NEAR_GLSL } from './nearshader.js';
import { mirrorUniforms, MIRROR_GLSL } from './mirrorshader.js';
import { seaLightUniforms, SHAFT_GLSL } from './sealightshader.js';
import { groundUniforms, GROUND_GLSL } from './groundshader.js';
import { driftUniforms, KEELS } from './driftshader.js';
import { STEEL } from './lapshader.js';
import { waveUniforms, swellAt, GREAT, SWELL_GLSL, CREST_GLSL } from './waves.js';
export { GREAT, GREAT_GLSL, SWELL_GLSL, AFLOAT_GLSL, seaUniforms, greatAt, startGreat, startTide, clearWaves, moveWaves, drawWaves, warmWaves, useTerrain, waves, rolling, crestOf, wayOf, landfalls } from './waves.js'; // take them from here: the two files need each other, and this one has to come first

// [direction, amplitude, wavelength], mostly running with one wind
const WAVES = [
  [0.35, 0.56, 146], [0.62, 0.42, 97], [0.05, 0.33, 66], [0.88, 0.21, 43], [-0.28, 0.15, 29], [0.5, 0.1, 19], [1.2, 0.065, 12.5], [-0.1, 0.045, 8.3],
].map(([dir, a, len]) => {
  const k = (2 * Math.PI) / len;
  return { x: Math.cos(dir) * k, z: Math.sin(dir) * k, a, w: Math.sqrt(9.81 * k), len };
});
export function waveHeight(x, z, t) {
  if (dock.on) { if (inDock(x, z)) return dock.size[2]; const c = calmAt(x, z); if (c < 1) return c * rolls(x, z, t); }
  return rolls(x, z, t);
}
function rolls(x, z, t) {
  const s = swellAt(x, z, t), k = 1 + 1.2 * Math.min(1, Math.max(0, s.g / GREAT.high)); let h = s.h;
  for (const w of WAVES) h += k * w.a * Math.sin(w.x * x + w.z * z + w.w * t);
  return h;
}

// How high the sea stands over a place as it is drawn: the waves carry the water to and fro as well (see surface below), and the smallest are only shading
export function floatsAt(x, z, t) {
  if (dock.on) { if (inDock(x, z)) return dock.size[2]; const c = calmAt(x, z); if (c < 1) return c * rides(x, z, t); }
  return rides(x, z, t);
}
function rides(x, z, t) {
  const s = swellAt(x, z, t), k = 1 + 1.2 * Math.min(1, Math.max(0, s.g / GREAT.high)); let px = x, pz = z, h = 0;
  for (let n = 0; n < 3; n++) { let sx = 0, sz = 0; h = 0; for (const w of WAVES) { if (w.len < 11) continue; const q = w.x * px + w.z * pz + w.w * t, c = (1.5 * w.a * Math.cos(q) * w.len) / 6.28319; h += w.a * Math.sin(q); sx += w.x * c; sz += w.z * c; } px = x - sx * k; pz = z - sz * k; }
  return s.h + h * k;
}

// A shock wave in the sea, where it meets the surface. It spreads as a sphere from the blast, so on the surface it opens as a ring, very
// fast at first. The squeezed water is thrown up in a low hump with a few ripples after it, and the sea behind lies dark and smooth, the
// "slick" seen at real tests. It weakens the further it has come. x: height, y: how far the sea behind it has gone dark, z: how strong it is
const SHOCK_GLSL = /* glsl */ `
  float shown(float deep) { return mix(${MUFFLE.least.toFixed(2)}, 1.0, pow(clamp(1.0 - (deep - ${MUFFLE.all.toFixed(1)}) / ${(MUFFLE.none - MUFFLE.all).toFixed(1)}, 0.0, 1.0), ${MUFFLE.bend.toFixed(2)})); } // as surfaceShare in constants.js
  vec3 shock(float r, float deep, float gone) {
    float s = sqrt(r * r + deep * deep), q = s - gone; if (gone <= 0.0 || q > 90.0) return vec3(0.0); float k = pow(deep / s, 0.75) * exp(-s / 2400.0) * smoothstep(3600.0, 1900.0, s) * (0.15 + 0.85 * shown(deep)), b = max(-q, 0.0), lean = smoothstep(0.0, 0.5, r / s), f = q > 0.0 ? q / 15.0 : q / 30.0;
    return vec3((exp(-pow(abs(f), 2.0)) * 6.0 + sin(-q * 0.105) * 3.4 * exp(-b / 105.0) * smoothstep(0.0, 26.0, b)) * lean, exp(-b / 210.0) * smoothstep(6.0, -30.0, q), 1.0) * k; }`;
// Every deep blast there is, one place in each list (deepnuke.js fills them in). uShocks: x, z, how deep it was, how many metres its shock wave has
// gone. uTorn: how far the weaker one from the collapse has gone and how strong it is, how white the water over it is, how far the dome has
// torn, from the crown down. uMounds: the sea heaved up over it: x, z, height, radius
export const DEEPS = 16;
const DEEPS_GLSL = `const int DEEPS = ${DEEPS}; uniform int uDeeps; uniform vec4 uShocks[DEEPS], uTorn[DEEPS], uMounds[DEEPS];`;
const f = (v) => v.toFixed(6), phase = (w) => `float q = ${f(w.x)} * p.x + ${f(w.z)} * p.y + ${f(w.w)} * uTime;`;
// Where the water that belongs at p stands now. Points move sideways as well as up, which gives sharp crests and broad troughs. fade: 0 far
// out, where the net is too coarse for waves. Anything that lies on the sea has to use this too, or it would not lie on it
export const SURFACE_GLSL = /* glsl */ `uniform float uTime; ${DOCK_GLSL}${SWELL_GLSL} ${DEEPS_GLSL} ${SHOCK_GLSL} ${CLOSING_GLSL} ${RISING_GLSL}
  vec3 surface(vec2 p, float fade) {
    vec3 w = vec3(p.x, 0.0, p.y); float h = 0.0; vec2 s = vec2(0.0);
    ${WAVES.filter((w) => w.len > 11).map((w) => { const k = Math.hypot(w.x, w.z); return `{ ${phase(w)} h += ${f(w.a)} * sin(q); s += vec2(${f(w.x / k)}, ${f(w.z / k)}) * ${f(w.a * 1.5)} * cos(q); }`; }).join('\n')}
    if (uWaves > 0) { vec4 M = swell(p); float k = 1.0 + 1.2 * clamp(M.w, 0.0, 1.0); h *= k; s = s * k + M.yz / max(fade, 0.05); w.y = M.x; }
    w.y += h * fade; w.xz += s * fade; if (uClosings > 0) w.y += closing(p); if (uRisings > 0) w.y += rising(p);
    if (uRings > 0) w.y += ringing(p).x * smoothstep(120.0, 60.0, distance(p, cameraPosition.xz)); // farther off the net is too coarse for them, and only their slopes show
    for (int i = 0; i < DEEPS; i++) { if (i >= uDeeps) break; vec4 M = uMounds[i], S = uShocks[i], T = uTorn[i]; float r = distance(p, M.xy), q = r / M.w; w.y += M.z * exp(-pow(abs(q), 3.0)) + shock(r, S.z, S.w).x + shock(r, S.z, T.x).x * T.y; }${DOCKS ? '\n    if (uDockIs.w > 0.5) { w = mix(vec3(p.x, 0.0, p.y), w, calmAt(p)); if (byDock(p)) w.y += seaInDock(); }' : ''}
    return w;
  }`;
const along = WAVES.reduce((a, w) => { const k = Math.hypot(w.x, w.z), e = (w.a * w.a * Math.sign(w.w)) / k; return [a[0] - w.x * e, a[1] - w.z * e]; }, [0, 0]), SWELL = `vec2(${along.map((v) => f(v / Math.hypot(...along))).join(', ')})`; // the way the swell runs
const slope = WAVES.map((w) => `{ ${phase(w)} float k = ${f(w.a)} * (1.0 - smoothstep(${f(w.len * 14)}, ${f(w.len * 60)}, dist)); g += vec2(${f(w.x)}, ${f(w.z)}) * k * cos(q) * (1.0 + 0.45 * sin(q)); crest += k * sin(q); }`).join('\n');
const CHOP_GLSL = /* glsl */ `vec2 chop(vec2 p, float size, float turn, float speed) {
        float c = cos(turn), s = sin(turn); mat2 m = mat2(c, -s, s, c);
        return ((texture2D(uRipple, (m * p) / size - vec2(uTime * speed / size, 0.0)).xy - 0.502) * 3.5) * m;
      }`;
// The slopes of the sea at p for the light that goes in there (sealight.js): the same waves, ripples, blast waves and swirls over submarines that the sea is drawn with
export const SLOPE_GLSL = /* glsl */ `${SWELL_GLSL} ${CLOSING_GLSL} ${RISING_GLSL} ${CHOP_GLSL}
  vec2 slopesAt(vec2 p, out float crest) {
    vec2 g = vec2(0.0); crest = 0.0; const float dist = 0.0; ${slope}
    if (uWaves > 0) { float t = uSeaSpan.z; vec4 M = swell(p), a = swell(p + vec2(t, 0.0)), b = swell(p - vec2(t, 0.0)), c = swell(p + vec2(0.0, t)), d = swell(p - vec2(0.0, t)); g *= 1.0 + 1.2 * clamp(M.w, 0.0, 1.0); g += vec2(a.x - b.x, c.x - d.x) / max(vec2(2.0 * t + a.y - b.y, 2.0 * t + c.z - d.z), 0.4 * t); crest += 1.1 * clamp(M.w, 0.0, 1.2); }
    if (uClosings > 0) { float h = closing(p); g += vec2(closing(p + vec2(0.7, 0.0)) - h, closing(p + vec2(0.0, 0.7)) - h) / 0.7; }
    if (uRisings > 0) { float h = rising(p); g += vec2(rising(p + vec2(0.7, 0.0)) - h, rising(p + vec2(0.0, 0.7)) - h) / 0.7; } if (uRings > 0) g += ringing(p).yz;
    float gust = 0.65 + 0.7 * texture2D(uNoise, p / 1100.0 + uTime * 0.0012).r;
    // The wind lies on the sea in patches: here small ripples, there longer ones, there hardly any. So the net of light is fine and sharp in one place and wide and loose in the next
    vec2 a = smoothstep(0.32, 0.68, texture2D(uNoise, p / 118.0 + uTime * 0.0021).rg), b = smoothstep(0.32, 0.68, texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p / 271.0 - uTime * 0.0013).gb);
    vec2 small = mix(chop(p, 23.0, 1.9, 1.9) * 0.15, chop(p, 13.0, 0.35, 1.5) * 0.13, a.x) * mix(0.65, 1.4, a.y);
    return g * 1.15 + (small + chop(p, 41.0, 0.75, 2.6) * 0.11 * mix(0.7, 1.5, b.x) + chop(p, 137.0, 0.1, 4.6) * 0.07) * gust;
  }`;
let sea = null; // the ocean, which needs a closer net while the great wave runs
export const closeNet = (on) => { if (sea) sea.geometry = on ? sea.userData.fine() : sea.userData.plain; };

export const SUN = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();

const fours = () => Array.from({ length: DEEPS }, () => new THREE.Vector4());
export const shared = {
  uTime: { value: 0 },
  uFizz: { value: null }, // clusters of bubbles
  uUnder: { value: 0 }, // 1 when the camera is below the surface
  uSun: { value: SUN },
  uFog: { value: new THREE.Color() }, // display colour at the horizon
  uUp: { value: new THREE.Color() }, // display colour looking up from below
  uFogDensity: { value: 0.0002 },
  uNormals: { value: null },
  uNoise: { value: null }, // cloudy noise for anything that should look natural rather than patterned
  uRipple: { value: null },
  uEye: { value: new THREE.Vector3() }, // the boat (or torpedo) the player is looking around
  uSee: { value: 200 }, // how far you can see from there under water, in metres: less the deeper it is
  uClear: { value: 0 }, // 1 for spectators who want to see through the sea: light then reaches much deeper and further
  uLamp: { value: new THREE.Vector4(0, 0, 0, 0) }, // a drone's headlights: where they are and how bright
  uLampDir: { value: new THREE.Vector3(0, 0, -1) },
  ...waveUniforms, // the waves from nuclear blasts
  ...nearUniforms(), // light from fires, flashes and lamps (nearlight.js)
  ...dockUniforms(), // a dock with a level of its own (docked.js)
  ...seaLightUniforms(), // the light under water (sealight.js)
  ...driftUniforms(), // the boats that stir the water (drift.js)
  ...groundUniforms(), // the sea floor (ground.js)
  ...mirrorUniforms(), // the ships mirrored in the sea (mirror.js)
  ...shadeUniforms(), // the shadows on a carrier (sunshade.js)
  ...carriedUniforms(), // and from the lamps of a carrier (shiplight.js)
  ...closingUniforms(), // the water that closes over submarines (closing.js)
  ...risingUniforms(), // and what one that comes up does to it (subsea.js)
  uFlare: { value: new THREE.Vector4(0, 0, 0, 0) }, // the last explosion: position and brightness
  uFlareHue: { value: new THREE.Vector3(0.42, 0.88, 1) }, // and its colour on bubbles: cold, or golden for a torpedo (effects.js)
  uReach: { value: 190 }, // how far that light carries, in metres
  uDusk: { value: new THREE.Color(1, 1, 1) }, // how far the evening that comes with the orbital ship dims everything (orbitalscan.js)
  uDeeps: { value: 0 }, uShocks: { value: fours() }, uTorn: { value: fours() }, uMounds: { value: fours() }, // the deep blasts, see DEEPS_GLSL
  uDeepGlows: { value: fours() }, // light coming up through the sea from each of them: x, z, brightness, radius
  uSlams: { value: fours() }, // froth flung out along the underside where each plume strikes: how far, how thick
  // Rings on the sea where Tomahawks will come down: place, radius, and 1 lit, 2 out of reach, 0 none. The first is for aiming
  uMarks: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 0, 85, 0)) },
  uBooms: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, // shocks from the air running over the sea (hyper.js): place, radius, strength
  uScale: { value: 800 }, // pixels covered by one metre at one metre away
  // The time of day (day.js). uSun is whatever gives the light, the sun or the moon
  uSunAt: { value: SUN.clone() }, uMoonAt: { value: SUN.clone().negate() }, uStars: { value: 0 }, uLow: { value: 0 }, // uLow: how low the sun stands, 1 at the horizon
  uDisc: { value: new THREE.Vector4(1.5, 1.425, 1.275, 0.9994) },
  uHor: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uZen: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uHalo: { value: new THREE.Vector3() },
  uLit: { value: new THREE.Vector3() }, uDark: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3(1, 1, 1) },
  uAir: { value: new THREE.Vector3(1, 1, 1) }, // the colour of anything white in the open air, such as foam and smoke: 1 by day
  uLight: { value: 1 }, // daylight left at the boat's depth, 1 at the surface
};

// How thick the haze is between here and something `y` metres up. It lies on the sea, so the top of a tall cloud stands clear of it from the far side of the map
export const HIGH_AIR = 'float thinner(float y) { return mix(1.0, 0.42, smoothstep(20.0, 420.0, y)); }';

export const SKY = /* glsl */ `
  uniform vec3 uHor, uMid, uZen, uGlow, uHalo, uSunAt, uMoonAt, uKey, uAir; uniform float uStars, uLow;
  float towards(vec3 d) { float a = dot(d.xz, uSunAt.xz) / max(length(d.xz) * length(uSunAt.xz), 0.001) * 0.5 + 0.5; return a * a * a; } // 1 on the side of the sun
  vec3 hazeAt(vec3 d) { return max(uFog + uGlow * towards(d), 0.0); } // what the distance fades into
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.26, h));
    c = mix(c, uZen, smoothstep(0.2, 0.95, h));
    c = max(c + uGlow * towards(d) * exp(-h * 6.0), 0.0);
    float s = max(dot(d, uSunAt), 0.0), m = max(dot(d, uMoonAt), 0.0);
    return c + uHalo * (pow(s, 6.0) * 0.12 + pow(s, 90.0) * 0.3) + vec3(0.42, 0.52, 0.70) * uStars * (pow(m, 14.0) * 0.07 + pow(m, 260.0) * 0.30);
  }`;

// Tiling normal map built from sine waves that all fit the tile exactly
function rippleTexture(size = 256) {
  const waves = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const r = 2 + Math.floor(rnd() ** 1.6 * 20), a = rnd() * Math.PI * 2;
    waves.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), rnd() * 6.28, 1 / (r + 2)]);
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0, dy = 0, h = 0;
      for (const [kx, ky, p, amp] of waves) {
        const q = ((kx * x + ky * y) / size) * Math.PI * 2 + p;
        dx += Math.cos(q) * kx * amp; dy += Math.cos(q) * ky * amp; h += Math.sin(q) * amp;
      }
      const i = (y * size + x) * 4;
      data[i] = 128 + dx * 10; data[i + 1] = 128 + dy * 10; data[i + 2] = 128 + h * 60; data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Tiling fractal noise: soft clouds in red, ridges in green, fine grain in blue
function noiseTexture(size = 512) {
  const data = new Uint8Array(size * size * 4), layer = (cells, seed) => {
    let q = seed; const g = Float32Array.from({ length: cells * cells }, () => ((q = (q * 16807) % 2147483647) / 2147483647) * 2 - 1);
    return (x, y) => {
      const fx = (x / size) * cells, fy = (y / size) * cells, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i2 = (i + 1) % cells, j2 = ((j + 1) % cells) * cells, k = j * cells;
      return (g[k + i] * (1 - a) + g[k + i2] * a) * (1 - b) + (g[j2 + i] * (1 - a) + g[j2 + i2] * a) * b;
    };
  };
  const soft = [4, 9, 18, 37, 74, 149].map((c, i) => layer(c, 11 + i * 97)), sharp = [5, 11, 23, 47, 95].map((c, i) => layer(c, 701 + i * 53)), fine = [32, 64, 128].map((c, i) => layer(c, 1301 + i * 31));
  // Cells with walls between them, for the foam along the next submarine (WEBBED in lapshader.js): 1 on a wall, 0 in the middle of a cell
  let cell = null; if (STEEL.soft) { let q = 4711; const many = 22, at = Float32Array.from({ length: many * many * 2 }, () => (q = (q * 16807) % 2147483647) / 2147483647); cell = (x, y) => {
    const u = (x / size) * many, v = (y / size) * many, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const k = (((j + n + many) % many) * many + ((i + m + many) % many)) * 2, d = Math.hypot(i + m + at[k] - u, j + n + at[k + 1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return 1 - Math.min(1, (b - a) / 0.75); }; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, k = 1;
    for (const l of soft) { r += l(x, y) * k; k *= 0.56; }
    k = 1; for (const l of sharp) { g += (1 - Math.abs(l(x, y)) * 1.7) * k; k *= 0.5; }
    k = 1; for (const l of fine) { b += l(x, y) * k; k *= 0.7; }
    const i = (y * size + x) * 4;
    data[i] = Math.min(255, Math.max(0, 128 + r * 105)); data[i + 1] = Math.min(255, Math.max(0, g * 118 - 25)); data[i + 2] = Math.min(255, Math.max(0, 128 + b * 100)); data[i + 3] = cell ? cell(x, y) * 255 : 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = finely; t.needsUpdate = true;
  return t;
}

// Wind ripples: slopes only, tiling, all running roughly the same way like real chop
function chopTexture(size = 256) {
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const waves = Array.from({ length: 64 }, () => {
    const r = 1.5 + 30 * rnd() ** 1.8, a = (rnd() + rnd() + rnd() - 1.5) * 1.5;
    const x = Math.round(Math.cos(a) * r) || 1, y = Math.round(Math.sin(a) * r);
    return [x, y, rnd() * 6.28, 1 / Math.hypot(x, y) ** 0.75];
  });
  const dx = new Float32Array(size * size), dy = new Float32Array(size * size);
  let power = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      for (const [kx, ky, p, amp] of waves) {
        const c = Math.cos(((kx * x + ky * y) / size) * Math.PI * 2 + p) * amp;
        dx[i] += c * kx * 0.1; dy[i] += c * ky * 0.1;
      }
      power += dx[i] ** 2 + dy[i] ** 2;
    }
  }
  const k = 36 / Math.sqrt(power / (2 * size * size)), data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.min(255, Math.max(0, 128 + dx[i] * k)); data[i * 4 + 1] = Math.min(255, Math.max(0, 128 + dy[i] * k)); data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}

// Daylight is fixed to real depth, the same everywhere on the map: about two thirds at 100 m, a dim
// twilight at 200 m and as good as black at DARK_AT. Change this one number to move all of it.
export const DARK_AT = 300;
const FADE = DARK_AT / 2.1;
export const CLEAR = 3; // how much deeper with uClear
// How finely the noise is filtered where one looks along a surface: on a weak card that is a seventh of what the hull costs. High keeps all of it
let finely = 8;
export function filterNoise(quality) {
  finely = { low: 1, medium: 2, high: 8 }[quality] ?? 8; const t = shared.uNoise.value; if (t && t.anisotropy !== finely) { t.anisotropy = finely; t.needsUpdate = true; }
}
export const daylight = (y) => Math.exp(-((Math.min(0, y) / (FADE * (1 + CLEAR * shared.uClear.value))) ** 2));

// Everything here is measured from the boat (uEye), never the camera, so looking around does not change
// the light. Light that reaches something deeper than the boat has to climb back up to be seen too.
//
// Shaders here and in the other files say exp(-pow(abs(x), 2.0)) and not exp(-x * x). Where x is a distance divided by something, the second
// is the same picture, but Windows takes seconds instead of milliseconds to build the program (one took 14 s, then 0.5 s).
export const SEEN = /* glsl */ `
  uniform vec3 uEye, uLampDir; uniform float uSee, uReach, uClear; uniform vec4 uFlare, uLamp;
  float daylight(float y) { float d = min(y, 0.0) / (${FADE.toFixed(2)} * (1.0 + ${CLEAR.toFixed(1)} * uClear)); return exp(-pow(abs(d), 2.0)); }
  float below(float y) {
    float d = max(uEye.y - y, 0.0) / (115.0 * (1.0 + ${CLEAR.toFixed(1)} * uClear));
    return min(1.0, daylight(y) / max(daylight(uEye.y), 0.001)) * exp(-pow(abs(d), 2.0));
  }
  float lamp(vec3 w) { // three beams run together into one soft pool of light
    if (uLamp.w <= 0.0) return 0.0;
    vec3 r = w - uLamp.xyz; float d = max(length(r), 0.1);
    return uLamp.w * smoothstep(0.62, 0.95, dot(r / d, uLampDir)) * exp(-d / 55.0);
  }
  float seen(vec3 w) {
    vec3 a = w - uEye, b = w - uFlare.xyz; // squares, not distance() / uSee: with that, each program took the graphics card's driver seconds longer to build
    return max(max(exp(-pow(dot(a, a) / (uSee * uSee), 1.5)) * below(w.y), uFlare.w * exp(-dot(b, b) / (uReach * uReach))), lamp(w));
  }
`;
export const MURK = SEEN + SHAFT_GLSL + /* glsl */ `
  vec3 murk(vec3 col, vec3 w, vec3 water) {
    vec3 r = w - cameraPosition; float len = max(length(r), 0.01); r /= len;
    float s = seen(w); vec3 q = cameraPosition + r * clamp(dot(uEye - cameraPosition, r), 0.0, len) - uEye; float h = dot(q, q) / (uSee * uSee);
    // Lit water around the boat glows a little, and near the surface daylight fills the distance too
    float glow = max(exp(-h * 3.4) * 0.6, 0.9 * smoothstep(0.3, 1.0, daylight(uEye.y)));
    glow *= below(uEye.y + r.y * min(len, 260.0)); // but the water below is as dark as it is deep
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; // hides banding in the dark
    vec3 shown = col * s + water * (1.0 - s) * glow; if (uShaftHue.g > 0.0) shown = max(shown + uShaftHue * shafts(len), 0.0);
    return shown + grain / 200.0;
  }`;

export function createSky() {
  shared.uNormals.value ??= rippleTexture();
  shared.uNoise.value ??= noiseTexture();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: shared,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uUnder, uTime; uniform vec3 uSun, uFog, uUp, uLit, uDark; uniform vec4 uDisc; uniform sampler2D uNormals, uNoise;
      ${SKY}
      float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      ${MURK}
      void main() {
        vec3 d = normalize(vD);
        if (uUnder > 0.5) {
          float up = smoothstep(0.0, 1.0, d.y);
          vec3 c = mix(uFog, uUp, up * up);
          c *= 1.0 - 0.72 * smoothstep(0.05, -0.85, d.y);
          gl_FragColor = vec4(murk(c, cameraPosition + d * 1500.0, uFog), 1.0);
          return;
        }
        vec3 c = skyColor(d);
        float s = max(dot(d, uSunAt), 0.0), m_ = dot(d, uMoonAt);
        if (uStars > 0.01) {
          vec3 p = d * 95.0, id = floor(p), o = p - id - 0.5; float r = hash3(id), big = hash3(id + 7.0); o += (vec3(hash3(id + 3.0), hash3(id + 5.0), hash3(id + 9.0)) - 0.5) * 0.7; // one place for a star in every little box
          float band = smoothstep(0.42, 0.0, abs(dot(d, vec3(0.55, 0.42, -0.72)))) * (0.35 + 1.1 * texture2D(uNoise, d.xy * 0.9 + d.z * 0.4).r); // the Milky Way
          float star = step(0.86 - 0.10 * band, r) * smoothstep(0.10 + 0.07 * big, 0.02, length(o)) * (0.25 + 1.1 * big * big * big) * (0.82 + 0.18 * sin(uTime * (2.0 + 4.0 * big) + r * 900.0));
          c += (mix(vec3(1.0, 0.86, 0.72), vec3(0.76, 0.87, 1.0), hash3(id + 11.0)) * star + vec3(0.050, 0.058, 0.082) * band) * uStars * smoothstep(0.0, 0.22, d.y);
        }
        if (m_ > 0.99) { // a full moon, with its seas
          vec3 q = (d - uMoonAt * m_) / 0.0215; float r = length(q), seas = texture2D(uNoise, q.xy * 0.11 + q.z * 0.07 + 0.35).r * 0.7 + texture2D(uNoise, q.zy * 0.31 + 0.12).r * 0.3;
          c = mix(c, vec3(0.95, 0.96, 0.93) * mix(0.62, 1.0, smoothstep(0.36, 0.58, seas)) * (1.0 - 0.18 * r * r) * min(1.0, 0.35 + uStars), smoothstep(1.0, 0.93, r) * smoothstep(0.0, 0.25, uStars));
        }
        c += uDisc.rgb * smoothstep(uDisc.w, uDisc.w + 0.0004, s) + uHalo * uLow * (pow(s, 900.0) * 0.45 + pow(s, 7000.0) * 0.6);
        if (d.y > 0.01) { // broken cloud: bright towards the sun, grey underneath, thinning out to wisps
          vec2 p = d.xz / (d.y + 0.16) * 0.085 + uTime * 0.0003, w = (texture2D(uNoise, p * 0.7 + 0.4).rg - 0.5) * 0.05;
          vec2 q = p + w, l = normalize(uSun.xz) * 0.014; float side = towards(d);
          float n = texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * 3.1 + 0.3).r * 0.26 + texture2D(uNoise, q * 8.3).r * 0.12;
          float m = texture2D(uNoise, q + l).r * 0.62 + texture2D(uNoise, (q + l) * 3.1 + 0.3).r * 0.26 + 0.06;
          float k = smoothstep(0.455, 0.72, n), lit = clamp(0.62 + (n - m) * 4.5 - smoothstep(0.62, 0.9, n) * 0.3, 0.0, 1.0);
          vec3 cloud = mix(uDark, uLit, lit * mix(1.0, 0.35 + 0.65 * side, min(uGlow.r * 2.5, 1.0))) + uHalo * vec3(0.14, 0.128, 0.113) * pow(s, 10.0) + max(uGlow, 0.0) * side * (0.15 + 0.5 * lit) * k; // a low sun lights them from below, on its own side
          float wisp = smoothstep(0.45, 0.95, texture2D(uNoise, vec2(p.x * 0.5 + p.y * 0.2, p.y * 1.9)).r) * 0.28;
          c = mix(c, max(uLit * vec3(0.93, 0.96, 1.0) + uGlow * 0.3 * side, 0.0), wisp * smoothstep(0.05, 0.4, d.y));
          c = mix(c, mix(max(uHor * vec3(1.067, 1.037, 1.023) + uGlow * side * 0.8, 0.0), cloud, smoothstep(0.02, 0.22, d.y)), k * 0.92 * smoothstep(0.01, 0.1, d.y));
        }
        c = mix(hazeAt(d), c, smoothstep(-0.005, 0.06, d.y)); c += uDisc.rgb * smoothstep(uDisc.w, uDisc.w + 0.0004, s) * 0.6 * smoothstep(0.06, 0.0, d.y) * step(0.01, uGlow.r);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export function createOcean() {
  shared.uNormals.value ??= rippleTexture();
  shared.uRipple.value ??= chopTexture();
  // Rings that get wider with distance: detail near the camera, horizon for free
  const net = (rings, seg, radius) => {
    const pos = [0, 0, 0], idx = [];
    for (let r = 1; r <= rings; r++) { const rad = radius(r); for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); } }
    for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
    for (let r = 0; r < rings - 1; r++) for (let s = 0; s < seg; s++) { const a = 1 + r * seg + s, b = 1 + r * seg + ((s + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  };
  const geo = net(120, 160, (r) => 2.5 * r + 9000 * (r / 120) ** 5);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, fog: false, uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec2 vP; ${DOCKS ? 'uniform float uSeaDock; ' : ''}${SURFACE_GLSL}
      void main() {
        vec2 p = (modelMatrix * vec4(position, 1.0)).xz; vP = p; vW = surface(p, 1.0 - smoothstep(500.0, 2600.0, length(position.xz)));${DOCKS ? ' if (uSeaDock < 0.5 && byDock(p)) vW.y -= seaInDock();' : ''}
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #ifdef CALM
        #define BLAST(x) false
      #else
        #define BLAST(x) (x)
      #endif
      varying vec3 vW; varying vec2 vP;${DOCKS ? ' uniform float uSeaDock;' : ''}
      uniform vec4 uMarks[5], uBooms[4]; uniform float uScale, uTime, uUnder, uFogDensity, uLight; uniform vec3 uSun, uFog, uUp, uBent; uniform sampler2D uNormals, uRipple, uNoise; ${DEEPS_GLSL} uniform vec4 uDeepGlows[DEEPS], uSlams[DEEPS]; ${SWELL_GLSL} ${CREST_GLSL} ${SHOCK_GLSL} ${CLOSING_GLSL} ${RISING_GLSL} ${DOCK_GLSL}
      float hair(float d, float w, float px) { return smoothstep(px + 0.8, px - 0.2, abs(d) / max(w, 1e-4)); }
      ${SKY}
      ${MURK}
      ${NEAR_GLSL}
      ${MIRROR_GLSL}
      ${GROUND_GLSL} uniform vec4 uKeels[${KEELS}], uKeelWay[${KEELS}];
      // Lanes of foam that run straight out from a blast. Laid out by the metre they would slide round the ring as it grows
      float lane(float a, float r, float y) { float k = log2(max(r, 2.0) / 100.0), l = floor(k), f = smoothstep(0.1, 0.9, k - l), n = 6.98 * exp2(l); a /= 6.2832; vec2 da = vec2(dFdx(a), dFdy(a)); da -= floor(da + 0.5); vec2 gx = vec2(da.x * n, dFdx(y)), gy = vec2(da.y * n, dFdy(y)), two = vec2(2.0, 1.0); // its own slopes, or a line shows where the lanes split
        return (mix(textureGrad(uNoise, vec2(a * floor(n + 0.5) + l * 0.37, y), gx, gy).r, textureGrad(uNoise, vec2(a * floor(n * 2.0 + 0.5) + (l + 1.0) * 0.37, y), gx * two, gy * two).r, f) - 0.5) / sqrt(f * f + (1.0 - f) * (1.0 - f)) + 0.5; }
      ${CHOP_GLSL}
      void main() {${DOCKS ? '\n        if (inDock(vP)) { if (uSeaDock < 0.5) discard; } else if (uSeaDock > 0.5) discard;' : ''}
        bool froth = false; if (uUnder > 0.5 && BLAST(uDeeps > 0)) for (int i = 0; i < DEEPS; i++) { if (i >= uDeeps) break; if (uSlams[i].y > 0.0 && distance(vW.xz, uMounds[i].xy) < uSlams[i].x * 1.7) froth = true; } // where a plume has struck it is white, and shows from further off
        if (uUnder > 0.5 && !froth && seen(vW) < 0.004) { gl_FragColor = vec4(murk(vec3(0.0), vW, uFog), 1.0); return; } // lost in the dark
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 p = vP, g = vec2(0.0); float crest = 0.0;
        ${slope}
${DOCKS ? '        { float c = calmAt(p); g *= c; crest *= c; }\n' : ''}        float surf = 0.0, solid = 0.0; vec3 foamy = vec3(0.86, 0.92, 0.95);
        if (BLAST(uWaves > 0)) { // the waves of nuclear blasts (waves.js), all of them in one map. Foam follows whichever is the stronger there, and where two are alike it loses its direction
          float t = uSeaSpan.z; vec4 M = swell(p), Ma = swell(p + vec2(t, 0.0)), Mb = swell(p - vec2(t, 0.0)), Mc = swell(p + vec2(0.0, t)), Md = swell(p - vec2(0.0, t)), C = crests(p);
          vec2 rise = vec2(Ma.x - Mb.x, Mc.x - Md.x) / max(vec2(2.0 * t + Ma.y - Mb.y, 2.0 * t + Mc.z - Md.z), 0.4 * t); float lift = clamp(M.w, 0.0, 1.2), high = max(M.x - M.w * ${GREAT.high.toFixed(1)}, 0.0);
          g *= 1.0 + 1.2 * min(lift, 1.0); g += rise; crest += lift * 1.1; solid = smoothstep(0.02, 0.12, lift);
          if (C.x > 0.5) { // a tidal wave: a steep green face with white water tumbling down it
            int i = int(C.x) - 1; vec4 A = uWaveAt[i], F = wayTo(i, p); vec2 o = p - A.xy; float r = max(length(o), 1.0), w = r + F.x, age = uTime - A.z, R = ${TIDE.from.toFixed(1)} + ${TIDE.speed.toFixed(1)} * age, sure = smoothstep(0.0, 0.35, C.y);
            crest += high * 0.05 / A.w; float n1 = texture2D(uNoise, mat2(0.80, 0.60, -0.60, 0.80) * p / 143.0).g, n2 = texture2D(uNoise, mat2(0.34, 0.94, -0.94, 0.34) * p / 47.0 + (n1 - 0.5) * 0.4).b, n3 = mix(0.5, texture2D(uNoise, p / 17.0 + n2 * 0.3).r, exp(-dist / 900.0)), shore = smoothstep(1.03, 1.16, F.y); // several sizes, turned and bent, so that no pattern shows from above
            bool back = uWaveTo[i].y > 1.5; float tall = min((back ? mix(1.0, 2.6, sure) : 1.0) * high / (${TIDE.high.toFixed(1)} * A.w), mix(0.55, back ? 0.95 : 1.5, sure)), torn = mix(0.5, lane(atan(o.y, o.x), R, w / 60.0 - age * 0.9 + (n1 - 0.5) * 1.6), sure) * 0.45 + clamp((n1 * 0.32 + n2 * 0.36 + n3 * 0.32 - 0.5) * 1.6 + 0.5, 0.0, 1.0) * 0.55;
            surf = smoothstep(0.42, 0.62, torn + tall * 0.75 - 0.32 + 0.35 * shore) * smoothstep(0.03, 0.2, tall) * mix(0.85, 0.45 + 0.55 * smoothstep(0.02, -0.02, dot(rise, F.zw)), sure) + 0.4 * F.y * smoothstep(0.5, 0.75, torn + 0.12 * shore) * exp(-max(0.0, R - w) / (260.0 + 240.0 * shore)) * step(w, R);
            foamy = mix(vec3(0.42, 0.55, 0.64), vec3(0.95, 0.97, 0.98), clamp(0.72 + (n1 * 0.5 + n2 * 0.9 + n3 * 1.3 - 1.35) * 1.5 - dot(rise, normalize(uSun.xz)) * 0.30, 0.0, 1.0)); // it has hollows and lit edges
          }
          if (C.z > 0.5) { // a great wave: the same water, lifted. Foam breaks off its crest, tumbles down the front, and is left lying on the sea as the wave goes on
            int i = int(C.z) - 1; vec4 A = uWaveAt[i], F = wayTo(i, p); vec2 o = p - A.xy, way = F.zw; float r = max(length(o), 1.0) + F.x, age = uTime - A.z, a = atan(o.y, o.x), sure = smoothstep(0.0, 0.35, C.w), steep = dot(rise, way);
            float brk = mix(0.9, greatBreak(a, age), sure), tall = greatTall(age) / ${GREAT.high.toFixed(1)} * F.y, u = r - greatCrest(a, age), close = exp(-dist / 1500.0);
            float wide = texture2D(uNoise, p / 190.0).r, w1 = texture2D(uNoise, p / 61.0 + 0.3).g, w2 = texture2D(uNoise, p.yx / 23.0).b, w3 = texture2D(uNoise, p / 8.0).r, still = wide * 0.30 + w1 * 0.32 + mix(0.5, w2, 0.3 + 0.7 * close) * 0.24 + mix(0.5, w3, close) * 0.14; // lies on the water
            float t1 = mix(wide, lane(a, r, u / 210.0 - age * 0.10), sure), t2 = mix(w1, lane(a * 3.0, r, u / 85.0 - age * 0.24 + 0.4), sure), t3 = mix(w2, lane(a * 9.0, r, u / 30.0 - age * 0.5), sure), fall = t1 * 0.36 + t2 * 0.36 + mix(0.5, t3, close) * 0.28; // tumbles down the front
            float reach = 12.0 + 95.0 * brk * (0.35 + 1.3 * t1), roll = smoothstep(-16.0, -2.0, u) * smoothstep(reach, reach * 0.45, u) * (0.22 + 0.78 * brk) * smoothstep(0.08, 0.35, tall);
            float behind = max(-u, 0.0), left_ = (0.25 + 0.75 * brk) * exp(-behind / 210.0) * step(u, 0.0) * smoothstep(0.05, 0.3, tall);
            float w4 = texture2D(uNoise, p / 3.1 + way * age * 0.5).g, fleck = mix(0.5, w3, close) * 0.55 + mix(0.5, w4, exp(-dist / 500.0)) * 0.45, web = 1.0 - abs(texture2D(uNoise, p / 34.0 + (vec2(w2, w3) - 0.5) * 0.22).r - 0.5) * 6.0; // foam is a web of holes and threads
            float torn = max(smoothstep(0.44, 0.80, fall * 0.62 + w2 * 0.16 + fleck * 0.34 + roll * 0.62 - 0.30) * smoothstep(0.02, 0.25, roll), smoothstep(0.48, 0.80, still * 0.80 + fleck * 0.18 + max(web, 0.0) * 0.12 + left_ * 0.42 - 0.13));
            torn = max(torn, 0.55 * smoothstep(0.60, 0.74, still + 0.15 * lift) * smoothstep(0.1, 0.5, lift));
            float light = clamp(0.55 + (w1 * 0.7 + w2 * 0.7 + t2 * 0.8 + fleck * 1.7 - 1.95) * 1.0 - steep * dot(way, normalize(uSun.xz)) * 0.35, 0.0, 1.0), mine = smoothstep(0.0, 0.1, lift + left_ + roll); foamy = mix(foamy, mix(vec3(0.44, 0.56, 0.65), vec3(0.97, 0.98, 0.98), light), mine); surf = max(surf, torn);
          }
        }
        // The deep blasts. Their humps and shock waves add up; the torn white water is laid out round the nearest, and where two are as near as each other they run into one another
        vec3 jolt = vec3(0.0), deep = vec3(0.0); vec2 hub = vec2(0.0), mine = vec2(0.0), other = vec2(0.0); float away = 99.0, next = 99.0, churn;
        if (BLAST(uDeeps > 0)) {
          float rough = 0.55 + 0.9 * texture2D(uNoise, p / 170.0).r;
          for (int i = 0; i < DEEPS; i++) { if (i >= uDeeps) break; vec4 S = uShocks[i], T = uTorn[i], M = uMounds[i], G = uDeepGlows[i];
            vec2 o = p - S.xy; float r = max(length(o), 1.0), q = r / M.w; vec3 J = shock(r, S.z, S.w) + shock(r, S.z, T.x) * T.y; float ahead = shock(r + 3.0, S.z, S.w).x + shock(r + 3.0, S.z, T.x).x * T.y;
            jolt = vec3(jolt.x + J.x, max(jolt.y, J.y), 0.0); g += o / r * (ahead - J.x) / 3.0 * 1.05 * rough;
            if (M.z > 0.5 && q < 2.4) g -= o / r * M.z / M.w * 3.0 * q * q * exp(-pow(abs(q), 3.0));
            if (T.z > 0.0 || T.w > 0.0) { if (q < away) { next = away; other = mine; away = q; mine = T.zw; hub = S.xy; } else if (q < next) { next = q; other = T.zw; } }
            float d = r / G.w; deep += G.z * (vec3(0.10, 0.62, 0.72) * exp(-pow(abs(d), 2.0) * 1.1) + vec3(0.55, 0.42, 0.30) * exp(-pow(abs(d), 2.0) * 7.0) * min(1.0, G.z)); } // light from far below
          deep = min(deep, vec3(1.6));
        }
        float sole = smoothstep(0.0, 0.3, next - away), uWhite = mix(other.x, mine.x, 0.5 + 0.5 * sole), uCrack = mix(other.y, mine.y, 0.5 + 0.5 * sole), white = 0.0; // 0 half way between two of them
        if (BLAST(uWhite > 0.0 && away < 2.4)) { // shattered white water over a deep blast, torn into streaks from the middle outwards
          vec2 o = p - hub; float a = atan(o.y, o.x), tear = mix(0.5, texture2D(uNoise, vec2(abs(a) * 1.1, length(o) / 300.0 - uTime * 0.02)).r, sole) * 0.5 + texture2D(uNoise, p / 37.0).g * 0.3 + texture2D(uNoise, p / 9.0).b * 0.2;
          white = uWhite * smoothstep(0.0, 0.22, tear + uWhite * 0.35 - 0.2 - away * away * 0.32); surf = max(surf, white);
        }
        if (BLAST(uCrack > 0.0 && away < 1.6)) { // the dome tears: threads of white at the crown first, stretched downhill, that join up as it gives way
          vec2 o = p - hub; float a = atan(o.y, o.x), r = length(o), s0 = texture2D(uNoise, p / 230.0 + 0.7).r - 0.5, n1 = texture2D(uNoise, mat2(0.80, 0.60, -0.60, 0.80) * p / 173.0 + s0 * 0.35).g, n2 = texture2D(uNoise, mat2(0.34, 0.94, -0.94, 0.34) * p / 71.0 + s0 * 0.8).b, n3 = mix(0.5, texture2D(uNoise, mat2(0.95, -0.31, 0.31, 0.95) * p / 31.0 + s0 * 1.6).r, exp(-dist / 900.0)), run = lane(a, max(r, 40.0), r / 170.0 - uTime * 0.16) * 0.6 + lane(a * 3.0, max(r, 40.0), r / 70.0 - uTime * 0.30) * 0.4; run = mix(0.5, run, sole);
          float web = 1.0 - abs(texture2D(uNoise, p / 97.0 + (vec2(n2, n3) - 0.5) * 0.30).r - 0.5) * 6.0, pat = mix(n1, run, smoothstep(0.12, 0.45, away)) * 0.50 + n2 * 0.28 + n3 * 0.22 + 0.10 * max(web, 0.0), tear = smoothstep(0.0, 0.40, pat + uCrack * 1.05 - 0.86 - away * away * 0.42);
          float light = clamp(0.50 + (n1 * 0.7 + n2 * 0.8 + run * 0.6 + n3 * 0.9 - 1.5) + dot(o / max(r, 1.0), normalize(uSun.xz)) * away * 0.35, 0.0, 1.0); vec3 torn_ = mix(vec3(0.44, 0.56, 0.65), vec3(0.97, 0.98, 0.98), light); foamy = mix(foamy, torn_, clamp(tear / max(max(surf, tear), 0.01), 0.0, 1.0)); surf = max(surf, tear);
        }
        if (uClosings > 0) { // the sea running in over a submarine: its slopes, foam drawn inwards in streaks, and a white seam where the two sides meet
          float h0 = closing(p); g += vec2(closing(p + vec2(0.7, 0.0)) - h0, closing(p + vec2(0.0, 0.7)) - h0) / 0.7;
          for (int i = 0; i < ${CLOSINGS}; i++) { if (i >= uClosings) break; vec4 c = closingAt(i, p); if (c.z + c.w <= 0.0) continue; float a = abs(c.y), k = min(uClosingHow[i].w, 1.0), n1 = texture2D(uNoise, p / 31.0).r, n2 = texture2D(uNoise, p / 9.0 + n1 * 0.2).g, run = texture2D(uNoise, vec2(c.x / 17.0 + n1 * 0.25, a / 46.0 + uTime * 0.11)).b, wide = a / (9.0 + 8.0 * n1), seam = a / (2.2 + 5.0 * n1 + 2.5 * n2);
            float much = c.z * smoothstep(1.7, 0.3, wide) * 0.86 + c.w * exp(-seam * seam) * 1.05, foam = smoothstep(0.0, 0.26, run * 0.45 + n2 * 0.35 + n1 * 0.2 + much * k * 0.62 - 0.80) * smoothstep(0.02, 0.2, much * k);
            if (foam > surf) foamy = mix(vec3(0.50, 0.63, 0.70), vec3(0.95, 0.97, 0.98), clamp(0.35 + (run + n2 - 1.0) * 1.6 + 0.5 * c.w, 0.0, 1.0)); surf = max(surf, foam * 0.92); }
        }
        if (uRisings > 0) { float h0 = rising(p); g += vec2(rising(p + vec2(0.7, 0.0)) - h0, rising(p + vec2(0.0, 0.7)) - h0) / 0.7; } // the smooth back of water over a submarine that comes up
        if (uRings > 0) { vec3 ring = ringing(p) * (0.35 + 1.1 * texture2D(uNoise, p / 53.0).r); g += ring.yz * 0.78; crest += ring.x * 0.5; }
        // Gusts: patches of rougher and smoother water
        float gust = 0.65 + 0.7 * texture2D(uNoise, p / 1100.0 + uTime * 0.0012).r;
        vec2 small = chop(p, 13.0, 0.35, 1.5), mid = chop(p, 41.0, 0.75, 2.6), big = chop(p, 137.0, 0.1, 4.6);
        if (uUnder > 0.5) {
          // Every wave down to the smallest that still shows at this distance. What is too small to see makes the picture blurred instead (dull)
          float px = dist / uScale / max(abs(v.y), 0.06), keep1 = smoothstep(1.3, 0.15, px), keep2 = smoothstep(0.4, 0.05, px); vec2 tiny = chop(p, 6.1, 1.3, 1.1), wa = smoothstep(0.32, 0.68, texture2D(uNoise, p / 118.0 + uTime * 0.0021).rg);
          vec2 n = g * 1.15 + ((small * 0.075 * mix(0.6, 1.4, wa.x) + chop(p, 23.0, 1.9, 1.9) * 0.095 * mix(1.4, 0.6, wa.x)) * keep1 + mid * 0.13 + big * 0.08) * gust + tiny * 0.035 * keep2 * mix(0.4, 1.5, wa.y);
          float dull = 0.045 + 0.08 * (1.0 - keep1) + 0.03 * (1.0 - keep2);
          vec3 N = normalize(vec3(n.x, -1.0, n.y)), look = -v; // facing down, towards the camera
          float c = max(dot(v, N), 0.0), k0 = 1.0 - 1.7956 * (1.0 - c * c); // below zero the surface is a perfect mirror: outside Snell's window
          // How much comes through from the air (Fresnel), over the range of slopes that one dot of the picture covers
          float win = 0.0; for (int i = -1; i <= 1; i++) { float q = clamp(c + float(i) * dull, 0.0, 1.0), k = 1.0 - 1.7956 * (1.0 - q * q); if (k > 0.0) { float t = sqrt(k), rs = (1.34 * q - t) / (1.34 * q + t), rp = (1.34 * t - q) / (1.34 * t + q); win += (1.0 - 0.5 * (rs * rs + rp * rp)) * (i == 0 ? 0.5 : 0.25); } }
          vec3 through = k0 > 0.0 ? refract(look, N, 1.34) : normalize(vec3(look.x, 0.02, look.z)), sky = skyColor(normalize(vec3(through.x, max(through.y, 0.04), through.z)));
          // The mirror: the water below, darker the steeper one looks down into it, with the sea floor and the boats in it
          vec3 back = reflect(look, N); back.y = min(back.y, -0.015); back = normalize(back); float down = -back.y;
          vec3 mirror = mix(mix(uFog, uUp, 0.45), mix(uFog, uUp, 0.20) * 0.62, smoothstep(0.0, 0.95, down)) * (1.0 + 0.5 * clamp(dot(back.xz, uBent.xz), -0.4, 0.6));
          if (uGroundAt.w > 0.5) { float deep = max(-groundFlat(p), 0.5), t = deep / down; vec2 at = p + back.xz * t; deep = max(-groundFlat(at), 0.5); t = min(t, deep / down * 1.3); float lit = exp(-deep / 55.0) * exp(-t / 95.0) * smoothstep(0.5, 6.0, deep); vec3 bed = vec3(0.30, 0.58, 0.66) * uLight * (0.55 + 0.9 * texture2D(uNoise, at / 61.0).r); mirror = mix(mirror, bed * min(1.0, 0.4 + dot(uUp, vec3(0.8))), lit * 0.85); }
          for (int i = 0; i < ${KEELS}; i++) { vec4 K = uKeels[i]; if (K.w <= 0.0) continue; // a boat, as a long round body with a sail: the lit back of it is what shows
            vec3 A = uKeelWay[i].xyz, o = vW - K.xyz; float oa = dot(o, A), ra = dot(back, A), q1 = 1.0 - ra * ra, q2 = dot(o, back) - oa * ra, q3 = dot(o, o) - oa * oa, h = q2 * q2 - q1 * (q3 - 31.4); if (h <= 0.0 || q1 < 0.001) continue; float t = (-q2 - sqrt(h)) / q1, along = oa + ra * t; if (t <= 0.0) continue;
            float end = smoothstep(56.0, 47.0, abs(along)); vec3 f = normalize(o + back * t - A * along); float edge = smoothstep(0.0, 14.0, h / q1); vec3 skin = mix(uFog * 0.42, mix(uFog, uUp, 0.5) * 0.68, smoothstep(-0.4, 0.9, f.y)); mirror = mix(mirror, skin, 0.8 * end * edge * K.w * exp(-t / 140.0)); }
          vec3 col = mix(mirror, sky * vec3(0.60, 0.92, 1.0) * 1.12, win);
          // The sun, broken up by the waves: a blinding core, sparks round it on every wave that leans the right way
          float s = k0 > 0.0 ? max(dot(through, uSun), 0.0) : 0.0;
          col += vec3(1.0, 1.0, 0.92) * uKey * (pow(s, 260.0) * 1.5 + pow(s, 40.0) * 0.35 + pow(s, 8.0) * 0.12) * win;
          float lean = dot(n, normalize(uBent.xz + 1e-4)); col += mix(uUp, vec3(0.75, 0.95, 1.0) * dot(uUp, vec3(0.4)), 0.4) * 0.30 * smoothstep(0.10, 0.42, lean) * (1.0 - win) * uLight; // daylight caught in the slopes that face it
          float fogK = 1.0 - exp(-pow(dist * uFogDensity * 0.85, 2.0));
          float up = smoothstep(0.0, 1.0, look.y);
          vec3 seen = murk(mix(col, mix(uFog, uUp, up * up), fogK), vW, uFog);
          seen = mix(seen, murk(uFog, cameraPosition + look * 1500.0, uFog), exp(-max(look.y, 0.0) * 13.0) * smoothstep(min(15.0, 3.0 * max(-cameraPosition.y, 0.3)), min(90.0, 12.0 * max(-cameraPosition.y, 0.3)), dist)); /* close under the surface all of that happens nearer */ // at a flat angle it mirrors the water beside it, so it melts into that and has no edge at the horizon
          churn = texture2D(uNoise, p / 210.0 + uTime * 0.004).r * 0.45 + texture2D(uNoise, p.yx / 83.0 - uTime * 0.006).g * 0.33 + texture2D(uNoise, p / 29.0).b * 0.22;
          seen = mix(seen, vec3(0.20, 0.47, 0.54) * (0.45 + 1.1 * smoothstep(0.30, 0.70, churn)), min(1.0, uWhite * 1.3) * smoothstep(0.0, 0.30, churn + 0.12 - away * 0.62) * exp(-pow(dist / 950.0, 2.0))); // foam spreading over a deep blast, from below
          if (BLAST(uDeeps > 0)) { // the plume strikes from below: white froth bursts out along the underside, thickest at its running edge
            float swirl = texture2D(uNoise, p / 160.0 - uTime * 0.01).r - 0.5, fine = texture2D(uNoise, mat2(0.80, 0.60, -0.60, 0.80) * p / 97.0 + swirl * 0.5 + uTime * 0.008).r * 0.45 + texture2D(uNoise, mat2(0.34, 0.94, -0.94, 0.34) * p / 41.0 + swirl * 0.9).g * 0.35 + mix(0.5, texture2D(uNoise, p.yx / 17.0 + swirl).b, exp(-dist / 250.0)) * 0.20, torn_ = (churn - 0.5) * 1.1 + (fine - 0.5) * 0.45, cover = 0.0, rim = 0.0;
            for (int i = 0; i < DEEPS; i++) { if (i >= uDeeps) break; if (uSlams[i].y <= 0.0) continue; float k = distance(p, uMounds[i].xy) / max(uSlams[i].x, 1.0) + torn_, disc = smoothstep(1.0, 0.72, k) * uSlams[i].y, edge = exp(-pow(abs((k - 0.80) / 0.16), 2.0)); if (disc * (0.72 + 0.28 * edge) > cover) { cover = disc * (0.72 + 0.28 * edge); rim = edge; } }
            seen = mix(seen, vec3(0.42, 0.76, 0.84) * (0.30 + 0.95 * smoothstep(0.25, 0.75, fine * 0.6 + churn * 0.4)) * (0.80 + 0.45 * rim), cover * exp(-pow(dist / 950.0, 2.0))); }
          gl_FragColor = vec4(seen, 1.0);
          return;
        }
        float far = smoothstep(60.0, 1400.0, dist);
        vec2 n = g * 1.15 + (small * 0.13 * (1.0 - far) + mid * 0.11 + big * 0.07) * gust;
        vec3 N = normalize(vec3(-n.x, 1.0, -n.y));
        float facing = max(dot(N, v), 0.0);
        // Distant water is a blur of slopes, so it never becomes a perfect mirror
        float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        fres = mix(fres, min(fres, 0.62), far);
        vec3 r = reflect(-v, N); r.y = abs(r.y) + 0.04 + 0.2 * far;
        vec3 sky = skyColor(normalize(r)); vec4 ship = uMirrors > 0 ? mirrored(vW, v, n * 1.1, 0.035 + 0.03 * far) : vec4(0.0); sky = sky * (1.0 - ship.a) + ship.rgb;
        // Light passing through thin crests turns them green
        float back = pow(max(dot(-v.xz, normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0);
        vec3 body = vec3(0.012, 0.085, 0.135) + vec3(0.012, 0.17, 0.165) * clamp(crest * 0.42 + 0.22 + n.x * 0.5, 0.0, 1.0) * (0.35 + 0.65 * back);
        body *= uAir; body += deep * (0.75 + 0.5 * clamp(crest * 0.4 + n.x * 1.6, -0.6, 1.0));
        vec3 col = mix(body, sky, clamp(fres, 0.0, 1.0));
        vec3 hv = normalize(uSun + v);
        float nh = max(dot(N, hv), 0.0);
        col += (1.0 - ship.a) * vec3(1.0, 0.93, 0.78) * uKey * (pow(nh, mix(900.0, 160.0, far)) * mix(1.8, 0.5, far) + pow(nh, 60.0) * 0.07 + uLow * (pow(nh, 130.0) * 0.16 + pow(nh, 420.0) * 0.45 * (1.0 - 0.5 * far)));
        col *= 1.0 - 0.40 * min(jolt.y, 1.0); col += vec3(0.42, 0.56, 0.62) * max(jolt.x, 0.0) * 0.016; // the hump catches the sky, the slick does not
        // A fine ring with four ticks and a dot, clear water inside
        float mark = 0.0; vec2 wide = vec2(length(dFdx(p)), length(dFdy(p))); float px = clamp(uScale / 1400.0, 0.7, 1.4);
        for (int i = 0; i < 5; i++) {
          if (uMarks[i].w < 0.5) continue;
          vec2 o = p - uMarks[i].xy; float R = uMarks[i].z, r = length(o); vec2 way = normalize(uMarks[i].xy - cameraPosition.xz + 0.01), a = abs(vec2(dot(o, vec2(-way.y, way.x)), dot(o, way)));
          float l = max(hair(r - R, length(vec2(dFdx(r), dFdy(r))), px), hair(min(a.x, a.y), length(wide) * 0.7, px * 0.8) * step(R * 0.8, r) * step(r, R));
          l = max(l, smoothstep(R * 0.045, R * 0.025, r)); vec3 tint = uMarks[i].w > 1.5 ? vec3(0.78, 0.2, 0.15) : vec3(0.62, 1.0, 0.93);
          col = mix(col, tint, exp(-pow((r - R) / (R * 0.16), 2.0)) * 0.22); col = mix(col, uMarks[i].w > 1.5 ? tint : mix(tint, vec3(1.0), 0.45), l * 0.95); mark = max(mark, l);
        }
        // The shore: over a shallow bottom the water is clear and green, and runs out on the beach in lines of foam
        float thin = 0.0; if (uGroundAt.w > 0.5 && dist < 3200.0) { float bed = groundFlat(p); if (bed > -18.0) {
          float deepW = max(vW.y * 0.6 - bed, 0.0), s1 = texture2D(uNoise, p / 53.0 + uTime * 0.003).r, s2 = texture2D(uNoise, mat2(0.80, 0.60, -0.60, 0.80) * p / 17.0 - uTime * 0.008).g, s3 = texture2D(uNoise, p / 4.3 + vec2(uTime * 0.02, -uTime * 0.015)).r, fade = smoothstep(3200.0, 1800.0, dist), lay = exp(-deepW * 0.17);
          // Sand below shows green, rock and weed dark, in patches with banks between them
          float weed = smoothstep(0.47, 0.57, texture2D(uNoise, p / 173.0 + 0.3).g * 0.45 + s1 * 0.33 + texture2D(uNoise, p / 23.0).b * 0.22) * smoothstep(0.5, 2.2, deepW) * smoothstep(17.0, 9.0, deepW), bank = texture2D(uNoise, mat2(0.9, 0.44, -0.44, 0.9) * p / 97.0).b;
          col = mix(col, mix(mix(mix(vec3(0.014, 0.19, 0.25), vec3(0.13, 0.50, 0.46), clamp(lay * (0.75 + 0.6 * bank), 0.0, 1.0)), vec3(0.014, 0.060, 0.062), weed * 0.82) * uAir, sky, clamp(fres * 0.85, 0.0, 1.0)), lay * 0.85 * fade); thin = exp(-deepW * 0.75) * fade * (1.0 - 0.8 * clamp(fres * 1.6, 0.0, 1.0));
          // The swell breaks on the coast it runs against, and hardly reaches the lee of an island
          vec2 up = vec2(groundFlat(p + vec2(16.0, 0.0)) - bed, groundFlat(p + vec2(0.0, 16.0)) - bed); float hit = smoothstep(-0.55, 0.65, dot(up / max(length(up), 0.3), ${SWELL}) + (s1 - 0.5) * 0.7), force = mix(0.30, 1.0, hit);
          float run = deepW * 0.30 + uTime * 0.085 + s1 * 1.9, line = fract(run), roll = smoothstep(0.0, 0.05, line) * exp(-line * 5.5) * smoothstep(mix(2.0, 5.6, hit), mix(0.6, 1.5, hit), deepW), web = s2 * 0.55 + s3 * 0.45, lip = smoothstep(0.55, 0.05, deepW + (s2 - 0.5) * 0.5);
          float froth = max(roll * smoothstep(0.34, 0.60, web + roll * 0.25), lip * smoothstep(0.30, 0.55, web + 0.12)) * smoothstep(0.0, 0.05, deepW); surf = max(surf, froth * 0.9 * force * fade); } }
        // Whitecaps, only on the highest crests
        float grain = texture2D(uNoise, p / 46.0 + uTime * 0.004).g * 0.55 + texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * p / 21.0).b * 0.45;
        float patchy = texture2D(uNoise, p / 260.0 + uTime * 0.003).r;
        float cap = smoothstep(1.02, 1.5, crest + (patchy - 0.5) * 1.5) * smoothstep(0.42, 0.68, grain + (crest - 1.1) * 0.18); if (uLees > 0) cap *= lee(p); // none beside a submarine: there the foam belongs to its hull
        for (int i = 0; i < 4; i++) { if (uBooms[i].w <= 0.0) continue; float b = uBooms[i].z - length(p - uBooms[i].xy); if (b < -3.0 || b > 170.0) continue; // a shock from the air whips it white in one line, and leaves it ruffled
          cap = max(cap, uBooms[i].w * smoothstep(-2.5, 0.5, b) * (exp(-b / 6.0) * smoothstep(0.30, 0.56, grain) + 0.75 * exp(-b / 45.0) * smoothstep(0.50, 0.66, grain))); }
        col = mix(col, foamy * uAir, max(cap * 0.85 * (1.0 - far * 0.6), min(surf, 0.94)));
        if (uNear > 0) col += nearSea(vW, N, v, far, max(cap, min(surf, 0.94)));
        float fogK = (1.0 - exp(-pow(dist * uFogDensity, 2.0))) * (1.0 - 0.75 * mark);
        gl_FragColor = vec4(mix(col, hazeAt(-v), fogK), mix(0.88, 1.0, clamp(fres * 2.0 + dist * 0.002 + cap + solid, 0.0, 1.0)) * (1.0 - thin * (1.0 - clamp(surf * 1.3 + cap, 0.0, 1.0)) * (1.0 - fogK)));
      }`,
  });
  // Nearly always the sea is calm, so it is drawn without anything that belongs to a blast. That draws the same picture, and the graphics
  // card builds it in a third of the time, so the menu can open sooner
  const calm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, fog: false, uniforms: shared, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, defines: { CALM: 1 } });
  const m = new THREE.Mesh(geo, calm);
  m.userData.stormy = mat;
  if (DOCKS) m.userData.dock = (long, wide) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(wide, long, 8, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, fog: false, uniforms: { ...shared, uSeaDock: { value: 1 } }, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, defines: { CALM: 1 } })); w.frustumCulled = false; w.renderOrder = 5; return w; }; // the water in the dock: the same sea, with the same program
  m.userData.choose = () => { const v = (k) => shared[k].value; m.material = v('uWaves') > 0 || v('uDeeps') > 0 ? mat : calm; if (m.userData.over) m.userData.over.geometry = m.geometry; }; // over: the light that lies on it, which has to be on the same net in the same frame
  m.frustumCulled = false;
  m.renderOrder = 5; let fine = null;
  m.userData.plain = geo; m.userData.fine = () => (fine ??= net(430, 640, (r) => (r <= 80 ? 2.5 * r : 200 * (9000 / 200) ** ((r - 80) / 350)))); sea = m;
  return m;
}

