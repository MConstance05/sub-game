// How the waves of nuclear blasts get round islands. The rules and the picture both use this, so a boat is rocked by the wave you see.
// Over open water a wave has come as far as the straight line from the blast. Behind an island it had to go round, and over a shallow
// bottom it is slower, so it bends towards the shore. For every blast that is worked out once: how many metres longer the way to each
// place is, how much of the wave is left there and which way it runs. Nothing changes where the sea is open.
// Steep shores throw back a weaker wave, once: see echoField.
import { WORLD, clamp } from './constants.js';

export const CELLS = 192; // places across the map, along each side
const SHOAL = 55, SHORE = -2, SLOW = 1.15; // it feels the bottom where the sea is less deep than this; above SHORE is land; how many times slower again it is at the very edge
const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// How slow a wave is at each place, 0 on land. The same for every blast on a map
const grounds = new WeakMap();
function groundOf(terrain) {
  const key = terrain.data ?? terrain, half = WORLD.half; let g = grounds.get(key); if (g?.half === half) return g;
  const n = CELLS, h = (half * 2) / (n - 1), slow = new Float32Array(n * n); let open = true;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const y = terrain.heightAt(i * h - half, j * h - half); slow[j * n + i] = y > SHORE ? 0 : 1 + SLOW * (1 - ease(0, SHOAL, -y)); if (y > -SHOAL) open = false; }
  grounds.set(key, (g = { half, h, slow, open })); return g;
}

// Places waiting to be reached, the nearest first
function queue() {
  const keys = [], heap = [];
  return {
    get left() { return heap.length; },
    push(i, k) { let c = heap.length; heap.push(i); keys.push(k); while (c) { const p = (c - 1) >> 1; if (keys[p] <= k) break; keys[c] = keys[p]; heap[c] = heap[p]; c = p; } keys[c] = k; heap[c] = i; },
    pop() { const top = heap[0], i = heap.pop(), k = keys.pop(), len = heap.length; if (len) { let c = 0; for (;;) { let d = c * 2 + 1; if (d >= len) break; if (d + 1 < len && keys[d + 1] < keys[d]) d++; if (keys[d] >= k) break; keys[c] = keys[d]; heap[c] = heap[d]; c = d; } keys[c] = k; heap[c] = i; } return top; },
  };
}
const n = CELLS, N = n * n, AROUND = [1, -1, n, -n], ROUND = [...AROUND, n + 1, n - 1, 1 - n, -n - 1];
const ok = (i, d) => { const c = i % n, j = i + d; return j >= 0 && j < N && Math.abs((j % n) - c) <= 1; };
// Spread out a little: a shadow at sea has no sharp edge
const soft = (a, known) => { const b = new Float32Array(N); for (let i = 0; i < N; i++) { if (!known[i]) continue; let s = a[i] * 2, m = 2; for (const d of AROUND) if (ok(i, d) && known[i + d]) { s += a[i + d]; m++; } b[i] = s / m; } return b; };
// One place further onto the land, with a little less of the wave each time
const onto = (edge, more, left, wx, wz) => { const next = edge.slice(); for (let i = 0; i < N; i++) { if (edge[i]) continue; let m = 0, e = 0, a = 0, x = 0, z = 0; for (const d of ROUND) if (ok(i, d) && edge[i + d]) { const j = i + d; m++; e += more[j]; a += left[j]; x += wx[j]; z += wz[j]; } if (m) { next[i] = 1; more[i] = e / m; left[i] = (a / m) * 0.72; wx[i] = x / m; wz[i] = z / m; } } return next; };
const packed = (edge, more, left, wx, wz) => { const out = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const l = Math.hypot(wx[i], wz[i]) || 1; out[i * 4] = edge[i] ? more[i] : 0; out[i * 4 + 1] = edge[i] ? left[i] : 0; out[i * 4 + 2] = wx[i] / l; out[i * 4 + 3] = wz[i] / l; } return out; };

