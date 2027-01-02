// What the port defends itself with, on the host: launchers of SAMs against missiles, bombs and aircraft that attack it, launchers of ABMs against whatever falls from far above, and close-in guns (CIWS).
// It takes no side. It fires at weapons that will come down on it, whoever sent them, and at aircraft that have just attacked it; a boat or an aircraft that only waits outside is left alone.
// Each of them stands on a quay and can be shot to pieces. What is destroyed stays so for the rest of the round (the rule for everything in this game)
import { ANTI, bearingTo, clamp, wrapAngle } from '../../sim/constants.js';
import { placeAt } from '../../sim/flight.js';
import { fallAt, lands, stopShot } from '../../sim/orbital.js';
import { toWorld } from './site.js';
import { P } from './numbers.js';

const G = P.arms, r0 = Math.round, gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Everything that stands there, whole and loaded: k what it is, hp 100 to 0, n missiles ready */
export const arm = (at) => G.stand.map(([k, u, v], i) => ({ i, p: at.i, k, ...toWorld(at, u, v), y: P.dock.top + G.high[k], hp: 100, n: G[k].n ?? 0, wait: 0, back: 0 }));
const works = (w) => w.hp > 0, fit = (w) => 0.5 + w.hp / 200;
const ready = (p, k, o) => p.arms.filter((w) => w.k === k && works(w) && w.wait <= 0 && (k === 'ciws' || w.n > 0)).sort((a, b) => gap(a, o) - gap(b, o))[0];
const fired = (g, w, more) => g.emit({ e: 'portShot', p: w.p, w: w.i, ...more }), stopped = (g, m) => { m.dead = true; m.ot = g.time; g.emit({ e: 'boom', k: 'intercept', x: r0(m.x), y: r0(m.y), z: r0(m.z), h: m.hdg ?? 0, ...(m.hyper && { hy: 1 }) }); g.emit({ e: 'guarded', k: 'missile', port: 1 }, [m.owner]); };

/** Weapons in the air that will come down on the port, without those from far above */
export function inbound(g, p) {
  const q = p.at, near = (x, z, r) => Math.hypot(x - q.x, z - q.z) < r, list = [];
  for (const m of g.missiles) if (!m.big && !m.sky && !m.dead && m.phase === 1 && near(m.tx, m.tz, G.cares)) list.push(m);
  for (const b of g.bombs) if (!b.dead && near(b.tx, b.tz, b.w === 'nuke' ? G.caresNuke : G.cares)) list.push(b);
  for (const m of [...g.jetShots, ...g.fires]) if (!m.dead && !m.flare && m.target && !m.air && m.target.kind !== 'jet' && m.target.kind !== 'heli' && near(m.target.x, m.target.z, P.dock.half)) list.push(m);
  return list;
}
export function defend(g, p, dt) {
  for (const w of p.arms) { w.wait = Math.max(0, w.wait - dt); const A = G[w.k]; if (works(w) && A.n && w.n < A.n && (w.back += dt) >= A.again) { w.back = 0; w.n++; } }
  const mid = { x: p.at.x, y: 10, z: p.at.z };
  for (const m of inbound(g, p).sort((a, b) => gap(a, mid) - gap(b, mid))) {
    if (m.owner && (m.w || m.kind === undefined) && g.aircraft.some((o) => o.owner === m.owner && !o.dead) && (m.vx !== undefined || g.jetShots.includes(m) || g.fires.includes(m))) p.foes.set(m.owner, g.time + G.angry);
    const d = gap(m, mid), S = G.sam, out = g.shields.filter((o) => o.port && o.target === m && !o.dead).length;
    if (d < S.from && d > S.near && out < 1) { const w = ready(p, 'sam', m); if (w) { w.n--; w.wait = S.every; launch(g, w, { kind: 'sam', cvn: true, target: m, chance: (m.hyper ? S.hyper : S.chance) * fit(w), pitch: 1.1 }); } }
    const C = G.ciws; if (m.portAt) { if (g.time < m.portAt.at) continue; const hit = g.random() < m.portAt.chance; m.portAt = null; if (hit) { stopped(g, m); continue; } }
    if (d < C.from) { const w = ready(p, 'ciws', m); if (w) { w.wait = C.busy; m.portAt = { at: g.time + C.burst, chance: (m.hyper ? C.hyper : C.chance) * fit(w) }; fired(g, w, { x: r0(m.x), y: r0(m.y), z: r0(m.z) }); } }
  }
  above(g, p); aircraft(g, p);
}
function launch(g, w, o) { const s = { id: g.nextId++, port: true, x: w.x, y: w.y, z: w.z, hdg: bearingTo(w.x, w.z, o.target.x, o.target.z), v: 60, t: 0, ...o }; g.shields.push(s); fired(g, w, { h: r0(s.hdg * 100) / 100 }); return s; }

