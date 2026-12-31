// The orbital ship as the player sees it: the ship, its scanning light, the missile it drops and the strike. Everything is made once while the
// world is built and only hidden and shown after that, so no program has to be built in the middle of a fight.
import * as THREE from 'three';
import { shared } from './water.js';
import { createOrbitalShip, createOrbitalMissile, SHIP } from './orbitalship.js';
import { createScan, lightUniforms } from './orbitalscan.js';
import { createStrike, BLAST, frontAt } from './orbitalblast.js';
import { soft } from './nuclear.js';
import { seenPast } from './insight.js';
import { createWreck } from './orbitalwreck.js';
import { createGuard } from './orbitalguard.js';
import { createHit } from './orbitalhit.js';
import { jamFlicker } from '../carriernews.js';
import { FALL, wreckAt } from './orbitalfall.js';

export { SHIP, FALL, wreckAt };
export const CRASH = 0.72; // how big the blast is when the wreck meets the sea, beside the missile's
export const MOOD = { dusk: 1 }; // how much the day dims while it searches: 0 leaves full daylight, 1 is the dusk of the references
// Its light as it goes out: how bright it is every 0.07 s after a hit on its lamps
const STUTTER = [1.5, 0.25, 1.1, 0.1, 0.8, 0.95, 0.05, 0.6, 0.12, 0.42, 0.02, 0.22, 0.02, 0.1], OUT = STUTTER.length * 0.07;
const DUSK = [0.130, 0.185, 0.228], WARM = [0.64, 0.40, 0.24];

