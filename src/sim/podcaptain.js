// How the computer's captains use the launcher in the deck. They come up for a volley of canisters at a boat that is near and shallow enough, and with one of the
// other loads they go up to meet an aircraft that hunts them, or the missiles of somebody who has fired at them before. All of it only without a torpedo on
// their heels, and one boat at a time with canisters. The one that hides on the sea floor leaves it alone.
import { PRACTICE, PODS, ROCKETS, clamp } from './constants.js';
import { raisePod } from './rockets.js';
import { canPod, changePod, foldPod } from './skypod.js';
import { seesAir } from './air.js';

const D = PRACTICE.deck, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hunted = (g, s) => g.aircraft.some((q) => q.state !== 'fall' && !q.dead && !g.sameSide(q.owner, s.id) && flat(q, s) < D.guard && seesAir(g, s, q));
const shipNear = (g, s) => g.traffic.some((q) => q.kind === 'ship' && q.cid && !q.lost && !g.sameSide(q.cid, s.id) && flat(q, s) < D.shy);
// The load it would like against aircraft or against missiles, of those it has
const against = (g, s, sky) => { const fond = PRACTICE.captains[s.captain].guard, list = sky ? ['podair', 'podgun'] : ['podshield', 'podgun']; return [...(list.includes(fond) ? [fond] : []), ...list].map((k) => PODS.indexOf(k)).find((k) => canPod(g, s, k)) ?? -1; };

export function workDeck(g, s, me, gap, placed, chaser, dt) {
  const C = PRACTICE.captains[s.captain]; if (!C.pods || g.time < D.from) return;
  if (g.missiles.some((m) => m.phase === 1 && !m.dead && !m.hyper && g.threat(s, m) !== null)) s.shotAt = g.time;
  s.deckIn = Math.max(0, (s.deckIn ?? D.think * g.random()) - dt);
  if (s.deck) { onDeck(g, s, me, chaser, dt); return; }
  if (s.deckIn > 0 || s.raid || s.bay || s.bays.length || chaser) return; s.deckIn = 1;
  const sky = hunted(g, s), feared = g.time - (s.shotAt ?? -999) < D.fear, near = me && placed ? flat(me, s) : Infinity, want = sky ? against(g, s, true) : feared ? against(g, s, false) : -1;
  // With somebody that close by it is no time to sit on the surface and look at the sky
  if (want > 0 && near > 700) {
    if (s.podLoad !== want) { changePod(g, s, { k: want }); return; }
    if (s.podIn === 0 && -s.y < D.rise && (sky || g.time - s.shotAt < 25) && !shipNear(g, s)) { s.deck = { kind: want, left: D.stay, idle: 0 }; return; }
  }
  if (s.podLoad) { if (!sky && !feared && canPod(g, s, 0)) changePod(g, s, { k: 0 }); return; }
  if (!gap || s.podIn > 0 || s.podCd > 0 || !canPod(g, s, 0) || near < D.near || near > D.far || -me.y > D.deep || -s.y > D.rise || g.time < gap.raid || sky || shipNear(g, s)) return;
  s.deckIn = D.think; if (g.random() < C.pods) { s.deck = { kind: 0, left: D.stay, fired: false }; gap.raid = g.time + PRACTICE.raid.between; }
}
function onDeck(g, s, me, chaser, dt) {
  const q = s.deck, up = -s.y <= ROCKETS.awash; s.orderY = -1; s.thr = Math.min(s.thr, 2); q.left -= dt;
  if (q.kind) q.idle = hunted(g, s) || s.pod?.on || g.time - (s.shotAt ?? -99) < 8 ? 0 : q.idle + dt;
  if (chaser || q.left <= 0 || (q.kind && (q.idle > 9 || !canPod(g, s, q.kind))) || (!q.kind && ((q.fired && !s.pod) || (!q.fired && !me)))) { foldPod(g, s); s.deck = null; s.deckIn = D.rest; return; } // its usual depth takes over, and the launcher folds on the way down
  if (!up || s.pod) return;
  if (q.kind) { raisePod(g, s, {}); return; }
  const d = flat(me, s); if (d < ROCKETS.minRange || d > ROCKETS.maxRange) { q.left = 0; return; } q.fired = true;
  raisePod(g, s, { x: me.x, z: me.z, depth: clamp(-me.y, 8, ROCKETS.deepest), lock: me.id });
}
