// The flight deck. Its picture holds how far each place is from the edge of the paint, not the paint itself, so the lines stay sharp from the bridge and from a cockpit.
import { shared } from './water.js';

const PAINT = /* glsl */ `
  varying vec2 vDeck; uniform sampler2D uDeck, uGrit;
  float inside(float d, float soft) { return smoothstep(0.5 - soft, 0.5 + soft, d); }`;
const LAY = /* glsl */ `
  { vec3 d = texture2D(uDeck, vDeck).rgb; vec2 m = vDeck * vec2(336.0, 84.0), w = fwidth(m); float px = max(w.x, w.y), soft = clamp(px / 1.2, 0.035, 0.5);
    float white = inside(d.r, soft), yellow = inside(d.g, soft), grit = texture2D(uGrit, m * 0.9).r * 0.5 + texture2D(uGrit, m * 0.23).g * 0.5, near = 1.0 - smoothstep(0.02, 0.12, px);
    vec3 col = mix(vec3(0.016, 0.0165, 0.018), vec3(0.108, 0.111, 0.115), d.b * (0.9 + 0.2 * grit));
    vec2 g = abs(fract(m / 2.44) - 0.5) * 2.44; float eye = length(g); col = mix(col, vec3(0.02), near * (1.0 - smoothstep(0.075, 0.09, eye)) * 0.8); col = mix(col, vec3(0.10), near * (1.0 - smoothstep(0.012, 0.02, min(g.x, g.y))) * step(eye, 0.075)); // where aircraft are tied down
    float worn = 0.62 + 0.38 * smoothstep(0.1, 0.6, d.b); col = mix(col, vec3(0.50, 0.50, 0.47) * worn, white); col = mix(col, vec3(0.50, 0.29, 0.03) * worn, yellow); col = mix(col, vec3(0.40, 0.045, 0.03) * worn, white * yellow);
    diffuseColor.rgb = col; }`;
// Lays the paint on a material of the ship. The light of the lamps on it comes from shiplight.js
export function paintDeck(mat, map, key) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, { uDeck: { value: map }, uGrit: shared.uNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT).replace('#include <map_fragment>', LAY);
  };
  mat.customProgramCacheKey = () => 'deck-' + key; return mat;
}
