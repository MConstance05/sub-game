// Help from above. A radio buoy floats up from the boat and links it with aircraft: a radar plane that circles over the
// place for a while, and a helicopter that hunts with a sonar on a cable and drops mines. Whoever they are looking for can
// destroy the buoy, which cuts the link, or shoot the aircraft down with surface-to-air missiles.
import { BUOY, AWACS, HELI, SAM, MINE, WORLD, ICBM, PRACTICE, SUB, ANTI, QUIET, clamp, wrapAngle, bearingTo } from './constants.js';
import { identify } from './traffic.js';

const r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
export const airKit = () => ({ buoys: BUOY.count, buoyCd: 0, buoyRestock: 0, awacs: AWACS.count, heli: HELI.count, awacsRestock: 0, heliRestock: 0, sams: SAM.count, samCd: 0, samRestock: 0 });
const others = (g, id) => [...g.subs.keys()].filter((k) => k !== id);
const working = (g, id) => g.buoys.find((b) => b.owner === id && !b.dead && b.up >= BUOY.start) ?? null;
// Who talks to the aircraft: a buoy that works, or else the boat itself while its mast reaches the air
export const linked = (g, id) => { const b = working(g, id), s = g.subs.get(id); return b ?? (s?.alive && -s.y <= SUB.periscopeDepth ? { owner: id, x: s.x, z: s.z, boat: s } : null); };

export function airAction(g, s, m) {
  if (m.a === 'buoy') dropBuoy(g, s); else if (m.a === 'awacs') callPlane(g, s); else if (m.a === 'heli') callHeli(g, s, m); else if (m.a === 'sam') fireSam(g, s, m); else return false;
  return true;
}

// ---- the radio buoy ---------------------------------------------------------
export function dropBuoy(g, s) {
  if (s.buoys <= 0 || s.buoyCd > 0 || -s.y > BUOY.deepest || Math.abs(s.v) > BUOY.fastest) return false;
  if (g.buoys.some((b) => b.owner === s.id && !b.dead)) return false; // one at a time
  s.buoys--; s.buoyCd = BUOY.cooldown;
  const back = 30, x = s.x - Math.sin(s.hdg) * back, z = s.z + Math.cos(s.hdg) * back;
  g.buoys.push({ id: g.nextId++, owner: s.id, x, y: Math.min(s.y + 6, -0.5), z, up: 0, left: BUOY.life, known: new Set(), dead: false });
  g.emit({ e: 'buoy' }, [s.id]);
  return true;
}
export function endBuoy(g, b, why) {
  if (b.dead) return;
  b.dead = true; g.emit({ e: 'buoyEnd', own: b.owner, why, x: r1(b.x), y: r1(b.y), z: r1(b.z) }, [b.owner, ...b.known]);
}
// Using the radio gives the buoy's place away to everyone. Without a buoy it gives away the boat
function transmit(g, b, what, more = {}) {
  for (const id of others(g, b.owner)) if (!b.boat) b.known.add(id); else if (!g.sameSide(id, b.owner)) g.reveal(id, b.owner, BUOY.boat);
  g.emit({ e: 'called', k: what, own: b.owner, x: r0(b.x), z: r0(b.z), ...(b.boat && { s: 1 }), ...more });
}

