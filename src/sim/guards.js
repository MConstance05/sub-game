// What a destroyer has against torpedoes: a noisy decoy towed far behind it, noisemakers thrown into the sea to the side,
// and salvos of small rockets that go off in front of the torpedo. The first two only work on torpedoes that home.
import { WARSHIP, clamp, wrapAngle, bearingTo } from './constants.js';
import { afloat } from './shipwreck.js';
import { works } from './shipparts.js';
import { stray } from './escort.js';

const { decoy: TOW, bait: BAIT, salvo: SALVO } = WARSHIP, r0 = Math.round, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const guards = () => ({ tows: TOW.count, towIn: 0, rope: 0, baits: BAIT.count, baitIn: 0, salvos: SALVO.count, salvoIn: 0 });

// Torpedoes it can hear coming at it
const inbound = (g, q) => g.torpedoes.filter((t) => !t.dead && t.owner !== q.cid && !t.bait && gap(t, q) < 1100 && (t.ship === q || (gap(t, q) < (t.fast ? 1100 : 750) && Math.abs(wrapAngle(bearingTo(t.x, t.z, q.x, q.z) - t.hdg)) < 0.25))
  && !g.terrain.lineBlocked(q.x, -5, q.z, t.x, t.y, t.z));

export function workGuards(g, q, dt) {
  for (const k of ['towIn', 'baitIn', 'salvoIn']) q[k] = Math.max(0, q[k] - dt);
  // The towed decoy runs out on its cable, and follows wherever the stern has been
  const x = q.x - Math.sin(q.hdg) * 77, z = q.z + Math.cos(q.hdg) * 77; let tow = g.baits.find((b) => b.tow && b.ship === q);
  const winch = works(q, 'stern'); if (tow && !winch) { tow.dead = true; tow = null; } // the cable goes with the stern
  if (!tow && q.tows > 0 && q.towIn <= 0 && winch > 0.4) { tow = { id: g.nextId++, tow: true, ship: q, x, y: -3, z, hdg: q.hdg }; q.rope = 4; g.baits.push(tow); }
  if (tow) {
    q.rope = Math.min(TOW.astern, q.rope + TOW.pay * dt); const d = Math.hypot(tow.x - x, tow.z - z) || 1, k = Math.min(1, q.rope / d);
    tow.x = x + (tow.x - x) * k; tow.z = z + (tow.z - z) * k; tow.hdg = bearingTo(tow.x, tow.z, x, z); tow.y += (-TOW.deep * (q.rope / TOW.astern) - 2 - tow.y) * Math.min(1, dt);
  }
  if (q.hull < 10) return;
  const coming = inbound(g, q);
  for (const t of coming) if (tow && q.rope >= TOW.astern && t.ship === q && !(t.tried ??= new Set()).has(tow) && gap(t, q) < TOW.from) {
    if ((t.x - q.x) * Math.sin(q.hdg) - (t.z - q.z) * Math.cos(q.hdg) > 40) continue; // from ahead the ship itself is in between
    t.tried.add(tow); lure(g, t, tow, TOW.chance * (0.4 + 0.6 * winch), 'tow');
  }
  const wide = q.salvos > 1 && !coming.length && stray(g, q); if (wide) fireSalvo(g, q, wide, true); // an escort keeps the last salvo for itself
  const near = (l) => l.sort((a, b) => gap(a, q) - gap(b, q))[0];
  const first = near(coming.filter((t) => t.ship === q && !t.bait && gap(t, q) < BAIT.from && gap(t, q) > 200)); if (first && ![...(first.tried ?? [])].some((b) => b.n !== undefined)) throwBaits(g, q, first);
  const close = near(coming.filter((t) => !t.bait && (t.fast || gap(t, q) < SALVO.from) && !g.salvos.some((s) => s.t === t))); if (close) fireSalvo(g, q, close);
}
function lure(g, t, bait, chance, how) {
  if (g.random() >= chance) return; t.was = t.ship; t.ship = null; t.bait = bait; g.emit({ e: 'guarded', k: 'torpedo', how }, [t.owner]);
}

