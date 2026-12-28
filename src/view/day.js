// The day and night cycle, a match option. Everything follows from the height of the sun: the colours of the sky and the clouds, how light
// anything white is in the open air (uAir), and the light of the sun or, at night, of the full moon that stands opposite it.
// Without the option it is always the same bright afternoon, which is also the last of the KEYS.
import * as THREE from 'three';
import { shared, SUN } from './water.js';
import { DAY } from '../sim/constants.js';

const RAD = Math.PI / 180, NOON = SUN.clone(), LAT = 40 * RAD, TILT = 20 * RAD, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Colours as they are on the screen. sky: at the horizon, halfway up and overhead. glow: laid over the horizon on the side of the sun. halo: around
// the sun. lit, dark: the two sides of a cloud. sun, power: the lamp. key: its glitter on the sea. amb: light from the sky
const KEYS = [
  { e: -18, hor: [0.109, 0.165, 0.259], mid: [0.0536, 0.0914, 0.177], zen: [0.0195, 0.036, 0.087], glow: [0, 0, 0], halo: [0, 0, 0], air: [0.23, 0.29, 0.405], lit: [0.23, 0.29, 0.405], dark: [0.07, 0.098, 0.161], sun: [0.46, 0.62, 1], power: 1.15, key: [0.62, 0.74, 0.95], amb: 1.0, stars: 1, disc: [0, 0, 0] },
  { e: -10, hor: [0.138, 0.18, 0.3], mid: [0.072, 0.11, 0.228], zen: [0.0275, 0.045, 0.119], glow: [0.20, 0.07, 0.03], halo: [0, 0, 0], air: [0.263, 0.3, 0.438], lit: [0.297, 0.264, 0.374], dark: [0.102, 0.12, 0.204], sun: [0.46, 0.62, 1], power: 0.45, key: [0.36, 0.42, 0.56], amb: 0.95, stars: 0.65, disc: [0, 0, 0] },
  { e: -6, hor: [0.23, 0.24, 0.36], mid: [0.14, 0.17, 0.32], zen: [0.042, 0.072, 0.175], glow: [0.48, 0.18, 0.02], halo: [0.10, 0.04, 0.03], air: [0.335, 0.335, 0.464], lit: [0.60, 0.33, 0.36], dark: [0.17, 0.165, 0.265], sun: [1, 0.36, 0.2], power: 0, key: [0, 0, 0], amb: 0.85, stars: 0.18, disc: [0, 0, 0] },
  { e: -2, hor: [0.44, 0.38, 0.46], mid: [0.29, 0.30, 0.46], zen: [0.08, 0.135, 0.28], glow: [0.56, 0.21, -0.10], halo: [0.55, 0.24, 0.10], air: [0.53, 0.45, 0.51], lit: [0.98, 0.50, 0.36], dark: [0.31, 0.265, 0.36], sun: [1, 0.34, 0.12], power: 0.15, key: [0.5, 0.2, 0.08], amb: 0.66, stars: 0, disc: [1.4, 0.55, 0.16] },
  { e: 2, hor: [0.62, 0.52, 0.52], mid: [0.42, 0.43, 0.56], zen: [0.13, 0.215, 0.40], glow: [0.40, 0.14, -0.20], halo: [1, 0.52, 0.20], air: [0.78, 0.62, 0.57], lit: [1, 0.65, 0.42], dark: [0.45, 0.38, 0.45], sun: [1, 0.42, 0.15], power: 1.5, key: [1.7, 0.78, 0.30], amb: 0.70, stars: 0, disc: [1.6, 0.80, 0.28] },
  { e: 8, hor: [0.72, 0.68, 0.64], mid: [0.46, 0.55, 0.68], zen: [0.155, 0.285, 0.49], glow: [0.24, 0.09, -0.12], halo: [1, 0.70, 0.38], air: [0.93, 0.81, 0.71], lit: [1, 0.84, 0.66], dark: [0.55, 0.54, 0.60], sun: [1, 0.62, 0.32], power: 2.5, key: [1.5, 1.0, 0.55], amb: 0.84, stars: 0, disc: [1.6, 1.2, 0.7] },
  { e: 18, hor: [0.76, 0.79, 0.80], mid: [0.455, 0.60, 0.755], zen: [0.167, 0.32, 0.54], glow: [0.06, 0.02, -0.02], halo: [1, 0.80, 0.54], air: [1, 0.95, 0.89], lit: [1, 0.95, 0.88], dark: [0.60, 0.64, 0.70], sun: [1, 0.80, 0.56], power: 3.0, key: [1.15, 1.0, 0.75], amb: 0.95, stars: 0, disc: [1.5, 1.38, 1.15] },
  { e: 34, hor: [0.75, 0.82, 0.87], mid: [0.44, 0.61, 0.78], zen: [0.17, 0.33, 0.55], glow: [0, 0, 0], halo: [1, 0.86, 0.62], air: [1, 1, 1], lit: [1, 0.99, 0.97], dark: [0.60, 0.66, 0.73], sun: [1, 0.871, 0.687], power: 3.1, key: [1, 1, 1], amb: 1, stars: 0, disc: [1.5, 1.425, 1.275] },
];
const TOP = KEYS.at(-1), now = {};
function look(e) {
  let i = KEYS.findIndex((k) => k.e >= e); if (i < 0) i = KEYS.length - 1; const b = KEYS[i], a = KEYS[Math.max(0, i - 1)], t = a === b ? 0 : clamp((e - a.e) / (b.e - a.e), 0, 1);
  for (const k in TOP) now[k] = Array.isArray(TOP[k]) ? TOP[k].map((_, j) => a[k][j] + (b[k][j] - a[k][j]) * t) : a[k] + (b[k] - a[k]) * t;
  return now;
}

