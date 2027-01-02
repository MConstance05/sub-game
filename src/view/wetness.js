// How wet a submarine is, place by place. A small picture for each boat, wrapped round the hull and along the two sides of the sail: how damp the
// paint is, how much water still runs over it, and how hard that comes down. Whatever is under the sea is soaked; out of it the water runs off in
// half a minute and the paint then dries in patches, over a couple of minutes. It goes by the true height of the sea at each place, so a wave
// that washes over part of the deck wets that part.
import * as THREE from 'three';
import { radiusAt } from './hull.js';
import { waveHeight } from './water.js';
import { W, H, ROUND, UP, SAIL, GRID } from './wetshader.js';
export { SAIL };

const STATIONS = 17;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const X = new Float32Array(W * H), Y = new Float32Array(W * H), Z = new Float32Array(W * H), FLAT = new Float32Array(W * H);
export function layOut(decked = (z) => (z > -6 && z < 33 ? 5.95 : 0)) { for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
  const i = r * W + c; if (r < ROUND) { const z = ((c + 0.5) / W) * GRID.long - GRID.long / 2, a = ((r / (ROUND - 1)) * 2 - 1) * Math.PI, q = Math.max(radiusAt(clamp(z, 1.2 - GRID.long / 2, GRID.long / 2 - 1.2)), 0.3), deck = decked(z); X[i] = Math.sin(a) * q; Y[i] = Math.cos(a) * q; if (deck && Y[i] > 4.6) Y[i] = deck; Z[i] = z; FLAT[i] = clamp(Math.cos(a) * 1.6 - 0.6, 0, 1); }
  else { const side = c < W / 2 ? -1 : 1, z = SAIL.fore + ((c % (W / 2)) / (W / 2 - 1)) * (SAIL.aft - SAIL.fore); Z[i] = z; X[i] = side * SAIL.half(z); Y[i] = SAIL.foot + ((r - ROUND) / (UP - 1)) * (SAIL.top - SAIL.foot); }
} }
layOut();

export function createWetness() {
  const data = new Uint8Array(W * H * 4), map = new THREE.DataTexture(data, W, H); map.magFilter = map.minFilter = THREE.LinearFilter; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const damp = new Float32Array(W * H), run = new Float32Array(W * H), hard = new Float32Array(W * H), was = new Float32Array(W * H).fill(NaN), sea = new Float32Array(STATIONS * 2), rush = new Float32Array(W), pour = new Float32Array(W); let soaked = false, started = false;
  const show = () => { for (let i = 0, k = 0; i < W * H; i++, k += 4) { data[k] = damp[i] * 255; data[k + 1] = run[i] * 255; data[k + 2] = hard[i] * 255; } map.needsUpdate = true; };
  return {
    map, rush, pour, // rush: how much water comes down at each place along the hull, 0 to 1; pour: the same, for as long as it goes on dripping from there
    soak() { if (soaked) return; soaked = started = true; damp.fill(1); run.fill(1); hard.fill(0); was.fill(-9); rush.fill(0); pour.fill(0); show(); },
    // m: where the hull is. over(z): how much higher than the sea round it the water stands over the hull there, and splash how far up spray reaches
    update(m, time, dt, over, splash) {
      const e = m.elements; soaked = false;
      for (let s = 0; s < STATIONS; s++) for (let n = 0; n < 2; n++) { const z = (s / (STATIONS - 1)) * GRID.long - GRID.long / 2, x = n ? 4.5 : -4.5; sea[s * 2 + n] = waveHeight(e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14], time); }
      rush.fill(0); const off = Math.min(1, dt), lose = Math.exp(-dt / 1.5);
      for (let i = 0; i < W * H; i++) {
        const z = Z[i], q = clamp(z / GRID.long + 0.5, 0, 0.9999) * (STATIONS - 1), a = q | 0, f = q - a, k = clamp(X[i] / 9 + 0.5, 0, 1), s0 = sea[a * 2] + (sea[a * 2 + 2] - sea[a * 2]) * f, s1 = sea[a * 2 + 1] + (sea[a * 2 + 3] - sea[a * 2 + 1]) * f;
        const high = e[1] * X[i] + e[5] * Y[i] + e[9] * z + e[13] - (s0 + (s1 - s0) * k) - over(z), before = was[i]; was[i] = high;
        if (high < 0) { if (started || high < -1.5) { damp[i] = 1; run[i] = 1; } if (high < -0.3) hard[i] = 0; else hard[i] *= lose; continue; }
        if (before < 0 && dt > 0) hard[i] = Math.max(hard[i], clamp(((high - before) / dt - 0.5) / 6.5, 0, 1)); // it has just come out, this fast
        const wall = 1 - FLAT[i]; run[i] *= Math.exp(-dt / (6 + 5 * wall)); hard[i] *= lose; if (run[i] < 0.12) damp[i] = Math.max(0, damp[i] - off / (95 + 45 * wall));
        if (high < splash) { const w = 1 - high / splash; damp[i] = Math.max(damp[i], Math.min(1, 1.5 * w)); run[i] = Math.max(run[i], 0.5 * w); }
        if (i < W * ROUND) { const c = i % W; rush[c] = Math.max(rush[c], hard[i]); }
      }
      for (let c = 0; c < W; c++) pour[c] = Math.max(pour[c] * Math.exp(-dt / 3), rush[c]);
      started = true; show();
    },
    pourAt(z) { return pour[clamp(Math.floor((z / GRID.long + 0.5) * W), 0, W - 1)]; },
    rushAt(z) { return rush[clamp(Math.floor((z / GRID.long + 0.5) * W), 0, W - 1)]; },
    dispose() { map.dispose(); },
  };
}
