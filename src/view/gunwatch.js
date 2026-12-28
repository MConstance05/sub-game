// The guns and launchers of warships turn towards what is on its way to them before they fire, and back to rest when it is over. Only for looks: the rules decide who
// fires at what, and are not asked. It works from what this player sees in the air, for an aircraft carrier and for a destroyer alike
import * as THREE from 'three';
import { bearingTo, wrapAngle, CARRIER } from '../sim/constants.js';
import { PARTS } from '../sim/carrierplan.js';
import { LOOKS } from '../sim/carrierguns.js';

const SEES = 2400, SOON = 14, WIDE = 150; // metres, seconds and metres: how far off, how long before it arrives, and how far from the ship it may pass
const AT = Object.fromEntries(PARTS.map(([n, x, , z]) => [n, [x, z]])), HAND = ['ciws1', 'ciws2', 'ciws3', 'ram1', 'ram2', 'essm1', 'essm2'], v = new THREE.Vector3();

// list: missiles and bombs in the air. Remembers in `S` where each was, to know where it goes
export function comers(S, list, ships, dt) {
  const now = new Map(); for (const m of list) { const was = S.seen.get(m.i), e = { m, x: m.x, y: m.y, z: m.z, u: null }; if (was && dt > 0) { const k = Math.min(1, dt * 6), a = [(m.x - was.x) / dt, (m.y - was.y) / dt, (m.z - was.z) / dt]; e.u = was.u ? was.u.map((q, i) => q + (a[i] - q) * k) : a; } else e.u = was?.u ?? null; now.set(m.i, e); } S.seen = now;
  return ships.map((q) => { const all = []; for (const e of now.values()) { if (!e.u || e.y < 1) continue; const x = e.x - q.x, z = e.z - q.z, d = Math.hypot(x, z); if (d > SEES) continue; const w = e.u[0] ** 2 + e.u[2] ** 2, t = w > 900 ? -(x * e.u[0] + z * e.u[2]) / w : -1; if (t < 0 || t > SOON || Math.hypot(x + e.u[0] * t, z + e.u[2] * t) > WIDE) continue; all.push([d, e]); } return all.sort((a, b) => a[0] - b[0]).map(([, e]) => e); });
}
export function watchSkies(stage, state, list, dt) {
  const S = (stage.guard ??= { seen: new Map() }), ships = (state?.tr ?? []).filter((q) => (q.cvn || q.w) && !q.lo && q.br === undefined); if (!ships.length) { S.seen.clear(); return; }
  comers(S, list, ships, dt).forEach((due, n) => {
    const q = ships[n], u = stage.objects.get('q' + q.i)?.userData; if (!u) return; if (!due.length) { if (u.alert && (u.alert -= dt) <= 0) { u.alert = 0; for (const p of Object.values(u.part ?? {})) if (p.userData.want !== undefined) p.userData.want = p.userData.up = 0; } return; } u.alert = 3;
    if (q.cvn) HAND.forEach((name, k) => { // each takes the nearest it can reach, and no two launchers the same one while there are more
      const own = due.filter((e) => { if (!LOOKS[name]) return true; const b = bearingTo(q.x, q.z, e.x, e.z) - q.h, d = Math.hypot(e.x - q.x, e.z - q.z), [x, z] = AT[name]; return Math.abs(wrapAngle(Math.atan2(Math.sin(b) * d - x, Math.cos(b) * d + z) - LOOKS[name])) < CARRIER.ciws.arc; }), e = own[k % Math.max(1, Math.min(2, own.length))]; if (e && u.part[name]?.visible) u.aim(name, v.set(e.x, e.y, e.z));
    });
    else if (u.guard) for (const k of [0, 1]) { const e = due[k] ?? due[0]; u.guard(v.set(e.x, e.y, e.z), k); }
  });
}
