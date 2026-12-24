// The enemies in practice. Each boat is given a captain with a way of fighting (PRACTICE.captains), and
// nothing tells the player which. They go by what their own sonar tells them, as a player would, so staying
// quiet works, and they are held to the same weapons and limits. They never harm each other.
import { SUB, TORPEDO, MISSILE, WORLD, PRACTICE, clamp, wrapAngle, bearingTo, missileFlightTime } from './constants.js';
import { planFlight, hitsLand, SINK } from './flight.js';

const DEEPEST = 300; // they keep clear of crush depth
const between = (g, [a, b]) => a + g.random() * (b - a);

// A way of fighting that no other enemy is using at the moment
export function pickCaptain(g) {
  const all = Object.keys(PRACTICE.captains), taken = new Set([...g.subs.values()].filter((s) => s.alive && s.captain).map((s) => s.captain));
  const free = all.filter((k) => !taken.has(k));
  return free[Math.floor(g.random() * free.length)] ?? all[0];
}

function canGo(g, s, a) {
  const creeps = PRACTICE.captains[s.captain].floor;
  for (let f = 80; f <= 480; f += 50) {
    const x = s.x + Math.sin(a) * f, z = s.z - Math.cos(a) * f, sx = Math.cos(a) * 35, sz = Math.sin(a) * 35;
    const h = Math.max(g.terrain.heightAt(x, z), g.terrain.heightAt(x + sx, z + sz), g.terrain.heightAt(x - sx, z - sz)); // room on both sides
    if (Math.hypot(x, z) > WORLD.battleRadius - 100) return false;
    if (creeps ? h > Math.min(-70, s.y + f * 0.25) : h > s.y - 30) return false;
  }
  return true;
}
// Turn towards `a`, or as near to it as there is water for
function steerFor(g, s, a) {
  for (let k = 0; k < 22; k++) { const q = wrapAngle(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.3); if (canGo(g, s, q)) { s.course = q; return; } }
  let low = Infinity; // boxed in: whichever way is deepest
  for (let k = 0; k < 16; k++) { const q = (k / 16) * Math.PI * 2 - Math.PI, h = Math.max(...[90, 170, 260].map((f) => g.terrain.heightAt(s.x + Math.sin(q) * f, s.z - Math.cos(q) * f))); if (h < low) { low = h; s.course = q; } }
}

