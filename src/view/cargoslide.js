// Containers that leave a listing ship. The lashings of each give way at its own angle: the top ones first, those on the low side before those further in, so that
// none has to pass through another. From then on it slides across, tips over the edge and falls. How long ago that was comes from the list of the last seconds
// (`uPast`), so it goes on falling when the ship stays as it is. The same sums twice: for the shader, and for what stands on the boxes and for their splashes
import * as THREE from 'three';
import { sh } from './tornplate.js';

// A number from 0 to 1 that belongs to one container. The graphics card gets it with the shape (`aBox.w`): worked out there it would not be the same
export const ownOf = (x, y, z) => sh(Math.round(x * 4), Math.round(y * 4), Math.round(z * 4));
const bay = (z) => 0.5 + 0.5 * Math.sin(z * 1.7 + 1), clump = (u, z) => u + 0.045 * Math.sin(u * 19 + z); // they go in clumps, with pauses between

export const PAST = 16, EDGE = 14.6; // seconds that are kept, and from the middle of the ship to where a box tips over
export const pastUniforms = () => ({ uPast: { value: new Array(PAST).fill(0) }, uPhase: { value: 0 }, uBroke: { value: new THREE.Vector4(0, -1, 0, 0) }, uTilt: { value: new THREE.Vector2() } });

// Where her back is broken nothing vanishes: the stacks of the row that is cut stay where they are until the gap opens. Then, each at its own time, a stack slides to
// the edge and leans out over it, its containers slip on each other, and from the top down they go nose first into the gap. The rows beyond are held by their lashing
// bridges. uBroke: where, seconds since then (below 0: she is whole), the lean she had, how wide the gap is on each side. uTilt: how far each half has turned
export const REACH = 6.9, FLOOR = 8.4; // how far from the break the middle of a row can be that it cuts, and how high the stacks stand
const foldRate = 0.035, foldTime = (f) => (f > 0.72 ? 99 : Math.log(1 + 3 * f) / (3 * foldRate)); // as in shipwreck.js, so that someone who comes later sees the same
export function broken(hits, q, time) {
  const b = hits.uBroke.value; if (q.br === undefined) return; const f = q.fo ?? 0; if (hits.brokeAt === undefined || time < hits.brokeAt) { hits.brokeAt = time - foldTime(f); b.z = f < 0.03 ? hits.uPast.value[0] : 0; } b.x = q.br; b.y = time - hits.brokeAt;
}

const leaning = (roll, trim) => Math.max(Math.abs(roll) * 1.5, Math.abs(trim));
// Once a frame, with the clock that the drawing has
export function remember(hits, time) {
  const p = hits.uPast.value, now = leaning(hits.uRoll.value, hits.uTrim.value); let from = hits.from;
  if (from === undefined || time < from || time - from > 4) { p.fill(now); hits.from = time; hits.uPhase.value = 0; return; } // just come into view: whatever has gone has gone long ago
  while (time - from >= 1) { p.splice(PAST - 1, 1); p.unshift(p[0]); from += 1; } hits.from = from; hits.uPhase.value = time - from; p[0] = Math.max(p[1], p[0], now);
}

