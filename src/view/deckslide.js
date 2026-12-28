// What stands on the deck of a ship that goes down: as the deck tilts it breaks loose, slides, bumps into what is in its way, and goes over the edge into the sea. Each
// player's own game works that out, from the same tilt, and only once the ship is lost, so that no rule depends on where anything ends up
import * as THREE from 'three';
import { DECK, ISLAND, onDeck } from '../sim/carrierplan.js';
import { clamp } from '../sim/constants.js';

const q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), m1 = new THREE.Matrix4(), G = 9.8, TIRES = 0.17; // how hard it is to push once it slides, of its weight

// One thing on deck. body: what is drawn, standing with its middle `up` metres above the deck; r: how much room it takes; z tells which half of a broken ship it is on
export const loose = (body, x, z, h, up, r, random = Math.random) => ({ body, x, z, h, up, r, vx: 0, vz: 0, turn: 0, holds: 0.12 + random() * 0.2, gone: false });
// Moves them for one step. down: the way down, seen from the deck [x, y, z]; ends: the deck ends where the ship broke, [from, to]. Gives those that go over the edge
export function slide(list, down, dt, ends = [-999, 999], random = Math.random) {
  const [gx, gy, gz] = down, weight = Math.max(0, -gy) * G, pull = Math.hypot(gx, gz) * G, off = [];
  for (const o of list) {
    const v = Math.hypot(o.vx, o.vz); if (gy > -0.12) { off.push(o); continue; } if (v < 0.05 && pull < o.holds * weight) { o.vx = o.vz = 0; continue; }
    if (v < 0.05) o.turn = (random() - 0.5) * 0.5; const drag = Math.min(v / Math.max(dt, 1e-3), TIRES * weight); o.vx += (gx * G - (v > 0 ? (o.vx / v) * drag : 0)) * dt; o.vz += (gz * G - (v > 0 ? (o.vz / v) * drag : 0)) * dt;
    o.x += o.vx * dt; o.z += o.vz * dt; o.h += o.turn * Math.min(1, v * 0.25) * dt; if (!onDeck(o.x, o.z) || o.z < ends[0] || o.z > ends[1]) { off.push(o); continue; }
    const x0 = ISLAND.x[0] + 1 - o.r * 0.7, z0 = ISLAND.z[0] - o.r * 0.7, z1 = ISLAND.z[1] + o.r * 0.7; if (o.x > x0 && o.z > z0 && o.z < z1) { const a = o.x - x0, b = o.z - z0, c = z1 - o.z, m = Math.min(a, b, c); if (m === a) { o.x = x0; o.vx *= -0.2; } else if (m === b) { o.z = z0; o.vz *= -0.2; } else { o.z = z1; o.vz *= -0.2; } o.turn *= -0.7; }
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { // they push each other along
    const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, near = (a.r + b.r) * 0.8 - d; if (near <= 0 || (!a.vx && !a.vz && !b.vx && !b.vz)) continue; const nx = dx / d, nz = dz / d, hit = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, wa = b.r ** 2 / (a.r ** 2 + b.r ** 2);
    if (hit <= 0) continue; const k = Math.min(near, hit * dt); a.x -= nx * k * wa; a.z -= nz * k * wa; b.x += nx * k * (1 - wa); b.z += nz * k * (1 - wa); a.vx -= nx * hit * 1.1 * wa; a.vz -= nz * hit * 1.1 * wa; b.vx += nx * hit * 1.1 * (1 - wa); b.vz += nz * hit * 1.1 * (1 - wa); a.turn += (random() - 0.5) * 0.3 * Math.min(1, hit); b.turn += (random() - 0.5) * 0.3 * Math.min(1, hit);
  }
  return off;
}

// S: { list }. o: the ship as drawn. q: what the host says of it
export function slideOn(stage, S, o, q, dt) {
  const u = o.userData, cut = u.aft ? q.br : null, sea = (p) => p.y < 0.5; o.updateWorldMatrix(true, true);
  for (const it of S.list) if (it.on === undefined || (cut !== null && it.on === null)) { it.on = cut === null ? null : it.z > cut ? 'aft' : 'fore'; (it.on === null ? o : u[it.on]).add(it.body); it.body.visible = true; }
  for (const key of [null, 'fore', 'aft']) {
    const list = S.list.filter((it) => it.on === key); if (!list.length) continue; const half = key === null ? o : u[key], down = v1.set(0, -1, 0).applyQuaternion(half.getWorldQuaternion(q1).invert()).toArray();
    const off = new Set(slide(list, down, Math.min(dt, 0.05), key === 'fore' ? [-999, cut] : key === 'aft' ? [cut, 999] : undefined));
    for (const it of list) {
      const tilt = Math.hypot(it.vx, it.vz) * 0.006; it.body.position.set(it.x, DECK + it.up, it.z); it.body.rotation.set(clamp(-it.vz * 0.01, -0.1, 0.1), -it.h, clamp(tilt * Math.sign(it.vx), -0.1, 0.1), 'YXZ'); it.body.updateWorldMatrix(true, false); if (sea(v1.setFromMatrixPosition(it.body.matrixWorld))) off.add(it);
      if (Math.hypot(it.vx, it.vz) > 2 && Math.random() < dt * 9) { const p = v1.setFromMatrixPosition(it.body.matrixWorld); stage.effects.emit('smoke', p.x, p.y - it.up + 0.2, p.z, 0, 1, 0, 0.6, 1.2, 1.5, 0.25); }
    }
    for (const it of off) { // over the edge, or taken by the sea
      it.gone = true; const world = it.body.matrixWorld.clone(), mid = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(); m1.copy(o.matrixWorld).invert().multiply(world).decompose(mid, turn, size); const speed = v1.set(it.vx, 0, it.vz).applyQuaternion(half.getWorldQuaternion(q1)).clone(); it.body.removeFromParent(); for (const c of [...it.body.children]) if (c.userData.shade) c.removeFromParent();
      it.body.position.copy(mid); it.body.quaternion.copy(turn); const debris = stage.shipDebris(); debris.tear(o, 98, it.body, mid, q); const b = debris.list.at(-1); b.calm = true; b.v.copy(speed); b.v.x += Math.sin(q.h) * (q.v ?? 0); b.v.z -= Math.cos(q.h) * (q.v ?? 0); const way = Math.hypot(it.vx, it.vz) || 1; b.turn.set(it.vz / way, 0, -it.vx / way).applyQuaternion(half.getWorldQuaternion(q1)).normalize(); b.rate = 0.25 + way * 0.07;
    }
    S.list = S.list.filter((it) => !it.gone);
  }
}
