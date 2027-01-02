// The fighter jet. A submarine calls it over the radio like the other aircraft (air.js), with a loadout chosen for the job. The
// computer flies it round a place on the map and attacks what it finds there, or the player flies it for as long as the link holds.
// Subs, destroyers, helicopters and other jets can all shoot at it, and it has flares, a jammer and a missile warning.
import { sheltered } from './boatrules.js';
import { WINGCRAFT, JET, SAM, SUB, WORLD, ANTI, PRACTICE, HELI, clamp, wrapAngle, bearingTo } from './constants.js';
import { enginePower, KINDS, ARMS, BOMBS, isBomb, dropAt, lead, offNose, fallTime } from './jetaim.js';
import { linked, transmit, down, fromAir, over, withEnded, ends } from './air.js';
import { leaveStick, flownBy, seesFrom } from './pilot.js';
import { hitShip, shipAt, afloat, inShip, build } from './shipwreck.js';
import { identify } from './traffic.js';
import { eyeOf, riseFrom, rise, nearPass, scanNear } from './orbital.js';
import { works } from './shipparts.js';
import { rake, softSpot } from './rake.js';
import { manned, moveRound, settleRounds } from './doorgun.js';
import { fit, wound, struckAt, anywhere, partsSeen, mend, stopped, powerless, wild } from './jetparts.js';
import { cellsOf, ciwsOf } from './warship.js';
import { wingJet } from './flightdeck.js';

const J = JET, G = 9.8, r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
const far3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const up = (q) => q.state !== 'fall' && !q.dead;
const ownJet = (g, id) => g.aircraft.find((q) => q.owner === id && q.kind === 'jet' && up(q)) ?? null;
const inTouch = (g, q) => (q.home ? !q.home.lost && works(q.home, 'comms') > 0 : !!linked(g, q.owner)); // one from a carrier talks to its ship
const area = (q) => q.r ?? J.patrol; // how wide it flies round its place
const foe = (g, q, o) => o.owner !== q.owner && !g.sameSide(o.owner, q.owner);

// ---- calling it ---------------------------------------------------------------
export function jetAction(g, s, m) {
  if (m.a === 'jet') callJet(g, s, m); else if (m.a === 'jetFly') { if (m.on) takeJet(g, s); else { const q = flownBy(g, s.id); if (q?.kind === 'jet') leaveStick(g, q); } }
  else if (['jetFire', 'jetFlare', 'jetJam'].includes(m.a)) {
    const q = flownBy(g, s.id); if (q?.kind !== 'jet' || !linked(g, s.id)) return true;
    if (m.a === 'jetFlare') throwFlares(g, q); else if (m.a === 'jetJam') startJam(g, q); else playerFires(g, s, q, m);
  } else return false;
  return true;
}
const canCarry = (g, load) => typeof load === 'string' && Object.hasOwn(J.loads, load) && (load !== 'nuke' || g.allowed('jetnuke'));
// A ship close to the spot is what it is sent after
const marked = (g, id, m) => g.traffic.filter((q) => afloat(q) && !q.lost && q.known.has(id) && q.cid !== id && flat(q, m) < 170).sort((a, b) => flat(a, m) - flat(b, m))[0] ?? null;
export function callJet(g, s, m) {
  if (!g.allowed('jet') || ![m.x, m.z].every(Number.isFinite) || Math.hypot(m.x, m.z) > WORLD.battleRadius) return;
  const b = linked(g, s.id), out = ownJet(g, s.id); if (!b) return;
  if (out) { if (out.state === 'go') return; leaveStick(g, out); Object.assign(out, { cx: m.x, cz: m.z, mark: marked(g, s.id, m), goal: null }); g.emit({ e: 'jetMoved' }, [s.id]); return; }
  if (s.jetCd > 0 || !canCarry(g, m.load)) return;
  const a = Math.atan2(m.x, -m.z) + (g.random() - 0.5) * 1.6, D = WORLD.half + 500, [w, n] = J.loads[m.load];
  g.aircraft.push({ id: g.nextId++, kind: 'jet', owner: s.id, load: m.load, w, main: n, heat: J.heat.count, rounds: J.gun.rounds, flares: J.flares.count, flareCd: 0, jamT: 0, jamCd: 0, wait: 0, think: 0, side: 1,
    x: Math.sin(a) * D, y: J.high, z: -Math.cos(a) * D, hdg: wrapAngle(a + Math.PI), pitch: 0, roll: 0, v: J.dash, pull: 0, burn: 0, cx: m.x, cz: m.z, mark: marked(g, s.id, m), state: 'come', left: J.stay, goal: null, turning: g.random() < 0.5 ? 1 : -1 });
  s.jetCd = J.again; transmit(g, b, 'jet');
}
function takeJet(g, s) {
  if (!g.allowed('jet')) return; const q = ownJet(g, s.id), now = flownBy(g, s.id);
  if (!q || now === q || q.left <= 0 || q.state === 'go' || !linked(g, s.id)) return;
  if (now) leaveStick(g, now); // one aircraft at a time
  q.pilot = { f: 0, s: 0, u: 0, h: q.hdg, p: 0, g: false, at: g.time, cut: 0 }; q.goal = null; g.emit({ e: 'flyOn', k: 'jet' }, [s.id]);
}

