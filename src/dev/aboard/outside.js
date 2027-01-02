// The hatches and the people on deck as the match sees them: who may open what, what the crew shuts before a dive, and what the other pages are told. It joins deck.js to the page (game.js).
// The list of hatches belongs to the captain's page; the others ask there and get it back with the common plan (share.js: `way`, `plan.ways`)
import { createDeck } from './deck.js';
import { createCrewmen, crewmanRig } from '../../view/crewman.js';
import { createBody } from '../../view/crewmotion.js';
import { LEVELS, TRUNKS, WHY, inSwing } from './hatches.js';
import { openings } from '../boats/openings.js';
import { createFigure } from './crew/figure.js';
import { createFollow } from './crew/follow.js';
import next from '../boats/next.js';

const SINKS = -0.25, LOW = 0.35; // metres a second down that count as diving; how near the sea may come to an open hatch before the crew shuts it

// g: { stage, me() the boat in the snapshot or null, say, captain() its page or null, people() the others aboard, ask(id, open) the captain, plan(), inside() }
export function outside(ship, g) {
  const own = () => g.stage.objects.get('me') ?? null, others = () => g.people().filter((p) => p?.at), inIt = (id) => { const [, k, part] = id.split('.'), t = TRUNKS[k]; return !!t && others().some((p) => Math.hypot(p.at[0] - t.at[0], p.at[2] - t.at[1]) < t.r && p.at[1] < t[part] + 0.05 && p.at[1] + 1.5 > t[part]); };
  const deck = (ship.deck = createDeck(ship, { stage: g.stage, pose: own, speed: () => g.me()?.v ?? 0, push: () => ship.sway.smooth, busy: inIt, under: (k) => others().some((p) => !p.hold && inSwing(k, p.at)) || !!ship.watch?.list.some((p) => !p.gone && !ship.watch.away.has(p.id) && inSwing(k, [p.x, p.y, p.z])), hurry: () => !!(g.captain()?.dive ?? g.plan()).rig, about: (near) => others().some((p) => near(p.at)), say: g.say, blocks: () => lids(g.me()), act(id, open) { const mine = (q) => top.busy(q) || inIt(q), no = g.captain() ? order(id, open) : ((q) => (q === 'soon' ? null : q && (WHY[q] ?? q)))(hatches.ask(id, open, mine)); if (no) { g.say(no, 'bad'); return; } if (!g.captain()) g.ask(id, open); const k = id.startsWith('way.') ? id.slice(4) : null; if (k && open && TRUNKS[k].door) ship.ways.clear(TRUNKS[k].door); } })), { hatches, top } = deck;
  if (ship.watch) ship.watch.swings = () => Object.entries(TRUNKS).flatMap(([k, t]) => { const q = hatches.swing?.(k); return q?.moves ? [{ box: q.box, y: t.foot }] : []; }); // the crew keeps out from under a lid that moves (crew/mind.js)
  deck.why = (no) => WHY[no] ?? no; ship.others = (at) => others().some((p) => at(p.at)); ship.touch('deck', () => (deck.active ? [] : deck.below()));
  const order = (id, open) => { if (typeof id !== 'string' || !hatches.has(id)) return 'There is no such hatch'; const no = hatches.order(id, !!open, (q) => top.busy(q) || inIt(q)); return no ? WHY[no] : null; };
  // Who holds which way, from all pages. A hold of somebody who hasn't moved for a while counts no longer once the boat goes down: a page that has stopped must not keep her open
  const still = new Map(), holds = (dt, urgent) => { const now = new Set(); for (const p of g.people()) { if (!p?.hold || !Object.hasOwn(TRUNKS, p.hold) || !p.at) continue; const s = still.get(p.id) ?? { at: p.at, t: 0 }; const up = p.at[1] - s.at[1]; if (Math.abs(up) > 0.005) s.down = up < 0; s.t = Math.hypot(...p.at.map((v, i) => v - s.at[i])) > 0.02 ? 0 : s.t + dt; s.at = p.at; still.set(p.id, s); if (urgent && s.t > 8) continue; now.add(p.id); hatches.hold(p.hold, p.id, !!s.down && p.at[1] + 1.8 < TRUNKS[p.hold].top); } for (const id of [...still.keys()]) if (!now.has(id)) { hatches.release(id); if (!g.people().some((p) => p.id === id && p.hold)) still.delete(id); } };
  // The camera of the game stands where the one on deck stands, so that everything that goes by it (spray, wakes, sounds, what is near) is right for them
  const move = g.stage.moveCamera; g.stage.moveCamera = function moveCamera(dt, t) { const out = g.inside() && deck.outdoors && deck.place(); this.camera.userData.glass = out ? 0.25 : undefined; if (out) { deck.world(ship.cam); this.side = 1; } else move.call(this, dt, t); };
  // The others of the crew while they are out on deck: the same people as inside, in the same clothes and with their name on them, or they would change at the rim of a hatch, where one sees half of each. Made when somebody first goes out; their program is there since the loading screen
  let folk = null, on = null; const MOST = 5, follow = createFollow({ boat: next, sway: () => ship.sway ?? null }), person = (n) => { const like = ship.watch.list.find((q) => q.id === `other${n % 3}`), body = createBody(crewmanRig(), { seed: like.seed, form: like.form }), p = { n, like, get wear() { return like.wear; }, size: like.size, form: like.form, body, f: createFigure(body, { size: like.size, seed: like.seed }), x: 0, y: 0, z: 0, h: 0, v: 0, off: true }; p.f.play('idle', { over: 0 }); return p; };
  const show = (dt) => {
    const out = others().filter((p) => (p.top && p.at[1] > LEVELS.deck - 0.4) || (p.hold && deck.outdoors && p.at[1] > LEVELS.deck - 1.9)), o = own(); /* from the deck one sees the head of a climber first */ if ((!out.length && !folk) || !o) return; if (!folk || on !== o) { folk?.g.userData.dispose(); folk?.g.removeFromParent(); const list = ship.watch && crewmanRig() ? Array.from({ length: MOST }, (_, n) => person(n)) : null, g = list && createCrewmen(MOST, list.map((p) => p.wear)); if (!g) return; on = o; folk = { g, list }; o.add(g); } const all = others();
    folk.list.forEach((p, i) => { const q = out.find((v) => all.findIndex((w) => w.id === v.id) === i) /* the number they have inside */, was = p.off; p.off = !q; if (!q) return; if (!p.goal || was || Math.hypot(q.at[0] - p.x, q.at[2] - p.z) > 3) { Object.assign(p, { x: q.at[0], y: q.at[1], z: q.at[2], h: q.yaw ?? 0, v: 0 }); if (p.f) { Object.assign(p.f, { x: p.x, y: p.y, z: p.z, h: p.h }); p.f.plant(); } } p.goal = { at: q.at, yaw: q.yaw ?? 0, v: q.v ?? 0, hold: q.hold ?? null, climber: q.climber ?? null }; follow(p, dt); p.body.gaze = p.look ?? null; }); folk.g.visible = out.length > 0; if (folk.g.visible) folk.g.userData.show(folk.list, dt, g.stage.camera);
  };
  let sunk = false, poured = false;
  const tick = (dt) => {
    const b = g.me(); if (!b) { sunk = true; return; } if (sunk) { sunk = false; hatches.renew(); } if (!g.captain()) { holds(dt, false); const l = g.plan().ways; if (l) hatches.read(l); return; }
    const dive = g.captain().dive, diving = (b.vy ?? 0) < SINKS || dive.rig, near = [...hatches.list.values()].some((h) => h.part === 'top' && h.v > 0 && top.over(h.y, h.at[0], h.at[1]) > -LOW), out = [...(top.outside ? [top.at] : []), ...others().filter((p) => p.top).map((p) => p.at)];
    holds(dt, diving || near); const shut = hatches.crew(dt, { diving, near, hurry: dive.hurry, about: (k) => [ship.who.at, ...others().map((p) => p.at)].some((q) => Math.hypot(q[0] - TRUNKS[k].at[0], q[2] - TRUNKS[k].at[1]) < 3 && q[1] > TRUNKS[k].foot - 0.5), busy: (q) => top.busy(q) || inIt(q), keep: (k) => out.some((q) => nearest(q) === k) }); if (!diving && shut.some((id) => id.endsWith('.top'))) g.say('The crew shuts the hatches. The sea is too near', 'bad'); // about a dive divegate.js speaks
    const open = !top.outside && Object.keys(TRUNKS).find((k) => hatches.pouring(k)); if (open && !poured) { poured = true; g.say(`The ${TRUNKS[open].name} is open to the sea. The crew shuts the lower hatch`, 'bad'); } if (!open) poured = false;
  };
  const nearest = (q) => (q[1] > LEVELS.grate - 0.1 ? 'sail' : Object.keys(TRUNKS).reduce((m, k) => (Math.abs(TRUNKS[k].at[1] - q[2]) < Math.abs(TRUNKS[m].at[1] - q[2]) ? k : m), 'fore'));
  deck.step(0.001, null); deck.rehearse(g.stage.renderer, ship.cam);
  return { deck, order, state: () => hatches.state(), step(dt) { tick(dt); show(dt); }, idle(dt) { deck.step(dt, null); tick(dt); show(dt); }, home: () => deck.home(), sealed: () => hatches.shut, inlets: () => hatches.inlets(), openness: (id) => hatches.open(id) };
}
// Weapon hatches in the deck that stand open now: nobody walks over those, [x0, x1, z0, z1]
const PORTS = new Map(openings(next).filter((o) => o.kind === 'port' && o.at[1] > 5.5).map((o) => { const r = Math.sqrt(o.area / Math.PI) + 0.2, [x, , z] = o.at; return [o.place, [x - r, x + r, z - r, z + r]]; }));
export const lids = (b) => [...(b?.pt ?? []), ...[b?.bay, ...(b?.bays ?? []), ...(b?.hs ?? [])].filter(Boolean).map((q) => `n${q[0]}`)].map((k) => PORTS.get(k)).filter(Boolean);
