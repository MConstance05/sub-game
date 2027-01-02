// The ice for whoever steers a boat: on the map, and as a line in the panel that says what hangs over it and whether it can be broken
import { ICE, WORLD, clamp } from '../sim/constants.js';
import { within, opened } from '../sim/icecover.js';

const SAIL = 13; // metres from the middle of a boat to the top of its sail
// Laid over the chart: the easier it is to come up, the bluer. Keels and ridges show as white lines
export function chartIce(g, ice, n) {
  const R = WORLD.hardRadius, img = g.getImageData(0, 0, n, n), D = img.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = ice.draftAt(((i + 0.5) / n) * 2 * R - R, ((j + 0.5) / n) * 2 * R - R); if (d < ICE.slush) continue;
    const [r, v, b, a] = d <= ICE.easy ? [128, 190, 205, 0.62] : d <= ICE.slow ? [172, 212, 222, 0.72] : d <= ICE.blow ? [200, 222, 228, 0.78] : [226, 236, 240, 0.8 + 0.15 * clamp(d / 14, 0, 1)], k = (j * n + i) * 4;
    D[k] += (r - D[k]) * a; D[k + 1] += (v - D[k + 1]) * a; D[k + 2] += (b - D[k + 2]) * a;
  }
  g.putImageData(img, 0, 0);
}

// The openings this player knows of, and the nearest place to come up
export function markIce(g, { X, Y, s, big, font }, list, way) {
  for (const q of list ?? []) { if (!opened(q)) continue; g.save(); g.translate(X(q.x), Y(q.z)); g.rotate(q.h); g.fillStyle = '#123a4c'; g.strokeStyle = 'rgba(127,227,196,0.9)'; g.lineWidth = 1; const w = Math.max(3, q.w * s), l = Math.max(w, q.l * s); g.beginPath(); g.roundRect(-w / 2, -l / 2, w, l, w / 2); g.fill(); g.stroke(); g.restore(); }
  if (!way) return; const x = X(way.x), y = Y(way.z), b = big ? 9 : 6; for (const [w, c] of [[big ? 5 : 4, 'rgba(4,14,20,0.75)'], [big ? 2.4 : 1.8, '#7fe3c4']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x - b, y + b * 0.3); g.lineTo(x, y - b * 0.7); g.lineTo(x + b, y + b * 0.3); g.stroke(); } g.lineWidth = 1; // an arrow upwards
  if (big) { g.font = `600 14px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.4; g.strokeStyle = 'rgba(4,14,20,0.8)'; const t = `Way up, ${Math.round(way.d / 10) * 10} m`; g.strokeText(t, x, y + 18); g.fillStyle = '#7fe3c4'; g.fillText(t, x, y + 18); g.lineWidth = 1; }
}
// Open water wide enough for a boat, as near as can be. null where there is no ice, or the boat is not under any
export function wayUp(ice, me, list) {
  if (!ice || ice.packAt(me.x, me.z) < 0.5) return null; let best = null; const take = (x, z, d) => { if (!best || d < best.d) best = { x, z, d }; };
  for (const q of list ?? []) if (opened(q) && q.l >= 110) take(q.x, q.z, within(q, me.x, me.z) ? 0 : Math.hypot(q.x - me.x, q.z - me.z));
  for (let r = 0; r < Math.min(2400, best?.d ?? 2400); r += 40) for (let n = Math.max(1, Math.ceil((r * 6.283) / 50)), i = 0; i < n; i++) {
    const a = (i / n) * 6.283, x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; if (x * x + z * z > WORLD.battleRadius ** 2 || ice.draftAt(x, z) > 0) continue;
    for (const h of [0, 0.79, 1.57, 2.36]) { let free = true; for (const f of [-58, -36, -18, 18, 36, 58]) for (const o of [-8, 8]) if (ice.draftAt(x + Math.sin(h) * f + Math.cos(h) * o, z - Math.cos(h) * f + Math.sin(h) * o) > 0) free = false; if (free) { take(x, z, r); return best; } }
  }
  return best;
}
// What the panel says: words, how far the groaning is (0 to 1), and whether it is good news
export function overhead(me, ice) {
  const t = me.ir ?? 0; if (!ice || !(t > 0) || me.y > -6) return null; if (me.ig > 0) return { text: 'Pressing against the ice', k: me.ig, cls: 'good' };
  const can = 1 - ICE.heavy * (me.fl ?? 0), gap = Math.max(0, Math.round(-me.y - SAIL - t)), thick = t < 10 ? t.toFixed(1) : Math.round(t);
  const [what, cls] = t <= ICE.easy * can ? ['you can come up', 'good'] : t <= ICE.slow * can ? ['stop, then rise', 'good'] : t <= ICE.blow * can ? ['only by emergency surface', 'mid'] : ['too thick to break', 'low'];
  return { text: `<b>${thick} m</b> of ice, ${gap} m above you<small>${what[0].toUpperCase()}${what.slice(1)}</small>`, k: 0, cls };
}
