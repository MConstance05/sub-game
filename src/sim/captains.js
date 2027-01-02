// The enemies in practice. Each boat is given a captain with a way of fighting (PRACTICE.captains), and
// nothing tells the player which. They go by what their own sonar tells them, as a player would, so staying
// quiet works, and they are held to the same weapons and limits. They hunt only the player and never harm each
// other, unless practice is set to every sub for itself (`ffa`).
import { shyOf } from './orbital.js';
import { SUB, TORPEDO, torpedoOf, NEEDLE, NUKETORP, needleTime, LOADS, MISSILE, HYPER, ICBM, DEEPNUKE, ANTI, QUIET, ARRAY, WORLD, PRACTICE, clamp, wrapAngle, bearingTo, missileFlightTime } from './constants.js';
import { planFlight, hitsLand, SINK } from './flight.js';
import { planHyper, hyperTime } from './hyper.js';
import { captainAir } from './air.js';
import { workDeck } from './podcaptain.js';
import { nextGoal } from './search.js';
import { hangs, roofOf } from './icebreak.js';

const DEEPEST = 300; // they keep clear of crush depth
const between = (g, [a, b]) => a + g.random() * (b - a);

// A way of fighting that no other enemy is using at the moment
export function pickCaptain(g) {
  const all = Object.keys(PRACTICE.captains), taken = new Set([...g.subs.values()].filter((s) => s.alive && s.captain).map((s) => s.captain));
  const free = all.filter((k) => !taken.has(k));
  return free[Math.floor(g.random() * free.length)] ?? all[0];
}

// Too near the edge of the battle area, unless that is on its way back in
const leaves = (s, x, z) => { const r = Math.hypot(x, z); return r > WORLD.battleRadius - 100 && r > Math.hypot(s.x, s.z) - 20; };
function canGo(g, s, a) {
  const creeps = PRACTICE.captains[s.captain].floor;
  for (let f = 80; f <= 480; f += 50) {
    const x = s.x + Math.sin(a) * f, z = s.z - Math.cos(a) * f, sx = Math.cos(a) * 35, sz = Math.sin(a) * 35;
    const h = Math.max(g.terrain.heightAt(x, z), g.terrain.heightAt(x + sx, z + sz), g.terrain.heightAt(x - sx, z - sz)); // room on both sides
    if (leaves(s, x, z) || hangs(g, x, z, s.y)) return false; // the edge, or a keel or an iceberg
    if (creeps ? h > Math.min(-70, s.y + f * 0.25) : h > s.y - 30) return false;
  }
  return true;
}
// Turn towards `a`, or as near to it as there is water for
function steerFor(g, s, a) {
  for (let k = 0; k < 22; k++) { const q = wrapAngle(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.3); if (canGo(g, s, q)) { s.course = q; return; } }
  let low = Infinity; // boxed in: whichever way is deepest
  for (let k = 0; k < 16; k++) { const q = (k / 16) * Math.PI * 2 - Math.PI, h = Math.max(...[90, 170, 260].map((f) => { const x = s.x + Math.sin(q) * f, z = s.z - Math.cos(q) * f; return g.terrain.heightAt(x, z) + (leaves(s, x, z) ? 1000 : 0); })); if (h < low) { low = h; s.course = q; } }
}

// Whom to hunt. In a free for all that is whoever it hears nearest by, or whoever is shooting at it, and it
// sticks with them until it loses them or somebody comes much closer
function choosePrey(g, s, chaser) {
  const foes = [...g.subs.values()].filter((o) => !g.sameSide(o.id, s.id));
  if (!g.ffa && foes.length < 2) { s.prey = foes[0]?.alive ? foes[0].id : null; return s.prey ? foes[0] : null; }
  const known = (id) => { const c = g.contacts.get(s.id).get(id)?.heard; return g.subs.get(id)?.alive && c && g.time - c.at < 12 ? Math.hypot(c.x - s.x, c.z - s.z) : Infinity; };
  let best = s.prey && known(s.prey) < Infinity ? s.prey : null, d = best ? known(best) * 0.6 : Infinity;
  for (const o of foes) if (known(o.id) < d) { best = o.id; d = known(o.id); }
  if (chaser && g.subs.get(chaser.owner)?.alive && !g.sameSide(chaser.owner, s.id)) best = chaser.owner;
  if (best !== s.prey) { s.prey = best; s.aware = 0; if (!counting(s)) s.raid = null; }
  return best ? g.subs.get(best) : null;
}