// ---- how it flies ---------------------------------------------------------------
// How low it may be at a place and a little further on: clear of land, the sea and ships. The jet pulls up by itself before it would hit anything
function lowest(g, q) {
  const c = Math.cos(q.pitch), sin = Math.sin(q.hdg), cos = Math.cos(q.hdg); let top = 0;
  for (const t of [0, 0.6, 1.2, 1.9, 2.7, 3.6]) top = Math.max(top, g.terrain.heightAt(q.x + sin * c * q.v * t, q.z - cos * c * q.v * t));
  let low = top + J.floor;
  if (q.y < J.over + 30) for (const o of g.traffic) if (afloat(o) && flat(o, q) < 700) {
    const T = build(o); for (const t of [0, 0.7, 1.4, 2.1]) { const l = inShip(o, { x: q.x + sin * q.v * t, y: 0, z: q.z - cos * q.v * t }); if (Math.abs(l.x) < (T.wide ?? T.beam) / 2 + 14 && Math.abs(l.z) < T.length / 2 + 14) low = Math.max(low, T.over ?? J.over); }
  }
  return low;
}
// Turns the nose towards heading `h` and pitch `p`, at a speed of `pace`. It has to bank before it can turn
// The computer turns away from any aircraft that it would come too close to: up or down, whichever way they already part, and to the side. After its prey, only at the last moment
function clear(g, q, h, p) {
  const K = J.clash, prey = q.goal?.air ? q.goal.at : null, vx = Math.sin(q.hdg) * Math.cos(q.pitch) * q.v, vy = Math.sin(q.pitch) * q.v, vz = -Math.cos(q.hdg) * Math.cos(q.pitch) * q.v; let best = null, soon = Infinity;
  for (const o of g.aircraft) {
    if (o === q || o.dead || o.state === 'fall') continue; const x = o.x - q.x, y = o.y - q.y, z = o.z - q.z; if (Math.abs(y) > 260 || Math.hypot(x, z) > K.range * (o === prey ? 0.4 : 1)) continue;
    const c = Math.cos(o.pitch), u = Math.sin(o.hdg) * c * o.v - vx, v = Math.sin(o.pitch) * o.v - vy, w = -Math.cos(o.hdg) * c * o.v - vz, t = clamp(-(x * u + y * v + z * w) / Math.max(1, u * u + v * v + w * w), 0, K.ahead * (o === prey ? 0.4 : 1)), miss = [x + u * t, y + v * t, z + w * t], d = Math.hypot(...miss), wide = (K.near + (o.kind === 'plane' ? 25 : 0)) * (o === prey ? 0.6 : 1);
    if (d < wide && t < soon) { soon = t; best = { o, miss, hard: 1 - 0.5 * (d / wide) }; }
  }
  if (!best) return [h, p]; const { o, miss, hard } = best, up = Math.abs(miss[1]) > 1 ? -Math.sign(miss[1]) : q.id > o.id ? 1 : -1, right = miss[0] * Math.cos(q.hdg) + miss[2] * Math.sin(q.hdg), side = Math.abs(right) > 1 ? -Math.sign(right) : 1; // both to their right when they meet head on
  return [wrapAngle(q.hdg + side * 0.9 * hard), clamp(q.pitch + up * 0.6 * hard, -0.6, 0.7)];
}
export function steer(g, q, h, p, pace, dt) {
  if (!q.pilot) [h, p] = clear(g, q, h, p);
  const R = Math.hypot(q.x, q.z), rim = WORLD.battleRadius + (WORLD.half - WORLD.battleRadius) * J.beyond, F = fit(q), w = Math.min(J.turn, (J.load * G) / Math.max(q.v, 60)) * F.turn, wp = Math.min(J.turn, (J.load * G) / Math.max(q.v, 60)) * F.nose;
  const out = Math.cos(q.hdg - Math.atan2(q.x, -q.z)); if (q.state !== 'go' && q.state !== 'come' && q.state !== 'home' && out > -0.5 && R + Math.max(0, out) * (q.v / w) > rim) { h = bearingTo(q.x, q.z, 0, 0); pace = Math.min(pace, J.quick); } // no further out
  const low = lowest(g, q), sink = Math.min(0, Math.sin(q.pitch)) * q.v, room = q.y - low + sink * 1.5;
  const glides = powerless(q); if (glides) p = Math.min(p, q.v < 95 ? -0.3 : q.v < 120 ? -0.12 : 1.2); else if (room < 0) p = Math.max(p, clamp(-room / (q.v * 0.5), 0.02, 1)); else p = Math.max(p, -Math.max(0.03, room / (q.v * 1.1)));
  const power = enginePower(q.y) * F.thrust, most = J.slow + (J.fast - J.slow) * power, burner = pace > J.quick; if (!burner) pace = Math.min(pace, J.slow + (J.quick - J.slow) * Math.min(1, power * 1.5)); p = Math.min(p, clamp((J.ceiling - q.y) / (q.v * Math.max(0.9, 0.62 / wp)), -0.3, 1.2)); pace = Math.min(pace, most); // no power left to climb with: it slows down and the nose sinks
  const dh = wrapAngle(h - q.hdg), side = clamp(dh * 4.5, -w * (1 - F.lean), w * (1 + F.lean)), lift = clamp((p - q.pitch) * 4.5, -wp * 0.7, wp);
  const bank = clamp(Math.atan2(side * q.v, G * 1.4), -1.45, 1.45); const rolls = clamp((bank - q.roll) * 7, -J.rolls * F.roll, J.rolls * F.roll); q.roll += rolls * dt;
  const turn = Math.abs(side) < 0.03 ? side : side * clamp(q.roll / (bank || 1), 0, 1);
  q.hdg = wrapAngle(q.hdg + (turn * dt) / Math.max(0.4, Math.cos(q.pitch))); q.pitch += lift * dt;
  const hard = Math.min(1.2, Math.hypot(turn, lift) / w); q.pull = Math.min(1, (Math.hypot(turn, Math.max(0, lift)) * q.v) / (J.load * G));
  if (!q.pilot && q.flee > g.time) pace = Math.min(J.fast, most); const want = pace - q.v, hot = burner || (!q.pilot && q.flee > g.time), wall = q.v > J.mach * 0.92 && q.v < J.mach * 1.02 ? 0.55 : 1, push = (hot ? J.burn * wall : J.accel) * Math.max(0.1, power); // the air resists most just below the speed of sound
  q.th = clamp((pace - J.slow) / (J.quick - J.slow) * 0.7 + 0.2 + want / 40, 0.05, 1) * enginePower(q.y); q.air = want < -12 ? 1 : 0; q.stick = [clamp((lift / wp + Math.abs(turn) / w) * 0.9, -1, 1), clamp(rolls / 2.2, -1, 1), clamp((turn / w) * 0.4 - F.lean, -1, 1)]; q.burn = hot ? 1 : 0; // stick: what it asks of its flaps and nozzles, as a share of all they can do
  if (glides) { q.burn = q.th = q.air = 0; q.v = clamp(q.v - (Math.sin(q.pitch) * G + hard * hard * 8 + F.drag + 1.8 * (q.v / 130) ** 2) * dt, 60, J.fast); const k = Math.cos(q.pitch); q.x += Math.sin(q.hdg) * k * q.v * dt; q.z -= Math.cos(q.hdg) * k * q.v * dt; q.y += Math.sin(q.pitch) * q.v * dt; return; } // no engine: it trades height for speed until there is none left
  q.v = clamp(q.v + clamp(want * 1.5, -J.brake, push) * dt - (Math.sin(q.pitch) * G * 0.6 + hard * hard * 8 + F.drag) * dt, J.slow * 0.9, J.fast * 1.06);
  const c = Math.cos(q.pitch); q.x += Math.sin(q.hdg) * c * q.v * dt; q.z -= Math.cos(q.hdg) * c * q.v * dt; q.y = Math.max(q.y + Math.sin(q.pitch) * q.v * dt, g.terrain.heightAt(q.x, q.z) + 12, 12);
}

export function moveJet(g, q, dt) {
  for (const k of ['flareCd', 'jamT', 'jamCd', 'wait']) q[k] = Math.max(0, q[k] - dt);
  mend(g, q); if (stopped(q, 'fuel') && q.left > 1) q.left -= dt * 1.5; // it leaks
  heard(g, q); leave(g, q); q.firing = false; if (q.v >= J.mach && !q.past) { q.past = true; g.emit({ e: 'jetMach', i: q.id, x: r0(q.x), y: r0(q.y), z: r0(q.z) }); } else if (q.v < J.mach * 0.96) q.past = false;
  if (powerless(q)) { if (!held(g, q, dt)) steer(g, q, q.hdg, -0.15, J.cruise, dt); if (q.y <= Math.max(0, g.terrain.heightAt(q.x, q.z)) + 2) down(g, q, q.hitBy?.by, q.hitBy?.why ?? 'gun'); return; }
  if (wingJet(g, q, dt)) return;
  if (q.state === 'go') {
    steer(g, q, Math.atan2(q.x, -q.z), clamp((J.high - q.y) / 600, -0.2, 0.3), J.quick, dt); // hardly any fuel left: no burner
    if (Math.hypot(q.x, q.z) > WORLD.half + 700) q.dead = true; return;
  }
  if (q.state === 'come' && Math.hypot(q.x - q.cx, q.z - q.cz) < area(q) + 250) { q.state = 'on'; g.emit({ e: 'onStation', k: 'jet', own: q.owner }, [q.owner]); }
  if ((q.state === 'on' || q.pilot) && (q.left -= dt * (q.burn ? J.thirst : 1)) <= 0) { leaveStick(g, q, 'time'); q.state = 'go'; g.emit({ e: 'leaving', k: 'jet' }, [q.owner]); return; }
  if (!held(g, q, dt)) fliesItself(g, q, dt);
}
// True while the player has it
function held(g, q, dt) {
  const p = q.pilot; if (!p) return false;
  p.cut = linked(g, q.owner) ? 0 : p.cut + dt; if (p.cut > 1.5) { leaveStick(g, q, 'link'); return false; }
  if (g.time - p.at > 2.5) { leaveStick(g, q, 'idle'); return false; }
  const gone = p.cut > 0; steer(g, q, gone ? q.hdg : wrapAngle(p.h + p.s * 0.9), gone ? 0 : clamp(p.p + p.u * 0.6, -1.2, 1.2), p.f > 0.8 ? J.fast : p.f > 0.3 ? J.quick : p.f < -0.3 ? J.slow : J.cruise, dt);
  if (p.g && !gone) shoot(g, q, dt); return true;
}
// Boats near the surface hear it go over
function heard(g, q) {
  for (const s of g.subs.values()) if (s.alive && s.id !== q.owner && !g.sameSide(s.id, q.owner) && -s.y <= HELI.heardTo && flat(s, q) < (q.v >= J.mach ? J.boom : J.heard) && !(g.time - (s.jetHeard ?? -99) < 45)) { s.jetHeard = g.time; g.emit({ e: 'jetHeard', x: r0(q.x), z: r0(q.z) }, [s.id]); }
}

