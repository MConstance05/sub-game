// What damage does to the finished rooms themselves: a piece of the wall torn out, and water standing in the room. Both are worked out in the shader of the room (aboard/room.js), for every point of it, so that
// walls, machines and lettering below the surface are seen through the right amount of water from any side, and whatever stood where the hole is now is gone. A dry, whole room skips all of it
import * as THREE from 'three';

export const TORN = 3, DRY = -99; // holes in one room that are shown as holes; more are only leaks
export const soakUniforms = () => ({ uWater: { value: new THREE.Vector4(0, 1, 0, DRY) }, uSoak: { value: new THREE.Vector3(0, 1, 0) }, uTorn: { value: Array.from({ length: TORN }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCut: { value: new THREE.Vector4(-99, 99, 0, 0) }, uSea: { value: new THREE.Vector4(0, 0, 0, 0) }, uDay: { value: new THREE.Vector3() } });
// Noise without a picture, for edges and foam
export const NOISE = /* glsl */ `
  float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// The ends of a piece of a broken boat (broken.js). uCut: where along the boat it begins and ends; endOf: how far inside of that a point lies, along a ragged line, below 0 it went with the other piece. uSea: colour and thickness of the water in between, uDay: the light that the sea lets in
export const CUT = /* glsl */ `
  uniform vec4 uCut, uSea; uniform vec3 uDay;
  float endOf(vec3 p) { if (uCut.x < -90.0 && uCut.y > 90.0) return 99.0; float k = (noise3(vec3(p.xy * 0.45, 3.0)) - 0.5) * 3.4 + (noise3(vec3(p.xy * 1.9, 7.0)) - 0.5) * 1.3 + (noise3(p * vec3(7.0, 7.0, 2.0)) - 0.5) * 0.35; return min(p.z + k - uCut.x, uCut.y - p.z - k); }
  vec3 out_(vec3 c, vec3 p) { float d = distance(p, cameraPosition) * uSea.w; return mix(uSea.rgb, c, exp(-d * d)); }`;
// uWater: the surface as a plane, up and height. uSoak: time, how murky, spare
export const SOAK = /* glsl */ `
  uniform vec4 uWater, uTorn[${TORN}]; uniform vec3 uSoak; ${NOISE} ${CUT}
  // How far outside the nearest hole a point lies, in radii of it: below 0 it is torn away
  float torn(vec3 p) { float d = 9.0; for (int i = 0; i < ${TORN}; i++) { vec4 h = uTorn[i]; if (h.w <= 0.0) break; vec3 q = p - h.xyz, in_ = -vec3(h.xy, 0.0) / length(h.xy); float along = clamp(dot(q, in_), 0.0, h.w * 1.5); q -= in_ * along; /* what stood in the way of the blast is torn open too, less and less */ float l = length(q) * (1.0 + along / h.w * 0.22); if (l > h.w * 3.0) continue; d = min(d, l / h.w - 1.0 - 0.42 * (noise3(q * 3.1 / h.w + h.z) - 0.5) - 0.16 * (noise3(q * 11.0 / h.w) - 0.5)); } return d; }
  vec3 soaked(vec3 c, vec3 p, vec3 n, vec3 light) {
    float h = dot(p, uWater.xyz) - uWater.w, e = dot(cameraPosition, uWater.xyz) - uWater.w; if (h > 0.0) c *= mix(0.66, 1.0, smoothstep(0.02, 0.3 + 0.12 * noise3(p * vec3(5.0, 1.0, 5.0)), h)); if (h > 0.0 && e > 0.0) return c;
    float part = h < 0.0 ? (e < 0.0 ? 1.0 : h / (h - e)) : e / (e - h), way = part * distance(p, cameraPosition), deep = max(0.0, -h);
    if (h < 0.0) { vec2 q = p.xz * 2.6 + p.y * 0.7; float t = uSoak.x; float a = sin(q.x + 1.3 * sin(q.y * 1.1 + t * 1.2)) + sin(q.y * 1.2 - t * 0.9 + 1.5 * sin(q.x * 0.8 - t * 0.7)); c *= 1.0 + (0.55 * pow(max(0.0, 1.0 - abs(a) * 0.9), 3.0) - 0.1) * max(0.0, n.y * 0.7 + 0.3) * exp(-deep * 0.8); } // the lamps through the ripples
    vec3 k = exp(-vec3(0.62, 0.21, 0.19) * uSoak.y * (way + deep * 0.7)); return c * k + (1.0 - k) * light * vec3(0.016, 0.055, 0.052); }`;
// At the start of the room's shader, and around the hole: bare, scorched metal
export const TEAR = 'float gap = uTorn[0].w > 0.0 ? torn(vP) : 9.0, end = endOf(vP); if (min(gap, end) < 0.0) discard;', SCORCH = /* glsl */ `if (gap < 0.9) { float s = smoothstep(0.9, 0.0, gap + 0.3 * (noise3(vP * 7.0) - 0.5)); c = mix(c, c * vec3(0.16, 0.15, 0.14) + light * 0.004, s * 0.9); } if (uWater.w > ${DRY.toFixed(1)}) c = soaked(c, vP, n, light); if (uDay.y > 0.0) { c += own * uDay * (0.45 + 0.55 * max(0.0, n.y)) * (end < 90.0 ? 0.12 + 0.88 * exp(-end / 6.0) : 0.5); float burnt = end < 90.0 ? smoothstep(2.6, 0.2, end + 1.6 * (noise3(vP * 1.7) - 0.5)) : 0.0; c = mix(c, c * vec3(0.22, 0.20, 0.19), burnt); c = mix(c, uDay * 0.34 * (0.4 + noise3(vP * 23.0)), smoothstep(0.09, 0.0, end)); c = out_(c, vP); }`;
