// The shader side of mirror.js. A file of its own, because the sea needs it before anything else is there
import { Matrix4, Vector4 } from 'three';

export const MIRROR_MOST = 4;
const fours = () => Array.from({ length: MIRROR_MOST }, () => new Vector4());
export const mirrorUniforms = () => ({ uMirrors: { value: 0 }, uMirror: { value: null }, uMirrorFit: { value: new Matrix4() }, uMirrorAt: { value: fours() }, uMirrorSize: { value: fours() } }); // middle, and which way it heads (sine, cosine); half its length, half its width, height, how much of it shows
export const MIRROR_GLSL = /* glsl */ `
  uniform int uMirrors; uniform sampler2D uMirror; uniform mat4 uMirrorFit; uniform vec4 uMirrorAt[${MIRROR_MOST}], uMirrorSize[${MIRROR_MOST}];
  vec4 mirrorTap(vec3 at, float blur) { // what the picture shows at a place on the ship. Beyond its edge the last of it goes on, or the mirrored ship would end short of the edge of the screen
    vec4 q = uMirrorFit * vec4(at, 1.0); vec2 p = clamp(q.xy / max(q.w, 0.01), 0.002, 0.998); return textureLod(uMirror, p, blur) * step(0.01, q.w);
  }
  // The ships as this piece of water shows them, already multiplied by how much of the sky they hide (a). slope: of the waves, fine: of the ripples too small to be drawn one by one
  vec4 mirrored(vec3 w, vec3 v, vec2 slope, float fine) {
    vec2 way = normalize(-v.xz + 1e-5); float reach = 1e5, k = 0.0;
    for (int i = 0; i < ${MIRROR_MOST}; i++) {
      if (i >= uMirrors) break; vec4 A = uMirrorAt[i], B = uMirrorSize[i]; vec2 o = w.xz - A.xy, ahead = vec2(A.z, -A.w), p = vec2(dot(o, ahead), dot(o, vec2(A.w, A.z))), d = vec2(dot(way, ahead), dot(way, vec2(A.w, A.z)));
      float off = length(max(abs(p) - B.xy, 0.0)); if (off > B.z * 9.0 + 30.0) continue;
      vec2 e = 1.0 / (d + (step(0.0, d) * 2.0 - 1.0) * 1e-4), a = (-B.xy - p) * e, b = (B.xy - p) * e; float near = max(min(a.x, b.x), min(a.y, b.y)), last = min(max(a.x, b.x), max(a.y, b.y)), far = last <= 0.0 ? off : near < last ? max(near, 0.0) : clamp(last, off, off + 2.0 * B.x); // how far the hull is that way, or where the view passes closest to it: without a jump between the two, which would show as a hard edge
      if (far < reach) { reach = far; k = B.w * smoothstep(B.z * 9.0 + 30.0, B.z * 6.0, off); }
    }
    if (reach > 9e4) return vec4(0.0);
    // Where a flat sea would show the ship, and how far the waves throw that up, down and aside. The further the water is from the hull the more, up to a point: past that a real sea shows only streaks of it
    vec3 to = w + vec3(-v.x, max(v.y, 0.0), -v.z) * min(reach, 600.0) / max(length(v.xz), 0.2); float arm = 2.0 * min(reach + 3.0, 46.0), up = dot(slope, way) * arm, tall = fine * arm; to.xz += vec2(-way.y, way.x) * dot(slope, vec2(-way.y, way.x)) * arm * 0.5; to.y += up; // aside less than up and down
    vec4 q = uMirrorFit * vec4(to, 1.0); float dots = abs(uMirrorFit[1].y) * float(textureSize(uMirror, 0).y) / max(q.w, 1.0), blur = max(clamp(log2(1.0 + tall * 0.35), 0.0, 3.5), clamp(log2(1e-3 + tall * 0.6 * dots), 0.0, 5.5)); /* as soft as the five looks are far apart, or each shows an edge of its own, like steps */ vec3 y = vec3(0.0, tall, 0.0);
    vec4 sum = mirrorTap(to, blur) * 0.30 + (mirrorTap(to + y * 0.6, blur) + mirrorTap(to - y * 0.6, blur)) * 0.22 + (mirrorTap(to + y * 1.4, blur + 0.5) + mirrorTap(to - y * 1.4, blur + 0.5)) * 0.13; // ripples too small to be drawn one by one
    return sum * k;
  }`;
