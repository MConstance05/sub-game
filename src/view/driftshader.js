// The shader side of what drifts in the water (drift.js). A file of its own, because the sea needs it before anything else is there
import { Vector4 } from 'three';

export const KEELS = 4; // the nearest boats in sight: they stir the water, and the surface mirrors them from below
export const driftUniforms = () => ({
  uKeels: { value: Array.from({ length: KEELS }, () => new Vector4()) }, // the middle, and how plainly it can be seen, 0 for none
  uKeelWay: { value: Array.from({ length: KEELS }, () => new Vector4(0, 0, 1, 0)) }, // which way the bow points, and the speed
});

export const STIR_GLSL = /* glsl */ `
  uniform vec4 uKeels[${KEELS}], uKeelWay[${KEELS}];
  // Where something small that floats at w is pushed by the boats: aside by the hull, and round and round in the wash behind the propeller. a: how much it is tumbled there
  vec3 stirred(vec3 w, float seed, out float a) {
    a = 0.0; for (int i = 0; i < ${KEELS}; i++) { vec4 K = uKeels[i]; if (K.w <= 0.0) continue; vec3 A = uKeelWay[i].xyz, o = w - K.xyz; float x = dot(o, A); if (x > 70.0 || x < -260.0) continue; vec3 r = o - A * x; float q = length(r); if (q > 40.0) continue; r /= max(q, 0.01);
      float R = 6.2 * smoothstep(60.0, 44.0, x) * smoothstep(-58.0, -30.0, x); float Q = sqrt(q * q + R * R); w += r * (Q - q);
      float back = -56.0 - x; if (back > 0.0) { float wide = 3.5 + back * 0.045, k = exp(-pow(abs(q / wide), 2.0)) * exp(-back / 85.0) * min(1.0, uKeelWay[i].w / 5.0) * smoothstep(0.0, 4.0, back); vec3 s = cross(A, r); float t = uTime * (1.1 + 1.6 * seed) * 2.0 / (1.0 + q * 0.4) + back * 0.12;
        w += k * ((r * (cos(t) - 1.0) + s * sin(t)) * q + vec3(sin(uTime * 2.1 + seed * 40.0), cos(uTime * 1.7 + seed * 70.0), sin(uTime * 1.3 + seed * 90.0)) * 0.9); a = max(a, k); } }
    return w; }`;