// Just before a torpedo hits, some of them turn hard and change depth at the same time
function jink(g, s, t) {
  const D = PRACTICE.dodge, d = Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z), left = d / Math.max(20, t.v - s.v * Math.cos(t.hdg - s.hdg));
  if (left > D.from + 2) s.jinked = null; // it is coming round again
  if (s.jinked === t.id || left > D.from || left < D.to) return;
  s.jinked = t.id;
  if (g.random() > D.chance) return;
  const floor = g.terrain.heightAt(s.x, s.z), side = Math.sin(t.hdg - s.hdg) > 0 ? 1 : -1;
  s.jink = { left: D.hold, side: canGo(g, s, s.hdg + side * 0.6) ? side : -side, y: s.y - floor > 110 && s.y > 60 - DEEPEST && (s.y > -70 || g.random() < 0.5) ? s.y - 55 : Math.min(-12, s.y + 55) };
}

function steer(g, s, prey, chaser, dt) {
  const C = PRACTICE.captains[s.captain], heard = prey ? g.contacts.get(s.id).get(prey.id)?.heard : null;
  const away = heard ? bearingTo(heard.x, heard.z, s.x, s.z) : 0, d = heard ? Math.hypot(heard.x - s.x, heard.z - s.z) : Infinity;
  s.thr = C.thr;
  if (chaser) {
    s.thr = 4;
    if (chaser.nuke) { if (!((s.thinkIn = (s.thinkIn ?? 0) - dt) > 0)) { s.thinkIn = 1; steerFor(g, s, bearingTo(chaser.x, chaser.z, s.x, s.z)); } } // straight away from its blast, their own too
    else if (!s.dodging) steerFor(g, s, chaser.hdg + (g.random() < 0.5 ? 0.6 : -0.6)); // run from it
  } else if ((s.thinkIn = (s.thinkIn ?? 0) - dt) <= 0) {
    s.thinkIn = 2;
    if (heard && s.captain === 'hunter') steerFor(g, s, away + (d > 650 ? Math.PI + 0.35 : 1.7)); // closes in off to one side, then circles
    else if (heard && s.captain === 'gunner') steerFor(g, s, away + (d < 1300 ? 0.4 : d > 1900 ? Math.PI : 1.6)); // keeps its distance
    else if (heard && s.captain === 'trapper') steerFor(g, s, away); // runs, and leaves its mines in between
    else if (s.captain === 'ghost') hide(g, s, heard, away);
    else if (g.ffa && !heard) roam(g, s);
    else if (!heard && WORLD.far) { const q = nextGoal(g, s); s.brisk = !!q && Math.hypot(q.x - s.x, q.z - s.z) > PRACTICE.search.brisk; if (q) steerFor(g, s, bearingTo(s.x, s.z, q.x, q.z)); }
  }
  if (!chaser && heard) {
    if (s.captain === 'hunter' && d > 650) s.thr = 3;
    if (s.captain === 'gunner' && d < 1300) s.thr = 3;
    if (s.captain === 'trapper' && d < 1200) s.thr = 3;
  }
  if (!chaser && !heard && (g.ffa || s.brisk) && s.captain !== 'ghost') s.thr = 3;
  if (!chaser && s.captain === 'ghost' && s.lying > 0) { s.lying -= dt; s.thr = 1; }
  s.dodging = !!chaser;
  // Held fast against the ground: back off, then try another way
  s.stuck = s.thr > 1 && Math.abs(s.v) < 1.5 ? (s.stuck ?? 0) + dt : 0;
  if (s.stuck > 3) s.backing = 12;
  if (s.backing > 0) { s.backing -= dt; s.thr = 0; s.rudCmd = 0; s.orderY = Math.min(-30, s.y + 10); return; }
  if (chaser && !chaser.nuke) jink(g, s, chaser); else s.jinked = null;
  if (s.jink && (s.jink.left -= dt) > 0) { s.rudCmd = s.jink.side; s.orderY = s.jink.y; return; }
  s.jink = null;
  if (!canGo(g, s, s.course)) steerFor(g, s, s.course);
  s.rudCmd = clamp(wrapAngle(s.course - s.hdg) * 2, -1, 1);
  if (s.raid || s.deck) return;
  if (C.floor) { // hugs the ground, looking a little ahead
    let floor = -1e9;
    for (let f = -60; f <= 180; f += 30) floor = Math.max(floor, g.terrain.heightAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f));
    s.orderY = clamp(floor + C.floor, -DEEPEST, -30);
  } else s.orderY = -C.depth + C.sway * Math.sin(g.time / 14);
}

