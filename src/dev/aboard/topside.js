// Somebody outside on foot: up the ladder of a trunk, on the casing, inside the foot of the sail, on the bridge, and in the sea. Their place is kept in the boat's own metres, so the boat can turn,
// pitch and ride the swell as it likes without anybody sliding through it; only in the water do they belong to the world. No page and no three.js in here (test/topside.test.js).
//   pose   the boat as it is drawn in this picture: { x, y, z, h, p, r }. sea(x, z): how high the sea stands there, world metres
import { bodyOf } from '../boats/fit.js';
import { deckShape } from './deckshape.js';
import { createHatches, LEVELS, SAILDOOR, TRUNKS, WHY } from './hatches.js';
import { toBoat, toWorld } from './sway.js';

const G = 9.81, WALK = 1.3, RUN = 2.4, CLIMB = 0.85, SWIM = 0.95, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), hypot = Math.hypot;
const GRIP = 0.62, HELD = 4.2; // what wet boots hold, and hands on the rail and a clipped safety line, as a share of the weight
export const STEPS = [-25.45, 25.85]; // where steps are let into both sides of the hull, from under the water to the deck (z, as tools/boat/model/hull.py has them)
const DEEP = 1.15, COLD = 75, FAR = 260, REACH = 2.1, SLOW = 4; // afloat from this depth; seconds and metres until somebody in the sea is lost; how near the side one can take hold, at what speed of the boat
const WHEEL = 0.42; // how far the hand wheel hangs under a shut lid, and a little more
const STEP = 0.34, stepAt = (z) => STEP * ease(clamp((-18.9 - z) / 0.15, 0, 1)); // the step at the front of the bridge (bridge() in hull.py), from which one looks over the windscreen
const BEHIND = 0.1; // how far behind the middle one hangs on the ladder
// Inside the foot of the sail: a landing round the trunk and a way along the starboard side to the door, beside the masts. [x0, x1, z0, z1]
const GRATES = [[-0.5, 1.3, -19.7, -18.1], [0.42, 1.24, -18.1, -12.85]], BRIDGE = [-0.52, 0.52, -19.42, -18.08], DOORWAY = [1.3, 1.72, SAILDOOR.at[2] - SAILDOOR.wide / 2, SAILDOOR.at[2] + SAILDOOR.wide / 2];
// How somebody climbs, as one small number for the line between the players (share.js), sent only while they do; the way and the height go along with their position. climberOf(person): { way, y, dir, phase, t } as in createTopside, or null
const PHASES = ['on', 'climb', 'off'];
export const packClimber = (c) => (PHASES.indexOf(c.phase) * 3 + Math.sign(c.dir) + 1) * 11 + Math.round(clamp(c.t, 0, 1) * 10);
export const climberOf = (p) => { if (!p?.hold || !p.at || !Number.isInteger(p.c) || p.c < 0 || p.c > 98) return null; const k = Math.floor(p.c / 11); return { way: p.hold, y: p.at[1], dir: (k % 3) - 1, phase: PHASES[Math.floor(k / 3)], t: (p.c % 11) / 10 }; };
export const WASH = { from: 6, full: 20, bow: 1.15, aft: 0.3 }; // metres a second from which the bow throws water over the deck, and how deep it runs over the bow and abaft the sail

