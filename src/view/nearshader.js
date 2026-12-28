// The shader side of nearlight.js. A file of its own, because the sea and the ships both need it before anything else is there
import { Vector4 } from 'three';

export const NEAR_MOST = 14;
const fours = () => Array.from({ length: NEAR_MOST }, () => new Vector4());
export const nearUniforms = () => ({ uNear: { value: 0 }, uNearAt: { value: fours() }, uNearCol: { value: fours() } }); // place and reach; colour, and 1 when it lights more than the sea
export const NEAR_GLSL = /* glsl */ `
  uniform int uNear; uniform vec4 uNearAt[${NEAR_MOST}], uNearCol[${NEAR_MOST}];
  vec3 nearLight(vec3 w, vec3 n) { // on a surface at w that looks towards n
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${NEAR_MOST}; i++) {
      if (i >= uNear) break; vec4 a = uNearAt[i]; vec3 o = a.xyz - w; float d2 = dot(o, o), r2 = a.w * a.w; if (d2 > r2 || uNearCol[i].w < 0.5) continue;
      float k = 1.0 - d2 / r2, face = dot(n, o) / sqrt(d2 + 0.01); sum += uNearCol[i].rgb * k * k / (1.0 + 9.0 * d2 / r2) * max(face * 0.8 + 0.2, 0.0);
    }
    return sum;
  }
  // On the sea, which is worked out in the colours of the screen (hence the root): what the waves throw back towards the eye, a path broken up by their slopes, and a faint glow in the water and on the foam near it
  vec3 nearSea(vec3 w, vec3 n, vec3 v, float far, float foam) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${NEAR_MOST}; i++) {
      if (i >= uNear) break; vec4 a = uNearAt[i]; vec3 o = a.xyz - w; float d2 = dot(o, o), r2 = a.w * a.w; if (d2 > r2 * 16.0) continue;
      float d = sqrt(d2 + 0.01), k = max(1.0 - d2 / r2, 0.0), wide = 1.0 - d2 / (r2 * 16.0), nh = max(dot(n, normalize(o / d + v)), 0.0);
      sum += sqrt(uNearCol[i].rgb) * (wide * wide / (1.0 + 2.0 * d2 / r2) * (pow(nh, mix(420.0, 130.0, far)) * mix(1.15, 0.6, far) + pow(nh, 40.0) * 0.05) + k * k / (1.0 + 14.0 * d2 / r2) * max(o.y / d, 0.0) * (0.035 + 0.5 * foam));
    }
    return sum;
  }`;
