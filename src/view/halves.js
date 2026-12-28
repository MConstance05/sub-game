// How the two halves of a broken ship go down. Water comes in at the break, so each half trims about its own middle: the torn end sinks while the outer end comes up,
// and the whole of it settles as it lifts, so little of the bottom ever stands clear of the sea. Then it steepens and slides under, torn end first. Only a matter of
// drawing, worked out from what every player is sent, so it looks the same for all. The rules know the ship by its place and depth alone (shipwreck.js)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const chance = (i, n) => { const s = Math.sin((i ?? 0) * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); }; // the same for everyone, and different for every ship

// T: its length, draught, how far it folds (`fold`), `lift`, how high the bottom of an outer end comes out of the sea at most, `wait`, how many seconds it lies there and fills, and `ahead`, how many metres one half is then ahead
// Gives for the fore and the aft half: a, how far it has turned; x, y, z, where it has moved; r, how far it has rolled over to one side
export function halves(q, T) {
  const k = ease(0, 1, (q.fo ?? 0) / T.fold), fills = clamp(((q.fo ?? 0) - T.fold) / (0.012 * T.wait), 0, 1), first = chance(q.i, 2) < 0.5 ? 0 : 1, y = q.y ?? 0, end = T.length / 2, down = -y;
  // On the sea floor they lie flat again, for there `fo` goes back, but they never join
  return [-1, 1].map((s, n) => {
    const long = end - s * q.br, mid = (s * end + q.br) / 2, arm = long / 2, luck = chance(q.i, n + q.br), late = chance(q.i, n + 5);
    const lift = T.lift * (0.45 + 0.75 * luck), most = Math.asin(clamp((lift + T.draught + 5) / (0.94 * arm), 0.1, 0.5)); // a short end stands steeper than a long one
    const under = ease(7 + 5 * late, 34 + 10 * late, down), seep = ease(3.5, 8, down), a = k * (most + 0.05 * seep + (0.04 + 0.05 * luck) * fills + (0.10 + 0.14 * luck) * under), lower = k * (0.06 * arm * Math.sin(a) + (3 + 4 * late) * T.lift * 0.3 * seep + (n === first ? T.ahead * fills ** 2.2 + 3 * fills : 4 * fills - 0.45 * T.ahead * ease(8, 44, down)) + 5 * (late - 0.35) * ease(6, 24, down)); // seep and fills: it never lies still, but goes on filling. One half is well ahead of the other
    return { a: -s * a, r: k * (chance(q.i, n + 9) - 0.5) * (0.10 + 0.22 * under), x: 0, y: -s * Math.sin(a) * mid - lower, z: mid * (1 - Math.cos(a)) + s * T.gap * Math.max(k, ease(20, 60, down) * 1.3) };
  });
}
// One that goes down in one piece, by the bow or the stern: how far it is drawn below its place, so that the other end does not stand high in the air
export function settled(q, T) {
  if (!q.lo || q.br !== undefined) return 0; const high = (q.y ?? 0) - T.draught + (T.length / 2) * Math.sin(Math.abs(q.p ?? 0)) - T.lift * (0.1 + 0.5 * chance(q.i, 3)); return high > 0 ? (high * high) / (high + 3) : 0;
}
export const SINKS = { cargo: { length: 197, draught: 10, fold: 0.75, lift: 4, gap: 6, wait: 15, ahead: 10 }, destroyer: { length: 156, draught: 6.4, fold: 0.75, lift: 3.5, gap: 5, wait: 13, ahead: 7 }, carrier: { length: 333, draught: 12, fold: 0.6, lift: 4, gap: 7, wait: 26, ahead: 22 } };
