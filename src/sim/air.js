// Help from above. A radio buoy floats up from the boat and links it with aircraft: a radar plane that circles over the
// place for a while, and a helicopter that hunts with a sonar on a cable, drops torpedoes and fires missiles. Whoever they are looking for can
// destroy the buoy, which cuts the link, or shoot the aircraft down with surface-to-air missiles.
import { sheltered } from './boatrules.js';
import { WINGCRAFT, BUOY, AWACS, HELI, JET, SAM, WARSHIP, WORLD, ICBM, PRACTICE, SUB, ANTI, QUIET, clamp, wrapAngle, bearingTo } from './constants.js';
import { factsOf, noBuoy, noSam } from './orders.js';
import { inTurn, room } from './losses.js';
import { outAt, HOLD, openPort, waits, rises, AIRDEFENCE, LEAN, LIES, BUOYHATCH, spotOf } from './ports.js';
import { identify } from './traffic.js';
import { drop, padOf, padHit } from './warship.js';
import { hitShip } from './shipwreck.js';
import { lose } from './airwing.js';
import { wingHeli, padWay, overCarrier } from './flightdeck.js';
import { doorHeat, doorSeen, manDoor, manned } from './doorgun.js';
import { flown, flownBy, leaveStick, pilotAction, pilotSeen } from './pilot.js';
import { crashes } from './aircrash.js';
import { jetAction, moveJet, moveJets, burst, jetSeen, jetMe, jetArms, jetsAt, samTricked, captainJet } from './jet.js';

const r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export const airKit = () => ({ buoys: BUOY.count, buoyCd: 0, buoyRestock: 0, awacs: AWACS.count, heliCd: 0, awacsRestock: 0, samCd: 0, samRestock: 0, jetCd: 0 });
const others = (g, id) => [...g.subs.keys()].filter((k) => k !== id);
const working = (g, id) => g.buoys.find((b) => b.owner === id && !b.dead && b.up >= BUOY.start) ?? null;
// Who talks to the aircraft: a buoy that works, or else the boat itself while its mast reaches the air
export const linked = (g, id) => { const b = working(g, id), s = g.subs.get(id); return b ?? (s?.alive && -s.y <= SUB.periscopeDepth ? { owner: id, x: s.x, z: s.z, boat: s } : null); };

export function airAction(g, s, m) {
  if (jetAction(g, s, m) || pilotAction(g, s, m)) return true;
  if (m.a === 'buoy') dropBuoy(g, s); else if (m.a === 'awacs') callPlane(g, s); else if (m.a === 'heli') callHeli(g, s, m); else if (m.a === 'sam') fireSam(g, s, m); else return false;
  return true;
}

// ---- the radio buoy ---------------------------------------------------------
export function dropBuoy(g, s) {
  if (noBuoy(factsOf(g, s))) return false;
  if (g.buoys.some((b) => b.owner === s.id && !b.dead)) return false; // one at a time
  s.buoys--; s.buoyCd = BUOY.cooldown;
  const at = [0, BUOYHATCH[1] - LIES.buoy, BUOYHATCH[2]], { x, y, z } = outAt(s, at); openPort(s, 'b0', HOLD.buoy);
  g.buoys.push({ id: g.nextId++, owner: s.id, at, hold: HOLD.buoy, x, y, z, up: 0, strain: 0, left: BUOY.life, known: new Set(), dead: false });
  g.emit({ e: 'buoy' }, [s.id]);
  return true;
}
// What is left on the drum
// With all of the cable out, a boat that goes slowly drags its buoy along on the surface. True when that does not work: it has caught on land
function drag(g, b, s, dt) {
  const deep = b.y - s.y, dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz), most = Math.sqrt(Math.max(0, BUOY.cable ** 2 - deep ** 2)); b.taut = d > most - 1; b.drawn = false; if (d <= most) return false;
  const x = s.x + (dx * most) / d, z = s.z + (dz * most) / d, step = Math.hypot(x - b.x, z - b.z); if (step > SUB.vmax * 2 * dt + 0.5 || g.terrain.heightAt(x, z) > -1.5) return true;
  b.drawn = step > 0.4 * dt; b.x = x; b.z = z; return false;
}
const cableOf = (b, s) => BUOY.cable - Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z);
export function endBuoy(g, b, why) {
  if (b.dead) return;
  b.dead = true; g.emit({ e: 'buoyEnd', own: b.owner, why, x: r1(b.x), y: r1(b.y), z: r1(b.z) }, [b.owner, ...b.known]);
}
// Using the radio gives the buoy's place away to everyone. Without a buoy it gives away the boat
export function transmit(g, b, what, more = {}) {
  for (const id of others(g, b.owner)) if (!b.boat) b.known.add(id); else if (!g.sameSide(id, b.owner)) g.reveal(id, b.owner, BUOY.boat);
  g.emit({ e: 'called', k: what, own: b.owner, x: r0(b.x), z: r0(b.z), ...(b.boat && { s: 1 }), ...more });
}

