// Boats under the ice: where it stops them, where and how they come up through it, and what it does to sound. Only the host works this out. The cover itself is in
// icecover.js. An opening is { i, x, z, h, l, w, t, s, p, k }: place, heading, length, width, metres of ice that broke, seed for its cracks, how far it is
// (0 to CRACKED it groans and bulges, then the sail comes through, 1: the whole hull is up) and its kind. `know` holds who has been near enough to know of it
import { ICE, SUB, WORLD, clamp } from './constants.js';
import { boatOf } from '../boats/index.js';
import { CRACKED, within, opened } from './icecover.js';

const r1 = (v) => Math.round(v * 10) / 10, soft = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const HULL = 0, BLAST = 1, LEAD = 2, TRACK = 3; // kinds: a boat came up, something went off, it opened by itself, a boat went on through it

// Ships keep to open water, so for them ice is land
export const shoal = (t, x, z) => (t.ice && (t.ice.packAt(x, z) > 0.1 || t.ice.draftAt(x, z) > 1) ? -1 : t.heightAt(x, z));
// The ice over a boat's deck, in metres. Whatever leaves the deck needs none there
export const roofOf = (g, s) => { const I = g.terrain.ice; if (!I) return 0; let d = 0; for (const f of [-30, 0, 15, 30]) d = Math.max(d, I.draftAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f)); return d < ICE.slush ? 0 : d; };

export const clearIce = (g) => { if (g.terrain.ice) g.terrain.ice.set([]); };
export function openIce(g, x, z, h, l, w, k, more = {}) {
  const I = g.terrain.ice, q = { i: g.nextId++, x, z, h, l, w, t: Math.max(0.2, I.draftAt(x, z)), s: 1 + Math.floor(g.random() * 9999), p: 1, k, know: new Set(), ...more }; let all = [...I.holes, q];
  if (all.length > ICE.most) { const old = all.find((o) => ![...g.subs.values()].some((s) => s.alive && within(o, s.x, s.z, 70))); all = all.filter((o) => o !== old); } // the oldest freezes over again
  I.set(all); return q;
}
// Something went off at the ice, and leaves a round hole
export function blowHole(g, x, z, r) {
  const I = g.terrain.ice; if (!I || I.packAt(x, z) < 0.05) return null; const d = I.draftAt(x, z); if (d < ICE.slush || (d > ICE.blast && r < 60)) return null;
  const q = openIce(g, x, z, 0, 2 * r, 2 * r, BLAST); g.emit({ e: 'ice', k: 'blast', i: q.i, x: r1(x), z: r1(z), t: r1(q.t) }, near(g, x, z, ICE.heard)); tell(g, q, ICE.heard); return q;
}
const near = (g, x, z, range) => [...g.subs.values()].filter((o) => !o.alive || Math.hypot(o.x - x, o.z - z) < range).map((o) => o.id);
function tell(g, q, range) { for (const o of g.subs.values()) if (Math.hypot(o.x - q.x, o.z - q.z) < range) q.know.add(o.id); }

// Every point of the boat that can touch ice from below: metres ahead of its middle, and how high it is there
const PARTS = [[-52, 2.6], [-38, 4.6], [-20, 5.6], [0, 5.6], [10, 13], [20, 13], [32, 5.6], [45, 4.8], [54, 1.6]];
function meets(I, x, y, z, hdg, pitch) { // where the ice is lowest for it
  const sin = Math.sin(hdg), cos = Math.cos(hdg), rise = Math.sin(pitch); let into = -Infinity, thick = 0, lid = Infinity;
  for (const [f, up] of PARTS) { const d = I.draftAt(x + sin * f, z - cos * f); if (d < ICE.slush) continue; const top = rise * f + up, e = y + top + d; if (-d - top < lid) lid = -d - top; if (e > 0 && d > thick) thick = d; if (e > into) into = e; }
  return { into, thick, lid };
}
// How thick the ice is that will have to give way for the whole boat
function over(I, x, z, hdg) { let t = 0; for (const [f] of PARTS) t = Math.max(t, I.draftAt(x + Math.sin(hdg) * f, z - Math.cos(hdg) * f)); return t; }

// How much ice this boat can break now. Water inside makes it heavy, and then it lifts less
export const breaks = (s) => { const k = 1 - ICE.heavy * s.flood; return { easy: ICE.easy * k, slow: ICE.slow * k, blow: ICE.blow * k }; };

