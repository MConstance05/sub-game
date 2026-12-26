// How the orbital ship comes down after a nuke has hit it. Plain numbers only, so the rules and the picture can share it.
// w: { x, y, z, h, tx, tz }: where the ship was and how it was turned when it was hit, and where in the sea it ends up. s: seconds since the hit
const { min, max, exp } = Math, clamp = (v, a, b) => max(a, min(b, v)), ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const FALL = { time: 24, snap: 2.8, wing: 17.5, sink: 32, last: 42 }; // seconds: until it meets the sea, until the wing breaks off, until the tip of that wing meets the sea, how long after that it lies still at the latest, until the smoke is gone. The wing stays

export function wreckAt(w, s) {
  const k = clamp((s - 0.5) / (FALL.time - 0.5), 0, 1), over = 0.25 * k * k + 0.75 * k ** 1.6, after = max(0, s - FALL.time);
  return { x: w.x + (w.tx - w.x) * over, y: w.y * (1 - 0.10 * k - 0.90 * k ** 2.25) - 210 * (1 - exp(-after / 5.5)), z: w.z + (w.tz - w.z) * over, k, tilt: ease((s - 0.4) / 13) };
}

// Where the broken wing comes down and lies: a fairly even stretch, not so deep that it is lost in the dark, of the sea floor clear of the crash, looked for round the place where the ship goes in.
// height(x, z): the sea floor there. Gives the middle of the wing on the bottom, the way it lies (turn, radians) and how it leans (rise: metres up for each metre along)
const HALF = 290, DIM = 240; // metres, half the length of the wing, and the depth from which it gets hard to see
export function wingRest(w, height) {
  const ox = -Math.cos(w.h ?? 0), oz = -Math.sin(w.h ?? 0); let best = null;
  for (let i = 0; i < 48; i++) for (const r of [900, 1050, 1200, 1400, 1650]) {
    const a = (i / 48) * Math.PI * 2, x = w.tx + Math.cos(a) * r, z = w.tz + Math.sin(a) * r; if (Math.hypot(x, z) > 2050) continue;
    if (height(x, z) > -125) continue;
    for (let j = 0; j < 8; j++) {
      const turn = (j / 8) * Math.PI, c = Math.cos(turn), s = Math.sin(turn), h = []; for (let k = -4; k <= 4; k++) h.push(height(x + c * HALF * k / 4, z + s * HALF * k / 4));
      let lie = -1e9, slope = 0; for (let p = 0; p < 4; p++) for (let q = 4; q < 9; q++) { const g = (h[q] - h[p]) / (q - p), v = h[p] + g * (4 - p); if (v > lie) { lie = v; slope = g; } } // the way a stiff bar would lie there, held up on both sides of its middle
      let gap = 0, most = 0; for (let k = 0; k < 9; k++) { const v = lie + slope * (k - 4) - h[k]; gap += v / 9; most = max(most, v); }
      const rise = slope / (HALF / 4), side = Math.abs(height(x - s * 70, z + c * 70) - height(x + s * 70, z - c * 70)), top = max(...h);
      const bad = gap + most * 0.6 + side * 0.15 + Math.abs(rise) * 30 + max(0, top + 85) * 2 + max(0, -DIM - lie) * 0.45 - 6 * (Math.cos(a) * ox + Math.sin(a) * oz); if (!best || bad < best.bad) best = { bad, x, z, y: lie + 8, turn, rise };
    }
  }
  return best ?? { x: w.tx + ox * 1000, z: w.tz + oz * 1000, y: -200, turn: 0, rise: 0 };
}