// ---- the aircraft -------------------------------------------------------------
function callPlane(g, s) {
  const b = linked(g, s.id); if (!b || s.awacs <= 0) return;
  s.awacs--; const a = Math.atan2(b.x, -b.z) + (g.random() - 0.5), D = WORLD.half + 700;
  g.aircraft.push({ id: g.nextId++, kind: 'plane', owner: s.id, x: Math.sin(a) * D, y: AWACS.height, z: -Math.cos(a) * D, hdg: a + Math.PI, pitch: 0, roll: 0, v: AWACS.speed, cx: b.x, cz: b.z, state: 'come', left: AWACS.stay, look: 0, flares: AWACS.flares });
  transmit(g, b, 'plane');
}
function callHeli(g, s, m) {
  const b = linked(g, s.id); if (!b || s.heli <= 0 || ![m.x, m.z].every(Number.isFinite) || Math.hypot(m.x, m.z) > WORLD.battleRadius || g.terrain.heightAt(m.x, m.z) > -HELI.shallow) return;
  s.heli--; const a = Math.atan2(m.x, -m.z) + (g.random() - 0.5) * 1.6, x = m.x + Math.sin(a) * HELI.from, z = m.z - Math.cos(a) * HELI.from;
  g.aircraft.push({ id: g.nextId++, kind: 'heli', owner: s.id, x, y: HELI.cruise, z, hdg: a + Math.PI, pitch: 0, roll: 0, v: HELI.speed, cx: m.x, cz: m.z, tx: m.x, tz: m.z, state: 'come', left: HELI.stay, cable: 0, t: 0, mines: HELI.mines, drops: 0, flares: HELI.flares });
  transmit(g, b, 'heli');
}

// Over land they stay well clear of it
const clear = (g, x, z, v, h) => { let top = 0; for (const f of [0, 80, 160, 260]) top = Math.max(top, g.terrain.heightAt(x + v[0] * f, z + v[1] * f)); return top + h; };

function movePlane(g, q, dt) {
  const A = AWACS, gone = q.state === 'go'; let want;
  if (gone) want = Math.atan2(q.x, -q.z); else {
    const d = Math.hypot(q.x - q.cx, q.z - q.cz), b = bearingTo(q.x, q.z, q.cx, q.cz); // a wide left-hand circle round the place
    want = b + clamp((A.circle * 2 - d) / A.circle, 0, 1.3) * (Math.PI / 2) * clamp(A.circle / Math.max(d, 1), 0.2, 1.25);
    if (q.state === 'come' && d < A.circle + 250) { q.state = 'on'; g.emit({ e: 'onStation', k: 'plane', own: q.owner }, [q.owner]); }
    if (q.state === 'on' && (q.left -= dt) <= 0) { q.state = 'go'; g.emit({ e: 'leaving', k: 'plane' }, [q.owner]); }
  }
  const turn = clamp(wrapAngle(want - q.hdg) * 0.8, -A.turn, A.turn); q.hdg = wrapAngle(q.hdg + turn * dt); q.roll += (turn * 2.2 - q.roll) * Math.min(1, dt);
  q.x += Math.sin(q.hdg) * q.v * dt; q.z -= Math.cos(q.hdg) * q.v * dt;
  if (gone && Math.hypot(q.x, q.z) > WORLD.half + 900) { q.dead = true; return; }
  if (q.state !== 'on' || (q.look -= dt) > 0) return;
  q.look = A.every; if (!linked(g, q.owner)) return; // nobody is receiving
  const s = g.subs.get(q.owner); if (!s?.alive) return;
  for (const o of g.subs.values()) if (o !== s && o.alive && !g.sameSide(o.id, s.id) && -o.y <= A.depth && inSight(q, o)) {
    const a = g.random() * 6.283, r = Math.sqrt(g.random()) * A.error * 0.8;
    g.contact(s.id, o.id).sat = { x: o.x + Math.sin(a) * r, z: o.z + Math.cos(a) * r, until: g.time + A.every + 1.5, err: A.error, radar: true };
  }
  for (const o of g.traffic) if (o.kind === 'ship' && inSight(q, o)) identify(g, s.id, o);
}
// The circle a radar plane watches stays put under its track
const inSight = (q, o) => Math.hypot(o.x - q.cx, o.z - q.cz) < AWACS.sees;
export const radarSees = (g, id, o) => !!linked(g, id) && g.aircraft.some((q) => q.owner === id && q.kind === 'plane' && q.state === 'on' && inSight(q, o));