// The next step of a boat, where there is ice: it goes on, is held, or breaks through. Gives back where it gets to
export function underIce(g, s, x, y, z, hdg, dt) {
  const I = g.terrain.ice, was = s.ice; if (s.iceCd > 0) s.iceCd -= dt;
  const q = was ? I.holes.find((o) => o.i === was) : null; if (q && q.p < 1 && within(q, x, z, 30)) lift(g, s, q, y); else s.ice = 0;
  if (y < -I.deepest - 16 || !s.alive) { s.press = 0; return { x, y, z }; }
  let m = meets(I, x, y, z, hdg, s.pitch); if (m.into <= 0) { s.press = Math.max(0, (s.press ?? 0) - dt / 6); return { x, y, z }; }
  const up = s.blowT > 0 || s.orderY > s.y + 0.4, can = breaks(s), thick = Math.max(m.thick, up ? over(I, x, z, hdg) : 0), v = Math.abs(s.v), fast = s.vy, blow = s.blowT > 0 && fast > ICE.hard;
  if (thick <= can.easy && (up || s.y > -12)) { through(g, s, x, z, hdg, thick); if (v > ICE.still) s.v *= 1 - 0.5 * dt; return { x, y, z }; }
  if (blow && thick <= can.blow) { // straight through, and it costs
    const k = clamp((thick - can.easy) / (can.blow - can.easy), 0, 1), harm = ICE.harm[0] + (ICE.harm[1] - ICE.harm[0]) * k; through(g, s, x, z, hdg, thick, true); s.vy *= 0.55 - 0.2 * k;
    g.hurt(s, harm, null, 'ice'); if (k > 0.6) s.flood = Math.min(3, s.flood + 1); g.emit({ e: 'bump', d: r1(harm) }, [s.id]); return { x, y, z };
  }
  // It can be pressed down a slope of ice no faster than this. Anything steeper is a wall, unless it lay against that ice already, as when its bow comes up
  const down = (0.6 + 0.35 * v) * dt, lies = m.lid >= s.y - down || m.lid >= meets(I, s.x, s.y, s.z, s.hdg, s.pitch).lid - down, held = { x, y: Math.min(y, Math.max(m.lid, s.y - down)), z }; if (lies) s.pitch *= 1 - Math.min(1, 1.5 * dt);
  if (up && thick <= can.slow && !blow && lies) {
    s.vy = Math.min(s.vy, 0.2);
    if (v > ICE.still) { note(g, s, 'fast', thick); return held; }
    if (!s.ice) { const old = I.holes.find((o) => o.p < CRACKED && within(o, x, z, -4)), c = old ?? openIce(g, x, z, hdg, ICE.long, ICE.wide, HULL, { p: 0.01, t: thick }); s.ice = c.i; tell(g, c, ICE.groan); g.emit({ e: 'ice', k: 'groan', i: c.i, x: r1(x), z: r1(z), t: r1(thick) }, near(g, x, z, ICE.groan)); }
    s.press = (s.press ?? 0) + (dt / ICE.time) * (1.6 - 0.9 * ((thick - can.easy) / (can.slow - can.easy))); s.transient = Math.max(s.transient, 0.35);
    const c = I.holes.find((o) => o.i === s.ice); if (c) c.p = Math.max(c.p, Math.min(CRACKED - 0.005, CRACKED * s.press)); if (s.press >= 1) through(g, s, x, z, hdg, thick);
    return held;
  }
  // Too thick, or running into it: as with the sea floor, only from below
  if (up) note(g, s, thick > can.blow ? 'thick' : 'blow', thick);
  const hit = (d) => { if (s.bumpCd > 0 || d <= 0.5) return; s.bumpCd = 2.5; g.hurt(s, d, null, 'ice'); g.emit({ e: 'bump', d: r1(d) }, [s.id]); g.emit({ e: 'ice', k: 'knock', x: r1(x), z: r1(z), t: r1(thick) }, near(g, x, z, 1200)); };
  if (lies) { // it slides along under it
    hit(Math.max(0, fast - 3) * 1.2 + Math.max(0, v - 12) * 0.15); s.blowT = 0; s.vy = Math.min(0, s.vy); s.v *= 1 - 0.25 * dt; s.orderY = Math.min(s.orderY, s.y + 2); return held;
  }
  hit(Math.max(0, v - 4) * 0.7 + Math.max(0, fast - 3)); s.v *= -0.2; s.vy = Math.min(0, s.vy); s.blowT = 0;
  m = meets(I, s.x, y, s.z, s.hdg, s.pitch); return { x: s.x, y: m.into > 0 ? Math.max(Math.min(s.y, m.lid), s.y - 1.2 * dt) : y, z: s.z, stop: true };
}
// The ice gives way. Going on along the surface it opens the next piece ahead of itself
function through(g, s, x, z, hdg, t, hard = false) {
  const I = g.terrain.ice, on = I.holeAt(x, z) && Math.abs(s.v) > 0.5, a = on ? 52 * Math.sign(s.v) : 0, X = x + Math.sin(hdg) * a, Z = z - Math.cos(hdg) * a, old = I.holes.find((o) => o.i === s.ice); let q = old;
  if (old && !opened(old)) { Object.assign(old, { p: CRACKED, t }); } else q = openIce(g, X, Z, hdg, ICE.long, ICE.wide, on ? TRACK : HULL, { p: on ? 1 : CRACKED, t });
  if (!on) s.ice = q.i; s.press = 0; s.transient = Math.max(s.transient, on ? 0.45 : hard ? 1 : 0.7); tell(g, q, ICE.heard);
  g.emit({ e: 'ice', k: on ? 'track' : hard ? 'burst' : 'break', i: q.i, x: r1(X), z: r1(Z), t: r1(t) }, near(g, x, z, ICE.heard));
}
// How far the boat has come up through its opening, and how slowly it gets there
function lift(g, s, q, y) { const k = clamp((y + 13) / (13 - SUB.surfaceDepth - 0.6), 0, 1); if (opened(q)) q.p = Math.max(q.p, Math.round((CRACKED + (1 - CRACKED) * k) * 100) / 100); s.transient = Math.max(s.transient, 0.3); }
export const rate = (g, s) => { const q = s.ice && g.terrain.ice?.holes.find((o) => o.i === s.ice); return !q || q.p >= 1 || s.y < -19 ? Infinity : s.blowT > 0 ? 7 : q.t <= ICE.easy ? 2.4 : 1.5; }; // no faster than this through the ice
function note(g, s, why, t) { if (s.iceCd > 0) return; s.iceCd = 6; g.emit({ e: 'iceNo', why, t: r1(t) }, [s.id]); }

