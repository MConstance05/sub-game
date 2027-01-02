// How a submarine comes apart, which depends on what sank it and where it was hit:
//   torpedo    the blast lifts the hull and breaks its back at the hit; near the bow the weapons go up too,
//              near the stern the tail comes away
//   missile    the hull is smashed in from above, the middle is blown out and the sail torn off
//   flooding   it stays in one piece, goes down by the flooded end, and its bulkheads give way
//   collision  the bow is stove in and it goes down nose first
// The crushing of a hull below its limit is in stage.js.
import * as THREE from 'three';
import { bendAt } from './hull.js';
import { createSubmarine, createSail, looseEnds, looseKey } from './boat.js';

const rand = (a, b) => a + Math.random() * (b - a);
const LAST = 60; // seconds a wreck stays

export function createBreakup(stage) {
  const { scene, terrain } = stage, fx = () => stage.effects;
  let wrecks = [];
  const tmp = new THREE.Vector3(), axis = new THREE.Vector3(), turn = new THREE.Quaternion();

  function boat(w) { const o = createSubmarine(); o.userData.hurt(w.e.sc, w.e.dt, w.e.xp); return o; }
  // A piece turns about its own middle. (from, to) are places along the hull of the boat it came from.
  function piece(w, o, middle, motion, ends = []) {
    const g = new THREE.Group();
    o.position.set(0, 0, -middle); o.rotation.set(0, 0, 0); g.add(o); scene.add(g);
    g.quaternion.copy(w.turn);
    g.position.set(0, 0, middle).applyQuaternion(w.turn).add(w.at);
    const p = { g, o, v: new THREE.Vector3(), w: new THREE.Vector3(), sink: 8, burn: 1, ends: ends.map((z) => z - middle), size: 40, ...motion };
    p.v.applyQuaternion(w.turn);
    if (motion.lift) g.position.y += motion.lift;
    if (motion.tilt) g.quaternion.multiply(turn.setFromAxisAngle(axis.set(1, 0, 0), motion.tilt));
    w.pieces.push(p);
    return p;
  }
  // What the water that was already in it does to a piece that reaches from a to b: a full one goes down faster than one with air in it, and by its heavier end. e.wa: [from, to, how full], only boats with rooms that fill send it
  function laden(w, p, a, b) { let all = 0, full = 0, lean = 0; for (const [from, to, share] of w.e.wa ?? []) { const l = Math.min(to, b) - Math.max(from, a); if (l > 0) { full += l * share; lean += l * share * ((Math.min(to, b) + Math.max(from, a)) / 2 - (a + b) / 2); } } all = Math.max(1, b - a); p.sink *= 0.85 + 0.6 * Math.min(1, full / all); p.w.x += Math.max(-0.12, Math.min(0.12, (lean / (all * all)) * 0.9)); }
  // The pieces are made one a frame while the hull still bends, because all at once would hold up the picture
  function prepare(w, cuts) {
    w.fine = !!w.o?.userData.readyEnd; /* its strips are still there, so what flies off is small */ for (const z of cuts) for (const s of [1, -1]) if (Math.abs(z) < 50) w.o?.userData.askEnd?.(z, s); // made beside the page, where that is possible
    for (const z of cuts) { w.ahead.push(() => w.spare.push(boat(w))); for (const s of [1, -1]) if (Math.abs(z) < 50) w.ahead.push(function end() { const u = w.o?.userData; if (u?.askEnd?.(z, s)) w.ahead.push(end); else if (u?.readyEnd) u.readyEnd(z, s); else w.loose.set(looseKey(z, s), looseEnds(z, s)); }); }
  }
  function split(w, cuts, motions, sailToo = true) {
    scene.remove(w.o);
    const [z0, amount] = w.bend; // each piece carries on from the angle the bending hull had reached
    const edges = [-99, ...cuts, 99];
    for (let i = 0; i < edges.length - 1; i++) {
      const o = i ? w.spare.shift() ?? boat(w) : w.o, from = edges[i], to = edges[i + 1];
      o.userData.bend(0, 0); o.userData.slice(from, to, sailToo, w.loose);
      const p = piece(w, o, (Math.max(from, -52) + Math.min(to, 52)) / 2, { lift: bendAt((Math.max(from, -52) + Math.min(to, 52)) / 2, z0, amount), tilt: i === 0 ? -amount : i === edges.length - 2 ? amount : 0, size: (Math.min(to, 52) - Math.max(from, -52)) / 2, ...motions[i] }, [from, to].filter((z) => Math.abs(z) < 90)); if (w.e.wa) laden(w, p, Math.max(from, -52), Math.min(to, 52));
    }
    w.o = null; w.ahead = []; for (const o of w.spare) o.userData.dispose(); w.spare = [];
  }
  const local = (w, x, y, z) => tmp.set(x, y, z).applyQuaternion(w.turn).add(w.at);
  function burstAt(w, z, size = 1) { // air, oil and wreckage out of a break
    const p = local(w, 0, 0, z).clone(), f = fx();
    if (p.y < -2) {
      f.burst('bubble', 300 * size, p.x, p.y, p.z, 34, 2.4, 6, { growth: 0.9, up: 14, alpha: 0.85, spread: 6 });
      f.burst('pocket', 22 * size, p.x, p.y, p.z, 12, 4, 4.5, { growth: 0.6, up: 8, alpha: 0.9, spread: 7 });
      f.burst('cloud', 46 * size, p.x, p.y, p.z, 20, 10, 5, { growth: 1.9, up: 4, alpha: 0.3, spread: 5 });
    } else f.burst('smoke', 60 * size, p.x, p.y + 4, p.z, 15, 8, 5, { growth: 2.4, up: 9, alpha: 0.6, spread: 5 });
    if (p.y < -2) f.emit('glow', p.x, p.y, p.z, 0, 0, 0, 22 * size, 0.14, 0.6, 0.9); else f.burst('fire', 24 * size, p.x, p.y, p.z, 13, 8, 0.6, { growth: 1.3, spread: 4 });
    stage.scatter(p, Math.round(22 * size), w.fine ? 1.1 : 2.7, null, 26);
  }

  // Each plan is a list of [seconds, what happens]
  const PLANS = {
    torpedo(w) {
      const z = w.z, bow = z < -24, stern = z > 19, cut = bow ? Math.max(z, -38) + 4 : z;
      w.bend = [cut, 0.17, 0.5]; prepare(w, [cut]);
      const plan = [[0.5, () => {
        burstAt(w, cut, 1.2); stage.shakeFrom(w.at, 1.5);
        split(w, [cut], bow
          ? [{ v: new THREE.Vector3(0, -1, -7), w: new THREE.Vector3(-0.3, 0.1, 0.35), sink: 13 }, { v: new THREE.Vector3(0, 0, 1), w: new THREE.Vector3(-0.16, 0, 0.05), sink: 8 }]
          : stern
            ? [{ v: new THREE.Vector3(0, 0, -3), w: new THREE.Vector3(0.17, 0, -0.06), sink: 8 }, { v: new THREE.Vector3(1, -1, 8), w: new THREE.Vector3(0.34, 0.12, 0.6), sink: 14 }]
            : [{ v: new THREE.Vector3(0, 0, -2.5), w: new THREE.Vector3(0.24, 0.02, 0.09), sink: 9 }, { v: new THREE.Vector3(0, 0, 2.5), w: new THREE.Vector3(-0.27, 0.03, -0.12), sink: 10 }]);
      }]];
      if (bow) plan.push([1.5, () => { // the torpedoes in the bow go off
        const p = w.pieces.shift(), c = p.g.position;
        fx().explosion(c.x, c.y, c.z, 'missile'); stage.shakeFrom(c, 2.6); stage.onBlast?.(c, 1);
        stage.scatter(c, 46, 3.6, null, 48);
        scene.remove(p.g); p.o.userData.dispose();
        w.pieces[0].v.addScaledVector(tmp.set(0, 0, 1).applyQuaternion(w.turn), 7); w.pieces[0].w.x -= 0.12;
      }]);
      else plan.push([1.7, () => { const p = w.pieces[stern ? 0 : Math.random() < 0.5 ? 0 : 1]; thump(p, 0.8); }], [3.4, () => thump(w.pieces.at(-1), 0.5)]);
      return plan;
    },
    missile(w) {
      const z = Math.min(26, Math.max(-28, w.z)), a = z - 9, b = z + 9;
      w.bend = [z, -0.2, 0.34]; prepare(w, [a, b]); w.ahead.push(() => { w.sail = createSail(); });
      return [[0.34, () => {
        burstAt(w, a, 0.9); burstAt(w, b, 0.9); stage.shakeFrom(w.at, 2.2);
        split(w, [a, b], [
          { v: new THREE.Vector3(0, 1, -5), w: new THREE.Vector3(-0.3, 0.05, 0.14), sink: 9 },
          { v: new THREE.Vector3(rand(-3, 3), -7, 0), w: new THREE.Vector3(0.45, 0.3, 0.7), sink: 15, crush: 0.42, burn: 1.6 },
          { v: new THREE.Vector3(0, 1, 5), w: new THREE.Vector3(0.32, -0.05, -0.16), sink: 10 },
        ], false);
        const sail = w.sail ?? createSail(), side = Math.random() < 0.5 ? -1 : 1, at = local(w, 0, 9, -14.5);
        scene.add(sail); sail.position.copy(at); sail.quaternion.copy(w.turn);
        w.pieces.push({ g: sail, o: null, v: new THREE.Vector3(side * 11, 9, -2).applyQuaternion(w.turn), w: new THREE.Vector3(0.5, 0.2, -side * 1.3), sink: 11, burn: 0, ends: [], size: 5 });
      }], [1.3, () => thump(w.pieces[2], 1)], [2.4, () => thump(w.pieces[0], 0.7)]];
    },
    icbm(w) { return PLANS.missile(w); },
    orbital(w) { // the shock front crushes it from outside, and then its own weapons go off
      const plan = PLANS.missile(w), split = plan[0][1];
      plan[0][1] = () => { split(); fx().explosion(w.at.x, w.at.y, w.at.z, 'missile'); stage.onBlast?.(w.at, 1); };
      return plan;
    },
    flooding(w) {
      const down = w.z < 0 ? -1 : 1; // the end that goes first
      const plan = [[0.01, () => {
        const o = w.o; scene.remove(o); w.o = null;
        piece(w, o, 0, { v: new THREE.Vector3(0, 0, -w.speed * 0.6), w: new THREE.Vector3(down * 0.075, 0, down * 0.045), sink: 9, burn: 0, size: 52, vents: true });
      }]];
      for (const [t, z] of [[1.6, 30], [2.9, 12], [4.1, -6], [5.2, -26]]) plan.push([t, () => { const p = w.pieces[0]; vent(p, down * z, 1); stage.shakeFrom(p.g.position, 0.7); }]);
      plan.push([4.6, () => { w.pieces[0].crush = 0.34; stage.onBlast?.(w.pieces[0].g.position, 0.35); }]);
      return plan;
    },
    collision(w) {
      return [[0.01, () => {
        w.e.sc = [...(w.e.sc ?? []), [-42, 0.9, 6.5], [-42, -1.1, 6], [-38, 2.6, 5]].slice(-6);
        const o = w.o; scene.remove(o); w.o = null; o.userData.hurt(w.e.sc, w.e.dt, w.e.xp);
        piece(w, o, 0, { v: new THREE.Vector3(0, 0, -w.speed * 0.3), w: new THREE.Vector3(-0.1, 0, 0.05), sink: 9, burn: 0.3, size: 52, vents: true });
        burstAt(w, -44, 0.8);
      }], [2.2, () => vent(w.pieces[0], -20, 1)], [3.8, () => vent(w.pieces[0], 0, 0.8)]];
    },
  };
  PLANS.grounding = PLANS.collision;
  PLANS.abandoned = PLANS.flooding;
  PLANS.deep = PLANS.nuketorp = PLANS.orbital; PLANS.tide = PLANS.collision;
  for (const k of ['mine', 'rocket', 'hellfire', 'gun']) PLANS[k] = PLANS.torpedo;

  // A bulkhead or tank giving way inside a piece
  function thump(p, k) {
    if (!p) return;
    const c = p.g.localToWorld(tmp.set(0, 1, (p.ends[0] ?? 0) * 0.7)).clone(), f = fx();
    if (c.y < -2) { f.burst('cloud', 30 * k, c.x, c.y, c.z, 16, 8, 3.5, { growth: 1.8, up: 6, alpha: 0.3, spread: 4 }); f.burst('bubble', 260 * k, c.x, c.y, c.z, 30, 2, 5, { up: 14, alpha: 0.7, spread: 5 }); }
    if (c.y < -2) f.emit('glow', c.x, c.y, c.z, 0, 0, 0, 16 * k, 0.14, 0.6, 0.8); else f.burst('fire', 22 * k, c.x, c.y, c.z, 12, 7 * k, 0.6, { growth: 1.4, spread: 3 });
    f.flash(c.x, c.y, c.z, 4200 * k, 0.4, c.y < -2 ? 0xdff2ff : 0xffd9a0); p.burn = Math.max(p.burn, 1.4 * k);
    p.w.x += rand(-0.08, 0.08); p.w.z += rand(-0.14, 0.14);
    stage.scatter(c, Math.round(9 * k), 2, null, 18); stage.shakeFrom(c, 0.9 * k); stage.onBlast?.(c, 0.45 * k);
  }
  function vent(p, z, k) { // trapped air bursting out along the deck
    if (!p) return;
    for (let i = 0; i < 260 * k; i++) { const c = p.g.localToWorld(tmp.set(rand(-4, 4), rand(4, 7), z + rand(-11, 11))); fx().emit(c.y > 0 ? 'spray' : 'bubble', c.x, c.y, c.z, rand(-8, 8), rand(1, 34), rand(-8, 8), rand(0.5, 3), rand(3, 6), 0.7, 0.75); }
  }

  function move(p, w, dt) {
    const g = p.g, wet = g.position.y < 1, drag = Math.exp(-dt * (wet ? 0.32 : 0.05));
    p.v.x *= drag; p.v.z *= drag;
    p.v.y = wet ? -p.sink + (p.v.y + p.sink) * Math.exp(-dt * 0.42) : p.v.y - 9.8 * dt;
    if (!p.rest) {
      g.position.addScaledVector(p.v, dt);
      const spin = p.w.length();
      if (spin > 1e-4) g.quaternion.multiply(turn.setFromAxisAngle(axis.copy(p.w).divideScalar(spin), spin * dt * Math.exp(-w.t * 0.13)));
      const floor = terrain.heightAt(g.position.x, g.position.z) + Math.min(5, p.size);
      if (g.position.y < floor) { // it settles in a cloud of mud
        g.position.y = floor; p.rest = true;
        fx().burst('cloud', 70, g.position.x, floor - 4, g.position.z, 13, 12, 7, { growth: 2, up: 5, alpha: 0.4, spread: p.size * 0.6 });
        stage.onBlast?.(g.position, 0.25);
      }
    }
    if (p.crush && p.o) { p.squash = Math.min(p.crush, (p.squash ?? 0) + dt * p.crush * 1.4); p.o.userData.crush(p.squash); }
    p.burn *= Math.exp(-dt * (wet ? 0.34 : 0.1));
    p.o?.userData.burn(p.burn * (wet ? 0.35 : 1) * (0.8 + 0.2 * Math.sin(w.t * 31)));
    if (w.t > 30) return;
    const calm = Math.exp(-w.t * 0.08), f = fx();
    for (const z of p.ends) for (let n = dt * 85 * calm; Math.random() < n; n--) {
      const c = g.localToWorld(tmp.set(rand(-4, 4), rand(-3, 4), z));
      if (c.y < -1) f.emit('bubble', c.x, c.y, c.z, rand(-2, 2), rand(2, 7), rand(-2, 2), rand(0.6, 2.6), rand(3, 7), 0.9, 0.8);
      if (c.y < -1 && Math.random() < 0.05) f.emit('pocket', c.x, c.y, c.z, rand(-2, 2), rand(1, 5), rand(-2, 2), rand(1.8, 5), rand(3, 5), 0.5, 0.9);
      else if (c.y > -1 && Math.random() < 0.3) f.emit(Math.random() < 0.3 ? 'fire' : 'smoke', c.x, c.y + 1, c.z, rand(-2, 2), rand(3, 8), rand(-2, 2), rand(2, 4), rand(2, 5), 2.5, 0.5);
    }
    if (p.ends.length || p.vents) for (let n = dt * (p.vents ? 150 : 24) * calm; Math.random() < n; n--) { const c = g.localToWorld(tmp.set(rand(-3, 3), 4, rand(-p.size, p.size))); if (c.y < -1) f.emit('bubble', c.x, c.y, c.z, rand(-1, 1), rand(2, 6), rand(-1, 1), rand(0.4, 1.8), rand(3, 6), 0.6, 0.6); }
  }

  return {
    // e: where the boat was, its angles, its hits, and what sank it (k)
    start(e) {
      const o = createSubmarine(); o.userData.hurt(e.sc, e.dt, e.xp);
      const w = { e: { ...e }, o, t: 0, pieces: [], ahead: [], spare: [], loose: new Map(), speed: e.v ?? 4, z: e.sc?.at(-1)?.[0] ?? -4, at: new THREE.Vector3(e.x, e.y, e.z), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(e.p ?? 0, -(e.h ?? 0), -(e.r ?? 0), 'YXZ')) };
      o.position.copy(w.at); o.quaternion.copy(w.turn); scene.add(o);
      w.plan = (PLANS[e.k] ?? PLANS.flooding)(w);
      wrecks.push(w);
      return w;
    },
    update(dt) {
      wrecks = wrecks.filter((w) => {
        w.t += dt; if (w.begun) w.ahead.shift()?.(); else w.begun = true; // not in the frame that made the wreck itself
        if (w.o && w.bend) { const [z, amount, time] = w.bend, k = Math.min(1, w.t / time); w.o.userData.bend(z, amount * k * k); w.o.position.y = w.at.y + Math.sign(amount) * 3.5 * Math.sin(k * 1.57); }
        while (w.plan.length && w.t >= w.plan[0][0]) { if (w.bend && w.o) w.at.y = w.o.position.y; w.plan.shift()[1](); }
        for (const p of w.pieces) move(p, w, dt);
        if (w.t < LAST) return true;
        remove(w);
        return false;
      });
    },
    clear() { wrecks.forEach(remove); wrecks = []; },
    pieces() { return wrecks.flatMap((w) => w.pieces.map((p) => ({ o: p.o, age: w.t, squash: p.squash ?? 0 }))); }, // for whoever shows what is inside of them
    middle(w, out) { // where a camera should look
      if (!w.pieces.length) return out.copy(w.at);
      out.set(0, 0, 0); let n = 0;
      for (const p of w.pieces) if (p.o) { out.add(p.g.position); n++; }
      return n ? out.divideScalar(n) : out.copy(w.at);
    },
  };
  function remove(w) { w.ahead = []; for (const o of w.spare) o.userData.dispose(); w.spare = []; if (w.o) { scene.remove(w.o); w.o.userData.dispose(); } for (const p of w.pieces) { scene.remove(p.g); p.o?.userData.dispose(); } }
}
