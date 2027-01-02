// Plans one walk without a cut from the bow to the stern through every finished room, as a person can really go it: round everything that stands there, up and down the ladders, opening the
// watertight doors. Gives a pose for every picture; tools/boat/walkthrough.mjs films it. Run alone it says how long the walk is and whether any place is blocked: node tools/boat/walkplan.mjs
import fs from 'node:fs'; import next from '../../src/dev/boats/next.js'; import { createMover } from '../../src/dev/walk/mover.js'; import { routes } from '../../src/dev/aboard/life.js'; import { ZONES, zoneAt } from '../../src/dev/aboard/zones.js';
const A = 2.9, B = 0.35, C = -2.2, PACE = 1.45, TURN = 1.9, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), round = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// go: [x, z] on the deck one is on; look: [yaw, pitch, seconds] standing there (yaw 0 the bow, pi / 2 starboard, pi the stern); ladder: [id, floor]; shut: closes that door behind one, and looks at it
// dark: night and then emergency light for `each` seconds, looking slowly from one direction to another, then the normal light again
const go = (x, z, ...look) => ({ go: [x, z], look }), dark = (from, to, each = 4) => ({ dark: [from, to], each }), ladder = (id, y) => ({ ladder: id, y }), shut = (id) => ({ shut: id });
export const ROUTE = [
  go(0.1, -43.4), go(1.75, -45.2, [0.1, -0.12, 1.2]), go(0.1, -43.6), go(-1.1, -46.6, [-0.9, -0.2, 1.6]), ladder('torpedo', B),
  go(0, -44.5, [-0.7, -0.15, 1.2]), go(0, -47.4, [0.9, -0.1, 1]), ladder('torpedo', C), go(0.2, -42.5), dark([-0.25, -0.1], [0.3, -0.1]), go(0.2, -48.3, [-0.45, -0.12, 1.4], [0.5, -0.2, 1]), ladder('torpedo', B), go(0, -37), shut('torpedo-cruise'),
  go(2.3, -33), go(2.3, -27.5, [2.6, 0.15, 0.8]), ladder('cruise', C), go(2.3, -26.2), go(2.2, -29.5, [0.3, -0.2, 1.2]), ladder('cruise', A), go(0.1, -25.4),
  go(0.95, -21.2, [-0.5, -0.3, 1.2]), go(0.95, -16.4, [-0.9, -0.3, 1.6]), go(0.95, -13.4), dark([-0.55, -0.16], [0.1, -0.1], 5), go(-0.9, -10.9, [-1.3, -0.15, 1.2]), go(1.25, -10.8, [0.5, -0.15, 1.2]), ladder('command', B),
  go(-1.15, -11.6, [-1.2, -0.15, 1.5]), go(1.1, -13.9, [1.4, -0.15, 1.3]), go(-0.1, -13.6), dark([-0.25, -0.06], [0.3, -0.08]), go(-0.1, -21.6, [0.6, -0.1, 1]), go(2.35, -20.3, [0.75, -0.15, 1.5]), ladder('command', C),
  go(-0.9, -11.9, [-2.1, -0.15, 1.1]), go(0, -13), go(0, -20.5, [-0.9, -0.15, 1]), ladder('command', B), go(0, -6.6), go(3.9, -5.6), go(3.9, 2.5, [4.2, 0.2, 1]), ladder('silos', C), go(-3.6, -5.5), go(-3.6, 2.5, [3.9, 0.05, 1]), ladder('silos', A),
  go(0, -3), dark([2.95, -0.05], [3.35, 0.05]), go(0, 6, [3.6, 0.25, 1]), go(0, 19.3), shut('silos-reactor'), go(0, 26), go(2.25, 30.3), go(2.25, 35.8, [2.7, -0.15, 1]), ladder('auxiliary.upper', B), go(0.15, 32), go(0.15, 36.5, [-0.7, -0.1, 1]), ladder('auxiliary.lower', C), go(0.45, 33.5), go(0.45, 30.4, [2.4, -0.2, 1]), ladder('auxiliary.lower', B),
  go(0.3, 40.4, [0.7, -0.15, 1.2]), go(0.15, 41.6), dark([2.85, -0.12], [3.45, -0.15]), go(0.15, 45.6, [3.9, -0.3, 1]), ladder('engine', C), go(0.1, 42.4), go(0.1, 45.6, [3.14, 0.1, 1.5]),
];
export function plan({ fps = 24, route = ROUTE } = {}) {
  const solids = JSON.parse(fs.readFileSync(new URL('../../src/dev/aboard/solids.json', import.meta.url))), boat = { ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }, who = createMover(boat, { height: 1.79, at: [route[0].go[0], A, route[0].go[1] + 0.1] }), ways = routes(next, ZONES), dt = 1 / fps, frames = [], trouble = []; let light = 'white', yaw = 0.3, pitch = -0.08, ry = 0, rp = 0;
  const any = (x, y, z) => who.space.stops(x, y, z, who.body, () => true), want = new Map([...who.doors.values()].map(({ d }) => [d.id, d.kind === 'opening' ? 1 : 0])), open = new Map(want);
  const take = (at, speed, toYaw, toPitch) => { const e = round(toYaw - yaw), k = 1 - Math.exp(-dt * 7); ry += (clamp(e * 2.6, -TURN, TURN) - ry) * k; rp += (clamp((toPitch - pitch) * 2.4, -1, 1) - rp) * k; yaw += ry * dt; pitch += rp * dt; for (const [id, w] of want) open.set(id, clamp(open.get(id) + Math.sign(w - open.get(id)) * dt * 1.1, 0, 1)); who.at = [...at]; frames.push({ at: at.map((v) => +v.toFixed(4)), yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4), speed: +speed.toFixed(3), doors: [...open].filter(([, v]) => v > 0).map(([id, v]) => [id, +v.toFixed(3)]), zone: zoneAt(...at)?.id, light }); };
  const stay = (s, y, p) => { for (let i = 0; i < s * fps; i++) take(who.at, 0, y, p); };
  const walk = (to) => {
    const [x, y, z] = who.at, line = ways.find([x, z], to, y, any); if (!line) { trouble.push(`no way from ${[x, y, z].map((v) => v.toFixed(1))} to ${to}`); who.at = [to[0], y, to[1]]; return; } line.unshift([x, z]);
    const L = [0]; for (let i = 1; i < line.length; i++) L.push(L[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const all = L[L.length - 1], at = (s) => { s = clamp(s, 0, all); let i = 1; while (i < L.length - 1 && s > L[i]) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k]; };
    const gates = [...who.doors.values()].filter(({ d }) => d.kind === 'hatch' && Math.abs(d.at[1] - y) < 0.1).map(({ d }) => { for (let s = 0; s < all; s += 0.05) { const p = at(s), q = at(s + 0.05); if ((p[1] - d.at[2]) * (q[1] - d.at[2]) <= 0 && Math.abs(p[0]) < 0.6) return [d.id, s]; } return null; }).filter(Boolean);
    let s = 0, v = 0; const pos = [x, z];
    for (let n = 0; n < 6000 && (s < all - 0.02 || v > 0.05); n++) {
      const a = at(s + 1.1), here = at(s), turn = Math.hypot(a[0] - here[0], a[1] - here[1]) > 0.15 ? Math.atan2(a[0] - here[0], -(a[1] - here[1])) : yaw, off = Math.abs(round(turn - yaw)), gate = gates.find(([id, g]) => g > s && open.get(id) < 1), end = Math.min(all, gate ? Math.max(s, gate[1] - 1.15) : all);
      if (gate && gate[1] - s < 2.1) want.set(gate[0], 1); v += (Math.min(PACE * clamp(1.25 - off * 0.9, 0.12, 1), Math.sqrt(2 * 2.2 * Math.max(0, end - s)) + 0.02) - v) * (1 - Math.exp(-dt * 6)); s = Math.min(s + v * dt, Math.max(s, end)); if (all - s < 0.03) { s = all; v = 0; }
      const p = at(s + 0.22 * Math.min(1, v)), k = 1 - Math.exp(-dt * 9), q = [pos[0] + (p[0] - pos[0]) * k, pos[1] + (p[1] - pos[1]) * k]; if (any(q[0], y, q[1])) { const r = at(s); pos[0] += (r[0] - pos[0]) * k; pos[1] += (r[1] - pos[1]) * k; } else { pos[0] = q[0]; pos[1] = q[1]; } take([pos[0], y, pos[1]], v, turn, -0.09);
    }
    who.at = [pos[0], y, pos[1]];
  };
  for (const o of route) {
    if (o.go) { walk(o.go); for (const [y, p, s] of o.look) stay(s + 0.7, y, p); }
    else if (o.dark) { const [a, b] = o.dark, slow = (t) => a.map((v, i) => v + (b[i] - v) * t); stay(1.8, ...a); for (const [l, k] of [['night', 0], ['reserve', 1]]) { light = l; for (let i = 0; i < o.each * fps; i++) { const u = i / (o.each * fps); take(who.at, 0, ...slow(k ? 1 - u : u)); } } light = 'white'; stay(1.2, ...a); }
    else if (o.shut) { const d = who.doors.get(o.shut).d, q = [...who.at]; want.set(o.shut, 0); stay(2.6, Math.atan2(d.at[0] - q[0], -(d.at[2] - q[2])), -0.2); }
    else { const l = next.ladders.find((n) => n.id === o.ladder), off = [l.at[0] + l.off[0], l.at[1] + l.off[1]]; walk(off); const face = Math.atan2(-l.off[0], l.off[1]), from = [...who.at], up = o.y > from[1], long = Math.abs(o.y - from[1]) / 1.1 + 1.1, ease = (k) => k * k * (3 - 2 * k); stay(0.7, face, up ? 0.35 : -0.6);
      for (let t = 0; t < long; t += dt) { const k = clamp((t - 0.55) / (long - 1.1), 0, 1), on = t < 0.55 ? ease(t / 0.55) : t > long - 0.55 ? 1 - ease((t - long + 0.55) / 0.55) : 1, a = t < long / 2 ? from : [off[0], 0, off[1]]; take([a[0] + (l.at[0] - a[0]) * on, from[1] + (o.y - from[1]) * k, a[2] + (l.at[1] - a[2]) * on], 0, face, k > 0.6 ? -0.1 : up ? 0.3 : -0.45); } who.at = [off[0], o.y, off[1]]; }
  }
  return { frames, trouble };
}
if (process.argv[1]?.endsWith('walkplan.mjs')) { const { frames, trouble } = plan(), seen = {}; for (const f of frames) seen[f.zone] = (seen[f.zone] ?? 0) + 1 / 24; console.log(`${(frames.length / 24).toFixed(0)} s`, Object.entries(seen).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')); console.log('never seen:', ZONES.map((z) => z.id).filter((z) => !seen[z]).join(' ') || 'none'); for (const t of trouble) console.log(t); }