// Two noisemakers over the side the torpedo comes from, which stay behind while the ship runs on
function throwBaits(g, q, t) {
  if (q.baits <= 0 || q.baitIn > 0) return;
  const side = Math.sin(bearingTo(q.x, q.z, t.x, t.z) - q.hdg) < 0 ? -1 : 1, s = Math.sin(q.hdg), c = Math.cos(q.hdg), n = g.nextId;
  q.baits--; q.baitIn = BAIT.every;
  for (const [out, back] of BAIT.out) { const x0 = q.x + c * side * 9 - s * 20, z0 = q.z + s * side * 9 + c * 20; g.baits.push({ id: g.nextId++, n, ship: q, x0, z0, x: x0, y: 9, z: z0, X: q.x + c * side * out - s * back, Z: q.z + s * side * out + c * back, hdg: q.hdg + side * 1.57, t: 0 }); }
  g.emit({ e: 'baits', i: q.id, x: r0(q.x), z: r0(q.z) }, g.hearing({ ...q, y: -5, id: null }, 1800, false));
}
function moveBait(g, b, dt) {
  b.t += dt; const k = Math.min(1, b.t / BAIT.fly); if (b.t > BAIT.fly + BAIT.life) { b.dead = true; return; }
  if (!b.wet) {
    b.x = b.x0 + (b.X - b.x0) * k; b.z = b.z0 + (b.Z - b.z0) * k; b.y = 9 * (1 - k) + 26 * k * (1 - k) * 2; if (k < 1) return;
    b.wet = true; b.y = -1; if (g.terrain.heightAt(b.x, b.z) > -3) { b.dead = true; return; } g.emit({ e: 'splash', x: r0(b.x), z: r0(b.z), s: 1 });
  }
  b.y = Math.max(-BAIT.deep, b.y - 3 * dt, g.terrain.heightAt(b.x, b.z) + 2);
  for (const t of g.torpedoes) if (t.ship === b.ship && !t.dead && b.ship && !(t.tried ??= new Set()).has(b) && gap(t, b) < BAIT.from) {
    const twin = [...t.tried].some((o) => o.n === b.n); t.tried.add(b); if (!twin) lure(g, t, b, BAIT.chance, 'bait'); // one chance for each pair
  }
}

// Ten rockets that come down where the torpedo will be. One that has turned away meanwhile is safe
function fireSalvo(g, q, t, past = false) { // past: at one that is on its way to another ship
  const fit = works(q, 'mortars'); if (q.salvos <= 0 || q.salvoIn > 0 || !fit) return;
  const vx = Math.sin(t.hdg) * t.v, vz = -Math.cos(t.hdg) * t.v; let T = 2; for (let i = 0; i < 8; i++) T = SALVO.ready + Math.hypot(t.x + vx * T - q.x, t.z + vz * T - q.z) / SALVO.speed;
  const x = t.x + vx * T, z = t.z + vz * T, d = Math.hypot(x - q.x, z - q.z); if (d < SALVO.near || d > SALVO.far || (!past && vx * (q.x - x) + vz * (q.z - z)) < 0) return;
  let n = SALVO.count - q.salvos; if (!works(q, `mortars${(n % 2) + 1}`)) n++; q.salvos--; // from the launcher that still works
  q.salvoIn = SALVO.every / fit; g.salvos.push({ t, fit, x, z, y: t.y, at: g.time + T });
  g.emit({ e: 'udav', i: q.id, n, x: r0(x), y: r0(Math.min(-4, t.y)), z: r0(z), T: Math.round(T * 100) / 100 }, null);
}

export function workBaits(g, dt) {
  for (const b of g.baits) { if (!afloat(b.ship)) { if (b.tow) b.dead = true; } if (!b.tow && !b.dead) moveBait(g, b, dt); }
  g.salvos = g.salvos.filter((s) => {
    if (s.at > g.time) return true; const t = s.t; g.boom({ x: s.x, y: Math.min(-4, s.y), z: s.z }, 'rocket', t);
    if (!t.dead && gap(t, s) < SALVO.miss && g.random() < SALVO.chance * s.fit) { t.dead = true; g.emit({ e: 'guarded', k: 'torpedo', how: 'rocket' }, [t.owner]); }
    return false;
  });
  g.baits = g.baits.filter((b) => !b.dead);
}
// Where a torpedo that has taken a bait has to go. Once another one has blown that up it goes back to the ship
export function toBait(g, t) {
  const b = t.bait; if (b.dead) { t.bait = null; t.ship = afloat(t.was) ? t.was : null; return null; }
  const d = Math.hypot(b.x - t.x, b.z - t.z); if (Math.hypot(d, b.y - t.y) < 11) {
    t.dead = b.dead = true; if (b.tow) { b.ship.tows--; b.ship.towIn = TOW.again; b.ship.rope = 0; } else for (const o of g.baits) if (o.n === b.n) o.dead = true; // the blast puts out both
    g.burst(t); return null;
  }
  return { hdg: bearingTo(t.x, t.z, b.x, b.z), pitch: clamp(Math.atan2(b.y - t.y, Math.max(8, d)), -1, 1) };
}
export const baitsSeen = (g, near) => g.baits.filter(near).map((b) => ({ i: b.id, q: b.ship.id, ...(b.tow ? { tw: 1 } : b.wet ? {} : { fl: 1 }), x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, z: Math.round(b.z * 10) / 10, h: Math.round(b.hdg * 1000) / 1000 }));
