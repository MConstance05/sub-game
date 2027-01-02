// What damage does to the finished rooms themselves: a piece of the wall torn out, and water standing in the room. Both are worked out in the shader of the room (aboard/room.js), for every point of it, so that
// walls, machines and lettering below the surface are seen through the right amount of water from any side, and whatever stood where the hole is now is gone. A dry, whole room skips all of it
import * as THREE from 'three';

export const TORN = 3, DRY = -99, BADS = 8; // holes in one room that are shown as holes; more are only leaks
export const soakUniforms = () => ({ uWater: { value: new THREE.Vector4(0, 1, 0, DRY) }, uSoak: { value: new THREE.Vector3(0, 1, 0) }, uTorn: { value: Array.from({ length: TORN }, () => new THREE.Vector4(0, 0, 0, 0)) }, uRent: { value: Array.from({ length: TORN }, () => new THREE.Vector4(0, 0, 0, 0)) }, uRound: { value: new Array(TORN).fill(5.9) }, uInlet: { value: new THREE.Vector3() }, uCut: { value: new THREE.Vector4(-99, 99, 0, 0) }, uBads: { value: 0 }, uBad: { value: Array.from({ length: BADS * 2 }, () => new THREE.Vector4()) }, uSea: { value: new THREE.Vector4(0, 0, 0, 0) }, uDay: { value: new THREE.Vector3() } });
// Noise without a picture, for edges and foam
export const NOISE = /* glsl */ `
  float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// The ends of a piece of a broken boat (broken.js). uCut: where along the boat it begins and ends; endOf: how far inside of that a point lies, along a ragged line, below 0 it went with the other piece. uSea: colour and thickness of the water in between, uDay: the light that the sea lets in
export const CUT = /* glsl */ `
  uniform vec4 uCut, uSea; uniform vec3 uDay;
  float endOf(vec3 p) { if (uCut.x < -90.0 && uCut.y > 90.0) return 99.0; float k = (noise3(vec3(p.xy * 0.45, 3.0)) - 0.5) * 3.4 + (noise3(vec3(p.xy * 1.9, 7.0)) - 0.5) * 1.3 + (noise3(p * vec3(7.0, 7.0, 2.0)) - 0.5) * 0.35; return min(p.z + k - uCut.x, uCut.y - p.z - k); }
  vec3 out_(vec3 c, vec3 p) { float d = distance(p, cameraPosition) * uSea.w; return mix(uSea.rgb, c, exp(-d * d)); }`;
// Machines that were hit (ruin.js): for each its middle and how badly, half its size and a number of its own, below 0 if nothing in it burns. hurtAt: how badly a place is hurt, 0 to 1, and that number. Pushed: how far the blast has bent the sheet metal there
export const HURT = /* glsl */ `uniform int uBads; uniform vec4 uBad[${BADS * 2}];
  vec2 hurtAt(vec3 p) { vec2 o = vec2(0.0); for (int i = 0; i < ${BADS}; i++) { if (i >= uBads) break; vec4 a = uBad[i * 2], b = uBad[i * 2 + 1]; vec3 q = abs(p - a.xyz) - b.xyz; float k = a.w * smoothstep(0.08, 0.0, length(max(q, vec3(0.0)))); /* only the machine itself, not what stands beside it */ if (k > o.x) o = vec2(k, b.w); } return o; }`, BENT = /* glsl */ `vec3 bent(vec3 p) { if (uBads == 0) return p; vec2 h = hurtAt(p); float k = smoothstep(0.7, 1.0, h.x); if (k <= 0.0) return p; return p + k * 0.16 * (vec3(noise3(p * 3.1 + h.y), noise3(p * 3.1 + h.y + 17.0), noise3(p * 3.1 + h.y + 31.0)) - 0.5) + k * 0.05 * (noise3(p * 9.0 + h.y) - 0.5); }`;
export const BURNT = /* glsl */ `if (uBads > 0) { vec2 h = hurtAt(vP); if (h.x > 0.0 && h.y > 0.0) { float a = noise3(vP * 1.9 + h.y), b = noise3(vP * 6.3 + h.y), s = noise3(vP * 27.0), k = a * 0.62 + b * 0.3 + s * 0.08, soot = smoothstep(0.96 - 0.78 * h.x, 1.34 - 0.78 * h.x, k + 0.16); c = mix(c, c * vec3(0.10, 0.095, 0.09) + light * 0.0025 * s, soot * 0.94); float bare = smoothstep(0.5, 0.75, h.x) * smoothstep(0.60, 0.78, s * 0.6 + b * 0.4) * (0.35 + 0.65 * a); c = mix(c, light * vec3(0.085, 0.072, 0.06) * (0.4 + s), bare * 0.7); } }`;
// The part of a room near a hole that is drawn torn and bent, from a list of triangles of its own (rend.js), and left out here. uRent: where along the boat and round it, how far to all sides and how deep; uRound: radius of the pressure hull
export const RENT = /* glsl */ `uniform vec4 uRent[${TORN}]; uniform float uRound[${TORN}];
  bool taken(vec3 p, float more) { for (int i = 0; i < ${TORN}; i++) { vec4 h = uRent[i]; if (h.z <= 0.0) continue; float t = atan(p.x, p.y) - h.y; t += t > 3.14159 ? -6.28319 : t < -3.14159 ? 6.28319 : 0.0; if (length(vec2(t * uRound[i], p.z - h.x)) < h.z + more && uRound[i] - length(p.xy) < h.w + more) return true; } return false; }`;
// uWater: the surface as a plane, up and height. uSoak: time, how murky, spare
export const SOAK = /* glsl */ `
  uniform vec4 uWater, uTorn[${TORN}]; uniform vec3 uSoak; ${NOISE} ${CUT} ${HURT} ${RENT}
  // How far outside the nearest hole a point lies, in radii of it: below 0 it is torn away
  float torn(vec3 p) { float d = 9.0; for (int i = 0; i < ${TORN}; i++) { vec4 h = uTorn[i]; if (h.w <= 0.0) break; vec3 q = p - h.xyz, in_ = -vec3(h.xy, 0.0) / length(h.xy); float along = clamp(dot(q, in_), 0.0, h.w * 1.5); q -= in_ * along; /* what stood in the way of the blast is torn open too, less and less */ float l = length(q) * (1.0 + along / h.w * 0.22); if (l > h.w * 3.0) continue; d = min(d, l / h.w - 1.0 - 0.42 * (noise3(q * 3.1 / h.w + h.z) - 0.5) - 0.16 * (noise3(q * 11.0 / h.w) - 0.5)); } return d; }
  vec3 soaked(vec3 c, vec3 p, vec3 n, vec3 light) {
    float h = dot(p, uWater.xyz) - uWater.w, e = dot(cameraPosition, uWater.xyz) - uWater.w; if (h > 0.0) c *= mix(0.66, 1.0, smoothstep(0.02, 0.3 + 0.12 * noise3(p * vec3(5.0, 1.0, 5.0)), h)); if (h > 0.0 && e > 0.0) return c;
    float part = h < 0.0 ? (e < 0.0 ? 1.0 : h / (h - e)) : e / (e - h), way = part * distance(p, cameraPosition), deep = max(0.0, -h);
    if (h < 0.0) { vec2 q = p.xz * 2.6 + p.y * 0.7; float t = uSoak.x; float a = sin(q.x + 1.3 * sin(q.y * 1.1 + t * 1.2)) + sin(q.y * 1.2 - t * 0.9 + 1.5 * sin(q.x * 0.8 - t * 0.7)); c *= 1.0 + (0.55 * pow(max(0.0, 1.0 - abs(a) * 0.9), 3.0) - 0.1) * max(0.0, n.y * 0.7 + 0.3) * exp(-deep * 0.8); } // the lamps through the ripples
    vec3 k = exp(-vec3(0.62, 0.21, 0.19) * uSoak.y * (way + deep * 0.7)); return c * k + (1.0 - k) * light * vec3(0.016, 0.055, 0.052); }`;
// At the start of the room's shader, and around the hole: bare, scorched metal
export const TEAR = `float end = endOf(vP);
#ifdef TORN_OPEN
 float gap = 9.0; if (end < 0.0 || (vBit < 0.5 && !taken(vRest, 0.004))) discard;
#else
 float gap = uTorn[0].w > 0.0 ? torn(vP) : 9.0; if (min(gap, end) < 0.0 || taken(vP, 0.0)) discard;
#endif
`, SCORCH = /* glsl */ `
#ifndef TORN_OPEN
 ${BURNT}
#endif
 if (gap < 0.9) { float s = smoothstep(0.9, 0.0, gap + 0.3 * (noise3(vP * 7.0) - 0.5)); c = mix(c, c * vec3(0.16, 0.15, 0.14) + light * 0.004, s * 0.9); } if (uWater.w > ${DRY.toFixed(1)}) c = soaked(c, vP, n, light); if (uDay.y > 0.0) { c += own * uDay * (0.45 + 0.55 * max(0.0, n.y)) * (end < 90.0 ? 0.12 + 0.88 * exp(-end / 6.0) : 0.5); float burnt = end < 90.0 ? smoothstep(2.6, 0.2, end + 1.6 * (noise3(vP * 1.7) - 0.5)) : 0.0; c = mix(c, c * vec3(0.42, 0.39, 0.37), burnt); c = mix(c, uDay * 0.07 * (0.3 + noise3(vP * 23.0)), smoothstep(0.05, 0.0, end) * 0.8); c = out_(c, vP); }`;