// Lies still on a good patch of ground, and slips off to another now and then or when it has been heard
function hide(g, s, heard, away) {
  if (s.lying > 0) return;
  if (g.floorCover(s) >= 0.5 && !heard && !s.moveOn) { s.lying = 25 + g.random() * 30; s.moveOn = true; return; }
  if (g.time < (s.nextPlace ?? 0)) return;
  s.nextPlace = g.time + 14; s.moveOn = false;
  let best = -1e9, way = s.course;
  for (let k = 0; k < 10; k++) { // looks for ground it can reach without being crushed, and rock to keep behind
    const a = (k / 10) * Math.PI * 2, x = s.x + Math.sin(a) * 400, z = s.z - Math.cos(a) * 400, h = g.terrain.heightAt(x, z);
    if (!canGo(g, s, a)) continue;
    const score = (h > -DEEPEST - 20 ? 2 : 0) + (heard && g.terrain.lineBlocked(x, Math.max(h + 25, -DEEPEST), z, heard.x, heard.y, heard.z) ? 2 : 0) + (heard ? Math.cos(wrapAngle(a - away)) : 0) + g.random() + Math.cos(wrapAngle(a - s.course)) * 0.5;
    if (score > best) { best = score; way = a; }
  }
  s.course = way;
}

// With everyone against everyone they go looking: from place to place around the middle of the map, pinging now
// and then, which lights up whoever is near and tells them who is asking
function roam(g, s) {
  if (!s.goal || Math.hypot(s.goal.x - s.x, s.goal.z - s.z) < 300) { const a = g.random() * Math.PI * 2, q = Math.sqrt(g.random()) * PRACTICE.roam * WORLD.wide; s.goal = { x: Math.sin(a) * q, z: Math.cos(a) * q }; }
  steerFor(g, s, bearingTo(s.x, s.z, s.goal.x, s.goal.z));
}
// Everyone hears a ballistic missile leave. Some captains dive for shelter, after a moment, where the sea is deep enough
function takeShelter(g, s, dt) {
  const m = g.missiles.find((q) => q.big && !q.sky && !g.sameSide(q.owner, s.id));
  if (!m) { s.shelter = null; return; }
  if (s.shelter?.id !== m.id) s.shelter = { id: m.id, deep: g.random() < 0.35, wait: g.random() < PRACTICE.icbm.heed ? between(g, PRACTICE.icbm.react) : Infinity };
  if ((s.shelter.wait -= dt) > 0 || s.backing > 0) return;
  if (s.shelter.deep) { s.orderY = Math.max(s.orderY, -DEEPNUKE.calm[0] + 2); s.thr = Math.max(s.thr, 3); return; } // nobody can tell which kind it is, so some come up instead
  const floor = Math.max(...[0, 60, 130].map((f) => g.terrain.heightAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f)));
  s.orderY = Math.min(s.orderY, Math.max(-ICBM.safe - 15, floor + 20)); s.thr = Math.max(s.thr, 3);
}
function lookAround(g, s, dt) {
  const C = PRACTICE.captains[s.captain];
  if (!g.ffa || !C.pingEvery || g.time < PRACTICE.peace) return;
  s.pingIn = (s.pingIn ?? between(g, C.pingEvery) * 0.5) - dt;
  if (s.pingIn <= 0) { g.ping(s); s.pingIn = between(g, C.pingEvery); }
}

