// The people on the flight deck of an aircraft carrier, only for looks: each player's own game moves them. They wear the colour of their work: green for the catapults and
// the wires, yellow for those who direct, red for weapons, purple for fuel, blue for tugs, brown for the one who looks after a jet, white for safety. They walk about, crouch
// beside a jet that is being armed, hook on the next one, and run aside for whatever moves. `act` names the movement (tools/people/moves.mjs). No drawing here (crewjobs.js does that)
import { SPOTS, CATS, STRIP, ISLAND, DECK, onDeck } from '../sim/carrierplan.js';
import { wrapAngle, clamp } from '../sim/constants.js';

// What they wear: the colour of the shirt, the helmet and the float vest over it, and dark trousers
export const JERSEY = { green: 0x1f7a3c, yellow: 0xe0ac12, red: 0xa81f1c, purple: 0x55308a, blue: 0x1d4c9c, brown: 0x6b4526, white: 0xe4e6e2 };
const VEST = { green: 0x8d8060, yellow: 0xc79a1a, red: 0x8c1e1a, purple: 0x54307f, blue: 0x24477f, brown: 0x6a4a2c, white: 0xdadbd4 }, HAT = { green: 0x1f7a3c, yellow: 0xe0ac12, red: 0xb02622, purple: 0x5b3a8e, blue: 0x2a5aa8, brown: 0x6b4526, white: 0xe8e9e4 };
export const wearOf = (color, n) => ({ job: color, shirt: JERSEY[color], vest: n % 3 === 1 && color !== 'yellow' && color !== 'white' ? 0x9c8f6e : VEST[color], hat: HAT[color], legs: n % 4 === 2 ? 0x4a4436 : 0x1a2130, gloves: n % 3 ? 0x1a1a1c : 0x6e5a38 }); // canvas vests are as common as coloured ones
const JETS = SPOTS.map((s, i) => ({ ...s, i })).filter((s) => s.kind === 'jet'), WALK = 1.5, RUN = 4.6, TAU = Math.PI * 2;
// Places that nothing drives or flies over: between the noses of the jets, before and behind the island, between the bow catapults, by the helicopters, at the stern
const PLACES = [...JETS.filter((s) => s.z < 60).map((s) => [17.4, s.z + 7]), [17.4, -26.5], [19, 104.8], [23.5, 105.2], [28, 104.6], [5.6, -66], [4.6, -84], [3.6, -104], [2, -128], [-33.5, 77], [-33.5, 95], [-22.5, 122], [-33, 113], [14, 153]].filter(([x, z]) => onDeck(x, z));
const SAFETY = [-33.2, 113.5], BOWTEAM = [6.6, -58];
const TEAM = [['yellow', 'shooter'], ['yellow', 'director'], ['green', 'hook'], ['green', 'hook'], ['red', 'arms'], ['red', 'arms'], ['red', 'arms'], ['red', 'arms'], ['brown', 'nose'], ['brown', 'nose'], ['brown', 'nose'], ['white', 'safety'], ['white', 'safety'],
  ['purple', 'walk'], ['purple', 'walk'], ['blue', 'walk'], ['blue', 'walk'], ['green', 'walk'], ['green', 'walk'], ['green', 'walk'], ['yellow', 'walk'], ['white', 'walk'], ['blue', 'walk'], ['red', 'walk']];

// How a thing lies to somebody: metres to its right and behind its middle
const seen = (m, p) => { const dx = p.x - m.x, dz = p.z - m.z, s = Math.sin(m.h), c = Math.cos(m.h); return [dx * c + dz * s, -dx * s + dz * c]; };
const from = (m, a, b) => [m.x + a * Math.cos(m.h) - b * Math.sin(m.h), m.z + a * Math.sin(m.h) + b * Math.cos(m.h)];
const overStrip = (x, z, more = 0) => { const s = { x: STRIP.from[0], z: STRIP.from[1], h: STRIP.hdg }, [a, b] = seen(s, { x, z }); return Math.abs(a) < STRIP.wide / 2 + more && b < 5 ? Math.sign(a) || 1 : 0; };
const past = (a, b) => { for (let k = 0.05; k < 1; k += 0.05) { const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; if (x > ISLAND.x[0] - 1 && z > ISLAND.z[0] - 1 && z < ISLAND.z[1] + 1) return false; if (!onDeck(x, z)) return false; } return true; };
const crosses = (a, b) => { for (let k = 0; k <= 1; k += 0.1) if (overStrip(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 1)) return true; return false; };

