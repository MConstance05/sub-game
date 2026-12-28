// The shader side of the sea floor (ground.js, seabed.js): how high the ground lies, and what it is made of. A file of its own, because the sea needs it before the floor is there
import { DataTexture, Vector4 } from 'three';

const none = new DataTexture(new Uint8Array([128, 200, 128, 128]), 1, 1); none.needsUpdate = true;
export const groundUniforms = () => ({
  uGround: { value: none }, uGroundAt: { value: new Vector4(1, 1, 1, 0) }, // the heights of the map; half its width, the width of a cell, the last cell, and 1 once they are there
  uPatchA: { value: new Vector4(0, 0, 1, 0) }, uPatchB: { value: new Vector4(0, 0, 1, 0) }, // the finely drawn ground round the boat: middle, width of a square, half the width of it all (0 when it is not drawn)
  uRock: { value: none }, uGrit: { value: none }, // stone, and gravel with shells: height, how open to the light, slopes
});

export const GROUND_GLSL = /* glsl */ `
  uniform highp sampler2D uGround; uniform vec4 uGroundAt;
  float groundAt(ivec2 c) { int m = int(uGroundAt.z); return texelFetch(uGround, clamp(c, ivec2(0), ivec2(m)), 0).r; }
  // As the rules of the game have it: two flat triangles to a cell
  float groundFlat(vec2 p) {
    vec2 q = clamp((p + uGroundAt.x) / uGroundAt.y, vec2(0.0), vec2(uGroundAt.z - 0.001)), i = floor(q), f = q - i; ivec2 c = ivec2(i);
    float a = groundAt(c), b = groundAt(c + ivec2(1, 0)), d = groundAt(c + ivec2(0, 1)), e = groundAt(c + ivec2(1, 1));
    return f.x + f.y < 1.0 ? a + (b - a) * f.x + (d - a) * f.y : e + (d - e) * (1.0 - f.x) + (b - e) * (1.0 - f.y);
  }`;

// For the finely drawn ground: the same heights joined by curves, which go through every one of them, and the small ups and downs between them. x: height, yz: slopes
export const RELIEF_GLSL = /* glsl */ `
  vec3 groundSmooth(vec2 p) {
    vec2 q = clamp((p + uGroundAt.x) / uGroundAt.y, vec2(0.0), vec2(uGroundAt.z - 0.001)), i = floor(q), t = q - i, t2 = t * t, t3 = t2 * t; ivec2 c = ivec2(i);
    vec4 X = vec4(-0.5 * t.x + t2.x - 0.5 * t3.x, 1.0 - 2.5 * t2.x + 1.5 * t3.x, 0.5 * t.x + 2.0 * t2.x - 1.5 * t3.x, 0.5 * (t3.x - t2.x)), Y = vec4(-0.5 * t.y + t2.y - 0.5 * t3.y, 1.0 - 2.5 * t2.y + 1.5 * t3.y, 0.5 * t.y + 2.0 * t2.y - 1.5 * t3.y, 0.5 * (t3.y - t2.y));
    vec4 dX = vec4(-0.5 + 2.0 * t.x - 1.5 * t2.x, -5.0 * t.x + 4.5 * t2.x, 0.5 + 4.0 * t.x - 4.5 * t2.x, 1.5 * t2.x - t.x), dY = vec4(-0.5 + 2.0 * t.y - 1.5 * t2.y, -5.0 * t.y + 4.5 * t2.y, 0.5 + 4.0 * t.y - 4.5 * t2.y, 1.5 * t2.y - t.y);
    vec3 s = vec3(0.0); for (int j = 0; j < 4; j++) { vec4 r = vec4(groundAt(c + ivec2(-1, j - 1)), groundAt(c + ivec2(0, j - 1)), groundAt(c + ivec2(1, j - 1)), groundAt(c + ivec2(2, j - 1))); s += vec3(dot(r, X) * Y[j], dot(r, dX) * Y[j], dot(r, X) * dY[j]); }
    return vec3(s.x, s.yz / uGroundAt.y);
  }
  float relief(vec2 p, float steep, float lod) { // lod: as smooth as the net is wide, or its triangles would show
    float a = textureLod(uNoise, p / 83.0, lod + 2.8).r - 0.5, b = textureLod(uNoise, p.yx / 27.0, lod + 4.4).r - 0.5, c = textureLod(uNoise, p / 58.0 + 0.3, lod + 3.3).g - 0.5, d = textureLod(uNoise, p.yx / 21.0, lod + 4.6).g - 0.5;
    return max(-2.4, mix(a * 1.5 + b * 0.35, a * 1.6 + c * 5.0 + d * 2.2, steep));
  }`;