export const SLIDE = /* glsl */ `
  uniform float uPast[${PAST}], uPhase; uniform vec2 uTilt;
  // How far beyond the break there is room, at a height h: the stacks across the gap come closer at the top as the halves tilt
  float room(float back, float h) { return 6.4 - back + 2.0 * uBroke.w - max(h, 0.0) * (uTilt.x - uTilt.y); }
  // As a stack that goes into the gap. nose: how far the end by the gap points down
  vec4 dropped(vec3 b, float own, float s, out float nose) {
    float back = max((uBroke.x - b.z) * s, 0.0), t = uBroke.y - 2.5 - 3.0 * (0.5 + 0.5 * sin(b.x * 1.9 + uBroke.x)), far = back + 0.8, slide = sqrt(far * 0.8); nose = 0.0;
    if (t <= 0.0) return vec4(0.0);
    float over = t - slide; if (over <= 0.0) return vec4(0.0, 0.0, s * min(1.25 * t * t, max(0.0, room(back, b.y) - 6.1 + back)), 0.0);
    float level = floor((b.y - ${FLOOR.toFixed(1)}) / 2.6), loose = max(over - 0.8 - (4.0 - level) * 0.35 - 0.1 * own, 0.0), one = min(over, 1.0), lean = 0.4 * one * one, free = smoothstep(0.0, 1.1, loose);
    float fall = loose < 1.5 ? 4.9 * loose * loose : 11.025 + 6.5 * (loose - 1.5); if (fall > 48.0) return vec4(0.0, 0.0, 0.0, -1.0);
    float up = b.y - ${FLOOR.toFixed(1)}, tilt = uTrim + (s > 0.0 ? uTilt.x : uTilt.y); nose = mix(lean, 1.3 + own * 0.3, free) * s;
    float on = mix(0.8 * cos(lean) + up * sin(lean) + level * 0.45 * one * one, uBroke.w, free);
    float sunk = up * (cos(lean) - 1.0) - 0.8 * sin(lean) - cos(tilt) * cos(uRoll) * fall, turned = abs(nose); on = max(-back, min(on, room(back, b.y + sunk) - 6.1 * cos(turned) - 1.3 * sin(turned)));
    return vec4((own - 0.5) * 1.2 * min(loose, 1.5) + cos(tilt) * sin(uRoll) * fall, sunk, s * (back + on) + sin(tilt) * fall, 0.0);
  }
  // xyz: how far it has gone, w: how far it has turned over. w below 0: it is under water and out of sight
  vec4 slid(vec3 b, float own, out float nose) { nose = 0.0;
    float side = uRoll < 0.0 ? -1.0 : 1.0, far = 1.0 - side * b.x / 13.0, hold = 0.22 + 0.2 * (0.5 + 0.5 * sin(b.z * 1.7 + 1.0)) + 0.1 * (far + 0.045 * sin(far * 19.0 + b.z)) + (own - 0.5) * 0.016 - (b.y - 9.0) * 0.012;
    if (uBroke.y >= 0.0 && abs(b.z - uBroke.x) < ${REACH.toFixed(1)} && hold >= uBroke.z) return dropped(b, own, b.z > uBroke.x ? -1.0 : 1.0, nose);
    if (uPast[0] <= hold) return vec4(0.0);
    float t = 99.0, young = 0.0, high = uPast[0];
    for (int i = 1; i < ${PAST}; i++) { float old = uPhase + float(i - 1); if (uPast[i] <= hold) { t = mix(young, old, (high - hold) / max(1e-5, high - uPast[i])); break; } young = old; high = uPast[i]; }
    float pull = max(1.2, 9.8 * sin(abs(uRoll)) - 1.5) * 0.95, way = max(0.5, ${EDGE} - side * b.x), spin = fract(sin(b.z * 1.31 + b.x * 0.7) * 91.7); t -= (4.0 - floor((b.y - ${FLOOR.toFixed(1)}) / 2.6)) * min(1.1, 3.2 / sqrt(2.0 * way * pull)); // one after another, so that each is clear of the next when it tips. All of a stack turn alike
    if (t <= 0.0) return vec4(0.0); float over = t - sqrt(2.0 * way / pull);
    if (over < 0.0) return vec4(side * 0.5 * pull * t * t, 0.0, 0.0, 0.0);
    float fall = over < 2.6 ? 4.9 * over * over : 33.0 + 5.0 * (over - 2.6); if (fall > 48.0) return vec4(0.0, 0.0, 0.0, -1.0);
    return vec4(side * (way + sqrt(2.0 * way * pull) * min(over, 2.6) * 0.8), 0.0, (spin - 0.5) * 3.0 * min(over, 2.6), min(over, 2.6) * min(over, 2.6) / (min(over, 2.6) + 0.9) * (0.3 + spin * 0.9)) + vec4(vec3(cos(uTrim) * sin(uRoll), -cos(uTrim) * cos(uRoll), sin(uTrim)) * fall, 0.0);
  }`;

