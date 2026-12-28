// How the fish live: when some come by, how a school keeps together, and what frightens it. Only for looks: every player's own game makes up its
// own, they are on no sonar, and nothing in a match depends on them. No drawing here (fish.js).
import { clamp, wrapAngle } from '../sim/constants.js';

const { sin, cos, min, max, hypot, atan2, abs, exp, PI } = Math;
// len: metres, many: how many together, cruise and burst: m/s, space: how far apart, in lengths, stride: how far one beat of the tail takes it, in lengths,
// shy: metres from a hull at which it turns away, turn: how fast it can turn, often: out of 100 that come by, far: metres off at which it appears
export const KINDS = {
  mackerel: { len: [0.62, 0.8], many: [70, 170], cruise: 2.6, burst: 9, space: 1.25, stride: 0.95, shy: 11, turn: 3.2, often: 33, far: 150 },
  jack: { len: [0.95, 1.3], many: [14, 42], cruise: 2.4, burst: 9, space: 1.35, stride: 0.95, shy: 12, turn: 2.4, often: 31, far: 160 },
  tuna: { len: [2.1, 2.9], many: [2, 7], cruise: 4.2, burst: 13, space: 1.9, stride: 1.05, shy: 15, turn: 1.3, often: 25, far: 200 },
  swordfish: { len: [4.2, 4.8], many: [1, 1], cruise: 3.6, burst: 15, space: 2, stride: 1, shy: 17, turn: 1, often: 8, far: 220 },
  shark: { len: [5.4, 6.2], many: [1, 1], cruise: 2.2, burst: 8, space: 2, stride: 0.75, shy: 9, turn: 0.55, often: 4, far: 230 },
};
export const WAITING = new Set(['swordfish', 'shark']); // being remade: neither in the sea nor in the guide until taken off this list
export const PAUSE = [60, 190], FIRST = [15, 60], MOST = 2, DEEPEST = 170; // seconds from when one has gone until the next comes by, how many at a time, and the depth in metres below which it is too dark for them

const pick = (r) => { const all = Object.entries(KINDS).filter(([name]) => !WAITING.has(name)); let k = r() * all.reduce((a, [, q]) => a + q.often, 0); for (const [name, q] of all) if ((k -= q.often) < 0) return name; return 'jack'; };

// One school, or one fish by itself, with its middle at x, y, z and on its way to h
export function createSchool(kind, n, { x, y, z, h, r = Math.random }) {
  const K = KINDS[kind], f = () => new Float32Array(n), s = { kind, K, n, x, y, z, h, p: 0, age: 0, stay: 28 + r() * 32, wander: r() * 100, fear: 0, flight: [0, 0], turn: 0, side: r() < 0.5 ? 1 : -1, round: 22 + K.len[1] * 1.5 + r() * 14, gone: 0, step: 0, px: f(), py: f(), pz: f(), vx: f(), vy: f(), vz: f(), ax: f(), ay: f(), az: f(), yaw: f(), pitch: f(), roll: f(), bend: f(), lift: f(), beat: f(), amp: f(), len: f(), seed: f(), scare: f(), flare: f() };
  const wide = K.space * (K.len[0] + K.len[1]) * 0.5 * 0.62 * n ** (1 / 3);
  for (let i = 0; i < n; i++) {
    let a, b, c; do { a = r() * 2 - 1; b = r() * 2 - 1; c = r() * 2 - 1; } while (a * a + b * b + c * c > 1);
    const side = a * wide * 1.1, on = c * wide * 1.7; s.px[i] = x + cos(h) * side + sin(h) * on; s.py[i] = y + b * wide * 0.65; s.pz[i] = z + sin(h) * side - cos(h) * on;
    s.vx[i] = sin(h) * K.cruise; s.vz[i] = -cos(h) * K.cruise; s.yaw[i] = h; s.len[i] = K.len[0] + (K.len[1] - K.len[0]) * r(); s.seed[i] = r(); s.beat[i] = r() * 6.283; s.amp[i] = 0.6;
  }
  return s;
}

// The nearest place on a threat, which is a line `half` metres long either way along its heading
function nearest(t, x, y, z, out) {
  const s = sin(t.h ?? 0), c = -cos(t.h ?? 0), k = clamp((x - t.x) * s + (z - t.z) * c, -(t.half ?? 0), t.half ?? 0); out[0] = x - (t.x + s * k); out[1] = y - (t.y + sin(t.p ?? 0) * k); out[2] = z - (t.z + c * k); return max(0.01, hypot(out[0], out[1], out[2]));
}