function steer(g, s, aware, chaser, dt) {
  const C = PRACTICE.captains[s.captain], heard = aware ? g.contacts.get(s.id).get(g.player()?.id)?.heard : null;
  const away = heard ? bearingTo(heard.x, heard.z, s.x, s.z) : 0, d = heard ? Math.hypot(heard.x - s.x, heard.z - s.z) : Infinity;
  s.thr = C.thr;
  if (chaser) {
    s.thr = 4;
    if (!s.dodging) steerFor(g, s, chaser.hdg + (g.random() < 0.5 ? 0.6 : -0.6)); // run from it
  } else if ((s.thinkIn = (s.thinkIn ?? 0) - dt) <= 0) {
    s.thinkIn = 2;
    if (heard && s.captain === 'hunter') steerFor(g, s, away + (d > 650 ? Math.PI + 0.35 : 1.7)); // closes in off to one side, then circles
    else if (heard && s.captain === 'gunner') steerFor(g, s, away + (d < 1300 ? 0.4 : d > 1900 ? Math.PI : 1.6)); // keeps its distance
    else if (heard && s.captain === 'trapper') steerFor(g, s, away); // runs, and leaves its mines in between
    else if (s.captain === 'ghost') hide(g, s, heard, away);
  }
  if (!chaser && heard) {
    if (s.captain === 'hunter' && d > 650) s.thr = 3;
    if (s.captain === 'gunner' && d < 1300) s.thr = 3;
    if (s.captain === 'trapper' && d < 1200) s.thr = 3;
  }
  if (!chaser && s.captain === 'ghost' && s.lying > 0) { s.lying -= dt; s.thr = 1; }
  s.dodging = !!chaser;
  // Held fast against the ground: back off, then try another way
  s.stuck = s.thr > 1 && Math.abs(s.v) < 1.5 ? (s.stuck ?? 0) + dt : 0;
  if (s.stuck > 3) s.backing = 12;
  if (s.backing > 0) { s.backing -= dt; s.thr = 0; s.rudCmd = 0; s.orderY = Math.min(-30, s.y + 10); return; }
  if (!canGo(g, s, s.course)) steerFor(g, s, s.course);
  s.rudCmd = clamp(wrapAngle(s.course - s.hdg) * 2, -1, 1);
  if (s.raid) return;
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

export function command(g, s, dt) {
  const C = PRACTICE.captains[s.captain], me = g.player();
  const chaser = g.torpedoes.find((t) => t.target === s.id && Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z) < PRACTICE.decoyRange);
  s.fireCd = Math.max(0, (s.fireCd ?? 0) - dt); s.raidCd = Math.max(0, (s.raidCd ?? 0) - dt);
  if (chaser && s.decoyCd <= 0 && g.random() < dt * 0.8) g.dropDecoy(s);
  if (!me?.alive) { s.aware = 0; endRaid(s); steer(g, s, false, chaser, dt); return; }
  // Being shot at gives the shooter away
  const c = g.contact(s.id, me.id), hunted = g.torpedoes.some((t) => t.owner === me.id && t.target === s.id);
  s.aware = c.level === 2 || hunted ? Math.min(C.react + 12, (s.aware ?? 0) + dt) : Math.max(0, (s.aware ?? 0) - dt * 0.5);
  const aware = s.aware >= C.react, d = Math.hypot(me.x - s.x, me.z - s.z);
  steer(g, s, aware, chaser, dt);
  if (g.time < PRACTICE.peace) return;
  layMine(g, s, aware ? me : null, dt);
  if (s.raid) { raid(g, s, me, c.level === 2, chaser, dt); return; }
  if (!aware || s.fireCd > 0 || g.time < (g.nextShot ?? 0)) return;
  const open = d < C.range && !g.terrain.lineBlocked(s.x, s.y, s.z, me.x, me.y, me.z);
  // A missile reaches further than a torpedo, and over whatever is in between
  if (C.missiles > 0 && !chaser && c.level === 2 && s.missiles > 0 && s.raidCd <= 0 && g.time >= (g.nextRaid ?? 0) && d > PRACTICE.raid.near && d < MISSILE.maxRange && (!open || g.random() < C.missiles)) {
    s.raid = { left: PRACTICE.raid.give, shots: 0 };
    s.raidCd = C.raidEvery; g.nextRaid = g.time + PRACTICE.raid.between; // one boat at a time
    return;
  }
  if (!open || (s.captain === 'ghost' && c.level < 2)) return;
  const lead = d / TORPEDO.speed, x = me.x + Math.sin(me.hdg) * me.v * lead, z = me.z - Math.cos(me.hdg) * me.v * lead;
  g.fireTorpedo(s, { hdg: bearingTo(s.x, s.z, x, z) + (g.random() * 2 - 1) * PRACTICE.aimError, depth: -me.y, lock: me.id });
  s.fireCd = C.reload * (0.85 + g.random() * 0.4); s.lying = 0; s.moveOn = false; s.nextPlace = 0;
  g.nextShot = g.time + PRACTICE.between;
}

// Rises to launch depth, which gives it away, fires a short salvo at where you should be, and goes back down
function raid(g, s, me, seen, chaser, dt) {
  const R = PRACTICE.raid, q = s.raid;
  s.orderY = -R.depth;
  if ((q.left -= dt) <= 0 || chaser || q.shots >= PRACTICE.captains[s.captain].salvo || s.missiles <= 0) { endRaid(s); return; }
  if (!seen || -s.y > SUB.missileDepth || s.missileCd > 0) return;
  const wait = -s.y / 24 + missileFlightTime(Math.hypot(me.x - s.x, me.z - s.z)) - me.y / SINK, a = g.random() * Math.PI * 2, off = Math.sqrt(g.random()) * R.scatter;
  const x = me.x + Math.sin(me.hdg) * me.v * wait + Math.sin(a) * off, z = me.z - Math.cos(me.hdg) * me.v * wait + Math.cos(a) * off;
  if (Math.hypot(x - s.x, z - s.z) < MISSILE.minRange || hitsLand(g.terrain, planFlight(s.x, s.z, x, z, -me.y), s.x, s.z, x, z)) { endRaid(s); return; }
  g.fireMissile(s, { x, z, depth: -me.y });
  q.shots++; q.left = Math.max(q.left, MISSILE.cooldown + 2);
  g.nextShot = g.time + PRACTICE.between; // no torpedoes on top of it
}
function endRaid(s) { s.raid = null; } // its captain's usual depth takes over again

// Now and then along its way, and in your path when you are on its tail
function layMine(g, s, me, dt) {
  const C = PRACTICE.captains[s.captain];
  s.mineIn = (s.mineIn ?? between(g, C.mineEvery) * 0.6) - dt; s.tailIn = Math.max(0, (s.tailIn ?? 0) - dt);
  const tailed = me && s.tailIn <= 0 && Math.hypot(me.x - s.x, me.z - s.z) < 900 && Math.abs(wrapAngle(bearingTo(s.x, s.z, me.x, me.z) - s.hdg)) > 2;
  if ((s.mineIn > 0 && !tailed) || s.mines <= 0 || s.mineCd > 0) return;
  g.dropMine(s);
  s.mineIn = between(g, C.mineEvery); s.tailIn = C.tailEvery;
}
