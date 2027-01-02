// Gets everything ready that only appears in the middle of a fight. The first time the browser draws a new
// kind of surface it has to build a program for the graphics card, which can take seconds and freezes the
// game. So behind the loading screen one of each is built, side by side where the browser allows it, and then drawn once
// in a single pixel so that its shapes and textures are on the card too. The menu opens when all of that is done: while the
// card is busy with it, the browser answers no click.
import * as THREE from 'three';
import { packPaints, readyToPack } from './squeeze.js';
import { createNeedle } from './needle.js';
import { createNukeTorp } from './nuketorp.js';
import { createSubmarine, createSail, createCanister } from './boat.js';
import { createScrap, createTorpedo } from './submarine.js';
import { createIcbm } from './ballistic.js';
import { createBooster, createMissile, createCapsule, createDart, createRound, createSeaRocket, createSalvoRocket } from './missiles.js';
import { createHyper } from './hyper.js';
import { createDrone } from './drone.js';
import { createPlane, createHeli, createBuoy, createLightTorpedo } from './aircraft.js';
import { createHellfire } from './hellfire.js';
import { createShip, createContainer } from './traffic.js';
import { createWhale } from './whales.js';
import { createCarrier } from './carrier.js';
import { createWarship, warshipReady } from './warship.js';
import { createTowed, createBait, createTether } from './guards.js';
import { createArray } from './array.js';
import { createMine } from './mine.js';
import { createDecoy } from './decoy.js';
import { jetsWarm } from './jets.js';
import { decksWarm, decksOutlines } from './deckops.js';
import { bookLimit } from './crewbook.js';
import { warmWaves } from './water.js';
import { warmSeaLight } from './sealight.js';
import { warmShade } from './sunshade.js';
import { homesWarm } from './homes.js';
import { bakeGround } from './ground.js';

