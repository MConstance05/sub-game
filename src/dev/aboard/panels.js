// The displays of the finished rooms outside the control room: one picture for each room, drawn twice a second while somebody can see it. What a display shows is a function in one of
// the files of pages/: export default { 'tubes.0': (g, w, h, state, tools) => {} }, by the name of the display in the room's model
import * as THREE from 'three';
const PAGES = Object.assign({}, ...Object.values(import.meta.glob('./pages/*.js', { eager: true })).map((m) => m.default)), W = 512, COLUMNS = 2;
export const INK = { back: '#071015', line: '#1d3a44', text: '#cfe3e6', dim: '#6f8e95', good: '#59e08a', warn: '#ffb340', bad: '#ff5a45', cool: '#7fd8ff' };
const font = (px, bold) => `${bold ? 600 : 500} ${px}px "Barlow Condensed"`;
export const tools = {
  INK, text(g, t, x, y, px = 22, c = INK.text, align = 'left', bold = false) { g.font = font(px, bold); g.fillStyle = c; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); }, box(g, x, y, w, h, c = INK.line, fill = null) { if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); } g.strokeStyle = c; g.lineWidth = 2; g.strokeRect(x, y, w, h); },
  head(g, w, name, right = '') { g.fillStyle = '#0d1d24'; g.fillRect(0, 0, w, 36); tools.text(g, name, 12, 19, 24, INK.text, 'left', true); tools.text(g, right, w - 12, 19, 22, INK.dim, 'right'); }, bar(g, x, y, w, h, k, c = INK.cool) { g.fillStyle = '#12252d'; g.fillRect(x, y, w, h); g.fillStyle = c; g.fillRect(x, y, w * Math.max(0, Math.min(1, k)), h); }, font,
};
export function createPanels(screens, state) {
  const l = screens.filter((s) => (PAGES[s.id] || s.id !== 'table') && !s.id.startsWith('mirror.')) /* mirrors.js */; if (!l.length) return null; const place = new Map(), rows = []; let x = 0, y = 0, row = 0; for (const s of l) { const h = Math.round((W * s.size[1]) / s.size[0]); if (x === COLUMNS) { x = 0; y += row; row = 0; } place.set(s.id, [x * W, y, W, h]); row = Math.max(row, h); x++; } const size = [W * COLUMNS, y + row]; void rows;
  const canvas = Object.assign(document.createElement('canvas'), { width: size[0], height: size[1] }), g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 8; texture.flipY = false; let last = -9;
  return { texture, where: (id) => { const p = place.get(id); return p && [p[0] / size[0], p[1] / size[1], p[2] / size[0], p[3] / size[1]]; },
    update(t) { if (t - last < 0.5) return; last = t; for (const s of l) { const [a, b, w, h] = place.get(s.id); g.save(); g.beginPath(); g.rect(a, b, w, h); g.clip(); g.translate(a, b); g.fillStyle = INK.back; g.fillRect(0, 0, w, h); (PAGES[s.id] ?? plain)(g, w, h, state, { ...tools, t }); g.restore(); } texture.needsUpdate = true; }, dispose() { texture.dispose(); } };
}
const plain = (g, w, h) => { tools.head(g, w, 'STAND BY'); };