const away = [0, 0, 0];
// world: { x, y, z: the eye, threats: [{ x, y, z, h, p, half, wide, k }], floorAt(x, z) }
export function moveSchool(s, dt, world) {
  const { K, n, px, py, pz, vx, vy, vz, ax, ay, az } = s; dt = min(dt, 0.05); if (!(dt > 0)) return; s.age += dt; s.step = (s.step + 1) % 3;
  let mx = 0, my = 0, mz = 0; for (let i = 0; i < n; i++) { mx += px[i]; my += py[i]; mz += pz[i]; } s.x = mx /= n; s.y = my /= n; s.z = mz /= n;

  // The way of the whole school. For a while it goes round whoever is looking, and then on its way
  s.wander += dt; const drift = 0.35 * sin(s.wander * 0.31) + 0.25 * sin(s.wander * 0.13 + 2); let want = s.h + drift * 0.6, level = 0;
  if (world && s.age < s.stay && !s.fear) { const dx = world.x - mx, dz = world.z - mz, d = hypot(dx, dz), to = atan2(dx, -dz), near = clamp((d - s.round) / 30, -1, 1); want = to + s.side * (PI / 2) * (1 - near) + drift * 0.5; level = clamp((world.y + 5 * sin(s.wander * 0.17) - my) * 0.03, -0.25, 0.25); }
  s.fear = max(0, s.fear - dt * 0.35); if (s.fear > 0) want = atan2(s.flight[0], -s.flight[1]);
  if (world) {
    const look = 14 + K.cruise * 5, here = world.floorAt(mx, mz), on = world.floorAt(mx + sin(s.h) * look, mz - cos(s.h) * look), least = max(here, on) + 5 + n * 0.02;
    if (my < least + 6) level = clamp((least + 6 - my) * 0.06, level, 0.7);
    if (on > -14) want = s.h + (world.floorAt(mx + sin(s.h + 1) * look, mz - cos(s.h + 1) * look) < world.floorAt(mx + sin(s.h - 1) * look, mz - cos(s.h - 1) * look) ? 1.4 : -1.4);
    if (my > -7) level = min(level, (-7 - my) * 0.08);
  }
  const rate = min(K.turn * 0.22, 0.5) * (1 + 2 * s.fear), to = clamp(wrapAngle(want - s.h) * 0.9, -rate, rate); s.turn += (to - s.turn) * min(1, dt * 1.6); s.h = wrapAngle(s.h + s.turn * dt); s.p += (clamp(level, -0.6, 0.6) - s.p) * min(1, dt * 0.8);
  const gx = sin(s.h) * cos(s.p), gy = sin(s.p), gz = -cos(s.h) * cos(s.p), room = K.space * (K.len[0] + K.len[1]) * 0.5, sight = room * 2.6, wide = room * 0.75 * n ** (1 / 3) + 0.5;

  const near = (world?.threats ?? []).filter((t) => hypot(t.x - mx, t.y - my, t.z - mz) < (t.half ?? 0) + (t.wide ?? 0) + K.shy * 1.2 + wide * 5 + 10);
  for (let i = 0; i < n; i++) {
    const x = px[i], y = py[i], z = pz[i];
    if (i % 3 === s.step || s.age < 0.1) { // each thinks at every third picture
      let sx = 0, sy = 0, sz = 0, ox = 0, oy = 0, oz = 0, m = 0;
      if (n > 1) for (let j = 0; j < n; j++) {
        if (j === i) continue; const dx = px[j] - x; if (dx > sight || dx < -sight) continue; const dz = pz[j] - z; if (dz > sight || dz < -sight) continue; const dy = (py[j] - y) * 1.25, q = dx * dx + dy * dy + dz * dz; if (q > sight * sight) continue;
        const d = Math.sqrt(q) + 0.01; m++; ox += vx[j]; oy += vy[j]; oz += vz[j]; if (s.scare[j] > s.scare[i]) s.scare[i] += (s.scare[j] - s.scare[i]) * 0.12; // fright runs through the school
        if (d < room) { const k = (room / d - 1) / d; sx -= dx * k; sy -= dy * k; sz -= dz * k; }
      }
      const c = K.cruise * (0.92 + 0.16 * s.seed[i]), own = s.age * 0.7 + s.seed[i] * 60; let fx = sx * 2.4, fy = sy * 2.4, fz = sz * 2.4;
      if (m) { fx += (ox / m - vx[i]) * 0.9; fy += (oy / m - vy[i]) * 0.9; fz += (oz / m - vz[i]) * 0.9; }
      fx += (gx * c - vx[i]) * 0.8; fy += (gy * c - vy[i]) * 0.8; fz += (gz * c - vz[i]) * 0.8;
      const lx = mx - x, ly = my - y, lz = mz - z, along = lx * gx + lz * gz, out = hypot(lx - gx * along * 0.45, ly * 1.7, lz - gz * along * 0.45), pull = out > wide ? min(1.6, (out - wide) * 0.35 / room) / out : 0.02 / room; fx += lx * pull * 1.4; fy += ly * pull * 2; fz += lz * pull * 1.4; // an egg, longer than wide
      fx += sin(own * 1.3) * 0.35; fy += sin(own * 0.9 + 1) * 0.16; fz += cos(own * 1.1) * 0.35;
      for (const t of near) {
        const d = nearest(t, x, y, z, away) - (t.wide ?? 0), shy = K.shy * (t.k ?? 1) * (0.8 + 0.4 * s.seed[i]); if (d > shy) continue;
        const k = 1 - max(d, 0) / shy, l = hypot(away[0], away[1], away[2]), push = (6 + 26 * k) * k; fx += (away[0] / l) * push; fy += (away[1] / l) * push * 0.6; fz += (away[2] / l) * push; s.scare[i] = max(s.scare[i], min(1, k * 1.7));
      }
      if (world) { const low = world.floorAt(x, z) + 1.5; if (y < low + 3) fy += (low + 3 - y) * 3; if (y > -3.5) fy -= (y + 3.5) * 3; const e = hypot(x - world.x, y - world.y, z - world.z), clear = 7 + K.len[1] * 2; if (e < clear) { const k = (9 * (1 - e / clear)) / e; fx += (x - world.x) * k; fy += (y - world.y) * k; fz += (z - world.z) * k; } } // not into the eye
      if (s.fear > 0) { const k = s.fear * 9; fx += s.flight[0] * k; fz += s.flight[1] * k; s.scare[i] = max(s.scare[i], s.fear); }
      ax[i] = fx; ay[i] = fy; az[i] = fz;
    }
    const scare = (s.scare[i] *= exp(-dt * 0.55)), top = K.cruise * 1.35 + (K.burst - K.cruise) * scare, was = hypot(vx[i], vy[i], vz[i]);
    let ux = vx[i] + ax[i] * dt, uy = vy[i] + ay[i] * dt, uz = vz[i] + az[i] * dt; const flat = hypot(ux, uz); uy = clamp(uy, -flat * 0.75, flat * 0.75); let v = hypot(ux, uy, uz); const go = clamp(v, K.cruise * 0.55, top); 
    // It can only turn so fast, so it swims in curves
    const old = s.yaw[i], turning = K.turn * (1 + 1.6 * scare), aim = wrapAngle(atan2(ux, -uz) - old), by = clamp(aim, -turning * dt, turning * dt), yaw = wrapAngle(old + by), rise = clamp(atan2(uy, flat), -0.75, 0.75), pw = s.pitch[i], pitch = pw + clamp(rise - pw, -turning * 0.6 * dt, turning * 0.6 * dt);
    vx[i] = sin(yaw) * cos(pitch) * go; vy[i] = sin(pitch) * go; vz[i] = -cos(yaw) * cos(pitch) * go; px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; s.yaw[i] = yaw; s.pitch[i] = pitch;
    // What its body does with that
    const soft = 1 - exp(-dt * 7), w = by / dt, push = clamp((go - was) / dt / K.cruise, -0.4, 1.5), L = s.len[i], rest = 0.5 + 0.5 * sin(s.age * (0.9 + s.seed[i]) * 1.5 + s.seed[i] * 40), drive = clamp(0.3 + 0.55 * rest + push * 0.5 + abs(w) * 0.15 + scare * 0.55, 0.22, 1.6);
    s.bend[i] += (clamp((w * L) / max(go, 1) , -1, 1) - s.bend[i]) * soft; s.lift[i] += (clamp((((pitch - pw) / dt) * L) / max(go, 1), -0.5, 0.5) - s.lift[i]) * soft; s.roll[i] += (clamp(w * 0.42, -0.95, 0.95) + 0.05 * sin(s.age * 0.8 + s.seed[i] * 50) - s.roll[i]) * (1 - exp(-dt * 4)); s.amp[i] += (drive - s.amp[i]) * (1 - exp(-dt * 4)); s.beat[i] = (s.beat[i] + ((dt * 6.283 * go) / (K.stride * L)) * (0.55 + 0.45 * min(1, s.amp[i]))) % 6283.185;
    s.flare[i] += (clamp(-push * 0.7 + abs(w) * 0.35 + 0.12 * sin(s.age * 1.1 + s.seed[i] * 30) - scare * 0.5, -0.5, 0.9) - s.flare[i]) * (1 - exp(-dt * 5));
  }
}

