// The hatches and the people on deck as the match sees them: who may open what, what the crew shuts before a dive, and what the other pages are told. It joins deck.js to the page (game.js).
// The list of hatches belongs to the captain's page; the others ask there and get it back with the common plan (share.js: `way`, `plan.ways`)
import { createDeck } from './deck.js';
import { LEVELS, TRUNKS, WHY } from './hatches.js';

const SINKS = -0.25, LOW = 0.35; // metres a second down that count as diving; how near the sea may come to an open hatch before the crew shuts it

// g: { stage, me() the boat in the snapshot or null, say, captain() its page or null, people() the others aboard, ask(id, open) the captain, plan(), inside() }
export function outside(ship, g) {
  const own = () => g.stage.objects.get('me') ?? null, others = () => g.people().filter((p) => p?.at), inIt = (id) => { const [, k, part] = id.split('.'), t = TRUNKS[k]; return !!t && others().some((p) => Math.hypot(p.at[0] - t.at[0], p.at[2] - t.at[1]) < t.r && p.at[1] < t[part] + 0.05 && p.at[1] + 1.5 > t[part]); };
  const deck = (ship.deck = createDeck(ship, { stage: g.stage, pose: own, speed: () => g.me()?.v ?? 0, push: () => ship.sway.smooth, busy: inIt, say: g.say, blocks: () => lids(g.me()), act(id, open) { if (!g.captain()) { g.ask(id, open); return; } const no = order(id, open); if (no) g.say(no, 'bad'); } })), { hatches, top } = deck;
  deck.why = (no) => WHY[no] ?? no; ship.touch('deck', () => (deck.active ? [] : deck.below()));
  const order = (id, open) => { if (typeof id !== 'string' || !hatches.get(id)) return 'There is no such hatch'; const no = hatches.refuses(id, !!open, (q) => top.busy(q) || inIt(q)); if (!no) hatches.order(id, !!open, (q) => top.busy(q) || inIt(q)); return no ? WHY[no] : null; };
  // The camera of the game stands where the one on deck stands, so that everything that goes by it (spray, wakes, sounds, what is near) is right for them
  const move = g.stage.moveCamera; g.stage.moveCamera = function moveCamera(dt, t) { if (g.inside() && deck.outdoors && deck.place()) { deck.world(ship.cam); this.side = 1; } else move.call(this, dt, t); };
  let told = false;
  const tick = (dt) => {
    const b = g.me(); if (!b) return; if (!g.captain()) { const l = g.plan().ways; if (l) hatches.read(l); return; }
    const diving = (b.vy ?? 0) < SINKS || (g.plan().conn?.depth ?? 0) > 12, near = [...hatches.list.values()].some((h) => h.part === 'top' && h.v > 0 && top.over(h.y, h.at[0], h.at[1]) > -LOW), out = [...(top.outside ? [top.at] : []), ...others().filter((p) => p.top).map((p) => p.at)];
    const shut = hatches.crew(dt, { diving, near, busy: (q) => top.busy(q) || inIt(q), keep: (k) => out.some((q) => nearest(q) === k) }); if (shut.some((id) => id.endsWith('.top'))) g.say(diving ? 'The crew shuts the hatches. The boat is going down' : 'The crew shuts the hatches. The sea is too near', 'bad');
    if (diving && top.outside && !told) { told = true; g.say('The boat is about to dive. Get below', 'bad'); } if (!diving) told = false;
  };
  const nearest = (q) => (q[1] > LEVELS.grate - 0.1 ? 'sail' : Object.keys(TRUNKS).reduce((m, k) => (Math.abs(TRUNKS[k].at[1] - q[2]) < Math.abs(TRUNKS[m].at[1] - q[2]) ? k : m), 'fore'));
  deck.step(0.001, null); deck.rehearse(g.stage.renderer, ship.cam);
  return { deck, order, state: () => hatches.state(), step: tick, idle(dt) { deck.step(dt, null); tick(dt); }, home: () => deck.home(), inlets: () => hatches.inlets() };
}
// Lids of weapons that stand open are in the way: none yet, until the hull says where each one stands
const lids = () => [];