// ABMs: several for each thing that falls from above, which meet it one after the other on its way down. The place where it will be is known, because its flight is settled
function above(g, p) {
  const A = G.abm, list = [], shot = g.orbital?.shot;
  if (shot && Math.hypot(shot.x - p.at.x, shot.z - p.at.z) < A.cares) { const left = lands(shot) - g.time; list.push([shot, left, (t) => fallAt(shot, t)]); }
  for (const m of g.missiles) if (m.big && !m.sky && m.phase === 1 && !m.dead && Math.hypot(m.tx - p.at.x, m.tz - p.at.z) < A.cares) list.push([m, m.flight.T - m.t, (t) => placeAt(m, m.t + t - g.time)]);
  for (const [m, left, at] of list) for (const [n, meets] of A.meets.entries()) {
    const tried = (p.tried.get(m.id ?? 'o' + m.at) ?? 0); if (n !== tried || left - meets < A.least || left - meets > A.way) continue; const w = ready(p, 'abm', { x: p.at.x, y: 0, z: p.at.z }); if (!w) continue;
    p.tried.set(m.id ?? 'o' + m.at, tried + 1); w.n--; w.wait = A.every; const T = left - meets, c = at(g.time + T); launch(g, w, { kind: 'abm', target: m, shot: m === shot, chance: A.chance * fit(w), pitch: 1.5, way: { a: { x: w.x, y: w.y, z: w.z }, c: { x: c.x, y: c.y, z: c.z }, T } });
  }
  if (p.tried.size > 40) p.tried = new Map([...p.tried].slice(-20));
}
function aircraft(g, p) {
  for (const [who, end] of p.foes) if (end < g.time) p.foes.delete(who); if (!p.foes.size) return; const S = G.sam, mid = { x: p.at.x, y: 20, z: p.at.z };
  for (const o of g.aircraft) {
    if (o.dead || o.state === 'fall' || !p.foes.has(o.owner) || gap(o, mid) > S.air || gap(o, mid) < S.near || g.sams.some((m) => m.target === o && m.owner === PORT && !m.dead) || g.terrain.lineBlocked(o.x, o.y, o.z, mid.x, 20, mid.z)) continue;
    const w = ready(p, 'sam', o); if (!w || w.n <= S.spare || p.airAt > g.time) continue; w.n--; w.wait = S.every; p.airAt = g.time + S.airEvery;
    g.sams.push({ id: g.nextId++, owner: PORT, target: o, x: w.x, y: w.y, z: w.z, hdg: bearingTo(w.x, w.z, o.x, o.z), pitch: 1.1, v: 60, t: 0, air: true, radar: true }); fired(g, w, { h: 0 }); g.emit({ e: 'aaShot', x: r0(w.x), y: r0(w.y), z: r0(w.z), ...(o.kind === 'heli' && { to: o.owner }) }, [...new Set([...g.hearing({ x: w.x, z: w.z, y: -5, id: null }, ANTI.heard, false), ...g.inTouch(o.owner)])]);
  }
}
export const PORT = 'port';