// A hypersonic missile never changes course. Whoever turns hard and dives in time is no longer where it comes down
function duck(g, s, dt) {
  const m = g.missiles.find((q) => q.hyper && !q.dead && (q === s.duck?.m ? q.phase < 2 : g.threat(s, q) !== null));
  if (!m) { s.duck = null; return; }
  s.duck ??= { m, wait: between(g, PRACTICE.duck), hdg: s.hdg + (g.random() < 0.5 ? -1.5 : 1.5) };
  if ((s.duck.wait -= dt) > 0 || s.backing > 0) return;
  const floor = Math.max(...[0, 60, 130].map((f) => g.terrain.heightAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f)));
  steerFor(g, s, s.duck.hdg); s.rudCmd = clamp(wrapAngle(s.course - s.hdg) * 2, -1, 1); s.thr = Math.min(s.thr, 1); s.orderY = Math.max(Math.min(s.orderY, s.y - 60, -HYPER.deepest - 10), floor + 20);
}

export function command(g, s, dt) {
  decide(g, s, dt); takeShelter(g, s, dt); shyOf(g, s); duck(g, s, dt); captainAir(g, s, g.subs.get(s.prey), dt);
  // The one that hides runs silent, but not while it flees or has tubes to load or damage to mend
  s.quietOn = s.captain === 'ghost' && !s.dodging && s.thr <= QUIET.throttle && !(s.backing > 0) && !s.tubes.some((t) => t > 0) && !s.flood && !Object.values(s.sys).some((v) => v > 0);
  // It also listens on a towed array, and cuts it loose when it has to run
  if (s.captain === 'ghost') { if (s.dodging || s.backing > 0 || s.thr > ARRAY.throttle) g.cutArray(s); else if (s.arrayCd === 0) s.arrayOn = s.thr > 0; }
}
function decide(g, s, dt) {
  const C = PRACTICE.captains[s.captain], shots = (g.shots ??= new Map());
  const away = (t) => Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z);
  const chaser = g.torpedoes.find((t) => t.target === s.id && away(t) < PRACTICE.decoyRange) ?? g.torpedoes.find((t) => t.nuke && !(t.hold > 0) && away(t) < (t.owner === s.id ? (t.run > NUKETORP.enableRun - 100 ? PRACTICE.nuke.clear : 0) : g.sameSide(t.owner, s.id) ? 0 : PRACTICE.nuke.near));
  s.fireCd = Math.max(0, (s.fireCd ?? 0) - dt); s.raidCd = Math.max(0, (s.raidCd ?? 0) - dt);
  if (s.decoyCd <= 0 && g.random() < dt * 0.8 && (chaser?.target === s.id || g.missiles.some((m) => m.capsule && m.homing && m.lock === s.id && !m.dead))) g.dropDecoy(s);
  const me = choosePrey(g, s, chaser), inbound = watchSky(g, s, dt);
  if (!me) { s.aware = 0; endRaid(s); steer(g, s, null, chaser, dt); if (inbound) comeUp(s); if (g.time > PRACTICE.peace) workDeck(g, s, null, null, false, chaser, dt); if (!chaser) followLure(g, s, shots); lookAround(g, s, dt); return; }
  // Being shot at gives the shooter away
  const c = g.contact(s.id, me.id), hunted = g.torpedoes.some((t) => t.owner === me.id && t.target === s.id);
  // Listening gives it only bearings, so it needs a while to work out where the sound is, and aims less well then
  const placed = c.level === 2 || (c.level === 1 && c.solved >= 1);
  s.aware = placed || hunted ? Math.min(C.react + 12, (s.aware ?? 0) + dt) : Math.max(0, (s.aware ?? 0) - dt * 0.5);
  const aware = s.aware >= C.react, d = Math.hypot(me.x - s.x, me.z - s.z);
  steer(g, s, aware ? me : null, chaser, dt); if (inbound) comeUp(s);
  if (!shots.has(me.id)) shots.set(me.id, { next: 0, raid: 0 });
  const gap = shots.get(me.id); // nobody has everyone shooting at them at once
  if (!aware && !chaser && !s.raid && c.level < 1) followLure(g, s, shots);
  if (g.time < PRACTICE.peace) return;
  layMine(g, s, aware ? me : null, dt);
  workDeck(g, s, me, gap, placed && aware, chaser, dt);
  if (s.raid) { raid(g, s, me, gap, placed, chaser, dt); return; }
  if (!aware || s.fireCd > 0 || g.time < gap.next) return;
  const open = d < C.range && !g.terrain.lineBlocked(s.x, s.y, s.z, me.x, me.y, me.z);
  // A missile reaches further than a torpedo, and over whatever is in between
  const unarmed = ![0, 2].some((k) => g.canLoad(s, k)), armed = g.allowed('missile') && (s.missiles > 0 || !g.loadout), cruise = armed && -me.y < PRACTICE.raid.reach, dash = g.allowed('hyper') && s.hypers > 0 && d > HYPER.minRange * 1.05 && -me.y < HYPER.half, rises = armed || dash ? C.missiles : g.allowed('icbm') ? C.icbm ?? 0 : 0;
  if (rises > 0 && !roofOf(g, s) && !chaser && (!s.deck || s.deck.kind) && placed && (s.missiles > 0 || dash || (g.loadout && s.icbms + s.deeps > 0)) && s.raidCd <= 0 && g.time >= gap.raid && d > PRACTICE.raid.near && (d < MISSILE.maxRange || dash) && (!open || unarmed || g.random() < C.missiles)) {
    const raid = { left: PRACTICE.raid.give, shots: 0, hyper: dash && (s.missiles <= 0 || !cruise || d >= MISSILE.maxRange || g.random() < PRACTICE.raid.hyper) };
    s.raidCd = C.raidEvery; gap.raid = g.time + PRACTICE.raid.between; // one boat at a time
    // Too deep for the missiles it has: it only comes up if it is going to send a nuclear one
    if (cruise || dash || !armed || (raid.nuke = nuclearToo(g, s))) { s.raid = raid; return; }
  }
  if (!open || (s.captain === 'ghost' && !placed)) return;
  if (C.needles) s.load = placed && g.random() < C.needles ? LOADS.indexOf('needle') : 0; // it had time to change them since its last shot
  // Now and then a nuclear one, at a boat that is slow enough for it and far enough away
  const P = PRACTICE.nuke, big = LOADS.indexOf('nuketorp'), nuke = C.nukes && placed && !chaser && g.time > P.from && d > P.near && d < P.far && me.v < P.slow && g.canLoad(s, big) && (unarmed || g.random() < C.nukes);
  if (nuke) s.load = big; else if (unarmed) return; else if (!g.canLoad(s, s.load) || s.load === big || LOADS[s.load] === 'tomahawk') s.load = g.canLoad(s, 0) ? 0 : 2;
  const N = torpedoOf(s.load), fast = N === NEEDLE, lead = fast ? needleTime(d, wrapAngle(bearingTo(s.x, s.z, me.x, me.z) - s.hdg)) : d / N.speed, off = (g.random() * 2 - 1) * PRACTICE.aimError * (c.level === 2 ? 1 : 2) * (fast ? 0.4 : 1);
  const x = me.x + Math.sin(me.hdg) * me.v * lead, z = me.z - Math.cos(me.hdg) * me.v * lead, hdg = bearingTo(s.x, s.z, x, z) + off, far = Math.hypot(x - s.x, z - s.z);
  g.fireTorpedo(s, { hdg, depth: -me.y, lock: me.id, ...(fast ? { x: s.x + Math.sin(hdg) * far, y: me.y, z: s.z - Math.cos(hdg) * far } : {}) });
  s.fireCd = C.reload * (0.85 + g.random() * 0.4); s.lying = 0; s.moveOn = false; s.nextPlace = 0;
  gap.next = g.time + PRACTICE.between;
}