// ---- what it can see ------------------------------------------------------------
const clearView = (g, q, o, y) => !g.terrain.lineBlocked(q.x, q.y, q.z, o.x, y, o.z);
const airFoes = (g, q) => g.aircraft.filter((o) => up(o) && foe(g, q, o) && far3(o, q) < (o.kind === 'jet' ? J.stealth : J.sees) && clearView(g, q, o, o.y));
// A boat on the surface, or its mast closer by
const seesBoat = (g, q, s) => s.alive && flat(s, q) < (-s.y <= J.ship.awash ? J.boats : -s.y <= SUB.periscopeDepth ? J.mast : 0) && clearView(g, q, s, 8);
// What the computer goes after: also a boat that gives its place away by firing, or that its own submarine has fixed, as long as its weapon still reaches so deep
const reachOf = (q) => (q.w === 'bomb' || q.w === 'nuke' ? J[q.w].deep : J.ship.awash);
const givenAway = (g, q, s) => flat(s, q) < J.sees && (s.flare > 0 || s.exposed > 0 || (g.contact(q.owner, s.id)?.level === 2 && inTouch(g, q)));
function prey(g, q) {
  const deep = reachOf(q), list = [...g.subs.values()].filter((s) => s.alive && s.id !== q.owner && !g.sameSide(s.id, q.owner) && !sheltered(g, s) && -s.y <= deep), old = q.after;
  const told = list.filter((s) => givenAway(g, q, s)); if (told.length) q.after = { at: told, until: g.time + J.hunts };
  return list.filter((s) => seesBoat(g, q, s) || told.includes(s) || (old && g.time < old.until && old.at.includes(s)));
}
const boatFoes = (g, q) => [...g.subs.values()].filter((s) => s.id !== q.owner && !g.sameSide(s.id, q.owner) && !sheltered(g, s) && seesBoat(g, q, s));
const shipFoes = (g, q) => g.traffic.filter((o) => o.kind === 'ship' && !o.lost && o.y > -5 && (o.war ? !g.sameSide(o.cid, q.owner) : o === q.mark) && flat(o, q) < J.sees && clearView(g, q, o, 14));

// ---- flying by itself -------------------------------------------------------------
function fliesItself(g, q, dt) {
  if ((q.think -= dt) <= 0) { q.think = 0.4; look(g, q); }
  const o = q.goal; if (o && (o.at.dead || o.at.lost || o.at.alive === false || o.at.state === 'fall')) q.goal = null;
  if (q.goal) { if (q.goal.sky) climbAtShip(g, q, dt); else if (q.goal.air) dogfight(g, q, q.goal.at, dt); else if (q.goal.gun) strafe(g, q, q.goal, dt); else attack(g, q, q.goal.at, dt); return; }
  // Round and round the place, inside the edge of its area
  const d = Math.hypot(q.x - q.cx, q.z - q.cz), ring = area(q) * 0.72, b = bearingTo(q.x, q.z, q.cx, q.cz), h = b + q.turning * clamp(((ring * 1.9 - d) / ring) * (Math.PI / 2), 0, 2.2);
  steer(g, q, d > area(q) * 2 ? b : h, clamp((J.high - q.y) / 500, -0.25, 0.3), q.state === 'come' ? J.dash : J.cruise, dt);
}
function look(g, q) {
  const near = (o) => Math.hypot(o.x - q.cx, o.z - q.cz) < area(q) + 700, s = g.subs.get(q.owner), air = airFoes(g, q).filter(near), tell = inTouch(g, q);
  if (tell && (s?.alive || q.home)) { for (const o of boatFoes(g, q)) g.reveal(q.owner, o.id, J.shows); for (const o of g.traffic) if (o.kind === 'ship' && flat(o, q) < J.sees) identify(g, q.owner, o); }
  if (q.state === 'come') { q.goal = null; return; }
  const hunts = q.w === 'radar' ? q.main > 0 : false, canAir = hunts || q.heat > 0 || q.rounds > 30, reach = hunts ? Infinity : q.main > 0 ? 900 : 1600;
  const flying = canAir ? air.map((o) => [far3(o, q) - (o.kind === 'jet' ? 500 : 0), o]).filter(([, o]) => far3(o, q) < reach).sort((a, b) => a[0] - b[0])[0]?.[1] : null;
  if (flying) { q.goal = { at: flying, air: true }; return; }
  if (upThere(g, q) && inDanger(g, q)) { q.goal = { at: g.orbital, sky: true, main: q.main }; return; }
  const below = q.main > 0 && q.w !== 'radar' ? [...prey(g, q), ...shipFoes(g, q)].filter(near).filter((o) => q.w !== 'nuke' || nukeOk(g, q, o)) : [];
  below.sort((a, b) => first(q, a) - first(q, b) + flat(a, q) - flat(b, q));
  if (below[0]) { q.goal = { at: below[0] }; return; }
  // Only its gun left for a warship: it rakes what stands on deck, one weapon, radar or parked aircraft in each pass, as long as it is in good shape itself
  const ship = q.main <= 0 && q.w !== 'radar' && q.rounds >= J.strafe.least && (q.hp ?? 100) > J.strafe.worn ? shipFoes(g, q).filter((o) => o.war && near(o)).sort((a, b) => first(q, a) - first(q, b) + flat(a, q) - flat(b, q))[0] : null;
  q.goal = !ship ? null : q.goal?.gun && q.goal.at === ship ? q.goal : { at: ship, gun: true, spot: softSpot(g, ship) }; if (q.goal && !q.goal.spot) q.goal = null;
}
const first = (q, o) => (o === q.mark ? -1e4 : o.kind ? 0 : -1500); // what it was sent for, and then submarines: they are gone again soon
// The computer drops no nuclear bomb close to anyone on its own side
const nukeOk = (g, q, p) => [...g.subs.values()].every((s) => !s.alive || !g.sameSide(s.id, q.owner) || flat(s, p) > J.nuke.safe || -s.y > J.nuke.deep + 10) && g.traffic.every((o) => !o.war || o.lost || !g.sameSide(o.cid, q.owner) || flat(o, p) > J.nuke.safe * 1.4);
const chased = (g, q, o) => g.jetShots.some((m) => m.owner === q.owner && m.target === o && !m.flare);
function dogfight(g, q, o, dt) {
  const d = far3(o, q), p = d < 700 ? lead(q, o) : { x: o.x + Math.sin(o.hdg) * o.v * Math.min(4, d / 400), y: o.y, z: o.z - Math.cos(o.hdg) * o.v * Math.min(4, d / 400) };
  const far = d > 900 && q.left > 60 ? J.fast : J.quick; // the burner only to catch up with something, and not on its last fuel
  const pace = o.kind === 'jet' ? (d < 350 ? clamp(o.v + 10, J.slow, J.quick) : far) : d > 900 ? far : d > 350 ? J.cruise : J.slow + 25, b = bearingTo(q.x, q.z, p.x, p.z);
  if (q.wide > g.time) { steer(g, q, q.hdg, 0.12, J.cruise, dt); return; } // out for another pass
  if (d < 190 && offNose(q, o) > 1.1) { q.wide = g.time + 2.5; }
  steer(g, q, b, Math.atan2(p.y - q.y, Math.hypot(p.x - q.x, p.z - q.z)), pace, dt);
  if (q.rounds > 0 && d < 620 && offNose(q, p) < 0.035) shoot(g, q, dt);
  if (q.wait > 0 || q.shoot || chased(g, q, o)) return;
  if (d < J.heat.range * 0.8 && canHit(g, q, 'heat', o)) release(g, q, 'heat', o); else if (q.w === 'radar' && canHit(g, q, 'radar', o)) release(g, q, 'main', o);
}
// The orbital ship, with a radar missile. By itself the jet goes for it only while its light works and its own boat is in danger from it, one missile at a time, and keeps two for aircraft
const skyward = (g, q) => { const o = g.orbital; if (!o || o.wreck || q.w !== 'radar') return null; const e = eyeOf(o); return { d: far3(e, q), off: offNose(q, e), e }; };
const reachesShip = (a) => !!a && a.d < J.sky.range && a.off < J.sky.cone;
const upThere = (g, q) => g.orbital && !g.orbital.wreck && !g.orbital.blind && q.w === 'radar' && q.main > 2 && q.left > 20 && !chased(g, q, g.orbital) && Math.hypot(g.orbital.x - q.cx, g.orbital.z - q.cz) < J.patrol + 900;
// Its boat is near the surface, or near to where the ship searches now or next. Asked again after each missile
const inDanger = (g, q) => { const own = g.traffic.find((o) => o.cls && o.cid === q.owner); if (own) return !own.lost && scanNear(g, own); // a carrier's jet: when it searches near the ship
  const s = g.subs.get(q.owner), o = g.orbital; return !!s?.alive && (-s.y <= J.sky.shallow || [o.pass, o.ahead].some((p) => Number.isFinite(p?.x) && nearPass(p, s.x, s.z) < J.sky.close)); };
