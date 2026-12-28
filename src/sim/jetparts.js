// What hits do to a fighter jet. Guns stop its systems one by one, and destroy it only after a great many hits: engines lose power and go out, holes in a wing cost lift, and flaps, ailerons, tailplanes
// and rudders are shot away, and the gun, the jammer, the weapon bays or a fuel tank fail for a while. All of it changes how the jet flies (jet.js asks `fit`). Places are metres on the jet: x to its right, z to its back.
import { JET, clamp } from './constants.js';

export const PIECES = ['ailL', 'ailR', 'flapL', 'flapR', 'stabL', 'stabR', 'rudderL', 'rudderR']; // in the order of the bits in `lost`
const bit = (name, side) => 1 << PIECES.indexOf(name + (side ? 'R' : 'L')), WHOLE = { thrust: 1, turn: 1, nose: 1, roll: 1, drag: 0, lean: 0 };
export const SYSTEMS = ['gun', 'jam', 'bay', 'fuel']; // in the order of the bits in `sy`
export const stopped = (q, name) => !!q.hurt?.sys[name];
export const powerless = (q) => !!q.hurt && !q.hurt.engine[0] && !q.hurt.engine[1]; // no engine runs: it can only glide
export const wild = (q) => fit(q).turn < JET.wound.wild; // nobody can fly it any more
export const fit = (q) => q.hurt?.fit ?? WHOLE;
const works = (h) => (h <= 0 ? 0 : 0.4 + 0.6 * h); // the power left in a hurt engine