function moveHeli(g, q, dt) {
  const H = HELI, over = -q.y; let to = { x: q.tx, z: q.tz }, high = H.hover;
  if (q.state !== 'come' && q.state !== 'go') q.left -= dt;
  q.t += dt;
  const d = Math.hypot(to.x - q.x, to.z - q.z), wet = q.state === 'dip' || q.state === 'reel';
  if (q.state === 'come' && d < 60) { q.state = 'move'; g.emit({ e: 'onStation', k: 'heli', own: q.owner }, [q.owner]); }
  if (q.state === 'move' && d < 14 && q.v < 5) { q.state = 'dip'; q.t = 0; q.pings = 0; }
  if (q.state === 'dip') {
    q.cable = Math.min(1, q.cable + dt / H.lower);
    if (q.cable === 1 && q.t > H.lower + 0.6 + q.pings * H.every) {
      q.pings++; const at = { x: q.x, y: -H.dip, z: q.z }, found = listen(g, q, at);
      if (found) { q.found = found.id; q.state = 'reel'; q.after = 'run'; } else if (q.pings >= H.pings) { q.state = 'reel'; q.after = 'next'; }
    }
  }
  if (q.state === 'reel' && (q.cable = Math.max(0, q.cable - dt / H.reel)) === 0) {
    if (q.after === 'run') { q.state = 'run'; q.t = 0; q.drops = Math.min(H.drop, q.mines); aim(g, q); }
    else { // a new place near the one it was sent to
      const a = g.random() * 6.283, r = 120 + g.random() * 220, x = q.cx + Math.sin(a) * r, z = q.cz + Math.cos(a) * r;
      if (g.terrain.heightAt(x, z) < -H.shallow) { q.tx = x; q.tz = z; } q.state = 'move';
    }
  }
  if (q.state === 'run' && (d < 9 || q.t > 14)) {
    dropMine(g, q); q.mines--; q.drops--;
    if (q.drops > 0) { q.tx += q.sx; q.tz += q.sz; q.t = 0; } else { q.state = 'move'; }
  }
  if ((q.left <= 0 && ['move', 'dip', 'reel'].includes(q.state)) || (q.mines <= 0 && q.state === 'move')) { if (q.cable > 0) q.cable = Math.max(0, q.cable - dt / H.reel); else { q.state = 'go'; g.emit({ e: 'leaving', k: 'heli' }, [q.owner]); } }
  if (q.state === 'go') { const a = Math.atan2(q.x, -q.z); q.tx = q.x + Math.sin(a) * 900; q.tz = q.z - Math.cos(a) * 900; to = { x: q.tx, z: q.tz }; high = H.cruise; if (Math.hypot(q.x, q.z) > WORLD.half) { q.dead = true; return; } }
  if (q.state === 'come' && d > 260) high = H.cruise;
  // It leans into its turns, noses down to go and up to stop
  const far = Math.hypot(to.x - q.x, to.z - q.z), b = bearingTo(q.x, q.z, to.x, to.z), pace = wet ? 0 : Math.min(q.state === 'run' ? H.dash : H.speed, far * 0.42), was = q.v;
  if (far > 12) q.hdg = wrapAngle(q.hdg + clamp(wrapAngle(b - q.hdg), -H.turn * dt, H.turn * dt));
  q.v += clamp(pace * Math.max(0, Math.cos(wrapAngle(b - q.hdg))) - q.v, -H.brake * dt, H.accel * dt);
  const vx = Math.sin(q.hdg) * q.v, vz = -Math.cos(q.hdg) * q.v; q.x += vx * dt; q.z += vz * dt;
  const y = Math.max(high, clear(g, q.x, q.z, [Math.sin(q.hdg), -Math.cos(q.hdg)], high * 0.8)); q.y += clamp(y - q.y, -9 * dt, 12 * dt);
  q.pitch += (clamp(((was - q.v) / dt) * 0.028 - q.v * 0.0016, -0.3, 0.28) - q.pitch) * Math.min(1, dt * 2.5); q.roll += (clamp(wrapAngle(b - q.hdg), -1, 1) * (far > 12 ? clamp(q.v / 60, 0, 1) * 0.6 : 0) - q.roll) * Math.min(1, dt * 2);
  // Boats near the surface hear the rotor
  for (const s of g.subs.values()) if (s.alive && s.id !== q.owner && -s.y <= H.heardTo && Math.hypot(s.x - q.x, s.z - q.z) < H.heard && !(g.time - (s.rotor ?? -99) < 25)) { s.rotor = g.time; g.emit({ e: 'rotor', x: r0(q.x), z: r0(q.z) }, [s.id]); }
}
// One pulse of the sonar on the cable. Those it reaches hear it, whether it finds them or not
function listen(g, q, at) {
  const H = HELI; let best = null, near = Infinity; const to = [];
  for (const s of g.subs.values()) {
    if (!s.alive) continue;
    const d = Math.hypot(s.x - at.x, s.y - at.y, s.z - at.z); if (d < H.reach * 2.2 || s.id === q.owner) to.push(s.id);
    if (g.sameSide(s.id, q.owner)) continue;
    const r = H.reach * (1 - 0.5 * g.floorCover(s)) * (1 - 0.45 * g.atRest(s));
    if (d < r && d < near && !g.terrain.lineBlocked(at.x, at.y, at.z, s.x, s.y, s.z) && g.random() < H.finds) { best = s; near = d; }
  }
  g.emit({ e: 'dipPing', own: q.owner, x: r0(at.x), y: r0(at.y), z: r0(at.z) }, to);
  if (best) {
    g.emit({ e: 'dipFound', own: q.owner }, [best.id, q.owner]);
    if (linked(g, q.owner)) g.reveal(q.owner, best.id, H.shows);
  }
  return best;
}
// Where the boat it has just found will be by the time the mines are down, and across its way for the second one
function aim(g, q) {
  const s = g.subs.get(q.found), H = HELI; if (!s?.alive) { q.state = 'move'; return; }
  let x = s.x, z = s.z; for (let i = 0; i < 3; i++) { const t = Math.hypot(x - q.x, z - q.z) / H.dash + 3 + -s.y / H.sink; x = s.x + Math.sin(s.hdg) * s.v * t; z = s.z - Math.cos(s.hdg) * s.v * t; }
  const a = g.random() * 6.283, r = g.random() * H.miss, w = g.random() < 0.5 ? 1 : -1;
  q.sx = Math.sin(s.hdg + w * 0.9) * 75; q.sz = -Math.cos(s.hdg + w * 0.9) * 75; q.tx = x + Math.sin(a) * r - q.sx * 0.3; q.tz = z + Math.cos(a) * r - q.sz * 0.3; q.deep = clamp(-s.y, 8, 250);
}
function dropMine(g, q) {
  const vx = Math.sin(q.hdg) * q.v, vz = -Math.cos(q.hdg) * q.v;
  g.mines.push({ id: g.nextId++, owner: q.owner, age: 0, wait: 0, hdg: q.hdg, vx, vz, vy: 0, fall: q.deep, known: new Map(), x: q.x, y: q.y - 2, z: q.z });
  g.emit({ e: 'heliDrop', x: r0(q.x), z: r0(q.z), own: q.owner }, g.hearing({ ...q, id: null }, 1500, false));
}
// A mine from the air: it falls, splashes, and sinks to the depth it was set to. Returns true while it is on its way
export function sinkMine(g, m, dt) {
  if (m.y > 0) { m.vy -= 9.8 * dt; m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt; if (m.y <= 0) { m.y = -0.1; g.emit({ e: 'splash', x: r1(m.x), z: r1(m.z), s: 1 }); } if (g.terrain.heightAt(m.x, m.z) > m.y) m.dead = true; return true; }
  m.y -= HELI.sink * dt; const floor = g.terrain.heightAt(m.x, m.z) + 1.5;
  if (-m.y >= m.fall || m.y <= floor) { m.y = Math.max(m.y, floor); m.fall = null; }
  m.age = Math.max(m.age, m.fall === null ? 6 : MINE.arm); // it is live from the moment it is in the water
  return false;
}