function climbAtShip(g, q, dt) {
  const a = skyward(g, q); if (!a || !upThere(g, q) || q.main < q.goal.main) { q.goal = null; return; } const { e } = a, d = flat(e, q), near = Math.hypot(d, e.y - q.y) < J.sky.range * 0.93;
  if (q.wide > g.time) { steer(g, q, q.hdg, -0.1, J.quick, dt); return; } // down again, for another try
  if (near && q.y > J.ceiling - 130) { q.wide = g.time + 4; return; }
  steer(g, q, bearingTo(q.x, q.z, e.x, e.z), d < 1250 ? Math.min(1.15, Math.atan2(e.y - q.y, d)) : clamp((900 - q.y) / 400, -0.2, 0.5), J.quick, dt); if (q.wait <= 0 && !q.shoot && near && reachesShip(a)) release(g, q, 'main', g.orbital);
}
function strafe(g, q, goal, dt) {
  const { at: o, spot: s } = goal, S = J.strafe, sn = Math.sin(o.hdg), c = Math.cos(o.hdg), at = { x: o.x + s.x * c - s.z * sn, y: o.y + s.y, z: o.z + s.x * sn + s.z * c }, d = flat(at, q), far = Math.hypot(d, at.y - q.y), T = far / (J.gun.speed + q.v), p = { x: at.x + sn * o.v * T, y: at.y, z: at.z - c * o.v * T };
  if (q.wide > g.time) { steer(g, q, q.hdg, clamp((S.high - q.y) / 300, -0.1, 0.35), J.quick, dt); return; }
  const b = bearingTo(q.x, q.z, p.x, p.z), off = Math.abs(wrapAngle(b - q.hdg)); if (d < S.till || (off > 0.9 && d < 900)) { q.wide = g.time + S.out; goal.spot = softSpot(g, o); if (!goal.spot) q.goal = null; return; } // over it and away, and back for something else
  steer(g, q, b, d > S.from * 1.25 ? clamp((S.high - q.y) / 300, -0.3, 0.3) : Math.atan2(p.y - q.y, d), d > S.from * 1.25 ? J.cruise : S.pace, dt); if (far < S.from && offNose(q, p) < 0.012) shoot(g, q, dt);
}
function attack(g, q, o, dt) {
  const d = flat(o, q), b = bearingTo(q.x, q.z, o.x, o.z), off = Math.abs(wrapAngle(b - q.hdg)), bomb = isBomb(q.w), high = bomb ? 330 : 160, climb = clamp((high - q.y) / 400, -0.3, 0.3);
  if (q.wide > g.time) { steer(g, q, q.hdg, climb, J.cruise, dt); return; }
  if (off > 1 && d < 750) { q.wide = g.time + 3.5; return; } // too close to turn in: out, and back
  steer(g, q, b, climb, d > (bomb ? 1300 : 900) && !o.kind ? J.quick : J.cruise, dt); if (q.wait > 0 || q.shoot || off > 0.5) return; // a boat does not stay up for long
  if (!bomb) { if (canHit(g, q, 'ship', o)) release(g, q, 'main', o); return; }
  const T = fallTime(q.y, q.w), at = { x: o.x + Math.sin(o.hdg) * o.v * T, z: o.z - Math.cos(o.hdg) * o.v * T }; if (dropAt(q, q.w, at.x, at.z).ok && (q.w !== 'nuke' || nukeOk(g, q, o))) release(g, q, 'main', o, at);
}

