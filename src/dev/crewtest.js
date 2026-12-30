// The detailed crew members at work on a carrier in the real game, beside the people who are there already. Only for developers: a build for them, with ?crewman in the address (main.js).
// Nothing of the game itself is changed, and without that word none of it is even loaded
import * as THREE from 'three';
import * as crewman from '../view/crewman.js';
import { createBody, createActor } from '../view/crewmotion.js';
import { OUTFITS } from '../view/crewwear.js';
import { workpiece } from './workpiece.js';
import { DECK } from '../sim/carrierplan.js';

const GREEN = 'flight deck, green', turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// [x, z, which way, what they do]: in the ship's own directions, beside the jets that stand behind the island. A walk goes from one of its two ends to the other
const ROSTER = [
  [14.2, 22.6, 1.9, 'idle'], [13.4, 24.0, 1.3, 'look'], [15.6, 19.0, 1.57, 'work'], [11.6, 30, 0, [[11.6, 18], [11.6, 30]]], [15.2, 34.5, -0.4, 'thumbs_up'], [14.4, 7.6, 2.6, 'idle'], [10.4, 2, Math.PI, [[10.4, 14], [10.4, 2]]], [16.4, 9.4, 0.4, 'kneel'],
];
const more = (n) => Array.from({ length: n }, (_, i) => [2 + (i % 8) * 1.3, 24 + Math.floor(i / 8) * 1.5, i * 0.9, i % 3 ? 'idle' : 'look']);

export async function start(stage, count = ROSTER.length) {
  await crewman.loadCrewman(); await crewman.loadCrewmanClose(); const rig = crewman.crewmanRig(), up = new THREE.Vector3(), q = new THREE.Quaternion();
  // One of each shape in the scene while the graphics card gets everything ready
  const first = crewman.createCrewmen(1); first.traverse((m) => { if (m.isInstancedMesh) { m.count = 1; m.visible = true; m.setMatrixAt(0, new THREE.Matrix4()); m.userData.w?.setXY(0, 0, 1); } }); stage.scene.add(first); const cart = workpiece(); first.add(cart);
  const wear = crewman.dressed(OUTFITS[GREEN]), tool = crewman.dressed({ ...OUTFITS[GREEN], wear: [...OUTFITS[GREEN].wear, 'tool'] });
  const member = ([x, z, h, does], i) => {
    const place = { x, y: DECK, z, h, size: 0.97 + ((i * 37) % 7) / 100, wear: does === 'work' || does === 'kneel' ? tool : wear }, seed = (i * 0.618) % 1;
    if (Array.isArray(does)) return Object.assign(createActor(rig, place, [['walk', 10.5], ['idle', 1.5 + seed], ['turn_right', null], ['turn_right', null], ['idle', 1]], { seed }), { ends: does });
    return { ...place, does, body: createBody(rig, { seed, name: does }).seek(seed * 5), wait: 0 };
  };
  const test = { list: [], group: null, ship: null, tilt: 0, on: true, people(n) { for (const p of test.list) test.group?.userData.leave(p); test.list = [...ROSTER, ...more(40)].slice(0, n).map(member); }, drop() { if (!test.group) return; test.group.removeFromParent(); test.group.userData.dispose(); test.group = test.ship = null; }, free: crewman.freeLines };
  test.people(count); const update = stage.update;
  stage.update = function (dt, state, at) {
    if (test.tilt) for (const k of state?.tr ?? []) if (k.cvn) k.r = test.tilt; update.call(this, dt, state, at); if (!state) return; first.visible = false;
    const c = test.on && stage.carriers?.find((k) => k.o.userData.deck?.g.visible); if (!c) { test.drop(); return; } if (test.ship !== c.o) { test.drop(); test.ship = c.o; test.group = crewman.createCrewmen(40); c.o.add(test.group); test.group.add(...test.list.filter((p) => ['work', 'kneel'].includes(p.does)).map((p) => { const o = cart.clone(); o.position.set(p.x, p.y, p.z); o.rotation.y = -p.h; o.scale.setScalar(p.size); return o; })); }
    c.o.updateMatrixWorld(); up.set(0, 1, 0).applyQuaternion(c.o.getWorldQuaternion(q).invert());
    for (const p of test.list) {
      if (p.step) { p.step(Math.min(dt, 0.1)); if (p.body.clip === 'walk' || p.body.clip === 'start') { const [ex, ez] = p.ends[(p.leg ?? 0) % 2]; p.going = true; const want = Math.atan2(ex - p.x, p.z - ez); if (Math.hypot(ex - p.x, ez - p.z) > 1.5) p.h += Math.max(-0.5 * dt, Math.min(0.5 * dt, turn(want - p.h))); } else if (p.going) { p.going = false; p.leg = (p.leg ?? 0) + 1; } }
      else { p.body.step(Math.min(dt, 0.1)); if (p.body.done) { p.wait += dt; if (p.does !== 'kneel' && p.wait > 0.5 && p.body.clip !== 'idle') p.body.play('idle', { over: 0.4 }); if (p.does === 'kneel') { p.does = 'work'; p.body.play('work', { over: 0.4 }); } } else if (p.body.clip === 'idle' && p.does !== 'idle') { p.wait += dt; if (p.wait > 6 + (p.x % 1) * 4) { p.wait = 0; p.body.play(p.does, { over: 0.4 }); } } }
      const s = Math.sin(p.h), k = Math.cos(p.h); p.body.lean = [-Math.asin(up.x * k + up.z * s), -Math.asin(up.x * s - up.z * k)];
    }
    test.group.userData.show(test.list, dt, stage.camera);
  };
  return (window.crewtest = test);
}
