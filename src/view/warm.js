// Gets everything ready that only appears in the middle of a fight. The first time the browser draws a new
// kind of surface it has to build a program for the graphics card, which can take seconds and freezes the
// game. So what the menu shows is built first, and the menu opens. Behind it one of each of the rest is built, in the
// background where the browser allows it, and then drawn once in a single pixel so that its shapes and textures are on the card too.
import * as THREE from 'three';
import { createNeedle } from './needle.js';
import { createSubmarine, createSail, createCanister } from './boat.js';
import { createScrap, createTorpedo, createIcbm, createStage } from './submarine.js';
import { createBooster, createMissile, createCapsule, createDart, createSeaRocket, createSalvoRocket } from './missiles.js';
import { createDrone } from './drone.js';
import { createPlane, createHeli, createBuoy, createLightTorpedo, createHellfire } from './aircraft.js';
import { createShip, createWhale, createContainer } from './traffic.js';
import { createWarship, warshipReady } from './warship.js';
import { createTowed, createBait, createTether } from './guards.js';
import { createArray } from './array.js';
import { createMine } from './mine.js';
import { createDecoy } from './decoy.js';
import { jetsWarm } from './jets.js';
import { warmWaves } from './water.js';

const hurtShip = () => { const o = createShip(); o.userData.damage({ i: 0, ht: [[14, -5, 0, 7, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); return o; }; // holes, the inside and both halves
const warships = () => { if (!warshipReady()) return []; const a = createWarship(), b = createWarship(); a.userData.animate(0, {}, 0); b.userData.damage({ i: 0, ht: [[10, -3, 0, 6, 0], [0, 12, 30, 5, 1]], fv: 1, br: 10, fo: 0.2 }); const c = createWarship(), all = { i: 0, hl: 60, tn: 30, pt: '0333333333333333', bh: [[9, 6, 0, -1.55, 0]], ht: [[10, 12, -3, 6, 1]], fs: [[0, 14, 0, 1, 1]] }, bits = []; c.userData.damage(all); c.userData.wreck({ i: 0 }); c.userData.animate(0, all, 0); c.userData.wreck(all, (id, m) => bits.push(m)); return [a, b, c, ...bits]; }; // the last one has parts torn off, holes in it, and the parts that came off

const APART = 1; // the layer on which one thing at a time is drawn

export function createWarmUp({ renderer, scene, camera, ocean, effects, echoes, survey, waterline, deepNuke, orbital }) {
  const spare = new THREE.Group(); // kept for good: a program is thrown away once nothing uses it
  let queue = null, ready = false, all = 1, waiting = [];
  const pause = () => new Promise((next) => setTimeout(next));

  // What can be seen in the menu
  async function open() {
    const shown = []; scene.traverseVisible((o) => { if (o.isLight) o.layers.enable(APART); if (o.material) shown.push(o); });
    waiting = [...new Set(shown.flatMap((o) => o.material))];
    await Promise.all([renderer.compileAsync({ traverse: (f) => shown.forEach(f), traverseVisible() {} }, camera, scene), waterline.warm()]);
    return new Set(shown);
  }

  async function rest(shown) {
    const boat = createSubmarine();
    boat.userData.scars([[-4, 0.6, 5]]); // opens the hull, which builds the rooms inside and the torn plates
    boat.userData.ports(['c0', 's0', 'a0', 't0', 'b0', 'p0', 'd0', 'm0'], [[0, 1, 0]]); boat.userData.pod([1, 1, 0, 0.5, 0]); await pause();
    const half = createSubmarine(); half.userData.slice(-99, 0); // with the torn ends of a boat that has broken in two
    const storm = new THREE.Mesh(ocean.userData.fine(), ocean.userData.stormy); // the sea while a blast runs through it
    spare.add(boat, half, storm); await pause();
    // A few at a time, so that the menu keeps moving
    for (const make of [
      () => [createSeaRocket(), createCanister(), createIcbm('regular'), createIcbm('deep'), createSail(), createScrap(), createTorpedo(), createNeedle(), createBooster(), createMissile('cruise'), createMissile('tomahawk'), createCapsule(), createCapsule('cap'), createCapsule('tube'), createSalvoRocket(), createDart('anti'), createDart('sam'), createDart('shield'), createDecoy(), createArray()],
      () => [hurtShip()], warships, () => [createContainer(), createTowed(), createBait(), createTether(), createPlane(), createHeli(), createLightTorpedo(), createHellfire(), createBuoy(), createWhale()], jetsWarm,
      () => [...effects.samples(), ...echoes.samples(), ...survey.samples(), createDrone(), createMine()],
    ]) { spare.add(...make(), new THREE.Group()); await pause(); }
    spare.traverse((o) => { o.visible = true; });
    const things = []; spare.traverse((o) => { if (o.material) things.push(o); }); scene.traverse((o) => { if (o.material && !shown.has(o)) things.push(o); });
    waiting = [...new Set(things.flatMap((o) => o.material))];
    await Promise.all([renderer.compileAsync(spare, camera, scene), renderer.compileAsync(scene, camera), effects.warm(renderer, camera), warmWaves(renderer), deepNuke.warm(renderer, camera), orbital.warm(renderer, camera)]);
    const seen = new Set();
    queue = things.filter((o) => { const key = o.geometry.uuid + [].concat(o.material).map((m) => m.uuid); return !seen.has(key) && seen.add(key); });
    all = queue.length || 1;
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
    get ready() { return ready; },
    get busy() { return !ready && !!queue; },
    // How far along it is, from 0 to 1: first the programs, then the drawing
    get progress() {
      if (ready) return 1;
      if (queue) return 0.7 + 0.3 * (1 - queue.length / all);
      const built = waiting.filter((m) => { const p = renderer.properties.get(m).currentProgram; return p && p.isReady(); }).length;
      return waiting.length ? (0.7 * built) / waiting.length : 0;
    },
    // Settles once the menu's own picture can be drawn without a wait. finish() then gets the rest ready
    async open() { try { this.shown = await open(); } catch (e) { console.warn('Warm-up failed', e); this.shown = new Set(); } },
    finish() { return rest(this.shown).catch((e) => { console.warn('Warm-up failed', e); ready = true; }); },
    // Draws the next one. Called just before a normal frame, which then covers it.
    step() { if (ready || !queue) return; const next = queue.pop(); if (next) draw(next); else ready = true; },
  };
}