// ---- the aircraft -------------------------------------------------------------
function callPlane(g, s) {
  if (!g.allowed('plane')) return;
  const b = linked(g, s.id); if (!b || s.awacs <= 0) return;
  s.awacs--; const a = Math.atan2(b.x, -b.z) + (g.random() - 0.5), D = WORLD.half + 700;
  g.aircraft.push({ id: g.nextId++, kind: 'plane', owner: s.id, x: Math.sin(a) * D, y: AWACS.height, z: -Math.cos(a) * D, hdg: a + Math.PI, pitch: 0, roll: 0, v: AWACS.speed, cx: b.x, cz: b.z, state: 'come', left: AWACS.stay, look: 0, flares: AWACS.flares });
  transmit(g, b, 'plane');
}
const canHover = (g, m) => [m.x, m.z].every(Number.isFinite) && Math.hypot(m.x, m.z) <= WORLD.battleRadius && g.terrain.heightAt(m.x, m.z) <= -HELI.shallow;
// A ship close to the spot is what it is sent after
const marked = (g, id, m) => g.traffic.filter((q) => q.kind === 'ship' && !q.lost && q.y > -5 && q.known.has(id)).map((q) => [Math.hypot(q.x - m.x, q.z - m.z), q]).filter(([d]) => d < HELI.hellfire.mark).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
// A new spot for one that is flying already
function resend(g, q, m) {
  leaveStick(g, q); // whoever flies it hands it to the crew
  if (['go', 'home', 'land'].includes(q.state)) return false; q.cx = m.x; q.cz = m.z;
  if (q.state === 'dip' || q.state === 'reel') { q.state = 'reel'; q.after = 'moved'; } else { q.tx = m.x; q.tz = m.z; if (q.state === 'run') q.state = 'move'; }
  return true;
}
const helicopter = (g, owner, m, more) => { const q = { id: g.nextId++, kind: 'heli', owner, pitch: 0, roll: 0, cx: m.x, cz: m.z, tx: m.x, tz: m.z, left: HELI.stay, cable: 0, t: 0, fish: HELI.torpedo.count, darts: HELI.hellfire.count, dartIn: 0, flares: HELI.flares, ...more }; g.aircraft.push(q); return q; };
// Out of weapons, its crew stays to scan while that helps the ship: it has just found somebody, and the ship can shoot at them
const scansOn = (g, q) => q.left > WARSHIP.hawk.least && g.time - (q.foundAt ?? -99) < WARSHIP.hawk.fresh && q.home.rockets > 0 && g.allowed('torpedo');
export const headHome = (g, q) => { q.state = q.home ? 'home' : 'go'; g.emit({ e: 'leaving', k: 'heli' }, [q.owner]); };
// The destroyer sends its own from the pad on its stern, and moves it when it learns better
export function sendHawk(g, ship, m) {
  if (!g.allowed('heli') || !canHover(g, m)) return; const out = g.aircraft.find((q) => q.home === ship && q.state !== 'fall');
  if (out) { if (Math.hypot(out.cx - m.x, out.cz - m.z) > WARSHIP.hawk.moved && out.state !== 'lift') resend(g, out, m); return; }
  const h = ship.hawk; if (h.lost || h.wait > 0) return; const p = padOf(ship);
  helicopter(g, ship.cid, m, { ...p, hdg: ship.hdg, v: ship.v, state: 'lift', home: ship }); g.emit({ e: 'hawkUp', x: r0(ship.x), z: r0(ship.z) }, g.hearing({ ...ship, y: -5, id: null }, 2600, false));
}
// On its way up from the pad or down onto it, it moves with the ship: as the pad itself moves, also when she turns, so that its wheels don't slide over the deck.
// It comes in with the speed it has, against the pad, and loses that bit by bit: taking the ship's speed in one go was a jerk
const PULL = 1.15, HEAVE = 2.4; // how firmly it is steered to the middle of the pad, and how fast it can begin or end a climb, m/s²
function onPad(g, q, dt) {
  const K = WARSHIP.hawk, p = padOf(q.home), up = q.state === 'lift', s = q.home, w = q.stood && g.time - q.stood.t < 0.1 ? q.stood : null, gone = w ? { x: p.x - w.x, z: p.z - w.z, h: wrapAngle(s.hdg - w.h) } : { x: Math.sin(s.hdg) * s.v * dt, z: -Math.cos(s.hdg) * s.v * dt, h: 0 }; q.stood = { x: p.x, z: p.z, h: s.hdg, t: g.time };
  if (!w || q.t === 0) Object.assign(q, { ux: up ? 0 : Math.sin(q.hdg) * q.v - gone.x / dt, uz: up ? 0 : -Math.cos(q.hdg) * q.v - gone.z / dt, uh: 0, uy: up ? 0 : q.uy ?? 0 }); // its speed over the pad
  q.t += dt; q.v = s.v; q.pitch *= 1 - Math.min(1, dt * 2); q.roll *= 1 - Math.min(1, dt * 2); q.x += gone.x; q.z += gone.z; q.hdg = wrapAngle(q.hdg + gone.h);
  const soft = (left, v) => v - (PULL * PULL * left + 2 * PULL * v) * dt;
  if (up) { q.x = p.x; q.z = p.z; q.hdg = s.hdg; } else { q.ux = soft(q.x - p.x, q.ux); q.uz = soft(q.z - p.z, q.uz); q.uh = soft(wrapAngle(q.hdg - s.hdg), q.uh); q.x += q.ux * dt; q.z += q.uz * dt; q.hdg = wrapAngle(q.hdg + q.uh * dt); }
  const climb = (want) => { q.uy += clamp(want - q.uy, -HEAVE * dt, HEAVE * dt); q.y += q.uy * dt; };
  if (up) { if (q.t > K.spin) climb(K.climb); else q.y = p.y; q.power = clamp(q.t / K.spin, 0, 1); if (q.y > p.y + 13) { q.state = 'move'; q.power = 1; } return; }
  if (Math.hypot(p.x - q.x, p.z - q.z) < 2.5 || q.y < p.y + 5) climb(-Math.min(2.6, 0.45 + (q.y - p.y) * 0.9)); else climb(0); if (q.y < p.y) { q.y = p.y; q.uy = 0; }
  if (q.y <= p.y + 1e-3 && (q.power = Math.max(0, (q.power ?? 1) - dt / 5)) === 0) { q.dead = true; Object.assign(s.hawk, { wait: K.rearm, fish: q.fish, darts: q.darts }); }
}
function callHeli(g, s, m) {
  if (!g.allowed('heli')) return;
  const b = linked(g, s.id), out = g.aircraft.find((q) => q.owner === s.id && q.kind === 'heli' && q.state !== 'fall'); if (!b || !canHover(g, m)) return;
  if (out) { if (resend(g, out, m)) { out.mark = marked(g, s.id, m); g.emit({ e: 'heliMoved' }, [s.id]); } return; }
  if (s.heliCd > 0) return;
  const a = Math.atan2(m.x, -m.z) + (g.random() - 0.5) * 1.6, x = m.x + Math.sin(a) * HELI.from, z = m.z - Math.cos(a) * HELI.from;
  helicopter(g, s.id, m, { x, y: HELI.cruise, z, hdg: a + Math.PI, v: HELI.speed, state: 'come', mark: marked(g, s.id, m) });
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

// Whether a player is getting the picture from a radar plane
export const radarUp = (g, id) => !!linked(g, id) && g.aircraft.some((q) => q.owner === id && q.kind === 'plane' && q.state === 'on');

function moveHeli(g, q, dt) {
  if (flown(g, q, dt)) { rotorHeard(g, q); return; }
  if (q.wing) { if (wingHeli(g, q, dt)) { if (!q.dead) rotorHeard(g, q); return; } if (q.newJob) { resend(g, q, canHover(g, q.newJob) ? q.newJob : q); q.newJob = null; } }
  const H = HELI, over = -q.y; let to = { x: q.tx, z: q.tz }, high = H.hover;
  if (q.state === 'lift' || q.state === 'land') { onPad(g, q, dt); return; }
  if (q.state !== 'come' && q.state !== 'go' && q.state !== 'home') q.left -= dt;
  q.t += dt;
  const d = Math.hypot(to.x - q.x, to.z - q.z), wet = q.state === 'dip' || q.state === 'reel';
  if (q.state === 'come' && d < 60) { q.state = 'move'; g.emit({ e: 'onStation', k: 'heli', own: q.owner }, [q.owner]); }
  if (q.state === 'move' && d < 14 && q.v < 5) { q.state = 'dip'; q.t = 0; q.pings = 0; }
  if (q.state === 'dip') {
    q.cable = Math.min(1, q.cable + dt / H.lower);
    if (q.cable === 1 && q.t > H.lower + 0.6 + q.pings * H.every) {
      q.pings++; const at = { x: q.x, y: -H.dip, z: q.z }, found = listen(g, q, at);
      if (found) { q.found = found.id; q.foundAt = g.time; if (q.home && q.fish <= 0) { q.cx = found.x; q.cz = found.z; } /* it can only keep an eye on them */ q.state = 'reel'; q.after = 'run'; } else if (q.pings >= H.pings) { q.state = 'reel'; q.after = 'next'; }
    }
  }
  if (q.state === 'reel' && (q.cable = Math.max(0, q.cable - dt / H.reel)) === 0) {
    if (q.after === 'run' && q.fish > 0) { q.state = 'run'; q.t = 0; aim(g, q); }
    else if (q.after === 'moved') { q.state = 'move'; q.tx = q.cx; q.tz = q.cz; }
    else { // a new place near the one it was sent to
      const a = g.random() * 6.283, r = 120 + g.random() * Math.max(220, (q.wing?.job?.r ?? 0) * 0.8 - 120), x = q.cx + Math.sin(a) * r, z = q.cz + Math.cos(a) * r;
      if (g.terrain.heightAt(x, z) < -H.shallow) { q.tx = x; q.tz = z; } q.state = 'move';
    }
  }
  if (q.state === 'run' && q.t > 0 && (d < 14 || q.t > 14)) { dropTorpedo(g, q); q.state = 'move'; q.tx = q.cx; q.tz = q.cz; }
  const threat = g.traffic.find((o) => o.war && !o.lost && !g.sameSide(o.cid, q.owner) && Math.hypot(o.x - q.x, o.z - q.z) < JET.hover.range + 300);
  if (!['go', 'home'].includes(q.state) && (q.state !== 'come' || threat)) strikeSurface(g, q, dt); // near a destroyer it fires on the way in
  if (threat && threat === q.mark && q.darts <= 0 && q.state === 'come') headHome(g, q); // it did what it was sent for, and does not go any closer
  if (q.left <= 0 && (q.state === 'dip' || q.state === 'reel')) { q.state = 'reel'; q.after = 'moved'; } // time to go: the sonar comes up first
  if (q.state === 'move' && (q.left <= 0 || (q.fish + q.darts <= 0 && !(q.home && scansOn(g, q))))) headHome(g, q);
  if (q.state === 'go') { const a = Math.atan2(q.x, -q.z); q.tx = q.x + Math.sin(a) * 900; q.tz = q.z - Math.cos(a) * 900; to = { x: q.tx, z: q.tz }; high = H.cruise; if (Math.hypot(q.x, q.z) > WORLD.half) { q.dead = true; return; } }
  if (q.state === 'home' && q.wing) { const p = padWay(g, q); if (!p) { if (q.state === 'home') q.left = -999; return; } to = p; high = p.high; } else if (q.state === 'home') { // back to the ship, aiming ahead of the pad by as much as it lags behind
    const p = padOf(q.home), s = q.home; q.stood = { x: p.x, z: p.z, h: s.hdg, t: g.time }; const lead = s.v / 0.42, near = Math.hypot(p.x - q.x, p.z - q.z); to = { x: p.x + Math.sin(s.hdg) * lead, z: p.z - Math.cos(s.hdg) * lead }; high = near > 260 ? H.cruise : p.y + 13;
    if (near < 9 && q.y < p.y + 20) { q.state = 'land'; q.t = 0; return; }
  }
  if (q.state === 'come' && d > 260) high = H.cruise; if (threat && q.state !== 'home') high = Math.min(high, JET.hover.skims); // under its radar
  if (!wet && q.state !== 'home') high = Math.max(high, overCarrier(g, q));
  const waitOff = threat && threat === q.mark && q.darts > 0 && Math.hypot(threat.x - q.x, threat.z - q.z) < HELI.hellfire.range + 60; // it takes 230 m to stop, and stays out of reach
  // It leans into its turns, noses down to go and up to stop
  const far = Math.hypot(to.x - q.x, to.z - q.z), b = bearingTo(q.x, q.z, to.x, to.z), pace = wet || waitOff ? 0 : Math.min(q.state === 'run' ? H.dash : H.speed, far * 0.42, q.wing && q.state === 'home' ? Math.sqrt(1.6 * H.brake * far) : 999), was = q.v;
  if (far > 12) q.hdg = wrapAngle(q.hdg + clamp(wrapAngle(b - q.hdg), -H.turn * dt, H.turn * dt));
  q.v += clamp(pace * Math.max(0, Math.cos(wrapAngle(b - q.hdg))) - q.v, -H.brake * dt, H.accel * dt);
  const vx = Math.sin(q.hdg) * q.v, vz = -Math.cos(q.hdg) * q.v; q.x += vx * dt; q.z += vz * dt;
  const y = Math.max(high, clear(g, q.x, q.z, [Math.sin(q.hdg), -Math.cos(q.hdg)], high * 0.8));
  if (q.home && !q.wing && Math.hypot(q.home.x - q.x, q.home.z - q.z) < 200) { q.uy = (q.uy ?? 0) + clamp(Math.sign(y - q.y) * Math.min(9, Math.abs(y - q.y) * 1.1, Math.sqrt(1.6 * HEAVE * Math.abs(y - q.y))) - (q.uy ?? 0), -HEAVE * dt, HEAVE * dt); q.y += q.uy * dt; } else { q.uy = 0; q.y += clamp(y - q.y, -9 * dt, 12 * dt); } // by its ship it goes up and down without jerks, never faster than it can stop in time
  q.pitch += (clamp(((was - q.v) / dt) * 0.028 - q.v * 0.0016, -0.3, 0.28) - q.pitch) * Math.min(1, dt * 2.5); q.roll += (clamp(wrapAngle(b - q.hdg), -1, 1) * (far > 12 ? clamp(q.v / 60, 0, 1) * 0.6 : 0) - q.roll) * Math.min(1, dt * 2);
  rotorHeard(g, q);
}
// Boats near the surface hear the rotor
function rotorHeard(g, q) {
  const H = HELI;
  for (const s of g.subs.values()) if (s.alive && s.id !== q.owner && -s.y <= H.heardTo && Math.hypot(s.x - q.x, s.z - q.z) < H.heard && !(g.time - (s.rotor ?? -99) < 25)) { s.rotor = g.time; g.emit({ e: 'rotor', x: r0(q.x), z: r0(q.z) }, [s.id]); }
}
export const listenBelow = (g, q, at) => listen(g, q, at);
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
    if (q.home || linked(g, q.owner)) g.reveal(q.owner, best.id, H.shows);
  }
  return best;
}
// Where to let the torpedo go: short of the boat it has just found, on this side of it, so that it has room to start and home
function aim(g, q) {
  const s = g.subs.get(q.found), H = HELI, F = H.torpedo; if (!s?.alive) { q.state = 'move'; return; }
  let x = s.x, z = s.z; for (let i = 0; i < 3; i++) { const t = Math.max(0, Math.hypot(x - q.x, z - q.z) - F.short) / H.dash + 4; x = s.x + Math.sin(s.hdg) * s.v * t; z = s.z - Math.cos(s.hdg) * s.v * t; }
  const a = g.random() * 6.283, r = g.random() * F.miss, d = Math.hypot(q.x - x, q.z - z), out = d > 8 ? [(q.x - x) / d, (q.z - z) / d] : [-Math.sin(q.hdg), Math.cos(q.hdg)]; // right above it, it backs off first
  q.hit = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, y: clamp(s.y, -300, -8) }; q.tx = x + out[0] * F.short; q.tz = z + out[1] * F.short;
}
export function dropTorpedo(g, q) {
  q.fish--; const side = q.fish ? -1 : 1, x = q.x + Math.cos(q.hdg) * side * 1.7, z = q.z + Math.sin(q.hdg) * side * 1.7;
  g.chutes.push({ id: g.nextId++, owner: q.owner, x, y: q.y - 1, z, vx: Math.sin(q.hdg) * q.v, vz: -Math.cos(q.hdg) * q.v, vy: 0, hdg: q.hdg, t: 0, hit: q.hit, prey: q.found });
  g.emit({ e: 'heliDrop', x: r0(q.x), z: r0(q.z), own: q.owner }, g.hearing({ ...q, id: null }, 1500, false));
}
// Under its parachute, and into the sea
function moveChute(g, c, dt) {
  c.t += dt; const slow = Math.exp(-dt * 1.4); c.vx *= slow; c.vz *= slow; c.vy += clamp((c.t < 0.5 ? -9.8 : -HELI.torpedo.sink) - c.vy, -9.8 * dt, 14 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
  if (g.terrain.heightAt(c.x, c.z) > -4) { if (c.y < Math.max(0, g.terrain.heightAt(c.x, c.z))) c.dead = true; return; }
  if (c.y <= 0) { c.dead = true; drop(g, c.x, c.z, bearingTo(c.x, c.z, c.hit.x, c.hit.z), c.hit, c.prey, c.owner, HELI.torpedo); }
}
// Hellfires, for whatever it sees on the surface: a boat first, then the destroyer or the ship it was sent after
function strikeSurface(g, q, dt) {
  const F = HELI.hellfire; if ((q.dartIn = Math.max(0, q.dartIn - dt)) > 0 || q.darts <= 0) return;
  const can = (o, h) => { const d = Math.hypot(o.x - q.x, o.z - q.z); return d < F.range && d > F.near && !g.terrain.lineBlocked(q.x, q.y, q.z, o.x, h, o.z) ? d : null; };
  let best = null, low = Infinity;
  for (const o of g.subs.values()) if (o.alive && !g.sameSide(o.id, q.owner) && o.id !== q.owner && !sheltered(g, o) && -o.y <= F.awash) { const d = can(o, 5); if (d !== null && d < low) { best = o; low = d; } }
  if (!best) for (const o of g.traffic) if (o.kind === 'ship' && !o.lost && o.y > -5 && (o.war ? !g.sameSide(o.cid, q.owner) && !(q.home && !q.home.group) : o === q.mark)) { const d = can(o, 12); if (d !== null && d < low) { best = o; low = d; } }
  if (!best) return;
  const off = wrapAngle(bearingTo(q.x, q.z, best.x, best.z) - q.hdg); // it has to face it
  if (Math.abs(off) > 0.8) { if (q.state === 'dip' || q.state === 'reel') q.hdg = wrapAngle(q.hdg + clamp(off, -HELI.turn * dt, HELI.turn * dt)); return; }
  fireHellfire(g, q, best);
}
export function fireHellfire(g, q, best) {
  const F = HELI.hellfire; q.darts--; q.dartIn = F.every; const side = q.darts ? -1 : 1, b = bearingTo(q.x, q.z, best.x, best.z), sub = !best.kind;
  g.fires.push({ id: g.nextId++, owner: q.owner, target: best, sub, x: q.x + Math.cos(q.hdg) * side * 2.2, y: q.y - 0.7, z: q.z + Math.sin(q.hdg) * side * 2.2, hdg: b, pitch: 0.08, v: 40, t: 0 });
  if (sub && (q.home || linked(g, q.owner))) g.reveal(q.owner, best.id, HELI.shows);
  g.emit({ e: 'hellfire', own: q.owner, to: sub ? best.id : best.war ? 'destroyer' : 'ship', x: r0(q.x), y: r0(q.y), z: r0(q.z) });
}
function moveHellfire(g, m, dt) {
  const F = HELI.hellfire, o = m.target, up = m.sub ? Math.max(0, o.y + 4) : 8; m.t += dt; m.v = Math.min(F.speed, m.v + F.boost * dt);
  const under = m.sub && (!o.alive || -o.y > F.awash + 3); if (!under) m.at = { x: o.x, y: up, z: o.z }; const p = m.at ?? { x: o.x, y: 0, z: o.z };
  const d = Math.hypot(p.x - m.x, p.z - m.z), full = Math.hypot(d, p.y - m.y), w = F.turn * dt * (1 + m.t);
  m.hdg = wrapAngle(m.hdg + clamp(wrapAngle(bearingTo(m.x, m.z, p.x, p.z) - m.hdg), -w, w)); m.pitch += clamp(Math.atan2(p.y + Math.min(26, d * 0.1) - m.y, d) - m.pitch, -w, w); // over in a shallow arc
  const step = m.v * dt, c = Math.cos(m.pitch); m.x += Math.sin(m.hdg) * c * step; m.z -= Math.cos(m.hdg) * c * step; m.y += Math.sin(m.pitch) * step;
  if (!under && full < step + (m.sub ? 7 : 12)) {
    m.dead = true; g.boom(m, 'pop');
    if (m.sub) g.strike(o, F.harm, m.owner, 'hellfire', g.random() < 0.4 ? 1 : 0, { x: m.x, y: m.y, z: m.z }); else hitShip(g, o, m, 'hellfire', m.owner); return;
  }
  const land = g.terrain.heightAt(m.x, m.z); if (m.y <= Math.max(0, land) || m.t > F.life) { m.dead = true; if (land > 0) g.boom(m, 'pop'); else g.emit({ e: 'splash', x: r1(m.x), z: r1(m.z), s: 1 }); }
}

// Missiles that are spent are still told of for a moment, with when it ended (`ot`), so that they are drawn all the way to where they went off
export function over(g, k, shotOnly = false) { // shotOnly: only those that were shot down, which have the time already
  const all = (g.ended ??= {}), old = (all[k] ?? []).filter((m) => g.time - m.ot < 0.14); for (const m of g[k]) if (m.dead && (!shotOnly || m.ot !== undefined)) { m.ot ??= g.time; old.push(m); } all[k] = old; g[k] = g[k].filter((m) => !m.dead);
}
export const withEnded = (g, k) => (g.ended?.[k]?.length ? [...g[k], ...g.ended[k]] : g[k]);
export const ends = (m) => (m.ot === undefined ? null : { ot: r3(m.ot) });
export function down(g, q, by, why) {
  if (q.state === 'fall' || q.dead) return;
  if (q.wing) lose(q.wing); else if (q.home?.hawk) q.home.hawk.lost = true; leaveStick(g, q, 'down');
  q.ht = g.time; q.state = 'fall'; q.t = 0; q.vy = q.kind === 'heli' ? 2 : 0; q.cable = 0; q.spin = (g.random() < 0.5 ? -1 : 1) * (q.kind === 'heli' ? 4 : 0.7);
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
export const fromAir = (g, id, q, range) => { const h = flownBy(g, id); return !!h && Math.hypot(q.x - h.x, q.z - h.z) < range; }; // seen by a player who is flying
export const seesAir = (g, s, q) => q.owner === s.id || fromAir(g, s.id, q, q.kind === 'jet' ? 1600 : 2500) || (g.mastUp(s) && (q.kind !== 'jet' || Math.hypot(q.x - s.x, q.z - s.z) < 3000)) || (-s.y <= HELI.heardTo && Math.hypot(q.x - s.x, q.z - s.z) < HELI.heard) || radarSees(g, s.id, q);
// `auto`: by itself, at what the captain could shoot at, and never two of your own after the same aircraft
export function fireSam(g, s, m = {}, auto = false) {
  const M = SAM; if (noSam(factsOf(g, s))) return false;
  const list = g.aircraft.filter((q) => q.state !== 'fall' && !g.sameSide(q.owner, s.id) && seesAir(g, s, q) && Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < M.range && !(auto && g.sams.some((o) => o.owner === s.id && !o.dead && o.target === q)));
  const q = list.find((o) => `a${o.id}` === m.lock) ?? list.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
  if (!q) { if (!auto) g.emit({ e: 'samNo' }, [s.id]); return false; }
  const port = inTurn(s, 's', 'sam'), at = AIRDEFENCE[port].map((v, i) => v - [Math.sign(v) * Math.sin(LEAN), Math.cos(LEAN), 0][i] * LIES.sam), { x, y, z } = outAt(s, at), turned = (port % 2 ? 1 : -1) * Math.PI / 2, hdg = s.hdg + turned; // it leans out over the side as it leaves
  openPort(s, 's' + port, HOLD.sam); s.sams--; s.used.sam++; s.samCd = M.cooldown; s.transient = Math.max(s.transient, 0.4); s.flare = Math.max(s.flare, ANTI.exposed);
  if (g.practice && s.sams === 0) s.samRestock = M.restock;
  g.sams.push({ id: g.nextId++, owner: s.id, target: q, at, hold: HOLD.sam, turned, x, y, z, hdg, pitch: Math.PI / 2 - LEAN, v: M.rise, t: 0, air: false });
  g.emit({ e: 'sam', own: s.id, x: r1(x), y: r1(s.y), z: r1(z) }, [...new Set([...g.hearing(s, ANTI.heard, true), q.owner])]);
  return true;
}
function moveSam(g, m, dt) {
  const M = SAM; if (waits(m, g.subs.get(m.owner), dt)) return; m.t += dt;
  if (!m.air) { if (!rises(m, g.subs.get(m.owner), dt, M.rise, 5, LEAN) && m.y >= 0) { m.air = true; m.t = 0; m.v = 60; g.emit({ e: 'breach', x: r1(m.x), z: r1(m.z), s: 1 }); } return; }
  m.v = Math.min(m.target.kind === 'jet' ? M.chase : M.speed, m.v + M.boost * dt);
  const q = m.flare ?? m.target, d = Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z), lead = Math.min(4, d / m.v);
  if (m.flare) { m.flare.y -= 9 * dt; } else if (m.target.dead || m.target.state === 'fall') { if (m.t > 1) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); return; } }
  if (m.t > 0.35) {
    const vx = m.flare ? 0 : Math.sin(q.hdg) * q.v, vz = m.flare ? 0 : -Math.cos(q.hdg) * q.v, x = q.x + vx * lead, z = q.z + vz * lead, up = Math.atan2(q.y - m.y, Math.hypot(x - m.x, z - m.z)), turn = M.turn * dt;
    m.hdg = wrapAngle(m.hdg + clamp(wrapAngle(bearingTo(m.x, m.z, x, z) - m.hdg), -turn, turn)); m.pitch += clamp(up - m.pitch, -turn, turn);
  }
  const cp = Math.cos(m.pitch), step = m.v * dt; m.x += Math.sin(m.hdg) * cp * step; m.z -= Math.cos(m.hdg) * cp * step; m.y += Math.sin(m.pitch) * step;
  const near = Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z);
  if (m.target.kind === 'jet') { if (samTricked(g, m, near)) return; } else if (!m.flare && !m.tried && near < M.warned && m.target.flares > 0) { // it throws out flares, which may or may not draw the missile off
    m.tried = true; const h = m.target; h.flares--; const fooled = g.random() < (h.wing ? WINGCRAFT.dodge : HELI.dodge);
    g.emit({ e: 'flares', i: h.id, k: h.kind, v: r1(h.v), x: r1(h.x), y: r1(h.y), z: r1(h.z), h: r3(h.hdg) });
    if (fooled) { m.flare = { x: h.x - Math.sin(h.hdg) * 24 + Math.cos(h.hdg) * 26, y: h.y - 6, z: h.z + Math.cos(h.hdg) * 24 + Math.sin(h.hdg) * 26 }; g.emit({ e: 'samFooled', own: m.owner, k: h.kind }, [m.owner, h.owner]); return; }
  }
  if (near < M.fuse + (m.target.kind === 'jet' && !m.flare ? (m.v + q.v) * dt * 0.55 : step * 0.6)) {
    m.dead = true;
    if (m.flare) { g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: r1(m.y), z: r1(m.z) }); return; }
    m.x = q.x; m.y = q.y; m.z = q.z; if (q.kind === 'jet') { burst(g, q, m.owner, 'sam', m.radar); return; }
    g.emit({ e: 'boom', k: 'intercept', x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg) }); down(g, m.target, m.owner, 'sam'); return;
  }
  if (m.t > M.life || g.terrain.heightAt(m.x, m.z) > m.y || (m.y < 0 && m.t > 1)) { m.dead = true; g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: Math.max(1, r1(m.y)), z: r1(m.z) }); g.emit({ e: 'samMiss' }, [m.owner]); }
}