// The way from x, z to everywhere else. `data` holds four numbers for each place: metres longer than the straight line, how much of the wave is
// left (1 over open water), and the way it runs along x and z. It takes about 10 ms, so call step(places) until `done`: it works
// outwards from the blast, a good deal faster than the wave. Null where there is nothing in the way
export function waveField(terrain, x0, z0) {
  const { half, h, slow, open } = groundOf(terrain); if (open) return null;
  const more = new Float32Array(N).fill(Infinity), known = new Uint8Array(N), wait = queue();
  const px = (i) => (i % n) * h - half - x0, pz = (i) => Math.floor(i / n) * h - half - z0, far = (i) => Math.hypot(px(i), pz(i));
  // The front moves on from the neighbours it has already passed. Only the difference from a perfect ring is solved for, so open water stays exact
  const nearer = (i, d, way) => { let best = Infinity; for (let s = -1; s < 2; s += 2) if (ok(i, s * d) && known[i + s * d]) best = Math.min(best, more[i + s * d] + s * way * h); return best; };
  const reach = (i) => {
    if (known[i] || !slow[i]) return; const r = far(i) || 1, A = nearer(i, 1, px(i) / r), B = nearer(i, n, pz(i) / r), S = slow[i] * h, e = Math.max(0, Math.abs(A - B) < S ? (A + B + Math.sqrt(2 * S * S - (A - B) ** 2)) / 2 : Math.min(A, B) + S);
    if (e < more[i] - 1e-3) { more[i] = e; wait.push(i, r + e); }
  };
  const ci = Math.round((x0 + half) / h), cj = Math.round((z0 + half) / h);
  for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) { const k = j * n + i; if (i >= 0 && j >= 0 && i < n && j < n && slow[k] && far(k) < h * 1.6) { more[k] = 0; wait.push(k, far(k)); } }
  const field = { data: null, half, h, done: false, step(places = Infinity) {
    for (; places > 0 && wait.left; places--) { const i = wait.pop(); if (known[i]) { places++; continue; } known[i] = 1; for (const d of AROUND) if (ok(i, d)) reach(i + d); }
    if (!wait.left) while (rest.length && places > 0) { rest.shift()(); if (!rest.length) field.done = true; if (places < Infinity) break; }
    return field.done;
  } };
  // Then what follows from it, one piece at a time so that no frame has to wait for all of it
  let left = new Float32Array(N), wx = new Float32Array(N), wz = new Float32Array(N), edge;
  const slope = (i, r, d, way) => { let best = 0, low = r + more[i]; for (let s = -1; s < 2; s += 2) if (ok(i, s * d) && known[i + s * d]) { const t = far(i + s * d) + more[i + s * d]; if (t < low) { low = t; best = way + (s * (more[i + s * d] - more[i])) / h; } } return best; };
  const turns = (from, to) => {
    for (let i = from; i < to; i++) {
      if (!known[i]) continue; const r = far(i) || 1, rx = px(i) / r, rz = pz(i) / r;
      // Which way it came: from the side it reached first
      let gx = slope(i, r, 1, rx), gz = slope(i, r, n, rz); const l = Math.hypot(gx, gz); if (l < 0.1 || r < h * 2) { gx = rx; gz = rz; } else { gx /= l; gz /= l; }
      wx[i] = gx; wz[i] = gz; left[i] = 0.16 + 0.84 * ease(0.1, 0.97, gx * rx + gz * rz); // the further it had to turn, the less of it gets there
    }
  };
  const rear = () => { for (let i = 0; i < N; i++) if (known[i]) left[i] *= 1 + 0.22 * ((slow[i] - 1) / SLOW); edge = known.slice(); }; // over the shallows
  // It runs up the beach, and is gone a few places further on
  const beach = () => { edge = onto(edge, more, left, wx, wz); }, pack = () => { field.data = packed(edge, more, left, wx, wz); };
  const blur = () => { left = soft(left, known); }, part = Math.ceil(N / 4), rest = [...[0, 1, 2, 3].map((k) => () => turns(k * part, Math.min(N, (k + 1) * part))), blur, blur, blur, ...[0, 1].flatMap(() => [() => { wx = soft(wx, known); }, () => { wz = soft(wz, known); }]), rear, beach, beach, beach, beach, pack];
  return field;
}