const hurtShip = () => { const o = createShip(); o.userData.damage({ i: 0, ht: [[14, -5, 0, 7, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); return o; }; // holes, the inside and both halves
const warships = () => { if (!warshipReady()) return []; const a = createWarship(), b = createWarship(); a.userData.animate(0, {}, 0); b.userData.damage({ i: 0, ht: [[10, -3, 0, 6, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); const c = createWarship(), all = { i: 0, hl: 60, tn: 30, pt: '0'.repeat(30), bh: [[9, 6, 0, -1.55, 0]], ht: [[10, 12, -3, 6, 1]], fs: [[0, 14, 0, 1, 1]] }, bits = []; c.userData.damage(all); c.userData.wreck({ i: 0 }); c.userData.animate(0, all, 0); c.userData.wreck(all, (id, m) => bits.push(m)); return [a, b, c, ...bits]; }; // the last one has parts torn off, holes in it, and the parts that came off

const carriers = () => {
  const cvn = { el: [0, 0, 0], jb: [1, 0, 0, 0], wr: 1, sp: '', pk: '10'.repeat(12) }, whole = createCarrier(), torn = createCarrier(), broken = createCarrier(), bits = []; whole.userData.animate(0, { cvn }, 0); whole.userData.hangar?.()?.userData.show([[0, 0, 9], [1, 0, 3], [0, 1, 9], [1, 1, 3]], 0, 100, new THREE.PerspectiveCamera());
  const hurt = { i: 0, hl: 50, cvn, pt: '0'.repeat(40), tn: (1 << 1) | (1 << 2) | (1 << 10), bh: [[20, 6, 0, -1.55, 0]], ht: [[20, 5, 0, 7, 0], [0, 19, 30, 5, 1]], fs: [[0, 19, 30, 1, 1]] }; torn.userData.wreck({ cvn }); torn.userData.damage(hurt); torn.userData.wreck(hurt, (id, body) => bits.push(body)); torn.userData.animate(0, hurt, 0);
  broken.userData.damage({ i: 0, ht: [[20, -5, 0, 7, 0], [0, 19, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); broken.userData.animate(0, { cvn, br: 10 }, 800); return [whole, torn, broken, ...bits, ...(torn.userData.hand?.() ?? []).map(([, o]) => o), ...['jet', 'heli'].map((n) => whole.userData.husk?.(n)).filter(Boolean)];
};

const PATIENCE = 15000; // ms without a single program finishing
const APART = 1; // the layer on which one thing at a time is drawn

// A turn for the browser, so that it can draw the bar. Timers run once a second in a window out of sight, so there a message is used instead
const mail = new MessageChannel(), turns = []; mail.port1.onmessage = () => turns.shift()?.();
const pause = () => new Promise((next) => { if (document.hidden) { turns.push(next); mail.port2.postMessage(0); } else setTimeout(next); });

export function createWarmUp({ renderer, scene, camera, ocean, effects, echoes, survey, waterline, deepNuke, orbital }) {
  const spare = new THREE.Group(), gl = renderer.getContext(); // the spare things are kept for good: a program is thrown away once nothing uses it

  // Until the graphics card has done all it was given. The browser hands work over without waiting, and a click would have to wait behind it
  async function settled() {
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!done) return; gl.flush();
    do await pause(); while (!gl.isContextLost() && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED);
    gl.deleteSync(done);
  }

  async function prepare(tell) {
    bookLimit(renderer.capabilities.maxTextureSize);
    scene.traverse((o) => { if (o.isLight) o.layers.enable(APART); });
    // A few at a time, so that the bar keeps moving
    for (const make of [
      () => [new THREE.Mesh(ocean.userData.fine(), ocean.userData.stormy)], // the sea while a blast runs through it
      () => { const boat = createSubmarine(), u = boat.userData; u.scars([[-4, 0.6, 5]]); u.ports(['c0', 's0', 'a0', 't0', 'b0', 'p0', 'd0', 'm0'], [[0, 1, 0], [1, 1, 1]]); u.pod([1, 1, 0, 0.5, 0]); return [boat]; }, // the scar opens the hull, which builds the rooms inside and the torn plates
      () => [1, 2, 3].map((k) => { const boat = createSubmarine(); boat.userData.pod([1, 1, 0, 0.3, k === 1 ? 1 : 0, k]); return boat; }), // what else the launcher in the deck can be
      () => { const half = createSubmarine(); half.userData.slice(-99, 0); return [half]; }, // with the torn ends of a boat that has broken in two
      () => [createSeaRocket(), createCanister(), createIcbm('regular'), createIcbm('deep'), createSail(), createScrap(), createTorpedo(), createNeedle(), createNukeTorp(), createBooster(), createMissile('cruise'), createMissile('tomahawk'), createHyper(), createCapsule(), createCapsule('cap'), createCapsule('tube'), createSalvoRocket(), createDart('anti'), createDart('sam'), createDart('shield'), createDart('slim'), createRound(), createDecoy(), createArray()],
      () => [hurtShip()], warships, carriers, homesWarm, decksWarm, () => [createContainer(), createTowed(), createBait(), createTether(), createPlane(), createHeli(), createLightTorpedo(), createHellfire(), createBuoy(), createWhale()], jetsWarm,
      () => [...effects.samples(), ...echoes.samples(), ...survey.samples(), createDrone(), createMine()],
    ]) { spare.add(...make(), new THREE.Group()); await pause(); }
    spare.traverse((o) => { o.visible = true; });
    const things = []; for (const from of [scene, spare]) from.traverse((o) => { if (o.material) things.push(o); });

    // The programs, all at once: the browser builds several side by side where it can
    readyToPack(renderer); // built beside all the others
    const materials = [...new Set(things.flatMap((o) => o.material))], jobs = [];
    const built = () => materials.filter((m) => renderer.properties.get(m).currentProgram?.isReady()).length / materials.length;
    for (const start of [() => renderer.compileAsync(scene, camera), () => renderer.compileAsync(spare, camera, scene), () => waterline.warm(), () => effects.warm(renderer, camera), () => warmWaves(renderer), () => warmShade(renderer, decksOutlines()), () => bakeGround(renderer), () => warmSeaLight(renderer, camera), () => deepNuke.warm(renderer, camera), () => orbital.warm(renderer, camera)]) { jobs.push(start()); await pause(); }
    // Should a graphics card never say that it has finished, the drawing below starts anyway and waits for each program itself. A long freeze counts as one short turn
    let watch, part = -1, stuck = 0, last = performance.now();
    const patience = new Promise((giveUp) => { watch = setInterval(() => { const now = performance.now(), p = built(); stuck = p === part ? stuck + Math.min(now - last, 250) : 0; part = p; last = now; tell(0.65 * p); if (stuck > PATIENCE) { console.warn('Shaders are taking too long'); giveUp(); } }, 60); });
    try { await Promise.race([Promise.all(jobs), patience]); } finally { clearInterval(watch); }

    await packPaints(renderer, settled);
    // Then each shape and texture, drawn once
    const seen = new Set(), queue = things.filter((o) => { const key = o.geometry.uuid + [].concat(o.material).map((m) => m.uuid); return !seen.has(key) && seen.add(key); });
    for (let i = 0; i < queue.length;) { for (const until = performance.now() + 12; i < queue.length && performance.now() < until;) draw(queue[i++]); await settled(); tell(0.65 + (0.35 * i) / queue.length); }
  }

  // Only this one, whatever it is part of, in one pixel
  function draw(o) {
    const top = []; let up = o; for (; up && up !== scene; up = up.parent) { top.push(up, up.visible); up.visible = true; }
    const loose = up ? null : scene.add(spare), mask = o.layers.mask, cull = o.frustumCulled, seen = camera.layers.mask, clear = renderer.autoClear, size = renderer.getSize(new THREE.Vector2());
    o.layers.set(APART); o.frustumCulled = false; camera.layers.set(APART); renderer.autoClear = false; renderer.setViewport(0, 0, 1, 1);
    renderer.render(scene, camera);
    renderer.setViewport(0, 0, size.x, size.y); renderer.autoClear = clear; camera.layers.mask = seen; o.frustumCulled = cull; o.layers.mask = mask;
    if (loose) scene.remove(spare);
    for (let i = 0; i < top.length; i += 2) top[i].visible = top[i + 1];
  }

  return {
    settled,
    // Settles once everything is on the graphics card. tell() hears how far along it is, from 0 to 1
    async all(tell) { try { await prepare(tell); } catch (e) { console.warn('Warm-up failed', e); } },
  };
}
