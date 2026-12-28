// Whales and cargo ships. On passive sonar they are sounds like any other, so a captain has to work out which ones are
// submarines: a whale calls for a while and falls silent, and a ship keeps up a steady noise on a straight course. Once a
// captain has seen one or found it with a ping, it is marked for what it is. Practice captains take no notice of them.
import { tendShip } from './shipparts.js';
import { whole, afloat, flood, build, shipSeen, shipAt } from './shipwreck.js';
import { addWarship, sailWarship } from './warship.js';
import { addCarrier, sailCarrier, moreCarriers } from './carrier.js';
import { flownBy, seesFrom } from './pilot.js';
import { TRAFFIC, WARSHIP, WORLD, SUB, clamp, wrapAngle, bearingTo, seaRoom } from './constants.js';

const between = (g, [a, b]) => a + (b - a) * g.random();

// A straight course across the map, clear of every island
function route(g) {
  for (let k = 0; k < 60; k++) {
    const a = g.random() * Math.PI * 2, off = (g.random() * 2 - 1) * TRAFFIC.ship.off * WORLD.wide, R = WORLD.edge, half = Math.sqrt(R * R - off * off), sin = Math.sin(a), cos = Math.cos(a);
    const x = -sin * half + cos * off, z = cos * half + sin * off;
    let clear = true;
    for (let d = 0; clear && d < half * 2; d += 40) for (const w of [-70, 0, 70]) if (g.terrain.heightAt(x + sin * d + cos * w, z - cos * d + sin * w) > -TRAFFIC.ship.draught - 12) { clear = false; break; }
    if (clear) return { x, z, hdg: a, long: half * 2 };
  }
  return null;
}
function addShip(g, begun) {
  const r = route(g); if (!r) return;
  const d = begun ? g.random() * r.long * 0.8 : 0;
  g.traffic.push({ id: g.nextId++, kind: 'ship', x: r.x + Math.sin(r.hdg) * d, y: 0, z: r.z - Math.cos(r.hdg) * d, hdg: r.hdg, pitch: 0, v: TRAFFIC.ship.speed, left: r.long - d, noise: TRAFFIC.ship.noise, known: new Set(), heard: new Map(), ...whole() });
}
function addWhale(g) {
  for (let k = 0; k < 60; k++) {
    const a = g.random() * Math.PI * 2, r = (500 + g.random() * 1700) * WORLD.wide, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (g.terrain.heightAt(x, z) > -140) continue;
    g.traffic.push({ id: g.nextId++, kind: 'whale', x, y: -40 - g.random() * 40, z, hdg: g.random() * Math.PI * 2, pitch: 0, v: TRAFFIC.whale.speed, turn: 0, noise: 0, calls: false, wait: g.random() * 20, pulse: between(g, TRAFFIC.whale.pulse), pod: 1 + Math.floor(g.random() * 3), shown: new Map(), leap: null, breaths: 3, air: between(g, TRAFFIC.whale.dive), depth: 60, known: new Set(), heard: new Map() });
    return;
  }
}

export function startTraffic(g) {
  for (let i = 0; i < g.cargo; i++) addShip(g, true);
  for (let i = 0; i < WORLD.whales; i++) addWhale(g);
  for (let i = 0; i < (g.fleet?.count ?? 0); i++) addCarrier(g);
  for (let i = 0; i < g.war; i++) addWarship(g);
}