// How much of a wave a shore throws back: about half from a cliff, next to nothing from a beach, where it breaks and runs up the sand.
// Gives [that, the way out to sea along x and z, metres to the edge of the water] for a place near the shore
export const ECHOES = 8, ECHO = { least: 0.04, most: 0.5, beach: 0.35, cliff: 1 }; // how many of them at once. beach, cliff: how steep the ground is, metres up for each metre along
export function shoreAt(terrain, x, z) {
  const d = 25, y = terrain.heightAt(x, z), gx = (terrain.heightAt(x + d, z) - terrain.heightAt(x - d, z)) / (2 * d), gz = (terrain.heightAt(x, z + d) - terrain.heightAt(x, z - d)) / (2 * d), steep = Math.hypot(gx, gz) || 1e-3;
  return [ECHO.least + (ECHO.most - ECHO.least) * ease(ECHO.beach, ECHO.cliff, steep), -gx / steep, -gz / steep, clamp(-y / steep, 0, 60)];
}
const coasts = new WeakMap();
function coastOf(terrain) {
  const { half, h, slow } = groundOf(terrain), key = slow; let all = coasts.get(key); if (all) return all; all = [];
  for (let i = 0; i < N; i++) if (slow[i] && AROUND.some((d) => ok(i, d) && !slow[i + d])) all.push([i, ...shoreAt(terrain, (i % n) * h - half, Math.floor(i / n) * h - half)]);
  coasts.set(key, all); return all;
}
// What all blasts on a map share, worked out before the first one, which would otherwise wait for it
export function readyCoast(terrain) { if (!groundOf(terrain).open) coastOf(terrain); }
// The wave that the shores throw back, once the field of the wave itself is done. It is the same kind of thing: how much longer the way over the shore
// is than the straight line from the blast, and so on, so all that can be done with a wave can be done with this. Null where nothing much comes back
export function echoField(terrain, from, x0, z0) {
  const { half, h, slow } = groundOf(terrain), { data } = from, far = (i) => Math.hypot((i % n) * h - half - x0, Math.floor(i / n) * h - half - z0);
  const way = new Float32Array(N).fill(Infinity), known = new Uint8Array(N), wait = queue(), born = new Float32Array(N), force = new Float32Array(N), ox = new Float32Array(N), oz = new Float32Array(N), carried = [born, force, ox, oz], starts = [];
  for (const [i, k, nx, nz, off] of coastOf(terrain)) {
    const dx = data[i * 4 + 2], dz = data[i * 4 + 3], into = -(dx * nx + dz * nz), much = Math.min(ECHO.most, k * data[i * 4 + 1]) * ease(0, 0.45, into); if (much < 0.05) continue;
    way[i] = born[i] = far(i) + data[i * 4] + 2 * off * into; force[i] = much; ox[i] = dx + 2 * into * nx; oz[i] = dz + 2 * into * nz; wait.push(i, way[i]); // it leaves as light leaves a mirror
    starts.push([born[i], (i % n) * h - half, Math.floor(i / n) * h - half, much, ox[i], oz[i]]);
  }
  if (!starts.length) return null;
  const near = (i, d) => { let best = -1; for (let s = -1; s < 2; s += 2) if (ok(i, s * d) && known[i + s * d] && (best < 0 || way[i + s * d] < way[best])) best = i + s * d; return best; };
  const reach = (i) => {
    if (known[i] || !slow[i]) return; const a = near(i, 1), b = near(i, n), A = a < 0 ? Infinity : way[a], B = b < 0 ? Infinity : way[b], S = slow[i] * h, e = Math.abs(A - B) < S ? (A + B + Math.sqrt(2 * S * S - (A - B) ** 2)) / 2 : Math.min(A, B) + S;
    if (e >= way[i] - 1e-3) return; way[i] = e; const p = a < 0 ? 0 : Math.max(0, e - A), q = b < 0 ? 0 : Math.max(0, e - B), m = p + q || 1; for (const v of carried) v[i] = ((p && v[a] * p) + (q && v[b] * q)) / m; wait.push(i, e); // where it comes from, it brings along
  };
  const more = new Float32Array(N); let left = new Float32Array(N), wx = new Float32Array(N), wz = new Float32Array(N), edge = known;
  const field = { data: null, half, h, done: false, starts: starts.sort((a, b) => a[0] - b[0]), step(places = Infinity) {
    for (; places > 0 && wait.left; places--) { const i = wait.pop(); if (known[i]) { places++; continue; } known[i] = 1; for (const d of AROUND) if (ok(i, d)) reach(i + d); }
    if (!wait.left) while (rest.length && places > 0) { rest.shift()(); if (!rest.length) field.done = true; if (places < Infinity) break; }
    return field.done;
  } };
  const slope = (i, d) => { const j = near(i, d); return j >= 0 && way[j] < way[i] ? ((i - j) / d) * (way[i] - way[j]) / h : 0; };
  const turns = (a, b) => {
    for (let i = a; i < b; i++) {
      if (!known[i]) continue; more[i] = way[i] - far(i); const l0 = Math.hypot(ox[i], oz[i]) || 1, X = ox[i] / l0, Z = oz[i] / l0;
      let gx = slope(i, 1), gz = slope(i, n); const l = Math.hypot(gx, gz); if (l < 0.1) { gx = X; gz = Z; } else { gx /= l; gz /= l; }
      wx[i] = gx; wz[i] = gz; left[i] = force[i] * Math.sqrt(900 / (900 + Math.max(0, way[i] - born[i]))) * (0.05 + 0.95 * ease(0, 0.9, gx * X + gz * Z)); // an island is round, so it spreads out on its way
    }
  };
  const blur = () => { left = soft(left, known); }, beach = () => { edge = onto(edge, more, left, wx, wz); }, part = Math.ceil(N / 4), rest = [...[0, 1, 2, 3].map((k) => () => turns(k * part, Math.min(N, (k + 1) * part))), blur, blur, () => { wx = soft(wx, known); }, () => { wz = soft(wz, known); }, beach, beach, beach, beach, () => { field.data = packed(edge, more, left, wx, wz); }];
  return field;
}
// Works a little more on what the shores throw back of a wave, w.echo, once its own field is done. running: how many waves have one already
export function echoStep(terrain, w, running, places) {
  if (w.echo) { if (!w.echo.done) w.echo.step(places); } else if (w.echo === undefined && w.field?.done) w.echo = running < ECHOES ? echoField(terrain, w.field, w.x, w.z) : null;
}

