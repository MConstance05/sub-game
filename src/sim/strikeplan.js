// A strike plan: where each cruise missile and each nuclear missile is to go, picked on the map beforehand and then carried out by itself.
// `sync`: the cruise missiles wait until the first nuclear missile is about to leave. Otherwise everything goes as soon as it is ready.
import { ICBM, PLAN, SUB } from './constants.js';

const ok = (q) => q && ['m', 'n', 'd'].includes(q.k) && (q.ship === true || (Number.isFinite(q.x) && Number.isFinite(q.z)));
const waiting = (b) => !!b && !b.gone, unfired = (p) => p.n + p.k + p.d === 0;
export function startPlan(g, s, m) {
  // Once it is under way it can be called off, and until the first missile has left, `sync` can still be changed
  if (s.plan) { if (m.off) endPlan(g, s, 'off'); else if (typeof m.sync === 'boolean' && unfired(s.plan)) s.plan.sync = m.sync && waiting(s.bay); return; }
  if (m.off || !Array.isArray(m.shots) || s.ship || s.pod || -s.y > SUB.missileDepth) return;
  const shots = m.shots.slice(0, PLAN.cruise + PLAN.nukes).filter(ok), cruise = g.allowed('missile') ? shots.filter((q) => q.k === 'm').slice(0, Math.min(PLAN.cruise, s.missiles)) : [];
  const left = { n: s.icbms, d: s.deeps }, nukes = shots.filter((q) => q.k !== 'm' && left[q.k]-- > 0).slice(0, PLAN.nukes); if (nukes.length && (s.bay || s.bays.length)) return;
  let ready = 0; for (const q of nukes) if (g.fireIcbm(s, { x: q.x, z: q.z, ...(q.k === 'd' && { deep: true }), ...(q.ship && { ship: true }) }, ready * PLAN.apart)) ready++;
  if (!ready && !cruise.length) { g.emit({ e: 'planEnd', why: 'none', m: 0, n: 0, d: 0 }, [s.id]); return; }
  s.plan = { cruise: cruise.map((q) => ({ x: q.x, z: q.z, depth: Number.isFinite(q.depth) ? q.depth : PLAN.depth })), n: 0, k: 0, d: 0, lost: 0, sync: m.sync === true && ready > 0 };
  g.emit({ e: 'planOn' }, [s.id]);
}
export function workPlan(g, s) {
  const p = s.plan; if (!s.alive || g.over) { s.plan = null; return; }
  if (-s.y > ICBM.abort) { endPlan(g, s, 'deep'); return; }
  const go = !p.sync || !waiting(s.bay) || s.bay.t >= ICBM.prepare - PLAN.lead;
  if (go && p.n < p.cruise.length && s.missileCd <= 0 && -s.y <= SUB.missileDepth) {
    const was = s.sent ?? 0; g.fireMissile(s, p.cruise[p.n++]); if ((s.sent ?? 0) === was) p.lost++; // too close to its target by now, or none left
  }
  if (p.n >= p.cruise.length && ![s.bay, ...s.bays].some(waiting)) endPlan(g, s, 'done');
}
// What has not left by then stays on board
export function endPlan(g, s, why) {
  const p = s.plan; if (!p) return; s.plan = null;
  if (why !== 'done') for (const b of [s.bay, ...s.bays]) if (waiting(b)) g.shutBay(s, b);
  g.emit({ e: 'planEnd', why, m: p.n, ...(p.lost && { lost: p.lost }), n: p.k, d: p.d }, [s.id]);
}
// For the captain: how many cruise missiles have left, out of how many, whether they still wait for the first nuclear missile, and whether that can still be changed
export const planOf = (s) => (s.plan ? { sp: [s.plan.n, s.plan.cruise.length, s.plan.sync && waiting(s.bay) && s.bay.t < ICBM.prepare - PLAN.lead ? 1 : 0, unfired(s.plan) ? 1 : 0] } : {});