// ---- letting go of weapons --------------------------------------------------------
function canHit(g, q, w, o) {
  const M = J[w], d = w === 'ship' ? flat(o, q) : far3(o, q), wide = w === 'ship' ? Math.abs(wrapAngle(bearingTo(q.x, q.z, o.x, o.z) - q.hdg)) : offNose(q, o);
  return d < Math.min(M.range, o.kind === 'jet' ? J.stealth : Infinity) && d > M.near && wide < M.cone;
}
function playerFires(g, s, q, m) {
  const heat = m.w === 'heat', w = heat ? 'heat' : q.w; if (q.shoot || q.wait > 0 || (heat ? q.heat : q.main) <= 0) return; if (!heat && stopped(q, 'bay')) { g.emit({ e: 'jetNo', w: 'bay' }, [q.owner]); return; }
  if (isBomb(w)) {
    if (![m.x, m.z].every(Number.isFinite)) return; const at = dropAt(q, w, m.x, m.z), T = at.T; // on a ship or a boat in sight near the spot, it follows it down
    const on = [...boatFoes(g, q), ...g.traffic.filter((o) => afloat(o) && !o.lost)].map((o) => [Math.hypot(o.x + Math.sin(o.hdg) * o.v * T - at.x, o.z - Math.cos(o.hdg) * o.v * T - at.z), o]).filter(([d]) => d < 75).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
    release(g, q, 'main', on, at); return;
  }
  if (m.lock === 'ob' && !heat) { if (reachesShip(skyward(g, q))) release(g, q, 'main', g.orbital); else g.emit({ e: 'jetNo', w: 'sky' }, [q.owner]); return; }
  let list;
  if (w === 'ship') { const id = g.whoIs(s, m.lock), c = id && g.contact(s.id, id), b = c?.level === 2 ? g.subs.get(id) : null, known = b && b.alive && -b.y <= J.ship.awash && !g.sameSide(b.id, s.id) ? b : g.shipNamed(s, m.lock);
    if (known && canHit(g, q, w, known)) { release(g, q, 'main', known); return; }
    list = [...boatFoes(g, q).filter((o) => -o.y <= J.ship.awash), ...g.traffic.filter((o) => o.kind === 'ship' && !o.lost && o.y > -5 && seesFrom(g, q, o, J.ship.range))];
  } else list = airFoes(g, q);
  list = list.filter((o) => canHit(g, q, w, o)); const o = list.find((k) => `a${k.id}` === m.lock) ?? list.sort((a, b) => offNose(q, a) - offNose(q, b))[0];
  if (o) release(g, q, heat ? 'heat' : 'main', o); else g.emit({ e: 'jetNo', w }, [q.owner]);
}
// Doors open first, then it drops clear
function release(g, q, what, o, at = null) { if (what === 'main' && stopped(q, 'bay')) { q.wait = 1; return; } const w = what === 'heat' ? 'heat' : q.w; q.shoot = { what, w, o, spot: at && { x: at.x, z: at.z }, at: g.time + J.bay }; q.doors = { side: what === 'heat' ? 1 : 0, until: g.time + J.bay + 0.8 }; }
function leave(g, q) {
  const o = q.shoot; if (!o || g.time < o.at) return; q.shoot = null; const { w } = o, heat = w === 'heat'; if (heat) q.heat--; else q.main--;
  q.wait = w === 'nuke' ? J.nuke.wait : w === 'sdb' ? 0.35 : q.pilot || w === 'ship' ? 0.8 : 2.5; q.side = -q.side;
  const c = Math.cos(q.hdg), s = Math.sin(q.hdg), out = q.side * (heat ? 1.7 : 0.6), p = { id: g.nextId++, owner: q.owner, from: q.id, w, x: q.x + c * out, y: q.y - 1.4, z: q.z + s * out, hdg: q.hdg, pitch: q.pitch, v: q.v, t: 0 };
  if (isBomb(w)) {
    let { spot } = o; if (o.o) { const T = fallTime(q.y, w, Math.sin(q.pitch) * q.v); spot = dropAt(q, w, o.o.x + Math.sin(o.o.hdg) * o.o.v * T, o.o.z - Math.cos(o.o.hdg) * o.o.v * T); }
    const cp = Math.cos(q.pitch); g.bombs.push({ ...p, target: o.o ?? null, tx: spot.x, tz: spot.z, vx: s * cp * q.v, vz: -c * cp * q.v, vy: Math.sin(q.pitch) * q.v - 3 });
  } else if (o.o === g.orbital) { if (!o.o.wreck) g.jetShots.push({ ...p, target: o.o, sky: true, way: riseFrom(o.o, p) }); } else g.jetShots.push({ ...p, target: o.o, radar: w === 'radar' });
  const boat = o.o && !o.o.kind && o.o.id; g.emit({ e: 'jetFired', w, own: q.owner, ...(boat && (w !== 'nuke') && { to: boat }), x: r0(q.x), y: r0(q.y), z: r0(q.z) }, w === 'nuke' ? null : g.inTouch(q.owner));
}

// ---- its gun -----------------------------------------------------------------------
function shoot(g, q, dt) {
  if (q.rounds <= 0 || stopped(q, 'gun')) return; q.firing = true; q.shot = (q.shot ?? 0) + dt * J.gun.rate / 2; const S = J.gun.spread, V = J.gun.speed;
  while (q.shot >= 1 && q.rounds > 0) { // two rounds at a time
    q.shot--; q.rounds -= 2; const h = q.hdg + (g.random() + g.random() - 1) * S, p = q.pitch + (g.random() + g.random() - 1) * S, c = Math.cos(p);
    g.slugs.push({ by: q.owner, from: q, x: q.x, y: q.y, z: q.z, vx: Math.sin(h) * c * (V + q.v), vy: Math.sin(p) * (V + q.v), vz: -Math.cos(h) * c * (V + q.v), t: 0 });
  }
}
export const SIZE = { jet: 6.5, heli: 6.5, plane: 14 };
function moveSlug(g, b, dt) {
  const L = Math.hypot(b.vx, b.vy, b.vz) * dt, ux = (b.vx * dt) / L, uy = (b.vy * dt) / L, uz = (b.vz * dt) / L; b.t += dt;
  for (const o of g.aircraft) {
    if (!up(o) || o === b.from || (o.owner !== b.by && g.sameSide(o.owner, b.by)) || o.owner === b.by) continue;
    const t = clamp((o.x - b.x) * ux + (o.y - b.y) * uy + (o.z - b.z) * uz, 0, L), d = Math.hypot(b.x + ux * t - o.x, b.y + uy * t - o.y, b.z + uz * t - o.z);
    if (d < SIZE[o.kind]) { b.dead = true; hurt(g, o, J.gun.harm, b.by, o.kind === 'jet' ? struckAt(g, o, { x: b.x + ux * t - o.x, y: b.y + uy * t - o.y, z: b.z + uz * t - o.z }, { x: ux, y: uy, z: uz }) : null); return; }
  }
  if (rake(g, b, ux, uy, uz, L)) { b.dead = true; return; } // a warship stopped it
  b.x += ux * L; b.y += uy * L; b.z += uz * L;
  const land = g.terrain.heightAt(b.x, b.z); if (b.t > J.gun.life || b.y < land) b.dead = true;
  if (b.dead || b.y > 45) return;
  const k = b.y < 0 ? b.y / uy : 0, p = { x: b.x - ux * k, y: Math.max(1, b.y), z: b.z - uz * k }; // where it met the water
  const ship = shipAt(g, p); if (ship && !ship.war) { b.dead = true; if (ship.hull > 1) ship.hull = Math.max(1, ship.hull - J.gun.ship); return; }
  if (b.y >= 6) return;
  for (const s of g.subs.values()) if (s.alive && s.id !== b.by && !g.sameSide(s.id, b.by) && -s.y <= SUB.surfaceDepth + 2 && g.hullPoint(s, p.x, s.y + 4, p.z).d < 7) { b.dead = true; const R = (s.raked ??= { n: 0 }); R.n += J.gun.sub; R.by = b.by; R.at ??= g.time; return; }
  if (b.y < 0) b.dead = true;
}
// Rounds and fragments wear an aircraft down. A helicopter falls in the end. A jet loses its systems first and takes far more: it is lost when it is
// worn out, when nobody can steer it any more, or when it comes down without engines
export function hurt(g, o, harm, by, at = null, why = 'gun', counts = J.wound.guns) {
  const jet = o.kind === 'jet', was = o.hp ?? 100; o.ht = g.time; const share = (harm * (jet && why === 'gun' ? counts : 1) * 100) / J.hp[o.kind]; o.hp = was - share; if (jet) { wound(g, o, ...(at ?? anywhere(g)), harm / J.gun.harm, share, why); o.hitBy = { by, why }; if (why !== 'gun') o.hp = Math.max(1, o.hp); }
  if (!(g.time - (o.struck ?? -9) < 0.12)) { o.struck = g.time; g.emit({ e: 'jetHit', i: o.id, own: by, x: r1(o.x), y: r1(o.y), z: r1(o.z) }); }
  if (jet && o.hp > 0) { if (wild(o)) down(g, o, by, why); } else if (o.hp <= 0) { g.emit({ e: 'boom', k: 'intercept', x: r1(o.x), y: r1(o.y), z: r1(o.z), h: r3(o.hdg) }); down(g, o, by, why); }
}
// A missile goes off beside it. A sound jet survives some of them, with its fragments in several places. Those that follow heat go off at the engines
export function burst(g, q, by, why, radar) {
  const [a, b] = J.wound.missile, share = (a + g.random() * (b - a)) * (q.wing ? WINGCRAFT.tough : 1); if (share >= (q.hp ?? 100)) { g.emit({ e: 'boom', k: 'intercept', x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg) }); down(g, q, by, why); return; }
  g.emit({ e: 'boom', k: 'puff', x: r1(q.x), y: r1(q.y), z: r1(q.z) }); g.emit({ e: 'jetWinged', own: q.owner, by }, [q.owner, by]);
  const [x, z] = radar ? anywhere(g) : [g.random() * 3 - 1.5, 5], n = J.wound.bits; for (let i = 0; i < n && up(q); i++) hurt(g, q, (share * J.hp.jet) / 100 / n, by, [x + (g.random() - 0.5) * 5, z + (g.random() - 0.5) * 7], why);
}