export function moveTraffic(g, dt) {
  for (const q of g.traffic) {
    if (q.kind === 'ship') { if (q.war && !q.lost) (q.cls ? sailCarrier : sailWarship)(g, q, dt); if (q.war && !q.down) tendShip(g, q, dt); sail(g, q, dt); if (q.hits.length || q.lost) flood(g, q, dt); continue; }
    swim(g, q, dt);
  }
  const wrecks = g.traffic.filter((q) => q.down);
  g.traffic = g.traffic.filter((q) => q.kind !== 'ship' || (q.down ? wrecks.indexOf(q) >= wrecks.length - 3 : q.left > 0 || q.lost || q.war)); // the last few wrecks stay on the sea floor
  if (g.sea && g.traffic.filter((q) => q.kind === 'ship' && !q.war && !q.lost).length < g.cargo && g.random() < dt / TRAFFIC.ship.wait) addShip(g, false);
  moreCarriers(g, dt);
  if (g.war && g.practice && g.traffic.filter((q) => q.war && !q.cls && !q.escorts && !q.lost).length < g.war && (g.warIn = (g.warIn ?? WARSHIP.again) - dt) <= 0) { g.warIn = null; addWarship(g); }
  for (const v of g.subs.values()) listen(g, v);
}

function sail(g, q, dt) {
  if (q.down) return;
  q.x += Math.sin(q.hdg) * q.v * dt; q.z -= Math.cos(q.hdg) * q.v * dt; if (!q.war) q.left -= q.v * dt;
  // A submarine that comes up under a ship is struck and pressed down
  for (const s of g.subs.values()) {
    if (!s.alive || s.y < q.y - build(q).draught - SUB.radius || s.y > q.y + 20) continue;
    if (![-50, -25, 0, 25, 50].some((f) => inHull(q, s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f, SUB.radius))) continue;
    s.vy = Math.min(s.vy, -4); s.orderY = Math.min(s.orderY, -build(q).draught - SUB.radius - 6); s.blowT = 0; s.y -= 3 * dt;
    if (s.bumpCd > 0) continue;
    s.bumpCd = 2.5; g.hurt(s, build(q).bump, null, 'collision'); g.emit({ e: 'bump', d: build(q).bump }, [s.id]);
  }
}
// Whether a place lies inside a ship's outline, seen from above
function inHull(q, x, z, extra = 0) {
  const dx = x - q.x, dz = z - q.z, along = dx * Math.sin(q.hdg) - dz * Math.cos(q.hdg), across = dx * Math.cos(q.hdg) + dz * Math.sin(q.hdg);
  return Math.abs(along) < build(q).length / 2 + extra && Math.abs(across) < build(q).beam / 2 + extra;
}
export { shipAt, shipSeen, afloat };