// How it flies now. thrust: of both engines together; turn and nose: how hard it can turn and pull; lean: which way it turns better, plus is right
function weigh(h) {
  const [eL, eR] = h.engine.map(works), [wL, wR] = h.wing, gone = (name) => [0, 1].filter((s) => h.lost & bit(name, s)).length, lift = 0.5 + 0.25 * (wL + wR);
  h.fit = {
    thrust: (eL + eR) / 2, nose: lift * 0.7 ** gone('stab'), turn: lift * 0.85 ** gone('stab') * 0.93 ** gone('flap') * 0.92 ** gone('rudder') * (0.88 + 0.12 * Math.min(1, eL + eR - 1)), roll: (0.6 + 0.2 * (wL + wR)) * 0.55 ** gone('ail') * 0.9 ** gone('stab'),
    drag: (2 - wL - wR) * 2.5 + gone('ail') + gone('flap') + gone('stab') + gone('rudder'), lean: clamp((wL - wR) * 0.25 + (eL - eR) * 0.08, -0.3, 0.3),
  };
}
const newHurt = () => ({ engine: [1, 1], wing: [1, 1], lost: 0, holes: [0, 0, 0, 0], sys: {}, out: [0, 0], relit: [false, false], scars: new Array(12).fill(0) });
const spot = { wing: 0, body: 2, tail: 3 };
// What it is like to look at: how much of its health each region has lost, left wing, right wing, body and tail, to guns, then to fragments, then to other aircraft
const scar = (h, i, why, share) => { const kind = why === 'gun' ? 0 : why === 'crash' ? 2 : 1; h.scars[kind * 4 + i] += share; }, STEP = 4;
const region = (x, z) => { const out = Math.abs(x); return (z > 6 && out > 1.6) || (z > 3 && out > 1.1 && out < 2.4) ? spot.tail : out >= 1.9 ? spot.wing + (x > 0 ? 1 : 0) : spot.body; };
// One hit at (x, z). `much`: 1 for two rounds of a jet's gun. share: per cent of its health that went with it, why: what hit it
export function wound(g, q, x, z, much, share = 0, why = 'gun') {
  const h = (q.hurt ??= newHurt()), s = x > 0 ? 1 : 0, out = Math.abs(x), r = g.random, W = JET.wound, say = []; scar(h, region(x, z), why, share);
  const hole = (i) => { h.holes[i] = Math.min(8, h.holes[i] + Math.max(1, Math.round(much))); }, lose = (name, chance) => { const b = bit(name, s); if (!(h.lost & b) && r() < chance * much) { h.lost |= b; say.push(name + (s ? 'R' : 'L')); } };
  if (z > 6 && out > 1.6) { hole(spot.tail); lose('stab', W.piece); } else if (z > 3 && out > 1.1 && out < 2.4) { hole(spot.tail); lose('rudder', W.piece); } else if (out >= 1.9) {
    hole(spot.wing + s); h.wing[s] = Math.max(0, h.wing[s] - W.wing * much * (0.6 + 0.8 * r())); if (z > 2) lose(out > 4.2 ? 'ail' : 'flap', W.piece);
  } else {
    hole(spot.body); if (z <= 1.5 && r() < W.system * much) { const name = z < -3 ? (r() < 0.5 ? 'gun' : 'jam') : r() < 0.5 ? 'bay' : 'fuel'; if (!h.sys[name]) say.push(name); h.sys[name] = g.time + W.down; } if (z > 1.5 && h.engine[s] > 0) { const was = h.engine[s]; h.engine[s] = Math.max(0, was - W.engine * much * (0.6 + 0.8 * r())); if (h.engine[s] < 0.08) h.engine[s] = 0; if (!h.engine[s] && !h.relit[s]) h.out[s] = g.time + W.relight; if (!h.engine[s]) say.push(s ? 'engR' : 'engL'); else if (was > 0.99) say.push(s ? 'hitR' : 'hitL'); }
  }
  weigh(h); if (say.length) g.emit({ e: 'jetHurt', i: q.id, p: say }, [q.owner]);
}
// A wing comes off in a collision: 0 the left one, 1 the right one
export function tearWing(q, side) { const h = (q.hurt ??= newHurt()); h.torn = (h.torn ?? 0) | (1 << side); h.wing[side] = 0; weigh(h); }
// What comes back: systems after a while, and an engine that went out, once and with less power
export function mend(g, q) {
  const h = q.hurt; if (!h) return; const say = [];
  for (const name of SYSTEMS) if (h.sys[name] && g.time >= h.sys[name]) { h.sys[name] = 0; say.push(name); }
  for (const s of [0, 1]) if (h.out[s] && g.time >= h.out[s]) { h.out[s] = 0; h.relit[s] = true; h.engine[s] = 0.45; say.push(s ? 'engR' : 'engL'); }
  if (say.length) { weigh(h); g.emit({ e: 'jetFixed', i: q.id, p: say }, [q.owner]); }
}
// Where a round that passes at `d` (from the middle of the jet, in the world's directions) and flies along `u` goes in
export function struckAt(g, q, d, u) {
  const sh = Math.sin(q.hdg), ch = Math.cos(q.hdg), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), sr = Math.sin(q.roll), cr = Math.cos(q.roll);
  const f = [sh * cp, sp, -ch * cp], a = [ch, 0, sh], b = [-sh * sp, cp, ch * sp], right = a.map((v, i) => v * cr - b[i] * sr), dot = (p, k) => p.x * k[0] + p.y * k[1] + p.z * k[2], along = (g.random() * 2 - 1) * 7; // it can go in anywhere along its way over the jet
  const x = dot(d, right) + dot(u, right) * along, z = -dot(d, f) - dot(u, f) * along + 1; return onJet(x, z);
}
// The nearest place that is really on the jet
function onJet(x, z) { z = clamp(z, -8, 8.5); const wide = z < -3 ? 1.2 : z < 5.5 ? 2.2 + Math.min(4.4, (z + 3) * 0.95) : z < 6 ? 2.4 : 4.4; return [clamp(x, -wide, wide), z]; }
export const anywhere = (g) => onJet((g.random() + g.random() - 1) * 7, g.random() * 15 - 6.5);

// Twelve digits, a step of four per cent each, then how well each engine still runs, 0 whole to 3 out, whether it leaks fuel, and how many tenths of its health are gone
const scars = (h, hp = 100) => h.scars.map((v) => (v > 0 ? clamp(Math.ceil(v / STEP - 0.2), 1, 9) : 0)).join('') + h.engine.map((e) => (e >= 0.99 ? 0 : e > 0.5 ? 1 : e > 0 ? 2 : 3)).join('') + (h.sys.fuel ? 1 : 0) + clamp(Math.floor((100.5 - hp) / 10), 0, 9);
// For everyone who sees it: dead engines, what is gone, and how many holes there are. For its owner also how well it still turns, in per cent
export const partsSeen = (q, own, now) => { const h = q.hurt; if (!h) return {}; const ed = (h.engine[0] <= 0 ? 1 : 0) + (h.engine[1] <= 0 ? 2 : 0); return { ...(ed && { ed }), ...(h.lost && { lo: h.lost }), ...(h.torn && { wo: h.torn }), ho: [...h.holes], sc: scars(h, q.hp), ...(own && { tu: Math.round(h.fit.turn * 100), pw: h.engine.map((e) => Math.round(works(e) * 100)), sy: SYSTEMS.reduce((a, n, i) => a | (h.sys[n] ? 1 << i : 0), 0), re: h.out.map((t) => (t ? Math.max(1, Math.ceil(t - now)) : 0)) }) }; };
