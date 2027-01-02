// What a player typed as their name, as it stands on the name tape of their overalls. Without a drawing surface only the words are worked out
// Four more places under the 128 of names.webp, one line of four (crewman.js): so many players fit into one boat
export const TAPES = 4, FIRSTTAPE = 128;
const W = 256, H = 32, TALL = W / ((112 / 24) * H), ROOM = 0.9 * W, TIGHT = 0.5; // a tape is 112 mm by 24 mm. TIGHT: how far letters are drawn together at most, as for the longest of the crew's own names
/** What fits: capitals, signs that can be stitched, and if it is too long the last word, as surnames are worn, or the beginning. Null: nothing is left, and the crew's own name stays. wide(text): how wide it is on the tape */
export function tapeOf(name, wide = (t) => t.length * 41) {
  const t = typeof name === 'string' ? name.slice(0, 40).normalize('NFC').toUpperCase().replace(/[^\p{L}\p{M}\p{N} .'&-]/gu, ' ').replace(/\s+/g, ' ').trim() : ''; if (!/[\p{L}\p{N}]/u.test(t)) return null;
  const fits = (q) => wide(q) * TIGHT <= ROOM; if (fits(t)) return t; const last = t.split(' ').at(-1); let q = last.length > 2 ? last : t; while (!fits(q)) q = [...q].slice(0, -1).join(''); return q.trim();
}
/** The picture of the names with the line for players below it: paint(names) says which number each of them has (null: none) */
export function createTapes(texture) {
  let c = null, g = null, was = []; const wide = (t) => g.measureText(t).width * TALL;
  return { paint(names) {
    if (!c) { if (!names.some(Boolean)) return names.map(() => null); const im = texture.image; c = document.createElement('canvas'); c.width = im.width; c.height = im.height + H; g = c.getContext('2d'); g.drawImage(im, 0, 0); texture.dispose(); /* it has another size from now on */ texture.image = c; Object.assign(g, { font: 'bold 31px Arial, Helvetica, sans-serif', textAlign: 'center', textBaseline: 'alphabetic', letterSpacing: '2px' }); }
    return names.slice(0, TAPES).map((n, i) => { const t = was[i]?.n === n ? was[i].t : tapeOf(n, wide); if (was[i]?.n !== n) { const old = was[i]?.t; was[i] = { n, t }; if (t && t !== old) { g.fillStyle = '#000'; g.fillRect(i * W, c.height - H, W, H); g.fillStyle = '#fff'; g.save(); g.translate((i + 0.5) * W, c.height - 5); g.scale(TALL * Math.min(1, ROOM / wide(t)), 1); g.fillText(t, 0, 0); g.restore(); texture.needsUpdate = true; } } return t ? FIRSTTAPE + i : null; });
  } };
}
