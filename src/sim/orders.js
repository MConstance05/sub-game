// May this boat fire this now? One answer for the captain's page, the host, strike plans, the computer's captains and what fires by itself. Each question
// gives null, or the first reason against it as a word. The host refuses on any reason; the page has a sentence for each (main.js).
// The questions look at a boat only through `facts`, which are made from the boat itself on the host (factsOf) and from what its captain has been sent on the page (factsFrom).
import { ANTI, BUOY, DEEPNUKE, HYPER, ICBM, LOADS, MISSILE, PODS, ROCKETS, SAM, SUB, TOMAHAWK, WORLD } from './constants.js';
import { allLost } from './losses.js';
import { roofOf } from './icebreak.js';

export const factsOf = (g, s) => ({
  off: g.off, x: s.x, z: s.z, roof: roofOf(g, s), deep: -s.y, v: s.v, load: s.load, tubes: s.tubes, lost: s.razed, hatches: s.hatches.map((q) => q.k), silos: s.silos.map((q) => q.k),
  left: { missile: s.missiles, hyper: s.hypers, icbm: s.icbms, deep: s.deeps, anti: s.antis, sam: s.sams, mine: s.mines, decoy: s.decoys, buoy: s.buoys, tube: g.left(s, s.load), pod: s.podLoad ? s.podLeft[s.podLoad] : s.salvos },
  wait: { missile: s.missileCd, anti: s.antiCd, sam: s.samCd, mine: s.mineCd, decoy: s.decoyCd, buoy: s.buoyCd, scan: s.scanCd, pod: s.podCd }, up: s.decoyUp, pod: s.podLoad,
});
const NONE = new Set(), kinds = (text) => [...(text ?? '')].map((c) => (c === '.' ? null : c.toLowerCase()));
export const factsFrom = (me, off) => ({
  off: off?.length ? new Set(off) : NONE, x: me.x, z: me.z, roof: me.ir ?? 0, deep: -me.y, v: me.v, load: me.ld, tubes: me.tubes, lost: me.xp ? new Set(me.xp) : NONE, hatches: kinds(me.ct), silos: kinds(me.si),
  left: { missile: me.ms, hyper: me.hy, icbm: me.ib, deep: me.ud, anti: me.an, sam: me.sm, mine: me.mn, decoy: me.dn, buoy: me.bn, tube: me.rk ? me.rk[me.ld] : { tomahawk: me.tk, nuketorp: me.nt }[LOADS[me.ld]] ?? Infinity, pod: me.lo ? me.la[me.lo] : me.rs },
  wait: { missile: me.mcd, anti: me.acd, sam: me.smc, mine: me.ncd, decoy: me.dcd, buoy: me.bcl, scan: me.xcd, pod: me.pdc }, up: me.dq?.[0] ?? 0, pod: me.lo ?? 0,
});

// Places of one kind of missile that are left, for those that share hatches or silos
const gone = (f, list, kind, k) => f.lost.size > 0 && list.includes(k) && list.every((q, n) => q !== k || f.lost.has(kind + n));
const far = (f, q) => Math.hypot(q.x - f.x, q.z - f.z), spot = (q) => Number.isFinite(q?.x) && Number.isFinite(q?.z);