// ---- its missiles -------------------------------------------------------------------
function moveShot(g, m, dt) {
  if (m.sky) { rise(g, m, dt); return; } const M = J[m.w]; m.t += dt; m.v = m.t < 0.25 ? m.v : Math.min(M.speed, m.v + M.boost * dt); if (m.w === 'ship' && m.v > M.speed) m.v = Math.max(M.speed, m.v - 60 * dt);
  if (m.w === 'ship') { moveSkimmer(g, m, dt); return; }
  const o = m.flare ?? m.target; if (m.flare) m.flare.y -= 9 * dt; else if (!up(o)) m.flare = ahead(m); // nothing left to follow
  const d = far3(o, m), t = Math.min(3, d / Math.max(m.v, 1)), vx = m.flare ? 0 : Math.sin(o.hdg) * Math.cos(o.pitch) * o.v, vy = m.flare ? 0 : Math.sin(o.pitch) * o.v, vz = m.flare ? 0 : -Math.cos(o.hdg) * Math.cos(o.pitch) * o.v;
  if (m.t > 0.25) { const x = o.x + vx * t, y = o.y + vy * t, z = o.z + vz * t, w = M.turn * dt; m.hdg = wrapAngle(m.hdg + clamp(wrapAngle(bearingTo(m.x, m.z, x, z) - m.hdg), -w, w)); m.pitch += clamp(Math.atan2(y - m.y, Math.hypot(x - m.x, z - m.z)) - m.pitch, -w, w); } else m.y -= 4 * dt;
  fly(m, dt); const near = far3(o, m);
  if (!m.flare && tricked(g, m, near)) return;
  if (near < M.fuse + (m.v + (m.flare ? 0 : o.v)) * dt * 0.55) { m.dead = true; if (m.flare) { puff(g, m); return; } m.x = o.x; m.y = o.y; m.z = o.z; if (o.kind === 'jet') { burst(g, o, m.owner, 'jet', m.radar); return; } g.emit({ e: 'boom', k: 'intercept', x: r1(o.x), y: r1(o.y), z: r1(o.z), h: r3(o.hdg) }); down(g, m.target, m.owner, 'jet'); return; }
  if (m.t > M.life || g.terrain.heightAt(m.x, m.z) > m.y || m.y < 0) { m.dead = true; puff(g, m); g.emit({ e: 'jetMiss', w: m.w }, [m.owner]); }
}
const fly = (m, dt) => { const c = Math.cos(m.pitch), step = m.v * dt; m.x += Math.sin(m.hdg) * c * step; m.z -= Math.cos(m.hdg) * c * step; m.y += Math.sin(m.pitch) * step; };
const puff = (g, m) => g.emit({ e: 'boom', k: 'puff', x: r1(m.x), y: r1(Math.max(1, m.y)), z: r1(m.z) });
const ahead = (m) => ({ x: m.x + Math.sin(m.hdg) * 700, y: m.y + Math.sin(m.pitch) * 700, z: m.z - Math.cos(m.hdg) * 700 });
// Low over the sea, up over land, and into the side of a ship
function moveSkimmer(g, m, dt) {
  const M = J.ship, o = m.target, sub = !o.kind; if (sub ? o.alive && -o.y <= M.awash + 3 : o.y > -12) m.at = { x: o.x, z: o.z }; const p = m.at ?? o, d = flat(p, m), w = M.turn * dt; let top = 0;
  for (const f of [0, 60, 140, 240, 360]) if (f < d + 30) top = Math.max(top, g.terrain.heightAt(m.x + Math.sin(m.hdg) * f, m.z - Math.cos(m.hdg) * f));
  const high = top > 1 ? top + 16 : d < 180 && sub ? Math.max(2, d * 0.05) : M.skim; m.hdg = wrapAngle(m.hdg + clamp(wrapAngle(bearingTo(m.x, m.z, p.x, p.z) - m.hdg), -w, w));
  m.pitch += clamp(clamp((high - m.y) / 90, -0.6, 0.7) - m.pitch, -w * 1.6, w * 1.6); fly(m, dt); m.y = Math.max(m.y, 2);
  const hit = shipAt(g, m); if (hit && hit.cid !== m.owner) { m.dead = true; g.boom(m, 'deck'); hitShip(g, hit, m, 'missile', m.owner); return; }
  if (sub && d < m.v * dt + 9) { m.dead = true; if (o.alive && -o.y <= M.awash + 2) { g.boom(m, 'deck'); g.strike(o, M.sub, m.owner, 'jetmissile', 1, { x: m.x, y: m.y, z: m.z }); } else g.emit({ e: 'splash', x: r1(m.x), z: r1(m.z) }); return; }
  const land = g.terrain.heightAt(m.x, m.z); if (land > m.y) { m.dead = true; m.y = land; g.boom(m, 'land'); } else if (m.t > M.life) { m.dead = true; g.emit({ e: 'splash', x: r1(m.x), z: r1(m.z) }); }
}