function down(g, q, by, why) {
  if (q.state === 'fall' || q.dead) return;
  q.state = 'fall'; q.t = 0; q.vy = q.kind === 'heli' ? 2 : 0; q.cable = 0; q.spin = (g.random() < 0.5 ? -1 : 1) * (q.kind === 'heli' ? 4 : 0.7);
  g.emit({ e: 'airDown', k: q.kind, own: q.owner, by: by ?? null, why, x: r0(q.x), y: r0(q.y), z: r0(q.z) });
}
function fall(g, q, dt) {
  q.t += dt; q.vy -= (q.kind === 'heli' ? 6 : 7) * dt; q.v *= Math.exp(-dt * (q.kind === 'heli' ? 0.7 : 0.05));
  q.hdg = wrapAngle(q.hdg + q.spin * (q.kind === 'heli' ? 1 : 0.15) * dt); q.roll += q.spin * (q.kind === 'heli' ? 0.12 : 0.6) * dt; q.pitch += (Math.atan2(q.vy, Math.max(20, q.v)) * 0.8 - q.pitch) * Math.min(1, dt);
  q.x += Math.sin(q.hdg) * q.v * dt; q.z -= Math.cos(q.hdg) * q.v * dt; q.y += q.vy * dt;
  const land = Math.max(0, g.terrain.heightAt(q.x, q.z));
  if (q.y > land) return;
  q.dead = true; g.emit({ e: 'crash', k: q.kind, x: r0(q.x), y: r0(land), z: r0(q.z), w: land > 0 ? 0 : 1 });
}