// ---- door guns: helicopters of different sides that come close shoot at each other ----
const flying = (q) => q.kind === 'heli' && !q.dead && q.state !== 'fall' && q.state !== 'land' && !(q.state === 'lift' && q.power < 1);
function doorGuns(g, dt) {
  const K = HELI.guns, up = g.aircraft.filter(flying); if (up.length < 2 && !up.some((q) => q.burst)) return;
  for (const q of up) {
    q.gunIn = Math.max(0, (q.gunIn ?? g.random() * 0.8) - dt);
    if (q.burst && g.time >= q.burst.at) {
      const o = q.burst.of; q.burst = null; if (o.dead || o.state === 'fall' || g.random() >= K.chance) continue;
      o.hp = (o.hp ?? 100) - (K.harm[0] + g.random() * (K.harm[1] - K.harm[0])); if (o.hp <= 0) { g.emit({ e: 'boom', k: 'intercept', x: r1(o.x), y: r1(o.y), z: r1(o.z), h: r3(o.hdg) }); down(g, o, q.owner, 'gun'); }
    }
    let foe = null, near = K.range; for (const o of up) if (o !== q && o.owner !== q.owner && !g.sameSide(o.owner, q.owner) && o.state !== 'fall' && !manned(q, wrapAngle(bearingTo(q.x, q.z, o.x, o.z) - q.hdg))) { const d = Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z); if (d <= near) { near = d; foe = o; } }
    if (!foe || g.terrain.lineBlocked(q.x, q.y, q.z, foe.x, foe.y, foe.z)) continue;
    const off = wrapAngle(bearingTo(q.x, q.z, foe.x, foe.z) - q.hdg); // the guns look out of the sides
    if (Math.abs(Math.sin(off)) < 0.42) { if (q.v < 12 && !q.pilot) q.hdg = wrapAngle(q.hdg - Math.sign(Math.sin(off * 2) || 1) * HELI.turn * dt); if (Math.abs(Math.sin(off)) < 0.2) continue; }
    if (q.gunIn > 0) continue;
    if (!q.fought) { q.fought = true; g.emit({ e: 'airFight', by: foe.owner }, [q.owner]); }
    q.gunIn = K.every * (0.8 + 0.4 * g.random()); q.burst = { of: foe, at: g.time + K.burst };
    g.emit({ e: 'doorGun', i: q.id, j: foe.id, x: r0(q.x), y: r0(q.y), z: r0(q.z) });
  }
}

