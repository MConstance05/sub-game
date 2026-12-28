// How deep a deep SLBM is to go off. While its spot is picked on the map the wheel sets it, and a small gauge beside the pointer shows
// the sea there from the surface down to the floor, with the blast in it. `burst` is that depth in metres, or null for just above the sea floor.
import { DEEPNUKE, burstAt, clamp, deepestBurst, surfaceShare } from '../sim/constants.js';

const STEP = 10; let left = 0, last = 0;
// The wheel was turned over a spot where the sea is `sea` metres deep: the new depth. Up is shallower. A quick spin goes twice as fast, and a touchpad adds up
export function turnDepth(burst, turn, sea, now = performance.now()) {
  if (sea < DEEPNUKE.shallowest || !turn) return burst;
  let n; if (Math.abs(turn) >= 80) { n = Math.sign(turn) * Math.max(1, Math.round(Math.abs(turn) / 110)); left = 0; } else { if (left * turn < 0) left = 0; left += turn; n = Math.trunc(left / 40); left -= n * 40; }
  if (!n) return burst; if (now - last < 70 && Math.abs(turn) >= 80) n *= 2; last = now;
  const at = burstAt(burst, sea), to = (n < 0 ? Math.ceil(at / STEP) : Math.floor(at / STEP)) * STEP + n * STEP;
  return to >= deepestBurst(sea) ? null : Math.max(DEEPNUKE.highest, to);
}

const W = 172, H = 132, TINT = '#9fd8ff', PALE = 'rgba(233,241,243,0.72)';
// The gauge, beside the point x, y of a map `w` wide. `boat`: how deep a boat near that spot is, if you know
export function drawDepth(g, x, y, w, font, burst, sea, boat) {
  const left_ = x + 26 + W > w - 6 ? x - 26 - W : x + 26, top = clamp(y - H / 2, 60, w - 40 - H), at = burstAt(burst, sea), bx = left_ + 16, by = top + 14, bh = H - 34, Y = (d) => by + bh * clamp(d / sea, 0, 1), my = Y(at);
  g.save(); g.setLineDash([]); g.lineCap = 'butt'; g.fillStyle = 'rgba(4,14,20,0.86)'; g.fillRect(left_, top, W, H); g.strokeStyle = 'rgba(159,216,255,0.35)'; g.lineWidth = 1; g.strokeRect(left_ + 0.5, top + 0.5, W - 1, H - 1);
  const deep = g.createLinearGradient(0, by, 0, by + bh); deep.addColorStop(0, 'rgba(110,200,235,0.62)'); deep.addColorStop(1, 'rgba(20,60,95,0.62)'); g.fillStyle = deep; g.fillRect(bx, by, 20, bh);
  g.save(); g.beginPath(); g.rect(bx, by, 20, bh + 8); g.clip(); const r = 9 + 5 * surfaceShare(-at), glow = g.createRadialGradient(bx + 10, my, 0, bx + 10, my, r); glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.35, 'rgba(255,244,206,0.95)'); glow.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = glow; g.fillRect(bx, my - r, 20, r * 2); g.restore();
  g.strokeStyle = '#e9f1f3'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(bx - 3, by); g.lineTo(bx + 23, by); g.stroke(); // the surface
  g.strokeStyle = PALE; g.lineWidth = 1; g.beginPath(); g.moveTo(bx + 20, Y(DEEPNUKE.highest) + 0.5); g.lineTo(bx + 25, Y(DEEPNUKE.highest) + 0.5); g.stroke(); // no higher than this
  g.strokeStyle = '#c9ad84'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(bx - 3, by + bh); g.lineTo(bx + 23, by + bh); for (let i = 0; i < 5; i++) { g.moveTo(bx + 1 + i * 5, by + bh + 1); g.lineTo(bx - 2 + i * 5, by + bh + 6); } g.stroke(); // the floor
  if (Number.isFinite(boat) && boat < sea) { const d = Y(boat); g.strokeStyle = '#ff5a45'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(bx + 10, d - 5); g.lineTo(bx + 15, d); g.lineTo(bx + 10, d + 5); g.lineTo(bx + 5, d); g.closePath(); g.stroke(); }
  g.fillStyle = TINT; g.beginPath(); g.moveTo(bx + 24, my); g.lineTo(bx + 32, my - 5); g.lineTo(bx + 32, my + 5); g.fill();
  const tx = bx + 42; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = PALE; g.font = `500 14px ${font}`; g.fillText('Goes off at', tx, top + 26);
  g.fillStyle = TINT; g.font = `600 28px ${font}`; g.fillText(`${Math.round(at)} m`, tx, top + 54); g.font = `500 14px ${font}`; g.fillStyle = '#d9c3a0'; g.fillText(at >= deepestBurst(sea) ? 'just above the floor' : `Sea floor ${Math.round(sea)} m`, tx, top + 77);
  g.fillStyle = PALE; g.fillText(`Wave ${Math.round(surfaceShare(-at) * 100)}%`, tx, top + 97); g.fillText('Scroll to change', tx, top + 117); g.restore();
}
// Beside a mark that is already on the map: how deep that one goes off
export function tagDepth(g, x, y, font, metres) {
  g.save(); g.setLineDash([]); g.font = `600 14px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(4,14,20,0.85)'; const text = `${Math.round(metres)} m deep`; g.strokeText(text, x, y + 17); g.fillStyle = TINT; g.fillText(text, x, y + 17); g.restore();
}