// ---- surface-to-air missiles ----------------------------------------------------
export const seesAir = (g, s, q) => q.owner === s.id || g.mastUp(s) || (-s.y <= HELI.heardTo && Math.hypot(q.x - s.x, q.z - s.z) < HELI.heard) || radarSees(g, s.id, q);
export function fireSam(g, s, m = {}) {
  const M = SAM; if (s.sams <= 0 || s.samCd > 0 || -s.y > M.depth) return false;
  const list = g.aircraft.filter((q) => q.state !== 'fall' && !g.sameSide(q.owner, s.id) && seesAir(g, s, q) && Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < M.range);
  const q = list.find((o) => `a${o.id}` === m.lock) ?? list.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
  if (!q) { g.emit({ e: 'samNo' }, [s.id]); return false; }
  const x = s.x - Math.sin(s.hdg) * 14, z = s.z + Math.cos(s.hdg) * 14, hdg = bearingTo(x, z, q.x, q.z);
  s.sams--; s.samCd = M.cooldown; s.transient = Math.max(s.transient, 0.4); s.flare = Math.max(s.flare, ANTI.exposed);
  if (g.practice && s.sams === 0) s.samRestock = M.restock;
  g.sams.push({ id: g.nextId++, owner: s.id, target: q, x, y: Math.min(-0.5, s.y + 6), z, hdg, pitch: Math.PI / 2, v: M.rise, t: 0, air: false });
  g.emit({ e: 'sam', own: s.id, x: r1(x), y: r1(s.y), z: r1(z) }, [...new Set([...g.hearing(s, ANTI.heard, true), q.owner])]);
  return true;
}
function moveSam(g, m, dt) {
  const M = SAM; m.t += dt;
  if (!m.air) { m.y += M.rise * dt; if (m.y >= 0) { m.air = true; m.t = 0; m.v = 60; g.emit({ e: 'breach', x: r1(m.x), z: r1(m.z), s: 1 }); } return; }
  m.v = Math.min(M.speed, m.v + M.boost * dt);
  const q = m.flare ?? m.target, d = Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z), lead = Math.min(4, d / m.v);
  if (m.flare) { m.flare.y -= 9 * dt; } else if (m.target.dead || m.target.state === 'fall') { if (m.t > 1) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); return; } }
  if (m.t > 0.35) {
    const vx = m.flare ? 0 : Math.sin(q.hdg) * q.v, vz = m.flare ? 0 : -Math.cos(q.hdg) * q.v, x = q.x + vx * lead, z = q.z + vz * lead, up = Math.atan2(q.y - m.y, Math.hypot(x - m.x, z - m.z)), turn = M.turn * dt;
    m.hdg = wrapAngle(m.hdg + clamp(wrapAngle(bearingTo(m.x, m.z, x, z) - m.hdg), -turn, turn)); m.pitch += clamp(up - m.pitch, -turn, turn);
  }
  const cp = Math.cos(m.pitch), step = m.v * dt; m.x += Math.sin(m.hdg) * cp * step; m.z -= Math.cos(m.hdg) * cp * step; m.y += Math.sin(m.pitch) * step;
  const near = Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z);
  if (!m.flare && !m.tried && near < M.warned && m.target.flares > 0) { // it throws out flares, which may or may not draw the missile off
    m.tried = true; const h = m.target; h.flares--; const fooled = g.random() < HELI.dodge;
    g.emit({ e: 'flares', x: r1(h.x), y: r1(h.y), z: r1(h.z), h: r3(h.hdg) });
    if (fooled) { m.flare = { x: h.x - Math.sin(h.hdg) * 24 + Math.cos(h.hdg) * 26, y: h.y - 6, z: h.z + Math.cos(h.hdg) * 24 + Math.sin(h.hdg) * 26 }; g.emit({ e: 'samFooled', own: m.owner, k: h.kind }, [m.owner, h.owner]); return; }
  }
  if (near < M.fuse + step * 0.6) {
    m.dead = true;
    if (m.flare) { g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); return; }
    g.emit({ e: 'boom', k: 'intercept', x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg) }); down(g, m.target, m.owner, 'sam'); return;
  }
  if (m.t > M.life || g.terrain.heightAt(m.x, m.z) > m.y || (m.y < 0 && m.t > 1)) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: Math.max(1, r1(m.y)), z: r1(m.z) }); g.emit({ e: 'samMiss' }, [m.owner]); }
}