// An explosion: they shoot off, away from it
export function startle(s, x, y, z, reach) {
  const dx = s.x - x, dz = s.z - z, d = hypot(dx, s.y - y, dz); if (d > reach) return false; const l = max(0.01, hypot(dx, dz)); s.fear = clamp(1.6 * (1 - d / reach) + 0.35, 0, 1); s.flight = [dx / l, dz / l]; s.stay = 0; return true;
}

// Which are there, and when the next come by
export function createSea(r = Math.random) {
  const between = ([a, b]) => a + (b - a) * r(), schools = []; let wait = between(FIRST), was = null, vx = 0, vz = 0;
  // A place far off from which they will pass close by: ahead of whoever is on the way somewhere, and else anywhere
  function arrive(world, kind = pick(r)) {
    const K = KINDS[kind], v = hypot(vx, vz), few = K.many[1] < 50 && K.many[1] > 1 && r() < 0.22, n = few ? 1 : Math.round(between(K.many)); 
    for (let go = 0; go < 9; go++) {
      const a = v > 2.5 ? atan2(vx, -vz) + (r() - 0.5) * 0.9 : r() * 2 * PI, x = world.x + sin(a) * K.far, z = world.z - cos(a) * K.far, y = clamp(world.y + 4 + (r() - 0.6) * 22, -DEEPEST, -8), wide = 5 + n * 0.06; let floor = -1e9; for (const k of [1, 0.75, 0.5]) floor = max(floor, world.floorAt(world.x + sin(a) * K.far * k, world.z - cos(a) * K.far * k));
      if (floor > -26 || max(y, floor + 8 + wide) > min(-8, world.y + 30)) continue;
      const side = (18 + r() * 22) * (r() < 0.5 ? 1 : -1), T = K.far / (v + K.cruise), tx = world.x + vx * T + cos(a) * side, tz = world.z + vz * T + sin(a) * side; // where they will meet
      const s = createSchool(kind, n, { x, y: max(y, floor + 8 + wide), z, h: atan2(tx - x, -(tz - z)), r }); schools.push(s); return s;
    }
    return null;
  }
  return {
    schools, arrive,
    clear() { schools.length = 0; wait = between(FIRST); was = null; },
    scare(x, y, z, reach) { for (const s of schools) startle(s, x, y, z, reach); },
    // world as above. No new ones come while calm is false
    update(dt, world, calm = true) {
      if (was && dt > 0) { const k = min(1, dt * 0.7), ux = (world.x - was[0]) / dt, uz = (world.z - was[1]) / dt; if (hypot(ux, uz) < 60) { vx += (ux - vx) * k; vz += (uz - vz) * k; } } was = [world.x, world.z];
      if (calm && world.y > -DEEPEST - 10) { wait -= schools.length ? dt * 0.12 : dt; if (wait < 0) { wait = schools.length < MOST && arrive(world) ? between(PAUSE) : 8; } }
      for (const s of schools) { moveSchool(s, dt, world); const d = hypot(s.x - world.x, s.y - world.y, s.z - world.z); s.gone = d > (s.age > s.stay ? s.K.far * 0.75 : s.K.far + 45) ? s.gone + dt : max(0, s.gone - dt); }
      for (let i = schools.length; i--;) if (schools[i].gone > 2) schools.splice(i, 1);
    },
  };
}
