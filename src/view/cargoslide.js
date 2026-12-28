// Containers that leave a listing ship. The lashings of each give way at its own angle: the top ones first, those on the low side before those further in, so that
// none has to pass through another. From then on it slides across, tips over the edge and falls. How long ago that was comes from the list of the last seconds
// (`uPast`), so it goes on falling when the ship stays as it is. The same sums twice: for the shader, and for what stands on the boxes and for their splashes
import { sh } from './tornplate.js';

// A number from 0 to 1 that belongs to one container. The graphics card gets it with the shape (`aBox.w`): worked out there it would not be the same
export const ownOf = (x, y, z) => sh(Math.round(x * 4), Math.round(y * 4), Math.round(z * 4));
const bay = (z) => 0.5 + 0.5 * Math.sin(z * 1.7 + 1), clump = (u, z) => u + 0.045 * Math.sin(u * 19 + z); // they go in clumps, with pauses between

export const PAST = 16, EDGE = 14.6; // seconds that are kept, and from the middle of the ship to where a box tips over
export const pastUniforms = () => ({ uPast: { value: new Array(PAST).fill(0) }, uPhase: { value: 0 } });

const leaning = (roll, trim) => Math.max(Math.abs(roll) * 1.5, Math.abs(trim));
// Once a frame, with the clock that the drawing has
export function remember(hits, time) {
  const p = hits.uPast.value, now = leaning(hits.uRoll.value, hits.uTrim.value); let from = hits.from;
  if (from === undefined || time < from || time - from > 4) { p.fill(now); hits.from = time; hits.uPhase.value = 0; return; } // just come into view: whatever has gone has gone long ago
  while (time - from >= 1) { p.splice(PAST - 1, 1); p.unshift(p[0]); from += 1; } hits.from = from; hits.uPhase.value = time - from; p[0] = Math.max(p[1], p[0], now);
}

export const SLIDE = /* glsl */ `
  uniform float uPast[${PAST}], uPhase;
  // xyz: how far it has gone, w: how far it has turned over. w below 0: it is under water and out of sight
  vec4 slid(vec3 b, float own) {
    float side = uRoll < 0.0 ? -1.0 : 1.0, far = 1.0 - side * b.x / 13.0, hold = 0.22 + 0.2 * (0.5 + 0.5 * sin(b.z * 1.7 + 1.0)) + 0.1 * (far + 0.045 * sin(far * 19.0 + b.z)) + (own - 0.5) * 0.016 - (b.y - 9.0) * 0.012;
    if (uPast[0] <= hold) return vec4(0.0);
    float t = 99.0, young = 0.0, high = uPast[0];
    for (int i = 1; i < ${PAST}; i++) { float old = uPhase + float(i - 1); if (uPast[i] <= hold) { t = mix(young, old, (high - hold) / max(1e-5, high - uPast[i])); break; } young = old; high = uPast[i]; }
    float pull = max(1.2, 9.8 * sin(abs(uRoll)) - 1.5) * (0.85 + 0.4 * own), way = max(0.5, ${EDGE} - side * b.x), over = t - sqrt(2.0 * way / pull);
    if (over < 0.0) return vec4(side * 0.5 * pull * t * t, 0.0, 0.0, 0.0);
    float fall = over < 2.6 ? 4.9 * over * over : 33.0 + 5.0 * (over - 2.6); if (fall > 48.0) return vec4(0.0, 0.0, 0.0, -1.0);
    return vec4(side * (way + sqrt(2.0 * way * pull) * min(over, 2.6) * 0.6), 0.0, (fract(own * 13.0) - 0.5) * 4.0 * min(over, 2.6), min(over, 2.6) * (0.35 + own * 1.3)) + vec4(vec3(cos(uTrim) * sin(uRoll), -cos(uTrim) * cos(uRoll), sin(uTrim)) * fall, 0.0);
  }`;

export function slid(hits, x, y, z, own, out) {
  const roll = hits.uRoll.value, trim = hits.uTrim.value, p = hits.uPast.value, side = roll < 0 ? -1 : 1; out.x = out.y = out.z = out.turn = 0; out.over = -1;
  const hold = 0.22 + 0.2 * bay(z) + 0.1 * clump(1 - (side * x) / 13, z) + (own - 0.5) * 0.016 - (y - 9) * 0.012; if (p[0] <= hold) return out;
  let t = 99, young = 0, high = p[0]; for (let i = 1; i < PAST; i++) { const old = hits.uPhase.value + i - 1; if (p[i] <= hold) { t = young + ((old - young) * (high - hold)) / Math.max(1e-5, high - p[i]); break; } young = old; high = p[i]; }
  const pull = Math.max(1.2, 9.8 * Math.sin(Math.abs(roll)) - 1.5) * (0.85 + 0.4 * own), way = Math.max(0.5, EDGE - side * x), over = t - Math.sqrt((2 * way) / pull); out.over = over;
  if (over < 0) { out.x = side * 0.5 * pull * t * t; return out; }
  const fall = over < 2.6 ? 4.9 * over * over : 33 + 5 * (over - 2.6); out.fall = fall; if (fall > 48) return null;
  out.x = side * (way + Math.sqrt(2 * way * pull) * Math.min(over, 2.6) * 0.6) + Math.cos(trim) * Math.sin(roll) * fall; out.y = -Math.cos(trim) * Math.cos(roll) * fall; out.z = Math.sin(trim) * fall + (((own * 13) % 1) - 0.5) * 4 * Math.min(over, 2.6); out.turn = Math.min(over, 2.6) * (0.35 + own * 1.3); return out;
}

// Blown away by a hit or by the break before it could slide
export function blown(u, x, y, z, own) {
  const { uHits, uKinds, uCount } = u.hits; for (let i = 0; i < uCount.value; i++) { const h = uHits.value[i]; if (uKinds.value[i] >= 0.5 && Math.hypot(x - h.x, (y - h.y) * 0.5, (z - h.z) * 0.62) / h.w < 1.15 + own * 0.75) return true; }
  return u.cutAt != null && Math.abs(z - u.cutAt) < 7 + own * 12;
}