// Goes to look at a drone that sounds like a submarine, and may waste a torpedo on it. Once it has seen what
// it is, the same drone does not fool it again.
function followLure(g, s, shots) {
  const C = PRACTICE.captains[s.captain], wise = (s.wise ??= new Set());
  for (const d of g.drones) if (!g.sameSide(d.owner, s.id) && g.seesDrone(s, d)) wise.add(d.id);
  const [, c] = [...(s.lures ?? [])].find(([id, q]) => q.on && !wise.has(id)) ?? [];
  if (!c) return;
  if (s.captain !== 'ghost') { if (g.time > (s.lookAt ?? 0)) { s.lookAt = g.time + 2; steerFor(g, s, bearingTo(s.x, s.z, c.x, c.z)); } s.thr = Math.max(s.thr, 3); }
  const id = s.prey ?? g.player()?.id, gap = shots.get(id) ?? { next: 0, raid: 0 };
  if (g.time < PRACTICE.peace || s.fireCd > 0 || g.time < gap.next || Math.hypot(c.x - s.x, c.z - s.z) > C.range * 0.7 || g.terrain.lineBlocked(s.x, s.y, s.z, c.x, c.y, c.z)) return;
  g.fireTorpedo(s, { hdg: bearingTo(s.x, s.z, c.x, c.z), depth: -c.y });
  s.fireCd = C.reload; gap.next = g.time + PRACTICE.between; shots.set(id, gap);
}

