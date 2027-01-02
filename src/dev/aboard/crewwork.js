// What the crew does at stations where no player sits. It carries out what it has been told and keeps the boat safe; it never starts a fight by itself. It sees only what the captain is sent (the
// snapshot) and orders only what a captain could, through the same rules, so it can be tried without a browser (test/aboard-crew.test.js).
//   conn    what command has ordered: thr 0 to 5, depth in metres, course in radians, steering (the plotted course), fire 'hold' | 'target' | 'free', guard (decoys and evasion, on unless switched off)
//   step(snapshot, { conn, route, target, off, terrain, does: { helm, weapons }, guard: { helm, weapons } }, dt) -> { stick: { thr?, rud, dive } | null, acts: [[a, data]], said: [text, how] }
import { SUB, LOADS, NUKETORP, TORPEDO, torpedoOf, wrapAngle, bearingTo } from '../../sim/constants.js';
import { factsFrom, noDecoy, noTorpedo } from '../../sim/orders.js';

export const DEPTHS = [20, 60, 120, 200, 300], UP = 0 /* ordered as a depth: to the surface */, FIRE = { hold: 'HOLD FIRE', target: 'ENGAGE', free: 'WEAPONS FREE' };
const REACH = 1500, NEAR = 260, CLEAR = 30, AHEAD = [0, 60, 130, 210, 300], RUN = 900;
// A good crew, not a perfect one: each torpedo is met a little sooner or later, and now and then a decoy comes too late to be dropped. Otherwise sitting inside with a crew would be safer than
// steering by hand from outside. Measured with one torpedo in the back at 450 to 1100 m (test/aboard-crew.test.js)
const NERVE = { decoys: 0.62, drop: [110, 400], hard: [1.6, 6] };
export const freshConn = () => ({ thr: null, depth: null, course: null, steering: false, fire: 'hold', guard: true });

// Brings the boat round to a course and from one point of a route to the next. Says which way the rudder goes, -1, 0 or 1
export function createHelmsman() {
  let turning = 0, was = null;
  const to = (me, want, dt) => { if (was !== null && dt > 0) turning += (wrapAngle(me.h - was) / dt - turning) * Math.min(1, dt * 4); was = me.h; const off = wrapAngle(want - me.h - turning * 1.6); return { rud: Math.abs(off) < 0.035 ? 0 : Math.sign(off), off, done: false }; }; // looks ahead of the swing, so that the bow does not run past the course
  return {
    to,
    // me: x, z, h, v. route: points still to come; those reached are taken off
    steer(me, route, dt) { while (route.length && Math.hypot(route[0].x - me.x, route[0].z - me.z) < 45 + 6 * Math.abs(me.v)) route.shift(); if (!route.length) { was = null; return { rud: 0, done: true }; } return to(me, bearingTo(me.x, me.z, route[0].x, route[0].z), dt); },
  };
}

// Where to aim so that an ordinary torpedo and the target meet
export function meeting(me, c, speed) { let x = c.x, z = c.z, t = 0; for (let i = 0; i < 4; i++) { t = Math.hypot(x - me.x, z - me.z) / (speed - 3); x = c.x + Math.sin(c.h ?? 0) * (c.v ?? 0) * t; z = c.z - Math.cos(c.h ?? 0) * (c.v ?? 0) * t; } return { hdg: bearingTo(me.x, me.z, x, z), t }; }

