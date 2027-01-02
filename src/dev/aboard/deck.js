// Going out on deck, joined to the picture: where the rules (topside.js, hatches.js) meet the boat as it is drawn, its rooms and the sea. Whoever stands outside sees the game's own world with the
// boat's rooms through the open hatch, and whoever stands inside sees their room with the world through it. Both are drawn in full, each where it belongs, only while somebody can look through.
import * as THREE from 'three';
import { waveHeight } from '../../view/water.js';
import next from '../boats/next.js';
import { aimed, gaze, others } from './targets.js';
import { createTopside } from './topside.js';
import { LEVELS, SAILDOOR, TRUNKS, asideOf, inSwing, swung } from './hatches.js';
import { openState } from '../damage/read.js';
import { OUTWAYS, beside, windowOf, zoneAt } from './zones.js';
import { canTriangles } from './deckshape.js';

// The edge of a hatch in the deck down to the seat of its lid, [radius, height], as tools/boat/model/hull.py (people) builds it. It belongs to the hull, so nothing of the rooms may cover it: seen at a slant one looks over it into the trunk
const SEAT = [[0.68, 0], [0.68, -0.17], [0.61, -0.17]];
const FOOT = { lens: 0.25, aside: 0.15 }, DRY = { dry: true }; // whose eyes look at the sea (waterline.js): the glass of the game's camera is 2.4 m away, and its picture from under the water is taken half a metre under it, which for somebody on deck is inside the boat
const DOGS = Math.PI / 10; // how far the ring with the claws turns before a lower lid is free (tools/boat/model/lids.py, LOOSE)
const LIDS = { fore: 'hatch.fore', aft: 'hatch.aft', door: 'saildoor' }, FAR = 30, NEAR = 0.12, CLEAR = 0.02, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Cuts a camera's picture off at a plane instead of at its near side: nothing on the inner side of it is drawn. at: a point of the plane, n: its direction, away from the camera, both in the world. Gives way where the eye has come too close to it, so that depth keeps its steps */
export function cutAt(c, at, n, least = 0.06) {
  const d = (at.x - c.position.x) * n.x + (at.y - c.position.y) * n.y + (at.z - c.position.z) * n.z, q = new THREE.Vector4(), v = new THREE.Vector3().copy(n).transformDirection(c.matrixWorldInverse.copy(c.matrixWorld).invert()), e = c.projectionMatrix.elements; if (d < 1e-3) return false;
  q.set(v.x, v.y, v.z, -Math.max(least, d)); const k = new THREE.Vector4((Math.sign(q.x) + e[8]) / e[0], (Math.sign(q.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]), s = 2 / q.dot(k); if (!(s > 0)) return false; // the far corner lies on the inner side: one looks along the plane, or away from it
  e[2] = q.x * s; e[6] = q.y * s; e[10] = q.z * s + 1; e[14] = q.w * s; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); return true;
}
const about = (o, a) => { const [x, y, z] = o.pivot; return new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...o.axis), a)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)); };
// The holes between inside and outside: { id, name of the hatch, p: outline, n: the way out, lid: [pivot, axis, angle, size, middle while shut] }
const ring = (k, r = 0.685, n = 32) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * r, LEVELS.deck - 0.01, TRUNKS[k].at[1] + Math.cos((i / n) * Math.PI * 2) * r]);
function holes(shape) {
  const [, y0, z] = SAILDOOR.at, w = 0.34, h = 1.66, c = 0.15, skin = (q, y) => [shape.sailHalf(q, y - LEVELS.deck) + 0.005, y, q], door = []; for (const [cz, cy, a] of [[w - c, h - c, 0], [c - w, h - c, 90], [c - w, c, 180], [w - c, c, 270]]) for (let i = 0; i <= 5; i++) { const q = ((a + i * 18) * Math.PI) / 180; door.push(skin(z + cz + Math.cos(q) * c, y0 + cy + Math.sin(q) * c)); }
  const out = [], [bx, bz] = TRUNKS.sail.at, e = 0.33, y = LEVELS.bridge + 0.012;
  for (const k of ['fore', 'aft']) out.push({ id: k, hatch: `hatch.${k}.top`, zone: `trunk.${k}`, p: ring(k), n: [0, 1, 0], rim: k, lid: { at: [0, LEVELS.deck, TRUNKS[k].at[1] + 0.692], axis: [1, 0, 0], angle: 1.75, size: [1.3, 0.1, 1.3], mid: [0, 0.05, -0.692] } });
  out.push({ id: 'door', hatch: SAILDOOR.id, zone: 'sail', p: door, n: [1, 0, 0], lid: { at: [1.43, y0 + h / 2, z - 0.56], axis: [0, -1, 0], angle: -1.9, size: [0.08, h, 0.7], mid: [0, 0, 0.56] } });
  out.push({ id: 'flap', hatch: null, zone: 'sail', p: [[bx - e, y, bz - e], [bx + e, y, bz - e], [bx + e, y, bz + e], [bx - e, y, bz + e]], n: [0, 1, 0] }); return out;
}

