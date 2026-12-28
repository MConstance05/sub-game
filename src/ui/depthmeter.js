// The depth meter at the left of the screen: one fine line from the surface down, your depth in white and the one you are going to in amber.
// Nothing here is boxed in, so everything has a dark halo to stay readable over bright water.
import { ANTI, SUB, WORLD, clamp } from '../sim/constants.js';

const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', AMBER = '#ffc452', RED = '#ff5a45', WHITE = '#e9f1f3', SAND = '#cbb58c', LAYER = '#8fc7dd', DIM = 'rgba(214,228,233,0.62)', FAINT = 'rgba(214,228,233,0.4)';
export const DEPTH_MAX = 440, WIDTH = 185, HEIGHT = 340; // what it measures on a 1080p screen. Larger screens show it larger
const X = 90, TOP = 16, GAP = 15, LEAST = 0.85; // the line, the surface, how far apart names stay, and the smallest that its letters get: a lower window only shortens the line
// What you can do while you are shallow enough. Both kinds of missiles against what flies reach equally deep
const ZONES = [['Satellite', SUB.periscopeDepth, WHITE], ['Missiles', SUB.missileDepth, '#7fe3c4'], ['Air defence', ANTI.depth, '#9fd8ff']];

const line = (g, col, w, ...p) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const text = (g, t, x, y, col, size, weight, align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.fillStyle = col; g.fillText(t, x, y + size * 0.05); return g.measureText(t).width; };

// Keeps names from running into each other: each gets a `y` as near to its place `at` as there is room for
export function spread(names, gap, top, bottom) {
  names.sort((a, b) => a.at - b.at);
  let last = top - gap; for (const n of names) last = n.y = Math.max(n.at, last + gap);
  last = bottom + gap; for (const n of names.slice().reverse()) last = n.y = Math.min(n.y, last - gap);
  return names;
}

// What it shows, in whole numbers. Not drawn again while this stays the same
export const reading = (me, floor) => ({ depth: Math.round(-me.y), target: Math.round(-me.oy), floor: Math.max(0, Math.round(floor)), limit: Math.round(me.cr ?? SUB.crushDepth) });

// w, h: its size on the page in pixels; dpr: how many dots a pixel has. depth and target: with decimals, for where they are drawn
export function drawMeter(g, w, h, dpr, { floor, limit }, depth, target) {
  const k = Math.max(LEAST, h / HEIGHT), tall = h / k, bottom = tall - 12, y = (d) => TOP + (clamp(d, 0, DEPTH_MAX) / DEPTH_MAX) * (bottom - TOP), bed = floor < DEPTH_MAX, crush = limit < floor;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w * dpr, h * dpr); g.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
  const halo = (on) => { g.shadowColor = on ? 'rgba(0,10,16,0.95)' : 'transparent'; g.shadowBlur = on ? 4 * k * dpr : 0; };
  halo(true); g.textBaseline = 'middle'; g.setLineDash([]);
  for (let d = 0; d <= Math.min(400, floor); d += 25) { const major = d % 100 === 0; line(g, major ? WHITE : FAINT, major ? 1.5 : 1, [X - (major ? 8 : 4), y(d)], [X, y(d)]); }
  line(g, 'rgba(233,241,243,0.85)', 1.5, [X, TOP], [X, y(Math.min(limit, floor))]);
  const names = []; let from = 0;
  for (const [t, d, col] of ZONES) { const on = depth <= d; g.globalAlpha = on ? 1 : 0.45; g.fillStyle = col; g.fillRect(X - 3, y(from) + 0.5, 6, y(d) - y(from) - 1); g.globalAlpha = 1; names.push({ t, at: y((from + d) / 2), col: on ? col : DIM, weight: on ? 700 : 500 }); from = d; }
  if (floor > WORLD.layerDepth) { g.setLineDash([3, 3]); line(g, LAYER, 1.5, [X - 9, y(WORLD.layerDepth)], [X + 7, y(WORLD.layerDepth)]); g.setLineDash([]); names.push({ t: 'Layer', at: y(WORLD.layerDepth), col: LAYER, weight: 500 }); }
  if (crush) { line(g, RED, 4, [X, y(limit)], [X, y(floor)]); line(g, RED, 2, [X - 9, y(limit)], [X + 7, y(limit)]); names.push({ t: `Limit ${limit}`, at: y(limit), col: RED, weight: 700 }); }
  if (bed) {
    const f = y(floor), wide = 14, x = X - 7; halo(false); g.save(); g.beginPath(); g.rect(x, f, wide, bottom - f); g.clip(); for (let q = f - wide; q < bottom; q += 5) line(g, 'rgba(203,181,140,0.6)', 1, [x, q + wide], [x + wide, q]); g.restore(); halo(true);
    line(g, SAND, 2, [x - 3, f], [x + wide + 3, f]); names.push({ t: `Floor ${floor}`, at: f, col: SAND, weight: 600 });
  }
  spread(names, GAP, TOP - 4, bottom);
  for (let d = 100; d <= 400; d += 100) if (d < floor && names.every((n) => Math.abs(n.y - y(d)) > 13)) text(g, d, X - 13, y(d), WHITE, 15, 600, 'right');
  for (const n of names) text(g, n.t, X - 13, n.y, n.col, 15, n.weight, 'right');

  // The two depths. Their numbers are kept apart, and a thin arrow joins them while you are on your way
  const x = X + 4, me = y(depth), to = y(target), moving = Math.abs(target - depth) >= 1, up = to < me, apart = 21, col = target > limit ? RED : AMBER;
  let ty = Math.abs(to - me) < apart ? me + (up ? -apart : apart) : to, my = me;
  if (ty < 10) { ty = 10; my = Math.max(me, ty + apart); } else if (ty > tall - 10) { ty = tall - 10; my = Math.min(me, ty - apart); } my = Math.max(my, 13);
  if (moving) {
    if (Math.abs(to - me) > 12) { const tip = to + (up ? 2 : -2), back = up ? 7 : -7; line(g, col, 1.5, [x + 6, me - back], [x + 6, tip]); g.fillStyle = col; g.beginPath(); g.moveTo(x + 6, tip); g.lineTo(x + 2.5, tip + back); g.lineTo(x + 9.5, tip + back); g.fill(); }
    line(g, col, 2, [x - 9, to], [x + 9, to], [x + 15, ty]); text(g, `${Math.round(target)} m`, x + 19, ty, col, 19, 700);
  } else line(g, AMBER, 2, [x - 9, to], [x, to]);
  g.fillStyle = WHITE; g.beginPath(); g.moveTo(x + 1, me); g.lineTo(x + 11, me - 6); g.lineTo(x + 11, me + 6); g.fill();
  const long = text(g, String(Math.round(depth)), x + 19, my, depth > limit ? RED : WHITE, 27, 700); text(g, 'm', x + 22 + long, my + 3.5, DIM, 15, 500);
  halo(false);
}