const REST = ['ease', 'hips', 'talk', 'idle', 'idle', 'squat', 'point'], LOW = new Set(['fix', 'kneel', 'squat', 'ready', 'launch']), NONE = [0, 0]; // what those do who have nothing to do for the moment
export function newCrew(random = Math.random) {
  const list = TEAM.map(([color, role], n) => { const p = role === 'shooter' || role === 'director' || role === 'hook' ? [BOWTEAM[0] - 1 + (n % 2) * 1.6, BOWTEAM[1] - n * 1.7] : role === 'safety' ? [SAFETY[0] + n % 2, SAFETY[1] + (n % 2) * 1.8] : PLACES[(n * 5) % PLACES.length]; return { n, color, role, x: p[0] - Math.sign(p[0]) * random(), z: p[1] + random() - 0.5, h: random() * TAU, v: 0, home: p, goal: null, wait: random() * 12, kneel: 0, act: 'idle', look: [0, 0], size: 0.95 + random() * 0.09 }; });
  list.forEach((p, n) => { p.carries = p.role === 'walk' && n % 4 === 1; p.holds = p.color === 'blue' ? 'chocks' : 'toolbag'; p.wands = p.role === 'director'; p.y = DECK + 0.02; }); return { list };
}

// movers: aircraft that move on deck. sp: who stands on the spots. carts: what drives. landing: somebody comes in
export function crewStep(T, { movers, landing, sp = '', carts = [], parked = [] }, dt, random = Math.random) {
  const jets = movers.filter((m) => m.y > DECK - 3 && m.y < DECK + 5), calm = !landing && !jets.length, stands = SPOTS.filter((s, i) => /[\dx]/.test(sp[i] ?? '-')).concat(parked);
  const hooked = jets.find((m) => m.ct > 0 && m.ct <= 2 && m.v < 0.6), going = jets.find((m) => m.ct > 0 && m.ct <= 2 && m.v >= 0.6), next = jets.find((m) => m.ak === 2 && !m.ct && m.z < -24);
  if (hooked && T.jet !== hooked.i) { T.jet = hooked.i; T.since = 0; T.cat = hooked.ct - 1; } T.since = (T.since ?? 99) + dt; if (going) T.shot = 2.6; T.shot = Math.max(0, (T.shot ?? 0) - dt);
  const wants = JETS.filter((s) => /[0-8]/.test(sp[s.i] ?? '-'));
  for (const p of T.list) {
    p.wait -= dt; let goal = p.goal, pace = WALK * (p.pace ?? 1), face = null, act = null, job = false; const there = (q, d = 0.6) => Math.hypot(q[0] - p.x, q[1] - p.z) < d;
    if (p.role === 'hook' || p.role === 'shooter' || p.role === 'director') { // the team at the bow
      const k = p.n % 2, c = CATS[T.cat ?? 0], inner = c.name === 'cat1' ? -1 : 1, at = { x: c.from[0], z: c.from[1], h: c.hdg };
      if (p.role === 'hook') { goal = from(at, inner * (8.8 + k * 1.2), -5 + k * 5); if (hooked && T.since < 2.1) { goal = from(at, inner * (1.5 + k * 0.3), -5.4 + k * 9); pace = RUN; job = true; } else if (hooked) pace = RUN; if (there(goal) && (hooked || T.shot > 0)) act = job ? 'fix' : k ? 'squat' : 'ready'; }
      if (p.role === 'shooter') { goal = from(at, inner * 9.3, -13); if (there(goal, 1.5)) act = T.shot > 0 ? 'launch' : hooked && hooked.bu > 0 ? 'wind' : hooked ? 'stop' : p.act === 'launch' || p.act === 'wind' || p.act === 'stop' ? 'hips' : null; }
      if (p.role === 'director') { goal = next ? from(at, inner * 8.6, -17) : from(at, inner * 10.5, -9); if (next && there(goal, 2)) act = next.v > 0.5 ? (Math.abs(wrapAngle(next.h - c.hdg)) > 0.35 ? 'left' : 'come') : 'hips'; }
      face = hooked || T.shot > 0 ? (p.role === 'hook' && !job ? c.hdg : p.role === 'hook' ? Math.atan2(at.x - p.x, -(at.z - 5 - p.z)) : T.shot > 0 ? c.hdg : Math.atan2(at.x - p.x, -(at.z - p.z))) : next ? Math.atan2(next.x - p.x, -(next.z - p.z)) : null;
    } else if (p.role === 'arms') { // two and two beside a jet that is being armed
      const pair = Math.floor((p.n - 4) / 2), side = p.n % 2 ? 1 : -1, s = wants[pair % Math.max(1, wants.length)]; if (s && (pair < wants.length)) { goal = from(s, side * 2.5, 0.4 + pair * 0.8); if (there(goal, 0.7)) { const a = Math.sin((T.time ?? 0) * 0.23 + p.n * 1.9); act = a > 0.2 ? 'fix' : a > -0.4 ? 'kneel' : 'reach'; face = s.h - (side * Math.PI) / 2; } } else goal = PLACES[(p.n * 3) % 6];
    } else if (p.role === 'nose') { const s = JETS.filter((q) => /\d/.test(sp[q.i] ?? '-'))[(p.n - 8) * 2]; goal = s ? from(s, s.z > 100 ? 3.4 : -3.2, -7.2) : PLACES[p.n % 6]; if (there(goal, 0.7)) { face = s ? s.h + Math.PI + 0.5 * Math.sin((T.time ?? 0) * 0.1 + p.n) : null; act = ['ease', 'hips', 'idle'][Math.floor((T.time ?? 0) / 23 + p.n) % 3]; } }
    else if (p.role === 'safety') { goal = [SAFETY[0] + p.n % 2, SAFETY[1] + (p.n % 2) * 1.8]; face = Math.PI + 0.3; if (there(goal, 0.8)) act = landing ? (p.n % 2 ? 'hips' : 'paddles') : p.n % 2 ? 'talk' : 'ease'; }
    else if (!goal && p.wait <= 0) { const here = [p.x, p.z], ok = PLACES.filter((q) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); return d > 6 && d < 75 && past(here, q) && (calm || !crosses(here, q)); }); if (ok.length) { const q = ok[Math.floor(random() * ok.length)]; goal = p.goal = [q[0] + random() * 2 - 1, q[1] + random() * 2 - 1]; } else p.wait = 3; }
    // Out of the way of whatever moves, or is about to
    let vx = 0, vz = 0, run = false; const push = (x, z, k) => { vx += x * k; vz += z * k; };
    for (const m of jets) {
      const [a, b] = seen(m, p), jet = m.ak === 2, on = m.ct > 0, wide = jet ? 8.1 : 9.5, ahead = jet ? (on ? 200 : 21) : 9.5, behind = jet ? (m.th > 0.05 ? 19 : 11) : 11; if (job && on) continue; if (Math.abs(a) > wide || b < -ahead || b > behind) continue;
      const side = Math.sign(a) || 1, [x, z] = from({ x: 0, z: 0, h: m.h }, side, 0); push(x, z, 5); run = true; if (!on && b > 6) { const [q, r] = from({ x: 0, z: 0, h: m.h }, 0, 1); push(q, r, 2); }
    }
    const strip = landing || movers.some((m) => m.wire || m.aw) ? overStrip(p.x, p.z, 1.5) : 0; if (strip) { push(Math.cos(STRIP.hdg) * strip, Math.sin(STRIP.hdg) * strip, 5); run = true; if (p.goal && p.role === 'walk') p.goal = null; }
    if (run) { pace = RUN; act = null; face = null; } else if (goal) {
      const dx = goal[0] - p.x, dz = goal[1] - p.z, d = Math.hypot(dx, dz); if (landing && p.role !== 'safety' && crosses([p.x, p.z], goal)) { p.goal = null; p.wait = 4; } // not across the strip now
      else if (d > 0.35) { const v = Math.min(pace, 0.4 + d * 1.6); push(dx / d, dz / d, v); } else if (p.goal) { p.goal = null; p.wait = 6 + random() * 18; p.rest = REST[Math.floor(random() * REST.length)]; }
    }
    // Round what stands there, the island, the carts and each other
    if (Math.hypot(vx, vz) > 0.05 || run) for (const s of stands) { const [a, b] = seen(s, p), l = s.kind === 'jet' ? 9.6 : 7, w = s.kind === 'jet' ? 2 : 1.7; if (Math.abs(a) < w && Math.abs(b) < l && !job) { const f = (1 - Math.abs(a) / w) * 3 + 1, [x, z] = from({ x: 0, z: 0, h: s.h }, Math.sign(a) || 1, 0); push(x, z, f); if (b < -l + 2.5) { const [q, r] = from({ x: 0, z: 0, h: s.h }, 0, -1); push(q, r, 2); } } }
    for (const c of carts) { const [a, b] = seen(c, p); if (Math.abs(a) < 1.9 && b > (c.v > 0.5 ? -8 : -3) && b < 3) { const [x, z] = from({ x: 0, z: 0, h: c.h }, Math.sign(a) || 1, 0); push(x, z, 2.5); act = null; } }
    for (const o of T.list) if (o !== p) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 1e-3) push(dx / d + (p.v > 0.5 ? (dz / d) * 0.5 : 0), dz / d - (p.v > 0.5 ? (dx / d) * 0.5 : 0), 3 * (1.1 - d)); } // round each other, everybody on the same side
    const v = Math.hypot(vx, vz), most = run ? RUN : pace, k = v > most ? most / v : 1; p.sx = (p.sx ?? 0) + (vx * k - (p.sx ?? 0)) * Math.min(1, dt * (run ? 7 : 4)); p.sz = (p.sz ?? 0) + (vz * k - (p.sz ?? 0)) * Math.min(1, dt * (run ? 7 : 4)); if (LOW.has(act) && !run) p.sx = p.sz = 0;
    let x = p.x + p.sx * dt, z = p.z + p.sz * dt; if (x > ISLAND.x[0] + 2.4 && z > ISLAND.z[0] - 0.6 && z < ISLAND.z[1] + 1.4) { if (p.x <= ISLAND.x[0] + 2.4) x = p.x; else z = p.z; } if (!onDeck(x, z) || !onDeck(x + Math.sign(x), z)) { x = onDeck(x - Math.sign(x) * 0.5, p.z) ? x - Math.sign(x) * dt * 2 : p.x; z = p.z; if (p.goal) p.goal = null; }
    if (!onDeck(x, z)) { x = onDeck(p.x, p.z) ? p.x : p.x - Math.sign(p.x) * dt * 2; z = p.z; }
    p.v = Math.hypot(x - p.x, z - p.z) / Math.max(dt, 1e-3); p.x = x; p.z = z; const to = p.v > 0.35 ? Math.atan2(p.sx, -p.sz) : face; if (to !== null) p.h = wrapAngle(p.h + clamp(wrapAngle(to - p.h), -7 * dt, 7 * dt));
    p.act = p.v > (p.act === 'run' ? 2.4 : 2.9) ? 'run' : p.v > 0.3 ? (p.carries ? 'bag' : 'walk') : act ?? (p.role === 'walk' && p.wait > 0 && !p.goal ? p.rest ?? 'idle' : 'idle'); p.kneel = LOW.has(p.act) ? 1 : 0;
    if (p.act === 'walk' || p.act === 'idle') { const m = jets[0]; p.look = m && Math.hypot(m.x - p.x, m.z - p.z) < 60 ? [clamp(-wrapAngle(Math.atan2(m.x - p.x, -(m.z - p.z)) - p.h), -1, 1), 0] : NONE; } else p.look = NONE; // they keep an eye on what taxis
  }
  T.time = (T.time ?? 0) + dt;
}
