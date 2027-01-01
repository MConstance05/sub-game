// What stands in the shaft of a ladder, in the swing of a watertight door, or under the way up into the sail. Reads the finished models: node tools/boat/ways.mjs [folder with the .bin files]
// Prints one line for each; nothing behind the name is good. test/new-submarine.test.js runs it too
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import boat from '../../src/dev/boats/next.js';
import { zoneAt } from '../../src/dev/aboard/zones.js';
import { unpack } from '../../src/dev/aboard/read.js';
import { hinge } from '../../src/dev/boats/shapes.js';
import { swing } from '../../src/dev/aboard/door.js';
const AT = 0.19, STEP = 0.04;

// (the ladders of the escape trunks, parts named ladder.fore and so on, come down only while somebody uses them)

/** Counts the triangles of a room that reach into `inside`, by the place of the first point found there */
export function within(room, box, inside, skip) {
  const P = room.a.position.array, I = room.a.index.array, spans = Object.entries(room.parts ?? {}).flatMap(([n, q]) => q.map(([s, c]) => [s / 3, (s + c) / 3, n])), name = new Map(), hit = new Map();
  for (const [s, e, n] of spans) for (let t = s; t < e; t++) name.set(t, n);
  for (let t = 0; t < I.length / 3; t++) {
    const q = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    if ([0, 1, 2].some((a) => Math.max(q[0][a], q[1][a], q[2][a]) < box[a] || Math.min(q[0][a], q[1][a], q[2][a]) > box[a + 3]) || skip(name.get(t) ?? '')) continue;
    const n = Math.min(60, Math.ceil(Math.max(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((j) => q[k][j] - q[(k + 1) % 3][j])))) / STEP));
    out: for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, p = [0, 1, 2].map((k) => q[0][k] * (1 - u - v) + q[1][k] * u + q[2][k] * v); if (inside(p)) { const k = `${name.get(t) ?? 'room'} ${p.map((x) => x.toFixed(1)).join()}`; hit.set(k, (hit.get(k) ?? 0) + 1); break out; } }
  }
  return [...hit].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} x${n}`);
}

export async function ways(folder = fileURLToPath(new URL('../../src/assets/aboard/', import.meta.url))) {
  const R = {}, room = async (id) => (R[id] ??= await unpack(`data:application/octet-stream;base64,${fs.readFileSync(`${folder}/${id}.bin`).toString('base64')}`)), out = [];
  for (const l of boat.ladders) for (let i = 0; i + 1 < l.joins.length; i++) {
    const hi = l.joins[i], lo = l.joins[i + 1], [x, z] = l.at, id = zoneAt(x, lo + 1, z).id, b = [x - 0.02, lo + 0.3, z - 0.3, x + 0.5, hi - 0.16, z + 0.28];
    out.push([`ladder ${l.id}, ${id}`, within(await room(id), b, (p) => p.every((v, a) => v > b[a] && v < b[a + 3]), (n) => /ladder|rail/.test(n))]);
  }
  for (const d of boat.doors.filter((d) => d.kind === 'hatch')) {
    const [hx, , hz] = hinge(d), y0 = d.at[1] + d.sill - 0.03, y1 = d.at[1] + d.top + 0.03, w = d.wide + 0.1, id = zoneAt(d.at[0], d.at[1] + 1, d.at[2] + 0.1).id, far = swing(d), ym = (y0 + y1) / 2;
    // the leaf, turned back to where it stands shut: a plate with its ribs and rods, and a wheel on each side
    const turned = ([px, py, pz]) => { const r = Math.hypot(px - hx, pz - hz); if (r < 0.14 || r > w + 0.2 || py < y0 || py > y1) return false; const a0 = Math.atan2(pz - hz, px - hx);
      for (let a = 0.35; a <= far + 0.001; a += 0.03) { const b = a0 - a, u = r * Math.cos(b), v = r * Math.sin(b) - (AT - 0.12); if (u > 0.04 && u < w - 0.01 && v > -0.035 && v < 0.072) return true; if (Math.hypot(u - w / 2, py - ym) < 0.18 && v > -0.1 && v < 0.165) return true; } return false; };
    out.push([`door ${d.id}, ${id}`, within(await room(id), [hx - w - 0.2, y0, hz + 0.05, hx + w + 0.2, y1, hz + w + 0.2], turned, (n) => /^(door|back|ladder)\./.test(n))]);
  }
  for (const t of boat.trunks.filter((t) => t.id === 'sail')) { const [x, z] = t.at, id = zoneAt(x, 4, z).id, b = [x - 0.42, 4.9, z - 0.42, x + 0.42, 5.2, z + 0.42]; out.push([`trunk ${t.id}, ${id}`, within(await room(id), b, ([a, h, c]) => h > b[1] && h < b[4] && Math.hypot(a - x, c - z) < 0.42, (n) => /ladder/.test(n))]); }
  return out;
}
if (process.argv[1]?.endsWith('ways.mjs')) for (const [what, found] of await ways(process.argv[2])) console.log(what.padEnd(44), found.slice(0, 12).join('  '));
