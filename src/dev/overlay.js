// What is written over the picture: joints, points, a scale bar, and a reference picture. Drawn on a flat canvas, so the model is not touched, and the same way on the screen and in a saved picture
const NICE = [1, 2, 5], short = (m) => (m >= 1 ? `${m} m` : m >= 0.01 ? `${Math.round(m * 100)} cm` : `${Math.round(m * 1000)} mm`);
export function drawOver(g, W, H, { marks, scale, name, reference }) {
  const k = H / 900; g.save(); if (reference?.image && reference.how === 'over') place(g, W, H, reference); g.lineJoin = 'round'; g.font = `${Math.round(13 * k)}px system-ui, sans-serif`; g.textBaseline = 'middle';
  const dots = (l, colour, bones) => {
    g.strokeStyle = colour; g.fillStyle = colour; g.lineWidth = 2 * k; for (const j of l) { const f = bones && j.from >= 0 ? l[j.from] : null; if (f && j.at[2] && f.at[2]) { g.beginPath(); g.moveTo(f.at[0] * W, f.at[1] * H); g.lineTo(j.at[0] * W, j.at[1] * H); g.stroke(); } }
    const taken = []; for (const j of l) { if (!j.at[2]) continue; const x = j.at[0] * W, y = j.at[1] * H; g.beginPath(); g.arc(x, y, 3.2 * k, 0, 7); g.fill(); if (taken.some(([a, b]) => Math.abs(a - x) < 70 * k && Math.abs(b - y) < 12 * k)) continue; taken.push([x, y]); g.lineWidth = 3 * k; g.strokeStyle = '#000b'; g.strokeText(j.name, x + 7 * k, y); g.fillText(j.name, x + 7 * k, y); g.strokeStyle = colour; g.lineWidth = 2 * k; } // names that would lie on each other are left out
  };
  if (marks) { dots(marks.joints, '#ffd34d', true); dots(marks.points, '#5fe3ff', false); }
  if (scale && marks) {
    const px = H / marks.tall; let m = 0.001; for (let e = -3; e < 5; e++) for (const n of NICE) if (n * 10 ** e * px < W * 0.22) m = n * 10 ** e; const w = m * px, x = 24 * k, y = H - 26 * k; m = Number(m.toPrecision(1)); for (const [c, l] of [['#000a', 5 * k], ['#fff', 2 * k]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x, y - 6 * k); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 6 * k); g.stroke(); }
    g.lineWidth = 3 * k; g.strokeStyle = '#000a'; g.fillStyle = '#fff'; const s = `${short(m)}   ${name ?? ''}`; g.strokeText(s, x, y - 18 * k); g.fillText(s, x, y - 18 * k);
  }
  g.restore();
}
// reference: { image, how: 'over' | 'beside', alpha, size, x, y, turn, flip }. size: 1 fills the height of the picture. x, y: moved by this part of the height
function place(g, W, H, { image, alpha = 0.5, size = 1, x = 0, y = 0, turn = 0, flip = false }) {
  const h = H * size, w = (h * image.width) / image.height; g.save(); g.globalAlpha = alpha; g.translate(W / 2 + x * H, H / 2 + y * H); g.rotate((turn * Math.PI) / 180); if (flip) g.scale(-1, 1); g.drawImage(image, -w / 2, -h / 2, w, h); g.restore();
}
