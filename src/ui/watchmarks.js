// What a spectator sees marked over the view: everything there is, in the colour of whoever it belongs to. Names give way to each other where it is crowded
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', DARK = 'rgba(4,14,20,0.6)';
const REACH = { sub: 1e9, ship: 1e9, orbit: 1e9, air: 1e9, ml: 9000, tp: 2600, jb: 3000, jm: 3000, hf: 3000, sa: 3000, an: 3000, sd: 1500, rk: 1800, dc: 700, mn: 900, by: 1200, whale: 700 }; // how far off its mark still shows
const NAMED = { sub: 1e9, ship: 1e9, orbit: 1e9, air: 5000, ml: 3500, tp: 1100, jb: 1500, jm: 1200, hf: 1200, sa: 1200, an: 1200, sd: 900, rk: 0, dc: 350, mn: 450, by: 700, whale: 700 }; // and its name

export function drawWatch(hud, { stage, watch, W, H }) {
  const g = hud.g, p = {}, c = stage.camera.position, taken = [], shown = [];
  for (const q of watch.list) {
    if (q.key === watch.key) continue; const far = Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z); if (far > REACH[q.kind]) continue;
    stage.project(q.x, q.y + q.up, q.z, p); if (p.behind || p.x < -40 || p.x > W + 40 || p.y < 100 || p.y > H + 20) continue;
    if ((p.y < 165 && Math.abs(p.x - W / 2) < 290) || (p.y > H - 96 && Math.abs(p.x - W / 2) < 190)) continue; // the compass, and the words about what is followed
    shown.push({ q, far, x: Math.round(p.x) + 0.5, y: Math.round(p.y) + 0.5, rank: (q === watch.aim ? 1 : q.kind === 'sub' ? 2 : q.main ? 3 : 4) * 1e5 + far });
  }
  shown.sort((a, b) => b.rank - a.rank); for (const { q, far, x, y } of shown) mark(hud, g, q, x, y, Math.min(1, 1.15 - far / REACH[q.kind] * 0.6), q === watch.aim);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const { q, far, x, y } of shown.reverse()) {
    if (far > NAMED[q.kind] && q !== watch.aim) continue; const sub = q.kind === 'sub', size = q.main ? 15 : 13; g.font = `600 ${size}px ${FONT}`;
    const wide = g.measureText(q.name).width / 2 + 5, top = y - (sub ? 34 : 26), box = [x - wide, top - 9, x + wide, top + (q.hull === undefined ? 9 : 14)]; if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue; taken.push(box);
    g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.7)'; g.strokeText(q.name, x, top); g.fillStyle = q.color; g.fillText(q.name, x, top);
    if (q.hull !== undefined) { g.fillStyle = 'rgba(4,14,20,0.55)'; g.fillRect(x - 25, top + 10, 50, 4); g.fillStyle = q.hull > 60 ? '#5fe39a' : q.hull > 30 ? '#ffc452' : '#ff5a45'; g.fillRect(x - 24, top + 11, (48 * q.hull) / 100, 2); }
  }
}
function mark(hud, g, q, x, y, a, lit) {
  g.globalAlpha = a; const twice = (path) => { g.lineWidth = 3.4; g.strokeStyle = DARK; path(); g.stroke(); g.lineWidth = lit ? 2.2 : 1.5; g.strokeStyle = q.color; path(); g.stroke(); };
  if (q.kind === 'sub') hud.diamond(g, x, y - 8, 7, q.color, lit); else if (q.kind === 'mn') hud.mineMark(g, x, y, 6, q.color); else if (q.kind === 'by') hud.buoyMark(g, x, y, 6, q.color);
  else if (q.main || q.kind === 'air') twice(() => { g.beginPath(); g.moveTo(x - 6, y - 14); g.lineTo(x, y - 8); g.lineTo(x + 6, y - 14); });
  else if (q.kind === 'tp') twice(() => { g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x + 5.5, y - 5); g.lineTo(x - 5.5, y - 5); g.closePath(); });
  else if (q.kind === 'whale') { /* its name is enough */ } else twice(() => { g.beginPath(); g.arc(x, y, q.kind === 'ml' ? 5 : 3.4, 0, 7); });
  g.globalAlpha = 1;
}