function swim(g, q, dt) {
  const W = TRAFFIC.whale;
  if ((q.wait -= dt) <= 0) { q.calls = !q.calls; q.wait = between(g, q.calls ? W.call : W.hush); }
  q.noise = q.calls ? W.noise : 0;
  // Now and then it sends out a sonar pulse, and everyone within reach learns where it is
  if ((q.pulse -= dt) <= 0) {
    q.pulse = between(g, W.pulse); const to = [];
    for (const s of g.subs.values()) if (Math.hypot(s.x - q.x, s.y - q.y, s.z - q.z) < W.reach) { q.known.add(s.id); q.shown.set(s.id, g.time + W.shown); to.push(s.id); }
    if (to.length) g.emit({ e: 'whalePulse', i: q.id, x: Math.round(q.x), y: Math.round(q.y), z: Math.round(q.z) }, to);
  }
  if (q.leap !== null) { // in the air: thrown up and out, and down again on its side
    q.leap += dt; const vy = 11.5 - 9.8 * q.leap;
    q.x += Math.sin(q.hdg) * 4 * dt; q.z -= Math.cos(q.hdg) * 4 * dt; q.y += vy * dt; q.pitch = clamp(vy * 0.11, -0.7, 1.15);
    if (vy < 0 && q.y < -2) { q.leap = null; g.emit({ e: 'slap', x: Math.round(q.x), z: Math.round(q.z) }); }
    return;
  }
  // Every minute or two it comes up to breathe
  q.air -= dt;
  if (q.air < 0) { q.depth = 1.5; if (q.y > -3 && q.breaths === 3 && g.random() < W.leap) { q.leap = 0; q.breaths--; return; } if (q.y > -3) { g.emit({ e: 'spout', x: Math.round(q.x), z: Math.round(q.z) }); q.breaths = q.breaths - 1; q.air = q.breaths > 0 ? 9 : -0.01; if (q.breaths <= 0) { q.breaths = 3; q.air = between(g, W.dive); q.depth = 25 + g.random() * 70; } } }
  q.turn = clamp(q.turn + (g.random() - 0.5) * dt * 0.12, -0.05, 0.05);
  let want = q.hdg + q.turn * 4, floor = -1e9;
  for (const f of [0, 60, 140]) floor = Math.max(floor, g.terrain.heightAt(q.x + Math.sin(q.hdg) * f, q.z - Math.cos(q.hdg) * f));
  if (floor > -45) want = q.hdg + (g.terrain.heightAt(q.x + Math.sin(q.hdg + 0.8) * 140, q.z - Math.cos(q.hdg + 0.8) * 140) < g.terrain.heightAt(q.x + Math.sin(q.hdg - 0.8) * 140, q.z - Math.cos(q.hdg - 0.8) * 140) ? 1.5 : -1.5);
  if (Math.hypot(q.x, q.z) > seaRoom()) want = bearingTo(q.x, q.z, 0, 0);
  let hurry = 1;
  for (const s of g.subs.values()) if (s.alive && Math.hypot(s.x - q.x, s.y - q.y, s.z - q.z) < W.shy) { want = bearingTo(s.x, s.z, q.x, q.z); hurry = 2.2; }
  q.v += (W.speed * hurry - q.v) * Math.min(1, dt * 0.6);
  q.hdg = wrapAngle(q.hdg + clamp(wrapAngle(want - q.hdg), -0.16 * dt, 0.16 * dt));
  const y = Math.min(-1.5, Math.max(-q.depth, floor + 25)), climb = clamp((y - q.y) * 0.1, -0.35, 0.35);
  q.pitch += (climb - q.pitch) * Math.min(1, dt * 0.7);
  const cp = Math.cos(q.pitch);
  q.x += Math.sin(q.hdg) * cp * q.v * dt; q.z -= Math.cos(q.hdg) * cp * q.v * dt; q.y = Math.min(-1.2, q.y + Math.sin(q.pitch) * q.v * dt);
}

function listen(g, v) {
  for (const q of g.traffic) {
    let c = q.heard.get(v.id);
    if (!c) q.heard.set(v.id, (c = { key: Math.floor(g.random() * 1e9).toString(36), next: -1e9, level: 0 }));
    const d = Math.hypot(q.x - v.x, q.y - v.y, q.z - v.z), r = q.noise > 0 ? g.passiveRange(v, { x: q.x, y: Math.min(q.y, -4), z: q.z, noise: q.noise }) : 0;
    c.on = v.alive && d < r;
    if (c.on) { g.listen(v, c, q, d, r); c.level = 1; } else c.level = 0;
    if (!q.known.has(v.id) && v.alive && sees(g, v, q, d)) identify(g, v.id, q);
  }
}
function sees(g, v, q, d) {
  if (d < TRAFFIC.seen + (q.kind === 'ship' ? build(q).length / 2 : 0) && !g.terrain.lineBlocked(v.x, v.y, v.z, q.x, Math.min(q.y, -4), q.z)) return true;
  if (afloat(q) && !v.target) { const h = flownBy(g, v.id); if (h && seesFrom(g, h, q, TRAFFIC.ship.mast)) return true; }
  return afloat(q) && g.mastUp(v) && d < build(q).mast && !g.terrain.lineBlocked(v.x, 12, v.z, q.x, 12, q.z);
}
export function identify(g, id, q) {
  if (q.known.has(id)) return;
  q.known.add(id); g.emit({ e: 'known', k: q.heard.get(id)?.key, id: q.cls ?? (q.war ? 'war' : q.kind) }, [id]);
}

// What one captain hears of it all
export const trafficHeard = (g, id) => g.traffic.flatMap((q) => { const c = q.heard.get(id); return c?.on ? [{ ...g.heardAs(c), ...(q.known.has(id) ? { id: q.cls ?? (q.war ? 'war' : q.kind) } : {}) }] : []; });
