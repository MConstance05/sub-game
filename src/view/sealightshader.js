// The shader side of the light under water (sealight.js): what every surface, the water itself and the shafts of light in it look up. A file of its own,
// because the sea and everything in it need it before anything else is there
import { DOCKS, DOCK_GLSL } from './docked.js';
import { Vector2, Vector3, Vector4, DataArrayTexture, Texture, DataTexture } from 'three';

// What the water does to light. absorb: how much more quickly than blue each colour is lost, for each metre. view: the share of that which is lost again on the way
// from a thing to the eye. scatter: how quickly the net of light loses its contrast. blur: how much wider each ray is with each metre, from the width of the sun and the haze of the water
export const WATER = { index: 1.34, absorb: [0.042, 0.005, 0], view: 0.2, scatter: 1 / 75, blur: 0.0093 + 0.004, prism: 2.2 }; // prism: how far the colours of the light come apart, 1 as in the real sea; 2.2 was chosen because it shows on sand
export const WIDE = [3, 9, 20, 40, 75, 130], FINE = 4; // the depths, in metres, at which the light is caught far and wide, and at how many depths it is caught close to the boat
export const REACH = [45, 120, 250, 480]; // metres from the eye up to which the four parts of the picture of the shafts add up what they pass

const flat = () => { const t = new DataArrayTexture(new Uint8Array([51, 51, 51, 255]), 1, 1, 1); t.needsUpdate = true; return t; }, none = new DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
export const seaLightUniforms = () => ({
  uBent: { value: new Vector3(0, 1, 0) }, // where the light comes from once it is under water
  uNet: { value: 0 }, // how clearly the net of light shows: 1 in full sun, 0 when it is not worked out
  uFine: { value: flat() }, uWide: { value: flat() }, uFineAt: { value: new Vector4(0, 0, 1, 0) }, uWideAt: { value: WIDE.map(() => new Vector4(0, 0, 1, 0)) }, // middle and width of each, and 1 when it is there. The wide ones take turns, so each has its own middle
  uFineDeep: { value: new Vector4(1, 2, 3, 4) },
  uAbsorb: { value: new Vector3(...WATER.absorb) },
  uShafts: { value: none }, uShaftStep: { value: new Vector2(1, 1) }, uShaftHue: { value: new Vector3() }, // hue: 0 when there are none
});

// How bright the light of the sun is at w against plain daylight there, 1 on average. px: how far apart neighbouring dots of the screen are, along x and z of the world
export const FIELD_GLSL = /* glsl */ `
  uniform highp sampler2DArray uFine, uWide; uniform vec4 uFineAt, uFineDeep, uWideAt[${WIDE.length}]; uniform vec3 uBent, uAbsorb; uniform float uNet;
  vec2 broad(vec2 g, float least, vec2 other) { return dot(g, g) < least * least ? other * least : g; }
  float netWide(vec2 q, float d, vec2 gx, vec2 gy) {
    const float D[${WIDE.length}] = float[](${WIDE.map((v) => v.toFixed(1)).join(', ')}); int i = 0; for (int k = 1; k < ${WIDE.length - 1}; k++) if (d > D[k]) i = k;
    float f = clamp((d - D[i]) / (D[i + 1] - D[i]), 0.0, 1.0); float s = uWideAt[0].z; vec2 uv = (q - uWideAt[i].xy) / s + 0.5, uw = (q - uWideAt[i + 1].xy) / s + 0.5; gx /= s; gy /= s;
    return mix(textureGrad(uWide, vec3(uv, float(i)), gx, gy).r, textureGrad(uWide, vec3(uw, float(i + 1)), gx, gy).r, f);
  }
  float netFine(vec2 q, float d, vec2 gx, vec2 gy) {
    vec4 D = uFineDeep; int i = d > D.z ? 2 : d > D.y ? 1 : 0; float f = clamp((d - D[i]) / (D[i + 1] - D[i]), 0.0, 1.0); vec2 uv = (q - uFineAt.xy) / uFineAt.z + 0.5; gx /= uFineAt.z; gy /= uFineAt.z;
    return mix(textureGrad(uFine, vec3(uv, float(i)), gx, gy).r, textureGrad(uFine, vec3(uv, float(i + 1)), gx, gy).r, f);
  }
  // Where the light that arrives at w, d metres down, came in through the surface
  vec2 cameIn(vec3 w, float d) { return w.xz + uBent.xz / uBent.y * d; }
  vec3 net(vec3 w, float d, vec2 gx, vec2 gy) {
    vec2 q = cameIn(w, d), a = abs(q - uWideAt[0].xy) / uWideAt[0].z, b = abs(q - uFineAt.xy) / uFineAt.z; float least = d * ${WATER.blur.toFixed(4)};
    gx = broad(gx, least, vec2(1.0, 0.0)); gy = broad(gy, least, vec2(0.0, 1.0)); float far = smoothstep(0.48, 0.40, max(a.x, a.y)), near = uFineAt.w * smoothstep(0.49, 0.40, max(b.x, b.y)) * smoothstep(uFineDeep.w + 14.0, uFineDeep.w + 4.0, d) * smoothstep(uFineDeep.x - 7.0, uFineDeep.x - 2.0, d), k = 1.0;
    if (near < 1.0) k = mix(1.0, netWide(q, d, gx, gy), far); if (near <= 0.0) return vec3(k);
    vec2 lean = uBent.xz / uBent.y, o = lean * (1.0 + dot(lean, lean)) * d * ${(0.0045 * WATER.prism).toFixed(5)}; // water bends blue (index 1.343) more than red (1.331): at a slant the two land beside each other, further apart with every metre and the lower the sun stands. Each line stays white where they meet, blue on the side towards the sun, red on the other
    float haze = near < 1.0 ? k : netWide(q, d, max(abs(gx), vec2(0.9, 0.0)), max(abs(gy), vec2(0.0, 0.9))); // light that the water has scattered a little lies softly round every line
    vec3 f = vec3(netFine(q + o, d, gx, gy), netFine(q, d, gx, gy), netFine(q - o, d, gx, gy)); f = mix(f, vec3(haze), 0.2) + 0.16 * max(f - 2.0, 0.0); // but where it is gathered most it stays sharp
    return mix(vec3(k), f, near);
  }`;