// How a wave from x0, z0 gets to x, z. r: metres it has come, k: how much of it is left, x, z: the way it runs, far: the straight line. The object is used again
const at = { r: 1, k: 1, x: 0, z: 0, far: 1 };
export function wayTo(field, x0, z0, x, z) {
  const dx = x - x0, dz = z - z0, r = Math.hypot(dx, dz) || 1; at.far = at.r = r; at.k = 1; at.x = dx / r; at.z = dz / r;
  if (!field?.done) return at;
  const { data, half, h } = field, u = clamp((x + half) / h, 0, CELLS - 1.001), v = clamp((z + half) / h, 0, CELLS - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j * CELLS + i) * 4, m = k + CELLS * 4;
  const mix = (c) => (data[k + c] * (1 - a) + data[k + 4 + c] * a) * (1 - b) + (data[m + c] * (1 - a) + data[m + 4 + c] * a) * b;
  at.r = r + mix(0); at.k = mix(1); const X = mix(2), Z = mix(3), l = Math.hypot(X, Z); if (l > 0.05) { at.x = X / l; at.z = Z / l; } return at;
}

// Where crests run into each other they make a higher one, but not as high as both together: the tops break. most: the highest, sum: all of them
export const MERGE = 0.6;
export const CHOP = { long: 48, high: 0.8, most: 7 }; // short steep peaks where waves cross: metres from one to the next, how much of the lower wave goes into them, and never more metres than this
export const merged = (most, sum) => (most <= 0 ? 0 : most * (1 + MERGE * (1 - Math.exp(-(sum - most) / (MERGE * most)))));