// ---- every tick -------------------------------------------------------------------
export function moveAir(g, dt) {
  for (const s of g.subs.values()) {
    s.buoyCd = Math.max(0, s.buoyCd - dt); s.samCd = Math.max(0, s.samCd - dt);
    if (!g.practice) continue;
    for (const [n, k, most, wait] of [['buoyRestock', 'buoys', BUOY.count, BUOY.restock], ['awacsRestock', 'awacs', AWACS.count, AWACS.restock], ['heliRestock', 'heli', HELI.count, HELI.restock], ['samRestock', 'sams', SAM.count, SAM.restock]]) {
      if (s[k] > 0 || (k === 'awacs' || k === 'heli') && g.aircraft.some((q) => q.owner === s.id && q.kind === (k === 'heli' ? 'heli' : 'plane'))) { s[n] = 0; continue; }
      if ((s[n] += dt) > wait) { s[n] = 0; s[k] = most; }
    }
  }
  for (const b of g.buoys) {
    if (b.y < 0) { b.y = Math.min(0, b.y + BUOY.rise * dt); if (b.y === 0) g.emit({ e: 'breach', x: r1(b.x), z: r1(b.z), s: 1 }, g.hearing({ ...b, id: null }, 900, false)); continue; }
    const was = b.up; b.up += dt; if (was < BUOY.start && b.up >= BUOY.start) g.emit({ e: 'buoyUp' }, [b.owner]);
    if ((b.left -= dt) <= 0) endBuoy(g, b, 'flat'); else if (!g.subs.get(b.owner)?.alive) b.dead = true;
  }
  g.buoys = g.buoys.filter((b) => !b.dead);
  for (const q of g.aircraft) {
    if (q.state !== 'go' && q.state !== 'fall' && !g.subs.get(q.owner)?.alive) q.state = 'go';
    if (q.state === 'fall') fall(g, q, dt); else if (q.kind === 'plane') movePlane(g, q, dt); else moveHeli(g, q, dt);
  }
  g.aircraft = g.aircraft.filter((q) => !q.dead);
  for (const m of g.sams) moveSam(g, m, dt);
  g.sams = g.sams.filter((m) => !m.dead);
}
// A blast takes buoys with it. A nuclear one also takes everything flying inside its damage zone
export function blastAir(g, p, reach) { for (const b of g.buoys) if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < reach) endBuoy(g, b, 'hit'); }
export function nukeAir(g, p, by) { blastAir(g, p, ICBM.radius); for (const q of g.aircraft) if (Math.hypot(q.x - p.x, q.z - p.z) < ICBM.radius) down(g, q, by, 'nuke'); }