// How the wing goes in, sinks and settles, worked out from its weight, the drag of the water and the soft floor along its length. It moves in one upright plane, tip first.
// Gives the place where it goes in and lies, its motion at STEP seconds a step from FALL.wing on (at: how far along, how high, how steep, torn end up), when and how hard each part along it meets the water (hits) and the floor (lands).
const STEP = 1 / 60, PARTS = 13, TIP = -350, TORN = 250; // metres from the wing's middle
export const WING = { step: STEP, parts: PARTS, tip: TIP, torn: TORN, along: 80, down: 105, steep: 0.52 };
export function wingFall(w, height) { const from = wreckAt(w, FALL.snap);
  const r = wingRest(w, height), flip = Math.cos(r.turn) * (r.x - from.x) + Math.sin(r.turn) * (r.z - from.z) < 0 ? 1 : -1, cx = Math.cos(r.turn) * flip, cz = Math.sin(r.turn) * flip; // the torn end points along (cx, cz), and it travels the other way
  const N = 72, D0 = -1100, DD = 28, floor = new Float32Array(N); for (let i = 0; i < N; i++) { const d = D0 + i * DD, x = r.x + cx * d, z = r.z + cz * d; floor[i] = (height(x, z) * 2 + height(x - cz * 55, z + cx * 55) + height(x + cz * 55, z - cx * 55)) / 4; }
  const ground = (d) => { const k = clamp((d - D0) / DD, 0, N - 1.001), i = Math.floor(k); return floor[i] + (floor[i + 1] - floor[i]) * (k - i); };
  const a = [], m = []; let M = 0, mid = 0; for (let j = 0; j < PARTS; j++) { const k = j / (PARTS - 1); a.push(TIP + (TORN - TIP) * k); m.push(0.35 + 0.65 * k); M += m[j]; mid += m[j] * a[j]; } mid /= M; let I = 0; for (let j = 0; j < PARTS; j++) { a[j] -= mid; I += m[j] * a[j] * a[j]; }
  const n = Math.round(FALL.sink / STEP) + 1, at = new Float32Array(n * 3), hits = [], lands = []; let start = 120, run = null;
  for (let go = 0; go < 2; go++) { // the first time only tells how far it slides
    let u = start, th = WING.steep, y = -a[0] * Math.sin(th), vu = -WING.along, vy = -WING.down, om = 0, held = 0; hits.length = lands.length = 0; const wet = new Uint8Array(PARTS), down = new Uint8Array(PARTS);
    for (let i = 0; i < n; i++) {
      const c = Math.cos(th), s = Math.sin(th), t = i * STEP; let fore = 0, aft = 0; at[i * 3] = u - mid * c; at[i * 3 + 1] = y - mid * s; at[i * 3 + 2] = th;
      let fu = 0, fy = 0, tq = 0;
      for (let j = 0; j < PARTS; j++) { const pu = u + a[j] * c, py = y + a[j] * s, ju = vu - a[j] * s * om, jy = vy + a[j] * c * om, along = ju * c + jy * s, over = jy * c - ju * s, f = clamp(0.5 - py / 24, 0, 1), k = j / (PARTS - 1);
        if (!wet[j] && py < 4) { wet[j] = 1; hits[j] = { s: t, d: pu, v: Math.abs(over) }; }
        let n_ = -f * (0.021 * Math.abs(over) * over + 0.12 * over), l_ = -f * (0.0060 * Math.abs(along) * along + 0.06 * along); const cap = 260; n_ = clamp(n_, -cap, cap);
        let ax = l_ * c - n_ * s, ay = l_ * s + n_ * c - 9.8 * (1 - f * (0.76 - 0.04 * k));
        const deep = ground(pu) + 9 - py; if (deep > 0) { if (a[j] < 0) fore++; else aft++; if (!down[j]) { down[j] = 1; lands[j] = { s: t, d: pu, v: Math.abs(jy) }; } const press = max(0, 2.6 * min(deep, 34) - 3.2 * jy); ax -= clamp(ju * 1.6, -press * 0.7 - 1, press * 0.7 + 1); ay += press; }
        fu += ax * m[j]; fy += ay * m[j]; tq += (ay * c - ax * s) * a[j] * m[j]; }
      vu += fu / M * STEP; vy += fy / M * STEP; om += tq / I * STEP; u += vu * STEP; y += vy * STEP; th += om * STEP; held = fore && aft ? held + STEP : max(0, held - 2 * STEP); om *= 1 - 0.30 * ease((held - 1.5) / 2); // once the silt holds it on both sides of its middle it stays as it is
      const calm = ease((t - FALL.sink + 6) / 5); vu *= 1 - calm * 0.08; vy *= 1 - calm * 0.08; om *= 1 - calm * 0.08; }
    start -= at[n * 3 - 3]; run = { hits, lands }; }
  return { x: r.x, z: r.z, y: at[n * 3 - 2], cx, cz, at, n, ...run, ground };
}