// ---- every tick -------------------------------------------------------------------
export function moveAir(g, dt) {
  for (const s of g.subs.values()) {
    s.buoyCd = Math.max(0, s.buoyCd - dt); s.samCd = Math.max(0, s.samCd - dt); s.heliCd = g.aircraft.some((q) => q.owner === s.id && q.kind === 'heli' && q.state !== 'go' && q.state !== 'fall') ? HELI.again : Math.max(0, s.heliCd - dt); // the wait starts when it leaves
    if (!g.practice) continue;
    for (const [n, k, most, wait] of [['buoyRestock', 'buoys', BUOY.count, BUOY.restock], ['awacsRestock', 'awacs', AWACS.count, AWACS.restock], ['samRestock', 'sams', g.full('sam'), SAM.restock]]) {
      if (s[k] > 0 || (k === 'awacs' && g.aircraft.some((q) => q.owner === s.id && q.kind === 'plane'))) { s[n] = 0; continue; }
      if ((s[n] += dt) > wait) { s[n] = 0; s[k] = k === 'sams' ? room(s, 's', most) : k === 'buoys' ? room(s, 'b', most) : most; if (k === 'sams') s.used.sam = 0; }
    }
  }
  for (const b of g.buoys) {
    const s = g.subs.get(b.owner); if (!s?.alive) { b.dead = true; continue; }
    if (waits(b, s, dt)) continue; // its hatch is still opening
    const fast = Math.abs(s.v) > (b.taut ? BUOY.drag : BUOY.fastest) * 1.03, snaps = (b.strain = Math.max(0, b.strain + (fast ? dt : -dt))) > (b.taut ? BUOY.grace : BUOY.hold) && fast; // its cable breaks when the boat goes too fast for long
    if (snaps || drag(g, b, s, dt)) { endBuoy(g, b, !snaps ? 'cable' : b.taut ? 'drag' : 'fast'); continue; }
    if (b.out === undefined || b.out < 5) { rises(b, s, dt, BUOY.rise, 5); b.low = b.y < 0; continue; }
    if (b.y > 0) { // let go on the surface: it slides over the side
      const cos = Math.cos(s.hdg), sin = Math.sin(s.hdg), side = (b.x - s.x) * cos + (b.z - s.z) * sin, on = Math.abs(side) < 7.5 && Math.hypot(b.x - s.x, b.z - s.z) < 55;
      if (on) { b.x += cos * 5 * dt; b.z += sin * 5 * dt; }
      b.y = Math.max(0, on ? Math.min(b.y, s.y + Math.sqrt(Math.max(0, 64 - side * side)) + 1.5) : b.y - 6 * dt); if (b.y > 0) continue; b.low = true;
    }
    if (b.low) { rises(b, s, dt, BUOY.rise, 5); b.y = Math.min(0, b.y); if (b.y === 0) { b.low = false; g.emit({ e: 'breach', x: r1(b.x), z: r1(b.z), s: 1 }, g.hearing({ ...b, id: null }, 900, false)); } continue; }
    const was = b.up; b.up += dt; if (was < BUOY.start && b.up >= BUOY.start) g.emit({ e: 'buoyUp' }, [b.owner]);
    if ((b.left -= dt) <= 0) endBuoy(g, b, 'flat');
  }
  g.buoys = g.buoys.filter((b) => !b.dead);
  for (const q of g.aircraft) {
    if (q.home?.hawk && q.state !== 'fall' && (q.home.lost || padHit(q.home))) noPad(g, q); if (q.dead) continue;
    if (q.state !== 'go' && q.state !== 'fall' && !q.home && !q.orphan && !g.subs.get(q.owner)?.alive) { leaveStick(g, q); q.state = 'go'; }
    if (q.state === 'fall') fall(g, q, dt); else if (q.kind === 'plane') movePlane(g, q, dt); else if (q.kind === 'jet') moveJet(g, q, dt); else moveHeli(g, q, dt);
  }
  crashes(g); for (const q of g.aircraft) if (q.pilot?.door || q.doorGuns) manDoor(g, q, dt); doorGuns(g, dt); moveJets(g, dt);
  g.aircraft = g.aircraft.filter((q) => !q.dead);
  for (const m of g.sams) moveSam(g, m, dt);
  over(g, 'sams');
  for (const c of g.chutes) moveChute(g, c, dt); g.chutes = g.chutes.filter((c) => !c.dead);
  for (const m of g.fires) moveHellfire(g, m, dt); over(g, 'fires');
}
// Its ship is sinking, or the pad has been hit. Standing on it, it is lost too. In the air it has nowhere left to land, and leaves when it is done
function noPad(g, q) {
  const s = q.home; s.hawk.lost = true; if ((q.state === 'lift' && q.t < WARSHIP.hawk.spin) || (q.state === 'land' && q.y <= padOf(s).y + 0.5)) { q.dead = true; return; }
  q.home = null; if (['lift', 'land', 'home'].includes(q.state)) { q.power = 1; q.state = q.state === 'lift' ? 'move' : 'go'; }
}
// A blast takes buoys with it. A nuclear one also takes everything flying inside its damage zone
export function blastAir(g, p, reach) { for (const b of g.buoys) if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < reach) endBuoy(g, b, 'hit'); }
export function nukeAir(g, p, by, reach = ICBM.radius) { blastAir(g, p, reach); for (const q of g.aircraft) if (Math.hypot(q.x - p.x, q.z - p.z) < reach) down(g, q, by, 'nuke'); }

