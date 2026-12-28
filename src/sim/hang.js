// Something that stands on a ship, in the world: its place and the way it lies follow from the ship's. Both have x, y, z, h, p and r, those of the thing in
// the ship's own directions (x to starboard, y up from the waterline, z to the stern). Used by the rules and by whoever draws a snapshot.
const turned = ({ h = 0, p = 0, r = 0 }) => { // as three.js does it in the order YXZ, with the turns that stage.place() gives: p, -h, -r
  const a = Math.cos(p), b = Math.sin(p), c = Math.cos(h), d = -Math.sin(h), e = Math.cos(r), f = -Math.sin(r), ce = c * e, cf = c * f, de = d * e, df = d * f;
  return [ce + df * b, de * b - cf, a * d, a * f, a * e, -b, cf * b - de, df + ce * b, a * c];
};
export function hang(ship, l) {
  const S = turned(ship), L = turned(l), M = (i, k) => S[i * 3] * L[k] + S[i * 3 + 1] * L[3 + k] + S[i * 3 + 2] * L[6 + k], at = (i) => S[i * 3] * l.x + S[i * 3 + 1] * l.y + S[i * 3 + 2] * l.z;
  return { x: ship.x + at(0), y: ship.y + at(1), z: ship.z + at(2), h: -Math.atan2(M(0, 2), M(2, 2)), p: Math.asin(Math.max(-1, Math.min(1, -M(1, 2)))), r: -Math.atan2(M(1, 0), M(1, 1)) };
}
export const poseOf = (q) => ({ x: q.x, y: q.y, z: q.z, h: q.hdg, p: q.pitch, r: q.roll }); // of a ship in the rules
