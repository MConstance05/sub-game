// Things in a room that come loose: what stood or hung there, and nothing else. A room names them in LOOSE (a box round each, as chairs.js does for the chairs); parts that a hole tears off come from damage/rend.js. Both
// move here: thrown by the blow, lying on the deck, carried by the water, sunk. Only looks: each page moves its own and nothing is sent.
//   kind: 'floats' (bottles, cushions, insulation, wood), 'sinks' (tins, tools, metal), 'soaks' (paper, cloth, bedding: it floats, fills with water and goes down)
import * as THREE from 'three';

// { id, zone, box: [x0, y0, z0, x1, y1, z1] in metres of the boat, kind }. Filled by whoever builds the room
export const LOOSE = [];
// Surfaces of room.js that swim: plastic, lagging, rubber; those that fill with water: cloth. All others go down
export const kindOf = (surface) => (surface === 2 || surface === 5 || surface === 10 ? 'floats' : surface === 9 || surface === 3 ? 'soaks' : 'sinks');
const G = 9.81, UP = new THREE.Vector3(0, 1, 0), E = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), some = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
/** things: [{ mid, size, kind, at: where it comes to rest when nothing is known of the blow, turn, flat: which side is the thin one }]. solid, deck: damage/solid.js. fresh: it happens now, so they fly; otherwise they lie there already */
export function createDrift(things, { solid, deck, fresh = false }) {
  const list = things.map((t, i) => { const low = t.size[t.flat] / 2, flat = new THREE.Quaternion().setFromUnitVectors(E.set(t.flat === 0 ? 1 : 0, t.flat === 1 ? 1 : 0, t.flat === 2 ? 1 : 0), UP).premultiply(Q.setFromAxisAngle(UP, t.turn?.[1] ?? 0)), o = { t, i, low, flat, p: [...t.at], q: new THREE.Quaternion(), v: [0, 0, 0], yaw: 0, spin: 0, wet: 0, still: false }; while (solid(o.p[0], o.p[1] + 0.05, o.p[2]) && Math.abs(o.p[0]) > 0.3) o.p[0] *= 0.94; o.p[1] = deck(...o.p) + low + 0.004; o.q.copy(flat);
    if (fresh) { const fall = Math.sqrt((2 * Math.max(0.1, t.mid[1] + 0.25 - o.p[1])) / G) + 0.2, d = o.p.map((v, k) => v - t.mid[k]); o.v = [d[0] / fall, (d[1] + 0.5 * G * fall * fall) / fall, d[2] / fall]; o.p = [...t.mid]; o.q.identity(); o.fly = fall; o.all = fall; o.tumble = new THREE.Vector3(some(i, 1) - 0.5, some(i, 2) - 0.5, some(i, 3) - 0.5).normalize(); } return o; });
  return { list,
    // level(x, z): height of the water there; flows: [[x, z, reach, strength]] where water comes down; lean: [x, z] how far the deck slopes
    step(dt, { level = () => -99, flows = [], lean = [0, 0], t = 0 } = {}) { for (const o of list) {
      const { p, v } = o, top = level(p[0], p[2]); if (o.fly > 0) { o.fly -= dt; v[1] -= G * dt; for (let k = 0; k < 3; k++) p[k] += v[k] * dt; const k = 1 - Math.max(0, o.fly) / o.all; R.setFromAxisAngle(o.tumble, (1 - k) * (5 + 6 * some(o.i, 4))); o.q.identity().slerp(o.flat, k).multiply(R); if (o.fly <= 0) { p[1] = Math.max(p[1], deck(p[0], p[1] + 0.3, p[2]) + o.low + 0.004); v[0] *= 0.3; v[2] *= 0.3; v[1] = 0; o.q.copy(o.flat); } continue; }
      const floor = deck(p[0], p[1] + 0.2, p[2]) + o.low + 0.004, deep = top - floor, wet = deep > 0; if (wet) o.wet += dt; const swims = o.t.kind === 'floats' || (o.t.kind === 'soaks' && o.wet < 25 + 50 * some(o.i, 5)), under = o.t.kind === 'soaks' && !swims; let ax = 0, az = 0;
      if (wet) { for (const [x, z, reach, much] of flows) { const dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz) || 0.01, k = much * Math.exp(-d / (reach * 1.3)) * (swims ? 2.2 : 0.35); ax += (dx / d) * k - (dz / d) * k * 0.6; az += (dz / d) * k + (dx / d) * k * 0.6; } if (swims) { ax += 0.10 * Math.sin(t * 0.31 + o.i * 2.1) + lean[0] * 1.5; az += 0.10 * Math.cos(t * 0.27 + o.i * 1.3) + lean[1] * 1.5; } }
      const hold = swims && wet ? 0.7 : 7; v[0] += (ax - v[0] * hold) * dt; v[2] += (az - v[2] * hold) * dt; const r = Math.max(...o.t.size) * 0.4, nx = p[0] + v[0] * dt, nz = p[2] + v[2] * dt; if (solid(nx + Math.sign(v[0]) * r, p[1] + 0.03, p[2]) || Math.abs(nx) > 5.3) v[0] *= -0.3; else p[0] = nx; if (solid(p[0], p[1] + 0.03, nz + Math.sign(v[2]) * r)) v[2] *= -0.3; else p[2] = nz;
      const want = swims && wet ? Math.max(floor, top + o.low * 0.25 + 0.012 * Math.sin(t * 2.1 + o.i)) : floor, rate = want > p[1] ? 3 : under ? 0.25 : wet ? 0.8 : 4; p[1] += clamp(want - p[1], -rate * dt, rate * dt); const speed = Math.hypot(v[0], v[2]); o.yaw += (some(o.i, 6) - 0.5) * speed * dt * 4; const rock = swims && wet ? 0.13 : 0; Q.setFromAxisAngle(UP, o.yaw); o.q.copy(o.flat).premultiply(Q); if (rock) o.q.premultiply(R.setFromEuler(new THREE.Euler(rock * Math.sin(t * 1.7 + o.i), 0, rock * Math.cos(t * 1.3 + o.i * 2)))); } },
    // into the list of a torn room: for each thing its place and how it is turned
    write(to) { list.forEach((o, i) => { to[i * 2].set(...o.p, 0); to[i * 2 + 1].copy(o.q); }); } };
}