// Up in the east, over the north at noon, down in the west; `a` is how far round it is. More than half of its way is above the horizon
const height = (a) => Math.cos(TILT) * Math.cos(LAT) * Math.sin(a) + Math.sin(TILT) * Math.sin(LAT);
const place = (a, out) => out.set(Math.cos(TILT) * Math.cos(a), height(a), -Math.cos(TILT) * Math.sin(LAT) * Math.sin(a) + Math.sin(TILT) * Math.cos(LAT));
// It takes its time near the horizon, where it is worth looking at, and hurries through noon and midnight
const STEPS = 720, turn = (() => {
  const t = [0]; for (let i = 0; i < STEPS; i++) { const e = Math.asin(height(((i + 0.5) / STEPS) * Math.PI * 2)) / RAD; t.push(t[i] + 1 + 2.4 * Math.exp(-(((e - 1) / 9) ** 2))); }
  const all = t[STEPS]; return t.map((v) => v / all);
})();
const setting = turn[Math.round((Math.PI + Math.asin(Math.tan(TILT) * Math.tan(LAT))) / (Math.PI * 2) * STEPS)]; // the part of the cycle at which it sets
function angle(seconds) {
  let p = setting + (seconds - DAY.sunset) / DAY.cycle; p -= Math.floor(p); let i = 0, j = STEPS; while (j - i > 1) { const m = (i + j) >> 1; if (turn[m] <= p) i = m; else j = m; }
  return ((i + (p - turn[i]) / (turn[j] - turn[i])) / STEPS) * Math.PI * 2;
}
export const sunHeight = (seconds) => Math.asin(height(angle(seconds))) / RAD; // degrees

const at = new THREE.Vector3(), set3 = (u, c) => shared[u].value.set(c[0], c[1], c[2]);
// Sets the sky and the light for this many seconds into the round, or for the usual afternoon when that is null
export function daytime(seconds) {
  const fixed = seconds === null; if (fixed) at.copy(NOON); else place(angle(seconds), at).normalize();
  const e = fixed ? 90 : Math.asin(at.y) / RAD, k = look(e), moon = e < -6;
  shared.uSunAt.value.copy(at); shared.uMoonAt.value.set(-at.x, -at.y, -at.z); shared.uStars.value = k.stars;
  SUN.copy(at); if (moon) SUN.negate(); SUN.y = Math.max(SUN.y, 0.07); SUN.normalize(); // whichever gives the light
  set3('uHor', k.hor); set3('uMid', k.mid); set3('uZen', k.zen); set3('uGlow', k.glow); set3('uHalo', k.halo); set3('uLit', k.lit); set3('uDark', k.dark); set3('uKey', k.key);
  const low = clamp(1 - e / 14, 0, 1), dawn = !fixed && at.x > 0 ? clamp(1 - Math.abs(e) / 16, 0, 1) : 0; // the morning is clearer and more golden, with less red than the evening
  if (dawn > 0) { const g = shared.uGlow.value, h = shared.uHor.value, m = shared.uMid.value; g.set(g.x * (1 - 0.18 * dawn), g.y * (1 + 0.22 * dawn), g.z); h.x -= 0.05 * dawn; h.y += 0.015 * dawn; h.z += 0.05 * dawn; m.x -= 0.05 * dawn; m.y += 0.01 * dawn; m.z += 0.02 * dawn; }
  shared.uDisc.value.set(...k.disc, 0.9994); shared.uLow.value = fixed || e < -3 ? 0 : low;
  k.fixed = fixed; k.sunny = moon ? 0.22 * clamp((-6 - e) / 8, 0, 1) : clamp((e + 3) / 15, 0, 1) ** 0.7; k.level = k.air[0] * 0.3 + k.air[1] * 0.6 + k.air[2] * 0.1; return k;
}