// Practice captains use the radio too, now and then, and shoot at whatever they can see flying
export function captainAir(g, s, me, dt) {
  captainJet(g, s, me, dt);
  const P = PRACTICE.air;
  if (g.time > P.from && (s.radioIn = (s.radioIn ?? P.every[0] * (0.4 + g.random())) - dt) <= 0) {
    const b = g.buoys.find((q) => q.owner === s.id);
    if (!b) { if (!dropBuoy(g, s)) s.radioIn = 10; } else if (linked(g, s.id)) {
      s.radioIn = P.every[0] + g.random() * (P.every[1] - P.every[0]);
      if (g.aircraft.some((q) => q.kind !== 'jet' && g.subs.get(q.owner)?.target)) return; // one at a time
      const c = me && g.contact(s.id, me.id); if (me && c.level > 0 && g.random() < 0.6) { const a = g.random() * 6.283, r = g.random() * P.scatter; callHeli(g, s, { x: me.x + Math.sin(a) * r, z: me.z + Math.cos(a) * r }); } else callPlane(g, s);
    }
  }
  if (-s.y <= SAM.depth && s.sams > 0 && s.samCd <= 0 && g.random() < dt * P.shoots && g.aircraft.some((q) => q.state !== 'fall' && !g.sameSide(q.owner, s.id) && seesAir(g, s, q) && Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < SAM.range)) fireSam(g, s);
}