// How well a slow boat close under the ice is hidden from active sonar, 0 to 1: its echo drowns in that of the ice
export function iceCover(g, s) {
  const I = g.terrain.ice; if (!I || Math.abs(s.v) > SUB.vmax * ICE.cover.speed || s.y > -14) return 0; let low = 0, n = 0;
  for (const f of boatOf(s).probes.floor) { const d = I.draftAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f); if (d > ICE.slush) n++; low = Math.max(low, d); }
  return n < 3 ? 0 : clamp((ICE.cover.near + ICE.cover.fade - (-low - s.y)) / ICE.cover.fade, 0, 1);
}
// What ice does to hearing: quiet under the closed ice, where no wave breaks, and a din at its edge, where the floes grind
export function iceHearing(g, v, s) {
  const I = g.terrain.ice; if (!I) return 1; const a = I.packAt(v.x, v.z), b = I.packAt(s.x, s.z), din = soft(a / 0.15) * (1 - soft((a - 0.7) / 0.3));
  return (1 - ICE.sound.din * din) * (1 + ICE.sound.still * soft((Math.min(a, b) - 0.7) / 0.3));
}
// Under which depth a boat that the computer commands has to stay for the next 200 metres
export function lidFor(g, s) {
  const I = g.terrain.ice; if (!I) return 0; let low = 0; for (let f = -60; f <= 200; f += 20) for (const o of [-9, 9]) low = Math.max(low, I.draftAt(s.x + Math.sin(s.hdg) * f + Math.cos(s.hdg) * o, s.z - Math.cos(s.hdg) * f + Math.sin(s.hdg) * o)); return low < ICE.slush ? 0 : -low - 22;
}
// Does a keel or an iceberg hang in the way of a boat at this depth?
export const hangs = (g, x, z, y) => !!g.terrain.ice && g.terrain.ice.draftAt(x, z) > -y - 20;

// Once a step: who has come near enough to know of an opening, and the cracks that open toward the middle of the map at half time, the same for everybody
export function workIce(g, dt) {
  const I = g.terrain.ice; if (!I) return; g.iceIn = (g.iceIn ?? 0) - dt;
  if (g.iceIn <= 0) { g.iceIn = 1; for (const q of I.holes) tell(g, q, ICE.seen); }
  if (g.cracked || g.time < g.limit * ICE.crack.at) return; g.cracked = true; let n = 0;
  for (let i = 0; i < 300 && n < ICE.crack.count; i++) {
    const a = g.random() * Math.PI * 2, r = (0.15 + 0.75 * g.random()) * WORLD.battleRadius, x = Math.sin(a) * r, z = -Math.cos(a) * r, h = Math.atan2(-x, z) + (g.random() - 0.5) * 0.7, L = ICE.crack.long * (0.7 + 0.6 * g.random());
    if (I.packAt(x, z) < 0.9 || I.holes.some((o) => o.k === LEAD && Math.hypot(o.x - x, o.z - z) < WORLD.battleRadius * 0.22)) continue; let thick = 0; for (let f = -L / 2; f <= L / 2; f += 20) thick = Math.max(thick, I.draftAt(x + Math.sin(h) * f, z - Math.cos(h) * f)); if (thick > ICE.crack.thick && i < 200) continue;
    const q = openIce(g, x, z, h, L, ICE.crack.wide, LEAD); for (const s of g.subs.values()) q.know.add(s.id); n++;
  }
  if (n) g.emit({ e: 'iceLeads', n });
}
// The openings this player knows of. Those who see everything see them all
export const iceSeen = (g, id, all) => (g.terrain.ice ? { ic: g.terrain.ice.holes.filter((q) => all || q.know.has(id)).map((q) => ({ i: q.i, x: r1(q.x), z: r1(q.z), h: Math.round(q.h * 1000) / 1000, l: Math.round(q.l), w: Math.round(q.w), t: r1(q.t), s: q.s, p: q.p, k: q.k })) } : {});
