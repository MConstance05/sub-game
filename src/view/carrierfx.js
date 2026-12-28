// What severe damage on an aircraft carrier looks like: fire driven out of the magazine before it goes, the explosion and what it sets off, aircraft
// that burn on deck and go over the side, and the smoke and flame of its own missiles leaving. The places move with the ship. Only for show:
// the host sends the events, and what stays (holes, fires, smoke) comes with the state of the ship
import * as THREE from 'three';
import { DECK } from '../sim/carrierplan.js';

const r = (k) => (Math.random() - 0.5) * k, up = (a, b) => a + Math.random() * (b - a), v = new THREE.Vector3(), d = new THREE.Vector3(), turn = new THREE.Quaternion();
const BAY = 14; // half the length of the magazine's hatches

export function createCarrierFx(stage) {
  const fx = stage.effects, going = [], ship = (e) => stage.objects.get(`q${e.i}`);
  // Something that goes on for `end` seconds. at: its place in the ship's own directions, so that it sails along
  const start = (e, kind, end, tick) => { const o = ship(e); if (!o) return; o.updateMatrixWorld(); going.push({ i: e.i, kind, o, at: e.at ?? o.worldToLocal(new THREE.Vector3(e.x, e.y, e.z)), t: 0, end, tick }); };
  const half = (o) => (o.userData.partAt?.(v.z) ?? o).matrixWorld; // of a broken ship, the half that v is on
  // A particle at a place on the ship, sent in a direction of the ship's own
  const puff = (o, kind, x, y, z, dx, dy, dz, size, life, growth, alpha) => { v.set(x, y, z).applyMatrix4(half(o)); if (v.y < 0.5) return; d.set(dx, dy, dz).applyQuaternion(turn); fx.emit(kind, v.x, v.y, v.z, d.x, d.y, d.z, size, life, growth, alpha); };
  // A jet of flame out of the ship, one puff of its smoke, and a patch that burns on the deck, in the ship's own directions (blaze.js)
  const jet = (o, x, y, z, dx, dy, dz, high, life) => { d.set(dx, dy, dz).applyQuaternion(turn); const dir = [d.x, d.y, d.z]; stage.blaze.lick({ at: (f) => { v.set(x, y, z).applyMatrix4(half(o)); f.x = v.x; f.y = v.y; f.z = v.z; if (v.y < 0) f.t = 99; }, dir, high, life, wide: up(0.6, 1), heat: 1.3 }); };
  const smoke = (o, x, y, z, vx, vy, vz, size, life, rise, glow) => { v.set(x, y, z).applyMatrix4(half(o)); if (v.y > 0.5) stage.blaze.puff({ x: v.x, y: v.y, z: v.z, vx, vy, vz, size, life, rise, glow }); };
  const fire = (o, key, at, k, wide, tall) => { const q = o.userData.now; if (q && k > 0.03) stage.fireOn(o, 'q' + q.i + key, q, k, wide, new THREE.Vector3(at.x, q.cl ? DECK : at.y - 1, at.z), tall); };
  const often = (dt, n, f) => { for (n *= dt * (stage.few ?? 1); Math.random() < n; n--) f(); };
  const burning = (at, n, speed, size, sec) => { const was = stage.scraps.length; stage.scatter(at, n, size, { x: 0, y: 1.1, z: 0 }, speed); for (const s of stage.scraps.slice(was)) s.burn = up(sec * 0.6, sec); };

  const does = {
    // Fire out of the hatches in the deck and the openings in the side, harder and harder until it goes off
    shipFuse(e) {
      start(e, 'fuse', 6, (g, dt) => {
        const { o, at } = g, k = Math.min(1, 0.35 + g.t / 3.2), wide = o.userData.wideAt;
        if (g.t > 5.2 && !g.left) { g.left = true; start(e, 'left', 40, (l, dt) => fire(o, 'fuse', l.at, 0.75 * (1 - l.t / 40), 9, 1.2)); } // she was lost before it went off: what burns there goes on until it has burnt out or the sea reaches it
        often(dt, 34 * k, () => { const s = Math.random() < 0.5 ? -7 : 7, z = at.z + (Math.random() < 0.5 ? -1 : 1) * BAY * 0.45; jet(o, at.x + s + r(3.4), DECK - 0.2, z + r(4), r(0.5), 1, r(0.5), up(7, 19) * k, up(0.4, 0.8)); });
        if (wide) often(dt, 22 * k, () => { const s = Math.random() < 0.5 ? -1 : 1, y = up(9, 12), z = at.z + (Math.random() < 0.5 ? -8 : 8) + r(3); jet(o, s * (wide(z, y, s) - 0.3), y, z, s, up(0.1, 0.6), r(0.4), up(5, 13) * k, up(0.35, 0.7)); });
        often(dt, 15 * k, () => smoke(o, at.x + r(18), DECK + 7, at.z + r(BAY), r(3), up(3, 9), r(3), up(1.8, 3.6), up(9, 26), up(5, 8), 0.9));
        if ((g.next ??= 0) < g.t) { g.next = g.t + up(0.12, 0.35) / k; v.set(at.x + r(18), DECK + 1, at.z + r(BAY)).applyMatrix4(half(o)); if (v.y > 1) { stage.fireballs.sparks(v.x, v.y, v.z, 14, 34, 0.7); fx.flash(v.x, v.y + 3, v.z, 5000 * k, 0.22, 0xffb060); } }
      });
    },
    // The magazine: a flash, three balls of fire on top of each other, burning wreckage thrown wide, smaller explosions after it and a tall column of smoke
    shipBang(e) {
      for (const g of going) if (g.i === e.i && (g.kind === 'fuse' || g.kind === 'left')) g.end = 0; const { x, y, z } = e, ball = (a, b, c, how) => stage.fireballs.ball(a, b, c, { torn: 1.25, ...how });
      fx.flash(x, y + 8, z, 140000, 0.6); fx.emit('glow', x, y + 8, z, 0, 0, 0, 130, 0.12, 0.6, 1);
      ball(x, y + 6, z, { size: 44, life: 8, heat: 0.8, dark: 2.1, rise: 5 }); ball(x + r(16), y + 28, z + r(12), { size: 36, life: 9, heat: 0.7, dark: 2.1, rise: 9, quick: 2 }); ball(x + r(12), y + 50, z + r(12), { size: 28, life: 9.5, heat: 0.6, dark: 2.1, rise: 11, quick: 1.8 });
      stage.fireballs.sparks(x, y + 4, z, 130, 95, 1.3); stage.fireballs.pieces(x, y + 4, z, 22, 40, 105, 0, 22, 0); stage.scatter(e, 30, 2.4, { x: 0, y: 1, z: 0 }, 52); burning(e, 9, 46, 3, 7);
      for (let i = 0; i < 70 * (stage.few ?? 1); i++) { const a = Math.random() * 6.283, q = up(14, 46); stage.blaze.puff({ x: x + Math.cos(a) * 12, y: y + 1.6, z: z + Math.sin(a) * 12, vx: Math.cos(a) * q, vy: up(0, 3), vz: Math.sin(a) * q, size: up(2, 4.5), life: up(3, 8), rise: up(1, 3), glow: 0.7 }); } // it rolls out over the deck
      start(e, 'after', 17, (g, dt) => {
        const { o, at } = g, k = Math.max(0, 1 - g.t / 17);
        often(dt, 9 * k + 2, () => smoke(o, at.x + r(16), DECK + 4, at.z + r(20), r(4), up(4, 12) * k, r(4), up(4, 8), up(14, 52) * (0.5 + 0.5 * k), up(7, 11) * (0.6 + 0.4 * k), 0.8 * k));
        if (g.t > 0.5 && g.t < 4) often(dt, 13, () => smoke(o, at.x + r(18), DECK + up(8, 46), at.z + r(18), r(6), up(2, 9), r(6), up(6, 11), up(12, 55), up(8, 12), 0.5)); // the column of it that goes on up once the fire is out
        fire(o, 'after', at, 0.35 + 0.65 * k, 13 * (0.55 + 0.45 * k), 1.3);
        if (g.t < 8 && (g.next ??= up(0.5, 0.9)) < g.t) { g.next = g.t + up(0.4, 1.5); v.set(at.x + r(38), DECK + 1, at.z + r(56)).applyMatrix4(half(o)); if (v.y > 2) { fx.explosion(v.x, v.y, v.z, 'pop'); if (Math.random() < 0.5) burning(v, 1, 26, 1.6, 4); } } // bombs and fuel round it
      });
    },
    // An aircraft on deck goes up: its fuel bursts, runs out over the deck and burns
    deckLoss(e) {
      const { x, y, z } = e, jet = e.k !== 'heli'; fx.flash(x, y + 2, z, 10000, 0.35, 0xffc070); stage.fireballs.ball(x, y + 1.5, z, { size: jet ? 10 : 8, life: 6.5, heat: 0.65, dark: 2.1, rise: 3.2, torn: 1.2 }); stage.fireballs.sparks(x, y + 1, z, 46, 42, 0.9);
      stage.scatter(e, 8, 1, { x: 0, y: 1, z: 0 }, 16); burning(e, 2, 17, 1.2, 3);
      start(e, 'pool', 14, (g, dt) => {
        const { o, at } = g, k = Math.max(0, 1 - g.t / 14), R = (jet ? 5.5 : 4) * Math.min(1, 0.45 + g.t * 0.5); fire(o, 'pool' + Math.round(at.x) + Math.round(at.z), at, Math.min(1, k * 1.3), R, 1.25);
      });
    },
    // What is left of it is pushed over the edge, and the sea takes it
    overside(e) {
      const o = ship(e), husk = o?.userData.husk?.(e.k === 'heli' ? 'heli' : 'jet'); if (!husk) { fx.splash(e.x, e.z, 0.5); return; }
      o.updateMatrixWorld(); o.worldToLocal(v.set(e.x, e.y, e.z)); const s = Math.sign(v.x) || 1, z = v.z, x = s * (Math.max(20, o.userData.wideAt?.(z, DECK - 1, s) ?? 38) + 2.5); husk.position.set(x, DECK + 1.6, z); husk.rotation.y = -s * Math.PI / 2 + r(0.8);
      const at = husk.position.clone(), debris = stage.shipDebris(); debris.tear(o, 99, husk, at, { h: e.h ?? 0, v: 0 }); const b = debris.list.at(-1); o.getWorldQuaternion(turn); b.v.set(s * 4.5, 0.6, r(1)).applyQuaternion(turn); b.turn.set(r(0.5), r(0.4), -s).applyQuaternion(turn).normalize(); b.rate = up(0.7, 1.1); // it tips over the edge
    },
    // One of its missiles leaves: a flame, a jet of smoke behind it and a cloud that hangs round the box
    cvnShot(e) {
      const steep = e.w?.startsWith('essm'), sx = Math.sin(e.h), sz = -Math.cos(e.h), o = ship(e), m = o?.userData.aim?.(e.w, d.set(e.x + sx * 200, e.y + (steep ? 140 : 45), e.z + sz * 200).clone()), { x, y, z } = m ?? e, big = steep ? 1.3 : 1;
      fx.flash(x, y + 1, z, steep ? 3600 : 2400, 0.3, 0xffd9a8); fx.emit('glow', x, y, z, 0, 0, 0, 11 * big, 0.09, 0.6, 1); if (o) { d.set(Math.sign(o.worldToLocal(v.set(x, y, z)).x || 1), 0, 0).transformDirection(o.matrixWorld); stage.fireballs.ball(x + d.x * 5 * big, y + 1.5, z + d.z * 5 * big, { size: 3 * big, life: 3.6, heat: 0.1, dark: 0.14, torn: 1.4, thick: 0.45, rise: 2.4, quick: 2.6 }); } // out over the sea: the edge of the deck would cut through it in a straight line
      for (let i = 0; i < 16; i++) { const q = up(8, 34); fx.emit('fire', x, y, z, -sx * q + r(5), r(4) - q * 0.25, -sz * q + r(5), up(0.5, 1.5), up(0.12, 0.35), 2, 0.95); }
      for (let i = 0; i < 46 * (stage.few ?? 1); i++) { const q = up(3, 24) * (i % 4 ? -1 : 0.7); fx.emit('mist', x + r(1.5), y + r(1.2), z + r(1.5), sx * q + r(7), r(4) + (q > 0 ? q * 0.5 : 0), sz * q + r(7), up(0.9, 2.4) * big, up(2.2, 5), 2.4, 0.42); }
    },
  };
  return {
    // True when the event was one of these
    on(e) { const f = does[e.e]; if (!f) return false; f(e); return true; },
    update(dt) {
      for (let i = going.length - 1; i >= 0; i--) { const g = going[i]; g.t += dt; if (g.t > g.end || !g.o.parent) { going.splice(i, 1); continue; } if (dt > 0) { g.o.getWorldQuaternion(turn); g.tick(g, dt); } }
    },
    clear() { going.length = 0; },
  };
}
