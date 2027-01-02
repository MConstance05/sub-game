// The chairs that stand loose on the deck. Whoever gets up from one pushes it back first, and draws it in again on sitting down; it stays pushed back while they are away. In the file of a room they are
// part of everything that stands still, so the room takes their triangles out of it once, when it is made (room.js), and draws each one by itself. No three.js here
// zone, middle on the deck, and where somebody on it looks
export const CHAIRS = [
  ['cabins', -3.75, 0.35, -12.55, 0.07], ['cabins', -2.95, 0.35, -12.55, 0], ['cabins', -2.15, 0.35, -12.55, -0.03], ['cabins', -3.75, 0.35, -13.95, Math.PI], ['cabins', -2.95, 0.35, -13.95, Math.PI], ['cabins', -2.15, 0.35, -13.95, Math.PI],
  ['cabins', 4.25, 0.35, -12.0, -0.12], ['cabins', 4.25, 0.35, -10.41, -0.12], ['cabins', 4.25, 0.35, -8.82, -0.12], ['lobby', 1.62, 2.9, -12.28, -1.22],
].map(([zone, x, y, z, h], i) => ({ id: i, zone, x, y, z, h }));
export const SLIDE = 0.38; // metres: then there is room for a pair of legs between it and the table
export const chairAt = (x, y, z) => CHAIRS.find((c) => Math.abs(c.y - y) < 0.1 && Math.hypot(c.x - x, c.z - z) < 0.12) ?? null;
// For those who walk by: as solid things where they stand when nobody has moved them
export const chairBoxes = CHAIRS.map((c) => { const across = Math.abs(Math.sin(c.h)) > 0.7; return { id: `chair.${c.id}`, box: [c.x, c.y + 0.44, c.z, across ? 0.46 : 0.42, 0.88, across ? 0.42 : 0.46] }; });
// The officers' table and its six chairs are one box in the description of the boat; the crew gets between them
export const apart = (p) => (p.id === 'wardroom' ? { ...p, box: [-2.95, 0.73, -13.25, 2.54, 0.76, 1.02] } : p);
const SORTS = new Set([1, 3, 6]); // steel, vinyl, rubber: the surfaces of a chair (SURFACES in room.js)
// Takes the triangles of one chair out of the list of a room and gives them back as a list of their own. In their place stay triangles without size
export function takeOut(c, position, color, index) {
  const s = Math.sin(c.h), k = Math.cos(c.h), out = [], inside = (v) => { const x = position[v * 3] - c.x, y = position[v * 3 + 1] - c.y, z = position[v * 3 + 2] - c.z; if (x > 0.5 || x < -0.5 || z > 0.5 || z < -0.5 || y < -0.01 || y > 0.9 || !SORTS.has(color[v * 4 + 3])) return false; const side = x * k + z * s, back = -x * s + z * k; return Math.abs(side) < 0.25 && back > -0.26 && back < 0.28 && (y < 0.52 || back > 0.1); };
  for (let i = 0; i < index.length; i += 3) if (inside(index[i]) && inside(index[i + 1]) && inside(index[i + 2])) { out.push(index[i], index[i + 1], index[i + 2]); index[i + 1] = index[i + 2] = index[i]; }
  return new Uint32Array(out);
}