// ---- its bombs ------------------------------------------------------------------------
function moveBomb(g, b, dt) {
  const B = J[b.w], o = b.target; b.t += dt; b.vy = Math.max(-B.fall, b.vy - G * dt); if (b.t > 1 && b.w === 'nuke') b.open = true;
  const left = Math.max(dt, fallTime(Math.max(0.1, b.y), b.w, b.vy)); // on the way down it keeps up with what it was aimed at
  if (o && left > 0.6 && (o.kind ? !o.lost : o.alive && -o.y <= SUB.periscopeDepth + 4)) { b.tx = o.x + Math.sin(o.hdg) * o.v * left; b.tz = o.z - Math.cos(o.hdg) * o.v * left; }
  const k = Math.min(1, Math.max(1.2, 2.5 / left) * dt); b.vx += ((b.tx - b.x) / left - b.vx) * k; b.vz += ((b.tz - b.z) / left - b.vz) * k; const far = Math.hypot(b.vx, b.vz), most = 330; if (far > most) { b.vx *= most / far; b.vz *= most / far; }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const land = g.terrain.heightAt(b.x, b.z), ship = b.w !== 'nuke' && b.y < 40 && shipAt(g, b);
  if (far > 1) b.hdg = Math.atan2(b.vx, -b.vz); b.pitch = Math.atan2(b.vy, far); if (b.y > Math.max(0, land) && !ship) return;
  b.dead = true; if (b.w === 'nuke') { g.nuclear(b, land, J.nuke.deep, 'jetnuke'); return; }
  b.y = Math.max(0, land, ship ? b.y : 0); const big = b.w === 'bomb'; if (ship) { g.boom(b, big ? 'deck' : 'pop'); hitShip(g, ship, b, b.w, b.owner); return; }
  if (land > 0) { g.boom(b, big ? 'land' : 'pop'); return; }
  g.boom(b, big ? 'missile' : 'rocket');
  for (const s of g.subs.values()) { // the water carries it down, but not far
    if (!s.alive || (s.id !== b.owner && g.sameSide(s.id, b.owner))) continue; const d = g.hullPoint(s, b.x, s.y, b.z).d, deep = Math.max(0, -s.y - 4) / B.deep; if (d > B.blast || deep >= 1) continue;
    const harm = B.sub * (1 - 0.7 * (d / B.blast)) * (1 - 0.85 * deep ** 1.2); g.strike(s, harm, b.owner, b.w === 'bomb' ? 'bomb' : 'sdb', harm > 40 ? 2 : big ? 1 : g.random() < 0.3 ? 1 : 0, { x: b.x, y: s.y + 4, z: b.z });
  }
}

// ---- its defences ---------------------------------------------------------------------
// Everything in the air that is after it
const after = (g, q) => [...g.sams, ...g.jetShots].filter((m) => m.target === q && !m.flare && !m.dead && !(m.hold > 0) && m.air !== false);
function throwFlares(g, q) {
  if (q.flares <= 0 || q.flareCd > 0) return; q.flares--; q.flareCd = J.flares.every; q.flaring = g.time + J.flares.burn; q.flareNo = (q.flareNo ?? 0) + 1;
  g.emit({ e: 'flares', i: q.id, k: 'jet', v: r1(q.v), x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg) });
}
function startJam(g, q) { if (q.jamCd > 0 || stopped(q, 'jam')) return; q.jamT = J.jam.on; q.jamCd = J.jam.every; q.jamNo = (q.jamNo ?? 0) + 1; g.emit({ e: 'jam' }, [q.owner]); }
// One missile against the jet's defences. They work by themselves, whoever flies it, and a player can also set them off sooner. Each burst of flares, and each time the jammer runs, gives one chance at each missile
function fooled(g, m, near) {
  const q = m.target; if (m.flare) return false; if (!q.pilot && near < 900 && q.left > 30) q.flee = g.time + 0.8; // it lights the burner to get away
  if (m.radar) {
    if (near < 1000) startJam(g, q); if (!(q.jamT > 0) || near > J.jam.near || near < 60 || m.jammed === q.jamNo) return false;
    m.jammed = q.jamNo; if (g.random() >= J.jam.chance) return false; m.flare = ahead(m);
  } else {
    if (near < 430) throwFlares(g, q); if (!(q.flaring > g.time) || near > J.flares.near || near < 40 || m.flared === q.flareNo) return false;
    m.flared = q.flareNo; if (g.random() >= J.flares.chance) return false; m.flare = { x: q.x - Math.sin(q.hdg) * 40, y: q.y - 12, z: q.z + Math.cos(q.hdg) * 40 };
  }
  g.emit({ e: 'samFooled', own: m.owner, k: 'jet', ...(m.radar && { j: 1 }) }, [m.owner, q.owner]); return true;
}
export const samTricked = (g, m, near) => fooled(g, m, near);
function tricked(g, m, near) {
  const q = m.target; if (q.kind === 'jet') return fooled(g, m, near);
  if (m.radar || m.tried || near > SAM.warned || !(q.flares > 0)) return false; // the others only have flares
  m.tried = true; q.flares--; g.emit({ e: 'flares', i: q.id, k: q.kind, v: r1(q.v), x: r1(q.x), y: r1(q.y), z: r1(q.z), h: r3(q.hdg) }); if (g.random() >= (q.wing ? WINGCRAFT.dodge : HELI.dodge)) return false;
  m.flare = { x: q.x - Math.sin(q.hdg) * 30, y: q.y - 8, z: q.z + Math.cos(q.hdg) * 30 }; g.emit({ e: 'samFooled', own: m.owner, k: q.kind }, [m.owner, q.owner]); return true;
}

// ---- those who shoot at it ---------------------------------------------------------------
// The destroyer: missiles guided by radar from far off, and its close-in guns when it comes near
function shipFires(g, w, dt) {
  const A = J.sam, C = J.ciws, eye = works(w, 'radar'), from = cellsOf(w); if (w.lost || w.hull < 10) return; w.aa ??= A.count; w.aaIn = Math.max(0, (w.aaIn ?? 3) - dt); w.cwIn = Math.max(0, (w.cwIn ?? 0) - dt);
  const H = J.hover, range = (q) => (q.kind === 'jet' ? A.range : H.range * (q.y < H.low ? H.clutter : 1)) * eye;
  const flat = (q) => Math.hypot(q.x - w.x, q.y * 0.6, q.z - w.z), list = g.aircraft.filter((q) => q.kind !== 'plane' && up(q) && !g.sameSide(q.owner, w.cid) && flat(q) < Math.max(C.from, range(q))); if (!list.length) return;
  const at = { x: w.x, y: 22, z: w.z }, q = list.sort((a, b) => far3(a, at) - far3(b, at)).find((o) => clearView(g, o, w, 22)); if (!q) return; const d = far3(q, at);
  const heli = q.kind === 'heli', seen = from && eye && w.aa > 0 && d > A.near && (!heli || flat(q) < range(q));
  if (heli && seen) { // it takes aim first, which the crew hears in time to go low or behind land
    if (!(g.time - (q.litAt ?? -9) < 1.5)) { q.lit = g.time; g.emit({ e: 'aaAim', own: q.owner }, [q.owner]); } q.litAt = g.time;
  }
  if (seen && (!heli || g.time - q.lit > H.aims) && w.aaIn === 0 && !g.sams.some((m) => m.owner === w.cid && m.target === q && !m.dead && !m.flare)) {
    w.aa--; w.aaIn = (heli ? H.every : A.every) / Math.max(0.3, from.rate); const { x, z } = from, y = from.y + 2;
    g.sams.push({ id: g.nextId++, owner: w.cid, target: q, x, y, z, hdg: bearingTo(x, z, q.x, q.z), pitch: 1.35, v: 60, t: 0, air: true, radar: true }); g.emit({ e: 'aaShot', x: r0(x), y, z: r0(z), ...(heli && { to: q.owner }) }, [...new Set([...g.hearing({ ...w, y: -5, id: null }, ANTI.heard, false), ...g.inTouch(q.owner)])]);
  }
  if (d < C.from && w.cwIn === 0) {
    const n = [0, 1].find((k) => w.ciws[k] <= 0 && ciwsOf(w, k)); if (n === undefined) return; const fit = ciwsOf(w, n);
    w.cwIn = w.ciws[n] = C.busy / fit; g.emit({ e: 'guard', i: w.id, n, m: q.id, x: r0(q.x), y: r0(q.y), z: r0(q.z) }); if (g.random() < (q.kind === 'jet' ? C.jet : H.chance) * fit * clamp(1.6 - d / C.from, 0.6, 1.6)) hurt(g, q, C.harm[0] + g.random() * (C.harm[1] - C.harm[0]), w.cid, null, 'gun', C.counts);
  }
}
// Door guns of helicopters it comes close to
function doorGun(g, h, dt) {
  h.jetIn = Math.max(0, (h.jetIn ?? 0) - dt); if (h.jetIn > 0) return;
  const q = g.aircraft.find((o) => o.kind === 'jet' && up(o) && foe(g, h, o) && far3(o, h) < J.door.range && !manned(h, wrapAngle(bearingTo(h.x, h.z, o.x, o.z) - h.hdg))); if (!q || !clearView(g, h, q, q.y)) return;
  h.jetIn = HELI.guns.every; g.emit({ e: 'doorGun', i: h.id, j: q.id, x: r0(h.x), y: r0(h.y), z: r0(h.z) }); if (g.random() < J.door.chance) hurt(g, q, J.door.harm[0] + g.random() * (J.door.harm[1] - J.door.harm[0]), h.owner);
}
// What the destroyer's close-in guns can shoot down of what a jet sends
export const jetsAt = (g, ship) => [...g.jetShots.filter((m) => m.w === 'ship' && !m.dead && m.target === ship), ...g.bombs.filter((b) => b.w === 'sdb' && !b.dead && b.target === ship)];

