// A case or a bag that somebody brings: knelt down with, stood on the deck by the hand that carried it, opened, and the same way back. It never changes its place without a hand on it while anybody can see it.
// p.bag: true in the hand, [x, y, z, heading, open 0 to 1] on the deck, null nowhere. p.sets: what is being done with it now { up, at, t, k }

export const HANDLE = { kit: 0.27, bag: 0.405 }, HINGE = { kit: [-0.085, 0.17], bag: null }; // how high the handle is over the deck; the hinge of the lid [away from whoever kneels there, height]
const WIDE = 85 * Math.PI / 180, ease = (t) => t * t * (3 - 2 * t), PALM = 0.097, OUT = 0.030; // how far a lid opens; from the wrist to what the fingers hold
export const lidOf = (k) => ease(k) * WIDE; // how far that is, radians
/** Where the handle is: [x, y, z]. at: the bag on the deck, k: how far its lid is open */
export function handleAt(at, carry, k = 0) {
  const top = HANDLE[carry] ?? HANDLE.bag, e = HINGE[carry], [x, y, z, h] = at; if (!e) return [x, y + top, z];
  const a = lidOf(k), u = -e[0], v = top - e[1], near = e[0] + u * Math.cos(a) - v * Math.sin(a), up = e[1] + u * Math.sin(a) + v * Math.cos(a); return [x - Math.sin(h) * near, y + up, z + Math.cos(h) * near];
}
// The right hand from above round that handle
const holds = (p, at, k) => { const [x, y, z] = handleAt(at, p.carry, k), c = Math.cos(p.h), s = Math.sin(p.h), j = (p.size ?? 1); return { id: 'handle', p: [x + c * OUT * j, y + PALM * j, z + s * OUT * j], x: [0, -1, 0], y: [s, 0, -c], curl: 0.85 }; };
/** ways: whether there is floor. take(p, act), seen(p): somebody can see them */
export function createGear({ ways, take, seen }) {
  // At the right side of whoever brought it, the side it is carried on. Elsewhere only if there is no floor for it
  const spot = (p) => { const c = Math.cos(p.h), s = Math.sin(p.h); for (const [g, d, b] of [[1, 0.38, 0.05], [1, 0.36, -0.14], [1, 0.38, 0.20], [-1, 0.40, 0.05]]) { const x = p.x + c * g * d - s * b, z = p.z + s * g * d + c * b; if (ways.fits(x, p.y, z, true)) return { g, at: [x, p.y, z, p.h + (g * Math.PI) / 2, 0] }; } return { g: 0, at: [p.x - s * 0.4, p.y, p.z + c * 0.4, p.h + Math.PI / 2, 0] }; };
  const me = {
    /** It is to stand on the deck beside them: what p.bag is now */
    lay(p) { if (Array.isArray(p.bag)) return p.bag; const q = p.sets && !p.sets.up ? p.sets : spot(p); q.at.g = q.g; if (!seen(p) || !p.bag) { p.sets = null; q.at[4] = 1; return q.at; } p.sets ??= { ...q, up: false, t: 0, k: 0 }; return p.bag; },
    /** It is to be in the hand again. True while they are still at it: then they stay where they are */
    pack(p) { if (!Array.isArray(p.bag)) { p.sets = null; return false; } if (!p.there || !seen(p) || p.still) { p.sets = null; p.bag = true; return false; } if (!p.sets?.up) p.sets = { up: true, at: p.bag, g: p.bag.g ?? 1, t: 0, k: p.bag[4] ?? 1 }; return true; },
    /** One picture on. True while the hands are busy with it */
    step(p, dt) {
      const s = p.sets; if (!s) return false; if (!p.there || !p.bag) { p.sets = null; if (Array.isArray(p.bag)) p.bag = true; return false; }
      if (!s.t) take(p, { act: 'kneel', lean: 33, look: [0.55, 0.6] }); s.t += dt; const hand = s.g > 0, hold = () => { if (hand) p.f.hands.r = holds(p, s.at, s.k); }, there = () => { if (!hand) return s.t > 1.5; const w = p.f.ofBone?.('hand_r'), to = holds(p, s.at, s.k).p; return s.t > 2.6 || (s.t > 0.5 && !!w && Math.hypot(w.x - to[0], w.y - to[1], w.z - to[2]) < 0.025); };
      if (!s.up) { if (!Array.isArray(p.bag)) { hold(); if (!there()) return true; p.bag = s.at; } s.k = s.at[4] = Math.min(1, s.k + dt / 0.9); hold(); if (s.k < 1) return true; p.sets = null; p.left = 0; return false; }
      if (!s.has) { hold(); if (!there()) return true; s.has = true; } s.k = s.at[4] = Math.max(0, s.k - dt / 0.7); hold(); if (s.k > 0) return true; p.sets = null; p.bag = true; p.f.hands.r = null; p.left = 0; return false;
    },
  }; return me;
}
