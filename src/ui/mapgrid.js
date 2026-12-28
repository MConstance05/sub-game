// The grid on every map: clear lines a kilometre apart, so that one square is 1 km by 1 km on each size of map and at every zoom, and a fainter,
// finer one underneath that divides the kilometre evenly. The squares have names (B 3), counted over the battle area.
import { WORLD } from '../sim/constants.js';

const KM = 1000, FOOT = 36; // pixels at the foot of the open map that its line of help covers
const ROOM = 28; // pixels that a small square needs, or the next larger one is drawn
export const squares = () => Math.round((WORLD.battleRadius * 2) / KM); // along one side: 2, 5 or 8
export const fineStep = (s) => [KM / 4, KM / 2].find((d) => d * s >= ROOM) ?? KM / 2;

// g: the canvas, X and Y: from metres to pixels, s: pixels for a metre, w: how wide the map is, big: the open map
export function drawGrid(g, { X, Y, s, w, big, font }) {
  const n = squares(), from = (-n * KM) / 2, far = WORLD.hardRadius, fine = fineStep(s);
  const lines = (step, skip) => {
    g.beginPath();
    for (let q = from - Math.floor((far + from) / step) * step; q < far; q += step) {
      if (skip && (q - from) % KM === 0) continue;
      const x = Math.round(X(q)) + 0.5, y = Math.round(Y(q)) + 0.5;
      if (x > 0 && x < w) { g.moveTo(x, 0); g.lineTo(x, w); } if (y > 0 && y < w) { g.moveTo(0, y); g.lineTo(w, y); }
    }
    g.stroke();
  };
  g.lineWidth = 1; if (fine * s >= 18) { g.strokeStyle = 'rgba(220,238,242,0.1)'; lines(fine, true); } // on the small chart of the largest map there is no room for it
  g.strokeStyle = `rgba(200,236,240,${big ? 0.38 : 0.26})`; lines(KM, false);

  g.fillStyle = 'rgba(220,238,242,0.6)'; g.font = `500 ${big ? 13 : 10}px ${font}`; g.textAlign = 'left'; g.textBaseline = 'top';
  for (let i = 0; i < n; i++) { // a square that is cut off keeps its name at the edge
    const a = from + i * KM, b = a + KM, x = Math.max(0, X(a)), y = Math.max(0, Y(a));
    if (X(b) - x > 12 && x < w) g.fillText(String(i + 1), x + 4, 2);
    if (Y(b) - y > (y < 14 ? 30 : 14) && y < w) g.fillText('ABCDEFGH'[i], 4, y + (y < 14 ? 16 : 2));
  }
  if (big) scale(g, { X, Y, w, n, from });
}

// How wide a square is, once, at the foot of the map, in the first column that is in view as a whole
function scale(g, { X, Y, w, n, from }) {
  const all = Array.from({ length: n }, (_, i) => from + i * KM), a = all.find((q) => X(q) >= 0 && X(q + KM) <= w), b = all.findLast((q) => Y(q) <= w - FOOT - 40); if (a === undefined || b === undefined) return;
  const x = X(a), e = X(a + KM), y = Math.round(Math.min(Y(b + KM), w - FOOT)) - 8.5, half = g.measureText('1 km').width / 2 + 5, mid = (x + e) / 2;
  g.strokeStyle = 'rgba(220,238,242,0.5)'; g.beginPath(); g.moveTo(x + 5, y); g.lineTo(mid - half, y); g.moveTo(mid + half, y); g.lineTo(e - 5, y); for (const q of [x + 5, e - 5]) { g.moveTo(q, y - 3); g.lineTo(q, y + 3); } g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1 km', mid, y + 0.5); g.textAlign = 'left'; g.textBaseline = 'top';
}