export function createCrew({ random = Math.random } = {}) {
  const man = createHelmsman(), met = new Map(), between = ([a, b]) => a + random() * (b - a), meet = (i) => { if (!met.has(i)) met.set(i, { drop: random() < NERVE.decoys ? between(NERVE.drop) : 0, hard: between(NERVE.hard) }); return met.get(i); }; let fired = -99, loads = -99, dodge = null, shallow = false, now = 0;
  // The torpedo that will reach us first, and how long that takes
  function danger(s) {
    let first = null; for (const t of s.tp ?? []) if (!t.o && t.hm) { const d = Math.hypot(t.x - s.me.x, t.y - s.me.y, t.z - s.me.z), left = d / Math.max(15, (t.nk ? NUKETORP.speed : TORPEDO.speed) - s.me.v * Math.cos(t.h - s.me.h)); if (!first || left < first.left) first = { t, d, left }; }
    return first;
  }
  function helm(s, { conn, route, terrain, guard, rigging }, dt, threat, out) {
    const me = s.me, stick = { rud: 0, dive: 0 }; let depth = conn.depth;
    if (conn.thr !== null) stick.thr = conn.thr;
    if (threat && guard.helm && threat.d < RUN) { // runs from it at full speed; at the last moment the rudder goes hard over and the depth changes, which is what shakes a torpedo off
      if (dodge?.i !== threat.t.i) { dodge = { i: threat.t.i, thr: dodge?.thr ?? conn.thr ?? me.thr, side: Math.sin(threat.t.h - me.h) > 0 ? 1 : -1, up: me.y < -110 && me.y > -260 ? now % 2 < 1 : me.y <= -260 }; out.said.push(['Evading torpedo', 'bad']); }
      stick.thr = 4; stick.rud = threat.left < meet(threat.t.i).hard ? dodge.side : man.to(me, threat.t.h + dodge.side * 0.6, dt).rud; depth = Math.max(20, -me.y + (dodge.up ? -45 : 45)); if (threat.left > meet(threat.t.i).hard) depth = null;
    } else {
      if (dodge) { conn.thr = dodge.thr; dodge = null; out.said.push(['Steadying up', '']); }
      if (conn.steering) { const o = man.steer(me, route, dt); stick.rud = o.rud; if (o.done) { conn.steering = false; out.said.push(['End of the course', 'good']); } } else if (conn.course !== null) stick.rud = man.to(me, conn.course, dt).rud;
    }
    // Never into the ground, whatever was ordered
    let floor = -1e9; const way = Math.sign(me.v || 1); if (terrain) for (const f of AHEAD) floor = Math.max(floor, terrain.heightAt(me.x + Math.sin(me.h) * f * way, me.z - Math.cos(me.h) * f * way));
    const least = Math.max(20, -(floor + CLEAR)), oy = -(me.oy ?? me.y); if (!me.dvt && (depth ?? oy) > least + 1) { if (!shallow) out.said.push(['Shallow water, coming up', 'bad']); shallow = true; depth = least; } else if (shallow && (depth ?? oy) < least - 15) shallow = false;
    const most = (me.cr ?? 330) - 25; if ((depth ?? oy) > most) depth = most;
    if (depth === UP) depth = SUB.surfaceDepth; else if (depth !== null && depth <= DEPTHS[0]) depth = DEPTHS[0] - 1.3; // periscope depth has to be reached, not nearly: the masts see and send from 20 m and above
    if (rigging && !(threat && guard.helm) && oy < 6.5 && depth > oy) depth = null; // an ordered dive waits on the surface until the hatches to the deck are shut
    if (me.dvt) depth = null; // an emergency dive runs by itself and keeps clear of the ground by itself. Steering up would end it
    if (depth !== null && Math.abs(depth - oy) > 1.2) stick.dive = depth > oy ? -1 : 1;
    return stick;
  }
  function weapons(s, { conn, target, off, guard }, threat, out) {
    const me = s.me, f = factsFrom(me, off);
    if (threat && guard.weapons && threat.d < meet(threat.t.i).drop && !noDecoy(f)) { meet(threat.t.i).drop = 0; out.acts.push(['decoy', {}]); out.said.push(['Decoy away', 'good']); }
    if (conn.fire === 'hold') return; const foes = (s.c ?? []).filter((c) => c.l === 2 && c.alive !== false && !c.fr), far = (c) => Math.hypot(c.x - me.x, c.z - me.z);
    if (conn.fire === 'target') { const c = s.c?.find((q) => q.k === target); if (!target || c?.alive === false) { conn.fire = 'hold'; out.said.push([c ? 'Target destroyed. Holding fire' : 'No target. Holding fire', c ? 'good' : '']); return; } }
    const c = conn.fire === 'target' ? foes.find((q) => q.k === target) : foes.sort((a, b) => far(a) - far(b))[0]; if (!c) return;
    const d = far(c), inWater = (s.tp ?? []).filter((t) => t.o).length; if (d > REACH || d < NEAR || inWater >= 2 || now - fired < (inWater ? 9 : 3)) return;
    if (LOADS[me.ld ?? 0] !== 'torpedo') { if (now - loads > 2 && !me.qo) { loads = now; out.acts.push(['load', {}]); } return; }
    if (noTorpedo(f)) return; const q = meeting(me, c, torpedoOf(me.ld ?? 0).speed); fired = now; out.acts.push(['torpedo', { hdg: q.hdg, depth: -c.y, lock: c.k }]); out.said.push([`Torpedo away at ${c.k === target ? 'the target' : 'a contact'}`, 'good']);
  }
  return {
    step(s, o, dt) {
      const out = { stick: null, acts: [], said: [] }; now += dt; if (!s?.me?.alive || s.now < 0) return out; const threat = danger(s);
      if (o.does.helm) out.stick = helm(s, o, dt, threat, out); else { dodge = null; shallow = false; }
      if (o.does.weapons) weapons(s, o, threat, out);
      return out;
    },
    get evading() { return !!dodge; },
    reset() { met.clear(); fired = loads = -99; dodge = null; shallow = false; now = 0; },
  };
}