// Shoots at missiles coming down on it, after a moment to react. One that is not far too deep comes up for it.
function watchSky(g, s, dt) {
  const coming = g.missiles.filter((m) => m.phase === 1 && m.lock === s.id && g.threat(s, m) !== null);
  if (!coming.length) { s.alarmed = null; return false; }
  s.alarmed ??= between(g, PRACTICE.antiDelay);
  if ((s.alarmed -= dt) <= 0 && s.antiCd === 0) g.fireAnti(s, true);
  return s.antis > 0 && !s.duck && s.captain !== 'ghost' && -s.y < PRACTICE.antiRise && (-s.y < MISSILE.deepest || coming.some((m) => m.hyper || m.capsule)) && !(s.backing > 0);
}
const comeUp = (s) => { s.orderY = Math.max(s.orderY, 6 - ANTI.depth); };

const nuclearToo = (g, s) => g.time > PRACTICE.icbm.from && (s.icbms > 0 || s.deeps > 0) && !s.bay && g.allowed('icbm') && g.random() < (PRACTICE.captains[s.captain].icbm ?? 0);
// Rises to launch depth, which gives it away, fires a short salvo at where its target should be, and goes back down
function raid(g, s, me, gap, seen, chaser, dt) {
  const R = PRACTICE.raid, q = s.raid, left = q.hyper ? s.hypers : s.missiles;
  if (!s.deck) s.orderY = -R.depth; // with its launcher raised it stays on the surface, and launches from there
  if ((q.left -= dt) <= 0 || (chaser && !(q.big && s.bay && s.bay.t > ICBM.prepare - ICBM.doors)) || q.shots >= Math.min(PRACTICE.captains[s.captain].salvo, q.hyper ? 2 : 9) || (left <= 0 && !q.big && !(g.loadout && q.big === undefined))) { endRaid(s); return; }
  if (!seen || -s.y > SUB.missileDepth || s.missileCd > 0) return;
  const N = PRACTICE.icbm;
  if (q.big === undefined) {
    q.big = q.nuke ? !s.bay : nuclearToo(g, s);
    if (q.big) { // now and then it is a ballistic one, and then only that. It aims at where the target is heading
      const t = (ICBM.prepare + ICBM.flight) * g.random(), a = g.random() * Math.PI * 2, off = Math.sqrt(g.random()) * N.scatter;
      const x = me.x + Math.sin(me.hdg) * me.v * t + Math.sin(a) * off, z = me.z - Math.cos(me.hdg) * me.v * t + Math.cos(a) * off;
      const low = g.terrain.heightAt(x, z) < -200; // they leave the deep kind set to the sea floor, and only use it where that is deep
      if (s.icbms > 0 || low) g.fireIcbm(s, { x, z, deep: s.icbms <= 0 || (me.y < -110 && s.deeps > 0 && low && Math.hypot(x - s.x, z - s.z) > DEEPNUKE.minRange) }); // the kind that reaches where the target is
      q.big = !!s.bay; q.left = Math.max(q.left, ICBM.prepare + 2);
    }
  }
  if (q.big) { if (!s.bay || s.bay.gone) endRaid(s); return; }
  if (!g.allowed(q.hyper ? 'hyper' : 'missile') || left <= 0 || (!q.hyper && -me.y >= R.reach)) { endRaid(s); return; }
  const far = Math.hypot(me.x - s.x, me.z - s.z), wait = 0.7 - s.y / 24 + (q.hyper ? hyperTime(far, -me.y) : missileFlightTime(far)) + (q.hyper ? -me.y / HYPER.sink : Math.min(-me.y, MISSILE.full) / SINK), a = g.random() * Math.PI * 2, off = Math.sqrt(g.random()) * (q.hyper ? R.tight : R.scatter);
  const x = me.x + Math.sin(me.hdg) * me.v * wait + Math.sin(a) * off, z = me.z - Math.cos(me.hdg) * me.v * wait + Math.cos(a) * off;
  const to = Math.hypot(x - s.x, z - s.z); if (to < (q.hyper ? HYPER : MISSILE).minRange || hitsLand(g.terrain, q.hyper ? planHyper(to, -me.y) : planFlight(s.x, s.z, x, z, -me.y), s.x, s.z, x, z)) { endRaid(s); return; }
  g.fireMissile(s, { x, z, depth: -me.y, lock: me.id }, q.hyper);
  q.shots++; q.left = Math.max(q.left, MISSILE.cooldown + 2);
  gap.next = g.time + PRACTICE.between; // no torpedoes on top of it
}
const counting = (s) => s.raid?.big && s.bay && !s.bay.gone; // a nuclear launch under way is seen through
function endRaid(s) { s.raid = null; } // its captain's usual depth takes over again

// Now and then along its way, and in the path of anyone on its tail
function layMine(g, s, me, dt) {
  const C = PRACTICE.captains[s.captain];
  s.mineIn = (s.mineIn ?? between(g, C.mineEvery) * 0.6) - dt; s.tailIn = Math.max(0, (s.tailIn ?? 0) - dt);
  const tailed = me && s.tailIn <= 0 && Math.hypot(me.x - s.x, me.z - s.z) < 900 && Math.abs(wrapAngle(bearingTo(s.x, s.z, me.x, me.z) - s.hdg)) > 2;
  if ((s.mineIn > 0 && !tailed) || s.mines <= 0 || s.mineCd > 0) return;
  g.dropMine(s);
  s.mineIn = between(g, C.mineEvery); s.tailIn = C.tailEvery;
}
