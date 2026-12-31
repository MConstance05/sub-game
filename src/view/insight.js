// How much of a ball of fire can be seen past the hills, 0 to 1. Asked for its middle and for points around it, so that it goes smoothly from one to the
// other as the ball climbs from behind an island or the camera comes round it. It is only for light that no picture of the depth can cut off by itself:
// a glare over the whole screen, the mirror image in the sea. What is drawn at its place is hidden by the hills in front of it, dot by dot
const AROUND = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * 0.8, Math.sin((i * Math.PI) / 4) * 0.8])];
export function seenPast(terrain, eye, at, r) {
  if (!terrain) return 1; const x = at.x - eye.x, z = at.z - eye.z, far = Math.hypot(x, z); if (far < r) return 1; let n = 0;
  for (const [a, b] of AROUND) if (!terrain.lineBlocked(eye.x, eye.y, eye.z, at.x - (z / far) * a * r, at.y > 0 ? Math.max(2, at.y + b * r) : at.y + b * r, at.z + (x / far) * a * r)) n++;
  return n / AROUND.length;
}
