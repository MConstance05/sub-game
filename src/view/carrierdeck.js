// The flight deck. Its picture holds how far each place is from the edge of the paint, not the paint itself, so the lines stay sharp from the bridge and from a cockpit.
// What repeats is worked out here: the joints between the plates, the cups where aircraft are tied down, and the steel tracks of the catapults with their bolts
import { shared } from './water.js';
import { CATS } from '../sim/carrierplan.js';

// Each catapult's track in the metres of the picture: where it starts, which way it runs, and how long it is
const TRACKS = CATS.map(({ from: [x, z], to: [X, Z] }) => { const l = Math.hypot(X - x, Z - z), u = (z - Z) / l, v = (X - x) / l; return [168 - z + u * 2.9, 42 + x + v * 2.9, u, v, l - 0.2]; });
const PAINT = /* glsl */ `
  varying vec2 vDeck; uniform sampler2D uDeck, uGrit; float deckRough = 0.9, deckHigh = 0.0;
  float inside(float d, float soft) { return smoothstep(0.5 - soft, 0.5 + soft, d); }
  float line(float at, float every, float half_, float px) { float d = abs(fract(at / every) - 0.5) * every, e = every * 0.5 - d; return (1.0 - smoothstep(half_, half_ + px, e)) * min(1.0, half_ * 2.0 / px); } // thin lines fade away before they would flicker
  // Along (x) and across (y) the nearest track; z: inside it, soft at the ends
  vec3 track(vec2 m, float px) { vec3 best = vec3(0.0, 99.0, 0.0); ${TRACKS.map(([x, y, u, v, l]) => `{ vec2 o = m - vec2(${x.toFixed(3)}, ${y.toFixed(3)}), t = vec2(${u.toFixed(5)}, ${v.toFixed(5)}); float a = dot(o, t), b = o.y * t.x - o.x * t.y; if (abs(b) < 1.6 && a > -0.3 && a < ${(l + 0.3).toFixed(2)}) best = vec3(a, b, smoothstep(0.0, px, min(a, ${l.toFixed(2)} - a)) * (1.0 - smoothstep(1.24, 1.24 + px, abs(b)))); }`).join(' ')} return best; }`;
const LAY = /* glsl */ `
  { vec3 d = texture2D(uDeck, vDeck).rgb; vec2 m = vDeck * vec2(336.0, 84.0), w = fwidth(m); float px = max(w.x, w.y), soft = clamp(px / 1.2, 0.035, 0.5);
    float white = inside(d.r, soft), yellow = inside(d.g, soft), fine = texture2D(uGrit, m * 0.9).r, grit = fine * 0.5 + texture2D(uGrit, m * 0.23).g * 0.5, wide = texture2D(uGrit, m / 47.0).r, near = 1.0 - smoothstep(0.02, 0.12, px);
    float worn = clamp(d.b * (0.88 + 0.24 * grit), 0.0, 1.0); vec3 col = mix(vec3(0.009, 0.009, 0.010), vec3(0.158, 0.156, 0.152), worn);
    col *= mix(vec3(1.05, 1.0, 0.94), vec3(0.96, 1.0, 1.05), smoothstep(0.32, 0.68, wide)); // here rusty and dusty, there cold and new
    deckRough = 0.74 + 0.2 * smoothstep(0.12, 0.45, d.b) + 0.06 * fine; deckHigh = fine * 0.010; // rubber and oil shine a little
    float joint = max(line(m.x, 6.1, 0.018, px), line(m.y + 1.3, 3.05, 0.018, px)); col *= 1.0 - 0.45 * joint;
    // Where aircraft are tied down: a cup in the deck with bars across it
    vec2 c = floor(m / 1.83), g = (fract(m / 1.83) - 0.5) * 1.83; float eye = length(g), rim = smoothstep(0.02, 0.0, abs(eye - 0.092)), pit = 1.0 - smoothstep(0.075, 0.085, eye), bar = (1.0 - smoothstep(0.012, 0.02, min(abs(g.x + g.y), abs(g.x - g.y)) * 0.707)) * pit, cup = 1.0 - smoothstep(0.06, 0.24, px);
    col = mix(col, vec3(0.012), max(pit, (1.0 - smoothstep(0.08, 0.15, eye)) * 0.3) * cup * 0.8); col = mix(col, vec3(0.085, 0.077, 0.066), max(rim * 0.6, bar) * near);
    float hold = 0.5 + 0.5 * smoothstep(0.12, 0.5, worn) - 0.25 * smoothstep(0.55, 0.9, grit) * near;
    col = mix(col, vec3(0.50, 0.50, 0.47) * hold, white); col = mix(col, vec3(0.50, 0.29, 0.03) * hold, yellow); col = mix(col, vec3(0.40, 0.045, 0.03) * hold, white * yellow); deckRough = mix(deckRough, 0.7, max(white, yellow));
    // The tracks of the catapults: worn plates to both sides of the slot, and along their edges pale steel with rows of bolts
    vec3 t = track(m, px); if (t.z > 0.0) {
      float b = abs(t.y), pale = smoothstep(0.60 - px, 0.60 + px, b), scratch = texture2D(uGrit, vec2(t.x * 0.05, t.y * 1.7)).r; vec3 plate = mix(mix(vec3(0.040, 0.037, 0.034), vec3(0.085, 0.076, 0.066), scratch), mix(vec3(0.17, 0.182, 0.192), vec3(0.33, 0.345, 0.35), scratch), pale);
      plate *= 1.0 - 0.6 * line(t.x, 3.6, 0.015, px); vec2 r = vec2((fract(t.x / 0.32) - 0.5) * 0.32, abs(b - 0.92) - 0.20); float bolt = length(r); plate = mix(plate, vec3(0.03), pale * (1.0 - smoothstep(0.03, 0.045, bolt)) * (1.0 - smoothstep(0.02, 0.1, px)) * 0.85);
      plate *= 1.0 - 0.7 * (1.0 - smoothstep(0.012, 0.012 + px, abs(b - 0.60))); plate = mix(plate, vec3(0.002), (1.0 - smoothstep(0.055, 0.055 + px, b)) * min(1.0, 0.16 / px));
      col = mix(col, plate, t.z); deckRough = mix(deckRough, 0.42 + 0.2 * scratch, t.z); deckHigh *= 1.0 - t.z; }
    diffuseColor.rgb = col; }`;
const GRAIN = /* glsl */ `#include <normal_fragment_maps>
  { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), p = cross(b, normal), q = cross(normal, a); float det = dot(a, p); vec3 s = sign(det) * (dFdx(deckHigh) * p + dFdy(deckHigh) * q); float far = 1.0 - smoothstep(18.0, 70.0, length(vViewPosition)); normal = normalize(abs(det) * normal - s * far); } // the coating is as rough as sand`;
// Lays the paint on a material of the ship. The light of the lamps on it comes from shiplight.js
export function paintDeck(mat, map, key) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, { uDeck: { value: map }, uGrit: shared.uNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT).replace('#include <map_fragment>', LAY).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = deckRough;').replace('#include <normal_fragment_maps>', GRAIN);
  };
  mat.customProgramCacheKey = () => 'deck-' + key; return mat;
}