export function createTopside(boat, { height = 1.79, hatches = createHatches() } = {}) {
  const shape = deckShape(boat), body = bodyOf(height), v = [0, 0], held = { on: false, much: 0 }; let pose = null, sea = () => -99, flow = 0;
  const me = {
    hatches, shape, where: null, at: [0, 0, 0], yaw: 0, pitch: 0, speed: 0, wet: 0, slip: 0, trunk: null, going: null, turned: 0, world: null, cold: 0, said: null, blocks: [], /** the way they hold: from the press for its ladder until they stand again */ way: null, get height() { return height; },
    /** On deck, in the sail, on the bridge, on a ladder above the upper hatch or in the sea: the boat waits for them before it dives */
    get outside() { return !!me.where && me.where !== 'below' && me.where !== 'lost' && (me.where !== 'ladder' || me.at[1] > TRUNKS[me.trunk].top - 0.4); }, get holding() { return held.on; },
    /** How high the eyes are over the feet. On a ladder in a trunk one is bent a little, with the head under the lid */
    get eye() { if (me.where === 'swim') return 0.28; const full = height * 0.936; if (me.going?.hull) return 0.28 + (full - 0.28) * ease(me.going.t); if (me.where !== 'ladder') return full * (1 - 0.3 * held.much); const [room, open] = roomAbove(), low = Math.max(0.95, Math.min(full, room - WHEEL)); return low + (full - low) * ease(clamp((open - 0.5) / 0.4, 0, 1)); },
    // From the room below onto the ladder
    enter(k, from, yaw = 0) { const t = TRUNKS[k]; if (!t || me.where) return false; me.where = 'ladder'; me.trunk = me.way = k; me.goes = 1; me.cold = 0; me.at = [...from]; me.yaw = yaw; move([t.at[0], t.foot + 0.15, t.at[1] + BEHIND], 0.5); return true; },
    /** Everything within reach out here, in the form targets.js wants. act(id, open) asks the boat to move a hatch */
    targets(act) {
      const out = [], put = (o) => out.push({ r: 0.3, reach: 2.1, ...o }), hatch = (id, at, r, reach = 2.1) => { const h = hatches.get(id), open = !h.want, no = hatches.refuses(id, open, me.busy); put({ id, kind: 'hatch', at, r, reach, name: `${open ? 'open' : 'shut'} the ${h.name}`, off: no ? WHY[no === 'sea' && me.washed(h) ? 'wash' : no] : undefined, use: () => act(h.trunk && me.where !== 'ladder' ? `way.${h.trunk}` : id, open) }); }; // from outside both hatches of a way with one press
      if (me.going) return out;
      if (me.where === 'ladder') { const t = TRUNKS[me.trunk], [x, z] = t.at; for (const p of ['low', 'top']) { const id = `hatch.${me.trunk}.${p}`; if (!hatches.get(id).want) hatch(id, [x, t[p], z], 0.4); } /* nobody shuts a hatch of the way they are on */ if (me.trunk === 'sail' && Math.abs(me.at[1] - LEVELS.grate) < 0.9) put({ id: 'step.grate', kind: 'step', at: [x + 0.9, LEVELS.grate + 0.9, z], r: 0.5, name: 'step onto the grating', use: () => land('grate', [x + 0.85, LEVELS.grate, z]) }); }
      const ladder = (k, name) => { const t = TRUNKS[k], id = `hatch.${k}.top`, [x, z] = t.at, open = hatches.passable(id); put({ id: `ladder.${k}`, kind: 'ladder', at: [x, me.at[1] + (me.where === 'bridge' ? 0.1 : 0.25), z - t.r + 0.1], r: 0.3, name, off: open || me.where === 'bridge' ? undefined : 'The hatch is shut', rank: open ? 1 : 0, use: () => down(k) }); };
      if (me.where === 'deck') {
        for (const k of ['fore', 'aft']) { const t = TRUNKS[k], open = hatches.passable(`hatch.${k}.top`); if (hypot(me.at[0] - t.at[0], me.at[2] - t.at[1]) > 3) continue; hatch(`hatch.${k}.top`, open ? [t.at[0], LEVELS.deck + 0.75, t.at[1] + t.r + 0.2] : [t.at[0], LEVELS.deck + 0.1, t.at[1]], 0.45, 2.4); if (open) ladder(k, 'climb down into the boat'); }
        const d = SAILDOOR.at; if (hypot(me.at[0] - d[0] - 0.5, me.at[2] - d[2]) < 2) { hatch(SAILDOOR.id, [d[0] + 0.4, d[1] + 1.0, d[2] + 0.2], 0.35, 2.4); if (hatches.passable(SAILDOOR.id)) put({ id: 'step.sail', kind: 'step', at: [d[0] + 0.35, d[1] + 0.15, d[2]], r: 0.35, reach: 2.4, rank: 1, name: 'climb into the sail', use: () => land('grate', [0.94, LEVELS.grate, d[2]], 1.3) }); }
      }
      if (me.where === 'grate') { const d = SAILDOOR.at; hatch('hatch.sail.top', [0, LEVELS.grate + 0.12, TRUNKS.sail.at[1]], 0.4); if (hatches.passable('hatch.sail.top')) ladder('sail', 'climb down into the control room'); put({ id: 'ladder.bridge', kind: 'ladder', at: [0, LEVELS.grate + 1.6, TRUNKS.sail.at[1] - 0.35], r: 0.35, name: 'climb up to the bridge', use: () => { me.where = 'ladder'; me.trunk = me.way = 'sail'; me.goes = 1; move([0, LEVELS.grate + 0.3, TRUNKS.sail.at[1] + BEHIND], 0.7); } }); hatch(SAILDOOR.id, [d[0], d[1] + 1.0, d[2] + 0.2], 0.35); if (hatches.passable(SAILDOOR.id)) put({ id: 'step.deck', kind: 'step', at: [d[0] + 0.1, d[1] + 0.2, d[2]], r: 0.4, rank: 1, name: 'step out onto the deck', use: () => { const x = shape.sailHalf(d[2]) + body.r + 0.06; land('deck', [x, shape.heightAt(x, d[2]), d[2]], 1.3); } }); }
      if (me.where === 'bridge') put({ id: 'ladder.bridge', kind: 'ladder', at: [0, LEVELS.bridge, TRUNKS.sail.at[1]], r: 0.45, reach: 2.2, name: 'climb down from the bridge', use: () => down('sail') });
      if (me.where === 'swim') {
        const p = side(); if (p) {
          const z = STEPS.reduce((m, q) => (Math.abs(q - p[2]) < Math.abs(m - p[2]) ? q : m)), far = Math.abs(z - p[2]), x = Math.sign(p[0]) * (shape.section(z)[1] - 0.15), off = flow > SLOW ? 'The boat is too fast' : far > 1.2 ? `The steps are ${Math.round(far)} m towards the ${z < p[2] ? 'bow' : 'stern'}` : shape.stops(x, z, body.r, me.blocks) ? 'Something is in the way' : undefined;
          put({ id: 'side', kind: 'side', at: [p[0], p[1] + 0.6, far > 1.2 ? p[2] : z], r: 1.2, reach: 4, name: 'climb back aboard', off, use: () => { if (off) return; me.at = [p[0], p[1], z]; me.world = null; me.turned = -pose.h; me.where = 'deck'; move([x, shape.heightAt(x, z), z], 5); me.going.hull = true; } });
        }
      }
      return out;
    },
    busy: (id) => { const h = hatches.get(id); if (!h || !me.where) return false; if (h.light) return me.where === 'grate' && me.at[0] > 1.0 && Math.abs(me.at[2] - h.at[1]) < 0.5; return me.where === 'ladder' && me.trunk === h.trunk && me.at[1] < h.y + 0.05 && me.at[1] + height * (h.part === 'top' ? 0.75 : 0.9) > h.y; },
    /** For whoever draws the body (crew/): on a ladder, where and which way. phase: 'on' the first step from the deck to the rungs, 'climb', 'off' back onto a deck; t: how far into 'on' or 'off', 0 to 1; dir: 1 up, -1 down, 0 at rest */
    /** Only the boat's own way puts water over this hatch: it would be dry if she lay still */
    washed: (h) => { if (!pose) return false; const [X, Y, Z] = toWorld(pose, [h.at[0], h.y, h.at[1]]); return sea(X, Z) <= Y && over(h.y, h.at[0], h.at[1]) > 0; },
    get past() { if (me.where === 'below') return true; return !!me.way && me.where === 'ladder' && me.goes < 0 && me.at[1] + height < TRUNKS[me.way].top; },
    get climber() { if (!me.way) return null; const g = me.going; return { way: me.way, y: me.at[1], dir: g ? Math.sign(g.to[1] - g.from[1]) : me.speed > 0.05 ? me.goes : 0, phase: g ? (me.where === 'ladder' ? 'on' : 'off') : 'climb', t: g ? g.t : 0 }; }, goes: 0, /** the boat is about to dive: down the ladder as fast as one can */ hurry: false,
    hold(on) { held.on = !!on; },
    // want: { ahead, side: -1 to 1, run }. push: metres a second squared that throw people about, in the boat (sway.js). boatSpeed: through the water. blocks: lids of weapons that stand open now
    step(dt, want = {}, now = {}) {
      pose = now.pose ?? pose; sea = now.sea ?? sea; flow = Math.abs(now.speed ?? 0); if (!me.where || !(dt > 0)) return me; /* the hatches ask how high the sea stands also while nobody is out */ me.blocks = [...lids(), ...(now.blocks ?? [])]; me.said = null; held.much += ((held.on ? 1 : 0) - held.much) * Math.min(1, dt * 7); if (!pose) return me;
      if (me.going) { const s = me.going; s.t = Math.min(1, s.t + dt / s.long); const k = ease(s.t), up = s.to[1] > s.from[1] ? Math.min(1, k * 1.35) : Math.max(0, (k - 0.26) / 0.74); if (s.hull) me.at = upSide(s, k); else me.at = [s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * up, s.from[2] + (s.to[2] - s.from[2]) * k]; me.speed = 0.4; if (s.t >= 1) { me.going = null; if (me.where !== 'ladder') me.way = null; } under(); return me; }
      if (me.where === 'ladder') climb(dt, want); else if (me.where === 'swim') swim(dt, want); else foot(dt, want, now.push ?? [0, 0, 0]); under(); return me;
    },
    /** Where they are in the world now: for the picture, the sound and the others */
    inWorld: () => (me.world ? [...me.world] : pose ? toWorld(pose, me.at) : null),
    /** Back inside: where the ladder ends below, and the way they look. Then this body is done */
    leave() { const t = TRUNKS[me.trunk]; me.where = null; me.going = null; me.way = null; v[0] = v[1] = 0; held.on = false; return t ? { at: [t.at[0], t.foot, t.at[1] + 0.1], yaw: me.yaw } : null; },
    over, state: () => (me.where ? { at: me.where === 'swim' ? me.world : me.at, yaw: me.yaw, does: me.where === 'swim' ? 3 : me.where === 'ladder' || me.going ? 1 : held.on ? 2 : 0 } : null),
  };
  const move = (to, long) => { me.going = { from: [...me.at], to, t: 0, long }; v[0] = v[1] = 0; };
  // Up the steps in the side: first along the outline of the hull, a hand's breadth off it, then in over the edge
  const upSide = (s, k) => { const u = Math.min(1, k / 0.78), y = s.from[1] + (s.to[1] - s.from[1]) * u, side = Math.sign(s.to[0]); let lo = Math.abs(s.to[0]), hi = boat.hull.radius; if (y < s.to[1] - 1e-4) for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (shape.heightAt(m, s.to[2]) > y) lo = m; else hi = m; } const x = lo + 0.3; return [side * (x + (Math.abs(s.to[0]) - x) * Math.max(0, (k - 0.78) / 0.22)), y, s.to[2]]; };
  const land = (where, to, long = 0.8) => { me.where = where; me.trunk = where === 'deck' ? null : 'sail'; move(to, long); };
  const down = (k) => { const t = TRUNKS[k], top = me.where === 'deck' ? t.top - 1.15 : me.where === 'grate' ? LEVELS.grate - 1.05 : LEVELS.bridge - 1.2; me.where = 'ladder'; me.trunk = me.way = k; me.goes = -1; move([t.at[0], top, t.at[1] + BEHIND], me.hurry ? 0.9 : 1.3); };
  // How deep a place of the boat lies under the sea now, metres, with the water the bow throws over the deck. Below 0: dry
  function over(y, x, z) { if (!pose) return -9; const [X, Y, Z] = toWorld(pose, [x, y, z]), d = sea(X, Z) - Y; return y < LEVELS.grate ? Math.max(d, wash(z) + LEVELS.deck - y - 0.02) : d; }
  const wash = (z) => { const k = clamp((flow - WASH.from) / (WASH.full - WASH.from), 0, 1); return k <= 0 ? -0.5 : k * (z < boat.sail.from ? WASH.bow * clamp((boat.sail.from - z) / 26, 0.25, 1) : WASH.aft); };
  // Nothing but the lids that stand open bars the deck: they stand on their hinge, towards the stern
  const lids = () => ['fore', 'aft'].filter((k) => hatches.open(`hatch.${k}.top`) > 0.05).map((k) => { const t = TRUNKS[k], r = t.r + 0.06; return [t.at[0] - r, t.at[0] + r, t.at[1] - r, t.at[1] + r + 0.35]; });
  const roomAbove = () => { const t = TRUNKS[me.trunk], y = me.at[1]; for (const [id, h] of [[`hatch.${me.trunk}.low`, t.low], [`hatch.${me.trunk}.top`, t.top]]) if (h > y + 0.3 && !hatches.passable(id)) return [h - y, hatches.get(id).v]; return [9, 1]; };

  function climb(dt, want) {
    const t = TRUNKS[me.trunk], y = me.at[1], way = Math.sign(want.ahead ?? 0), lids_ = [[`hatch.${me.trunk}.low`, t.low], [`hatch.${me.trunk}.top`, t.top]], bent = Math.min(1.45, height * 0.8); let to = y + way * CLIMB * ((want.run || me.hurry) && way < 0 ? 1.7 : 1) * dt * (me.wet > 0.4 ? 0.5 : 1);
    for (const [id, h] of lids_) { if (hatches.passable(id)) continue; if (way > 0 && y < h && to + bent > h - 0.06) { to = Math.max(y, Math.min(to, h - 0.06 - bent)); me.said = id; } if (way < 0 && y >= h && to < h + 0.06) { to = Math.min(y, h + 0.06); me.said = id; } }
    me.at = [t.at[0], to, t.at[1] + BEHIND]; me.speed = Math.abs(to - y) / dt; if (way) me.goes = way;
    if (way > 0 && to >= t.end - 0.55) { if (t.lands === 'deck') { const z = t.at[1] - t.r - body.r - 0.18; land('deck', [0, shape.heightAt(0, z), z], 1.2); } else { const z = BRIDGE[2] + body.r + 0.08; land('bridge', [0, LEVELS.bridge + stepAt(z), z], 1.1); } }
    if (way < 0 && to <= t.foot) { me.at[1] = t.foot; me.where = 'below'; }
  }
  const stops = (x, z) => { if (me.where === 'deck') return shape.stops(x, z, body.r, me.blocks); const r = body.r * 0.8, inside = ([a, b, c, d]) => x >= a + r && x <= b - r && z >= c + r && z <= d - r; if (me.where === 'bridge') return inside(BRIDGE) ? null : 'rail'; const open = hatches.passable('hatch.sail.top') && hypot(x - TRUNKS.sail.at[0], z - TRUNKS.sail.at[1]) < TRUNKS.sail.r + r; if (open || (hatches.open('hatch.sail.top') > 0.2 && Math.abs(x) < 0.48 + r && Math.abs(z + 18.32) < 0.12 + r)) return 'hatch'; const [g, w] = GRATES; return inside(g) || inside(w) || (x >= w[0] + r && x <= w[1] - r && z > g[3] - 2 * r && z < w[2] + 2 * r) ? null : 'wall'; };
  function foot(dt, want, push) {
    const c = Math.cos(me.yaw), n = Math.sin(me.yaw), a = want.ahead ?? 0, e = want.side ?? 0, l = Math.max(1, hypot(a, e)), x = (e * c + a * n) / l, z = (e * n - a * c) / l, deck = me.where === 'deck', s = deck ? shape.slope(me.at[0], me.at[2]) : [0, 0], cp = Math.cos(pose.p ?? 0);
    // What drags at the feet: the deck's own slope, the boat's lean, what it does to people, and water that runs over it. Each as a share of their weight
    const fall = [s[0] + Math.sin(pose.r ?? 0) * cp + push[0] / G, s[1] + Math.sin(pose.p ?? 0) + push[2] / G], deep = clamp(me.wet, 0, DEEP), run = flow + (deep > 0.25 ? 1.2 : 0), drag = [0, 0.055 * deep * run * run * (deck ? 1 : 0.15) + (deck ? 0.00022 * flow * flow : 0)], all = [fall[0] + drag[0], fall[1] + drag[1]], much = hypot(...all), grip = (held.on ? HELD : GRIP) * (1 - 0.5 * clamp(deep, 0, 1)); // wind of the boat's own way as well
    me.slip = Math.max(0, much - grip); const hill = -(x * all[0] + z * all[1]), top = held.on ? 0 : (want.run ? RUN : WALK) * clamp(1 - hill * 1.3, 0.3, 1.1) * clamp(1 - deep * 0.75, 0.2, 1) * clamp(1.5 - much * 1.2, 0.35, 1), k = 1 - Math.exp(-dt * 9);
    if (me.slip > 0) { for (const i of [0, 1]) v[i] += (all[i] / much) * me.slip * G * 0.8 * dt; } else { v[0] += (x * top - v[0]) * k; v[1] += (z * top - v[1]) * k; }
    const was = [me.at[0], me.at[2]], n_ = Math.max(1, Math.ceil((hypot(...v) * dt) / 0.05));
    for (let i = 0; i < n_; i++) { const [px, , pz] = me.at, qx = px + (v[0] * dt) / n_, qz = pz + (v[1] * dt) / n_, hit = stops(qx, qz); if (!hit) { me.at[0] = qx; me.at[2] = qz; continue; } if (me.slip > 0 && (hit === 'edge' || hit === 'end')) { overboard(); return; } if (!stops(qx, pz)) { me.at[0] = qx; v[1] *= 0.5; if (me.slip > 0) v[0] = Math.sign(px || 1) * Math.min(2.5, me.slip * 2); } else if (!stops(px, qz)) { me.at[2] = qz; v[0] *= 0.5; } else { v[0] = v[1] = 0; break; } } // water that throws somebody against the sail or a lid carries them round it
    me.at[1] = deck ? shape.heightAt(me.at[0], me.at[2]) : LEVELS[me.where] + (me.where === 'bridge' ? stepAt(me.at[2]) : 0); me.speed = hypot(me.at[0] - was[0], me.at[2] - was[1]) / dt; const shoved = deck && stops(...[me.at[0], me.at[2]]); if (shoved === 'hatch' || shoved === 'sail') out(); // a lid opened where they stood
  }
  function out() { for (let r = 0.1; r < 2.6; r += 0.1) for (let i = 0; i < 16; i++) { const q = [me.at[0] + Math.sin(i * 0.3927) * r, me.at[2] + Math.cos(i * 0.3927) * r]; if (!stops(...q)) { me.at = [q[0], shape.heightAt(...q), q[1]]; return; } } }
  // ---- the sea
  const under = () => { if (me.where === 'swim' || !me.where) return; if (me.where === 'ladder' && !me.past && me.busy(`hatch.${me.trunk}.top`) && hatches.get(`hatch.${me.trunk}.top`).head > 0.6) { overboard(); return; } /* in the opening when the sea comes over it: washed out. Further down the lid slams above them */ if (me.where === 'ladder' && !me.going && (hatches.water[me.trunk] ?? 0) > 1.2 && hatches.passable(`hatch.${me.trunk}.top`)) { overboard(); return; } me.wet = Math.max(0, over(me.where === 'deck' ? shape.bare(me.at[0], me.at[2]) : me.at[1], me.at[0], me.at[2])); /* at the foot of the sail the water heaps up as high as the steel does */ if (me.where === 'below' || (me.where === 'ladder' && me.at[1] + 0.5 < TRUNKS[me.trunk].top)) { me.wet = 0; return; } // inside the trunk the water is that of the damage rules
    if (!me.going && me.wet > DEEP * (held.on ? 1.3 : 1) && !(me.where === 'grate' && me.wet < 2)) overboard(); };
  function overboard() { const p = toWorld(pose, [me.at[0], me.at[1], me.at[2]]), s = me.where === 'deck' ? Math.sign(me.at[0] || 1) : 1, o = toWorld(pose, [me.at[0] + s * 2, me.at[1], me.at[2]]); me.where = 'swim'; me.going = null; me.trunk = me.way = null; me.world = [p[0], Math.max(p[1], sea(p[0], p[2])), p[2]]; me.drift = [(o[0] - p[0]) * 0.9, (o[2] - p[2]) * 0.9]; me.cold = 0; me.fell = 0; held.on = false; me.yaw += pose.h; } // in the water one looks by the world's compass
  // The nearest place at the side of the boat where one can take hold, in the boat's metres, or null
  function side() { const q = toBoat(pose, me.world), z = clamp(q[2], -44, 38), rest = Math.sqrt(Math.max(0, boat.hull.radius ** 2 - clamp(q[1], -6, 6) ** 2)), s = Math.sign(q[0] || 1); return Math.abs(Math.abs(q[0]) - rest) < REACH && Math.abs(q[2] - z) < 2.5 && q[1] > 1.5 && q[1] < LEVELS.deck + 0.6 ? [s * rest, q[1], z] : null; }
  function swim(dt, want) {
    const c = Math.cos(me.yaw), n = Math.sin(me.yaw), a = want.ahead ?? 0, e = want.side ?? 0, l = Math.max(1, hypot(a, e)), k = Math.exp(-dt * 0.9), w = me.world; me.cold += dt; for (const i of [0, 1]) me.drift[i] *= k; w[0] += (((e * c + a * n) / l) * SWIM + me.drift[0]) * dt; w[2] += (((e * n - a * c) / l) * SWIM + me.drift[1]) * dt; const top = sea(w[0], w[2]) - 0.05; me.fell += G * dt; w[1] = Math.max(top, w[1] - me.fell * dt); if (w[1] <= top) me.fell = 0;
    const q = toBoat(pose, w), R = Math.abs(q[2]) < 62 ? Math.sqrt(Math.max(0, (boat.hull.radius + 0.35) ** 2 - clamp(q[1], -6.5, 6.5) ** 2)) : 0; if (q[1] < 6.6 && q[1] > -6 && Math.abs(q[0]) < R) { const p = toWorld(pose, [Math.sign(q[0] || 1) * R, q[1], q[2]]); w[0] = p[0]; w[2] = p[2]; } // the hull pushes them aside
    me.at = q; me.speed = SWIM; me.wet = 1.5; if (me.cold > COLD || hypot(w[0] - pose.x, w[2] - pose.z) > FAR) me.where = 'lost';
  }
  return me;
}
