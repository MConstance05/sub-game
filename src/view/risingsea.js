// What a submarine that comes up does to the shape of the sea, for the shaders in water.js: the smooth hump of water that its back lifts
// before it breaks through, and the low waves that run out from where a hull has burst out or fallen back. subsea.js fills these in
import * as THREE from 'three';

export const RISINGS = 4, RINGS = 6;
// The waves of such rings that run now, and where the camera is: beyond some distance the net of the sea is too coarse to show them (water.js), so nothing that lies on the sea may follow them there either
export const lowWaves = { list: [], x: 0, z: 0, rises: { count: 0, at: [], how: [] } };
// How much higher the sea stands at a place because of them: the same as in the shader below
export function lowWave(x, z) {
  const { list } = lowWaves; if (!list.length) return 0; const near = Math.min(1, Math.max(0, (120 - Math.hypot(x - lowWaves.x, z - lowWaves.z)) / 60)); if (!near) return 0; let h = 0;
  for (const r of list) { const ox = x - r.x, oz = z - r.z, s = ox * r.sin - oz * r.cos, a = ox * r.cos + oz * r.sin, q = Math.max(0.5, Math.hypot(Math.max(Math.abs(s) - r.half, 0), a)), e = q - r.run, W = r.long * (e > 0 ? 0.75 : 1.7); if (Math.abs(e) > W * 2.6) continue; const k = Math.min(1, q / 6); h += Math.exp(-((e / W) ** 2)) * r.now * k * k * (3 - 2 * k) * Math.cos((6.2832 * e) / r.long); }
  return h * near * near * (3 - 2 * near);
}
// The hump over a boat that comes up, at a place: the same as in the shader below
export function riseAt(x, z) {
  let h = 0; for (let i = 0; i < lowWaves.rises.count; i++) { const A = lowWaves.rises.at[i], H = lowWaves.rises.how[i], ox = x - A.x, oz = z - A.y, s = ox * A.z - oz * A.w, a = ox * A.w + oz * A.z; if (Math.abs(s) > 78 || Math.abs(a) > 40) continue;
    const k = (p, q, v) => { const t = Math.min(1, Math.max(0, (v - p) / (q - p))); return t * t * (3 - 2 * t); }, d = H.x + H.y * Math.min(52, Math.max(-52, s)), w = 8.5 + 4.5 * k(0, 9, d); h += H.z * k(12, 1, d) * k(-5, -1.5, d) * k(74, 44, Math.abs(s)) * Math.exp(-((a / w) ** 2)); }
  return h;
}
const fours = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
export const risingUniforms = () => ({ uRisings: { value: 0 }, uRiseAt: fours(RISINGS), uRiseHow: fours(RISINGS), uLees: { value: 0 }, uLeeAt: fours(RISINGS), uLeeOn: { value: new Array(RISINGS).fill(0) }, uRings: { value: 0 }, uRingAt: fours(RINGS), uRingHow: fours(RINGS) }); // place, sine and cosine of its heading | how deep its deck is, how much deeper with each metre forward, metres lifted, 0 || the same for a ring | how far it has run, how high it is, half the length of what made it, metres from crest to crest
export const RISING_GLSL = /* glsl */ `uniform int uRisings, uRings, uLees; uniform float uLeeOn[${RISINGS}]; uniform vec4 uLeeAt[${RISINGS}], uRiseAt[${RISINGS}], uRiseHow[${RISINGS}], uRingAt[${RINGS}], uRingHow[${RINGS}];
  float lee(vec2 p) { float k = 1.0; for (int i = 0; i < ${RISINGS}; i++) { if (i >= uLees) break; vec4 A = uLeeAt[i]; vec2 o = p - A.xy, e = vec2(max(abs(o.x * A.z - o.y * A.w) - 48.0, 0.0), o.x * A.w + o.y * A.z); k *= smoothstep(12.0, 30.0, length(e) / uLeeOn[i]); } return k; }
  float rising(vec2 p) { float h = 0.0;
    for (int i = 0; i < ${RISINGS}; i++) { if (i >= uRisings) break; vec4 A = uRiseAt[i], H = uRiseHow[i]; vec2 o = p - A.xy; float s = o.x * A.z - o.y * A.w, a = o.x * A.w + o.y * A.z; if (abs(s) > 78.0 || abs(a) > 40.0) continue;
      float d = H.x + H.y * clamp(s, -52.0, 52.0), w = mix(8.5, 13.0, smoothstep(0.0, 9.0, d)); h += H.z * smoothstep(12.0, 1.0, d) * smoothstep(-5.0, -1.5, d) * smoothstep(74.0, 44.0, abs(s)) * exp(-pow(abs(a / w), 2.0)); }
    return h; }
  vec3 ringing(vec2 p) { vec3 sum = vec3(0.0); // height and slope
    for (int i = 0; i < ${RINGS}; i++) { if (i >= uRings) break; vec4 A = uRingAt[i], H = uRingHow[i]; vec2 o = p - A.xy; float s = o.x * A.z - o.y * A.w, a = o.x * A.w + o.y * A.z, e = max(abs(s) - H.z, 0.0) * sign(s), q = max(length(vec2(e, a)), 0.5), x = q - H.x, W = H.w * (x > 0.0 ? 0.75 : 1.7), k = 6.2832 / H.w; if (abs(x) > W * 2.6) continue;
      float env = exp(-pow(abs(x / W), 2.0)) * H.y * smoothstep(0.0, 6.0, q), c = cos(k * x), n = sin(k * x), up = env * c, slope = -env * n * k - 2.0 * x / (W * W) * up; vec2 to = vec2(e, a) / q; sum += vec3(up, slope * (to.x * vec2(A.z, -A.w) + to.y * vec2(A.w, A.z))); }
    return sum; }`;