// For anything with the light of three.js on it, after SHADE_GLSL: the sun as it is under water, bent, coloured, and gathered into a net by the waves. seaTop: how high the sea stands there
export const SEA_SUN_GLSL = FIELD_GLSL + DOCK_GLSL + /* glsl */ `
  // The colour of daylight d metres down: how light it is comes from elsewhere, so this changes only the colour
  vec3 dimmed(vec3 c, float len) { return c * exp(-uAbsorb * min(len, 160.0) * ${WATER.view.toFixed(3)}); } // and what is lost on the way from there to the eye
  vec3 dyed(float d) { vec3 t = exp(-uAbsorb * d); return t / max(dot(t, vec3(0.25, 0.6, 0.15)), 0.5); }
  float seaTop = 0.0; vec3 pushed = vec3(0.0); // pushed: how far a dent has moved this spot. Shadows are drawn from the whole hull, so they are looked up where the spot was
  void seaSun(inout IncidentLight l, vec3 w, vec3 n) {
    vec2 gx = dFdx(w.xz), gy = dFdy(w.xz); float d = ${DOCKS ? '(inWalls(w.xz) ? uDockIs.z : seaTop)' : 'seaTop'} - w.y; l.color *= mix(1.0, sunShade(w - pushed, n), exp(-max(d, 0.0) / 80.0)); // deep down the light comes from all round, and shadows melt away
    if (d > 0.0) { // questions round what they spare, not a return: after a return a card under Direct3D works out the rest all the same, and the net is dear
    l.direction = normalize((viewMatrix * vec4(uBent, 0.0)).xyz); vec3 dye = dyed(d / uBent.y), white = vec3(dot(dye, vec3(0.25, 0.6, 0.15))), sun = l.color; dye = mix(dye, white, 0.12 * exp(-d / 60.0)); l.color *= dye;
    if (uNet > 0.0) if (dot(n, uBent) > 0.0) {
    vec3 more = (net(w, d, gx, gy) - 1.0) * uNet * exp(-d * ${WATER.scatter.toFixed(5)}) * smoothstep(0.0, 1.5, d);
    l.color += sun * (dye * more + (white - dye) * max(more, 0.0) * 0.62 * exp(-d / 60.0)); } } // near the surface the brightest lines are nearly white
  }`;

// The shafts of light between the eye and something len metres away
export const SHAFT_GLSL = /* glsl */ `
  uniform sampler2D uShafts; uniform vec2 uShaftStep; uniform vec3 uShaftHue;
  float shafts(float len) {
    vec4 s = texture2D(uShafts, gl_FragCoord.xy * uShaftStep); const vec4 R = vec4(${REACH.map((v) => v.toFixed(1)).join(', ')});
    float v = len < R.x ? s.x * len / R.x : len < R.y ? mix(s.x, s.y, (len - R.x) / (R.y - R.x)) : len < R.z ? mix(s.y, s.z, (len - R.y) / (R.z - R.y)) : mix(s.z, s.w, min((len - R.z) / (R.w - R.z), 1.0));
    return v < 0.0 ? 0.5 * (exp(v * 2.0) - 1.0) : v; // even in the shadow of a ship the water still gets light from all round
  }`;
