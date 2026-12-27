// What closing.js does to the shape and the foam of the sea, for the shaders in water.js
import * as THREE from 'three';

export const CLOSINGS = 4, HOLLOW = 5.4; // how many boats at once, and how many metres the water is drawn down over a fast one
export const closingUniforms = () => ({ uClosings: { value: 0 }, uClosingAt: { value: Array.from({ length: CLOSINGS }, () => new THREE.Vector4()) }, uClosingHow: { value: Array.from({ length: CLOSINGS }, () => new THREE.Vector4()) } }); // place, sine and cosine of its heading | how deep its deck is, how much deeper with each metre forward, metres drawn down, how fast it sinks, 0 to about 1
export const CLOSING_GLSL = /* glsl */ `uniform int uClosings; uniform vec4 uClosingAt[${CLOSINGS}], uClosingHow[${CLOSINGS}];
  // along the hull and across it, how far open the hollow is there, how far the two sides have met
  vec4 closingAt(int i, vec2 p) { vec4 A = uClosingAt[i], H = uClosingHow[i]; vec2 o = p - A.xy; float s = o.x * A.z - o.y * A.w, a = o.x * A.w + o.y * A.z; if (abs(s) > 74.0 || abs(a) > 60.0) return vec4(s, a, 0.0, 0.0);
    float d = H.x + H.y * clamp(s, -56.0, 56.0), ends = smoothstep(70.0, 46.0, abs(s)); return vec4(s, a, smoothstep(-3.0, 2.0, d) * (1.0 - smoothstep(5.0, 13.0, d)) * ends, smoothstep(7.5, 12.0, d) * (1.0 - smoothstep(13.0, 24.0, d)) * ends); }
  float closing(vec2 p) { float h = 0.0;
    for (int i = 0; i < ${CLOSINGS}; i++) { if (i >= uClosings) break; vec4 c = closingAt(i, p); if (c.z + c.w <= 0.0) continue; vec4 H = uClosingHow[i]; float d = H.x + H.y * c.x, a = abs(c.y), w = mix(11.0, 5.0, smoothstep(2.0, 12.0, d)), n = a / w, f = a / 27.0, m = a / 3.6, t = (a - 10.0) / 5.0;
      h += H.z * (-c.z * (0.78 * exp(-n * n) + 0.22 * exp(-f * f)) + c.w * (0.27 * exp(-m * m) - 0.07 * exp(-t * t))); }
    return h; }`;
