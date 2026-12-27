// The sea over a submarine that goes down. As the deck slips under, the water is drawn down along the hull, runs in from both sides and
// closes over it from the end that went first; where the two sides meet it is thrown up in a low ridge, and leaves foam behind.
// The shape goes by how deep the deck is at each place along the hull, and by how fast it sinks, so a slow dive hardly stirs the sea.
import { shared, waveHeight } from './water.js';
import { DECK } from './fittings.js';
import { CLOSINGS, HOLLOW } from './closingsea.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const PLACES = Array.from({ length: 23 }, (_, i) => -52 + i * 4.75), R = Math.random, j = (k) => (R() - 0.5) * k; // metres forward of the middle
const openAt = (d) => soft(-3, 2, d) * (1 - soft(5, 13, d)), meetAt = (d) => soft(7.5, 12, d) * (1 - soft(13, 24, d)); // as in closingsea.js

export function createClosing(effects) {
  const boats = new Map(), near = [];
  return {
    // Once a frame for each boat that is drawn. o: where it is drawn, e: its state
    follow(key, o, e, dt, time, camera, onClose) {
      let b = boats.get(key); if (!b) boats.set(key, (b = { y: e.y, k: 0, was: null })); b.seen = true;
      if (dt <= 0) { if (b.k > 0.02) near.push(b); return; }
      const fall = clamp((b.y - e.y) / dt, 0, 14); b.y = e.y; const want = clamp((fall - 0.6) / 5, 0, 1.25); b.k += (want - b.k) * Math.min(1, dt * (want > b.k ? 4 : 0.9));
      const x = o.position.x, z = o.position.z, sin = Math.sin(e.h), cos = Math.cos(e.h), slope = -Math.sin(e.p ?? 0), mid = waveHeight(x, z, time) - (o.position.y + DECK), far = Math.hypot(camera.x - x, camera.y - o.position.y, camera.z - z);
      if (mid > 60 || b.k < 0.02 || far > 1500) { b.was = null; return; }
      Object.assign(b, { x, z, sin, cos, mid, slope, far }); near.push(b);
      const at = (s, a) => [x + sin * s + cos * a, z - cos * s + sin * a], few = clamp(1.3 - far / 700, 0.15, 1) * b.k, above = camera.y > -3, was = b.was, now = PLACES.map((s) => mid + slope * s);
      if (was) PLACES.forEach((s, i) => {
        const d = now[i], open = openAt(d), meet = meetAt(d);
        if (above) for (let n = dt * 17 * open * few; R() < n; n--) { // foam carried in from both sides
          const side = R() < 0.5 ? -1 : 1, a = side * (9 + R() * 11), [X, Z] = at(s + j(5), a), v = 3 + 5 * R(); effects.emit('foam', X, 0.3, Z, -cos * side * v + sin * e.v * 0.35, 0, -sin * side * v - cos * e.v * 0.35, 0.8 + R() * 1.8, 1.6 + R() * 1.6, 0.35, 0.34);
        }
        if (above) for (let n = dt * 46 * meet * few; R() < n; n--) { const [X, Z] = at(s + j(5), j(3.5)), y = waveHeight(X, Z, time) + 0.4, up = (2.5 + 7 * R() ** 2) * Math.sqrt(b.k); effects.emit(R() < 0.7 ? 'spray' : 'mist', X, y, Z, j(4) + sin * e.v * 0.3, up, j(4) - cos * e.v * 0.3, 0.5 + R() ** 2 * 1.7, 1 + R() * 1.1, 1.2, 0.42); }
        if (d > 1.5 && d < 28) for (let n = dt * 26 * few; R() < n; n--) { const [X, Z] = at(s + j(5), j(9)); effects.emit('bubble', X, Math.min(-0.6, -d + 1 + R() * 2), Z, j(2), 1.5 + R() * 2.5, j(2), 0.15 + R() * 0.55, 2 + R() * 2.5, 0.6, 0.6); } // air it has dragged down
        if (was[i] < 11 && d >= 11 && b.k > 0.12) { const [X, Z] = at(s, j(2)); if (above && i % 2 === 0) effects.foamPatch(X, Z, 6 + 5 * b.k, 9 + 8 * b.k); if (i === PLACES.length >> 1) onClose?.(b.k); }
      });
      b.was = now;
    },
    // After the boats: the nearest go to the sea
    done() {
      near.sort((p, q) => p.far - q.far); const n = Math.min(CLOSINGS, near.length); shared.uClosings.value = n;
      for (let i = 0; i < n; i++) { const b = near[i]; shared.uClosingAt.value[i].set(b.x, b.z, b.sin, b.cos); shared.uClosingHow.value[i].set(b.mid, b.slope, HOLLOW * Math.sqrt(b.k), b.k); }
      near.length = 0; for (const [key, b] of boats) { if (!b.seen) boats.delete(key); b.seen = false; }
    },
    clear() { boats.clear(); near.length = 0; shared.uClosings.value = 0; },
  };
}