// Every tick, after the aircraft have moved
export function moveJets(g, dt) {
  for (const s of g.subs.values()) {
    if (s.jetCd > 0 && !g.aircraft.some((q) => q.owner === s.id && q.kind === 'jet' && up(q) && q.state !== 'go')) s.jetCd = Math.max(0, s.jetCd - dt); // the wait starts when it is gone
    if (s.raked?.n && g.time - s.raked.at > 0.35) { const { n, by } = s.raked; s.raked = null; if (s.alive) g.strike(s, n, by, 'cannon', 0); }
  }
  if (g.aircraft.some((q) => q.kind !== 'plane' && up(q))) for (const w of g.traffic) if (w.war && !w.cls) shipFires(g, w, dt);
  if (g.aircraft.some((q) => q.kind === 'jet' && up(q))) { for (const h of g.aircraft) if (h.kind === 'heli' && up(h) && h.state !== 'land' && h.state !== 'lift') doorGun(g, h, dt); }
  for (const b of g.slugs) (b.gun === 'door' ? moveRound : moveSlug)(g, b, dt); settleRounds(g); g.slugs = g.slugs.filter((b) => !b.dead);
  for (const m of g.jetShots) if (!m.dead) moveShot(g, m, dt); over(g, 'jetShots');
  for (const b of g.bombs) if (!b.dead) moveBomb(g, b, dt); g.bombs = g.bombs.filter((b) => !b.dead);
}

// ---- the computer's captains ---------------------------------------------------------------
// Now and then one of them calls a jet: never two in the air at once, and with a loadout that suits what it knows of
export function captainJet(g, s, me, dt) {
  const B = J.bots; if (!g.allowed('jet') || g.time < B.from || s.jetCd > 0 || (s.jetIn = (s.jetIn ?? B.every[0] * g.random()) - dt) > 0) return;
  s.jetIn = 5; if (!linked(g, s.id)) return; s.jetIn = B.every[0] + g.random() * (B.every[1] - B.every[0]);
  if (g.aircraft.some((q) => q.kind === 'jet' && g.subs.get(q.owner)?.target)) return;
  const c = me && g.contact(s.id, me.id), knows = c?.level > 0, flying = g.aircraft.some((q) => up(q) && foe(g, { owner: s.id }, q)), a = g.random() * 6.283, r = Math.sqrt(g.random()) * PRACTICE.air.scatter * 1.4, at = knows ? me : { x: 0, z: 0 };
  const load = flying && g.random() < 0.4 ? 'air' : g.time > 240 && g.allowed('jetnuke') && g.random() < B.nuke ? 'nuke' : ['bomb', 'sdb', 'ship'][Math.floor(g.random() * 3)];
  let x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r; const d = Math.hypot(x, z), most = WORLD.battleRadius * 0.95; if (d > most) { x *= most / d; z *= most / d; } callJet(g, s, { x, z, load });
}

// ---- what one player is told ----------------------------------------------------------------
// About a jet in sight: burner, gun, open doors and how hard it turns, and for its owner everything on board
export function jetSeen(g, q, own) {
  const open = q.doors && g.time < q.doors.until;
  const st = (q.stick ?? [0, 0, 0]).map(r1), nz = [st[0] - st[1] * 0.5, st[0] + st[1] * 0.5].map((v) => r1(clamp(v, -1, 1)));
  return { bu: r1(q.burn), th: r1(q.th ?? 0.6), ...(st.some(Boolean) && { cs: st, nz }), ...(q.gear && { g: 1 }), ...(q.hook && { hk: 1 }), ...(q.air && { ab: 1 }), ...partsSeen(q, own, g.time), pl: Math.round(q.pull * 100) / 100, ...(q.firing && { gu: 1 }), ...(open && { do: q.doors.side ? 2 : 1 }), ...(q.jamT > 0 && { jm: 1 }), ...((q.hp ?? 100) < 65 && { mh: 1 }), ...(own && { cx: r0(q.cx), cz: r0(q.cz), sp: 1, ld: KINDS.indexOf(q.load), mw: q.main, hm: q.heat, rd: q.rounds, fl: q.flares, jc: Math.ceil(q.jamCd), hp: Math.max(1, Math.round(q.hp ?? 100)) }) };
}
export function jetMe(g, s) {
  const q = ownJet(g, s.id), m = q && linked(g, s.id) ? after(g, q).sort((a, b) => far3(a, q) - far3(b, q)) : [];
  return { jc: s.jetCd > 0 ? 0 : 1, jcd: q && q.state !== 'go' ? 0 : Math.ceil(s.jetCd), ...(m.length && { jw: [r3(bearingTo(q.x, q.z, m[0].x, m[0].z)), r0(far3(m[0], q) / 10) * 10, m[0].radar ? 1 : 0, m.length] }) };
}
export function jetArms(g, id, all, me) {
  const whose = (q) => ({ o: q.owner === id ? 1 : 0, ...(all && q.owner && { ow: q.owner }) }); // as in snapshotFor
  const seen = (m) => all || m.owner === id || g.mastUp(me) || far3(m, me) < ANTI.heard || fromAir(g, id, m, 2500) || m.target?.owner === id, put = (m, k) => ({ i: m.id, ...whose(m), w: k, x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r3(m.hdg), p: r3(m.pitch) });
  return { jm: withEnded(g, 'jetShots').filter(seen).map((m) => ({ ...put(m, ARMS.indexOf(m.w)), ...ends(m), ...(m.sky && { sk: 1 }), ...(m.t < 0.25 && { c: 1 }) })), jb: g.bombs.filter(seen).map((b) => ({ ...put(b, BOMBS.indexOf(b.w)), ...(b.open && { op: 1 }), ...(b.owner === id && { tx: r0(b.tx), tz: r0(b.tz) }) })) };
}
