// How the computer's captains use the launcher in the deck. Each picks a load before the match, like everyone. With canisters they come up for a volley at a boat
// that is near and shallow enough. With one of the others they go up to meet an aircraft that hunts them, or the missiles of somebody who has just fired at them.
// All of it only without a torpedo on their heels, and one boat at a time with canisters. The one that hides on the sea floor leaves it alone.
import { PRACTICE, PODS, ROCKETS, clamp } from './constants.js';
import { raisePod } from './rockets.js';
import { canPod, foldPod } from './skypod.js';
import { seesAir } from './air.js';

const D = PRACTICE.deck, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hunted = (g, s) => g.aircraft.some((q) => q.state !== 'fall' && !q.dead && !g.sameSide(q.owner, s.id) && flat(q, s) < D.guard && seesAir(g, s, q));
const shipNear = (g, s) => g.traffic.some((q) => q.kind === 'ship' && q.cid && !q.lost && !g.sameSide(q.cid, s.id) && flat(q, s) < D.shy);
export function pickPod(g, captain) {
  const C = PRACTICE.captains[captain], fond = PODS.indexOf(C.guard); if (!C.pods || g.random() < D.canisters) return 0;
  return g.random() < D.fond ? fond : 1 + Math.floor(g.random() * (PODS.length - 1));
}
const FOR = { podair: [1, 0], podshield: [0, 1], podgun: [1, 1] }; // does it help against aircraft, and against missiles?

export function workDeck(g, s, me, gap, placed, chaser, dt) {
  const C = PRACTICE.captains[s.captain]; if (!C.pods || g.time < D.from) return;
  if (g.missiles.some((m) => m.phase === 1 && !m.dead && !m.hyper && g.threat(s, m) !== null)) s.shotAt = g.time;
  s.deckIn = Math.max(0, (s.deckIn ?? D.think * g.random()) - dt);
  if (s.deck) { onDeck(g, s, me, chaser, dt); return; }
  const k = s.podLoad; if (s.deckIn > 0 || (s.raid && !k) || chaser) return; s.deckIn = 1; // with a load that fires by itself it can go up in the middle of a missile attack
  const near = me && placed ? flat(me, s) : Infinity, sky = hunted(g, s); if (!canPod(g, s, k) || -s.y > D.rise || shipNear(g, s)) return;
  if (k) { // with somebody that close by it is no time to sit on the surface and look at the sky
    const [air, shield] = FOR[PODS[k]]; if (near > 700 && ((sky && air) || (g.time - (s.shotAt ?? -999) < D.fear && shield))) s.deck = { kind: k, left: D.stay, idle: 0 }; return;
  }
  if (!gap || s.podCd > 0 || near < D.near || near > D.far || -me.y > D.deep || g.time < gap.raid || sky) return;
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