// A torpedo of any kind. `at`: where a Tomahawk is to go, if that is asked
export function noTorpedo(f, at) {
  const sub = LOADS[f.load] === 'tomahawk';
  if (f.off.has(LOADS[f.load])) return 'off'; if (allLost(f.lost, 't')) return 'gone'; if (!(f.left.tube > 0)) return 'empty'; if (!f.tubes.includes(0)) return 'wait'; if (!sub) return null;
  if (f.deep > TOMAHAWK.deepest) return 'deep'; if (at === undefined) return null; if (!spot(at)) return 'spot'; return far(f, at) < TOMAHAWK.minRange ? 'near' : null;
}
// A cruise missile, or a hypersonic. `at` { x, z, depth }, or { ship } for the orbital ship, which has no least distance
export function noMissile(f, hyper, at) {
  const W = hyper ? HYPER : MISSILE, k = hyper ? 'hyper' : 'missile';
  if (f.off.has(k)) return 'off'; if (gone(f, f.hatches, 'c', hyper ? 'h' : 'm')) return 'gone'; if (!(f.left[k] > 0)) return 'empty'; if (f.wait.missile > 0) return 'wait'; if (f.deep > SUB.missileDepth) return 'deep'; if (f.roof > 0) return 'ice';
  if (at === undefined || (hyper && at.ship === true)) return null; if (!spot(at) || !Number.isFinite(at.depth)) return 'spot'; if (!hyper && at.depth >= W.deepest) return 'below'; return far(f, at) < W.minRange ? 'near' : null;
}
// An SLBM. `ready`: how many of the kind are spoken for already
export function noBallistic(f, deep, at, terrain, ready = 0) {
  const k = deep ? 'deep' : 'icbm'; if (f.off.has('icbm')) return 'off'; if (gone(f, f.silos, 'n', deep ? 'd' : 'n')) return 'gone'; if (!(f.left[k] > ready)) return 'empty'; if (f.deep > SUB.missileDepth) return 'deep'; if (f.roof > 0) return 'ice';
  if (at === undefined || (!deep && at.ship === true)) return null; if (!spot(at)) return 'spot'; return noStrike(f, at.x, at.z, deep, terrain);
}
// Is that a place an SLBM can be sent to?
export function noStrike(f, x, z, deep, terrain) {
  if (far(f, { x, z }) < (deep ? DEEPNUKE.minRange : ICBM.minRange)) return 'near'; if (Math.hypot(x, z) > WORLD.hardRadius) return 'outside'; return deep && terrain.heightAt(x, z) > -DEEPNUKE.shallowest ? 'shallow' : null;
}
// The launcher in the deck, with the load it has. `at`: where canisters are to go. Canisters wait between volleys, but the launcher can be raised meanwhile
export function noPod(f, at, wait = true) {
  if (f.off.has(PODS[f.pod])) return 'off'; if (allLost(f.lost, 'r')) return 'gone'; if (!(f.left.pod > 0)) return 'empty'; if (wait && !f.pod && f.wait.pod > 0) return 'wait'; if (f.deep > ROCKETS.awash) return 'deep'; if (f.roof > 0) return 'ice';
  if (at === undefined || f.pod) return null; if (!spot(at)) return 'spot'; const d = far(f, at); return d < ROCKETS.minRange ? 'near' : d > ROCKETS.maxRange ? 'far' : null;
}
const simple = (k, kind, deepest, allowed = (f) => !f.off.has(k)) => (f) => (!allowed(f) ? 'off' : allLost(f.lost, kind) ? 'gone' : !(f.left[k] > 0) ? 'empty' : f.wait[k] > 0 ? 'wait' : f.deep > deepest ? 'deep' : f.roof > 0 && deepest < Infinity ? 'ice' : null);
export const noSam = simple('sam', 's', SAM.depth), noAnti = simple('anti', 'a', ANTI.depth), noMine = simple('mine', 'm', Infinity);
const buoy = simple('buoy', 'b', BUOY.deepest, (f) => !f.off.has('plane') || !f.off.has('heli'));
export const noBuoy = (f) => buoy(f) ?? (Math.abs(f.v) > BUOY.fastest ? 'fast' : null);
export const noDecoy = (f) => (f.off.has('decoy') ? 'off' : allLost(f.lost, 'd') ? 'gone' : !(f.left.decoy > 0) ? 'empty' : f.wait.decoy > 0 || f.up <= 0 ? 'wait' : null);
export const noScan = (f) => (f.off.has('scan') ? 'off' : allLost(f.lost, 'p') ? 'gone' : f.wait.scan > 0 ? 'wait' : null);