// Practice captains use the radio too, now and then, and shoot at whatever they can see flying
export function captainAir(g, s, me, dt) {
  const P = PRACTICE.air;
  if (g.time > P.from && (s.radioIn = (s.radioIn ?? P.every[0] * (0.4 + g.random())) - dt) <= 0) {
    const b = g.buoys.find((q) => q.owner === s.id);
    if (!b) { if (!dropBuoy(g, s)) s.radioIn = 10; } else if (linked(g, s.id)) {
      s.radioIn = P.every[0] + g.random() * (P.every[1] - P.every[0]);
      if (g.aircraft.some((q) => q.owner !== g.player()?.id)) return; // one at a time
      const c = me && g.contact(s.id, me.id); if (me && c.level > 0 && g.random() < 0.6) { const a = g.random() * 6.283, r = g.random() * P.scatter; callHeli(g, s, { x: me.x + Math.sin(a) * r, z: me.z + Math.cos(a) * r }); } else callPlane(g, s);
    }
  }
  if (-s.y <= SAM.depth && s.sams > 0 && s.samCd <= 0 && g.random() < dt * P.shoots && g.aircraft.some((q) => q.state !== 'fall' && !g.sameSide(q.owner, s.id) && seesAir(g, s, q) && Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < SAM.range)) fireSam(g, s);
}

// ---- what one player is told ----------------------------------------------------
export function airSeen(g, id, all) {
  const me = g.subs.get(id), b = me && g.buoys.find((q) => q.owner === id), plane = me && g.aircraft.find((q) => q.owner === id && q.kind === 'plane' && q.state === 'on');
  return {
    me: me && { bn: me.buoys, bcl: r1(me.buoyCd), bw: b ? (b.up >= BUOY.start ? 2 : 1) : 0, lk: linked(g, id) ? 1 : 0, aw: me.awacs, awl: plane ? Math.ceil(plane.left) : 0, hc: me.heli, sm: me.sams, smc: r1(me.samCd) },
    by: g.buoys.filter((q) => all || q.owner === id || q.known.has(id) || radarSees(g, id, q)).map((q) => ({ i: q.id, o: q.owner === id ? 1 : 0, x: r1(q.x), y: r1(q.y), z: r1(q.z), up: q.up >= BUOY.start ? 1 : 0, ...(q.owner === id ? { left: Math.ceil(q.left) } : {}) })),
    ac: g.aircraft.filter((q) => all || seesAir(g, me, q)).map((q) => ({ i: q.id, ak: q.kind === 'heli' ? 1 : 0, o: q.owner === id ? 1 : 0, x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg), p: r3(q.pitch), r: r3(q.roll), v: r1(q.v), ...(q.cable > 0 ? { cb: r3(q.cable) } : {}), ...(q.state === 'fall' ? { fa: 1 } : {}), ...(q.owner === id && q.kind === 'plane' ? { cx: r0(q.cx), cz: r0(q.cz), on: q.state === 'on' ? 1 : 0 } : {}), ...(q.owner === id ? { left: Math.ceil(q.left) } : {}) })),
    sa: g.sams.filter((m) => all || m.owner === id || g.mastUp(me) || Math.hypot(m.x - me.x, m.z - me.z) < ANTI.heard).map((m) => ({ i: m.id, o: m.owner === id ? 1 : 0, w: m.air ? 0 : 1, x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r3(m.hdg), p: r3(m.pitch) })),
  };
}