export function slid(hits, x, y, z, own, out) {
  const roll = hits.uRoll.value, trim = hits.uTrim.value, p = hits.uPast.value, side = roll < 0 ? -1 : 1; out.x = out.y = out.z = out.turn = 0; out.over = -1; const B = hits.uBroke.value;
  const hold = 0.22 + 0.2 * bay(z) + 0.1 * clump(1 - (side * x) / 13, z) + (own - 0.5) * 0.016 - (y - 9) * 0.012; if (B.y >= 0 && Math.abs(z - B.x) < REACH && hold >= B.z) return dropped(B, x, y, z, own, roll, trim + (z > B.x ? hits.uTilt.value.y : hits.uTilt.value.x), hits.uTilt.value.x - hits.uTilt.value.y, out); if (p[0] <= hold) return out;
  let t = 99, young = 0, high = p[0]; for (let i = 1; i < PAST; i++) { const old = hits.uPhase.value + i - 1; if (p[i] <= hold) { t = young + ((old - young) * (high - hold)) / Math.max(1e-5, high - p[i]); break; } young = old; high = p[i]; }
  const pull = Math.max(1.2, 9.8 * Math.sin(Math.abs(roll)) - 1.5) * 0.95, way = Math.max(0.5, EDGE - side * x), sp = Math.sin(z * 1.31 + x * 0.7) * 91.7, spin = sp - Math.floor(sp); t -= (4 - Math.floor((y - FLOOR) / 2.6)) * Math.min(1.1, 3.2 / Math.sqrt(2 * way * pull)); if (t <= 0) return out;
  const over = t - Math.sqrt((2 * way) / pull), o26 = Math.min(over, 2.6); out.over = over;
  if (over < 0) { out.x = side * 0.5 * pull * t * t; return out; }
  const fall = over < 2.6 ? 4.9 * over * over : 33 + 5 * (over - 2.6); out.fall = fall; if (fall > 48) return null;
  out.x = side * (way + Math.sqrt(2 * way * pull) * o26 * 0.8) + Math.cos(trim) * Math.sin(roll) * fall; out.y = -Math.cos(trim) * Math.cos(roll) * fall; out.z = Math.sin(trim) * fall + (spin - 0.5) * 3 * o26; out.turn = (o26 * o26 / (o26 + 0.9)) * (0.3 + spin * 0.9); return out;
}

function dropped(B, x, y, z, own, roll, tilt, apart, out) {
  const s = z > B.x ? -1 : 1, back = Math.max((B.x - z) * s, 0), t = B.y - 2.5 - 3 * (0.5 + 0.5 * Math.sin(x * 1.9 + B.x)), far = back + 0.8; if (t <= 0) return out;
  const over = t - Math.sqrt(far * 0.8); const room = (h) => 6.4 - back + 2 * B.w - Math.max(h, 0) * apart; if (over <= 0) { out.z = s * Math.min(1.25 * t * t, Math.max(0, room(y) - 6.1 + back)); return out; } out.over = over;
  const level = Math.floor((y - FLOOR) / 2.6), loose = Math.max(over - 0.8 - (4 - level) * 0.35 - 0.1 * own, 0), one = Math.min(over, 1), lean = 0.4 * one * one, k = Math.min(loose / 1.1, 1), free = k * k * (3 - 2 * k);
  const fall = loose < 1.5 ? 4.9 * loose * loose : 11.025 + 6.5 * (loose - 1.5); out.fall = fall; if (fall > 48) return null;
  const up = y - FLOOR, turned = lean + (1.3 + own * 0.3 - lean) * free, far_ = 0.8 * Math.cos(lean) + up * Math.sin(lean) + level * 0.45 * one * one; out.x = (own - 0.5) * 1.2 * Math.min(loose, 1.5) + Math.cos(tilt) * Math.sin(roll) * fall;
  out.y = up * (Math.cos(lean) - 1) - 0.8 * Math.sin(lean) - Math.cos(tilt) * Math.cos(roll) * fall; const on = Math.max(-back, Math.min(far_ + (B.w - far_) * free, room(y + out.y) - 6.1 * Math.cos(turned) - 1.3 * Math.sin(turned))); out.z = s * (back + on) + Math.sin(tilt) * fall; return out;
}

// Blown away by a hit before it could slide
export function blown(u, x, y, z, own) {
  const { uHits, uKinds, uCount } = u.hits; for (let i = 0; i < uCount.value; i++) { const h = uHits.value[i]; if (uKinds.value[i] >= 0.5 && Math.hypot(x - h.x, (y - h.y) * 0.5, (z - h.z) * 0.62) / h.w < 1.15 + own * 0.75) return true; }
  return false;
}
