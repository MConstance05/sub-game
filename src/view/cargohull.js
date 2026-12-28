// The shape of the container ship's hull, and where her containers stand. The bow points at -z
import { TRAFFIC } from '../sim/constants.js';

export const HALF_LONG = TRAFFIC.ship.length / 2, HALF_WIDE = TRAFFIC.ship.beam / 2, DRAUGHT = TRAFFIC.ship.draught, DECK = 9;
export const mix = (a, b, k) => a + (b - a) * k, step = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export function rng(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
// Half the width of the hull at a place along it (0 bow, 1 stern) and a height (0 keel, 1 deck)
export function breadth(u, h) {
  const entry = mix(0.34, 0.16, h), run = mix(0.62, 0.9, Math.min(1, h * 1.5));
  const fore = Math.sin(Math.min(1, u / entry) * Math.PI / 2) ** mix(1.3, 0.75, h), aft = u > run ? mix(1, mix(0.04, 0.86, step(0.3, 0.75, h)), step(0, 1, (u - run) / (1 - run))) : 1;
  return HALF_WIDE * fore * aft * Math.min(1, 0.72 + (h / 0.1) * 0.28); // a turned bilge
}
export const foot = (u) => mix(-DRAUGHT, -1.5, step(0.9, 0.945, u)), lift = (u) => 3.4 * step(0.14, 0, u), rake = (u, h) => -11 * (1 - u) ** 6 * step(0.3, 1, h);
export const plating = (u, h) => [breadth(u, h), mix(foot(u), DECK + lift(u), h), mix(-HALF_LONG, HALF_LONG, u) + rake(u, h)];
// The place on the plating at a given z and height
function find(z, y) { let u = (z + HALF_LONG) / (HALF_LONG * 2), h = 1; for (let i = 0; i < 14; i++) { u = Math.min(1, Math.max(0, u)); h = Math.min(1, Math.max(0, (y - foot(u)) / (DECK + lift(u) - foot(u)))); u = (z - rake(u, h) + HALF_LONG) / (HALF_LONG * 2); } return [Math.min(1, Math.max(0, u)), h]; }
const side = (z, y) => breadth(...find(z, y)), top = (z) => DECK + lift(find(z, DECK)[0]);
const deckU = (z) => { let u = 0.5; for (let i = 0; i < 14; i++) u = Math.min(1, Math.max(0, (z + 9.5 * (1 - u) ** 6 + HALF_LONG) / (HALF_LONG * 2))); return u; };
export const FORM = {
  side, top, deck: (z) => DECK - 1.1 + lift(deckU(z)), wide: (z) => breadth(deckU(z), 0.97) - 0.05,
  out(s, z, y, off) { const x = side(z, y); if (!off) return [s * x, y, z]; const e = 0.15, dz = (side(z + e, y) - side(z - e, y)) / (2 * e), dy = (side(z, y + e) - side(z, y - e)) / (2 * e), l = Math.hypot(1, dz, dy); return [s * (x + off / l), y - (off * dy) / l, z - (off * dz) / l]; },
};
// The containers: rows across, and how high each row is stacked
export const BOX = { long: 12.2, wide: 2.44, tall: 2.6 }, AT = [-70, -56.5, -43, -29.5, -16, -2.5, 11, 24.5, 38, 80];
export function stow() {
  const rnd = rng(7331), crates = [], bays = AT.map((z, b) => {
    const u = (z + HALF_LONG) / (HALF_LONG * 2), across = Math.min(10, Math.floor((Math.min(breadth(u - 0.03, 0.97), breadth(Math.min(1, u + 0.03), 0.97)) * 2 - 1.2) / BOX.wide)), base = DECK + 0.4, most = b === 0 ? 2 : b === 1 ? 3 : 5, stacks = [];
    for (let k = 0; k < across; k++) { const high = Math.max(1, most - Math.floor(rnd() ** 2 * 3.2)); stacks.push(high); for (let y = 0; y < high; y++) crates.push({ paint: Math.floor(rnd() * 10), shade: 0.7 + rnd() * 0.45, at: [(k - (across - 1) / 2) * BOX.wide, base + (y + 0.5) * BOX.tall, z] }); }
    return { z, across, base, stacks };
  });
  return { bays, crates, rnd };
}
export const BAYS = stow().bays;
