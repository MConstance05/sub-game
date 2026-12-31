// The shader side of nearlight.js. A file of its own, because the sea and the ships both need it before anything else is there
import { Vector2, Vector4, Matrix4, Data3DTexture } from 'three';

export const SHIELD = { long: 4.38, half: 5.5, face: 0.09 }; // a blast deflector, the plate the flames meet: from the hinge up, to each side, and how far its face is from the hinge

export const NEAR_MOST = 14, WALLS = 4;
const fours = (n = NEAR_MOST) => Array.from({ length: n }, () => new Vector4());
export const nearUniforms = () => ({ uNear: { value: 0 }, uNearAt: { value: fours() }, uNearCol: { value: fours() }, uWallN: { value: fours(WALLS) }, uWallU: { value: fours(WALLS) } }); // place and reach; colour, and 0 when it lights the sea alone, 1 for everything, 2 and up when wall 0 and up stands in its way. A wall: the way it faces and how far the light is in front of it; the way up it and how high above its foot the light is
export const NEAR_GLSL = /* glsl */ `
  uniform int uNear; uniform vec4 uNearAt[${NEAR_MOST}], uNearCol[${NEAR_MOST}], uWallN[${WALLS}], uWallU[${WALLS}];
  float pastWall(int k, vec3 o) { // how much of a light gets to a place, when a raised blast deflector (blastshield.js) is between them. o: from the place to the light
    vec4 n = uWallN[k], u = uWallU[k]; float away = dot(o, n.xyz); if (away <= n.w) return 1.0;
    vec3 q = -o * (n.w / away); float side = abs(dot(q, cross(n.xyz, u.xyz))), up = dot(q, u.xyz) + u.w, edge = 0.05 + 0.25 * (1.0 - n.w / away); // the further behind it, the softer its edge
    return max(smoothstep(${SHIELD.half.toFixed(2)} - edge, ${SHIELD.half.toFixed(2)} + edge, side), smoothstep(${SHIELD.long.toFixed(2)} - edge, ${SHIELD.long.toFixed(2)} + edge, up));
  }
  vec3 nearLight(vec3 w, vec3 n) { // on a surface at w that looks towards n
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${NEAR_MOST}; i++) {
      if (i >= uNear) break; vec4 a = uNearAt[i]; vec3 o = a.xyz - w; float d2 = dot(o, o), r2 = a.w * a.w; if (d2 > r2 || uNearCol[i].w < 0.5) continue;
      float k = 1.0 - d2 / r2, face = dot(n, o) / sqrt(d2 + 0.01); if (uNearCol[i].w > 1.5) k *= sqrt(pastWall(int(uNearCol[i].w) - 2, o)); sum += uNearCol[i].rgb * k * k / (1.0 + 9.0 * d2 / r2) * max(face * 0.8 + 0.2, 0.0);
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

// The light of a carrier's own lamps, worked out once for the room round it (shiplight.js) and carried along with the ship. It falls on the ship, on the aircraft and
// tugs that stand on it, and on whoever flies close by. Each picture holds the colour in its first half and the way the light comes from in its second
export const CARRIED = 2, ROOM = { x: -44, y: -1, z: -170, w: 88, h: 68, l: 340, cell: 2, most: 4 };
const nothing = new Data3DTexture(new Uint8Array(8), 1, 1, 2);
export const carriedUniforms = () => ({ uCarried: { value: 0 }, uAboard: { value: Array.from({ length: CARRIED }, () => new Matrix4()) }, uZones: { value: fours().slice(0, CARRIED) }, uLamps0: { value: nothing }, uLamps1: { value: nothing } });
export const ZONES = [-80, -5, 70]; // where one part of the ship's wiring ends and the next begins, from the bow to the stern
export const ZONE_GLSL = `float zoned(vec4 p, float z) { return mix(mix(mix(p.x, p.y, smoothstep(${ZONES[0] - 2}.0, ${ZONES[0] + 2}.0, z)), p.z, smoothstep(${ZONES[1] - 2}.0, ${ZONES[1] + 2}.0, z)), p.w, smoothstep(${ZONES[2] - 2}.0, ${ZONES[2] + 2}.0, z)); }`;
const one = (i) => `if (uCarried > ${i}) { vec3 p = (uAboard[${i}] * vec4(w, 1.0)).xyz, m = mat3(uAboard[${i}]) * n, q = (p + m - low) / size; if (all(greaterThan(q, vec3(0.0))) && all(lessThan(q, vec3(1.0)))) {
      float z = clamp(q.z, ${(1 / (ROOM.l / ROOM.cell)).toFixed(5)}, ${(1 - 1 / (ROOM.l / ROOM.cell)).toFixed(5)}) * 0.5; vec3 c = texture(uLamps${i}, vec3(q.xy, z)).rgb;
      if (c.r + c.g + c.b > 0.01) { vec3 d = texture(uLamps${i}, vec3(q.xy, z + 0.5)).rgb * 2.0 - 1.0; sum += c * c * ${ROOM.most.toFixed(1)} * zoned(uZones[${i}], p.z) * (0.35 * (1.0 - min(length(d), 1.0)) + max(dot(m, d), 0.0) + 0.06); } } }`;
export const CARRIED_GLSL = /* glsl */ `
  uniform int uCarried; uniform mat4 uAboard[${CARRIED}]; uniform vec4 uZones[${CARRIED}]; uniform highp sampler3D uLamps0, uLamps1; ${ZONE_GLSL}
  vec3 carriedLight(vec3 w, vec3 n) { const vec3 low = vec3(${ROOM.x}.0, ${ROOM.y}.0, ${ROOM.z}.0), size = vec3(${ROOM.w}.0, ${ROOM.h}.0, ${ROOM.l}.0); vec3 sum = vec3(0.0); ${one(0)} ${one(1)} return sum; }`;

// The shadow that the sun, or the moon, throws on a carrier and on what stands on it or flies low over it (sunshade.js): how far the light gets, seen from the sun
export const shadeUniforms = () => ({ uShadeOn: { value: 0 }, uShade: { value: new Matrix4() }, uShadeStep: { value: new Vector2(1, 1) }, uShadeMap: { value: null } });
export const SHADE_GLSL = /* glsl */ `
  uniform float uShadeOn; uniform mat4 uShade; uniform vec2 uShadeStep; uniform highp sampler2DShadow uShadeMap;
  float sunShade(vec3 w, vec3 n) { // 1 in the sun, 0 in the shade
    if (uShadeOn <= 0.0) return 1.0; vec3 p = (uShade * vec4(w + n * 0.09, 1.0)).xyz; if (any(lessThan(p, vec3(0.002))) || any(greaterThan(p, vec3(0.998)))) return 1.0;
    vec2 s = uShadeStep; float k = textureLod(uShadeMap, p, 0.0) * 2.0;
    k += textureLod(uShadeMap, p + vec3(s.x * 1.1, s.y * 0.45, 0.0), 0.0) + textureLod(uShadeMap, p + vec3(-s.x * 0.45, s.y * 1.1, 0.0), 0.0) + textureLod(uShadeMap, p + vec3(-s.x * 1.1, -s.y * 0.45, 0.0), 0.0) + textureLod(uShadeMap, p + vec3(s.x * 0.45, -s.y * 1.1, 0.0), 0.0);
    return mix(1.0, k / 6.0, uShadeOn);
  }`;
