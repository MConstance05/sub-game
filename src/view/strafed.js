// Rounds from a jet or a helicopter that hit a warship: where each one lands on the model, and what is seen there. Only looks. What it does is up to rake.js,
// and the holes, torn mounts and burning aircraft come from the host with the rest of the ship.
import * as THREE from 'three';
import { meets } from './shipholes.js';
import { enters, craftBox } from '../sim/rake.js';
import { PARKED, SPOTS } from '../sim/carrierplan.js';

const FROM = { jet: 1, door: 0.55 }, rand = (a, b) => a + Math.random() * (b - a), jolt = (k) => (Math.random() - 0.5) * k; // how hard a round of each gun strikes
const inv = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3(), at = new THREE.Vector3(), out = new THREE.Vector3();
// Whole aircraft that stand on deck are no part of the ship's own skin
function craft(q, p, u, far) {
  let best = far; const c = q.cvn; if (c) { PARKED.forEach((s, i) => { if (c.pk?.[i] === '1') best = Math.min(best, enters(p, u, craftBox(s.kind, s.x, s.z), s.h, -0.6)); }); SPOTS.forEach((s, i) => { if (/\d/.test(c.sp?.[i] ?? '-')) best = Math.min(best, enters(p, u, craftBox(s.kind, s.x, s.z), s.h, -0.6)); }); }
  else if (q.hd) best = Math.min(best, enters(p, u, craftBox('heli', 0, 65, 11), 0, -0.3)); return best < far ? best : null;
}
export function strafed(stage) {
  // The first ship in the way of a round that leaves `p` now, as the ship will lie when the round gets there. t: seconds until then
  return (gun, p, vx, vy, vz, life) => {
    const k = FROM[gun]; if (!k) return null; let best = null;
    for (const [id, ship] of stage.objects) {
      const u = ship.userData, q = u.now; if (id[0] !== 'q' || !u.war || !u.skin || !q || !ship.visible) continue; const x = ship.position.x - p.x, z = ship.position.z - p.z, h = Math.hypot(vx, vz) || 1, along = (x * vx + z * vz) / h, side = Math.abs(x * vz - z * vx) / h, R = q.cl ? 180 : 90;
      if (along < -R || along > h * life + R || side > R) continue;
      const s = q.lo ? 0 : q.v ?? 0; inv.copy(ship.matrixWorld).invert(); o.set(p.x, p.y, p.z).applyMatrix4(inv); const T = Math.max(0, along) / h; d.set(vx - Math.sin(q.h) * s, vy - 4.9 * T, vz + Math.cos(q.h) * s); const v = d.length(); d.divideScalar(v).transformDirection(inv);
      const far = Math.min(life, best?.t ?? 9) * v, hit = meets(u.skin, o.toArray(), d.toArray(), far, q.tn ?? 0), plane = craft(q, o, d, hit ? o.distanceTo(hit.p) : far); if (!hit && plane === null) continue;
      const l = plane === null ? hit.p : o.clone().addScaledVector(d, plane), n = plane === null ? hit.n : new THREE.Vector3(-d.x, 0.6, -d.z).normalize(); best = { t: o.distanceTo(l) / v, ship, l, n, d: d.clone(), k };
    }
    if (!best) return null; best.show = (m, near) => strike(stage.effects, best, near); return best;
  };
}
// A white flash, sparks that bounce off the way a stone would, chips that fall, and a puff of burnt paint. A round that comes in flat throws its sparks far along the plating
function strike(fx, { ship, l, n, d, k }, near) {
  at.copy(l).applyMatrix4(ship.matrixWorld); if (at.y < 0.2) return; const N = out.copy(n).transformDirection(ship.matrixWorld).clone(), D = d.clone().transformDirection(ship.matrixWorld), into = -D.dot(N), B = D.addScaledVector(N, 1.75 * into).normalize(), few = near > 900 ? 0.5 : 1, p = at.addScaledVector(N, 0.12);
  fx.emit('glow', p.x, p.y, p.z, 0, 0, 0, rand(1, 1.8) * k, 0.06, 0, 1); if (Math.random() < 0.6) fx.emit('fire', p.x, p.y, p.z, N.x * 3, N.y * 3 + 1, N.z * 3, rand(0.4, 0.9) * k, rand(0.07, 0.13), 0.8, 0.9);
  for (let i = Math.round(10 * k * few); i > 0; i--) { const v = rand(14, 62), w = v * 0.55; fx.emit('tracer', p.x, p.y, p.z, B.x * v + jolt(w), B.y * v + jolt(w), B.z * v + jolt(w), rand(0.07, 0.17), rand(0.12, 0.55), 0, 1); }
  for (let i = Math.round(2 * k); i > 0; i--) fx.emit(Math.random() < 0.6 ? 'soot' : 'smoke', p.x + jolt(0.4), p.y + jolt(0.4), p.z + jolt(0.4), N.x * 4 + jolt(2.5), N.y * 4 + 0.8 + jolt(2), N.z * 4 + jolt(2.5), rand(0.4, 0.85) * k, rand(0.7, 1.9), 2.4, 0.32);
}
