// What somebody can do from where they stand: the one thing they are looking at. Doors, ladders, seats, hatches, launch keys, camera knobs and repairs all go through here, so that E always means what
// the eye rests on, and the words on the screen say which that is. Whoever adds something to touch adds a record, never a key of its own.
//   { id, kind, at: [x, y, z], r, name, reach?, side?, off?, use() }
//     at, r     a ball round what the eye has to meet: the wheel of a door, the rung at eye height, the key
//     box       instead of r, for something wide: [half width, half height, half length] round `at`
//     reach     how far an arm goes, metres from the eye, 1.9 unless it says something else
//     off       a reason in words why it does not work now; it is shown, and E says it instead of doing something else
//     rank      only to break a tie: the higher one wins
const R = Math.PI / 180, NEAR = 1.9, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const gaze = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
// How far beside the line of sight the nearest part of it is, radians: 0 is met. And how far away
function aside(t, eye, dir) {
  const d = t.at.map((v, i) => v - eye[i]); let q = d;
  if (t.box) { const along = Math.max(0, dot(d, dir)), p = dir.map((v, i) => eye[i] + v * along); q = p.map((v, i) => Math.min(t.at[i] + t.box[i], Math.max(t.at[i] - t.box[i], v)) - eye[i]); }
  const l = Math.hypot(...q); if (l < 1e-6) return [0, 0]; const a = Math.acos(Math.min(1, Math.max(-1, dot(q, dir) / l))); return [Math.max(0, a - (t.box ? 0 : Math.asin(Math.min(1, (t.r ?? 0.15) / l)))), l];
}
/** The one that is meant, or null. wide: how far beside the middle of the picture something may lie, degrees. blocked(t): something stands between, such as a shut door */
export function aimed(targets, eye, dir, { wide = 17, blocked = () => false } = {}) {
  let best = null, least = Infinity; for (const t of targets) { const [a, l] = aside(t, eye, dir); if (l > (t.reach ?? NEAR) || a > wide * R || blocked(t)) continue; const score = a + l * 0.012 - (t.rank ?? 0) * 0.02; if (score < least) { least = score; best = t; } } return best;
}
/** The rest of what is within reach and in view, nearest to the middle first: for a small second line */
export const others = (targets, eye, dir, one, wide = 40) => targets.filter((t) => t !== one).map((t) => [t, ...aside(t, eye, dir)]).filter(([t, a, l]) => l <= (t.reach ?? NEAR) && a < wide * R).sort((p, q) => p[1] - q[1]).map(([t]) => t);