// env: { stage, pose: () => the drawn model of this boat or null, speed: () => m/s, act(id, open), say(text, how), push: () => what throws people about, blocks: () => lids that stand open }
export function createDeck(ship, env) {
  const { who } = ship, top = createTopside(next, { height: who.height }), { hatches } = top, gaps = holes(top.shape), M = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), N = new THREE.Vector3(), pose = { x: 0, y: -99, z: 0, h: 0, p: 0, r: 0 }; let level = 0, flap = 0, model = null, was = null;
  let hung = 0, hungAt = 0, aside = null;
  // Whoever stands where the lower lid is about to swing takes a few steps back from it by themselves, while the wheel turns. Their own keys go on working
  const stepAside = (dt) => {
    const k = !top.where && !who.post && !who.climb && Object.keys(TRUNKS).find((q) => hatches.swing(q).moves && inSwing(q, who.at)); if (!k) { aside = null; return; }
    if (aside?.k !== k) aside = { k, to: asideOf(k, who.at, who.stops) }; if (!aside.to) return; const dx = aside.to[0] - who.at[0], dz = aside.to[2] - who.at[2], l = Math.hypot(dx, dz), go = Math.min(l, 1.7 * dt); if (l < 0.02) { aside = null; return; }
    const q = [who.at[0] + (dx / l) * go, who.at[1], who.at[2] + (dz / l) * go]; if (who.stops(...q)) { aside = null; return; } who.at[0] = q[0]; who.at[2] = q[2];
  };
  const fixed = (t) => !t.door || ['jammed open', 'torn'].includes(openState(ship.state.me, `door.${t.door}`)), doorBy = (t) => (fixed(t) ? 0 : who.doors.get(t.door)?.open) || 0; // a door that swings where the ladder comes down, unless it will never swing again
  // Out here no room is drawn until a hatch stands open. What lies under the nearest one is fetched and made ready before that, bit by bit, or somebody quick on the ladder would climb down into the dark
  const under = () => { if (!ship.renderer || !top.at) return; const k = Object.keys(TRUNKS).reduce((a, b) => (Math.abs(TRUNKS[b].at[1] - top.at[2]) < Math.abs(TRUNKS[a].at[1] - top.at[2]) ? b : a)), t = `trunk.${k}`; ship.rooms.ready(ship.renderer, [t, ...beside(ship.rooms.portals, t)].filter((id) => id !== 'sail' && ship.rooms.finished(id))); };
  const close = (k) => { const t = TRUNKS[k], n = ([x, y, z]) => Math.hypot(x - t.at[0], z - t.at[1]) < 3 && y > t.foot - 0.5; return n(top.where && top.where !== 'swim' ? top.at : who.at) || !!env.about?.(n); };
  ship.ways.bars = (door) => Object.entries(TRUNKS).some(([k, t]) => t.door === door && hatches.ladders[k].bars); ship.ways.used = (door) => Object.entries(TRUNKS).some(([k, t]) => t.door === door && hatches.held(k));
  const sea = (x, z) => waveHeight(x, z, env.stage.time), shut = { ahead: 0, side: 0 };
  // ---- the mask: nothing of the rooms is drawn but through the hole, and not through its lid
  const mask = new THREE.Scene(), flat = { colorWrite: false, depthWrite: true, side: THREE.DoubleSide }, all = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ ...flat, depthFunc: THREE.AlwaysDepth, vertexShader: 'void main() { gl_Position = vec4(position.xy, -1.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }));
  const open = new THREE.ShaderMaterial({ ...flat, depthFunc: THREE.AlwaysDepth, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }), plain = new THREE.ShaderMaterial({ ...flat, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' });
  // A trunk hangs lower than the ceiling round it. So that it is seen only through its hatches, a can that nobody sees stands round it: drawn after the other rooms and before the trunk, it keeps the place for what is there already
  const shell = new THREE.ShaderMaterial({ colorWrite: false, depthWrite: true, side: THREE.FrontSide, vertexShader: plain.vertexShader, fragmentShader: plain.fragmentShader });
  const cans = Object.entries(OUTWAYS).map(([k, [z, , low, top]]) => { const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(canTriangles(k, z, low, top), 3)); return { zone: `trunk.${k}`, q, on: null }; });
  const wrap = () => { for (const c of cans) { const r = ship.rooms.room(c.zone); if (!r || c.on === r) continue; c.on = r; const g = new THREE.Group(), m = new THREE.Mesh(c.q, shell); m.frustumCulled = false; g.renderOrder = 1; g.add(m); r.group.renderOrder = 2; r.group.add(g); const end = r.dispose; r.dispose = () => { g.removeFromParent(); end.call(r); }; /* shape and program stay for the next time */ } };
  const put = (m, order) => { m.frustumCulled = false; m.renderOrder = order; mask.add(m); return m; }; put(all, 0);
  for (const g of gaps) { const q = new THREE.BufferGeometry(), n = g.p.length, mid = [0, 1, 2].map((i) => g.p.reduce((m, v) => m + v[i], 0) / n); g.mid = mid; /* the way the outline itself faces: the side of the sail leans */ const A = new THREE.Vector3(), B = new THREE.Vector3(); g.face = new THREE.Vector3(); g.p.forEach((v, i) => g.face.add(A.set(...v).sub(B.set(...mid)).cross(new THREE.Vector3(...g.p[(i + 1) % n]).sub(B)))); g.face.normalize(); if (g.face.dot(A.set(...g.n)) < 0) g.face.negate(); q.setAttribute('position', new THREE.Float32BufferAttribute([...g.p.flat(), ...mid], 3)); q.setIndex(g.p.flatMap((_, i) => [i, (i + 1) % n, n])); g.mesh = put(new THREE.Mesh(q, open), 1); if (g.lid) { g.leaf = put(new THREE.Mesh(new THREE.BoxGeometry(...g.lid.size).translate(...g.lid.mid), plain), 2); g.leaf.position.set(...g.lid.at); } if (g.rim) { g.edge = put(new THREE.Mesh(new THREE.LatheGeometry(SEAT.map(([r, y]) => new THREE.Vector2(r, y)), 64), plain), 2); g.edge.position.set(0, LEVELS.deck, TRUNKS[g.rim].at[1]); } }
  const openOf = (g) => (g.hatch ? hatches.open(g.hatch) : flap), ahead = (g, e) => (e[0] - g.mid[0]) * g.n[0] + (e[1] - g.mid[1]) * g.n[1] + (e[2] - g.mid[2]) * g.n[2];
  const sight = () => gaze(who.yaw - (top.where === 'swim' ? pose.h : 0), who.pitch); // in the water one's compass is the world's
  const eyeAt = () => [top.at[0], top.at[1] + top.eye, top.at[2]];
  // In a trunk, or behind the skin of the sail: then the rooms are what is round one, otherwise the world
  const within = ([x, y, z]) => (y < LEVELS.deck - 0.01 && y > 2 && ['fore', 'aft'].some((k) => Math.hypot(x, z - TRUNKS[k].at[1]) < 0.7)) || (Math.abs(x) < top.shape.sailHalf(z, y - LEVELS.deck) && y < LEVELS.bridge + 0.012) || y < 5.2;
  const me = {
    top, hatches, gaps, flying: false, get active() { return !!top.where; }, get outdoors() { return !!top.where && (top.where === 'swim' || !within(eyeAt())); }, get zone() { return top.where ? (me.outdoors ? 'deck' : zoneAt(...eyeAt())?.id ?? null) : null; },
    // E, out here
    near() { return top.where ? aimed(top.targets(env.act), eyeAt(), sight(), { wide: 24 }) : null; }, beside(one) { const l = top.targets(env.act); return others(l, eyeAt(), sight(), l.find((o) => o.id === one?.id), 100); },
    // What there is to touch from the room under a trunk
    below() {
      const out = []; for (const [k, t] of Object.entries(TRUNKS)) { if (Math.abs(who.at[1] - t.foot) > 0.1 || Math.hypot(who.at[0] - t.at[0], who.at[2] - t.at[1]) > 1.3) continue; const id = `hatch.${k}.low`, h = hatches.get(id), waits = hatches.swing(k).waits, no = h.want ? (hatches.held(k) ? 'somebody' : hatches.refuses(id, false, top.busy)) : hatches.refuses(id, true, top.busy), upper = hatches.get(`hatch.${k}.top`), whole = upper.head <= 0, open = !h.want || (whole && !upper.want && !hatches.refuses(upper.id, true, top.busy)); /* the upper one still shut under a dry sky: the same press opens that as well */ out.push({ id, kind: 'hatch', at: [t.at[0], t.low - 0.06, t.at[1]], r: 0.42, reach: 2.2, name: `${open ? 'open' : 'shut'} the ${whole ? 'way out' : 'lower hatch'}: ${t.name}${whole || !open ? '' : top.washed(upper) ? '. The bow throws water over the upper one, slow down to go out' : '. The sea is over the upper one'}`, off: waits ? 'The lid waits: somebody stands where it swings' : no && !(open && h.want) ? me.why(no) : undefined, use: () => env.act(`way.${k}`, open) }); if (hatches.passable(id)) out.push({ id: `out.${k}`, kind: 'ladder', at: [t.at[0], t.foot + 1.75, t.at[1] - 0.25], box: [0.24, 0.35, 0.12], rank: 2, name: `climb up: ${t.name}`, off: hatches.ladders[k].v < 0.95 ? (hatches.ladders[k].door ? me.why('door') : 'The ladder is coming down') : undefined, use: () => { top.enter(k, who.at, who.yaw); } }); } return out;
    },
    why: null,
    /** The pose of the boat as it was drawn last */
    place() { const o = (model = env.pose()); if (!o) return null; Object.assign(pose, { x: o.position.x, y: o.position.y, z: o.position.z, p: o.rotation.x, h: -o.rotation.y, r: -o.rotation.z }); return pose; },
    // Once for each picture, also while nobody is out: the hatches move. keys: what is held down
    step(dt, keys) {
      const now = { pose: me.place(), sea, speed: env.speed(), push: env.push?.(), blocks: env.blocks?.() }; if (!now.pose) return; hung = top.way && Math.abs(top.at[1] - hungAt) < 0.02 ? hung + dt : 0; hungAt = top.at[1]; if (top.way && !(top.hurry && hung > 8)) hatches.hold(top.way, 'me', top.past); else hatches.release('me'); /* who only hangs there while she goes down holds nothing open */ hatches.step(dt, top.over, (id) => top.busy(id) || env.busy?.(id), (k) => (!top.where && !who.climb && inSwing(k, who.at)) || !!env.under?.(k), !!env.hurry?.()); stepAside(dt); hatches.stepLadders(dt, { door: (k) => doorBy(TRUNKS[k]), near: close }); const on = (...l) => l.some((k) => keys?.has(k)); top.hold(on('Space', 'KeyC'));
      top.hurry = !!env.hurry?.(); if (!top.where) top.step(0, shut, now); else {
        const swam = top.where === 'swim'; who.yaw += top.turned; top.turned = 0; top.yaw = who.yaw; // (out of the water one looks by the boat again)
        const at = top.where; top.step(dt, { ahead: (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0), side: (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0), run: on('ShiftLeft', 'ShiftRight') }, now); who.yaw = top.yaw; if (top.where === 'ladder' && top.going && at === 'ladder') who.yaw += turn(-who.yaw) * (1 - Math.exp(-dt * 3.5)); // one turns to the rungs
        if (top.where === 'swim' && !swam) env.say('You are in the sea. Swim to the side of the boat and climb up', 'bad');
        if (top.where === 'below') { const q = top.leave(); who.at = q.at; who.yaw = q.yaw; } else if (top.where === 'lost') { me.home(); env.say('You were lost at sea. You go on as another of the crew', 'bad'); } else { who.at = [...top.at]; who.speed = top.speed; }
      }
      const up = (top.where === 'ladder' && top.trunk === 'sail' && top.at[1] > LEVELS.bridge - 2.4) || !!env.about?.((at, p) => p?.hold === 'sail' && at[1] > LEVELS.bridge - 2.4) /* anybody else on that ladder */; flap += ((up ? 1 : 0) - flap) * (1 - Math.exp(-dt * 6)); if (!up && flap < 0.03) flap = 0;
      const l = {}; for (const k of ['fore', 'aft']) { const v = hatches.open(`hatch.${k}.top`); if (v > 0) l[LIDS[k]] = v; } const d = hatches.open(SAILDOOR.id); if (d > 0) l.saildoor = d; model?.userData.ways?.(l, !me.outdoors); me.move();
    },
    /** Back in the control room, from wherever one is */
    home() { if (!top.where) return; top.leave(); who.at = [0.95, 2.9, -13.6]; who.climb = null; },
    // The lids in the rooms (tools/boat/model/trunks.py)
    move() {
      wrap();
      const turnIt = (zone, id, v, away = false) => { const r = ship.rooms.room(zone), o = r?.movers.get(id); if (o) r.move(id, v * (o.turn ?? 0), 0, null, away); };
      // A wheel goes round on its lid, and with it
      const spin = (zone, id, lid, v, away = false, by = 4.2) => { const r = ship.rooms.room(zone), o = r?.movers.get(id), l = r?.movers.get(lid); if (!o || !l) return; const key = away ? 'away' : v; if (o.was === key) return; o.was = key; if (away) { r.pose(id, null, true); return; } if (v === 0) { r.pose(id, null); return; } r.pose(id, about(l, swung(v) * l.turn).multiply(about(o, Math.min(1, v / 0.3) * by))); };
      for (const [k, t] of Object.entries(TRUNKS)) {
        const low = hatches.get(`hatch.${k}.low`), up = hatches.get(`hatch.${k}.top`); for (const [zone, h] of [[t.into, low], [t.own, low], [t.own, up], ...(k === 'sail' ? [['sail', up]] : [])]) { const away = (me.outdoors && h === up && k !== 'sail') || (h === low && zone === t.own && swung(h.v) > 0); /* from the deck one sees the lid of the hull itself, and the lower lid hangs in the room as soon as it moves */ turnIt(zone, h.id, swung(h.v), away); spin(zone, h.id.replace('hatch', 'wheel'), h.id, h.v, away); if (h === low) spin(zone, `dogs.${k}.low`, h.id, h.v, away, DOGS); }
        turnIt(t.into, `collar.${k}`, 0, who.at[1] + who.height * 0.9 > t.low); /* the outside of the collar, its hinge, signs and lamp reach higher than the floor of the trunk: nobody in there sees them */ const down = hatches.ladders[k].v; ship.rooms.room(t.into)?.move(`ladder.${k}`, 0, (1 - down) * 1.5, null, down === 0); // the ladder comes down into the room once the lid is out of its way
      }
      turnIt('sail', SAILDOOR.id, hatches.open(SAILDOOR.id)); turnIt('sail', 'flap', flap);
    },
    // ---- the picture
    // The eye out here: the head stays level while the deck moves under it
    look(cam) {
      if (!top.where) { level = 0; return; } const e = eyeAt(); cam.position.x += e[0] - who.at[0]; cam.position.z += e[2] - who.at[2]; cam.position.y += e[1] - (who.at[1] + who.height * 0.936); if (top.where === 'swim') cam.position.y += 0.05 * Math.sin(env.stage.time * 1.7);
      level += ((me.outdoors ? 0.85 : 0) - level) * 0.12; if (level < 0.001 || !model) return; // what the boat leans is taken out of the view
      E.set(who.pitch, -who.yaw, 0); Q.setFromEuler(E); const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.p, 0, -pose.r, 'YXZ')).invert();
      if (top.where === 'swim') { cam.quaternion.setFromEuler(E.set(0, pose.h, 0)).premultiply(tilt).multiply(Q); return; } // in the water the compass counts and the horizon is level, whatever the boat does
      cam.quaternion.slerp(tilt.multiply(Q), level);
    },
    // Where the rooms are looked at from: through an open hatch one sees them as if from just inside it
    seenFrom() { if (!me.outdoors) return null; const g = was; return g ? new THREE.Vector3(...g.mid).addScaledVector(V.set(...g.n), -0.3) : null; },
    // Puts the game's camera at the eye
    world(cam) { const c = env.stage.camera; model.updateMatrixWorld(); M.copy(model.matrixWorld).multiply(cam.matrix.compose(cam.position, cam.quaternion, cam.scale)); M.decompose(c.position, c.quaternion, V); if (c.fov !== cam.fov || c.near !== NEAR) { c.fov = cam.fov; c.near = NEAR; c.updateProjectionMatrix(); } c.updateMatrixWorld(); },
    // Which hole can be looked through now, or null
    through(cam) {
      const e = [cam.position.x, cam.position.y, cam.position.z], out = me.outdoors; cam.updateMatrixWorld(); N.set(0, 0, 0); const m = M.copy(cam.matrixWorld).invert().premultiply(cam.projectionMatrix).elements; let best = null, least = FAR;
      for (const g of gaps) { if (openOf(g) < 0.02) continue; const a = ahead(g, e), d = Math.hypot(...e.map((v, i) => v - g.mid[i])); if (out ? a < -0.02 : a > 0.02 || !(ship.rooms.see.has(g.zone) || zoneAt(...e)?.id === g.zone)) continue; if (d > least) continue; if (d > 0.75) { const w = windowOf(m, g.p); if (!w || w[0] > 1 || w[1] > 1 || w[2] < -1 || w[3] < -1) continue; } best = g; least = d; } return best;
    },
    mask(renderer, cam) { all.visible = me.outdoors; for (const g of gaps) { const on = me.outdoors && g === was; g.mesh.visible = on; if (g.edge) g.edge.visible = on; const real = on && LIDS[g.id] ? model?.userData.leaf?.(LIDS[g.id]) : null; if (real) { g.real ??= put(new THREE.Mesh(real.geometry, plain), 2); g.real.position.copy(real.position); g.real.quaternion.copy(real.quaternion); } if (g.real) g.real.visible = !!real; if (g.leaf) { g.leaf.visible = on && !real; if (on) g.leaf.quaternion.setFromAxisAngle(V.set(...g.lid.axis), g.lid.angle * openOf(g) ** 2 * (3 - 2 * openOf(g))); } } if (me.outdoors) renderer.render(mask, cam); },
    // Draws everything there is to see: draw() the game's picture, paint() the rooms
    render(draw, paint, cam) {
      const out = me.outdoors; was = model ? me.through(cam) : null; ship.over = false; if (!out && !was) { paint(); return; } if (out && !was) under();
      // From inside, all of the hull's own model on this side of the opening is left out, or its recesses, floors and bearings would stand in the view: here are real rooms instead
      me.world(cam); const eye = env.stage.camera; if (!out) cutAt(eye, W.set(...was.mid).addScaledVector(was.face, CLEAR).applyMatrix4(model.matrixWorld), V.copy(was.face).transformDirection(model.matrixWorld)); env.stage.under = false; const line = env.stage.waterline; line.eyes = out ? FOOT : DRY; try { draw(); } finally { line.eyes = null; if (!out) eye.updateProjectionMatrix(); } if (!was) return; ship.over = true; try { paint(); } finally { ship.over = false; }
    },
    // Both ways once, before anybody goes out, so that the graphics card knows all it takes
    rehearse(renderer, cam) { for (const g of gaps) { g.mesh.visible = true; if (g.leaf) g.leaf.visible = true; if (g.edge) g.edge.visible = true; } all.visible = true; renderer.render(mask, cam); const m = new THREE.Mesh(cans[0].q, shell); m.frustumCulled = false; m.onAfterRender = () => { m.visible = false; }; ship.scene.add(m); }, // the shell is drawn once among the rooms, with their lamps: a program belongs to the number of lamps too
    dispose() { for (const g of gaps) { g.mesh.geometry.dispose(); g.leaf?.geometry.dispose(); g.edge?.geometry.dispose(); } all.geometry.dispose(); all.material.dispose(); open.dispose(); plain.dispose(); shell.dispose(); for (const c of cans) c.q.dispose(); },
  };
  return me;
}