// ---- what one player is told ----------------------------------------------------
export function airSeen(g, id, all) {
  const whose = (q) => ({ o: q.owner === id ? 1 : 0, ...(all && q.owner && { ow: q.owner }) }); // as in snapshotFor
  const me = g.subs.get(id), b = me && g.buoys.find((q) => q.owner === id), plane = me && g.aircraft.find((q) => q.owner === id && q.kind === 'plane' && q.state === 'on');
  const own = me && flownBy(g, id);
  return {
    me: me && { ...(own && { fy: own.id, ...pilotSeen(own), ...doorHeat(own) }), bn: me.buoys, bcl: r1(me.buoyCd), bw: b ? (b.up >= BUOY.start ? 2 : 1) : 0, lk: linked(g, id) ? 1 : 0, aw: me.awacs, awl: plane ? Math.ceil(plane.left) : 0, hc: g.aircraft.some((q) => q.owner === id && q.kind === 'heli') || me.heliCd > 0 ? 0 : 1, hcd: Math.ceil(me.heliCd), sm: me.sams === Infinity ? -1 : me.sams, smc: r1(me.samCd), ...jetMe(g, me) }, ...jetArms(g, id, all, me),
    by: g.buoys.filter((q) => !(q.hold > 0)).filter((q) => all || q.owner === id || q.known.has(id) || radarSees(g, id, q)).map((q) => ({ i: q.id, ...whose(q), ...spotOf(q, me), up: q.up >= BUOY.start ? 1 : 0, ...(q.drawn && { dg: 1 }), ...(q.owner === id && me ? { left: Math.ceil(q.left), cl: Math.max(1, Math.ceil(cableOf(q, me) / 10) * 10), ...(q.strain > 0.3 ? { st: 1 } : {}), ...(q.taut && { ta: 1 }) } : {}) })),
    ac: g.aircraft.filter((q) => all || seesAir(g, me, q)).map((q) => ({ i: q.id, ak: q.kind === 'heli' ? 1 : q.kind === 'jet' ? 2 : 0, ...whose(q), x: r2(q.x), y: r2(q.y), z: r2(q.z), h: r3(q.hdg), p: r3(q.pitch), r: r3(q.roll), v: r1(q.v), ...(q.cable > 0 ? { cb: r3(q.cable) } : {}), ...((q.power ?? 1) < 1 ? { rp: r3(q.power) } : {}), ...(q.state === 'fall' ? { fa: 1 } : {}), ...(q.ht && { ht: r3(q.ht) }), ...(q.hp < 60 ? { hu: q.hp < 30 ? 2 : 1 } : {}), ...(q.owner === id && q.kind === 'plane' ? { cx: r0(q.cx), cz: r0(q.cz), on: q.state === 'on' ? 1 : 0 } : {}), ...(q.kind === 'jet' ? jetSeen(g, q, q.owner === id) : {}), ...(q.kind === 'heli' ? { tl: q.fish, hl: q.darts, ...doorSeen(g, q), ...(q.owner === id && { fl: q.flares, cx: r0(q.cx), cz: r0(q.cz), sp: 1 }) } : {}), ...(q.owner === id ? { left: q.state === 'go' ? 0 : Math.max(1, Math.ceil(q.left)) } : {}) })),
    ch: g.chutes.map((c) => ({ i: c.id, ...whose(c), x: r1(c.x), y: r1(c.y), z: r1(c.z), h: r3(c.hdg), p: r3(-Math.min(1.35, c.t * 1.1)), op: c.t > 0.5 ? 1 : 0 })),
    hf: withEnded(g, 'fires').map((m) => ({ i: m.id, ...ends(m), ...whose(m), x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r3(m.hdg), p: r3(m.pitch) })),
    sa: withEnded(g, 'sams').filter((m) => !(m.hold > 0)).filter((m) => all || m.owner === id || g.mastUp(me) || Math.hypot(m.x - me.x, m.z - me.z) < ANTI.heard || fromAir(g, id, m, ANTI.heard)).map((m) => ({ i: m.id, ...whose(m), w: m.air ? 0 : 1, ...ends(m), ...(m.pod && { pa: 1 }), ...spotOf(m, me), h: r3(m.hdg), p: r3(m.pitch) })).concat(all || !me || g.mastUp(me) ? g.shields.map((m) => ({ i: m.id, ...whose(m), ...(m.pod ? { rm: 1 } : !m.cvn && { big: 1 }), x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r3(m.hdg), p: r3(m.pitch) })) : []),
  };
}
