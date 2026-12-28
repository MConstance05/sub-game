// A strike plan: where each cruise missile and each nuclear missile is to go, picked on the map beforehand and then carried out by itself.
// k: 'm' a cruise missile, 'h' a hypersonic, 'n' and 'd' the nuclear ones. What is said of cruise missiles below goes for hypersonics too: they share the hatches.
// `sync`: the cruise missiles wait until the first nuclear missile is about to leave. Otherwise everything goes as soon as it is ready.
import { ICBM, PLAN, SUB } from './constants.js';

const ok = (q) => q && ['m', 'h', 'n', 'd'].includes(q.k) && (q.ship === true || (Number.isFinite(q.x) && Number.isFinite(q.z)));
const waiting = (b) => !!b && !b.gone, unfired = (p) => p.n + p.k + p.d === 0, first = (s) => (s.bay && !s.bay.kept ? s.bay : s.bays.find(waiting)); // the first nuclear missile, or the next one if that was taken off
// Each shot may carry a number of its own, `i`. The captain's side uses it to move a shot that follows a boat for as long as it is on
// board, and to take one off whose target has sunk; it stays where it was last put, which is where a lost target was last seen
export function startPlan(g, s, m) {
  if (s.plan && Array.isArray(m.aim)) { for (const q of m.aim.slice(0, PLAN.cruise + PLAN.nukes)) if (q && Number.isInteger(q.i)) aim(g, s, q); return; }
  // Once it is under way it can be called off, and until the first missile has left, `sync` can still be changed
  if (s.plan) { if (m.off) endPlan(g, s, 'off'); else if (typeof m.sync === 'boolean' && unfired(s.plan)) s.plan.sync = m.sync && waiting(first(s)); return; }
  if (m.off || !Array.isArray(m.shots) || s.pod || -s.y > SUB.missileDepth) return;
  const shots = m.shots.slice(0, PLAN.cruise + PLAN.nukes).filter(ok), aboard = { m: g.allowed('missile') ? s.missiles : 0, h: g.allowed('hyper') ? s.hypers : 0 }, cruise = shots.filter((q) => q.k in aboard && aboard[q.k]-- > 0).slice(0, PLAN.cruise);
  const left = { n: s.icbms, d: s.deeps }, nukes = shots.filter((q) => q.k in left && left[q.k]-- > 0).slice(0, PLAN.nukes); if (nukes.length && (s.bay || s.bays.length)) return;
  let ready = 0; for (const q of nukes) if (g.fireIcbm(s, { x: q.x, z: q.z, ...(q.k === 'd' && { deep: true, burst: q.burst }), ...(q.ship && { ship: true }), i: numbered(q) }, ready)) ready++;
  if (!ready && !cruise.length) { g.emit({ e: 'planEnd', why: 'none', m: 0, n: 0, d: 0 }, [s.id]); return; }
  s.plan = { cruise: cruise.map((q) => ({ x: q.x, z: q.z, depth: Number.isFinite(q.depth) ? q.depth : PLAN.depth, lock: named(q), i: numbered(q), hyper: q.k === 'h', ship: q.k === 'h' && q.ship === true })), sent: [], n: 0, k: 0, d: 0, lost: 0, sync: m.sync === true && ready > 0 };
  g.emit({ e: 'planOn' }, [s.id]);
}
const numbered = (q) => (Number.isInteger(q.i) ? q.i : null), named = (q) => (typeof q.lock === 'string' ? q.lock : null);
function aim(g, s, q) {
  const p = s.plan, k = p.cruise.findIndex((c, n) => n >= p.n && c.i === q.i), b = [s.bay, ...s.bays].find((o) => waiting(o) && o.planned && o.i === q.i && !o.ship);
  if (q.off === true) { if (k >= 0) p.cruise.splice(k, 1); else if (b) g.shutBay(s, b); return; }
  if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return;
  if (k >= 0) Object.assign(p.cruise[k], { x: q.x, z: q.z, lock: named(q), ...(Number.isFinite(q.depth) && { depth: q.depth }) });
  else if (b && g.canStrike(s, q.x, q.z, b.deep)) Object.assign(b, { x: q.x, z: q.z, ...(b.deep && { burst: Number.isFinite(q.burst) ? q.burst : null }) }); // else it keeps the last place it can be sent to
}
export function workPlan(g, s) {
  const p = s.plan; if (!s.alive || g.over) { s.plan = null; return; }
  if (-s.y > ICBM.abort) { endPlan(g, s, 'deep'); return; }
  const b = first(s), go = !p.sync || !unfired(p) || !waiting(b) || b.t >= ICBM.prepare - PLAN.lead;
  if (go && p.n < p.cruise.length && s.missileCd <= 0 && -s.y <= SUB.missileDepth) {
    const was = s.sent ?? 0, q = p.cruise[p.n++]; if (q.i !== null) p.sent.push(q.i); g.fireMissile(s, { x: q.x, z: q.z, depth: q.depth, seek: true, ...(q.lock && { lock: q.lock }), ...(q.ship && { ship: true }) }, q.hyper); if ((s.sent ?? 0) === was) p.lost++; // too close to its target by now, or none left
  }
  if (p.n >= p.cruise.length && ![s.bay, ...s.bays].some(waiting)) endPlan(g, s, 'done');
}
// What has not left by then stays on board
export function endPlan(g, s, why) {
  const p = s.plan; if (!p) return; s.plan = null;
  if (why !== 'done') for (const b of [s.bay, ...s.bays]) if (waiting(b)) g.shutBay(s, b);
  g.emit({ e: 'planEnd', why, m: p.n, ...(p.lost && { lost: p.lost }), n: p.k, d: p.d, i: p.sent }, [s.id]);
}
// For the captain: how many cruise missiles have left, out of how many, whether they still wait for the first nuclear missile, and whether that can still be changed
export const planOf = (s) => (s.plan ? { sp: [s.plan.n, s.plan.cruise.length, s.plan.sync && unfired(s.plan) && waiting(first(s)) && first(s).t < ICBM.prepare - PLAN.lead ? 1 : 0, unfired(s.plan) ? 1 : 0] } : {});