export function createOrbitalView({ scene, terrain, ocean, seabed }) {
  const ship = createOrbitalShip(), missile = createOrbitalMissile(), scan = createScan(scene, ocean, seabed), strike = createStrike(scene, terrain), wreck = createWreck(scene, terrain), guard = createGuard(scene), hit = createHit(scene), lamp = new THREE.PointLight(0xffb060, 0, 5200, 1.0); // the lamp lights ships and boats
  ship.visible = missile.visible = false; scene.add(ship, missile, lamp);
  const tips = new THREE.Vector3(), arm = new THREE.Vector3(), tint = new THREE.Color(1, 1, 1), fire = { at: new THREE.Vector3(), r: 1, k: 0, col: new THREE.Color() }, aim = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let shown = 0, dusk = 0, power = 0, falling = 0, spread = 0, last = [], look = null, wasUnder = false, before_ = -1, blow = { at: null, was: 0, dark: 0 }; // before_: the wreck's seconds at the last frame. blow: the last hit on its lamps, whether they were dark already, and whether they are now
  // With the lens half under water the game draws the scene twice, once in air and once in water, and everything here has to suit the one being drawn
  const before = scene.onBeforeRender; scene.onBeforeRender = function (...a) { before.apply(this, a); const under = shared.uUnder.value > 0.5; if (look && under !== wasUnder) look(under, 0, a[2]); };
  return {
    ship, missile, strike, get dusk() { return dusk; }, get wing() { return wreck.state.on ? wreck.state.fall : null; },
    // of: { ship: { x, y, z, h } or null, sheets: [[x1, z1, x2, z2], ...], drop: { x, y, z, k } or null, wreck: { s, x, y, z, h, tx, tz } or null }. detail: 0 to 1, how finely the blast is drawn
    // shots: [{ id, s, T, sx, sy, sz, x, y, z, hit }]: interceptors fired at a nuke. s: seconds since, T: seconds until they meet it, from where (s*) and at what point, and whether it hits. Leave one in until s is T + 5
    // blind: { at, s, left } while its light is out: when it was hit, seconds since and seconds left, or null
    // wreck: it has been shot down. s: seconds since the hit, then where it was, and where in the sea it comes down. ship is null from then on. The crash goes off by itself
    update(dt, time, camera, under, of, detail = 1) {
      const s = of?.ship, w = of?.wreck ?? null, ws = w ? w.s : -1, ease = (v, to, t) => v + (to - v) * (1 - Math.exp(-dt / t)); shown = w ? 0 : ease(shown, s ? 1 : 0, 1.5);
      if (w && ws >= FALL.time && before_ < FALL.time && ws < FALL.time + BLAST.last) strike.start(w.tx, 0, w.tz, CRASH, Math.max(0, ws - FALL.time - dt)); before_ = ws;
      if (s) { ship.position.set(s.x, s.y ?? SHIP.height, s.z); ship.rotation.y = -(s.h ?? 0); }
      const lit = of?.sheets ?? [], on = lit.length > 0, blast = strike.state.on, t = strike.state.t + dt; spread = on ? ease(spread, 1, 0.12) : Math.max(0, spread - dt / 0.7); power = on ? ease(power, 1, 0.12) : spread > 0 ? power : ease(power, 0, 0.09); // when it stops, the walls draw in to the twin beams, and those go dark last
      const b = of?.blind ?? null; if (b && b.at !== blow.at) { blow.was = blow.dark; blow.at = b.at; blow.wide = spread + dt / 0.7; } blow.dark = b ? 1 : 0; let bright = power; // hit on the lamps: the walls stop where they are, stutter and are gone
      if (b) { if (b.s < OUT && blow.wide > 0.3) { spread = Math.min(1, blow.wide); bright = STUTTER[Math.min(STUTTER.length - 1, Math.floor(b.s / 0.07))]; power = 1; } else { spread = power = bright = 0; } }
      guard.set(of?.shots, s?.h ?? of?.wreck?.h ?? 0);
      dusk = ease(dusk, s || w || (blast && t < 6) ? MOOD.dusk : 0, s || w ? 2.5 : 5);
      const wide = spread * spread * (3 - 2 * spread); ship.updateMatrixWorld(); tips.set(...SHIP.prong).applyMatrix4(ship.matrixWorld); arm.setFromMatrixColumn(ship.matrixWorld, 0).multiplyScalar(SHIP.lamp); if (on) last = lit;
      const beams = bright > 0.01 && wide > 0.02 ? last.map(([a, b, c, d], i) => ({ x: (a + c) / 2, z: (b + d) / 2, a: Math.atan2(d - b, c - a), l: Math.max(Math.hypot(c - a, d - b) / 2 * wide, 4), p: bright * jamFlicker(of?.jz, [a, b, c, d], time, i) * Math.min(1, wide * 3) * (0.96 + 0.04 * Math.sin(time * 31 + i)), s: i + 1 })) : [];
      const m = of?.drop; if (m) { falling += dt; aim.set(missile.position.x - m.x, missile.position.y - m.y, missile.position.z - m.z); if (falling > dt * 1.5 && aim.y > 0.01) missile.quaternion.setFromUnitVectors(UP, aim.normalize()); else if (falling <= dt * 1.5) missile.quaternion.identity(); missile.position.set(m.x, m.y, m.z); // nose along the way it falls
      missile.userData.set(falling, 1); } else falling = 0;
      look = (under, dt, camera) => { wasUnder = under; missile.visible = !!m && !under; ship.userData.set(under ? 0 : shown, bright, dusk, fire, wide, b, blow.was); hit.set(under ? null : b, tips, arm, dusk);
      strike.update(dt, camera, under, dusk, detail); strike.light(fire); wreck.set(w, ws, camera, under, dusk); if (w && !strike.state.on && ws < FALL.time) wreck.light(fire, ws); const show = Math.max(dusk, of?.night ?? 0); if (of?.blaze && of.blaze.k * show > fire.k) { fire.at.copy(of.blaze.at); fire.r = of.blaze.r; fire.col.copy(of.blaze.col); fire.k = of.blaze.k * show; } /* at dusk or by night a nuclear blast lights the sea and the land as well */ const L = lightUniforms; L.uFire.value.set(fire.at.x, fire.at.y, fire.at.z, fire.r); { const s = strike.state.t, go = frontAt(s); L.uBang.value.set(go, strike.state.on && s < 4 ? 0.5 * Math.exp(-s / 1.5) * soft(0, 0.1, s) : 0); } L.uFireCol.value.set(fire.col.r, fire.col.g, fire.col.b, fire.k); L.uFireSeen.value = fire.k > 0.001 && !under ? seenPast(terrain, camera.position, fire.at, fire.r) : 1;
      lamp.position.copy(fire.at); lamp.color.copy(fire.col); lamp.intensity = fire.k * 9000 * (1 + 1.6 * soft(6, 12, strike.state.t)) * (under ? 0.15 : 1);
      if (fire.k < 0.02 && beams.length) { // no fire: the same lamp stands at the nearest foot of a wall, so that its blue falls on boats beside it
        let near = 1e9; for (const b of beams) { const cx = Math.cos(b.a), cz = Math.sin(b.a), along = Math.max(-b.l, Math.min(b.l, (camera.position.x - b.x) * cx + (camera.position.z - b.z) * cz)), x = b.x + cx * along, z = b.z + cz * along, d = Math.hypot(camera.position.x - x, camera.position.z - z); if (d < near) { near = d; lamp.position.set(x, under ? -6 : 26, z); } }
        lamp.color.setRGB(0.16, 0.50, 1.0, THREE.LinearSRGBColorSpace); lamp.intensity = bright * (under ? 500 : 3600) * Math.exp(-near / 260); }
      const iris = blast ? 0.30 * soft(0.9, 2.2, t) * (1 - soft(4.5, 10, t)) * (0.4 + 0.6 * dusk) * (1 - 0.85 * strike.state.inside) : 0, warm = blast ? Math.exp(-((t / 1.05) ** 1.5)) : 0; tint.setRGB(...[0, 1, 2].map((i) => { const k = DUSK[i] + (WARM[i] - DUSK[i]) * warm + (blast ? [0.25, 0.15, 0.055][i] * fire.k * soft(5, 10, t) : 0); return (1 + (k - 1) * dusk) * (1 - iris) * (1 + (w ? 2.6 * Math.exp(-((ws / 0.45) ** 1.2)) : b ? 0.55 * Math.exp(-((b.s / 0.2) ** 1.2)) : 0)); }), THREE.LinearSRGBColorSpace);
      scan.set(beams, tips, tint, under, camera.position, dusk, ship.position, shown, arm); };
      look(under, dt, camera);
    },
    strikeAt(x, y, z) { strike.start(x, y, z); falling = 0; },
    clear() { look = null; strike.stop(); wreck.clear(); guard.set(null); hit.set(null); blow.at = null; blow.was = blow.dark = 0; before_ = -1; shown = dusk = power = spread = 0; last = []; ship.visible = missile.visible = false; lamp.intensity = 0; lightUniforms.uFireCol.value.w = lightUniforms.uBang.value.y = 0; scan.set([], tips, tint.setRGB(1, 1, 1), false, tips); },
    // Builds every program and draws each thing once
    async warm(renderer, camera) { await strike.warm(renderer, camera); }, // the rest is built and drawn once in warm.js
  };
}
