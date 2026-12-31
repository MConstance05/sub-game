// Parts of the destroyer that have been torn off: a mast that goes over the side, a funnel top, a gun, boats, doors. Each one tears
// loose, tumbles, bounces off whatever is in its way, throws up water and sinks out of sight. Only for show: the host says what is gone.
import * as THREE from 'three';
import { waveHeight } from './water.js';
import { whole } from './small.js';

// How the big ones go: over on a hinge at the foot first. Where that is, and how far over it goes before it lets go
const HINGE = { 1: { at: [1.5, 24.3, -12.4], over: 1.75, slow: 0.55 }, 2: { at: [3.4, 15.9, 7.9], over: 1.25, slow: 0.8 }, 3: { at: [3.4, 15.6, 28.8], over: 1.25, slow: 0.8 }, 16: { at: [1.2, 13.4, 53], over: 0.9, slow: 1.2 } };
const v = new THREE.Vector3(), w = new THREE.Vector3(), q4 = new THREE.Quaternion();

export function createShipDebris(scene, effects, splash) {
  const list = [], r = (k) => (Math.random() - 0.5) * k;
  // `o`: the ship. `body`: the piece in the ship's own space, with its middle at `mid`
  function tear(o, id, body, mid, q) {
    const near = (q.ht ?? []).filter((h) => h[4] > 0).sort((a, b) => Math.hypot(a[0] - mid.x, a[2] - mid.z) - Math.hypot(b[0] - mid.x, b[2] - mid.z))[0], side = Math.abs(mid.x) > 1.5 ? Math.sign(mid.x) : near && Math.abs(near[0]) > 0.5 ? -Math.sign(near[0]) : id % 2 ? 1 : -1;
    whole(body); const g = new THREE.Group(), h = (o.userData.hinge ?? HINGE)[id], big = new THREE.Box3().setFromObject(body).getSize(v).length(); body.position.sub(mid); g.add(body); const b = { o, id, g, mid: mid.clone(), side, big, t: 0, a: 0.04, spin: h ? 0.1 : 0, h, v: new THREE.Vector3(), turn: new THREE.Vector3(r(1), r(1), r(1)).normalize(), rate: (h ? 0.7 : 2.6) * (0.6 + Math.random() * 0.8) / Math.max(1, big / 6), wet: 0 };
    if (h) { o.add(g); place(b); } else { g.position.copy(mid).applyMatrix4(o.matrixWorld); o.getWorldQuaternion(g.quaternion); scene.add(g); b.v.set(side * (3 + Math.random() * 5) , 6 + Math.random() * 6, r(5)).applyQuaternion(g.quaternion); b.v.x += Math.sin(q.h) * (q.v ?? 0); b.v.z -= Math.cos(q.h) * (q.v ?? 0); }
    list.push(b); while (list.length > 56) drop(list.shift());
    if (id === 98) return; g.getWorldPosition(w); for (let i = 0; i < 14; i++) { effects.emit('spray', w.x + r(3), w.y + r(3), w.z + r(3), r(16), 4 + Math.random() * 10, r(16), 0.12 + Math.random() * 0.2, 0.8, 0.3, 0.9); effects.emit('soot', w.x + r(4), w.y + r(3), w.z + r(4), r(5), 3 + Math.random() * 3, r(5), 1.5 + Math.random() * 2, 2.5 + Math.random() * 2, 2, 0.5); }
  }
  const place = (b) => { // turned about its hinge, in the ship's own space
    const x = b.h.at[0] * b.side; q4.setFromAxisAngle(v.set(0, 0, 1), -b.side * b.a); w.set(b.mid.x - x, b.mid.y - b.h.at[1], b.mid.z - b.h.at[2]).applyQuaternion(q4); b.g.position.set(x + w.x, b.h.at[1] + w.y, b.h.at[2] + w.z); b.g.quaternion.copy(q4);
  };
  const drop = (b) => { b.g.removeFromParent(); };
  function move(dt, time) {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i], { g, o } = b; b.t += dt; if (!o.parent) { drop(b); list.splice(i, 1); continue; }
      if (b.h && !b.free) { // going over, slowly at first
        b.spin += b.h.slow * Math.sin(b.a + 0.12) * dt * 1.6; b.a += b.spin * dt; place(b); g.getWorldPosition(w);
        if (Math.random() < dt * 20) effects.emit('soot', w.x + r(3), w.y + r(3), w.z + r(3), r(2), 1, r(2), 1.6 + Math.random() * 1.5, 3, 2, 0.4);
        if (b.a < b.h.over) continue; b.free = true; scene.attach(g); const tip = b.spin * b.mid.y * 0.18; b.v.set(b.side * (4.5 + tip), 0.5, r(1)).applyQuaternion(o.getWorldQuaternion(q4)); b.turn.set(0, 0, -b.side).applyQuaternion(q4); b.rate = b.spin * 0.7; continue;
      }
      const p = g.position, sea = p.y < 12 ? waveHeight(p.x, p.z, time) : 0, low = p.y - sea;
      if (low > 0) {
        b.v.y -= 9.8 * dt; p.addScaledVector(b.v, dt);
        // off the ship's side, or the roof it lands on
        const u = o.userData; let half = o, on = true; if (u.cutAt != null) { half = u.partAt(o.worldToLocal(w.copy(p)).z); half.worldToLocal(w.copy(p)); on = half === u.partAt(1e4) ? w.z > u.cutAt : w.z < u.cutAt; } // in the gap of a broken ship there is nothing to bounce off
        const at = half.worldToLocal(w.copy(p)); if (on && b.t < 9 && at.y > -3 && Math.abs(at.x) < (o.userData.wideAt?.(at.z, at.y - b.big * 0.12, Math.sign(at.x)) ?? 0) - 0.3) { v.set(b.side * (5 + Math.random() * 3), 0, r(2)).applyQuaternion(o.getWorldQuaternion(q4)); b.v.x = b.v.x * 0.3 + v.x; b.v.z = b.v.z * 0.3 + v.z; if (b.v.y < 0) b.v.y *= -0.28; p.y += dt * 4; b.rate = b.calm ? b.rate : Math.min(5, b.rate * 1.05); }
        if (b.t < 6 && !b.calm && Math.random() < dt * 26) effects.emit('soot', p.x + r(1.5), p.y + r(1.5), p.z + r(1.5), b.v.x * 0.2 + r(1), 1, b.v.z * 0.2 + r(1), 0.7 + Math.random() * b.big * 0.16, 2 + Math.random() * 2, 2, 0.42);
      } else {
        if (!b.wet) { b.wet = 0.001; splash(p.x, p.z, Math.min(0.5, 0.05 + b.big * 0.022)); b.v.multiplyScalar(0.35); b.rate *= 0.4; }
        b.wet += dt; const k = Math.exp(-1.6 * dt); b.v.x *= k; b.v.z *= k; b.v.y = b.v.y * k + (-2.2 - Math.min(4, b.big * 0.22)) * (1 - k); b.rate *= Math.exp(-0.25 * dt); p.addScaledVector(b.v, dt);
        for (let n = dt * 40 * Math.min(2, b.big / 5) * Math.exp(-b.wet * 0.12); Math.random() < n; n--) effects.emit('bubble', p.x + r(b.big * 0.5), Math.min(-0.4, p.y + r(b.big * 0.3)), p.z + r(b.big * 0.5), r(1), 2 + Math.random() * 3, r(1), 0.15 + Math.random() * 0.6, 3 + Math.random() * 3, 0.6, 0.6);
        if (b.wet < 4 && Math.random() < dt * 14) effects.emit('foam', p.x + r(b.big * 0.7), 0.3, p.z + r(b.big * 0.7), r(1), 0, r(1), 1.5 + Math.random() * 2.5, 4 + Math.random() * 3, 1.4, 0.35);
        if (p.y < -90 || b.wet > 26) { drop(b); list.splice(i, 1); continue; }
      }
      g.quaternion.premultiply(q4.setFromAxisAngle(b.turn, b.rate * dt));
    }
  }
  return { tear, move, clear() { for (const b of list) drop(b); list.length = 0; }, list };
}