/** One of its missiles in the air, every tick */
export function fly(g, o, dt) {
  const m = o.target, gone = o.shot ? g.orbital?.shot !== m : m.dead, puff = () => { o.dead = true; g.emit({ e: 'boom', k: 'puff', x: r0(o.x), y: r0(Math.max(1, o.y)), z: r0(o.z) }); }; o.t += dt; if (gone) { puff(); return; }
  if (o.way) { // an ABM: out of its tube straight up, then over to the place where they meet
    const { a, c, T } = o.way, k = clamp(o.t / T, 0, 1) ** 1.35, mix = (n, b) => (1 - k) ** 2 * a[n] + 2 * k * (1 - k) * b + k * k * c[n], x = mix('x', a.x + (c.x - a.x) * 0.12), y = mix('y', a.y + (c.y - a.y) * 0.7), z = mix('z', a.z + (c.z - a.z) * 0.12), level = Math.hypot(x - o.x, z - o.z);
    if (level + Math.abs(y - o.y) > 0.01) { o.pitch = Math.atan2(y - o.y, level || 0.001); if (level > 0.05) o.hdg = Math.atan2(x - o.x, -(z - o.z)); } Object.assign(o, { x, y, z }); if (o.t < T) return;
    if (g.random() >= o.chance) { puff(); return; } o.dead = true; g.emit({ e: 'boom', k: 'intercept', x: r0(x), y: r0(y), z: r0(z), h: 0, b: 1 });
    if (o.shot) { stopShot(g, m); g.emit({ e: 'orbitStopped', x: m.x, z: m.z }); } else { m.dead = true; m.ot = g.time; g.emit({ e: 'abmHit', own: m.owner, port: 1 }, g.inTouch(m.owner)); } return;
  }
  const S = G.sam; if (o.t > S.life) { puff(); return; } o.v = Math.min(S.speed, o.v + S.boost * dt); const d = gap(m, o), T = d / (o.v + 180), v = (k) => (m[k] - (o['p' + k] ?? m[k])) / dt, vx = v('x'), vy = v('y'), vz = v('z'); Object.assign(o, { px: m.x, py: m.y, pz: m.z });
  if (o.t > 0.35) { const w = S.turn * (1 + o.t) * dt, x = m.x + vx * T, y = Math.max(6, m.y + vy * T), z = m.z + vz * T; o.hdg = wrapAngle(o.hdg + clamp(wrapAngle(bearingTo(o.x, o.z, x, z) - o.hdg), -w, w)); o.pitch += clamp(Math.atan2(y - o.y, Math.hypot(x - o.x, z - o.z)) - o.pitch, -w, w); }
  const step = o.v * dt, c = Math.cos(o.pitch); o.x += Math.sin(o.hdg) * c * step; o.z -= Math.cos(o.hdg) * c * step; o.y = Math.max(3, o.y + Math.sin(o.pitch) * step); if (gap(m, o) > step + Math.hypot(vx, vy, vz) * dt * 0.5 + 14) return;
  if (g.random() < o.chance) { o.dead = true; stopped(g, m); } else puff();
}

/** A blast of any kind, as it is told to the players: what of the port stood too near to it */
export function felt(g, p, ev) {
  const H = G.harm[ev.k]; if (!H) return; for (const w of p.arms) {
    if (!works(w)) continue; const d = Math.hypot(w.x - ev.x, w.z - ev.z, (w.y - ev.y) * 0.5); if (d > H[0]) continue;
    w.hp = Math.max(0, w.hp - H[1] * (1 - 0.6 * (d / H[0]) ** 2)); if (w.hp > 0) continue; w.n = 0; g.emit({ e: 'portLost', p: w.p, w: w.i, x: r0(w.x), y: r0(w.y), z: r0(w.z) });
  }
}
export const armsSeen = (p) => p.arms.map((w) => r0(w.hp));
